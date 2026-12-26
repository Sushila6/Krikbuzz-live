import { Router } from "express";
import { pool } from "../config/db";
import { weatherFor } from "../services/weather";

const router = Router();

// GET /api/matches/:id/info -> toss, officials, pitch report, super over and (for matches not yet finished) live weather.
router.get("/:id/info", async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, team_a, team_b, status, venue, outcome, toss_winner, toss_decision, umpire1, umpire2, third_umpire,
              match_referee, pitch_report, weather_place, super_over
         FROM matches WHERE id = $1`,
      [req.params.id]
    );
    const m = rows[0];
    if (!m) return res.status(404).json({ error: "Match not found" });
    const weather = m.status === "completed" ? null : await weatherFor(m.weather_place || m.venue);
    res.json({
      toss: m.toss_winner ? { winner: m.toss_winner, decision: m.toss_decision === "bowl" ? "bowl" : "bat" } : null,
      umpires: [m.umpire1, m.umpire2].filter(Boolean),
      thirdUmpire: m.third_umpire ?? null,
      referee: m.match_referee ?? null,
      pitchReport: m.pitch_report ?? null,
      superOver: m.outcome === "tie" || m.super_over ? (m.super_over ?? null) : null,
      tied: m.outcome === "tie",
      weatherPlace: m.weather_place ?? null,
      weather,
      isSample: true, // officials and the pitch report are typed in by an admin, not fetched from a real source
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
