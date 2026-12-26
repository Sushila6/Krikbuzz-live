import { Router } from "express";
import { pool } from "../config/db";
import type { BallRow } from "../services/matchSummary";
import { aiRecap } from "../services/inningsAi";
import { buildFacts, computedRecap, isInningsOver, type Facts, type RecapBall } from "../services/inningsRecap";

const router = Router();

interface Item {
  innings: number;
  battingTeam: string;
  facts: Facts;
  headline: string;
  highlights: string[];
  source: "ai" | "computed";
}

// A finished innings never changes, so its recap is made once and kept.
// If the AI was not available the computed recap is kept only for a minute, then the AI is tried again.
const done = new Map<string, { at: number; item: Item }>();
const RETRY_AI_MS = 60_000;
const inFlight = new Map<string, Promise<Item>>();

async function makeItem(key: string, innings: number, battingTeam: string, rows: RecapBall[], format: string | null): Promise<Item> {
  const hit = done.get(key);
  if (hit && (hit.item.source === "ai" || Date.now() - hit.at < RETRY_AI_MS)) return hit.item;
  const running = inFlight.get(key);
  if (running) return running;
  const p = (async () => {
    const facts = buildFacts(rows, battingTeam, format);
    const ai = await aiRecap(facts);
    const text = ai ?? computedRecap(facts);
    const item: Item = { innings, battingTeam, facts, headline: text.headline, highlights: text.highlights, source: ai ? "ai" : "computed" };
    if (done.size > 200) done.delete(done.keys().next().value as string); // the demo match never stops, so keep the list small
    done.set(key, { at: Date.now(), item });
    return item;
  })().finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}

// GET /api/matches/:id/innings-summary -> { summaries: [...] } for every innings that has ended (the last 3 at most)
router.get("/:id/innings-summary", async (req, res) => {
  const id = req.params.id;
  try {
    const m = await pool.query("SELECT id, team_a, team_b, format FROM matches WHERE id = $1", [id]);
    if (m.rows.length === 0) return res.status(404).json({ error: "Match not found" });
    const match = m.rows[0];
    const inns = await pool.query("SELECT DISTINCT innings FROM balls WHERE match_id = $1 ORDER BY innings DESC LIMIT 3", [id]);
    const list = inns.rows.map((r) => Number(r.innings)).sort((a, b) => a - b);
    if (list.length === 0) return res.json({ matchId: id, summaries: [] });
    const balls = await pool.query(
      `SELECT seq, innings, batter, bowler, runs, extras, extra_type, is_legal, is_wicket
         FROM balls WHERE match_id = $1 AND innings = ANY($2::int[]) ORDER BY seq`,
      [id, list]
    );
    const all = balls.rows as RecapBall[];
    const latest = list[list.length - 1];
    const out: Item[] = [];
    for (const n of list) {
      const rows = all.filter((r) => Number(r.innings) === n) as (RecapBall & BallRow)[];
      if (!isInningsOver(rows, match.format, n < latest)) continue;
      // odd innings: the first team bats, even innings: the second team bats
      const team = n % 2 === 1 ? match.team_a : match.team_b;
      out.push(await makeItem(`${id}:${n}`, n, team, rows, match.format));
    }
    res.json({ matchId: id, summaries: out });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

export default router;
