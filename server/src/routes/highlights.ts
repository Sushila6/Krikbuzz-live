import { Router } from "express";
import { pool } from "../config/db";
import { buildMoments, countMoments, type HBall } from "../services/highlights";

const router = Router();

const CACHE_MS = 4000;
const cache = new Map<string, { at: number; data: unknown }>();
const TYPES = new Set(["wicket", "six", "four"]);

// GET /api/matches/:id/highlights?type=wicket|six|four
router.get("/:id/highlights", async (req, res) => {
  const id = req.params.id;
  const type = typeof req.query.type === "string" ? req.query.type : "";
  if (type && !TYPES.has(type)) return res.status(400).json({ error: "type must be wicket, six or four" });

  const key = `${id}|${type}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return res.json(hit.data);

  try {
    const m = await pool.query("SELECT id, highlights_url FROM matches WHERE id = $1", [id]);
    if (m.rows.length === 0) return res.status(404).json({ error: "Match not found" });

    // The demo match loops forever, so only its two latest innings are used. Other matches use every innings.
    const rows = await pool.query(
      id === "demo"
        ? `SELECT seq, innings, batter, bowler, runs, extras, extra_type, is_legal, is_wicket FROM balls
            WHERE match_id = $1 AND innings IN (SELECT DISTINCT innings FROM balls WHERE match_id = $1 ORDER BY innings DESC LIMIT 2)
            ORDER BY innings, seq`
        : `SELECT seq, innings, batter, bowler, runs, extras, extra_type, is_legal, is_wicket FROM balls
            WHERE match_id = $1 ORDER BY innings, seq`,
      [id]
    );
    const all = buildMoments(rows.rows.map((r): HBall => ({
      seq: Number(r.seq),
      innings: Number(r.innings),
      batter: r.batter,
      bowler: r.bowler,
      runs: Number(r.runs ?? 0),
      extras: Number(r.extras ?? 0),
      extra_type: r.extra_type,
      is_legal: r.is_legal !== false,
      is_wicket: r.is_wicket === true,
    })));
    const shown = (type ? all.filter((x) => x.type === type) : all).slice(-150).reverse(); // newest first, at most 150
    const data = { matchId: id, videoUrl: m.rows[0].highlights_url ?? null, counts: countMoments(all), moments: shown };
    cache.set(key, { at: Date.now(), data });
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
