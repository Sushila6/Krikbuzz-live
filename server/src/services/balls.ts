import { ballBus } from "./events";
import { pool } from "../config/db";

export type ExtraType = "wide" | "no_ball" | "bye" | "leg_bye" | null;

export interface NewBall {
  matchId: string;
  innings: number;
  batter: string;
  bowler: string;
  runs: number; // off the bat
  extras: number; // extra runs
  extraType: ExtraType;
  isWicket: boolean;
}

export function toBallDTO(row: any) {
  return {
    type: "ball" as const,
    id: Number(row.id),
    matchId: row.match_id as string,
    seq: Number(row.seq),
    innings: Number(row.innings),
    over: Number(row.over_no), // 0-indexed
    ballInOver: Number(row.ball_in_over),
    batter: row.batter as string,
    bowler: row.bowler as string,
    runs: Number(row.runs),
    extras: Number(row.extras),
    totalRuns: Number(row.runs) + Number(row.extras),
    extraType: (row.extra_type ?? null) as ExtraType,
    isLegal: Boolean(row.is_legal),
    isWicket: Boolean(row.is_wicket),
    commentary: (row.commentary ?? null) as string | null,
        commentarySource: (row.commentary_source ?? null) as "ai" | "template" | null,
    createdAt: row.created_at,
  };
}

export type BallDTO = ReturnType<typeof toBallDTO>;

// Inserts one ball and assigns the next seq. Safe under concurrency:
// the FOR UPDATE lock on the match row makes inserts for one match run one at a time.
export async function insertBall(input: NewBall): Promise<BallDTO> {
  const isLegal = input.extraType !== "wide" && input.extraType !== "no_ball";
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const lock = await client.query("SELECT id FROM matches WHERE id = $1 FOR UPDATE", [
      input.matchId,
    ]);
    if (lock.rowCount === 0) throw new Error(`Match ${input.matchId} not found`);

    const seqRes = await client.query(
      "SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM balls WHERE match_id = $1",
      [input.matchId]
    );
    const seq = Number(seqRes.rows[0].next);

    const legalRes = await client.query(
      `SELECT COUNT(*) AS legal FROM balls
        WHERE match_id = $1 AND innings = $2 AND is_legal`,
      [input.matchId, input.innings]
    );
    const legalBefore = Number(legalRes.rows[0].legal);
    const overNo = Math.floor(legalBefore / 6);
    const ballInOver = (legalBefore % 6) + 1;

    const ins = await client.query(
      `INSERT INTO balls
        (match_id, seq, innings, over_no, ball_in_over, batter, bowler,
         runs, extras, extra_type, is_legal, is_wicket)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
       RETURNING *`,
      [
        input.matchId, seq, input.innings, overNo, ballInOver,
        input.batter, input.bowler, input.runs, input.extras,
        input.extraType, isLegal, input.isWicket,
      ]
    );

    await client.query("COMMIT");
    const dto = toBallDTO(ins.rows[0]);
    try {
      ballBus.emit("ball", dto); // publish only after the data is safely committed
    } catch (e) {
      console.error("[ballBus] listener error", e);
    }
    return dto;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
}

export async function getBallsSince(
  matchId: string,
  since: number,
  limit?: number
): Promise<BallDTO[]> {
  const sql = `SELECT * FROM balls WHERE match_id = $1 AND seq > $2
               ORDER BY seq ASC${limit ? " LIMIT $3" : ""}`;
  const params: (string | number)[] = [matchId, since];
  if (limit) params.push(limit);
  const { rows } = await pool.query(sql, params);
  return rows.map(toBallDTO);
}
