import { describe, expect, it } from "vitest";
import { freeHitSeqs, powerplayOf, powerplayOvers } from "../lib/cricket";
import type { Ball } from "../types";

const b = (seq: number, innings: number, over: number, extraType: string | null, totalRuns = 1, isWicket = false) =>
  ({ seq, innings, over, ballInOver: 1, extraType, totalRuns, isWicket }) as unknown as Ball;

describe("free hits", () => {
  const balls = [b(1, 1, 0, null), b(2, 1, 0, "no_ball", 2), b(3, 1, 0, "wide", 1), b(4, 1, 0, null, 0), b(5, 1, 0, null), b(6, 2, 0, "no_ball", 2), b(7, 2, 0, null)];
  const free = freeHitSeqs(balls);
  it("the ball after a no-ball is a free hit", () => expect(free.has(3)).toBe(true));
  it("a wide on a free hit keeps it a free hit", () => expect(free.has(4)).toBe(true));
  it("the ball after that is normal", () => expect(free.has(5)).toBe(false));
  it("a no-ball at the end of an innings does not carry over", () => {
    expect(free.has(6)).toBe(false);
    expect(free.has(7)).toBe(true);
  });
});

describe("powerplay", () => {
  it("is 6 overs in a T20, 10 in an ODI, none in a Test", () => {
    expect(powerplayOvers("T20")).toBe(6);
    expect(powerplayOvers("ODI")).toBe(10);
    expect(powerplayOvers("Test")).toBe(0);
  });
  it("adds up the powerplay of the latest innings only", () => {
    const pb = [b(1, 1, 0, null, 4), b(2, 1, 5, null, 6, true), b(3, 1, 6, null, 10), b(4, 2, 2, null, 3)];
    const p = powerplayOf(pb, "T20")!;
    expect(p).toMatchObject({ innings: 2, runs: 3, wickets: 0, running: true });
    const done = powerplayOf(pb.slice(0, 3), "T20")!;
    expect(done).toMatchObject({ runs: 10, wickets: 1, running: false });
  });
  it("has no powerplay in a Test", () => expect(powerplayOf([b(1, 1, 0, null)], "Test")).toBeNull());
});
