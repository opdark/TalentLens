import { describe, expect, it } from "vitest";
import { externalDefaultPhases, fitToTime, MAX_INTERVIEW_SEC, planSeconds } from "../phases";

describe("externalDefaultPhases", () => {
  const plan = externalDefaultPhases({ domain: "Technology", title: "Senior Backend Engineer", seniority: "Senior" });
  it("is about 45 minutes", () => expect(Math.round(planSeconds(plan, 15) / 60)).toBeGreaterThanOrEqual(40));
  it("stays within 90 minutes", () => expect(planSeconds(plan, 15)).toBeLessThanOrEqual(MAX_INTERVIEW_SEC));
  it("is demanding for senior roles", () => expect(plan.filter((p) => p.live_level === "expert").length).toBeGreaterThan(0));
  it("covers communication and values", () => expect(plan.map((p) => p.name)).toEqual(expect.arrayContaining(["Communication", "Values and culture"])));
});

describe("fitToTime", () => {
  const long = externalDefaultPhases({ domain: "Sales", title: "Account Executive" }).map((p) => ({ ...p, duration_sec: 1500 }));
  it("scales an over-long plan under the cap, breaks included", () => {
    const fit = fitToTime(long, 15);
    expect(planSeconds(fit, 15)).toBeLessThanOrEqual(MAX_INTERVIEW_SEC);
    expect(fit.every((p) => p.duration_sec >= 120 && p.duration_sec % 60 === 0)).toBe(true);
  });
  it("leaves a plan that fits alone", () => {
    const ok = externalDefaultPhases({ domain: "Sales", title: "Account Executive" });
    expect(fitToTime(ok, 15)).toBe(ok);
  });
});
