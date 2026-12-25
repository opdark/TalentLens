import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/candidate/format";

describe("safeNext", () => {
  it("keeps relative paths", () => {
    expect(safeNext("/account?tab=points#top")).toBe("/account?tab=points#top");
    expect(safeNext("/jobs/123")).toBe("/jobs/123");
  });

  it("rejects anything that could leave the site", () => {
    for (const bad of ["", "account", "https://evil.com", "//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r//evil.com"]) {
      expect(safeNext(bad)).toBeNull();
    }
    expect(safeNext(null)).toBeNull();
  });
});
