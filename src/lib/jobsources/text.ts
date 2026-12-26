/** Pure text helpers for external job content (no server imports, unit tested). */

const NAMED: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  bull: "•",
  middot: "·",
  euro: "€",
  pound: "£",
  copy: "©",
  reg: "®",
  trade: "™",
  auml: "ä",
  ouml: "ö",
  uuml: "ü",
  Auml: "Ä",
  Ouml: "Ö",
  Uuml: "Ü",
  szlig: "ß",
  eacute: "é",
  egrave: "è",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[e] ?? m;
  });
}

const BLOCK = /<\/?(p|div|br|li|ul|ol|h[1-6]|tr|table|section|article|header|footer|blockquote|pre|hr)\b[^>]*>/gi;

/**
 * HTML (possibly entity-encoded twice, as some feeds send it) to plain text.
 * Keeps paragraph and list breaks; drops scripts, styles and every tag.
 */
export function htmlToText(html: string | null | undefined): string {
  if (!html) return "";
  let s = String(html);
  // Feeds such as Arbeitnow send "&lt;p&gt;": decode once first when the text holds no real tags.
  if (!/<[a-z!/]/i.test(s) && /&lt;[a-z/!]/i.test(s)) s = decodeEntities(s);
  s = s
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|template|svg|iframe|head)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(BLOCK, "\n")
    .replace(/<\/?(b|i|em|strong|a|u|small|sup|sub|mark|code|abbr|font)\b[^>]*>/gi, "")
    .replace(/<[^>]*>/g, " ");
  s = decodeEntities(s);
  return s
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200d\ufeff]/g, "")
    .replace(/[ \t\u00a0]+/g, " ")
    .split("\n")
    .map((l) => l.trim())
    .filter((l, i, a) => l !== "" || (i > 0 && a[i - 1] !== ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** A short single-paragraph excerpt, cut at a word boundary. */
export function makeExcerpt(text: string, max = 600): string {
  const flat = text.replace(/•\s*/g, "").replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const sp = cut.lastIndexOf(" ");
  return `${(sp > max * 0.6 ? cut.slice(0, sp) : cut).replace(/[\s,.;:–-]+$/, "")}…`;
}

/** One line of plain text, capped. */
export function oneLine(s: unknown, max = 200): string {
  return htmlToText(String(s ?? ""))
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

const NOISE = /\b(m\/w\/d|m\/f\/d|f\/m\/d|w\/m\/d|m\/w\/x|all genders?|remote|hybrid|full[- ]?time|part[- ]?time|100 ?%)\b/gi;

/** Normalised "title|company" used to spot the same job posted on two feeds. */
export function dedupeKey(title: string, company: string): string {
  const norm = (s: string) =>
    s
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\([^)]*\)/g, " ")
      .replace(NOISE, " ")
      .replace(/\b(gmbh|inc|ltd|llc|limited|ag|se|plc|co|corp|corporation|company|bv|sa|sas)\b\.?/g, " ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  return `${norm(title)}|${norm(company)}`;
}

/** Keeps the first of each (source, external_id) and of each title+company key. */
export function dedupeListings<T extends { source: string; external_id: string; title: string; company: string }>(items: T[]): T[] {
  const ids = new Set<string>();
  const keys = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    const id = `${it.source}:${it.external_id}`;
    const key = dedupeKey(it.title, it.company);
    if (ids.has(id) || keys.has(key)) continue;
    ids.add(id);
    keys.add(key);
    out.push(it);
  }
  return out;
}

/** True for http(s) URLs only (rendered as links). */
export function safeHttpUrl(u: unknown): string | null {
  try {
    const url = new URL(String(u ?? ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/** Parses a unix timestamp (seconds or ms), ISO string or date; null when unusable. */
export function toIso(v: unknown): string | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : /^\d+$/.test(String(v)) ? Number(v) : NaN;
  const d = Number.isFinite(n) ? new Date(n < 1e12 ? n * 1000 : n) : new Date(String(v));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
