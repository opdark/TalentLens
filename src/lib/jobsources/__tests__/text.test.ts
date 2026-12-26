import { describe, expect, it } from "vitest";
import { decodeEntities, dedupeKey, dedupeListings, htmlToText, makeExcerpt, safeHttpUrl, toIso } from "../text";
import { normalise } from "../sources/normalise";

describe("htmlToText", () => {
  it("strips tags, scripts and styles and keeps breaks", () => {
    const t = htmlToText("<h2>Role</h2><p>Build <b>things</b>.</p><script>alert(1)</script><style>p{}</style><ul><li>One</li><li>Two</li></ul>");
    expect(t.split(/\n+/)).toEqual(["Role", "Build things.", "• One", "• Two"]);
    expect(t).not.toMatch(/alert|</);
  });
  it("decodes entity-encoded HTML (Arbeitnow style)", () => {
    expect(htmlToText("&lt;p&gt;Hello &amp;amp; welcome&lt;/p&gt;&lt;script&gt;x()&lt;/script&gt;")).toBe("Hello & welcome");
  });
  it("decodes numeric entities and drops control characters", () => {
    expect(decodeEntities("caf&#233; &#x2014; &nbsp;ok")).toBe("café —  ok");
    expect(htmlToText("a\u0000b\u200bc")).toBe("abc");
  });
});

describe("makeExcerpt", () => {
  it("cuts at a word boundary with an ellipsis", () => {
    const e = makeExcerpt("word ".repeat(400), 600);
    expect(e.length).toBeLessThanOrEqual(600);
    expect(e.endsWith("…")).toBe(true);
    expect(makeExcerpt("short text")).toBe("short text");
  });
});

describe("dedupe", () => {
  it("normalises title and company noise", () => {
    expect(dedupeKey("Senior Developer (m/w/d) – Remote", "Acme GmbH")).toBe(dedupeKey("senior developer", "ACME"));
    expect(dedupeKey("Senior Developer", "Acme")).not.toBe(dedupeKey("Junior Developer", "Acme"));
  });
  it("keeps the first of each id and of each title+company", () => {
    const items = [
      { source: "a", external_id: "1", title: "Data Analyst", company: "Kora Ltd" },
      { source: "a", external_id: "1", title: "Data Analyst", company: "Kora Ltd" },
      { source: "b", external_id: "9", title: "Data analyst (f/m/d)", company: "Kora" },
      { source: "b", external_id: "10", title: "Nurse", company: "Kora" },
    ];
    expect(dedupeListings(items).map((x) => `${x.source}:${x.external_id}`)).toEqual(["a:1", "b:10"]);
  });
});

describe("normalise", () => {
  it("builds a plain listing and drops rows without a link", () => {
    const l = normalise({
      source: "remotive",
      external_id: 42,
      title: " <b>QA</b> Engineer ",
      company: "Lemon &amp; Co",
      location: "Worldwide",
      url: "https://remotive.com/remote-jobs/qa-42",
      html: "<p>Test things.</p>",
      keepDescription: true,
      tags: ["QA", "qa", "", "Testing"],
      posted_at: toIso("2026-12-20T10:00:00"),
    });
    expect(l).toMatchObject({
      external_id: "42",
      title: "QA Engineer",
      company: "Lemon & Co",
      remote: true,
      excerpt: "Test things.",
      description_text: "Test things.",
      tags: ["QA", "Testing"],
    });
    expect(normalise({ source: "x", external_id: 1, title: "A", company: "B", url: "javascript:alert(1)", keepDescription: true, posted_at: null })).toBeNull();
    expect(
      normalise({ source: "x", external_id: 1, title: "A", company: "B", url: "https://x.test", html: "<p>t</p>", keepDescription: false, posted_at: null })?.description_text,
    ).toBeNull();
  });
  it("parses unix seconds and ms", () => {
    expect(toIso(1798268123)).toBe(new Date(1798268123 * 1000).toISOString());
    expect(toIso("1798268123000")).toBe(new Date(1798268123000).toISOString());
    expect(toIso("nope")).toBeNull();
    expect(safeHttpUrl("ftp://x.test")).toBeNull();
  });
});
