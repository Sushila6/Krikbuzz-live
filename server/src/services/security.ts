// Forgot password without email, using a security question.
// The person picks a question and types an answer when they sign up (or later on the Account page).
// To reset: email + answer + new password. The answer is stored only as a bcrypt hash.
import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { pool } from "../config/db";

// A fixed list, so nobody can pick a question whose answer is public (like "your name").
export const QUESTIONS = [
  "What was the name of your first school?",
  "What is the name of the town where you were born?",
  "What was your childhood nickname?",
  "What is your favourite cricketer's name?",
  "What was the name of your first pet?",
  "What is your mother's first name?",
] as const;

/** Ignore case, extra spaces and punctuation, so "  Green Park!" matches "green park". */
export function normalizeAnswer(raw: string): string {
  return raw.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function isValidQuestion(q: string): boolean {
  return (QUESTIONS as readonly string[]).includes(q);
}

/** Returns the person's question. For unknown emails (or no question set) it returns a believable
 *  fixed question, so the page does not reveal which emails have accounts. */
export async function questionFor(email: string): Promise<string> {
  const { rows } = await pool.query("SELECT security_question, security_answer_hash FROM users WHERE email = $1", [email]);
  if (rows[0]?.security_question && rows[0]?.security_answer_hash) return rows[0].security_question as string;
  const n = createHash("sha256").update(email).digest()[0];
  return QUESTIONS[n % QUESTIONS.length];
}

export async function setSecurity(userId: number, question: string, answer: string): Promise<void> {
  const hash = await bcrypt.hash(normalizeAnswer(answer), 10);
  await pool.query("UPDATE users SET security_question = $1, security_answer_hash = $2 WHERE id = $3", [question, hash, userId]);
}

/** true only if the email exists, has a question set, the answer is right, and the password was changed. */
export async function resetWithAnswer(email: string, answer: string, newPassword: string): Promise<boolean> {
  const { rows } = await pool.query("SELECT id, security_answer_hash FROM users WHERE email = $1", [email]);
  const row = rows[0];
  // Always run one bcrypt compare, so a wrong email takes about as long as a wrong answer.
  const dummy = "$2a$10$CwTycUXWue0Thq9StjUM0uJ8.7pV3xYb5xU0QnR8m1k0yQqJ0lYtG";
  const ok = await bcrypt.compare(normalizeAnswer(answer), row?.security_answer_hash ?? dummy);
  if (!row?.security_answer_hash || !ok) return false;
  const hash = await bcrypt.hash(newPassword, 10);
  await pool.query("UPDATE users SET password_hash = $1 WHERE id = $2", [hash, row.id]);
  return true;
}
