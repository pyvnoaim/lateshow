import { describe, expect, it } from "vitest";
import { monthGrid } from "./monthGrid";

describe("monthGrid", () => {
  it("starts on Monday and lists every day", () => {
    // 1 November 2026 is a Sunday: six empty cells before it
    const nov = monthGrid(2026, 10);
    expect(nov.slice(0, 7)).toEqual([null, null, null, null, null, null, "2026-11-01"]);
    expect(nov.at(-1)).toBe("2026-11-30");
    expect(nov).toHaveLength(36);
  });

  it("knows leap years", () => {
    expect(monthGrid(2028, 1).at(-1)).toBe("2028-02-29");
  });
});
