// Points table. Pure function: no database, easy to test.
// Win = 2 points. Tie or no result = 1 point each. Loss = 0.
// Net run rate = (runs scored / overs faced) - (runs conceded / overs bowled), over matches with full scores.

export interface StandingMatch {
  team_a: string;
  team_b: string;
  outcome: "result" | "tie" | "no_result" | null;
  winner: string | null;
  a_runs: number | null;
  a_balls: number | null;
  b_runs: number | null;
  b_balls: number | null;
}

export interface StandingRow {
  team: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  noResult: number;
  points: number;
  nrr: number;
}

interface Acc extends StandingRow {
  forRuns: number;
  forBalls: number;
  againstRuns: number;
  againstBalls: number;
}

const blank = (team: string): Acc => ({
  team, played: 0, won: 0, lost: 0, tied: 0, noResult: 0, points: 0, nrr: 0,
  forRuns: 0, forBalls: 0, againstRuns: 0, againstBalls: 0,
});

export function computeStandings(teams: string[], matches: StandingMatch[]): StandingRow[] {
  const acc = new Map<string, Acc>();
  const get = (t: string) => {
    let a = acc.get(t);
    if (!a) acc.set(t, (a = blank(t)));
    return a;
  };
  for (const t of teams) get(t);

  for (const m of matches) {
    if (!m.outcome) continue; // not finished
    if (m.outcome === "result" && m.winner !== m.team_a && m.winner !== m.team_b) continue; // bad data: ignore
    const A = get(m.team_a);
    const B = get(m.team_b);
    A.played++;
    B.played++;
    if (m.outcome === "no_result") {
      A.noResult++; B.noResult++; A.points++; B.points++;
      continue;
    }
    if (m.outcome === "tie") {
      A.tied++; B.tied++; A.points++; B.points++;
    } else {
      const [win, lose] = m.winner === m.team_a ? [A, B] : [B, A];
      win.won++; win.points += 2; lose.lost++;
    }
    if (m.a_runs != null && m.a_balls != null && m.b_runs != null && m.b_balls != null && m.a_balls > 0 && m.b_balls > 0) {
      A.forRuns += m.a_runs; A.forBalls += m.a_balls; A.againstRuns += m.b_runs; A.againstBalls += m.b_balls;
      B.forRuns += m.b_runs; B.forBalls += m.b_balls; B.againstRuns += m.a_runs; B.againstBalls += m.a_balls;
    }
  }

  const rows: StandingRow[] = [...acc.values()].map((a) => {
    const nrr =
      a.forBalls > 0 && a.againstBalls > 0
        ? (a.forRuns * 6) / a.forBalls - (a.againstRuns * 6) / a.againstBalls
        : 0;
    return {
      team: a.team, played: a.played, won: a.won, lost: a.lost, tied: a.tied,
      noResult: a.noResult, points: a.points, nrr: Math.round(nrr * 1000) / 1000,
    };
  });
  rows.sort((x, y) => y.points - x.points || y.nrr - x.nrr || y.won - x.won || x.team.localeCompare(y.team));
  return rows;
}
