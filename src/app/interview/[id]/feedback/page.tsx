import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { loadSession } from "@/lib/interview/context";
import { completeSession } from "@/lib/interview/engine";
import { isOpen } from "@/lib/interview/practice";
import type { PhaseSummary, ReportDetails } from "@/lib/ai/agents/reporter";
import { SiteChrome } from "@/components/site/SiteChrome";
import { FeedbackTabs, WaitForReport } from "@/components/interview/FeedbackTabs";
import { Spinner } from "@/components/ui";

export const metadata: Metadata = { title: "Practice feedback" };

const HEADLINE: Record<string, string> = { Strong: "Ready for the real interview", Good: "Ready with practice", Partial: "Getting there", Low: "Keep practising" };
const color = (s: number) => (s >= 80 ? "var(--ok-ink)" : s >= 65 ? "var(--info-ink)" : s >= 50 ? "var(--warn-ink)" : "var(--bad-ink)");

const endedLongAgo = (at: string | null) => !!at && Date.now() - Date.parse(at) > 60000;

type Report = { overall_score: number; band: string; summary: string | null; phase_summaries: PhaseSummary[]; details: ReportDetails; created_at: string };

export default async function FeedbackPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireRole("candidate", `/interview/${id}/feedback`);
  const l = await loadSession(id);
  if (!l || l.session.candidate_id !== profile.id) notFound();
  if (l.session.status === "ready" || l.session.status === "in_progress" || l.session.status === "paused") redirect(`/interview/${id}`);

  const wrap = (children: React.ReactNode) => (
    <SiteChrome cta={false}>
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 24px 64px", display: "flex", flexDirection: "column", gap: 28 }}>{children}</div>
    </SiteChrome>
  );

  if (l.session.status === "abandoned") {
    return wrap(
      <section style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start" }}>
        <h1 className="tl-h1">This interview was not started</h1>
        <Link className="tl-btn tl-btn-primary" href={l.job.source === "native" ? `/jobs/${l.job.id}` : `/practice/${l.job.id}`}>
          Back to job
        </Link>
      </section>,
    );
  }

  if (l.session.kind === "live") {
    return wrap(
      <section style={{ display: "flex", flexDirection: "column", gap: 12, alignItems: "flex-start", maxWidth: 640 }}>
        <div style={{ fontSize: 14, color: "var(--muted)" }}>
          Interview · {l.job.title} · {l.org.name}
        </div>
        <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.1, letterSpacing: "-0.03em", fontWeight: 700 }}>Interview complete</h1>
        <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: "var(--muted)" }}>Thank you. {l.org.name} will review your interview. People make the hiring decisions.</p>
        <Link className="tl-btn tl-btn-primary tl-btn-lg" href="/account?tab=applications">
          My applications
        </Link>
      </section>,
    );
  }

  const { data } = await db().from("reports").select("overall_score, band, summary, phase_summaries, details, created_at").eq("session_id", id).maybeSingle();
  const report = data as Report | null;
  if (!report) {
    // Ended long ago but no report (e.g. the server stopped mid-way): write it now.
    if (endedLongAgo(l.session.ended_at)) await completeSession(id);
    return wrap(
      <section role="status" style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "center", padding: "64px 0", textAlign: "center" }}>
        <Spinner large />
        <h1 className="tl-h1">Writing your feedback…</h1>
        <p style={{ margin: 0, fontSize: 15, color: "var(--muted)" }}>This takes a few seconds.</p>
        <WaitForReport />
      </section>,
    );
  }
  const { count: applied } = await db().from("applications").select("id", { count: "exact", head: true }).eq("job_id", l.job.id).eq("candidate_id", profile.id);
  // A web job whose listing has gone: no new practice and no dead link.
  const gone = l.job.source === "web" && !isOpen(l.job);
  const phases = (report.phase_summaries ?? []).filter((p) => p.score != null);
  const details: ReportDetails = { strengths: [], gaps: [], model_answer: null, ...((report.details ?? {}) as Partial<ReportDetails>) };

  return wrap(
    <>
      <section style={{ display: "flex", flexWrap: "wrap", gap: 24, alignItems: "center" }}>
        <div style={{ flex: "1 1 420px", minWidth: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ fontSize: 14, color: "var(--muted)" }}>Practice · {l.job.title}</div>
          <h1 style={{ margin: 0, fontSize: 36, lineHeight: 1.1, letterSpacing: "-0.03em", fontWeight: 700 }}>{HEADLINE[report.band] ?? "Your feedback"}</h1>
          {report.summary ? <p style={{ margin: 0, fontSize: 16, lineHeight: 1.55, color: "var(--muted)", maxWidth: 600 }}>{report.summary}</p> : null}
        </div>
        <div className="tl-card" style={{ display: "flex", alignItems: "baseline", gap: 6, padding: "18px 24px" }} aria-label={`Score ${report.overall_score} out of 100`}>
          <span style={{ fontSize: 48, fontWeight: 700, letterSpacing: "-0.03em" }} data-testid="overall">
            {report.overall_score}
          </span>
          <span style={{ fontSize: 16, color: "var(--muted)" }}>/ 100</span>
        </div>
      </section>

      {phases.length ? (
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }} aria-label="Sections">
          {phases.map((p) => (
            <div key={p.position} className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 10, padding: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{p.name}</h2>
                <span style={{ fontSize: 20, fontWeight: 700 }}>{p.score}</span>
              </div>
              <div className="tl-progress" style={{ height: 8 }}>
                <span style={{ width: `${p.score}%`, background: color(p.score ?? 0) }} />
              </div>
              <div style={{ fontSize: 12, color: "var(--muted)", lineHeight: 1.5 }}>{p.kind === "mcq" ? p.feedback : p.note ? `${p.note}. ${p.feedback}` : p.feedback}</div>
            </div>
          ))}
        </section>
      ) : null}

      <FeedbackTabs details={details} />

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center" }}>
        {gone ? (
          <span role="status" style={{ fontSize: 14, color: "var(--muted)" }}>
            This job is no longer listed{l.job.source_name ? ` on ${l.job.source_name}` : ""}.
          </span>
        ) : (
          <Link className="tl-btn tl-btn-primary tl-btn-lg" href={`/practice/${l.job.id}`}>
            Practise again
          </Link>
        )}
        {l.job.source !== "native" ? (
          l.job.source_url && !gone ? (
            <a className="tl-btn tl-btn-secondary tl-btn-lg" href={l.job.source_url} target="_blank" rel="noopener noreferrer nofollow">
              Apply on {l.job.source_name ?? "site"}
            </a>
          ) : null
        ) : applied ? (
          <Link className="tl-btn tl-btn-secondary tl-btn-lg" href="/account?tab=applications">
            My applications
          </Link>
        ) : (
          <Link className="tl-btn tl-btn-secondary tl-btn-lg" href={`/jobs/${l.job.id}`}>
            Apply now
          </Link>
        )}
        <span style={{ flex: "1 1 260px", fontSize: 13, color: "var(--muted)" }}>Assistant feedback · People make hiring decisions</span>
      </div>
    </>,
  );
}
