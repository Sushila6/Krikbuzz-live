import type { Ball, InningsScore } from "../types";

export const formatOvers = (legalBalls: number) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

export const calcRunRate = (runs: number, legalBalls: number) =>
  legalBalls === 0 ? 0 : Math.round((runs / (legalBalls / 6)) * 100) / 100;

// Adds one ball to the scoreboard. Same rules as the server: wides and no-balls are not legal balls.
export function applyBall(scores: InningsScore[], b: Ball): InningsScore[] {
  const prev = scores.find((s) => s.innings === b.innings);
  const runs = (prev?.runs ?? 0) + b.totalRuns;
  const wickets = (prev?.wickets ?? 0) + (b.isWicket ? 1 : 0);
  const legalBalls = (prev?.legalBalls ?? 0) + (b.isLegal ? 1 : 0);
  const next: InningsScore = {
    innings: b.innings,
    runs,
    wickets,
    legalBalls,
    overs: formatOvers(legalBalls),
    runRate: calcRunRate(runs, legalBalls),
  };
  return [...scores.filter((s) => s.innings !== b.innings), next]
    .sort((a, z) => a.innings - z.innings)
    .slice(-2);
}