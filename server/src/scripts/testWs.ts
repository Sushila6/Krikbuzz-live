import WebSocket from "ws";

const BASE = process.env.WS_BASE || "ws://localhost:4000/ws";
const MATCH = process.env.MATCH_ID || "demo";
const CLIENTS = Number(process.env.CLIENTS) || 50;
const DURATION_MS = Number(process.env.DURATION_MS) || 20000;

type Got = { seq: number; latency: number };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function collect(since: number | null, ms: number): Promise<Got[]> {
  return new Promise((resolve, reject) => {
    const q = since === null ? "" : `&since=${since}`;
    const ws = new WebSocket(`${BASE}?matchId=${MATCH}${q}`);
    const got: Got[] = [];
    ws.on("message", (raw) => {
      const m = JSON.parse(raw.toString());
      if (m.type === "ball") {
        got.push({ seq: m.seq, latency: Date.now() - Date.parse(m.createdAt) });
      }
    });
    ws.on("error", reject);
    setTimeout(() => { ws.close(); resolve(got); }, ms);
  });
}

const contiguous = (g: Got[]) => g.every((x, i) => i === 0 || x.seq === g[i - 1].seq + 1);

async function main() {
  let failed = false;

  // Phase 1: fan-out to many clients
  console.log(`Phase 1: ${CLIENTS} clients for ${DURATION_MS / 1000}s...`);
  const results = await Promise.all(
    Array.from({ length: CLIENTS }, () => collect(null, DURATION_MS))
  );
  const nonEmpty = results.filter((r) => r.length > 0);
  const maxFirst = Math.max(...nonEmpty.map((r) => r[0].seq));
  const minLast = Math.min(...nonEmpty.map((r) => r[r.length - 1].seq));
  const common = results.map((r) => r.filter((x) => x.seq >= maxFirst && x.seq <= minLast).length);
  const latencies = results.flat().map((x) => x.latency).sort((a, b) => a - b);
  const p95 = latencies[Math.floor(latencies.length * 0.95)];
  const max = latencies[latencies.length - 1];

  const allGotBalls = nonEmpty.length === CLIENTS;
  const allContiguous = results.every(contiguous);
  const sameCount = new Set(common).size === 1;
  console.log({ clientsWithBalls: nonEmpty.length, ballsPerClient: common[0], p95Ms: p95, maxMs: max });
  console.log(allGotBalls ? "PASS: every client received balls" : "FAIL: some clients got nothing");
  console.log(allContiguous ? "PASS: no gaps or reordering" : "FAIL: gaps found");
  console.log(sameCount ? "PASS: every client got the same balls" : "FAIL: clients differ");
  console.log(max < 1000 ? "PASS: max latency under 1000 ms" : "FAIL: latency too high");
  if (!allGotBalls || !allContiguous || !sameCount || max >= 1000) failed = true;

  // Phase 2: reconnect replay
  console.log("Phase 2: reconnect replay...");
  const first = await collect(null, 5000);
  const S = first[0].seq; // the client "last saw" ball S
  await sleep(6000);      // offline, balls keep flowing
  const replay = await collect(S, 6000);
  const startsRight = replay[0]?.seq === S + 1;
  const ok = startsRight && contiguous(replay) && replay.length >= 5;
  console.log({ lastSeen: S, firstReceived: replay[0]?.seq, received: replay.length });
  console.log(ok ? "PASS: missed balls replayed in order, then live" : "FAIL: replay problem");
  if (!ok) failed = true;

  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });