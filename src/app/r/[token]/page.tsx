import Link from "next/link";
import { companyName } from "@/lib/jobsources/access";
import { db } from "@/lib/supabase/server";
import { asBand, BAND_PILL, longDate } from "@/lib/candidate/format";
import { ScoreRing } from "@/components/candidate/ScoreRing";
import { PrintButton } from "@/components/candidate/PrintButton";
import s from "./report.module.css";

export const metadata = { title: "Your interview report", robots: { index: false, follow: false } };

type Phase = { position?: number; name?: string; score?: number; feedback?: string };

/** Turns a reviewer's risk note into a kind, forward-looking "to work on" line. */
function kindly(risk: string): string {
  let t = risk.trim().replace(/\.$/, "");
  const rules: [RegExp, string][] = [
    [/^(no|lacks?|lacking|missing|without)\s+(clear\s+)?(evidence of\s+)?/i, "Show "],
    [/^(limited|little|weak|thin|poor|vague|unclear)\s+(evidence of\s+|examples of\s+)?/i, "Build on "],
    [/^(struggled|struggles) (with|to)\s+/i, "Practise "],
    [/^(did not|didn't|could not|couldn't)\s+/i, "Next time, "],
    [/^(needs?|need) (to\s+)?/i, ""],
  ];
  for (const [re, rep] of rules) {
    if (re.test(t)) {
      t = t.replace(re, rep);
      break;
    }
  }
  t = t.replace(/\b(red flag|concern|risk|fail(ed|ure)?)\b/gi, "area to grow");
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const isPast = (iso: string) => new Date(iso).getTime() < Date.now();

export default async function SharedReport({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[0-9a-f]{16,128}$/i.test(token);
  const { data } = valid
    ? await db()
        .from("report_shares")
        .select(
          "id, note, expires_at, revoked_at, view_count, reports(overall_score, band, summary, phase_summaries, strengths, risks, next_steps, interview_sessions(ended_at, created_at, jobs(title, source, company_name, organizations(name))))",
        )
        .eq("token", token)
        .maybeSingle()
    : { data: null };

  type Row = {
    id: string;
    note: string | null;
    expires_at: string;
    revoked_at: string | null;
    view_count: number;
    reports: {
      overall_score: number;
      band: string;
      summary: string | null;
      phase_summaries: Phase[] | null;
      strengths: string[];
      risks: string[];
      next_steps: string | null;
      interview_sessions: {
        ended_at: string | null;
        created_at: string;
        jobs: { title: string; source: string; company_name: string | null; organizations: { name: string } | null } | null;
      } | null;
    } | null;
  };
  const row = data as unknown as Row | null;
  const expired = !row || !row.reports || !!row.revoked_at || isPast(row.expires_at);

  if (expired) {
    return (
      <main className={s.main}>
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 10, padding: "56px 24px" }}>
          <span
            style={{
              width: 48,
              height: 48,
              borderRadius: "50%",
              background: "var(--soft-2)",
              color: "var(--muted)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </span>
          <h1 className="tl-h2" style={{ fontSize: 18 }}>
            This link has expired.
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>Ask the employer for a new one.</p>
        </section>
      </main>
    );
  }

  await db()
    .from("report_shares")
    .update({ view_count: row.view_count + 1 })
    .eq("id", row.id);
  const r = row.reports!;
  const sess = r.interview_sessions;
  const company = (sess?.jobs ? companyName(sess.jobs, sess.jobs.organizations?.name) : "") || "The employer";
  const b = asBand(r.band, r.overall_score);
  const phases = (Array.isArray(r.phase_summaries) ? r.phase_summaries : []).filter((p) => p && typeof p.name === "string").sort((a, z) => (a.position ?? 0) - (z.position ?? 0));
  const toWork = (r.risks ?? []).map(kindly).filter(Boolean);

  return (
    <main className={s.main}>
      <section style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "flex-end" }}>
        <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 className={`tl-h1 ${s.h1}`}>
            {sess?.jobs?.title ?? "Interview"}&nbsp;· {company}
          </h1>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>
            Interview {longDate(sess?.ended_at ?? sess?.created_at)} · Shared by {company}
          </span>
        </div>
        <PrintButton />
      </section>

      {row.note ? <blockquote className={s.note}>“{row.note}”</blockquote> : null}

      <section className="tl-card" aria-labelledby="cr-overall" style={{ display: "flex", flexWrap: "wrap", gap: 20, alignItems: "center" }}>
        <ScoreRing score={r.overall_score} band={b} size={112} label="Overall score" />
        <div style={{ flex: "1 1 260px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <h2 id="cr-overall" className="tl-h2">
              Overall score
            </h2>
            <span className={BAND_PILL[b]}>{b}</span>
          </div>
          {r.summary ? <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ink-2)" }}>{r.summary}</p> : null}
        </div>
      </section>

      {phases.length ? (
        <section className="tl-card" aria-labelledby="cr-phases" style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 id="cr-phases" className="tl-h2" style={{ marginBottom: 6 }}>
            By phase
          </h2>
          {phases.map((p, i) => {
            const score = Math.max(0, Math.min(100, Math.round(Number(p.score) || 0)));
            return (
              <div key={i} className={s.row}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600 }}>{p.name}</span>
                  <span style={{ fontSize: 15, fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>{score}</span>
                </div>
                <div className={s.bar} role="img" aria-label={`${p.name} ${score} of 100`}>
                  <span style={{ width: `${score}%` }} />
                </div>
                {p.feedback ? <p style={{ margin: 0, fontSize: 14, lineHeight: 1.5, color: "var(--muted)" }}>{p.feedback}</p> : null}
              </div>
            );
          })}
        </section>
      ) : null}

      {r.strengths?.length || toWork.length ? (
        <section className="tl-card" style={{ display: "flex", flexWrap: "wrap", gap: "20px 32px" }}>
          {r.strengths?.length ? (
            <div className={s.list}>
              <h2 className="tl-h2">Strengths</h2>
              <ul>
                {r.strengths.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {toWork.length ? (
            <div className={s.list}>
              <h2 className="tl-h2">To work on</h2>
              <ul>
                {toWork.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      <section style={{ display: "flex", flexWrap: "wrap", gap: "8px 16px", alignItems: "center" }}>
        <span style={{ flex: "1 1 280px", fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{r.next_steps || `${company} will contact you about next steps.`}</span>
        <Link href="/practice" className={s.more}>
          Practise more
        </Link>
      </section>
      <span style={{ fontSize: 12, color: "var(--muted)" }}>Assessed with the TalentLens Assistant. Hiring decisions are made by people.</span>
    </main>
  );
}
