// Pure unit test: no server and no database needed.   npm run test:standings
import { computeStandings, type StandingMatch } from "../services/standings";

let failed = 0;
function check(name: string, ok: boolean, extra?: unknown) {
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}`, ok || extra === undefined ? "" : extra);
  if (!ok) failed++;
}
const m = (o: Partial<StandingMatch>): StandingMatch => ({
  team_a: "A", team_b: "B", outcome: "result", winner: "A",
  a_runs: null, a_balls: null, b_runs: null, b_balls: null, ...o,
});

// 1. points and sorting
let t = computeStandings(["A", "B", "C"], [m({ winner: "A" }), m({ team_a: "B", team_b: "C", winner: "B" }), m({ team_a: "A", team_b: "C", winner: "A" })]);
check("winner leads with 4 points", t[0].team === "A" && t[0].points === 4 && t[0].won === 2);
check("loser has 0 points", t[2].team === "C" && t[2].points === 0 && t[2].lost === 2);
check("played counts", t.every((r) => r.played === r.won + r.lost + r.tied + r.noResult));

// 2. no result and tie give 1 point each
t = computeStandings(["A", "B"], [m({ outcome: "no_result", winner: null }), m({ outcome: "tie", winner: null })]);
check("no result + tie = 2 points each", t[0].points === 2 && t[1].points === 2 && t[0].noResult === 1 && t[0].tied === 1);

// 3. unfinished matches and bad winners are ignored
t = computeStandings(["A", "B"], [m({ outcome: null, winner: null }), m({ winner: "Z" })]);
check("unfinished and invalid matches ignored", t.every((r) => r.played === 0));

// 4. net run rate: A scores 180 in 20 ov, B scores 160 in 20 ov  => A +1.000, B -1.000
t = computeStandings(["A", "B"], [m({ a_runs: 180, a_balls: 120, b_runs: 160, b_balls: 120 })]);
check("NRR +1.000 / -1.000", t[0].team === "A" && t[0].nrr === 1 && t[1].nrr === -1, t);

// 5. NRR uses the balls actually faced (chase finished early)
t = computeStandings(["A", "B"], [m({ a_runs: 150, a_balls: 120, b_runs: 151, b_balls: 90, winner: "B" })]);
const b = t.find((r) => r.team === "B")!;
check("chasing side's NRR uses 15 overs", Math.abs(b.nrr - (151 * 6 / 90 - 150 * 6 / 120)) < 0.001 && b.nrr === 2.567, b);

// 6. points tie broken by NRR
t = computeStandings(["A", "B", "C"], [
  m({ team_a: "A", team_b: "C", winner: "A", a_runs: 200, a_balls: 120, b_runs: 100, b_balls: 120 }),
  m({ team_a: "B", team_b: "C", winner: "B", a_runs: 150, a_balls: 120, b_runs: 140, b_balls: 120 }),
]);
check("equal points: better NRR first", t[0].team === "A" && t[1].team === "B", t.map((r) => `${r.team}:${r.nrr}`));

// 7. teams with no matches still listed
t = computeStandings(["A", "B", "Z"], []);
check("all teams listed with zeros", t.length === 3 && t.every((r) => r.points === 0 && r.nrr === 0));

if (failed) { console.log(`\n${failed} check(s) failed`); process.exit(1); }
console.log("\nAll standings checks passed");
