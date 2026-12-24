import "dotenv/config";
import { pool } from "../config/db";
import { pointsFor, Bucket } from "../services/predictions";

const BASE = process.env.API_BASE || "http://localhost:4000";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
let failed = false;

function check(name: string, ok: boolean, extra?: unknown) {
  console.log(ok ? "PASS:" : "FAIL:", name, ok ? "" : JSON.stringify(extra ?? ""));
  if (!ok) failed = true;
}

async function api(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json().catch(() => ({})) as any };
}

async function signup(tag: string) {
  const email = `${tag}_${Date.now()}@test.com`;
  const r = await api("POST", "/api/auth/signup", { email, password: "Pass1234", name: `Tester ${tag}` });
  return { token: r.body.token as string, id: r.body.user.id as number };
}

async function main() {
  // 1. Scoring rules (pure)
  check("0-5 vs 3 runs = 10", pointsFor("0-5", 3) === 10);
  check("0-5 vs 8 runs = 3", pointsFor("0-5", 8) === 3);
  check("0-5 vs 12 runs = 0", pointsFor("0-5", 12) === 0);
  check("6-10 vs 3 runs = 3", pointsFor("6-10", 3) === 3);
  check("6-10 vs 12 runs = 3", pointsFor("6-10", 12) === 3);
  check("11+ vs 8 runs = 3", pointsFor("11+", 8) === 3);
  check("11+ vs 3 runs = 0", pointsFor("11+", 3) === 0);
  check("boundary 5 and 6 and 10 and 11",
    pointsFor("0-5", 5) === 10 && pointsFor("6-10", 6) === 10 &&
    pointsFor("6-10", 10) === 10 && pointsFor("11+", 11) === 10);

  // 2. API behaviour
  const A = await signup("a");
  const B = await signup("b");

  let open: any = { open: false };
  for (let i = 0; i < 10 && !open.open; i++) {
    open = (await api("GET", "/api/matches/demo/predictions/open")).body;
    if (!open.open) await sleep(2000);
  }
  check("an over is open for predictions", open.open === true, open);
  const { innings, over } = open;

  const noAuth = await api("POST", "/api/matches/demo/predictions", { innings, over, bucket: "6-10" });
  check("no token -> 401", noAuth.status === 401, noAuth);

  const badBucket = await api("POST", "/api/matches/demo/predictions", { innings, over, bucket: "99" }, A.token);
  check("bad bucket -> 400", badBucket.status === 400, badBucket);

  const first = await api("POST", "/api/matches/demo/predictions", { innings, over, bucket: "6-10" }, A.token);
  check("first prediction -> 201", first.status === 201, first);

  const dup = await api("POST", "/api/matches/demo/predictions", { innings, over, bucket: "0-5" }, A.token);
  check("same over again -> 409 ALREADY_PREDICTED", dup.status === 409 && dup.body.code === "ALREADY_PREDICTED", dup);

  const race = await Promise.all(
    Array.from({ length: 10 }, () =>
      api("POST", "/api/matches/demo/predictions", { innings, over, bucket: "11+" }, B.token)
    )
  );
  const created = race.filter((r) => r.status === 201).length;
  const conflicts = race.filter((r) => r.status === 409).length;
  check("10 parallel requests -> exactly one 201, nine 409", created === 1 && conflicts === 9, { created, conflicts });

  if (over > 0) {
    const locked = await api("POST", "/api/matches/demo/predictions", { innings, over: over - 1, bucket: "0-5" }, A.token);
    check("over that already started -> 409 OVER_LOCKED", locked.status === 409 && locked.body.code === "OVER_LOCKED", locked);
  } else {
    console.log("SKIP: locked check (open over is 0)");
  }

  // 3. Play the over, then check scoring
  const admin = await api("POST", "/api/auth/login", {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD,
  });
  const sim = await api("POST", "/api/matches/demo/simulate", { balls: 40 }, admin.body.token);
  check("admin simulate 40 balls -> 200", sim.status === 200, sim);

  let rows: any[] = [];
  for (let i = 0; i < 10; i++) {
    rows = (await pool.query(
      `SELECT user_id, bucket, points, scored FROM predictions
        WHERE match_id = 'demo' AND innings = $1 AND over_no = $2`, [innings, over]
    )).rows;
    if (rows.length && rows.every((r) => r.scored)) break;
    await sleep(500);
  }
  check("predictions were scored", rows.length === 2 && rows.every((r) => r.scored), rows);

  const o = (await pool.query(
    `SELECT COALESCE(SUM(runs + extras), 0) AS runs, COUNT(*) AS balls
       FROM balls WHERE match_id = 'demo' AND innings = $1 AND over_no = $2`, [innings, over]
  )).rows[0];
  const runs = Number(o.runs);
  const expect = (b: Bucket) => (Number(o.balls) === 0 ? 0 : pointsFor(b, runs));
  console.log({ innings, over, overRuns: runs });

  const rowA = rows.find((r) => Number(r.user_id) === A.id);
  const rowB = rows.find((r) => Number(r.user_id) === B.id);
  check("fan A points correct", rowA?.points === expect("6-10"), { got: rowA?.points, expected: expect("6-10") });
  check("fan B points correct", rowB?.points === expect("11+"), { got: rowB?.points, expected: expect("11+") });

  // 4. Leaderboard
  const lb = await api("GET", "/api/matches/demo/leaderboard");
  const entryA = lb.body.leaderboard?.find((e: any) => e.userId === A.id);
  check("leaderboard has fan A with the right total", entryA && entryA.points === expect("6-10"), lb.body);
  const sorted = lb.body.leaderboard.every((e: any, i: number, arr: any[]) => i === 0 || arr[i - 1].points >= e.points);
  check("leaderboard sorted by points", sorted);

  await pool.end();
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error(e); process.exit(1); });