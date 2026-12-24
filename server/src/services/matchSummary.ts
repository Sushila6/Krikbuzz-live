// Top batters and bowlers per innings, worked out from the ball-by-ball rows.
// Pure functions: no database and no network, so they are easy to test.
//
// Rules (also written in the README):
//  - A batter's runs are the bat runs only. Wides do not count as a ball faced.
//  - A bowler is charged for bat runs, wides and no-balls, but not byes or leg-byes.
//  - Every wicket is credited to the bowler. Run-outs are not told apart, because the ball data has no dismissal type.

export interface BallRow {
  innings: number;
  batter: string;
  bowler: string;
  runs: number;
  extras: number;
  extra_type: string | null;
  is_legal: boolean;
  is_wicket: boolean;
}

export interface BatterLine {
  name: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
}
export interface BowlerLine {
  name: string;
  wickets: number;
  runs: number;
  overs: string;
}
export interface InningsSummary {
  battingTeam: string;
  runs: number;
  wickets: number;
  overs: string;
  topBatters: BatterLine[];
  topBowlers: BowlerLine[];
}

export const oversText = (legalBalls: number) => `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`;

export function summarizeInnings(rows: BallRow[], battingTeam: string, top = 3): InningsSummary {
  const bat = new Map<string, BatterLine>();
  const bowl = new Map<string, { name: string; wickets: number; runs: number; legal: number }>();
  let runs = 0;
  let wickets = 0;
  let legal = 0;

  for (const b of rows) {
    runs += b.runs + b.extras;
    if (b.is_wicket) wickets++;
    if (b.is_legal) legal++;

    const batter = bat.get(b.batter) ?? { name: b.batter, runs: 0, balls: 0, fours: 0, sixes: 0 };
    batter.runs += b.runs;
    if (b.extra_type !== "wide") batter.balls++;
    if (b.runs === 4) batter.fours++;
    if (b.runs === 6) batter.sixes++;
    bat.set(b.batter, batter);

    const bowler = bowl.get(b.bowler) ?? { name: b.bowler, wickets: 0, runs: 0, legal: 0 };
    bowler.runs += b.runs + (b.extra_type === "wide" || b.extra_type === "no_ball" ? b.extras : 0);
    if (b.is_wicket) bowler.wickets++;
    if (b.is_legal) bowler.legal++;
    bowl.set(b.bowler, bowler);
  }

  const topBatters = [...bat.values()]
    .sort((x, y) => y.runs - x.runs || x.balls - y.balls || x.name.localeCompare(y.name))
    .slice(0, top);
  const topBowlers = [...bowl.values()]
    .filter((x) => x.legal > 0)
    .sort((x, y) => y.wickets - x.wickets || x.runs - y.runs || x.name.localeCompare(y.name))
    .slice(0, top)
    .map((x) => ({ name: x.name, wickets: x.wickets, runs: x.runs, overs: oversText(x.legal) }));

  return { battingTeam, runs, wickets, overs: oversText(legal), topBatters, topBowlers };
}
