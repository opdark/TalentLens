// Display helpers shared by employer server and client components (no server-only imports).
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function shortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
}

export function longDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return `${shortDate(iso)} · ${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** yyyy-mm-dd for <input type="date"> */
export function dateInput(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toISOString().slice(0, 10);
}

export const WORK_MODE: Record<string, string> = { onsite: "On-site", remote: "Remote", hybrid: "Hybrid" };

export const STATUS_LABEL: Record<string, string> = {
  applied: "Applied",
  screened: "Screened",
  shortlisted: "Shortlisted",
  invited: "Invited",
  interviewed: "Interviewed",
  rejected: "Rejected",
  hired: "Hired",
};

export type Band = "Strong" | "Good" | "Partial" | "Low";

export function bandOf(score: number | null | undefined, stored?: string | null): Band | null {
  if (stored && ["Strong", "Good", "Partial", "Low"].includes(stored)) return stored as Band;
  if (score == null) return null;
  if (score >= 80) return "Strong";
  if (score >= 65) return "Good";
  if (score >= 50) return "Partial";
  return "Low";
}

export const BAND_PILL: Record<Band, string> = {
  Strong: "tl-pill tl-pill-strong",
  Good: "tl-pill tl-pill-good",
  Partial: "tl-pill tl-pill-partial",
  Low: "tl-pill tl-pill-low",
};

export function minutes(sec: number): string {
  const m = Math.round(sec / 60);
  return `${m} min`;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

export function jobMeta(j: { location: string | null; work_mode: string; seniority: string | null }): string {
  const mode = WORK_MODE[j.work_mode] ?? null;
  const showMode = mode && !(j.location ?? "").toLowerCase().includes(mode.toLowerCase());
  return [j.location, showMode ? mode : null, j.seniority].filter(Boolean).join(" · ");
}

export type ActionResult<T = undefined> = { ok: true; data?: T; message?: string } | { ok: false; error: string; upgrade?: boolean };
