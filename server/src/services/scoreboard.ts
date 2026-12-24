import { pool } from "../config/db";

export interface InningsScore {
  innings: number;
  runs: number;
  wickets: number;
  legalBalls: number;
  overs: string; // "12.4"
  runRate: number; // 2 decimals
}

export function formatOvers(legalBalls: number): string {
  return `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;
}

export function calcRunRate(runs: number, legalBalls: number): number {
  if (legalBalls === 0) return 0;
  return Math.round((runs / (legalBalls / 6)) * 100) / 100;
}

export function buildInningsScore(
  innings: number,
  runs: number,
  wickets: number,
  legalBalls: number
): InningsScore {
  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
  };
}

export async function getScoreboard(matchId: string): Promise<InningsScore[]> {
  const { rows } = await pool.query(
    `SELECT innings,
            COALESCE(SUM(runs + extras), 0)            AS runs,
            COUNT(*) FILTER (WHERE is_wicket)          AS wickets,
            COUNT(*) FILTER (WHERE is_legal)           AS legal_balls
       FROM balls
      WHERE match_id = $1
      GROUP BY innings
      ORDER BY innings`,
    [matchId]
  );
  return rows.map((r) =>
    buildInningsScore(
      Number(r.innings),
      Number(r.runs),
      Number(r.wickets),
      Number(r.legal_balls)
    )
  );
}
// One SQL statement = one consistent snapshot, so lastSeq always matches the totals.
// Only the latest two innings are needed by the UI.
export async function getScoreboardSnapshot(
  matchId: string
): Promise<{ innings: InningsScore[]; lastSeq: number }> {
  const { rows } = await pool.query(
    `SELECT innings,
            COALESCE(SUM(runs + extras), 0)   AS runs,
            COUNT(*) FILTER (WHERE is_wicket) AS wickets,
            COUNT(*) FILTER (WHERE is_legal)  AS legal_balls,
            MAX(seq)                          AS max_seq
       FROM balls
      WHERE match_id = $1
        AND innings >= (SELECT COALESCE(MAX(innings), 1) - 1 FROM balls WHERE match_id = $1)
      GROUP BY innings
      ORDER BY innings`,
    [matchId]
  );
  const innings = rows.map((r) =>
    buildInningsScore(Number(r.innings), Number(r.runs), Number(r.wickets), Number(r.legal_balls))
  );
  const lastSeq = rows.reduce((m, r) => Math.max(m, Number(r.max_seq)), 0);
  return { innings, lastSeq };
}