import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { optionalAuth } from "../middleware/auth";
import { askLimiter } from "../middleware/rateLimit";
import { askMatch } from "../services/askMatch";

const router = Router();

const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2060\uFEFF]/g;
const askSchema = z.object({
  question: z
    .string()
    .transform((s) => s.replace(CONTROL, "").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(3).max(300)),
});

router.post("/:id/ask", optionalAuth, async (req, res) => {
  const key = req.user ? `u:${req.user.id}` : `ip:${req.ip}`;
  const limit = askLimiter.check(key);
  if (!limit.allowed) {
    res.set("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({
      error: `Too many questions. Try again in ${limit.retryAfterSec}s.`,
      code: "RATE_LIMITED",
    });
  }

  const parsed = askSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Question must be 3 to 300 characters", code: "INVALID_QUESTION" });
  }

  try {
    const matchId = String(req.params.id);
    const { rowCount } = await pool.query("SELECT 1 FROM matches WHERE id = $1", [matchId]);
    if (!rowCount) return res.status(404).json({ error: "Match not found" });

    const result = await askMatch(matchId, parsed.data.question);
    res.json(result); // { answer, answerable, source }
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;