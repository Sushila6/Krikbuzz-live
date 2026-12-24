import { Router } from "express";
import { z } from "zod";
import { pool } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { chatLimiter } from "../middleware/rateLimit";
import { moderate } from "../services/moderation";
import { saveMessage, listMessages } from "../services/chat";
import { broadcast } from "../ws/hub";

const router = Router();

// strips control and zero-width characters, collapses whitespace, then checks length
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u2060\uFEFF]/g;
const chatSchema = z.object({
  text: z
    .string()
    .transform((s) => s.replace(CONTROL, "").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1).max(280)),
});

async function matchExists(id: string): Promise<boolean> {
  const { rowCount } = await pool.query("SELECT 1 FROM matches WHERE id = $1", [id]);
  return (rowCount ?? 0) > 0;
}

router.post("/:id/chat", requireAuth, async (req, res) => {
  const matchId = String(req.params.id);
  const user = req.user!;
  const limit = chatLimiter.check(String(user.id));
  if (!limit.allowed) {
    res.set("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({
      error: `Too many messages. Try again in ${limit.retryAfterSec}s.`,
      code: "RATE_LIMITED",
      retryAfterSec: limit.retryAfterSec,
    });
  }
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Message must be 1 to 280 characters", code: "INVALID_MESSAGE" });
  }
  const text = parsed.data.text;
  try {
    if (!(await matchExists(matchId))) {
      return res.status(404).json({ error: "Match not found" });
    }
    const verdict = await moderate(text);
    if (!verdict.allowed) {
      console.log(`[chat] blocked user=${user.id} via=${verdict.source} reason=${verdict.reason ?? "-"}`);
      if (verdict.source === "unavailable") {
        return res.status(503).json({ error: "Moderation is unavailable. Try again shortly.", code: "MODERATION_UNAVAILABLE" });
      }
      return res.status(422).json({
        error: "Your message was blocked: abusive or inappropriate content is not allowed.",
        code: "MODERATION_BLOCKED",
      });
    }
    const message = await saveMessage(matchId, user.id, text);
    broadcast(matchId, { type: "chat", ...message });
    res.status(201).json({ message });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id/chat", async (req, res) => {
  const matchId = String(req.params.id);
  try {
    const limit = req.query.limit === undefined ? 50 : Number(req.query.limit);
    const before = req.query.before === undefined ? undefined : Number(req.query.before);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
      return res.status(400).json({ error: "limit must be an integer from 1 to 100" });
    }
    if (before !== undefined && (!Number.isInteger(before) || before < 1)) {
      return res.status(400).json({ error: "before must be a positive integer" });
    }
    if (!(await matchExists(matchId))) {
      return res.status(404).json({ error: "Match not found" });
    }
    res.json({ messages: await listMessages(matchId, limit, before) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;