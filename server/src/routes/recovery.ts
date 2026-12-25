import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../config/db";
import { requireAuth } from "../middleware/auth";
import { SlidingWindowLimiter } from "../middleware/rateLimit";
import { QUESTIONS, isValidQuestion, normalizeAnswer, questionFor, resetWithAnswer, setSecurity } from "../services/security";

const router = Router();
const WINDOW = 15 * 60_000;
const ipLimit = new SlidingWindowLimiter(Number(process.env.RECOVER_IP_LIMIT) || 30, WINDOW);
const emailLimit = new SlidingWindowLimiter(5, WINDOW); // five answer guesses per email, then wait
const accountLimiter = new SlidingWindowLimiter(10, WINDOW);

const emailField = z.string().trim().toLowerCase().email().max(254);
const answerField = z.string().trim().min(2).max(100).refine((a) => normalizeAnswer(a).length >= 2, "Answer is too short");

function tooMany(res: import("express").Response, sec: number, msg: string) {
  res.set("Retry-After", String(sec));
  return res.status(429).json({ error: msg, retryAfterSec: sec });
}

// GET /api/auth/security-questions -> { questions }  (the list shown at signup)
router.get("/security-questions", (_req, res) => res.json({ questions: QUESTIONS }));

// POST /api/auth/security-question { email } -> { question }
router.post("/security-question", async (req, res) => {
  const ip = ipLimit.check(`ip:${req.ip}`);
  if (!ip.allowed) return tooMany(res, ip.retryAfterSec, "Too many attempts. Try again later.");
  const parsed = z.object({ email: emailField }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid email" });
  try {
    return res.json({ question: await questionFor(parsed.data.email) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// POST /api/auth/recover { email, answer, password }
router.post("/recover", async (req, res) => {
  const ip = ipLimit.check(`ip:${req.ip}`);
  if (!ip.allowed) return tooMany(res, ip.retryAfterSec, "Too many attempts. Try again later.");
  const parsed = z.object({ email: emailField, answer: answerField, password: z.string().min(8).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your email, your answer and a new password of at least 8 characters" });
  const { email, answer, password } = parsed.data;
  const em = emailLimit.check(`email:${email}`);
  if (!em.allowed) return tooMany(res, em.retryAfterSec, "Too many attempts for this email. Try again in a few minutes.");
  try {
    const ok = await resetWithAnswer(email, answer, password);
    if (!ok) return res.status(400).json({ error: "The email or the answer is not correct" });
    return res.json({ message: "Password changed." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// POST /api/auth/security { question, answer }   (signed in; used right after signup)
router.post("/security", requireAuth, async (req, res) => {
  const lim = accountLimiter.check(`sec:${req.user!.id}`);
  if (!lim.allowed) return tooMany(res, lim.retryAfterSec, "Too many attempts. Try again later.");
  const parsed = z.object({ question: z.string(), answer: answerField, currentPassword: z.string().max(100).optional() }).safeParse(req.body);
  if (!parsed.success || !isValidQuestion(parsed.data.question)) return res.status(400).json({ error: "Choose a question and type an answer" });
  try {
    const { rows } = await pool.query("SELECT security_answer_hash FROM users WHERE id = $1", [req.user!.id]);
    // Changing an existing answer needs the current password, so a stolen login cannot lock the owner out.
    if (rows[0]?.security_answer_hash) {
      const pw = parsed.data.currentPassword;
      const { rows: u } = await pool.query("SELECT password_hash FROM users WHERE id = $1", [req.user!.id]);
      const ok = pw && u[0]?.password_hash && (await bcrypt.compare(pw, u[0].password_hash));
      if (!ok) return res.status(400).json({ error: "Your current password is not correct" });
    }
    await setSecurity(req.user!.id, parsed.data.question, parsed.data.answer);
    return res.json({ message: "Security question saved." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// GET /api/auth/security (signed in) -> { question | null }
router.get("/security", requireAuth, async (req, res) => {
  try {
    const { rows } = await pool.query("SELECT security_question, security_answer_hash FROM users WHERE id = $1", [req.user!.id]);
    return res.json({ question: rows[0]?.security_answer_hash ? rows[0].security_question : null });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

// POST /api/auth/password { currentPassword, newPassword }   (signed in)
router.post("/password", requireAuth, async (req, res) => {
  const lim = accountLimiter.check(`pw:${req.user!.id}`);
  if (!lim.allowed) return tooMany(res, lim.retryAfterSec, "Too many attempts. Try again later.");
  const parsed = z.object({ currentPassword: z.string().min(1).max(100), newPassword: z.string().min(8).max(100) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your current password and a new one of at least 8 characters" });
  try {
    const { rows } = await pool.query("SELECT password_hash FROM users WHERE id = $1", [req.user!.id]);
    const ok = rows[0]?.password_hash && (await bcrypt.compare(parsed.data.currentPassword, rows[0].password_hash));
    if (!ok) return res.status(400).json({ error: "Your current password is not correct" });
    await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [await bcrypt.hash(parsed.data.newPassword, 10), req.user!.id]);
    return res.json({ message: "Password changed." });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

export default router;
