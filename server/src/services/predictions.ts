import { pool } from "../config/db";
import { ballBus } from "./events";
import { BallDTO } from "./balls";
import { broadcast } from "../ws/hub";

export const BUCKETS = ["0-5", "6-10", "11+"] as const;
export type Bucket = (typeof BUCKETS)[number];

// ---------- pure functions (unit tested) ----------
export function bucketOf(runs: number): Bucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function pointsFor(predicted: Bucket, actualRuns: number): number {
  const diff = Math.abs(BUCKETS.indexOf(predicted) - BUCKETS.indexOf(bucketOf(actualRuns)));
  if (diff === 0) return 10;
  if (diff === 1) return 3;
  return 0;
}

// ---------- placing a prediction ----------
export type PlaceResult =
  | { ok: true; prediction: Record<string, unknown> }
  | { ok: false; status: number; code: string; error: string };

const fail = (status: number, code: string, error: string): PlaceResult => ({
  ok: false, status, code, error,
});

export async function placePrediction(
  userId: number, matchId: string, innings: number, over: number, bucket: Bucket
): Promise<PlaceResult> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // Same lock insertBall takes: a ball and a prediction for one match never interleave
    const lock = await client.query("SELECT id FROM matches WHERE id = $1 FOR UPDATE", [matchId]);
    if (lock.rowCount === 0) {
      await client.query("ROLLBACK");
      return fail(404, "MATCH_NOT_FOUND", "Match not found");
    }

    const cur = await client.query(
      "SELECT COALESCE(MAX(innings), 1) AS inn FROM balls WHERE match_id = $1", [matchId]
    );
    const curInnings = Number(cur.rows[0].inn);
    if (innings > curInnings) {
      await client.query("ROLLBACK");
      return fail(409, "INNINGS_NOT_STARTED", "That innings has not started yet");
    }
    if (innings < curInnings) {
      await client.query("ROLLBACK");
      return fail(409, "OVER_LOCKED", "That over has already been played");
    }

    const mx = await client.query(
      "SELECT MAX(over_no) AS m FROM balls WHERE match_id = $1 AND innings = $2",
      [matchId, innings]
    );
    const maxOver = mx.rows[0].m === null ? null : Number(mx.rows[0].m);
    if (maxOver !== null && over <= maxOver) {
      await client.query("ROLLBACK");
      return fail(409, "OVER_LOCKED", "Predictions for this over are locked: it has already started");
    }

    const ins = await client.query(
      `INSERT INTO predictions (match_id, user_id, innings, over_no, bucket)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, match_id, user_id, innings, over_no, bucket, points, scored, created_at`,
      [matchId, userId, innings, over, bucket]
    );
    await client.query("COMMIT");

    const r = ins.rows[0];
    return {
      ok: true,
      prediction: {
        id: Number(r.id), matchId: r.match_id, userId: Number(r.user_id),
        innings: Number(r.innings), over: Number(r.over_no), bucket: r.bucket,
        points: r.points, scored: r.scored, createdAt: r.created_at,
      },
    };
  } catch (err: any) {
    await client.query("ROLLBACK").catch(() => {});
    if (err.code === "23505") {
      return fail(409, "ALREADY_PREDICTED", "You already predicted this over");
    }
    throw err;
  } finally {
    client.release();
  }
}

// The next over fans can still predict, or null if none is open right now
export async function getOpenOver(matchId: string) {
  const cur = await pool.query(
    "SELECT COALESCE(MAX(innings), 1) AS inn FROM balls WHERE match_id = $1", [matchId]
  );
  const innings = Number(cur.rows[0].inn);
  const mx = await pool.query(
    "SELECT MAX(over_no) AS m FROM balls WHERE match_id = $1 AND innings = $2",
    [matchId, innings]
  );
  const over = mx.rows[0].m === null ? 0 : Number(mx.rows[0].m) + 1;
  return over <= 19 ? { innings, over } : null;
}

export async function getUserPredictions(matchId: string, userId: number) {
  const { rows } = await pool.query(
    `SELECT id, innings, over_no, bucket, points, scored, created_at
       FROM predictions WHERE match_id = $1 AND user_id = $2
      ORDER BY id DESC LIMIT 50`,
    [matchId, userId]
  );
  return rows.map((r) => ({
    id: Number(r.id), innings: Number(r.innings), over: Number(r.over_no),
    bucket: r.bucket as Bucket, points: r.points as number | null,
    scored: r.scored as boolean, createdAt: r.created_at,
  }));
}

