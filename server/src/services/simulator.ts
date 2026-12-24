import { pool } from "../config/db";
import { insertBall, BallDTO, ExtraType } from "./balls";

const MAX_LEGAL_BALLS = 120; // 20 overs
const MAX_WICKETS = 10;

const INDIA = {
  batters: [
    "Rohit Sharma", "Shubman Gill", "Virat Kohli", "Suryakumar Yadav",
    "Hardik Pandya", "Rishabh Pant", "Ravindra Jadeja", "Axar Patel",
    "Kuldeep Yadav", "Jasprit Bumrah", "Mohammed Siraj",
  ],
  bowlers: ["Jasprit Bumrah", "Mohammed Siraj", "Hardik Pandya", "Ravindra Jadeja", "Kuldeep Yadav"],
};

const AUSTRALIA = {
  batters: [
    "David Warner", "Travis Head", "Mitchell Marsh", "Steve Smith",
    "Glenn Maxwell", "Marcus Stoinis", "Tim David", "Matthew Wade",
    "Pat Cummins", "Mitchell Starc", "Adam Zampa",
  ],
  bowlers: ["Mitchell Starc", "Pat Cummins", "Adam Zampa", "Mitchell Marsh", "Glenn Maxwell"],
};

interface Outcome {
  runs: number;
  extras: number;
  extraType: ExtraType;
  isWicket: boolean;
}

const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const normal = (runs: number): Outcome => ({ runs, extras: 0, extraType: null, isWicket: false });

// [weight, outcome factory]. About 8 runs an over and about 5 wickets an innings.
const OUTCOMES: [number, () => Outcome][] = [
  [30, () => normal(0)],
  [30, () => normal(1)],
  [7, () => normal(2)],
  [1, () => normal(3)],
  [11, () => normal(4)],
  [6, () => normal(6)],
  [4.5, () => ({ runs: 0, extras: 0, extraType: null, isWicket: true })],
  [4, () => ({ runs: 0, extras: Math.random() < 0.1 ? 5 : 1, extraType: "wide", isWicket: false })],
  [1.5, () => ({ runs: pick([0, 0, 1, 4, 6]), extras: 1, extraType: "no_ball", isWicket: false })],
  [1, () => ({ runs: 0, extras: pick([1, 1, 2, 4]), extraType: "bye", isWicket: false })],
  [1.5, () => ({ runs: 0, extras: pick([1, 1, 2]), extraType: "leg_bye", isWicket: false })],
];

function pickOutcome(): Outcome {
  const total = OUTCOMES.reduce((sum, [w]) => sum + w, 0);
  let r = Math.random() * total;
  for (const [w, make] of OUTCOMES) {
    r -= w;
    if (r <= 0) return make();
  }
  return normal(0);
}

interface InningsStats {
  runs: number;
  wickets: number;
  legal: number;
}

async function inningsStats(matchId: string, innings: number): Promise<InningsStats> {
  const { rows } = await pool.query(
    `SELECT COALESCE(SUM(runs + extras), 0)   AS runs,
            COUNT(*) FILTER (WHERE is_wicket) AS wickets,
            COUNT(*) FILTER (WHERE is_legal)  AS legal
       FROM balls WHERE match_id = $1 AND innings = $2`,
    [matchId, innings]
  );
  return {
    runs: Number(rows[0].runs),
    wickets: Number(rows[0].wickets),
    legal: Number(rows[0].legal),
  };
}

// Even innings are chases: the target is the previous innings' runs + 1
async function targetFor(matchId: string, innings: number): Promise<number | null> {
  if (innings % 2 === 1) return null;
  const prev = await inningsStats(matchId, innings - 1);
  return prev.runs + 1;
}

function isComplete(s: InningsStats, target: number | null): boolean {
  return (
    s.wickets >= MAX_WICKETS ||
    s.legal >= MAX_LEGAL_BALLS ||
    (target !== null && s.runs >= target)
  );
}

async function loadState(matchId: string) {
  const { rows } = await pool.query(
    "SELECT MAX(innings) AS innings FROM balls WHERE match_id = $1",
    [matchId]
  );
  let innings = Number(rows[0].innings ?? 1) || 1;
  let stats = await inningsStats(matchId, innings);
  let target = await targetFor(matchId, innings);

  if (isComplete(stats, target)) {
    innings += 1; // start the next innings (or a brand new match)
    stats = { runs: 0, wickets: 0, legal: 0 };
    target = await targetFor(matchId, innings);
  }
  return { innings, ...stats, target };
}

async function simulateOne(matchId: string): Promise<BallDTO> {
  const { innings, legal, wickets } = await loadState(matchId);

  const indiaBats = innings % 2 === 1;
  const batting = indiaBats ? INDIA : AUSTRALIA;
  const fielding = indiaBats ? AUSTRALIA : INDIA;

  const over = Math.floor(legal / 6);
  const bowler = fielding.bowlers[over % fielding.bowlers.length];
  // Two batters at the crease; the striker is the current or the next in the order
  const strikerIdx = Math.min(wickets + (Math.random() < 0.4 ? 1 : 0), batting.batters.length - 1);
  const batter = batting.batters[strikerIdx];

  const ball = await insertBall({ matchId, innings, batter, bowler, ...pickOutcome() });
  console.log(
    `[sim] #${ball.seq} inn ${ball.innings} ${ball.over}.${ball.ballInOver} ` +
      `${ball.bowler} to ${ball.batter}: ${ball.totalRuns} run(s)` +
      `${ball.extraType ? " " + ball.extraType : ""}${ball.isWicket ? " WICKET" : ""}`
  );
  return ball;
}

// Simple in-process mutex per match so two callers never read the same state
const locks = new Map<string, Promise<unknown>>();
function exclusive<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const prev = locks.get(key) ?? Promise.resolve();
  const next = prev.then(fn);
  locks.set(key, next.catch(() => undefined));
  return next;
}

export async function simulateBalls(matchId: string, count: number): Promise<BallDTO[]> {
  const out: BallDTO[] = [];
  for (let i = 0; i < count; i++) {
    out.push(await exclusive(matchId, () => simulateOne(matchId)));
  }
  return out;
}

export async function startSimulator(matchId = "demo") {
  await pool.query(
    `INSERT INTO matches (id, team_a, team_b, status)
     VALUES ($1, 'India', 'Australia', 'live') ON CONFLICT (id) DO NOTHING`,
    [matchId]
  );

  const interval = Math.min(Number(process.env.SIM_INTERVAL_MS) || 2000, 3000);
  let stopped = false;

  const tick = async () => {
    const started = Date.now();
    try {
      await simulateBalls(matchId, 1);
    } catch (err) {
      console.error("[sim] error", err); // never crash the server
    }
    if (!stopped) setTimeout(tick, Math.max(0, interval - (Date.now() - started)));
  };

  tick();
  console.log(`[sim] started for match "${matchId}", one ball every ${interval} ms`);
  return () => {
    stopped = true;
  };
}