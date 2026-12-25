// Forgot password without email.
// Each account holds a RECOVERY CODE (20 random characters, about 100 bits). The person saves it when they
// sign up, or generates one on the Account page. With the email and the code they can set a new password.
// A code works once: using it replaces it with a new one. Only a keyed hash of the code is stored.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { pool } from "../config/db";

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // no I, L, O, U: hard to confuse when copying by hand

export function newRecoveryCode(): string {
  const b = randomBytes(20);
  let s = "";
  for (let i = 0; i < 20; i++) s += ALPHABET[b[i] & 31]; // 256 is a multiple of 32, so every letter is equally likely
  return s.match(/.{5}/g)!.join("-");
}

/** Accepts lower case, spaces and dashes. Treats O as 0 and I or L as 1, like most people mistype. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/[^0-9A-Z]/g, "").replace(/O/g, "0").replace(/[IL]/g, "1");
}

export function hashCode(normalized: string): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return createHmac("sha256", secret).update(normalized).digest("hex");
}

/** Makes a new code for this account (the old one stops working) and returns it. Shown to the person once. */
export async function issueRecoveryCode(userId: number): Promise<string> {
  const code = newRecoveryCode();
  await pool.query("UPDATE users SET recovery_hash = $1 WHERE id = $2", [hashCode(normalizeCode(code)), userId]);
  return code;
}

export type RecoverResult = { ok: true; newCode: string } | { ok: false };

/** The same answer for "no such email", "no code set" and "wrong code", so nobody can probe for accounts. */
export async function recoverPassword(email: string, rawCode: string, newPassword: string): Promise<RecoverResult> {
  const norm = normalizeCode(rawCode);
  const given = hashCode(norm);
  const found = await pool.query("SELECT id, recovery_hash FROM users WHERE email = $1", [email]);
  const row = found.rows[0] as { id: number; recovery_hash: string | null } | undefined;
  const stored = row?.recovery_hash ?? hashCode("no-code-set");
  const a = Buffer.from(given);
  const b = Buffer.from(stored);
  const match = !!row && !!row.recovery_hash && norm.length === 20 && a.length === b.length && timingSafeEqual(a, b);
  if (!match || !row) return { ok: false };

  const newCode = newRecoveryCode();
  const hash = await bcrypt.hash(newPassword, 10);
  // Single use: this only succeeds while the old code is still the stored one
  const upd = await pool.query(
    "UPDATE users SET password_hash = $1, recovery_hash = $2 WHERE id = $3 AND recovery_hash = $4 RETURNING id",
    [hash, hashCode(normalizeCode(newCode)), row.id, row.recovery_hash]
  );
  if (upd.rows.length === 0) return { ok: false };
  return { ok: true, newCode };
}
