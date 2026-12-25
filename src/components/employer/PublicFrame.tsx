"use client";
import "./employer.css";
import Link from "next/link";
import type { ReactNode } from "react";
import { Combobox, DOMAINS, LogoMark, ThemeToggle } from "@/components/ui";

export function PublicFrame({ children, signIn = true }: { children: ReactNode; signIn?: boolean }) {
  return (
    <div style={{ minHeight: "100vh", background: "var(--soft)", color: "var(--ink)" }}>
      <header className="emp-public-head">
        <div>
          <Link href="/" aria-label="TalentLens home" style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--ink)", fontWeight: 700, fontSize: 18, letterSpacing: "-0.02em", textDecoration: "none" }}>
            <LogoMark /> TalentLens
          </Link>
          <span className="tl-pill tl-pill-grey emp-desk">For employers</span>
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginLeft: "auto" }}>
            {signIn ? (
              <Link className="tl-btn tl-btn-ghost emp-desk" href="/sign-in?next=/employer" style={{ color: "var(--ink)" }}>
                Sign in
              </Link>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main id="main" className="emp-public-main">{children}</main>
    </div>
  );
}

export type CompanyForm = { company: string; industry: string; size: string; country: string; registration_no: string; about: string; website: string };
export const EMPTY_COMPANY: CompanyForm = { company: "", industry: "", size: "11–50", country: "Ghana", registration_no: "", about: "", website: "" };
export const SIZES = ["1–10", "11–50", "51–200", "201–1,000", "1,000+"];
export const COUNTRIES = ["Ghana", "Nigeria", "Kenya", "South Africa", "Côte d'Ivoire", "Senegal", "Rwanda", "Uganda", "Tanzania", "Egypt", "United Kingdom", "United States", "Other"];

export function CompanyFields({ f, set }: { f: CompanyForm; set: <K extends keyof CompanyForm>(k: K, v: CompanyForm[K]) => void }) {
  return (
    <>
      <label className="tl-label">
        Company name
        <input type="text" autoComplete="organization" value={f.company} onChange={(e) => set("company", e.target.value)} />
      </label>
      <div className="tl-label">
        <span>Industry</span>
        <Combobox label={f.industry || "Choose an industry"} fullWidth placeholder="Search industries" options={DOMAINS.map((d) => ({ value: d, label: d }))} value={f.industry ? [f.industry] : []} onChange={(v) => v[0] && set("industry", v[0])} />
      </div>
      <label className="tl-label">
        Website (optional)
        <input type="url" placeholder="https://" value={f.website} onChange={(e) => set("website", e.target.value)} />
      </label>
      <div className="emp-two">
        <label className="tl-label">
          Company size
          <select value={f.size} onChange={(e) => set("size", e.target.value)}>
            {SIZES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="tl-label">
          Country
          <select value={f.country} onChange={(e) => set("country", e.target.value)}>
            {COUNTRIES.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      </div>
      <label className="tl-label">
        Registration number (optional)
        <input type="text" value={f.registration_no} onChange={(e) => set("registration_no", e.target.value)} />
      </label>
      <label className="tl-label">
        What you do
        <textarea rows={3} placeholder="A sentence or two about your business" value={f.about} onChange={(e) => set("about", e.target.value)} />
        <span className="tl-help">Gives the AI interviewer context about your company.</span>
      </label>
    </>
  );
}
