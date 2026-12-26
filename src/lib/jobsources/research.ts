import "server-only";
import { chat } from "@/lib/ai/gateway";
import { db } from "@/lib/supabase/server";
import { readableText } from "./extract";
import { safeFetchHtml } from "./safefetch";
import { aboutLink, companyKey, normaliseResearch, type CompanyResearch } from "./company";

/** Research older than this is redone. */
const MAX_AGE_DAYS = 60;
/** Site text sent to the model, per page. */
const PAGE_CHARS = 3500;

const RULES = [
  "You research a company for TalentLens so a practice interview can feel like the company's real one.",
  "Use the website text first, then what you reliably know about this company. Tie it to the job described.",
  "Never invent names, numbers, awards, clients or quotes. If you don't recognise the company and the site gave nothing useful, set known to false and infer only cautiously from the job description.",
  "Plain words. Lists hold short phrases. When something isn't known, use null or an empty list: never write 'not confirmed' or 'unknown'.",
  "focus: 3 to 6 areas this company's real interview for this role would probably probe (e.g. communication with clients, a stated value, a core technical skill, a case or role-play), each with a short why.",
  'Return JSON: {"industry","about" (2 sentences),"products":[..],"customers","values":[..],"culture":[..],"communication" (what communication they value, one sentence),"focus":[{"area","why"}],"known":true|false}',
].join("\n");

async function siteText(website: string): Promise<{ text: string; pages: number }> {
  const parts: string[] = [];
  let pages = 0;
  try {
    const home = await safeFetchHtml(website, { timeoutMs: 6000, maxBytes: 1_000_000 });
    pages++;
    const desc = /<meta\b[^>]*name\s*=\s*["']description["'][^>]*content\s*=\s*["']([^"']{10,300})/i.exec(home.html)?.[1];
    parts.push([desc, readableText(home.html).slice(0, PAGE_CHARS)].filter(Boolean).join("\n"));
    const about = aboutLink(home.html, home.url);
    if (about) {
      try {
        const page = await safeFetchHtml(about, { timeoutMs: 6000, maxBytes: 1_000_000 });
        pages++;
        parts.push(readableText(page.html).slice(0, PAGE_CHARS));
      } catch {
        /* the home page is enough */
      }
    }
  } catch {
    /* unreachable site: research from the name and job text */
  }
  return { text: parts.join("\n\n").trim(), pages };
}

/**
 * What a company does, values and probably probes in interviews, related to this job. One small
 * AI call per company (not per job or candidate): cached in company_profiles by site or name.
 * Never throws; null when there is no company to research.
 */
export async function researchCompany(o: { name: string; website: string | null; jobTitle: string; jdBrief: string; userId: string }): Promise<CompanyResearch | null> {
  const key = companyKey(o.name, o.website);
  if (!key) return null;
  try {
    const { data: cached } = await db().from("company_profiles").select("profile, created_at").eq("key", key).maybeSingle();
    if (cached && Date.now() - Date.parse(cached.created_at) < MAX_AGE_DAYS * 86400_000) return cached.profile as unknown as CompanyResearch;

    const site = o.website ? await siteText(o.website) : { text: "", pages: 0 };
    const sources = [site.pages ? "website" : null, "job description"].filter((x): x is string => !!x);
    const res = await chat<Record<string, unknown>>({
      agent: "analyst",
      purpose: "analyst.company",
      json: true,
      maxTokens: 900,
      ctx: { userId: o.userId },
      messages: [
        { role: "system", content: RULES },
        {
          role: "user",
          content: [
            `Company: ${o.name || "Unknown"}`,
            o.website ? `Website: ${o.website}` : "Website: not known",
            `Job: ${o.jobTitle}`,
            `Job brief: ${o.jdBrief.slice(0, 1500)}`,
            site.text ? `Website text:\n${site.text}` : "No website text.",
          ].join("\n"),
        },
      ],
      mock: () => ({ known: false, focus: [] }),
    });
    const profile = normaliseResearch(res.data, sources);
    // Only real research is kept: a mock or unreadable answer would block it for MAX_AGE_DAYS.
    if (res.mocked || !res.data) return profile;
    await db()
      .from("company_profiles")
      .upsert({ key, name: o.name.slice(0, 160) || key, website: o.website, profile: profile as never, sources, created_at: new Date().toISOString() });
    return profile;
  } catch (e) {
    console.error("[research] failed", e instanceof Error ? e.message : e);
    return null;
  }
}
