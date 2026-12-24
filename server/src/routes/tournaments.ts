import { Router } from "express";
import { pool } from "../config/db";
import { computeStandings, type StandingMatch } from "../services/standings";

const router = Router();

export const MATCH_COLUMNS =
  "id, team_a, team_b, status, series, venue, format, scheduled_at, stream_url, result, gender, tournament_id, outcome, winner";

// The database driver turns DATE columns into JavaScript Date objects, which broke the dates.
// So the SQL below formats them as plain 'YYYY-MM-DD' text before they leave the database.
const TOURNAMENT_COLUMNS = `t.id, t.slug, t.name, t.gender, t.format, t.kind,
  to_char(t.start_date, 'YYYY-MM-DD') AS start_date, to_char(t.end_date, 'YYYY-MM-DD') AS end_date,
  t.location, t.note, t.is_sample`;

function toTournament(r: any) {
  const today = new Date().toISOString().slice(0, 10);
  const start = r.start_date ? String(r.start_date).slice(0, 10) : null;
  const end = r.end_date ? String(r.end_date).slice(0, 10) : null;
  let status: "upcoming" | "live" | "completed" = "upcoming";
  if (end && end < today) status = "completed";
  else if (start && start <= today) status = "live";
  return {
    id: Number(r.id),
    slug: r.slug as string,
    name: r.name as string,
    gender: r.gender as "men" | "women",
    format: r.format as string,
    kind: r.kind as "league" | "series" | "world_cup",
    startDate: start,
    endDate: end,
    location: (r.location ?? null) as string | null,
    note: (r.note ?? null) as string | null,
    isSample: Boolean(r.is_sample),
    status,
    teamCount: r.team_count === undefined ? undefined : Number(r.team_count),
    matchCount: r.match_count === undefined ? undefined : Number(r.match_count),
  };
}

router.get("/", async (req, res) => {
  const gender = req.query.gender;
  if (gender !== undefined && gender !== "men" && gender !== "women") {
    return res.status(400).json({ error: "gender must be men or women" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT ${TOURNAMENT_COLUMNS},
              (SELECT COUNT(*) FROM tournament_teams tt WHERE tt.tournament_id = t.id) AS team_count,
              (SELECT COUNT(*) FROM matches m WHERE m.tournament_id = t.id)            AS match_count
         FROM tournaments t
        WHERE ($1::text IS NULL OR t.gender = $1)
        ORDER BY t.start_date NULLS LAST, t.id`,
      [gender ?? null]
    );
    res.json({ tournaments: rows.map(toTournament) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:slug", async (req, res) => {
  try {
    const t = await pool.query(`SELECT ${TOURNAMENT_COLUMNS} FROM tournaments t WHERE t.slug = $1`, [req.params.slug]);
    if (t.rows.length === 0) return res.status(404).json({ error: "Tournament not found" });
    const id = t.rows[0].id;
    const [teams, matches] = await Promise.all([
      pool.query(
        `SELECT tm.id, tm.name, tm.short_name, tm.gender
           FROM tournament_teams tt JOIN teams tm ON tm.id = tt.team_id
          WHERE tt.tournament_id = $1 ORDER BY tm.name`,
        [id]
      ),
      pool.query(`SELECT ${MATCH_COLUMNS} FROM matches WHERE tournament_id = $1 ORDER BY scheduled_at NULLS LAST, id`, [id]),
    ]);
    res.json({
      tournament: toTournament(t.rows[0]),
      teams: teams.rows.map((r) => ({ id: Number(r.id), name: r.name, shortName: r.short_name, gender: r.gender })),
      matches: matches.rows,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:slug/standings", async (req, res) => {
  try {
    const t = await pool.query("SELECT id, kind FROM tournaments WHERE slug = $1", [req.params.slug]);
    if (t.rows.length === 0) return res.status(404).json({ error: "Tournament not found" });
    const id = t.rows[0].id;
    const [teams, matches] = await Promise.all([
      pool.query(
        `SELECT tm.name FROM tournament_teams tt JOIN teams tm ON tm.id = tt.team_id WHERE tt.tournament_id = $1`,
        [id]
      ),
      pool.query(
        `SELECT team_a, team_b, outcome, winner, a_runs, a_balls, b_runs, b_balls
           FROM matches WHERE tournament_id = $1 AND status = 'completed' AND outcome IS NOT NULL`,
        [id]
      ),
    ]);
    const table = computeStandings(
      teams.rows.map((r) => r.name as string),
      matches.rows as StandingMatch[]
    );
    res.json({ kind: t.rows[0].kind, table });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;