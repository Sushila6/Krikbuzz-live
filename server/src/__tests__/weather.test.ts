import { describe, expect, it } from "vitest";
import { describeCode, placeCandidates } from "../services/weather";

describe("weather helpers", () => {
  it("turns weather codes into words", () => {
    expect(describeCode(0)).toBe("Clear sky");
    expect(describeCode(63)).toBe("Rain");
    expect(describeCode(96)).toBe("Thunderstorm");
  });
  it("tries the whole venue, then the city", () => {
    expect(placeCandidates("Wankhede Stadium, Mumbai")).toEqual(["Wankhede Stadium, Mumbai", "Mumbai", "Wankhede Stadium"]);
    expect(placeCandidates("Mumbai")).toEqual(["Mumbai"]);
  });
});
