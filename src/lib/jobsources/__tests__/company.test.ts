import { describe, expect, it } from "vitest";
import { aboutLink, companyBrief, companyKey, normaliseResearch, siteFromJobUrl, siteRoot } from "../company";

describe("siteRoot / siteFromJobUrl", () => {
  it("normalises a typed site", () => expect(siteRoot("www.Acme.com/about")).toBe("https://acme.com"));
  it("rejects junk", () => expect(siteRoot("not a site")).toBeNull());
  it("strips careers subdomains", () => expect(siteFromJobUrl("https://careers.acme.co.uk/jobs/12")).toBe("https://acme.co.uk"));
  it("keeps a company's own job page host", () => expect(siteFromJobUrl("https://acme.com/jobs/12")).toBe("https://acme.com"));
  it("ignores job boards and ATS hosts", () => {
    expect(siteFromJobUrl("https://boards.greenhouse.io/acme/jobs/1")).toBeNull();
    expect(siteFromJobUrl("https://acme.recruitee.com/o/x")).toBeNull();
    expect(siteFromJobUrl("https://www.arbeitnow.com/jobs/x")).toBeNull();
  });
});

describe("companyKey", () => {
  it("prefers the host", () => expect(companyKey("Acme", "https://www.acme.com")).toBe("acme.com"));
  it("falls back to the name", () => expect(companyKey("  Acme   Ltd ", null)).toBe("name:acme ltd"));
  it("is null without a usable name", () => expect(companyKey("The employer", null)).toBeNull());
});

describe("aboutLink", () => {
  const html = `<a href="/pricing">Pricing</a><a href="https://other.com/about">x</a><a href="/our-values">Our values</a><a href="/about-us">About us</a>`;
  it("picks the same-site About page first", () => expect(aboutLink(html, "https://acme.com")).toBe("https://acme.com/about-us"));
  it("is null when there is none", () => expect(aboutLink(`<a href="/x">x</a>`, "https://acme.com")).toBeNull());
});

describe("normaliseResearch / companyBrief", () => {
  it("caps and cleans model output", () => {
    const r = normaliseResearch({ industry: "Fintech", values: ["Ownership", "", 3], focus: [{ area: "Payments", why: "core product" }, { why: "no area" }], known: true }, [
      "website",
    ]);
    expect(r.values).toEqual(["Ownership", "3"]);
    expect(r.focus).toEqual([{ area: "Payments", why: "core product" }]);
    expect(companyBrief(r)).toContain("Stated values: Ownership; 3");
  });
  it("flags unknown companies", () => expect(companyBrief(normaliseResearch({ known: false }, []))).toContain("Little is known"));
  it("survives garbage", () => expect(normaliseResearch(null, []).known).toBe(true));
  it("drops filler for unknown fields", () => {
    const r = normaliseResearch({ customers: "Not confirmed; probably businesses", values: ["Unknown", "Ownership"], communication: "None stated" }, []);
    expect([r.customers, r.values, r.communication]).toEqual([null, ["Ownership"], null]);
  });
});
