import { describe, expect, it } from "vitest";
import { isJustMarked } from "./justMarked";

const now = Date.parse("2026-11-30T12:30:00Z");

describe("isJustMarked", () => {
  it("counts a mark by hand from the last day", () => {
    expect(isJustMarked(new Date("2026-11-30T09:14:07Z"), now)).toBe(true);
  });

  it("not a day picked yesterday, even inside the last 24 hours", () => {
    expect(isJustMarked(new Date(Date.parse("2026-11-29T12:00:00Z") + 3 * 1000 + 5), now)).toBe(false);
  });

  it("not older marks or no date", () => {
    expect(isJustMarked(new Date("2026-11-28T20:00:00Z"), now)).toBe(false);
    expect(isJustMarked(null, now)).toBe(false);
  });
});
