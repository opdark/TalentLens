"use client";
import type { ReactNode } from "react";

export type Tone = "ok" | "indigo" | "grey" | "info" | "warn" | "bad";

export const Pill = ({ tone, children }: { tone: Tone; children: ReactNode }) => <span className={`tl-pill tl-pill-${tone}`}>{children}</span>;

const TINTS: Record<Tone, [string, string]> = {
  indigo: ["var(--accent-tint)", "var(--accent-ink)"],
  warn: ["var(--warn-tint)", "var(--warn-ink)"],
  ok: ["var(--ok-tint)", "var(--ok-ink)"],
  info: ["var(--info-tint)", "var(--info-ink)"],
  grey: ["var(--soft-2)", "var(--ink-2)"],
  bad: ["var(--bad-tint)", "var(--bad-ink)"],
};
const ORDER: Tone[] = ["indigo", "warn", "info", "bad", "ok", "grey"];

/** Coloured initial, tone picked from the name so it stays stable. */
export function Mark({ name, large }: { name: string; large?: boolean }) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [bg, ink] = TINTS[ORDER[h % ORDER.length]];
  return (
    <span aria-hidden="true" className={large ? "ad-mark ad-mark-lg" : "ad-mark"} style={{ background: bg, color: ink }}>
      {name.trim()[0]?.toUpperCase() ?? "?"}
    </span>
  );
}

const svg = (d: ReactNode, size = 18) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
export const Icon = {
  plus: () => svg(<path d="M12 5v14M5 12h14" />, 16),
  x: () => svg(<path d="M6 6l12 12M18 6L6 18" />, 16),
  up: () => svg(<path d="M6 15l6-6 6 6" />, 16),
  down: () => svg(<path d="M6 9l6 6 6-6" />, 16),
  menu: () => svg(<path d="M4 7h16M4 12h16M4 17h16" />),
  chevron: () => svg(<path d="M9 6l6 6-6 6" />, 16),
  check: () => svg(<path d="M5 12l5 5L20 7" />),
  warn: () => svg(<><path d="M12 3l9 16H3z" /><path d="M12 10v4M12 17h.01" /></>),
};

export const usd = (n: number, digits?: number) =>
  "$" + n.toLocaleString("en-US", { minimumFractionDigits: digits ?? (Math.abs(n) < 100 ? 2 : 0), maximumFractionDigits: digits ?? (Math.abs(n) < 100 ? 2 : 0) });

export const fmtDate = (iso: string | null | undefined, withTime = false) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", withTime ? { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" } : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    : "—";
