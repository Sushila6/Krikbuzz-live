import { Router } from "express";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pool } from "../config/db";
import { signToken, requireAuth } from "../middleware/auth";
import { otpRequestLimiter, otpVerifyLimiter } from "../middleware/rateLimit";
import { requestOtp, verifyOtp } from "../services/otp";

const router = Router();

const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8).max(100),
  name: z.string().trim().min(1).max(60),
});

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1).max(100),
});

router.post("/signup", async (req, res) => {
  const parsed = signupSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors });
  }
  const { email, password, name } = parsed.data;

  try {
    const hash = await bcrypt.hash(password, 10);
    // role is NOT taken from the request: always 'fan'
    const { rows } = await pool.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'fan')
       RETURNING id, email, name, role`,
      [email, hash, name]
    );
    const user = { ...rows[0], id: Number(rows[0].id) };
    return res.status(201).json({ token: signToken(user.id), user });
  } catch (err: any) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Email already registered" });
    }
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

router.post("/login", async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input" });
  }
  const { email, password } = parsed.data;

  try {
    const { rows } = await pool.query(
      "SELECT id, email, name, role, password_hash FROM users WHERE email = $1",
      [email]
    );
    const row = rows[0];
    // same error for unknown email and wrong password
    const ok = row && (await bcrypt.compare(password, row.password_hash));
    if (!ok) return res.status(401).json({ error: "Invalid email or password" });

    const user = { id: Number(row.id), email: row.email, name: row.name, role: row.role };
    return res.json({ token: signToken(user.id), user });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// ---------- Email OTP (an extra way to sign in; password login above is unchanged) ----------
const otpRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
});

const otpVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/),
  name: z.string().trim().min(1).max(60).optional(),
});

router.post("/otp/request", async (req, res) => {
  const limit = otpRequestLimiter.check(`ip:${req.ip}`);
  if (!limit.allowed) {
    res.set("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many requests. Try again later.", retryAfterSec: limit.retryAfterSec });
  }
  const parsed = otpRequestSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter a valid email address" });

  try {
    const r = await requestOtp(parsed.data.email);
    if (!r.ok) {
      if (r.retryAfterSec) res.set("Retry-After", String(r.retryAfterSec));
      return res.status(r.status).json({ error: r.error, retryAfterSec: r.retryAfterSec });
    }
    // The same answer whether or not the address already has an account
    return res.json({
      ok: true,
      message: "If the address is valid, a 6-digit code has been sent. It expires in 10 minutes.",
      ...(r.devCode ? { devCode: r.devCode } : {}),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

router.post("/otp/verify", async (req, res) => {
  const limit = otpVerifyLimiter.check(`ip:${req.ip}`);
  if (!limit.allowed) {
    res.set("Retry-After", String(limit.retryAfterSec));
    return res.status(429).json({ error: "Too many attempts. Try again later.", retryAfterSec: limit.retryAfterSec });
  }
  const parsed = otpVerifySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Enter your email and the 6-digit code" });

  try {
    const r = await verifyOtp(parsed.data.email, parsed.data.code, parsed.data.name);
    if (!r.ok) return res.status(r.status).json({ error: r.error });
    return res.json({ token: r.token, user: r.user, created: r.created });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error" });
  }
});

export default router;