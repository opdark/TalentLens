import Link from "next/link";
import { db } from "@/lib/supabase/server";
import { PricingPlans, Faq, type PlanView } from "./PricingClient";
import s from "../marketing.module.css";

export const metadata = { title: "Pricing", description: "Simple pricing for hiring teams. The Assistant and integrations included, no extra fees." };

const fmt = (n: number | undefined) => (n == null ? "–" : n >= 100000 ? "Unlimited" : n.toLocaleString("en-US"));

export default async function PricingPage() {
  const { data } = await db()
    .from("plans")
    .select("slug, name, currency, price_monthly_cents, price_annual_cents, limits, features, is_popular, sort")
    .eq("is_public", true)
    .eq("status", "live")
    .order("sort");
  const plans: PlanView[] = (data ?? []).map((p) => ({ ...p, limits: (p.limits ?? {}) as PlanView["limits"] }));
  const save = Math.max(
    0,
    ...plans.filter((p) => p.price_monthly_cents && p.price_annual_cents != null).map((p) => Math.round((1 - p.price_annual_cents! / p.price_monthly_cents!) * 100)),
  );
  const rows: [string, keyof PlanView["limits"], string][] = [
    ["Seats", "seats", ""],
    ["Active jobs", "jobs", ""],
    ["CV screenings", "cv_screens", "/mo"],
    ["Assistant interviews", "interviews", "/mo"],
  ];

  return (
    <main>
      <section className="tl-hero" style={{ borderBottom: "1px solid var(--line)" }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "64px 24px 56px", display: "flex", flexDirection: "column", gap: 32 }}>
          <PricingPlans plans={plans} save={save} />
        </div>
      </section>

      {plans.length ? (
        <section className={s.sec} style={{ paddingBottom: 0, gap: 24 }}>
          <div className={s.secHead}>
            <h2>Compare plans</h2>
            <p>Limits side by side. Every plan includes Assistant interviews, explained scores and email support.</p>
          </div>
          <div className="tl-table-wrap">
            <div className="tl-table-scroll">
              <table className="tl-table" style={{ minWidth: 640 }}>
                <caption className="tl-sr-only">Plan comparison</caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "32%" }}>
                      Feature
                    </th>
                    {plans.map((p) => (
                      <th key={p.slug} scope="col" style={{ textAlign: "center", color: p.is_popular ? "var(--accent-ink)" : undefined }}>
                        {p.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, key, per]) => (
                    <tr key={key}>
                      <th scope="row" style={{ background: "transparent", color: "var(--ink-2)", fontSize: 14, fontWeight: 500, textAlign: "left" }}>
                        {label}
                      </th>
                      {plans.map((p) => (
                        <td key={p.slug} style={{ textAlign: "center" }}>
                          {fmt(p.limits[key])}
                          {p.limits[key] != null && p.limits[key]! < 100000 && per && p.slug !== "trial" ? per : ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      <section className={s.sec} style={{ paddingBottom: 0, gap: 24 }}>
        <div className={s.secHead}>
          <h2>Questions, answered</h2>
          <p>The short version.</p>
        </div>
        <Faq />
      </section>

      <section style={{ padding: "72px 24px" }}>
        <div className={s.cta}>
          <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 8 }}>
            <h2>Not sure which plan fits?</h2>
            <p>Book a demo. We set up your workspace for you.</p>
          </div>
          <Link className="tl-btn tl-btn-primary tl-btn-lg" href="/demo">
            Book a demo
          </Link>
        </div>
      </section>
    </main>
  );
}
