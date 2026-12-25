// Pure checks for the key-moments logic. No server or database needed:  npm run test:highlights
import { buildMoments, countMoments, type HBall } from "../services/highlights";

let failed = 0;
const check = (name: string, ok: boolean, extra?: unknown) => {
  console.log(`${ok ? "PASS" : "FAIL"}: ${name}`, ok ? "" : JSON.stringify(extra));
  if (!ok) failed++;
};
const B = (seq: number, o: Partial<HBall> = {}): HBall => ({
  seq, innings: 1, batter: "Kohli", bowler: "Starc", runs: 0, extras: 0, extra_type: null, is_legal: true, is_wicket: false, ...o,
});

const m = buildMoments([
  B(1), B(2, { runs: 4 }), B(3, { extra_type: "wide", extras: 1, is_legal: false }), B(4, { runs: 6 }),
  B(5), B(6), B(7), B(8, { is_wicket: true }), B(9, { runs: 4, extra_type: "wide", is_legal: false, extras: 4 }), B(10, { runs: 4 }),
]);
check("only fours, sixes and wickets are kept", m.map((x) => x.type).join() === "four,six,wicket,four", m);
check("a wide does not use up a ball", m.map((x) => x.over).join() === "0.2,0.3,1.1,1.2", m.map((x) => x.over));
check("a wide that runs to the boundary is not a four", !m.some((x) => x.seq === 9));
check("counts add up", JSON.stringify(countMoments(m)) === JSON.stringify({ wickets: 1, sixes: 1, fours: 2 }), countMoments(m));

const two = buildMoments([B(1, { innings: 2, runs: 6 }), B(2, { innings: 1, runs: 4 })]);
check("each innings counts its own overs, and innings are in order", two[0].innings === 1 && two[0].over === "0.1" && two[1].over === "0.1", two);
check("missing names do not crash", buildMoments([B(1, { runs: 6, batter: null, bowler: null })])[0].text.includes("The batter"));

console.log(failed ? `\n${failed} FAILED` : "\nAll highlight checks passed");
process.exit(failed ? 1 : 0);
