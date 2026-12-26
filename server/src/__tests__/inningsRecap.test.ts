import { describe, expect, it } from "vitest";
import { ballsPerInnings, buildFacts, computedRecap, isInningsOver, validateAiRecap, type RecapBall } from "../services/inningsRecap";

let seq = 0;
const ball = (o: Partial<RecapBall> = {}): RecapBall => ({ seq: ++seq, innings: 1, batter: "Virat Kohli", bowler: "Mitchell Starc", runs: 0, extras: 0, extra_type: null, is_legal: true, is_wicket: false, ...o });

// 12 legal balls: a six, a four, a wicket, a wide, and singles
function sample(): RecapBall[] {
  seq = 0;
  return [
    ball({ runs: 6 }), ball({ runs: 4 }), ball({ runs: 1 }), ball({ runs: 0, is_wicket: true }),
    ball({ batter: "Rohit Sharma", runs: 1 }), ball({ batter: "Rohit Sharma", runs: 0, extras: 1, extra_type: "wide", is_legal: false }),
    ball({ batter: "Rohit Sharma", runs: 2 }), ball({ batter: "Rohit Sharma", runs: 1 }),
    ball({ runs: 1 }), ball({ runs: 0 }), ball({ runs: 1 }), ball({ runs: 1 }), ball({ runs: 0 }),
  ];
}

describe("innings length rules", () => {
  it("knows the legal balls in a format", () => {
    expect(ballsPerInnings("T20")).toBe(120);
    expect(ballsPerInnings("ODI")).toBe(300);
    expect(ballsPerInnings("Test")).toBeNull();
  });
  it("ends on 10 wickets, on the last ball, or when a later innings has started", () => {
    const ten = Array.from({ length: 10 }, () => ball({ is_wicket: true }));
    expect(isInningsOver(ten, "T20", false)).toBe(true);
    expect(isInningsOver(Array.from({ length: 120 }, () => ball()), "T20", false)).toBe(true);
    expect(isInningsOver(Array.from({ length: 119 }, () => ball()), "T20", false)).toBe(false);
    expect(isInningsOver([ball()], "T20", true)).toBe(true);
    expect(isInningsOver([], "T20", true)).toBe(false);
  });
});

describe("buildFacts", () => {
  const f = buildFacts(sample(), "India", "T20");
  it("gets the score right", () => {
    expect(f.runs).toBe(6 + 4 + 1 + 0 + 1 + 1 + 2 + 1 + 1 + 0 + 1 + 1 + 0);
    expect(f.wickets).toBe(1);
    expect(f.overs).toBe("2.0"); // 12 legal balls
    expect(f.fours).toBe(1);
    expect(f.sixes).toBe(1);
    expect(f.extras).toBe(1);
  });
  it("finds the top batter and bowler", () => {
    expect(f.topBatter?.name).toBe("Virat Kohli");
    expect(f.topBowler?.name).toBe("Mitchell Starc");
    expect(f.topBowler?.wickets).toBe(1);
  });
  it("works out the run rate from legal balls", () => {
    expect(f.runRate).toBeCloseTo(f.runs / 2, 2);
  });
});

describe("computedRecap", () => {
  it("always gives a headline and exactly three highlights", () => {
    const r = computedRecap(buildFacts(sample(), "India", "T20"));
    expect(r.highlights).toHaveLength(3);
    expect(r.headline).toContain("India");
  });
  it("still gives three for a very quiet innings", () => {
    seq = 0;
    const r = computedRecap(buildFacts([ball(), ball()], "India", "T20"));
    expect(r.highlights).toHaveLength(3);
  });
});

describe("validateAiRecap (the guard against invented stats)", () => {
  const f = buildFacts(sample(), "India", "T20");
  const good = {
    headline: `India finished on ${f.runs}/${f.wickets} in ${f.overs} overs.`,
    highlights: [`Virat Kohli top-scored with ${f.topBatter!.runs} runs.`, `Mitchell Starc took ${f.topBowler!.wickets} wicket.`, `There were ${f.fours} four and ${f.sixes} six.`],
  };
  it("accepts a recap that uses only the facts", () => {
    expect(validateAiRecap(good, f)).not.toBeNull();
  });
  it("rejects an invented number", () => {
    expect(validateAiRecap({ ...good, highlights: [good.highlights[0], "Mitchell Starc took 4 wickets for 27.", good.highlights[2]] }, f)).toBeNull();
  });
  it("rejects an invented player", () => {
    expect(validateAiRecap({ ...good, highlights: [good.highlights[0], "Jasprit Bumrah was superb with the ball.", good.highlights[2]] }, f)).toBeNull();
  });
  it("rejects the wrong number of highlights or a broken shape", () => {
    expect(validateAiRecap({ ...good, highlights: good.highlights.slice(0, 2) }, f)).toBeNull();
    expect(validateAiRecap("hello", f)).toBeNull();
    expect(validateAiRecap(null, f)).toBeNull();
  });
});
