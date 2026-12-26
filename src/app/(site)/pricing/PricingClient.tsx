"use client";
import Link from "next/link";
import { useState } from "react";
import { money } from "@/lib/candidate/format";

export type PlanView = {
  slug: string;
  name: string;
  currency: string;
  price_monthly_cents: number | null;
  price_annual_cents: number | null;
  limits: { jobs?: number; interviews?: number; cv_screens?: number; seats?: number };
  features: string[];
  is_popular: boolean;
};

const BLURB: Record<string, string> = { trial: "Try it on one real role.", starter: "For a single recruiter.", growth: "For hiring teams.", enterprise: "For high-volume hiring." };

const Tick = () => (
  <span style={{ color: "var(--ok-ink)", display: "flex", flex: "none", marginTop: 1 }}>
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

function bullets(p: PlanView): string[] {
  if (p.slug === "trial" || p.price_monthly_cents === 0) return p.features.filter((f) => !/days?$/i.test(f));
  const l = p.limits;
  const n = (x?: number) => (x == null ? null : x.toLocaleString("en-US"));
  const custom = p.price_monthly_cents == null;
  const lines = custom
    ? []
    : [
        [l.seats != null ? `${n(l.seats)} ${l.seats === 1 ? "seat" : "seats"}` : null, l.jobs != null ? `${n(l.jobs)} active jobs` : null].filter(Boolean).join(" · "),
        [l.cv_screens != null ? `${n(l.cv_screens)} CV screenings` : null, l.interviews != null ? `${n(l.interviews)} Assistant interviews/mo` : null].filter(Boolean).join(" · "),
      ];
  return [...lines.filter(Boolean), ...p.features];
}

export function PricingPlans({ plans, save }: { plans: PlanView[]; save: number }) {
  const [annual, setAnnual] = useState(false);
  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", textAlign: "center" }}>
        <h1 style={{ margin: 0, fontSize: "clamp(34px, 6vw, 48px)", lineHeight: 1.08, letterSpacing: "-0.035em", fontWeight: 700 }}>Simple pricing for hiring teams</h1>
        <p style={{ margin: 0, fontSize: 18, color: "var(--muted)" }}>Start free. Upgrade when you hire more.</p>
        <div className="tl-seg" role="group" aria-label="Billing period" style={{ marginTop: 8 }}>
          <button type="button" aria-pressed={!annual} onClick={() => setAnnual(false)}>
            Monthly
          </button>
          <button type="button" aria-pressed={annual} onClick={() => setAnnual(true)}>
            Annual{save > 0 ? ` · save ${save}%` : ""}
          </button>
        </div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        {plans.map((p) => {
          const custom = p.price_monthly_cents == null;
          const free = p.price_monthly_cents === 0;
          const cents = annual ? (p.price_annual_cents ?? p.price_monthly_cents) : p.price_monthly_cents;
          const href = custom ? "/demo" : `/employer/sign-up${free ? "" : `?plan=${p.slug}`}`;
          const cta = custom ? "Talk to sales" : free ? "Start free trial" : `Choose ${p.name}`;
          const trialDays = p.features.find((f) => /days?$/i.test(f));
          return (
            <div
              key={p.slug}
              className="tl-card"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 16,
                padding: 24,
                ...(p.is_popular ? { border: "2px solid var(--accent)", boxShadow: "0 12px 32px var(--shadow)" } : {}),
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 24 }}>
                <h2 className="tl-h2" style={{ fontSize: 18, flex: 1 }}>
                  {p.name}
                </h2>
                {p.is_popular ? <span className="tl-pill tl-pill-indigo">Most popular</span> : null}
              </div>
              {BLURB[p.slug] ? <p style={{ margin: "-8px 0 0", fontSize: 14, color: "var(--muted)" }}>{BLURB[p.slug]}</p> : null}
              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
                  <span style={{ fontSize: 40, fontWeight: 700, letterSpacing: "-0.03em", color: "var(--ink)" }}>{custom ? "Custom" : money(cents ?? 0, p.currency)}</span>
                  {!custom && !free ? <span style={{ fontSize: 15, color: "var(--muted)" }}>/mo</span> : null}
                </div>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>
                  {custom ? "Tailored to your volume" : free ? (trialDays ?? "Free to start") : annual ? "Billed annually" : "Billed monthly"}
                </span>
              </div>
              <Link className={p.is_popular ? "tl-btn tl-btn-primary" : "tl-btn tl-btn-secondary"} href={href}>
                {cta}
              </Link>
              <ul style={{ listStyle: "none", margin: 0, padding: "16px 0 0", borderTop: "1px solid var(--line)", display: "flex", flexDirection: "column", gap: 12 }}>
                {bullets(p).map((b) => (
                  <li key={b} style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: 14, color: "var(--ink-2)" }}>
                    <Tick />
                    {b}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p style={{ margin: 0, textAlign: "center", fontSize: 14, color: "var(--muted)" }}>
        <strong style={{ color: "var(--ink)" }}>The Assistant and integrations included, no extra fees.</strong> Prices in {plans[0]?.currency ?? "USD"}
      </p>
    </>
  );
}

const QA: [string, string][] = [
  ["Do candidates pay?", "No. Applying is always free. New candidates get free points for CV checks and practice, and can top up if they want more."],
  ["How do I get started?", "Start a free trial (we approve new employers within 1 business day) or book a demo and we'll set it up for you."],
  ["Can I change plans?", "Yes. Upgrade or downgrade any time. Changes apply from your next bill."],
  ["What counts as an Assistant interview?", "One completed candidate session. Unfinished sessions don't count."],
  ["Do you use our data to train AI?", "No. Your jobs, CVs and interviews are never used to train AI."],
  ["Is there a contract?", "No. Monthly plans cancel any time. Annual plans are billed once a year."],
];

export function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <div style={{ borderTop: "1px solid var(--line)" }}>
      {QA.map(([q, a], i) => {
        const isOpen = open === i;
        return (
          <div key={q} style={{ borderBottom: "1px solid var(--line)" }}>
            <h3 style={{ margin: 0 }}>
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpen(isOpen ? -1 : i)}
                style={{
                  width: "100%",
                  minHeight: 56,
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: "transparent",
                  border: 0,
                  padding: "14px 4px",
                  color: "var(--ink)",
                  font: "inherit",
                  fontSize: 16,
                  fontWeight: 600,
                  textAlign: "left",
                  cursor: "pointer",
                }}
              >
                <span style={{ flex: 1 }}>{q}</span>
                <span style={{ color: "var(--muted)", display: "flex" }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                    {isOpen ? <path d="M5 12h14" /> : <path d="M12 5v14M5 12h14" />}
                  </svg>
                </span>
              </button>
            </h3>
            {isOpen ? <p style={{ margin: 0, padding: "0 4px 18px", fontSize: 15, lineHeight: 1.55, color: "var(--muted)" }}>{a}</p> : null}
          </div>
        );
      })}
    </div>
  );
}
