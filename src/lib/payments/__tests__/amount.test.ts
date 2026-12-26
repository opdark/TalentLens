import { describe, expect, it } from "vitest";
import { parseCheckout, pointsForCents, pointsWorth, toCents } from "../credit";

describe("pointsForCents", () => {
  it("floors amount × rate", () => {
    expect(pointsForCents(300, 33)).toBe(99);
    expect(pointsForCents(100, 33)).toBe(33);
    expect(pointsForCents(1050, 33)).toBe(346); // 346.5
    expect(pointsForCents(20000, 33)).toBe(6600);
  });
  it("does not lose a point to float error", () => {
    expect(pointsForCents(toCents("0.29")!, 100)).toBe(29);
    expect(pointsForCents(toCents("1.10")!, 10)).toBe(11);
  });
  it("is zero for bad input", () => {
    expect(pointsForCents(0, 33)).toBe(0);
    expect(pointsForCents(500, 0)).toBe(0);
    expect(pointsForCents(Number.NaN, 33)).toBe(0);
  });
});

describe("toCents", () => {
  it("reads money amounts", () => {
    expect(toCents("10")).toBe(1000);
    expect(toCents("12.5")).toBe(1250);
    expect(toCents(" 3.99 ")).toBe(399);
  });
  it("rejects anything else", () => {
    for (const s of ["", "abc", "1.234", "-5", "1e3", "."]) expect(toCents(s)).toBeNull();
  });
});

describe("parseCheckout", () => {
  const uuid = "6f1c1d5e-0b1a-4c2d-9e3f-111111111111";
  it("accepts a pack or an amount in range", () => {
    expect(parseCheckout({ packId: uuid })).toEqual({ ok: true, data: { packId: uuid } });
    expect(parseCheckout({ amount: 1 })).toEqual({ ok: true, data: { amount: 1 } });
    expect(parseCheckout({ amount: 200 })).toEqual({ ok: true, data: { amount: 200 } });
    expect(parseCheckout({ amount: 12.34 }).ok).toBe(true);
  });
  it("rejects out-of-range, odd and tampered input", () => {
    expect(parseCheckout({ amount: 0.99 })).toEqual({ ok: false, error: "The smallest amount is $1." });
    expect(parseCheckout({ amount: 200.01 })).toEqual({ ok: false, error: "The largest amount is $200." });
    expect(parseCheckout({ amount: 1.001 }).ok).toBe(false);
    expect(parseCheckout({ amount: "10" }).ok).toBe(false);
    expect(parseCheckout({ amount: Infinity }).ok).toBe(false);
    expect(parseCheckout({ packId: "nope" }).ok).toBe(false);
    // The client can't send its own points or mix both.
    expect(parseCheckout({ amount: 10, points: 99999 }).ok).toBe(false);
    expect(parseCheckout({ packId: uuid, amount: 5 }).ok).toBe(false);
    expect(parseCheckout(null).ok).toBe(false);
    expect(parseCheckout("x").ok).toBe(false);
  });
});

describe("pointsWorth", () => {
  it("explains value in practices and CV checks", () => {
    expect(pointsWorth(330, { practice: 50, cv: 10 })).toBe("≈ 6 practices or 33 CV checks");
    expect(pointsWorth(60, { practice: 50, cv: 10 })).toBe("≈ 1 practice or 6 CV checks");
    expect(pointsWorth(5, { practice: 50, cv: 10 })).toBe("");
  });
});
