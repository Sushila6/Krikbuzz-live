// Load test: many fans on the live link at once, plus a reconnect-replay check.
//   API_BASE=https://your-api.onrender.com CLIENTS=50 BALLS=6 npm run test:load
// It measures, for every ball, how long the slowest fan waited after the fastest fan got it.
// (All fans run on this one computer, so the clock is shared and the number is trustworthy.)
import "dotenv/config";
import WebSocket from "ws";

const BASE = process.env.API_BASE || "http://localhost:4000";
const CLIENTS = Number(process.env.CLIENTS) || 50;
const BALLS = Number(process.env.BALLS) || 6; // how many live balls to watch
const MATCH = process.env.MATCH_ID || "demo";
const LIMIT_MS = Number(process.env.LIMIT_MS) || 1000;
const wsBase = BASE.replace(/^http/, "ws");

let failed = false;
function check(name: string, ok: boolean, extra?: unknown) {
  console.log(ok ? "PASS:" : "FAIL:", name, ok ? "" : JSON.stringify(extra ?? ""));
  if (!ok) failed = true;
}

interface Fan {
  id: number;
  ws: WebSocket;
  seqs: number[];
  at: Map<number, number>; // seq -> time received
}

function open(id: number, since: number, onBall: (f: Fan, seq: number) => void): Promise<Fan> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${wsBase}/ws?matchId=${MATCH}&since=${since}`);
    const fan: Fan = { id, ws, seqs: [], at: new Map() };
    const timer = setTimeout(() => reject(new Error(`fan ${id}: connect timeout`)), 20_000);
    ws.on("open", () => {
      clearTimeout(timer);
      resolve(fan);
    });
    ws.on("error", (e) => {
      clearTimeout(timer);
      reject(e);
    });
    ws.on("message", (raw) => {
      let m: { type?: string; seq?: number };
      try {
        m = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (m.type === "ball" && typeof m.seq === "number") {
        fan.seqs.push(m.seq);
        if (!fan.at.has(m.seq)) fan.at.set(m.seq, Date.now());
        onBall(fan, m.seq);
      }
    });
  });
}

async function latestSeq(): Promise<number> {
  const r = await fetch(`${BASE}/api/matches/${MATCH}/balls?since=0`).catch(() => null);
  if (!r || !r.ok) throw new Error(`cannot read balls from ${BASE} (is the server up?)`);
  const { balls } = (await r.json()) as { balls: { seq: number }[] };
  return balls.length ? balls[balls.length - 1].seq : 0;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function main() {
  console.log(`Load test: ${CLIENTS} fans -> ${wsBase} match=${MATCH}, watching ${BALLS} live balls`);
  const health = await fetch(`${BASE}/api/health`).catch(() => null);
  check("health is ok", !!health && health.ok);
  if (!health || !health.ok) return;

  const start = await latestSeq();
  const fans: Fan[] = [];
  const t0 = Date.now();
  const results = await Promise.allSettled(
    Array.from({ length: CLIENTS }, (_, i) => open(i, start, () => undefined).then((f) => (fans.push(f), f)))
  );
  const connected = results.filter((r) => r.status === "fulfilled").length;
  check(`all ${CLIENTS} fans connected (${Date.now() - t0} ms)`, connected === CLIENTS, { connected });

  // Wait until every fan has seen BALLS live balls (or give up)
  const deadline = Date.now() + (BALLS + 4) * 4000;
  while (Date.now() < deadline && fans.some((f) => f.seqs.filter((s) => s > start).length < BALLS)) await sleep(250);

  // 1. everyone got every ball, in order, without repeats
  const want = fans[0]?.seqs.filter((s) => s > start).slice(0, BALLS) ?? [];
  check(`at least ${BALLS} live balls arrived`, want.length >= BALLS, { got: want.length });
  const allSame = fans.every((f) => {
    const mine = f.seqs.filter((s) => s > start).slice(0, want.length);
    return mine.length === want.length && mine.every((s, i) => s === want[i]);
  });
  check("every fan got the same balls in the same order", allSame);
  check(
    "seq always increases (no repeats, no going back)",
    fans.every((f) => f.seqs.every((s, i) => i === 0 || s > f.seqs[i - 1]))
  );

  // 2. how long did the slowest fan wait, compared with the fastest?
  let worst = 0;
  for (const seq of want) {
    const times = fans.map((f) => f.at.get(seq)).filter((t): t is number => t !== undefined);
    if (times.length) worst = Math.max(worst, Math.max(...times) - Math.min(...times));
  }
  check(`slowest fan is within ${LIMIT_MS} ms of the fastest (worst ${worst} ms)`, worst < LIMIT_MS, { worst });

  // 3. reconnect replay: a fan who was away asks for everything after an older seq
  const missedFrom = Math.max(0, start - 4);
  const seen: number[] = [];
  const back = await open(999, missedFrom, (_f, seq) => seen.push(seq));
  await sleep(2500);
  const expected = start - missedFrom; // balls that happened while this fan was "offline"
  const replayed = seen.filter((s) => s <= start);
  check(
    `reconnect replay gives the ${expected} missed balls in order, no gaps`,
    replayed.length >= expected && replayed.slice(0, expected).every((s, i) => s === missedFrom + 1 + i),
    { missedFrom, got: seen.slice(0, 8) }
  );
  back.ws.close();

  fans.forEach((f) => f.ws.close());
  await sleep(200);
}

main()
  .catch((e) => {
    console.error("FAIL: load test crashed:", e instanceof Error ? e.message : e);
    failed = true;
  })
  .finally(() => {
    console.log(failed ? "\nSome checks FAILED" : "\nAll load-test checks passed");
    process.exit(failed ? 1 : 0);
  });
