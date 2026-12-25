// "Sign in with Google". The browser gets a signed ID token from Google; the server checks it.
// No Google secret is needed for this flow, only the public client id (GOOGLE_CLIENT_ID).
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { pool } from "../config/db";
import { signToken } from "../middleware/auth";

export interface GoogleProfile {
  email: string;
  name: string;
}

export type GoogleVerifier = (credential: string) => Promise<GoogleProfile | null>;

export const googleEnabled = () => Boolean(process.env.GOOGLE_CLIENT_ID);

let client: OAuth2Client | null = null;

/** Real check against Google. Returns null for anything that is not a valid, verified Google sign-in. */
export const verifyGoogleToken: GoogleVerifier = async (credential) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return null;
  client ??= new OAuth2Client(clientId);
  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const p = ticket.getPayload();
    if (!p || !p.email || p.email_verified !== true) return null;
    return { email: p.email.toLowerCase(), name: (p.name || p.email.split("@")[0]).slice(0, 60) };
  } catch {
    return null;
  }
};

export interface GoogleLogin {
  token: string;
  created: boolean;
  user: { id: number; email: string; name: string; role: "fan" | "admin" };
}

/** Finds the account for this email, or creates a FAN account. A Google sign-in can never create an admin. */
export async function loginWithGoogle(p: GoogleProfile): Promise<GoogleLogin> {
  let found = await pool.query("SELECT id, email, name, role FROM users WHERE email = $1", [p.email]);
  let created = false;
  if (found.rowCount === 0) {
    const unusable = await bcrypt.hash(randomBytes(32).toString("hex"), 10); // nobody knows this password
    const ins = await pool.query(
      `INSERT INTO users (email, password_hash, name, role) VALUES ($1, $2, $3, 'fan')
       ON CONFLICT (email) DO NOTHING RETURNING id, email, name, role`,
      [p.email, unusable, p.name]
    );
    created = (ins.rowCount ?? 0) > 0;
    found = created ? ins : await pool.query("SELECT id, email, name, role FROM users WHERE email = $1", [p.email]);
  }
  const u = found.rows[0];
  const user = { id: Number(u.id), email: u.email as string, name: u.name as string, role: u.role as "fan" | "admin" };
  return { token: signToken(user.id), created, user };
}
