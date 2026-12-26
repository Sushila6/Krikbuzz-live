import { describe, expect, it } from "vitest";
import { oversText, summarizeInnings, type BallRow } from "../services/matchSummary";

const ball = (o: Partial<BallRow>): BallRow => ({ innings: 1, batter: "Kohli", bowler: "Starc", runs: 0, extras: 0, extra_type: null, is_legal: true, is_wicket: false, ...o });

describe("oversText", () => {
  it("counts only completed balls", () => {
    expect(oversText(0)).toBe("0.0");
    expect(oversText(5)).toBe("0.5");
    expect(oversText(6)).toBe("1.0");
    expect(oversText(26)).toBe("4.2");
  });
});

describe("summarizeInnings", () => {
  const rows: BallRow[] = [
    ball({ runs: 4 }),
    ball({ runs: 0, extras: 1, extra_type: "wide", is_legal: false }), // wide: not a legal ball, not a ball faced
    ball({ runs: 6 }),
    ball({ runs: 0, is_wicket: true }),
    ball({ batter: "Rohit", runs: 1, extras: 0 }),
    ball({ batter: "Rohit", runs: 0, extras: 2, extra_type: "bye" }), // byes are not charged to the bowler
  ];
  const s = summarizeInnings(rows, "India");

  it("adds up the score, wickets and overs (legal balls only)", () => {
    expect(s.runs).toBe(4 + 1 + 6 + 0 + 1 + 2);
    expect(s.wickets).toBe(1);
    expect(s.overs).toBe("0.5");
  });
  it("credits bat runs only, and a wide is not a ball faced", () => {
    const kohli = s.topBatters.find((b) => b.name === "Kohli")!;
    expect(kohli.runs).toBe(10);
    expect(kohli.balls).toBe(3);
    expect(kohli.fours).toBe(1);
    expect(kohli.sixes).toBe(1);
  });
  it("charges the bowler for wides but not byes", () => {
    const starc = s.topBowlers[0];
    expect(starc.name).toBe("Starc");
    expect(starc.runs).toBe(4 + 1 + 6 + 0 + 1 + 0);
    expect(starc.wickets).toBe(1);
  });
  it("sorts the top batters by runs", () => {
    expect(s.topBatters.map((b) => b.name)).toEqual(["Kohli", "Rohit"]);
  });
});
