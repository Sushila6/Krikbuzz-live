// Key moments of a match, worked out from the ball-by-ball data only.
// Nothing here is invented: every moment is a real ball that is a four, a six or a wicket.

export interface HBall {
  seq: number;
  innings: number;
  batter: string | null;
  bowler: string | null;
  runs: number;
  extras: number;
  extra_type: string | null;
  is_legal: boolean;
  is_wicket: boolean;
}

export type MomentType = "wicket" | "six" | "four";

export interface Moment {
  seq: number;
  innings: number;
  over: string; // cricket style, e.g. "11.3" = the 3rd ball of the 12th over
  type: MomentType;
  text: string;
}

export function buildMoments(balls: HBall[]): Moment[] {
  const sorted = [...balls].sort((a, b) => a.innings - b.innings || a.seq - b.seq);
  const legalSoFar = new Map<number, number>(); // innings -> legal balls bowled before this ball
  const out: Moment[] = [];

  for (const b of sorted) {
    const before = legalSoFar.get(b.innings) ?? 0;
    const over = `${Math.floor(before / 6)}.${(before % 6) + 1}`;
    if (b.is_legal) legalSoFar.set(b.innings, before + 1);

    const batter = b.batter || "The batter";
    const bowler = b.bowler || "the bowler";
    let type: MomentType | null = null;
    let text = "";
    if (b.is_wicket) {
      type = "wicket";
      text = `WICKET! ${batter} is out off ${bowler}`;
    } else if (b.runs === 6 && b.extra_type !== "wide") {
      type = "six";
      text = `SIX! ${batter} hits ${bowler} for a maximum`;
    } else if (b.runs === 4 && b.extra_type !== "wide") {
      type = "four";
      text = `FOUR! ${batter} finds the boundary off ${bowler}`;
    }
    if (type) out.push({ seq: b.seq, innings: b.innings, over, type, text });
  }
  return out;
}

export function countMoments(m: Moment[]) {
  return {
    wickets: m.filter((x) => x.type === "wicket").length,
    sixes: m.filter((x) => x.type === "six").length,
    fours: m.filter((x) => x.type === "four").length,
  };
}
