import { Router } from "express";
import { pool } from "../config/db";
import { summarizeInnings, type BallRow, type InningsSummary } from "../services/matchSummary";

const router = Router();

interface Reply {
  matchId: string;
  source: "live" | "sample" | "none";
  innings: InningsSummary[];
}

// Many fans may ask at once, so the answer for a live match is reused for a few seconds.
const CACHE_MS = 4000;
const cache = new Map<string, { at: number; data: Reply }>();

router.get("/:id/summary", async (req, res) => {
  const id = req.params.id;
  const hit = cache.get(id);
  if (hit && Date.now() - hit.at < CACHE_MS) return res.json(hit.data);
  try {
    const m = await pool.query("SELECT id, team_a, team_b, scorecard FROM matches WHERE id = $1", [id]);
    if (m.rows.length === 0) return res.status(404).json({ error: "Match not found" });
    const match = m.rows[0];

    // The two most recent innings that have balls. (The demo match keeps looping, so the numbers keep growing.)
    const inns = await pool.query("SELECT DISTINCT innings FROM balls WHERE match_id = $1 ORDER BY innings DESC LIMIT 2", [id]);
    let data: Reply;
    if (inns.rows.length > 0) {
      const wanted = inns.rows.map((r) => Number(r.innings)).sort((a, b) => a - b);
      const balls = await pool.query(
        `SELECT innings, batter, bowler, runs, extras, extra_type, is_legal, is_wicket
           FROM balls WHERE match_id = $1 AND innings = ANY($2::int[]) ORDER BY seq`,
        [id, wanted]
      );
      const rows = balls.rows as BallRow[];
      data = {
        matchId: id,
        source: "live",
        innings: wanted.map((n) =>
          // odd innings: the first team bats, even innings: the second team bats
          summarizeInnings(rows.filter((r) => Number(r.innings) === n), n % 2 === 1 ? match.team_a : match.team_b)
        ),
      };
    } else if (match.scorecard && Array.isArray(match.scorecard.innings)) {
      data = { matchId: id, source: "sample", innings: match.scorecard.innings as InningsSummary[] };
    } else {
      data = { matchId: id, source: "none", innings: [] };
    }
    cache.set(id, { at: Date.now(), data });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
