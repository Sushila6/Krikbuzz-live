import { Router } from "express";
import { randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../config/db";
import { requireAuth, requireAdmin } from "../middleware/auth";
import { toEmbedUrl } from "../services/embed";

const router = Router();
router.use(requireAuth, requireAdmin); // every route below is admin only, enforced on the server

router.get("/stats", async (_req, res) => {
  try {
    const { rows } = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM users)                              AS users,
        (SELECT COUNT(*) FROM users WHERE role = 'admin')         AS admins,
        (SELECT COUNT(*) FROM balls)                              AS balls,
        (SELECT COUNT(*) FROM predictions)                        AS predictions,
        (SELECT COUNT(*) FROM chat_messages)                      AS chat_messages,
        (SELECT COUNT(*) FROM news)                               AS news,
        (SELECT COUNT(*) FROM matches WHERE status = 'upcoming')  AS upcoming`);
    const r = rows[0];
    res.json({
      users: Number(r.users), admins: Number(r.admins), balls: Number(r.balls),
      predictions: Number(r.predictions), chatMessages: Number(r.chat_messages),
      news: Number(r.news), upcoming: Number(r.upcoming),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/users", async (req, res) => {
  try {
    const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 200) {
      return res.status(400).json({ error: "limit must be an integer from 1 to 200" });
    }
    const { rows } = await pool.query(
      "SELECT id, email, name, role, created_at FROM users ORDER BY id DESC LIMIT $1", // never the hash
      [limit]
    );
    res.json({
      users: rows.map((r) => ({
        id: Number(r.id), email: r.email as string, name: r.name as string,
        role: r.role as "fan" | "admin", createdAt: r.created_at as string,
      })),
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/users/:id/role", async (req, res) => {
  const parsed = z.object({ role: z.enum(["fan", "admin"]) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "role must be fan or admin" });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
  if (id === req.user!.id) return res.status(400).json({ error: "You cannot change your own role" });
  try {
    const { rows } = await pool.query(
      "UPDATE users SET role = $2 WHERE id = $1 RETURNING id, email, name, role",
      [id, parsed.data.role]
    );
    if (rows.length === 0) return res.status(404).json({ error: "User not found" });
    res.json({ user: { ...rows[0], id: Number(rows[0].id) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// An admin sets a new password for a fan who lost both the password and the recovery code.
// The admin never sees the old password. Tell the fan the new one in person and ask them to change it.
router.post("/users/:id/password", async (req, res) => {
  const parsed = z.object({ password: z.string().min(8).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "The new password must be at least 8 characters" });
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) return res.status(400).json({ error: "Invalid id" });
  if (id === req.user!.id) return res.status(400).json({ error: "Use the Account page to change your own password" });
  try {
    const hash = await bcrypt.hash(parsed.data.password, 10);
    const { rows } = await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1 RETURNING id, email, name", [id, hash]);
    if (rows.length === 0) return res.status(404).json({ error: "User not found" });
    res.json({ user: { ...rows[0], id: Number(rows[0].id) } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

// ---------- fixtures ----------
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 10) || "team";

const fixtureSchema = z.object({
  teamA: z.string().trim().min(2).max(40),
  teamB: z.string().trim().min(2).max(40),
  series: z.string().trim().max(80).optional(),
  venue: z.string().trim().max(80).optional(),
  format: z.enum(["T20", "ODI", "Test"]).default("T20"),
  scheduledAt: z.string().datetime({ offset: true }),
  gender: z.enum(["men", "women"]).default("men"),
  tournamentId: z.number().int().positive().nullable().optional(),
});

router.post("/matches", async (req, res) => {
  const parsed = fixtureSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors });
  }
  const f = parsed.data;
  if (f.teamA.toLowerCase() === f.teamB.toLowerCase()) {
    return res.status(400).json({ error: "The two teams must be different" });
  }
  const id = `${slug(f.teamA)}-v-${slug(f.teamB)}-${randomBytes(2).toString("hex")}`;
  try {
    const { rows } = await pool.query(
      `INSERT INTO matches (id, team_a, team_b, status, series, venue, format, scheduled_at, gender, tournament_id)
       VALUES ($1, $2, $3, 'upcoming', $4, $5, $6, $7, $8, $9) RETURNING *`,
      [id, f.teamA, f.teamB, f.series ?? null, f.venue ?? null, f.format, f.scheduledAt, f.gender, f.tournamentId ?? null]
    );
    res.status(201).json({ match: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

const patchSchema = z.object({
  status: z.enum(["upcoming", "live", "completed"]).optional(),
  streamUrl: z.string().trim().max(300).nullable().optional(),
  highlightsUrl: z.string().trim().max(300).nullable().optional(),
  scheduledAt: z.string().datetime({ offset: true }).optional(),
  venue: z.string().trim().max(80).optional(),
  series: z.string().trim().max(80).optional(),
  result: z.string().trim().max(120).nullable().optional(),
  outcome: z.enum(["result", "tie", "no_result"]).nullable().optional(),
  winner: z.string().trim().max(60).nullable().optional(),
  tossWinner: z.string().trim().max(60).nullable().optional(),
  tossDecision: z.enum(["bat", "bowl"]).nullable().optional(),
  umpire1: z.string().trim().max(60).nullable().optional(),
  umpire2: z.string().trim().max(60).nullable().optional(),
  thirdUmpire: z.string().trim().max(60).nullable().optional(),
  matchReferee: z.string().trim().max(60).nullable().optional(),
  pitchReport: z.string().trim().max(600).nullable().optional(),
  weatherPlace: z.string().trim().max(80).nullable().optional(),
  superOver: z.string().trim().max(120).nullable().optional(),
});

router.patch("/matches/:id", async (req, res) => {
  const parsed = patchSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors });
  }
  const b = parsed.data;

  const sets: string[] = [];
  const vals: unknown[] = [];
  const add = (column: string, value: unknown) => {
    vals.push(value);
    sets.push(`${column} = $${vals.length}`); // column names are fixed in this file, never user input
  };

  if (b.status !== undefined) add("status", b.status);
  if (b.scheduledAt !== undefined) add("scheduled_at", b.scheduledAt);
  if (b.venue !== undefined) add("venue", b.venue);
  if (b.series !== undefined) add("series", b.series);
  if (b.result !== undefined) add("result", b.result);
  if (b.outcome !== undefined) add("outcome", b.outcome);
  if (b.winner !== undefined || b.outcome !== undefined) {
    // a winner is only kept for a normal result, and must be one of the two teams
    const cur = await pool.query("SELECT team_a, team_b FROM matches WHERE id = $1", [req.params.id]);
    if (cur.rows.length === 0) return res.status(404).json({ error: "Match not found" });
    const winner = b.outcome && b.outcome !== "result" ? null : b.winner ?? null;
    if (winner !== null && winner !== cur.rows[0].team_a && winner !== cur.rows[0].team_b) {
      return res.status(400).json({ error: "The winner must be one of the two teams" });
    }
    if (b.outcome === "result" && winner === null) {
      return res.status(400).json({ error: "Choose the winning team" });
    }
    add("winner", winner);
  }
  if (b.streamUrl !== undefined) {
    if (b.streamUrl === null || b.streamUrl === "") add("stream_url", null);
    else {
      const embed = toEmbedUrl(b.streamUrl);
      if (!embed) return res.status(400).json({ error: "Paste a YouTube link (watch, live, youtu.be or embed)" });
      add("stream_url", embed);
    }
  }
  if (b.highlightsUrl !== undefined) {
    if (b.highlightsUrl === null || b.highlightsUrl === "") add("highlights_url", null);
    else {
      const embed = toEmbedUrl(b.highlightsUrl);
      if (!embed) return res.status(400).json({ error: "Paste a YouTube link for the highlights video" });
      add("highlights_url", embed);
    }
  }
  const blank = (v: string | null | undefined) => (v === undefined ? undefined : v === null || v === "" ? null : v);
  const info: [string, string | null | undefined][] = [
    ["toss_decision", blank(b.tossDecision)],
    ["umpire1", blank(b.umpire1)],
    ["umpire2", blank(b.umpire2)],
    ["third_umpire", blank(b.thirdUmpire)],
    ["match_referee", blank(b.matchReferee)],
    ["pitch_report", blank(b.pitchReport)],
    ["weather_place", blank(b.weatherPlace)],
    ["super_over", blank(b.superOver)],
  ];
  for (const [col, v] of info) if (v !== undefined) add(col, v);
  if (b.tossWinner !== undefined) {
    const tw = blank(b.tossWinner);
    if (tw !== null && tw !== undefined) {
      const cur = await pool.query("SELECT team_a, team_b FROM matches WHERE id = $1", [req.params.id]);
      if (cur.rows.length === 0) return res.status(404).json({ error: "Match not found" });
      if (tw !== cur.rows[0].team_a && tw !== cur.rows[0].team_b) return res.status(400).json({ error: "The toss winner must be one of the two teams" });
    }
    add("toss_winner", tw);
  }
  if (sets.length === 0) return res.status(400).json({ error: "Nothing to update" });

  vals.push(req.params.id);
  try {
    const { rows } = await pool.query(
      `UPDATE matches SET ${sets.join(", ")} WHERE id = $${vals.length} RETURNING *`,
      vals
    );
    if (rows.length === 0) return res.status(404).json({ error: "Match not found" });
    res.json({ match: rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.delete("/matches/:id", async (req, res) => {
  if (req.params.id === "demo") return res.status(400).json({ error: "The demo match cannot be deleted" });
  try {
    const r = await pool.query("DELETE FROM matches WHERE id = $1 AND status = 'upcoming'", [req.params.id]);
    if (r.rowCount === 0) return res.status(404).json({ error: "No upcoming match with that id" });
    res.status(204).end();
  } catch (err: any) {
    if (err.code === "23503") return res.status(409).json({ error: "This match already has data" });
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
