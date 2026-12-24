import { pool } from "../config/db";
import { ballBus } from "./events";
import { BallDTO, toBallDTO } from "./balls";
import { generate, llmEnabled, modelList } from "./llm";
import { isGrounded } from "./grounding";
import { broadcast } from "../ws/hub";
import { SlidingWindowLimiter } from "../middleware/rateLimit";

const CONCURRENCY = 4;
const TIMEOUT_MS = 6000;
const MAX_QUEUE = 20;
const budget = new SlidingWindowLimiter(Number(process.env.COMMENTARY_MAX_PER_MIN) || 20, 60_000);

type BallFacts = Pick<BallDTO, "bowler" | "batter" | "runs" | "extras" | "totalRuns" | "extraType" | "isWicket">;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Deterministic fallback. Uses only this ball's data.
export function templateCommentary(b: BallFacts): string {
  if (b.isWicket) return `WICKET! ${b.bowler} gets ${b.batter}.`;
  switch (b.extraType) {
    case "wide":
      return `Wide from ${b.bowler}, ${plural(b.extras, "run")} added.`;
    case "no_ball":
      return b.runs > 0
        ? `No-ball from ${b.bowler}, and ${b.batter} takes ${plural(b.runs, "run")} off it.`
        : `No-ball from ${b.bowler}, ${plural(b.extras, "run")} added.`;
    case "bye":
      return `${plural(b.extras, "bye")} taken.`;
    case "leg_bye":
      return `${plural(b.extras, "leg bye")} taken.`;
  }
  if (b.runs === 6) return `SIX! ${b.batter} sends ${b.bowler} over the ropes.`;
  if (b.runs === 4) return `FOUR! ${b.batter} finds the boundary off ${b.bowler}.`;
  if (b.runs === 0) return `Dot ball. ${b.bowler} to ${b.batter}, no run.`;
  return `${b.batter} takes ${plural(b.runs, "run")} off ${b.bowler}.`;
}

const SYSTEM = `You write ONE line of live cricket commentary for a single delivery.
Use ONLY the facts in the JSON the user sends.
- Do not mention any score, total, over number, statistic, milestone or player history.
- Do not invent shot direction, fielders, pitch, weather or crowd.
- The only numbers you may use are runs that appear in the JSON.
- Maximum 20 words. Plain text, one line, no emojis, no hashtags, no quotes.`;

let failures = 0;
let pausedUntil = 0;

function cleanLine(raw: string): string | null {
  const line = raw.split("\n")[0].replace(/[*_`#"]/g, "").trim();
  return line.length >= 5 && line.length <= 160 ? line : null;
}

async function aiLine(b: BallDTO): Promise<string | null> {
  if (!llmEnabled() || Date.now() < pausedUntil) return null;
  if (!budget.check("commentary").allowed) return null;

  const facts = {
    over: `${b.over}.${b.ballInOver}`,
    bowler: b.bowler,
    batter: b.batter,
    runsOffBat: b.runs,
    extraRuns: b.extras,
    extraType: b.extraType,
    totalRuns: b.totalRuns,
    wicket: b.isWicket,
    legalDelivery: b.isLegal,
  };
  const out = await generate({
    system: SYSTEM,
    prompt: JSON.stringify(facts),
    timeoutMs: TIMEOUT_MS,
    maxTokens: 80,
  });

  if (!out) {
    if (++failures >= 3) {
      pausedUntil = Date.now() + 30_000;
      failures = 0;
      console.warn("[commentary] AI failed 3 times in a row: using templates for 30 s");
    }
    return null;
  }
  failures = 0;
  const line = cleanLine(out);
  if (!line || !isGrounded(line, facts)) return null; // invented number: discard
  return line;
}

async function finish(b: BallDTO, text: string, source: "ai" | "template") {
  try {
    const r = await pool.query(
      `UPDATE balls SET commentary = $3, commentary_source = $4
        WHERE match_id = $1 AND seq = $2 AND commentary IS NULL`,
      [b.matchId, b.seq, text, source]
    );
    if (r.rowCount) {
      broadcast(b.matchId, { type: "commentary", matchId: b.matchId, seq: b.seq, text, source });
    }
  } catch (err) {
    console.error("[commentary] save failed", err);
  }
}

async function handle(b: BallDTO) {
  let text: string | null = null;
  try {
    text = await aiLine(b);
  } catch {
    text = null;
  }
  if (text) await finish(b, text, "ai");
  else await finish(b, templateCommentary(b), "template");
}

let active = 0;
const queue: BallDTO[] = [];
function pump() {
  while (active < CONCURRENCY && queue.length > 0) {
    const b = queue.shift()!;
    active++;
    handle(b).finally(() => {
      active--;
      pump();
    });
  }
}

export function startCommentary() {
      console.log(
    llmEnabled()
      ? `[commentary] AI on (models, in order: ${modelList().join(", ")})`
      : "[commentary] AI OFF: GEMINI_API_KEY is not set, using templates only"
  );
  // The hub's listener is attached first, so the ball is already broadcast.
  // This listener only enqueues and returns.
  ballBus.on("ball", (b: BallDTO) => {
    if (queue.length >= MAX_QUEUE) {
      void finish(b, templateCommentary(b), "template"); // overloaded: do not wait for the AI
      return;
    }
    queue.push(b);
    setImmediate(pump);
  });

  // After a restart, give recent balls without a line a template one
  pool
    .query("SELECT * FROM balls WHERE commentary IS NULL ORDER BY id DESC LIMIT 50")
    .then(({ rows }) =>
      rows.forEach((r) => {
        const b = toBallDTO(r);
        void finish(b, templateCommentary(b), "template");
      })
    )
    .catch((e) => console.error("[commentary] backfill failed", e));
}