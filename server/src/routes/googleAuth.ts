import { Router } from "express";
import { z } from "zod";
import { otpVerifyLimiter } from "../middleware/rateLimit";
import { googleEnabled, loginWithGoogle, verifyGoogleToken, type GoogleVerifier } from "../services/google";

const bodySchema = z.object({ credential: z.string().min(20).max(4000) });

// The verifier can be replaced in tests, so no real Google call is needed there.
export function makeGoogleRouter(verify: GoogleVerifier = verifyGoogleToken) {
  const router = Router();

  // The page asks this to decide whether to show the Google button.
  router.get("/config", (_req, res) => res.json({ enabled: googleEnabled() }));

  router.post("/", async (req, res) => {
    if (!googleEnabled()) return res.status(503).json({ error: "Google sign-in is not set up on this server" });
    const limit = otpVerifyLimiter.check(`google:${req.ip}`);
    if (!limit.allowed) {
      res.set("Retry-After", String(limit.retryAfterSec));
      return res.status(429).json({ error: "Too many attempts. Try again later." });
    }
    const parsed = bodySchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "Missing Google sign-in" });
    try {
      const profile = await verify(parsed.data.credential);
      if (!profile) return res.status(401).json({ error: "Google sign-in could not be verified" });
      const r = await loginWithGoogle(profile);
      return res.json({ token: r.token, user: r.user, created: r.created });
    } catch (err) {
      console.error(err);
      return res.status(500).json({ error: "Server error" });
    }
  });

  return router;
}

export default makeGoogleRouter();
