import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { pool } from "../config/db";

export interface AuthUser {
  id: number;
  email: string;
  name: string;
  role: "fan" | "admin";
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(userId: number): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error("JWT_SECRET is not set");
  return jwt.sign({ sub: String(userId) }, secret, { expiresIn: "7d" });
}

// Used by both HTTP middleware and (later) the WebSocket hub
export async function userFromToken(token: string): Promise<AuthUser | null> {
  try {
    const secret = process.env.JWT_SECRET;
    if (!secret) return null;
    const payload = jwt.verify(token, secret) as { sub: string };
    const { rows } = await pool.query(
      "SELECT id, email, name, role FROM users WHERE id = $1",
      [payload.sub]
    );
    if (rows.length === 0) return null;
    return { ...rows[0], id: Number(rows[0].id) } as AuthUser;
  } catch {
    return null;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || "";
  const [scheme, token] = header.split(" ");
  if (scheme !== "Bearer" || !token) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  const user = await userFromToken(token);
  if (!user) return res.status(401).json({ error: "Invalid or expired token" });
  req.user = user;
  next();
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: "Not authenticated" });
  if (req.user.role !== "admin") return res.status(403).json({ error: "Admin only" });
  next();
}
// Lets anonymous requests through, but rejects a token that is present and invalid
export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header) return next();
  const [scheme, token] = header.split(" ");
  const user = scheme === "Bearer" && token ? await userFromToken(token) : null;
  if (!user) return res.status(401).json({ error: "Invalid or expired token" });
  req.user = user;
  next();
}