// Pure unit test: no server and no database.   npm run test:summary
import { summarizeInnings, oversText, type BallRow } from "../services/matchSummary";

let failed = 0;
const check = (n: string, ok: boolean, x?: unknown) => { console.log(`${ok ? "PASS" : "FAIL"}: ${n}`, ok ? "" : JSON.stringify(x)); if (!ok) failed++; };

const b = (o: Partial<BallRow>): BallRow => ({ innings: 1, batter: "Kohli", bowler: "Starc", runs: 0, extras: 0, extra_type: null, is_legal: true, is_wicket: false, ...o });

check("overs text", oversText(0) === "0.0" && oversText(6) === "1.0" && oversText(14) === "2.2");

const rows: BallRow[] = [
  b({ runs: 4 }),                                              // Kohli 4 (4s)
  b({ runs: 6 }),                                              // Kohli 6 (6s)
  b({ runs: 1, batter: "Rohit" }),                             // Rohit 1
  b({ extras: 1, extra_type: "wide", is_legal: false }),       // wide: no ball faced, bowler +1, team +1
  b({ runs: 2, extras: 1, extra_type: "no_ball", is_legal: false }), // no ball + 2 off the bat
  b({ extras: 2, extra_type: "bye" }),                         // byes: ball faced, bowler NOT charged
  b({ is_wicket: true, batter: "Rohit", bowler: "Cummins" }),  // wicket to Cummins
  b({ runs: 0, bowler: "Cummins" }),                           // dot
];
const s = summarizeInnings(rows, "India");
const k = s.topBatters.find((x) => x.name === "Kohli")!;
check("team total includes extras: 4+6+1+1+3+2+0+0 = 17", s.runs === 17, s.runs);
check("wickets counted", s.wickets === 1);
check("legal balls -> overs: 6 legal = 1.0", s.overs === "1.0", s.overs);
check("Kohli runs 12 (4+6+2 off the no-ball)", k.runs === 12, k);
check("wide is not a ball faced: Kohli faced 5", k.balls === 5, k);
check("fours and sixes counted", k.fours === 1 && k.sixes === 1, k);
check("top batter first", s.topBatters[0].name === "Kohli");
const st = s.topBowlers.find((x) => x.name === "Starc")!;
check("bowler charged for bat runs, wide and no-ball, not byes: 4+6+1+1+3 = 15", st.runs === 15 && st.overs === "0.4", st);
check("wicket credited to the bowler", s.topBowlers[0].name === "Cummins" && s.topBowlers[0].wickets === 1, s.topBowlers);
check("team name passed through", s.battingTeam === "India");

// ties: same runs -> fewer balls first
const t = summarizeInnings([b({ batter: "A", runs: 6 }), b({ batter: "B", runs: 3 }), b({ batter: "B", runs: 3 })], "X");
check("equal runs: fewer balls ranks higher", t.topBatters[0].name === "A", t.topBatters);

// only top 3
const many = summarizeInnings(["A", "B", "C", "D", "E"].map((n, i) => b({ batter: n, runs: i })), "X");
check("only the top 3 are returned", many.topBatters.length === 3 && many.topBatters[0].name === "E");
check("empty innings is safe", summarizeInnings([], "X").runs === 0);

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nAll summary checks passed");
