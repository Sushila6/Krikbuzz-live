import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { optionalAuth } from "../middleware/auth";
import { askLimiter } from "../middleware/rateLimit";
import { askMatch } from "../services/askMatch";
import { answerCricket } from "../services/cricketKnowledge";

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
    const question = parsed.data.question;
    const { rowCount } = await pool.query("SELECT 1 FROM matches WHERE id = $1", [matchId]);
    if (!rowCount) return res.status(404).json({ error: "Match not found" });

    // 1. Questions about THIS match are answered from your real data (no invented stats)
    let result: any = null;
    try {
      result = await askMatch(matchId, question);
    } catch (err) {
      console.warn("[ask] askMatch failed, trying general cricket AI", err);
    }
    if (result?.answerable) return res.json(result);

    // 2. Anything else about cricket: rules, players, records, history, tactics
    const ai = await answerCricket(question);
    if (ai) {
      return res.json({
        answer: ai.answer,
        answerable: true,
        source: "cricket-knowledge",
        sources: ai.sources,
      });
    }

    // 3. The AI is unavailable: return what askMatch said, or a clear message
    if (result) return res.json(result);
    return res.status(503).json({ error: "The AI is busy. Try again in a moment.", code: "AI_UNAVAILABLE" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;