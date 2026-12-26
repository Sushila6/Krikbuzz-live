import type { Ball } from "../types";

/** Number of powerplay overs for a format (0 = none). T20: overs 1 to 6. ODI: the first 10 overs. Tests have no powerplay. */
export function powerplayOvers(format: string | null | undefined): number {
  const f = (format ?? "").toUpperCase();
  if (f.includes("T20")) return 6;
  if (f.includes("ODI")) return 10;
  return 0;
}

/**
 * Which balls are free hits. A free hit follows a no-ball, and it stays a free hit if that
 * delivery is a wide (because the free hit ball has to be bowled again). Reset at each innings.
 */
export function freeHitSeqs(balls: Ball[]): Set<number> {
  const out = new Set<number>();
  let prev: Ball | null = null;
  let prevWasFree = false;
  for (const b of balls) {
    const free: boolean = !!prev && prev.innings === b.innings && (prev.extraType === "no_ball" || (prev.extraType === "wide" && prevWasFree));
    if (free) out.add(b.seq);
    prev = b;
    prevWasFree = free;
  }
  return out;
}

export interface PowerplayInfo {
  innings: number;
  overs: number;
  runs: number;
  wickets: number;
  running: boolean; // still inside the powerplay
}

/** Runs and wickets in the powerplay of the innings the latest ball belongs to. */
export function powerplayOf(balls: Ball[], format: string | null | undefined): PowerplayInfo | null {
  const overs = powerplayOvers(format);
  const last = balls[balls.length - 1];
  if (!overs || !last) return null;
  let runs = 0;
  let wickets = 0;
  for (const b of balls) {
    if (b.innings !== last.innings || b.over >= overs) continue;
    runs += b.totalRuns;
    if (b.isWicket) wickets++;
  }
  return { innings: last.innings, overs, runs, wickets, running: last.over < overs };
}
