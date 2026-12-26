import { describe, expect, it } from "vitest";
import { buildMoments, countMoments, type HBall } from "../services/highlights";

const b = (o: Partial<HBall> & { seq: number }): HBall => ({ innings: 1, batter: "A", bowler: "B", runs: 0, extras: 0, extra_type: null, is_legal: true, is_wicket: false, ...o });

describe("buildMoments", () => {
  it("finds fours, sixes and wickets, and nothing else", () => {
    const m = buildMoments([b({ seq: 1, runs: 4 }), b({ seq: 2, runs: 1 }), b({ seq: 3, runs: 6 }), b({ seq: 4, is_wicket: true })]);
    expect(m.map((x) => x.type)).toEqual(["four", "six", "wicket"]);
    expect(countMoments(m)).toEqual({ wickets: 1, sixes: 1, fours: 1 });
  });
  it("uses cricket over numbers, and a wide does not use up a ball", () => {
    const m = buildMoments([b({ seq: 1 }), b({ seq: 2, extras: 1, extra_type: "wide", is_legal: false }), b({ seq: 3, runs: 6 })]);
    expect(m[0].over).toBe("0.2"); // the wide did not count, so the six is the 2nd legal ball
  });
  it("does not call a wide with 4 runs a boundary", () => {
    expect(buildMoments([b({ seq: 1, runs: 4, extra_type: "wide", is_legal: false })])).toHaveLength(0);
  });
  it("starts the over count again in a new innings", () => {
    const m = buildMoments([b({ seq: 1, runs: 4 }), b({ seq: 2, innings: 2, runs: 4 })]);
    expect(m.map((x) => x.over)).toEqual(["0.1", "0.1"]);
  });
});
