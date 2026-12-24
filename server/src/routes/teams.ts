import { Router } from "express";
import { pool } from "../config/db";
import { MATCH_COLUMNS } from "./tournaments";

const router = Router();

router.get("/", async (req, res) => {
  const gender = req.query.gender;
  if (gender !== undefined && gender !== "men" && gender !== "women") {
    return res.status(400).json({ error: "gender must be men or women" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT id, name, short_name, gender FROM teams WHERE ($1::text IS NULL OR gender = $1) ORDER BY name`,
      [gender ?? null]
    );
    res.json({
      teams: rows.map((r) => ({ id: Number(r.id), name: r.name, shortName: r.short_name, gender: r.gender })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id", async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
  try {
    const t = await pool.query("SELECT id, name, short_name, gender FROM teams WHERE id = $1", [id]);
    if (t.rows.length === 0) return res.status(404).json({ error: "Team not found" });
    const team = t.rows[0];
    const [players, matches] = await Promise.all([
      pool.query(
        `SELECT id, name, role, batting_style, bowling_style FROM players WHERE team_id = $1
          ORDER BY CASE role WHEN 'Batter' THEN 1 WHEN 'Wicketkeeper' THEN 2 WHEN 'All-rounder' THEN 3 ELSE 4 END, name`,
        [id]
      ),
      pool.query(
        `SELECT ${MATCH_COLUMNS} FROM matches WHERE team_a = $1 OR team_b = $1
          ORDER BY scheduled_at DESC NULLS LAST LIMIT 12`,
        [team.name]
      ),
    ]);
    res.json({
      team: { id: Number(team.id), name: team.name, shortName: team.short_name, gender: team.gender },
      players: players.rows.map((p) => ({
        id: Number(p.id), name: p.name, role: p.role, battingStyle: p.batting_style, bowlingStyle: p.bowling_style,
      })),
      matches: matches.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
