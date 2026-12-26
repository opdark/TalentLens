import { describe, expect, it } from "vitest";
import { locationOr, parseLocations } from "../location";

describe("parseLocations", () => {
  it("reads one place", () => expect(parseLocations("Accra")).toEqual({ remote: false, places: ["Accra"] }));
  it("reads a list with remote", () => expect(parseLocations("Accra, Lagos / remote")).toEqual({ remote: true, places: ["Accra", "Lagos"] }));
  it("splits on or and semicolons, drops duplicates", () => expect(parseLocations("Berlin or berlin; London")).toEqual({ remote: false, places: ["Berlin", "London"] }));
  it("strips filter syntax", () => expect(parseLocations("Ac(cra)*, %x%")).toEqual({ remote: false, places: ["Ac cra", "x"] }));
  it("is empty for blank input", () => expect(parseLocations("  , ")).toEqual({ remote: false, places: [] }));
  it("caps the list", () => expect(parseLocations("a1,a2,a3,a4,a5,a6,a7").places).toHaveLength(5));
});

describe("locationOr", () => {
  const cols = { location: "location", remote: "work_mode.eq.remote" };
  it("joins places and remote", () => expect(locationOr(parseLocations("Accra, remote"), cols)).toBe("location.ilike.%Accra%,work_mode.eq.remote"));
  it("is null with nothing", () => expect(locationOr(parseLocations(""), cols)).toBeNull());
});
