import { decodeEntities, htmlToText, oneLine } from "./text";

/** Pure extraction of a job from a fetched web page (unit tested). */

export type ExtractedJob = {
  title: string | null;
  company: string | null;
  location: string | null;
  remote: boolean;
  text: string;
  /** The hiring company's own website, when the page names it. */
  companyUrl?: string | null;
  /** "jsonld" when a schema.org JobPosting was found. */
  via: "jsonld" | "page";
};

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

function typeIs(o: Obj, t: string): boolean {
  const ty = o["@type"];
  return Array.isArray(ty) ? ty.some((x) => String(x).toLowerCase() === t) : String(ty ?? "").toLowerCase() === t;
}

/** Walks JSON-LD (arrays, @graph, nesting) and returns the first JobPosting. */
function findPosting(v: unknown, depth = 0): Obj | null {
  if (depth > 6 || v == null) return null;
  if (Array.isArray(v)) {
    for (const x of v) {
      const f = findPosting(x, depth + 1);
      if (f) return f;
    }
    return null;
  }
  if (!isObj(v)) return null;
  if (typeIs(v, "jobposting")) return v;
  for (const k of ["@graph", "mainEntity", "itemListElement", "item"]) {
    const f = findPosting(v[k], depth + 1);
    if (f) return f;
  }
  return null;
}

function nameOf(v: unknown): string | null {
  if (typeof v === "string") return oneLine(v, 160) || null;
  if (Array.isArray(v)) return nameOf(v[0]);
  if (isObj(v)) return nameOf(v.name ?? v.legalName);
  return null;
}

function placeOf(v: unknown): string | null {
  const one = (x: unknown): string | null => {
    if (typeof x === "string") return oneLine(x, 120) || null;
    if (!isObj(x)) return null;
    const a = isObj(x.address) ? x.address : typeof x.address === "string" ? { streetAddress: x.address } : x;
    const parts = [a.addressLocality, a.addressRegion, nameOf(a.addressCountry)].map((p) => oneLine(p, 60)).filter(Boolean);
    return parts.length ? [...new Set(parts)].join(", ") : nameOf(x);
  };
  const list = (Array.isArray(v) ? v : [v]).map(one).filter(Boolean) as string[];
  return list.length ? list.slice(0, 3).join(" · ") : null;
}

/** schema.org JobPosting from a page's JSON-LD blocks, or null. */
export function extractJsonLd(html: string): ExtractedJob | null {
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  for (let m = re.exec(html); m; m = re.exec(html)) {
    let data: unknown;
    try {
      data = JSON.parse(m[1].trim().replace(/^<!\[CDATA\[|\]\]>$/g, ""));
    } catch {
      try {
        data = JSON.parse(decodeEntities(m[1].trim()));
      } catch {
        continue;
      }
    }
    const p = findPosting(data);
    if (!p) continue;
    const title = oneLine(p.title ?? p.name, 200) || null;
    const company = nameOf(p.hiringOrganization);
    const remote = /telecommute/i.test(String(p.jobLocationType ?? "")) || (!p.jobLocation && !!p.applicantLocationRequirements);
    const location = placeOf(p.jobLocation) ?? (remote ? placeOf(p.applicantLocationRequirements) : null);
    const body = htmlToText(String(p.description ?? ""));
    const extra = [
      p.employmentType ? `Employment type: ${[p.employmentType].flat().join(", ")}` : null,
      p.qualifications ? `Qualifications: ${htmlToText(String(p.qualifications))}` : null,
      p.responsibilities ? `Responsibilities: ${htmlToText(String(p.responsibilities))}` : null,
      p.skills ? `Skills: ${htmlToText([p.skills].flat().join(", "))}` : null,
      p.experienceRequirements
        ? `Experience: ${htmlToText(typeof p.experienceRequirements === "string" ? p.experienceRequirements : JSON.stringify(p.experienceRequirements))}`
        : null,
    ].filter(Boolean);
    const text = [
      title,
      company ? `Company: ${company}` : null,
      location ? `Location: ${location}${remote ? " (remote)" : ""}` : remote ? "Location: Remote" : null,
      "",
      body,
      ...extra,
    ]
      .filter((x) => x !== null)
      .join("\n")
      .trim();
    if (!title && body.length < 40) continue;
    const org = isObj(p.hiringOrganization) ? p.hiringOrganization : null;
    const companyUrl = org ? oneLine([org.sameAs].flat()[0], 300) || oneLine(org.url, 300) || null : null;
    return { title, company, location, remote, text, companyUrl, via: "jsonld" };
  }
  return null;
}

function meta(html: string, name: string): string | null {
  const re = new RegExp(`<meta\\b[^>]*(?:property|name)\\s*=\\s*["']${name}["'][^>]*>`, "i");
  const tag = re.exec(html)?.[0];
  const c = tag ? /content\s*=\s*("([^"]*)"|'([^']*)')/i.exec(tag) : null;
  return c ? oneLine(c[2] ?? c[3], 200) || null : null;
}

/** Readable text of a page: main/article if present, without scripts, styles, nav, header, footer and forms. */
export function readableText(html: string): string {
  const body = /<main\b[\s\S]*?<\/main>/i.exec(html)?.[0] ?? /<article\b[\s\S]*?<\/article>/i.exec(html)?.[0] ?? /<body\b[\s\S]*<\/body>/i.exec(html)?.[0] ?? html;
  const stripped = body.replace(/<(script|style|noscript|template|svg|nav|header|footer|form|aside|iframe|button|select)\b[\s\S]*?<\/\1\s*>/gi, " ");
  return htmlToText(stripped);
}

/** JSON-LD first; otherwise the page's readable text with its title and og:site_name. */
export function extractJob(html: string): ExtractedJob {
  const ld = extractJsonLd(html);
  if (ld) return ld;
  const title = meta(html, "og:title") ?? (oneLine(/<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1], 200) || null);
  const h1 = oneLine(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(html)?.[1], 200) || null;
  const text = readableText(html);
  return { title: h1 ?? title, company: meta(html, "og:site_name"), location: null, remote: /\bremote\b/i.test(text.slice(0, 3000)), text, via: "page" };
}

/** Pages that are a sign-in wall or too thin to be a job description. */
export function looksUnreadable(job: ExtractedJob): boolean {
  if (job.via === "jsonld") return job.text.length < 80;
  const t = job.text.toLowerCase();
  if (job.text.length < 400) return true;
  const wall = /(sign in|log in|join now|create an account|verify you are human|enable javascript|access denied|captcha)/g;
  const hits = t.slice(0, 4000).match(wall)?.length ?? 0;
  return hits >= 3 && job.text.length < 3000;
}
