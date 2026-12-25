// Display helpers shared by server and client components (no server-only imports).

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY = 86_400_000;

export function shortDate(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}

export function longDate(iso: string | Date | null | undefined): string {
  if (!iso) return "";
  const d = typeof iso === "string" ? new Date(iso) : iso;
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return `${shortDate(d)}, ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** Whole calendar days from a to b (UTC). */
function dayDiff(from: Date, to: Date) {
  const a = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const b = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((b - a) / DAY);
}

export function postedLabel(iso: string, now = new Date()): string {
  const ago = dayDiff(new Date(iso), now);
  if (ago <= 0) return "Posted today";
  if (ago === 1) return "Posted yesterday";
  if (ago < 14) return `Posted ${ago} days ago`;
  return `Posted ${shortDate(iso)}`;
}

export type CloseInfo = { closed: boolean; soon: boolean; label: string | null };

export function closeInfo(job: { status: string; closes_at: string | null }, now = new Date()): CloseInfo {
  const closesAt = job.closes_at ? new Date(job.closes_at) : null;
  const closed = job.status === "closed" || (!!closesAt && closesAt.getTime() < now.getTime());
  if (closed) return { closed: true, soon: false, label: null };
  if (!closesAt) return { closed: false, soon: false, label: null };
  const left = dayDiff(now, closesAt);
  const soon = left <= 5;
  const label = !soon
    ? `Closes ${shortDate(closesAt)}`
    : left <= 0
      ? "Closes today"
      : left === 1
        ? "Closes tomorrow"
        : `Closes in ${left} days`;
  return { closed: false, soon, label };
}

export function initials(name: string | null | undefined, fallback = "?"): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return fallback;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const TINTS: [string, string][] = [
  ["var(--accent-tint)", "var(--accent-ink)"],
  ["var(--bad-tint)", "var(--bad-ink)"],
  ["var(--warn-tint)", "var(--warn-ink)"],
  ["var(--ok-tint)", "var(--ok-ink)"],
  ["var(--info-tint)", "var(--info-ink)"],
  ["var(--soft-2)", "var(--ink-2)"],
];
const DOMAIN_TINT: Record<string, number> = {
  Technology: 0, Telecoms: 0, Media: 0,
  Healthcare: 1, Legal: 1,
  Sales: 2, Marketing: 2, Retail: 2, Hospitality: 2, Energy: 2,
  Agriculture: 3, Manufacturing: 3, Mining: 3, Construction: 3,
  Logistics: 4, Transport: 4, Engineering: 4, "Real estate": 4,
  Business: 5, Finance: 5, Education: 5, "Public sector": 5, NGO: 5, Other: 5,
};
export function domainTint(domain: string | null | undefined): { bg: string; fg: string } {
  const [bg, fg] = TINTS[DOMAIN_TINT[domain ?? "Other"] ?? 5];
  return { bg, fg };
}

export type Band = "Strong" | "Good" | "Partial" | "Low";
export const BAND_PILL: Record<Band, string> = {
  Strong: "tl-pill tl-pill-strong",
  Good: "tl-pill tl-pill-good",
  Partial: "tl-pill tl-pill-partial",
  Low: "tl-pill tl-pill-low",
};
/** Ring colours for a fit band: [track, value]. */
export const BAND_RING: Record<Band, [string, string]> = {
  Strong: ["var(--ok-tint)", "var(--ok-ink)"],
  Good: ["var(--info-tint)", "var(--info-ink)"],
  Partial: ["var(--warn-tint)", "var(--warn-ink)"],
  Low: ["var(--bad-tint)", "var(--bad-ink)"],
};
export function asBand(b: string | null | undefined, score?: number | null): Band {
  if (b === "Strong" || b === "Good" || b === "Partial" || b === "Low") return b;
  const s = score ?? 0;
  return s >= 80 ? "Strong" : s >= 65 ? "Good" : s >= 50 ? "Partial" : "Low";
}

export function money(cents: number, currency = "USD"): string {
  const whole = cents % 100 === 0;
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(cents / 100);
  } catch {
    return `${currency} ${(cents / 100).toFixed(whole ? 0 : 2)}`;
  }
}

export const fmtInt = (n: number) => n.toLocaleString("en-US");

/** Application status shown to candidates: [label, pill class]. */
export function appStatus(s: string): [string, string] {
  switch (s) {
    case "shortlisted":
      return ["Shortlisted", "tl-pill tl-pill-ok"];
    case "invited":
      return ["Interview invited", "tl-pill tl-pill-indigo"];
    case "interviewed":
      return ["Interviewed", "tl-pill tl-pill-info"];
    case "rejected":
      return ["Not selected", "tl-pill tl-pill-bad"];
    case "hired":
      return ["Hired", "tl-pill tl-pill-ok"];
    default:
      return ["In review", "tl-pill tl-pill-grey"];
  }
}

/** Only allow same-site relative redirects. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//")) return null;
  // Browsers drop tabs and newlines and read a backslash as "/", so "/<tab>/evil.com" would leave the site.
  if ([...next].some((c) => c === "\\" || c.charCodeAt(0) < 0x20 || c.charCodeAt(0) === 0x7f)) return null;
  const base = "http://same.invalid";
  const u = new URL(next, base);
  if (u.origin !== base) return null;
  return `${u.pathname}${u.search}${u.hash}`;
}
