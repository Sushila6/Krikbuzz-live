// Innings recap: the facts of an innings and three highlights, worked out from the ball-by-ball rows only.
// Pure functions: no database and no network, so they are easy to test.
//
// The AI never sees anything except these facts, and anything it writes is checked against them
// (see validateAiRecap). If the AI is off or fails, the highlights below are used as they are.

import { oversText, summarizeInnings, type BallRow } from "./matchSummary";

export interface RecapBall extends BallRow {
  seq: number;
}

export interface Facts {
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  runRate: number;
  fours: number;
  sixes: number;
  extras: number;
  topBatter: { name: string; runs: number; balls: number } | null;
  topBowler: { name: string; wickets: number; runs: number; overs: string } | null;
  bestOver: { over: number; runs: number } | null; // over is 1-based
  powerplay: { overs: number; runs: number; wickets: number } | null;
}

export interface Recap {
  headline: string;
  highlights: string[];
}

export function ballsPerInnings(format: string | null | undefined): number | null {
  const f = (format ?? "").toUpperCase();
  if (f.includes("T20")) return 120;
  if (f.includes("ODI")) return 300;
  return null; // Tests have no fixed length
}

function powerplayOvers(format: string | null | undefined): number {
  const f = (format ?? "").toUpperCase();
  return f.includes("T20") ? 6 : f.includes("ODI") ? 10 : 0;
}

/**
 * An innings is over when all 10 wickets are down, the overs are used up, or a later innings has started.
 * (Chases that finish early are covered by "a later innings has started" or by the match result.)
 */
export function isInningsOver(rows: BallRow[], format: string | null | undefined, laterInningsExists: boolean): boolean {
  if (rows.length === 0) return false;
  if (laterInningsExists) return true;
  const wickets = rows.filter((r) => r.is_wicket).length;
  if (wickets >= 10) return true;
  const max = ballsPerInnings(format);
  const legal = rows.filter((r) => r.is_legal).length;
  return max !== null && legal >= max;
}

export function buildFacts(rows: RecapBall[], battingTeam: string, format: string | null | undefined): Facts {
  const sorted = [...rows].sort((a, b) => a.seq - b.seq);
  const sum = summarizeInnings(sorted, battingTeam, 1);
  let legal = 0;
  let fours = 0;
  let sixes = 0;
  let extras = 0;
  const overRuns = new Map<number, number>();
  const ppOvers = powerplayOvers(format);
  let ppRuns = 0;
  let ppWickets = 0;

  for (const b of sorted) {
    const over = Math.floor(legal / 6); // 0-based over this ball belongs to
    const total = b.runs + b.extras;
    overRuns.set(over, (overRuns.get(over) ?? 0) + total);
    extras += b.extras;
    if (b.extra_type !== "wide" && b.extra_type !== "bye" && b.extra_type !== "leg_bye") {
      if (b.runs === 4) fours++;
      if (b.runs === 6) sixes++;
    }
    if (ppOvers && over < ppOvers) {
      ppRuns += total;
      if (b.is_wicket) ppWickets++;
    }
    if (b.is_legal) legal++;
  }

  let bestOver: Facts["bestOver"] = null;
  for (const [o, r] of overRuns) if (!bestOver || r > bestOver.runs) bestOver = { over: o + 1, runs: r };

  const tb = sum.topBatters[0];
  const bw = sum.topBowlers[0];
  return {
    battingTeam,
    runs: sum.runs,
    wickets: sum.wickets,
    overs: sum.overs,
    runRate: legal > 0 ? Math.round((sum.runs / (legal / 6)) * 100) / 100 : 0,
    fours,
    sixes,
    extras,
    topBatter: tb && tb.runs > 0 ? { name: tb.name, runs: tb.runs, balls: tb.balls } : null,
    topBowler: bw && bw.wickets > 0 ? { name: bw.name, wickets: bw.wickets, runs: bw.runs, overs: bw.overs } : null,
    bestOver: bestOver && bestOver.runs > 0 ? bestOver : null,
    powerplay: ppOvers && legal >= ppOvers * 6 ? { overs: ppOvers, runs: ppRuns, wickets: ppWickets } : null,
  };
}

