import Link from "next/link";
import s from "../marketing.module.css";

export const metadata = { title: "For employers", description: "AI screens every CV and runs the first interview. You make the call." };

const Check = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

const FEATURES: [string, string, React.ReactNode][] = [
  ["Screens every CV in seconds", "Each application scored against your job, with reasons.", <path key="1" d="M14 3H6v18h12V7zM14 3v4h4M9 13l2 2 4-4" />],
  ["AI runs the first interview", "Voice interviews at any hour. No scheduling.", <path key="2" d="M9 3h6v11a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3" />],
  ["Questions differ per candidate, same rubric", "Hard to leak. Easy to compare.", <path key="3" d="M4 6h16M4 12h10M4 18h6M17 15l2 2 3-3" />],
  ["An expert Assistant for every role", "Probes like a senior peer in that field.", <path key="4" d="M12 3l2.5 5 5.5.8-4 3.9.9 5.5L12 15.6 7.1 18.2l.9-5.5-4-3.9 5.5-.8z" />],
  ["Proctoring built in", "Integrity checks run in every session.", <path key="5" d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4" />],
  ["Works with your tools", "Google Calendar, Drive and Sheets.", <path key="6" d="M4 5h16v14H4zM4 9h16M9 5v4M15 5v4" />],
];

const COLS: { title: string; rows: [string, string, string, string][] }[] = [
  { title: "CV screened", rows: [["AO", "Ama Owusu", "tl-pill tl-pill-strong", "Strong fit"], ["LF", "Lena Fischer", "tl-pill tl-pill-good", "Good fit"], ["TB", "Tunde Bello", "tl-pill tl-pill-partial", "Partial fit"]] },
  { title: "AI interview", rows: [["KM", "Kwame Mensah", "tl-pill tl-pill-ok", "Completed"], ["PN", "Priya Nair", "tl-pill tl-pill-info", "In progress"], ["DR", "Diego Ruiz", "tl-pill tl-pill-grey", "Invited"]] },
  { title: "Shortlist", rows: [["SH", "Sara Haile", "tl-pill tl-pill-indigo", "Ranked 1st"], ["KM", "Kwame Mensah", "tl-pill tl-pill-indigo", "Ranked 2nd"], ["JL", "Jin Lee", "tl-pill tl-pill-indigo", "Ranked 3rd"]] },
];
const AV = ["var(--accent-tint)|var(--accent-ink)", "var(--info-tint)|var(--info-ink)", "var(--warn-tint)|var(--warn-ink)", "var(--ok-tint)|var(--ok-ink)"];

export default function ForEmployers() {
  return (
    <main>
      <section className="tl-hero" style={{ borderBottom: "1px solid var(--line)" }}>
        <div className={s.heroIn}>
          <div className={s.heroText}>
            <span className="tl-pill tl-pill-indigo" style={{ alignSelf: "flex-start" }}>
              For hiring teams
            </span>
            <h1 className={s.h1}>
              Hire faster.
              <br />
              Interview fairly.
            </h1>
            <p className={s.lead}>AI screens every CV and runs the first interview. You make the call.</p>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <Link className="tl-btn tl-btn-primary tl-btn-lg" href="/demo">
                Book a demo
              </Link>
              <Link className="tl-btn tl-btn-secondary tl-btn-lg" href="/pricing">
                See pricing
              </Link>
            </div>
          </div>
          <div role="img" aria-label="Preview of the applicants pipeline" className={s.preview}>
            <div className={s.pvHead}>
              <span style={{ display: "flex", gap: 5 }}>
                {[0, 1, 2].map((i) => (
                  <span key={i} style={{ width: 9, height: 9, borderRadius: "50%", background: "var(--line-strong)" }} />
                ))}
              </span>
              <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                Senior Backend Engineer · Applicants
              </span>
              <span className="tl-pill tl-pill-grey">Sample</span>
            </div>
            <div className={s.pvCols}>
              {COLS.map((c, ci) => (
                <div key={c.title} className={`${s.pvCol} ${ci === 2 ? s.hideSm : ""}`}>
                  <div style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", paddingBottom: 4 }}>{c.title}</div>
                  {c.rows.map(([ini, name, pill, label], i) => {
                    const [bg, fg] = AV[(ci + i) % AV.length].split("|");
                    return (
                      <div key={name + i} className={s.pvItem}>
                        <span className={s.pvAv} style={{ background: bg, color: fg }}>
                          {ini}
                        </span>
                        <span style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
                          <span className={pill} style={{ alignSelf: "flex-start", fontSize: 11, padding: "3px 6px" }}>
                            {label}
                          </span>
                        </span>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "12px 16px", borderTop: "1px solid var(--line)", fontSize: 12, color: "var(--muted)" }}>
              <span className={s.check}>
                <Check />
              </span>
              <span>Scored on one rubric · Every score explained</span>
            </div>
          </div>
        </div>
      </section>

      <section className={s.sec}>
        <div className={s.secHead}>
          <h2>The whole first round, handled.</h2>
          <p>From CV to shortlist without the busywork.</p>
        </div>
        <div className={s.grid}>
          {FEATURES.map(([t, d, icon]) => (
            <div key={t} className={`tl-card ${s.feature}`}>
              <span className={s.icon}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  {icon}
                </svg>
              </span>
              <h3>{t}</h3>
              <p>{d}</p>
            </div>
          ))}
        </div>
      </section>

      <section className={s.softBand}>
        <div className={s.sec} style={{ paddingTop: 72 }}>
          <div className={s.secHead}>
            <h2>How it works</h2>
            <p>Three steps from job to shortlist.</p>
          </div>
          <div className={s.steps}>
            {[
              ["Upload a job description", "Paste it or pick it from Google Drive."],
              ["AI designs the interview", "Questions, rubric and role expert, ready to edit."],
              ["Review ranked candidates", "Scores with reasons. You decide who moves on."],
            ].map(([t, d], i) => (
              <div key={t} className={s.step}>
                <span className={s.stepN}>{i + 1}</span>
                <h3 style={{ fontSize: 17 }}>{t}</h3>
                <p>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="commitments" aria-label="Our commitments" style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 0", scrollMarginTop: 16 }}>
        <div className={s.commit}>
          {["People make the decision", "Explains every score", "Never records video"].map((t) => (
            <div key={t}>
              <span className={s.check}>
                <Check />
              </span>
              {t}
            </div>
          ))}
        </div>
      </section>

      <section style={{ padding: "72px 24px" }}>
        <div className={s.cta}>
          <div style={{ flex: "1 1 320px", display: "flex", flexDirection: "column", gap: 8 }}>
            <h2>See it on your own job</h2>
            <p>AI and integrations included, no extra fees.</p>
          </div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link className="tl-btn tl-btn-primary tl-btn-lg" href="/demo">
              Book a demo
            </Link>
            <Link className="tl-btn tl-btn-secondary tl-btn-lg" href="/employer/sign-up">
              Start free trial
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
