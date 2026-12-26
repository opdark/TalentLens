import { describe, expect, it } from "vitest";
import { extractJob, extractJsonLd, looksUnreadable } from "../extract";

const ld = (obj: unknown) =>
  `<html><head><script type="application/ld+json">${JSON.stringify(obj).replace(/<\//g, "<\\/")}</script></head><body><p>Cookie banner</p></body></html>`;

describe("extractJsonLd", () => {
  it("reads a JobPosting with organisation and address", () => {
    const j = extractJsonLd(
      ld({
        "@context": "https://schema.org",
        "@type": "JobPosting",
        title: "ICU Nurse",
        hiringOrganization: { "@type": "Organization", name: "Korle Health" },
        jobLocation: { "@type": "Place", address: { addressLocality: "Accra", addressCountry: "GH" } },
        description: "<p>Care for <b>critical</b> patients.</p><script>bad()</script>",
        employmentType: "FULL_TIME",
      }),
    );
    expect(j).toMatchObject({ title: "ICU Nurse", company: "Korle Health", location: "Accra, GH", remote: false, via: "jsonld" });
    expect(j?.text).toContain("Care for critical patients.");
    expect(j?.text).not.toContain("bad()");
  });
  it("finds a posting inside @graph and handles remote jobs", () => {
    const j = extractJsonLd(
      ld({
        "@graph": [
          { "@type": "WebPage" },
          { "@type": ["JobPosting"], title: "Backend Engineer", hiringOrganization: "Kora", jobLocationType: "TELECOMMUTE", description: "Build APIs in Go for payments." },
        ],
      }),
    );
    expect(j).toMatchObject({ title: "Backend Engineer", company: "Kora", remote: true });
  });
  it("ignores broken JSON and other types", () => {
    expect(extractJsonLd('<script type="application/ld+json">{bad</script>')).toBeNull();
    expect(extractJsonLd(ld({ "@type": "Organization", name: "X" }))).toBeNull();
  });
});

describe("extractJob", () => {
  it("falls back to readable text without nav and scripts", () => {
    const html = `<html><head><title>Sales Lead | Acme</title><meta property="og:site_name" content="Acme Careers"></head><body><nav>Home Jobs</nav><main><h1>Sales Lead</h1><p>${"Grow revenue across West Africa. ".repeat(20)}</p><script>x()</script></main><footer>©</footer></body></html>`;
    const j = extractJob(html);
    expect(j).toMatchObject({ title: "Sales Lead", company: "Acme Careers", via: "page" });
    expect(j.text).not.toMatch(/Home Jobs|x\(\)|©/);
    expect(looksUnreadable(j)).toBe(false);
  });
  it("flags sign-in walls", () => {
    const j = extractJob("<html><body><h1>Sign in</h1><p>Sign in or join now to see this job. Log in with email.</p></body></html>");
    expect(looksUnreadable(j)).toBe(true);
  });
});

describe("extractJsonLd company website", () => {
  it("reads hiringOrganization.sameAs, then url", () => {
    const page = (org: object) =>
      `<script type="application/ld+json">${JSON.stringify({ "@type": "JobPosting", title: "Analyst", description: "<p>Build weekly sales reports with SQL and present them to the team.</p>", hiringOrganization: { "@type": "Organization", name: "Acme", ...org } })}</script>`;
    expect(extractJsonLd(page({ sameAs: "https://acme.com", url: "https://x.com" }))?.companyUrl).toBe("https://acme.com");
    expect(extractJsonLd(page({ url: "https://acme.io" }))?.companyUrl).toBe("https://acme.io");
    expect(extractJsonLd(page({}))?.companyUrl).toBeNull();
  });
});
