import { describe, expect, it } from "vitest";
import { stripEcho } from "../voice";

describe("stripEcho", () => {
  const q = "Looking back, what would you do differently next time?";
  it("removes the interviewer's line picked up at the start of an answer", () => {
    expect(stripEcho("Looking back what would you do differently next time Next time I'll prepare myself", q)).toBe("I'll prepare myself");
  });
  it("leaves real answers alone", () => {
    expect(stripEcho("I would plan the budget earlier and involve the team", q)).toBe("I would plan the budget earlier and involve the team");
  });
  it("needs at least three echoed words", () => {
    expect(stripEcho("Next time I will ask for help", q)).toBe("Next time I will ask for help");
  });
  it("returns empty when the whole thing was echo", () => {
    expect(stripEcho("what would you do differently next time", q)).toBe("");
  });
});
