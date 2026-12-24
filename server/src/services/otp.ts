import { createHmac, randomBytes, randomInt, timingSafeEqual } from "crypto";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";
import { signToken } from "../middleware/auth";
import { mailEnabled, sendOtpEmail } from "./mailer";

const TTL_MS = 10 * 60_000;
const RESEND_MS = 60_000;
const MAX_ATTEMPTS = 5;

// Only a keyed hash of the code is stored, never the code itself
const hashCode = (email: string, code: string) =>
  createHmac("sha256", process.env.JWT_SECRET ?? "").update(`${email}:${code}`).digest("hex");

export type RequestResult =
  | { ok: true; devCode?: string }
  | { ok: false; status: number; error: string; retryAfterSec?: number };

export async function requestOtp(email: string): Promise<RequestResult> {
  const last = await pool.query(
    "SELECT created_at FROM otp_codes WHERE email = $1 ORDER BY id DESC LIMIT 1",
    [email]
  );
  if (last.rowCount) {
    const age = Date.now() - new Date(last.rows[0].created_at).getTime();
    if (age < RESEND_MS) {
      const wait = Math.ceil((RESEND_MS - age) / 1000);
      return { ok: false, status: 429, error: `Please wait ${wait}s before requesting another code.`, retryAfterSec: wait };
    }
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await pool.query("DELETE FROM otp_codes WHERE created_at < now() - interval '1 day'");
  await pool.query("UPDATE otp_codes SET consumed = TRUE WHERE email = $1 AND NOT consumed", [email]); // one live code at a time
  const ins = await pool.query(
    "INSERT INTO otp_codes (email, code_hash, expires_at) VALUES ($1, $2, $3) RETURNING id",
    [email, hashCode(email, code), new Date(Date.now() + TTL_MS)]
  );

  if (mailEnabled()) {
    try {
      await sendOtpEmail(email, code);
    } catch (err) {
      console.error("[otp] email failed", err);
      await pool.query("UPDATE otp_codes SET consumed = TRUE WHERE id = $1", [ins.rows[0].id]);
      return { ok: false, status: 502, error: "We could not send the email. Please try again shortly." };
    }
    return { ok: true };
  }

  // No SMTP configured: development mode
  console.log(`[otp] SMTP not configured. Code for ${email}: ${code}`);
  return { ok: true, devCode: process.env.NODE_ENV === "production" ? undefined : code };
}

export type VerifyResult =
  | {
      ok: true;
      token: string;
      created: boolean;
      user: { id: number; email: string; name: string; role: "fan" | "admin" };
    }
  | { ok: false; status: number; error: string };

const BAD: VerifyResult = { ok: false, status: 401, error: "Invalid or expired code" };

export async function verifyOtp(email: string, code: string, name?: string): Promise<VerifyResult> {
  const { rows } = await pool.query(
    "SELECT id, code_hash, expires_at FROM otp_codes WHERE email = $1 AND NOT consumed ORDER BY id DESC LIMIT 1",
    [email]
  );
  const row = rows[0];
  if (!row || new Date(row.expires_at).getTime() < Date.now()) return BAD;

  // Count the attempt first, atomically, so parallel guesses cannot beat the limit
  const bump = await pool.query(
    "UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1 AND NOT consumed AND attempts < $2 RETURNING attempts",
    [row.id, MAX_ATTEMPTS]
  );
  if (bump.rowCount === 0) {
    return { ok: false, status: 429, error: "Too many wrong attempts. Request a new code." };
  }

  const a = Buffer.from(hashCode(email, code));
  const b = Buffer.from(row.code_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return BAD;

  // Single use: only one of several parallel correct submissions can consume it
  const used = await pool.query("UPDATE otp_codes SET consumed = TRUE WHERE id = $1 AND NOT consumed RETURNING id", [row.id]);
  if (used.rowCount === 0) return BAD;

  let found = await pool.query("SELECT id, email, name, role FROM users WHERE email = $1", [email]);
  let created = false;
  if (found.rowCount === 0) {
    const display = (name?.trim() || email.split("@")[0]).slice(0, 60);
    // An OTP-only account gets a random password nobody knows
    const unusable = await bcrypt.hash(randomBytes(32).toString("hex"), 10);
    const ins = await pool.query(
      `INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'fan')
       ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role`,
      [email, unusable, display]
    );
    created = (ins.rowCount ?? 0) > 0;
    found = created ? ins : await pool.query("SELECT id, email, name, role FROM users WHERE email = $1", [email]);
  }
  const u = found.rows[0];
  const user = { id: Number(u.id), email: u.email as string, name: u.name as string, role: u.role as "fan" | "admin" };
  return { ok: true, token: signToken(user.id), user, created };
}