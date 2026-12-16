import { describe, expect, it } from "vitest";
import { QUIET } from "./NavPending";

describe("NavPending's quiet taps", () => {
  it("skips files and the /u/me alias, never a page", () => {
    expect(QUIET.test("/extension/lateshow-0.8.3.xpi")).toBe(true);
    expect(QUIET.test("/u/me")).toBe(true);
    for (const page of ["/u/pyvno", "/u/media", "/title/tv/1408", "/search", "/"]) expect(QUIET.test(page)).toBe(false);
  });
});
