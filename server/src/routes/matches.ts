import { Router } from "express";
import { pool } from "../config/db";
import { requireAuth, requireAdmin } from "../middleware/auth";
import { getBallsSince, toBallDTO } from "../services/balls";
import { getScoreboardSnapshot } from "../services/scoreboard";
import { simulateBalls } from "../services/simulator";



const STATUSES = ["live", "upcoming", "completed"];
const COLUMNS =
  "id, team_a, team_b, status, series, venue, format, scheduled_at, stream_url, result, gender, tournament_id, outcome, winner";

const router = Router();

async function matchExists(id: string): Promise<boolean> {
  const { rowCount } = await pool.query("SELECT 1 FROM matches WHERE id = $1", [id]);
  return (rowCount ?? 0) > 0;
}

router.get("/", async (req, res) => {
  const status = req.query.status;
  const gender = req.query.gender;
  if (status !== undefined && (typeof status !== "string" || !STATUSES.includes(status))) {
    return res.status(400).json({ error: "status must be live, upcoming or completed" });
  }
  if (gender !== undefined && gender !== "men" && gender !== "women") {
    return res.status(400).json({ error: "gender must be men or women" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM matches
        WHERE ($1::text IS NULL OR status = $1) AND ($2::text IS NULL OR gender = $2)
        ORDER BY (id = 'demo') DESC,
                 CASE WHEN status = 'completed' THEN 1 ELSE 0 END,
                 CASE WHEN status = 'completed' THEN scheduled_at END DESC NULLS LAST,
                 CASE WHEN status <> 'completed' THEN COALESCE(scheduled_at, created_at) END ASC,
                 created_at`,
      [status ?? null, gender ?? null]
    );
    res.json({ matches: rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Every ball after `since` (default 0 = everything), in seq order.
// Extra, not part of the contract: ?last=N returns the latest N balls (used by the UI on first load).
router.get("/:id/balls", async (req, res) => {
  try {
    if (req.query.last !== undefined) {
      const n = Number(req.query.last);
      if (!Number.isInteger(n) || n < 1 || n > 200) {
        return res.status(400).json({ error: "last must be an integer from 1 to 200" });
      }
      if (!(await matchExists(req.params.id))) {
        return res.status(404).json({ error: "Match not found" });
      }
      const { rows } = await pool.query(
        `SELECT * FROM (SELECT * FROM balls WHERE match_id = $1 ORDER BY seq DESC LIMIT $2) t
          ORDER BY seq ASC`,
        [req.params.id, n]
      );
      return res.json({ balls: rows.map(toBallDTO) });
    }

    const raw = req.query.since;
    const since = raw === undefined ? 0 : Number(raw);
    if (!Number.isInteger(since) || since < 0) {
      return res.status(400).json({ error: "since must be a non-negative integer" });
    }
    if (!(await matchExists(req.params.id))) {
      return res.status(404).json({ error: "Match not found" });
    }
    res.json({ balls: await getBallsSince(req.params.id, since) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id/scoreboard", async (req, res) => {
  try {
    if (!(await matchExists(req.params.id))) {
      return res.status(404).json({ error: "Match not found" });
    }
    const snap = await getScoreboardSnapshot(req.params.id);
    res.json({ matchId: req.params.id, innings: snap.innings, lastSeq: snap.lastSeq });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// Admin only. Body (optional): { "balls": 1..60 }. Generates that many balls now.
router.post("/:id/simulate", requireAuth, requireAdmin, async (req, res) => {
  try {
    const matchId = String(req.params.id);
    const count = req.body?.balls === undefined ? 1 : Number(req.body.balls);
    if (!Number.isInteger(count) || count < 1 || count > 60) {
      return res.status(400).json({ error: "balls must be an integer from 1 to 60" });
    }
    if (!(await matchExists(matchId))) {
      return res.status(404).json({ error: "Match not found" });
    }
    const balls = await simulateBalls(matchId, count);
    res.json({ ok: true, generated: balls.length, lastSeq: balls[balls.length - 1].seq });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;