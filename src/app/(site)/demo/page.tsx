import { DemoForm } from "./DemoForm";

export const metadata = { title: "Book a demo" };

const Tick = () => (
  <span style={{ width: 24, height: 24, borderRadius: "50%", background: "var(--ok-tint)", color: "var(--ok-ink)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  </span>
);

export default function DemoPage() {
  return (
    <main style={{ maxWidth: 1180, margin: "0 auto", padding: "56px 24px 80px", display: "flex", flexWrap: "wrap", gap: "40px 56px", alignItems: "flex-start" }}>
      <div style={{ flex: "1 1 320px", maxWidth: 440, minWidth: 0, display: "flex", flexDirection: "column", gap: 20, paddingTop: 8 }}>
        <span className="tl-pill tl-pill-indigo" style={{ alignSelf: "flex-start" }}>
          30 minutes · Free
        </span>
        <h1 style={{ margin: 0, fontSize: "clamp(34px, 6vw, 44px)", lineHeight: 1.08, letterSpacing: "-0.035em", fontWeight: 700 }}>Book a 30-minute demo</h1>
        <p style={{ margin: 0, fontSize: 18, color: "var(--muted)" }}>See TalentLens on a role you&apos;re hiring for.</p>
        <ul style={{ listStyle: "none", margin: "4px 0 0", padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
          {["Your job turned into a live Assistant interview", "Ranked candidates, with every score explained", "Proctoring, integrations and the right plan"].map((t) => (
            <li key={t} style={{ display: "flex", gap: 12, alignItems: "flex-start", fontSize: 16, color: "var(--ink-2)" }}>
              <Tick />
              {t}
            </li>
          ))}
        </ul>
      </div>
      <DemoForm />
    </main>
  );
}