// ---------- leaderboard ----------
export async function getLeaderboard(matchId: string, limit = 50) {
  const { rows } = await pool.query(
    `SELECT u.id, u.name,
            COALESCE(SUM(p.points), 0)            AS total_points,
            COUNT(*) FILTER (WHERE p.scored)      AS scored_count,
            COUNT(*) FILTER (WHERE p.points = 10) AS correct_count
       FROM predictions p
       JOIN users u ON u.id = p.user_id
      WHERE p.match_id = $1
      GROUP BY u.id, u.name
      ORDER BY total_points DESC, correct_count DESC, u.name ASC, u.id ASC
      LIMIT $2`,
    [matchId, limit]
  );
  let rank = 0;
  let prev: number | null = null;
  return rows.map((r, i) => {
    const points = Number(r.total_points);
    if (points !== prev) { rank = i + 1; prev = points; }
    return {
      rank, userId: Number(r.id), name: r.name as string, points,
      scored: Number(r.scored_count), correct: Number(r.correct_count),
    };
  });
}

// ---------- scoring ----------
async function scoreFinished(matchId: string) {
  const pending = await pool.query(
    "SELECT 1 FROM predictions WHERE match_id = $1 AND NOT scored LIMIT 1", [matchId]
  );
  if (pending.rowCount === 0) return;

  const { rows } = await pool.query(
    `WITH cur AS (
       SELECT COALESCE(MAX(innings), 0) AS max_inn FROM balls WHERE match_id = $1
     )
     SELECT p.id, p.innings, p.over_no, p.bucket,
            COALESCE(o.runs, 0)  AS runs,
            COALESCE(o.balls, 0) AS balls,
            COALESCE(o.legal, 0) AS legal,
            (p.innings < cur.max_inn) AS later_innings
       FROM predictions p
       CROSS JOIN cur
       LEFT JOIN (
         SELECT innings, over_no,
                SUM(runs + extras)                AS runs,
                COUNT(*)                          AS balls,
                COUNT(*) FILTER (WHERE is_legal)  AS legal
           FROM balls
          WHERE match_id = $1
            AND innings IN (SELECT DISTINCT innings FROM predictions
                             WHERE match_id = $1 AND NOT scored)
          GROUP BY innings, over_no
       ) o ON o.innings = p.innings AND o.over_no = p.over_no
      WHERE p.match_id = $1 AND NOT p.scored`,
    [matchId]
  );

  // An over is finished when it has 6 legal balls, or the innings ended mid-over
  const overs = new Map<string, { innings: number; over: number; runs: number; bucket: Bucket }>();
  let changed = 0;

  for (const r of rows) {
    const finished = Number(r.legal) >= 6 || r.later_innings === true;
    if (!finished) continue;

    const runs = Number(r.runs);
    // If the innings ended before this over ever started, nothing to score: 0 points
    const points = Number(r.balls) === 0 ? 0 : pointsFor(r.bucket as Bucket, runs);

    const upd = await pool.query(
      "UPDATE predictions SET points = $2, scored = TRUE WHERE id = $1 AND NOT scored",
      [r.id, points]
    );
    changed += upd.rowCount ?? 0;

    if (Number(r.balls) > 0) {
      overs.set(`${r.innings}-${r.over_no}`, {
        innings: Number(r.innings), over: Number(r.over_no), runs, bucket: bucketOf(runs),
      });
    }
  }

  if (changed === 0) return;

  for (const o of overs.values()) {
    broadcast(matchId, { type: "over_scored", matchId, ...o });
  }
  broadcast(matchId, { type: "leaderboard", matchId, leaderboard: await getLeaderboard(matchId) });
}

// Scoring jobs run one at a time, so two quick balls never score the same over twice
let chain: Promise<void> = Promise.resolve();
function enqueue(matchId: string) {
  chain = chain
    .then(() => scoreFinished(matchId))
    .catch((e) => console.error("[predictions] scoring failed", e));
}

export function startPredictionScoring() {
  ballBus.on("ball", (b: BallDTO) => {
    const overComplete = b.isLegal && b.ballInOver === 6;
    const newInningsStarted = b.over === 0 && b.ballInOver === 1; // closes mid-over innings
    if (overComplete || newInningsStarted) enqueue(b.matchId);
  });

  // Catch up after a restart
  pool
    .query("SELECT DISTINCT match_id FROM predictions WHERE NOT scored")
    .then(({ rows }) => rows.forEach((r) => enqueue(r.match_id)))
    .catch((e) => console.error("[predictions] startup catch-up failed", e));
}