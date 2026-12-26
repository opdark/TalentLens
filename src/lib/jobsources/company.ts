/** Pure helpers for company details of outside jobs (unit tested). */

/** Job boards and applicant-tracking hosts: a job link there says nothing about the company's own site. */
const NOT_COMPANY = [
  "greenhouse.io",
  "lever.co",
  "workable.com",
  "ashbyhq.com",
  "smartrecruiters.com",
  "bamboohr.com",
  "recruitee.com",
  "teamtailor.com",
  "personio.de",
  "personio.com",
  "myworkdayjobs.com",
  "workday.com",
  "icims.com",
  "jobvite.com",
  "breezy.hr",
  "applytojob.com",
  "jazzhr.com",
  "join.com",
  "rippling.com",
  "rippling-ats.com",
  "dover.com",
  "pinpointhq.com",
  "comeet.com",
  "freshteam.com",
  "zohorecruit.com",
  "successfactors.com",
  "oraclecloud.com",
  "taleo.net",
  "arbeitnow.com",
  "remotive.com",
  "himalayas.app",
  "weworkremotely.com",
  "wellfound.com",
  "angel.co",
  "indeed.com",
  "linkedin.com",
  "glassdoor.com",
  "jobberman.com",
  "brightermonday.com",
  "myjobmag.com",
  "notion.site",
  "google.com",
  "forms.gle",
  "typeform.com",
  "github.io",
];

const onList = (host: string) => NOT_COMPANY.some((d) => host === d || host.endsWith(`.${d}`));

/** Normalises a website the candidate typed or a page gave: https URL of the site's root, or null. */
export function siteRoot(raw: string | null | undefined): string | null {
  const v = (raw ?? "").trim();
  if (!v) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(v) ? v : `https://${v}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
    const host = u.hostname.toLowerCase().replace(/^www\./, "");
    if (onList(host)) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

/**
 * The company's own site guessed from a job link: careers.acme.com/jobs/1 → https://acme.com.
 * Null for job boards and applicant-tracking systems.
 */
export function siteFromJobUrl(raw: string | null | undefined): string | null {
  const root = siteRoot(raw);
  if (!root) return null;
  const host = new URL(root).hostname.replace(/^(careers|jobs|career|work|join|apply|hiring|talent)\./, "");
  return host.split(".").length >= 2 ? `https://${host}` : null;
}

/** Cache key for a company: its site host, or its name when no site is known. */
export function companyKey(name: string, website: string | null): string | null {
  if (website) {
    try {
      return new URL(website).hostname.toLowerCase().replace(/^www\./, "");
    } catch {
      /* fall through to the name */
    }
  }
  const n = name.trim().toLowerCase().replace(/\s+/g, " ");
  return n && n !== "the employer" && n !== "the company" ? `name:${n.slice(0, 120)}` : null;
}

/** First same-site link that looks like an About / values / culture page. */
export function aboutLink(html: string, base: string): string | null {
  const re = /<a\b[^>]*href\s*=\s*["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let best: { url: string; score: number } | null = null;
  const origin = new URL(base).hostname.replace(/^www\./, "");
  for (let m = re.exec(html); m; m = re.exec(html)) {
    let u: URL;
    try {
      u = new URL(m[1], base);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(u.protocol) || u.hostname.replace(/^www\./, "") !== origin) continue;
    const hay = `${u.pathname} ${m[2].replace(/<[^>]+>/g, " ")}`.toLowerCase();
    const score = /about|who-we-are|our-story|company/.test(hay) ? 3 : /values|culture|mission/.test(hay) ? 2 : 0;
    if (score && (!best || score > best.score) && u.pathname.length > 1) best = { url: u.toString(), score };
  }
  return best?.url ?? null;
}

export type CompanyResearch = {
  industry: string | null;
  about: string | null;
  products: string[];
  customers: string | null;
  values: string[];
  culture: string[];
  communication: string | null;
  focus: { area: string; why: string }[];
  /** False when the company wasn't recognised and nothing useful came from its site. */
  known: boolean;
  sources: string[];
};

/** Filler a model writes instead of leaving a field empty. */
const FILLER = /^(not (confirmed|known|stated|available|given)|unknown|none|n\/a|no (stated|known) )/i;
const str = (v: unknown, max: number) => {
  const s = String(v ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return s && !FILLER.test(s) ? s.slice(0, max) : null;
};
const strs = (v: unknown, n: number, max = 80) =>
  (Array.isArray(v) ? v : [])
    .map((x) => str(x, max))
    .filter((x): x is string => !!x)
    .slice(0, n);

/** Model output → a safe, capped research record. */
export function normaliseResearch(d: unknown, sources: string[]): CompanyResearch {
  const o = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  const focus = (Array.isArray(o.focus) ? o.focus : [])
    .map((f) => (f && typeof f === "object" ? (f as Record<string, unknown>) : {}))
    .map((f) => ({ area: str(f.area, 60) ?? "", why: str(f.why, 160) ?? "" }))
    .filter((f) => f.area)
    .slice(0, 6);
  return {
    industry: str(o.industry, 80),
    about: str(o.about, 500),
    products: strs(o.products, 5),
    customers: str(o.customers, 160),
    values: strs(o.values, 6, 60),
    culture: strs(o.culture, 5, 100),
    communication: str(o.communication, 200),
    focus,
    known: o.known !== false,
    sources,
  };
}

/** The compact company context the interviewer reads (≤ 1200 chars). */
export function companyBrief(r: CompanyResearch): string | null {
  const lines = [
    r.about ? `What they do: ${r.about}` : null,
    r.products.length ? `Products/services: ${r.products.join("; ")}` : null,
    r.customers ? `Customers: ${r.customers}` : null,
    r.values.length ? `Stated values: ${r.values.join("; ")}` : null,
    r.culture.length ? `Culture: ${r.culture.join("; ")}` : null,
    r.communication ? `Communication: ${r.communication}` : null,
    r.focus.length ? `Their interview likely probes: ${r.focus.map((f) => `${f.area} (${f.why})`).join("; ")}` : null,
    r.known ? null : "Little is known about this company: rely on the job description.",
  ].filter(Boolean);
  return lines.length ? lines.join("\n").slice(0, 1200) : null;
}
