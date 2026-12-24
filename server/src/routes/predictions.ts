import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth";
import {
  placePrediction, getOpenOver, getLeaderboard, getUserPredictions,
} from "../services/predictions";
import { pool } from "../config/db";

const router = Router();

const predictionSchema = z.object({
  innings: z.coerce.number().int().min(1),
  over: z.coerce.number().int().min(0).max(19),
  bucket: z.enum(["0-5", "6-10", "11+"]),
});

async function matchExists(id: string): Promise<boolean> {
  const { rowCount } = await pool.query("SELECT 1 FROM matches WHERE id = $1", [id]);
  return (rowCount ?? 0) > 0;
}

// Which over can fans predict right now?
router.get("/:id/predictions/open", async (req, res) => {
  const matchId = String(req.params.id);
  try {
    if (!(await matchExists(matchId))) {
      return res.status(404).json({ error: "Match not found" });
    }
    const open = await getOpenOver(matchId);
    res.json(open ? { matchId, open: true, ...open } : { matchId, open: false });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id/predictions/mine", requireAuth, async (req, res) => {
  const matchId = String(req.params.id);
  try {
    const predictions = await getUserPredictions(matchId, req.user!.id);
    res.json({ predictions });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.post("/:id/predictions", requireAuth, async (req, res) => {
  const matchId = String(req.params.id);
  const parsed = predictionSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ error: "Invalid input", details: parsed.error.flatten().fieldErrors });
  }
  try {
    const { innings, over, bucket } = parsed.data;
    const result = await placePrediction(req.user!.id, matchId, innings, over, bucket);
    if (!result.ok) {
      return res.status(result.status).json({ error: result.error, code: result.code });
    }
    res.status(201).json({ prediction: result.prediction });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

router.get("/:id/leaderboard", async (req, res) => {
  const matchId = String(req.params.id);
  try {
    if (!(await matchExists(matchId))) {
      return res.status(404).json({ error: "Match not found" });
    }
    res.json({ matchId, leaderboard: await getLeaderboard(matchId) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;