/** The recap written from the facts by simple rules. This is also the fallback when the AI is off. */
export function computedRecap(f: Facts): Recap {
  const headline = `${f.battingTeam} finished on ${f.runs}/${f.wickets} in ${f.overs} overs (run rate ${f.runRate.toFixed(2)}).`;
  const picks: string[] = [];
  if (f.topBatter) picks.push(`${f.topBatter.name} top-scored with ${f.topBatter.runs} off ${f.topBatter.balls} balls.`);
  if (f.topBowler)
    picks.push(`${f.topBowler.name} was the pick of the bowlers with ${f.topBowler.wickets} wicket${f.topBowler.wickets === 1 ? "" : "s"} for ${f.topBowler.runs} runs in ${f.topBowler.overs} overs.`);
  if (f.bestOver) picks.push(`The best over was over ${f.bestOver.over}, which brought ${f.bestOver.runs} runs.`);
  if (f.powerplay) picks.push(`The powerplay (first ${f.powerplay.overs} overs) produced ${f.powerplay.runs}/${f.powerplay.wickets}.`);
  if (f.fours + f.sixes > 0) picks.push(`The innings had ${f.fours} four${f.fours === 1 ? "" : "s"} and ${f.sixes} six${f.sixes === 1 ? "" : "es"}.`);
  if (f.extras > 0) picks.push(`${f.extras} run${f.extras === 1 ? "" : "s"} came from extras.`);
  // plain facts that exist in every innings, so there are always three highlights
  picks.push(`${f.wickets} wicket${f.wickets === 1 ? "" : "s"} fell in the innings.`);
  picks.push(`The side scored at ${f.runRate.toFixed(2)} runs an over.`);
  picks.push(`${f.overs} overs were bowled.`);
  return { headline, highlights: picks.slice(0, 3) };
}

/** Every number that may appear in an AI recap: the facts themselves, written the ways they might be written. */
export function allowedNumbers(f: Facts): Set<string> {
  const out = new Set<string>();
  const add = (n: number | string | undefined | null) => {
    if (n === undefined || n === null) return;
    out.add(String(n));
    if (typeof n === "number") {
      out.add(n.toFixed(2));
      out.add(String(Math.round(n * 10) / 10));
      out.add(String(Math.round(n)));
    }
  };
  [f.runs, f.wickets, f.runRate, f.fours, f.sixes, f.extras].forEach(add);
  add(f.overs);
  const [whole, part] = f.overs.split(".");
  add(whole);
  if (part !== undefined) add(part);
  if (f.topBatter) [f.topBatter.runs, f.topBatter.balls].forEach(add);
  if (f.topBowler) {
    [f.topBowler.wickets, f.topBowler.runs].forEach(add);
    add(f.topBowler.overs);
    add(f.topBowler.overs.split(".")[0]);
  }
  if (f.bestOver) [f.bestOver.over, f.bestOver.runs].forEach(add);
  if (f.powerplay) [f.powerplay.overs, f.powerplay.runs, f.powerplay.wickets].forEach(add);
  [1, 2, 3, 4, 5, 6, 10].forEach(add); // small words like "first", "three" are fine; "20" for a T20 is not guessed
  return out;
}

/**
 * Accepts the AI's answer only if it has a headline and exactly three highlights,
 * and every number in it is one of the facts. Anything else is rejected (null),
 * and the computed recap is used instead.
 */
export function validateAiRecap(raw: unknown, f: Facts): Recap | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as { headline?: unknown; highlights?: unknown };
  if (typeof r.headline !== "string" || !Array.isArray(r.highlights) || r.highlights.length !== 3) return null;
  const highlights = r.highlights.map((h) => (typeof h === "string" ? h.trim() : ""));
  if (highlights.some((h) => h.length < 8 || h.length > 220)) return null;
  const headline = r.headline.trim();
  if (headline.length < 8 || headline.length > 220) return null;
  const allowed = allowedNumbers(f);
  const text = [headline, ...highlights].join(" ");
  const nums = text.match(/\d+(?:\.\d+)?/g) ?? [];
  if (nums.some((n) => !allowed.has(n))) return null;
  // names must come from the facts too: a capitalised word pair that is not a known player is not accepted
  const known = [f.topBatter?.name, f.topBowler?.name, f.battingTeam].filter(Boolean).join(" ").toLowerCase();
  const pairs = text.match(/\b[A-Z][a-z]+ [A-Z][a-z]+\b/g) ?? [];
  const stop = new Set(["The", "This", "That", "With", "After", "Despite", "Powerplay", "Over", "Best", "Top"]);
  for (const p of pairs) {
    const [a, b] = p.split(" ");
    if (stop.has(a) || stop.has(b)) continue;
    if (!known.includes(p.toLowerCase())) return null;
  }
  return { headline, highlights };
}

/** The prompt. Only the facts go in. The model is told to use nothing else. */
export function buildPrompt(f: Facts): string {
  return [
    "You write a short cricket innings recap.",
    "Use ONLY the facts in the JSON below. Do not add any number, name, team or event that is not in the JSON.",
    "If a fact is null, do not mention it.",
    'Reply with JSON only, in exactly this shape: {"headline": string, "highlights": [string, string, string]}.',
    "The headline is one sentence. The highlights are exactly three short sentences, each about a different fact.",
    "",
    JSON.stringify(f),
  ].join("\n");
}

export { oversText };
