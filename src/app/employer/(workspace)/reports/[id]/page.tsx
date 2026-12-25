import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireEmployer } from "@/lib/auth";
import { env } from "@/lib/env";
import { anonLabel, getReportBundle } from "@/lib/employer/data";
import { clock, EVENT_LABEL, phaseLines } from "@/lib/pdf/report";
import { ReportView } from "@/components/employer/ReportView";

export const metadata: Metadata = { title: "Interview report" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployer({ approved: true });
  const { id } = await params;
  const b = await getReportBundle(ctx.org.id, id);
  if (!b) notFound();
  const share = b.activeShare;
  return (
    <ReportView
      report={{
        id: b.report.id,
        overall: b.report.overall_score,
        band: b.report.band,
        recommendation: b.report.recommendation,
        summary: b.report.summary,
        strengths: b.report.strengths,
        risks: b.report.risks,
        next_steps: b.report.next_steps,
        created_at: b.report.created_at,
      }}
      job={{ id: b.job.id, title: b.job.title }}
      candidate={{ name: b.candidate.name, email: b.candidate.email, anon: anonLabel(b.candidate.id) }}
      application={b.application ? { id: b.application.id, status: b.application.status, fit_score: b.application.fit_score, fit_band: b.application.fit_band } : null}
      phases={phaseLines(b)}
      events={b.events.map((e) => ({ id: e.id, at: clock(e.at, b.session.started_at), kind: e.kind, label: EVENT_LABEL[e.kind] ?? e.kind }))}
      turns={b.turns.map((t) => ({ id: t.id, at: clock(t.created_at, b.session.started_at), role: t.role, content: t.content, phase: t.phase_position }))}
      phaseNames={Object.fromEntries(b.phases.map((p) => [p.position, p.name]))}
      share={share ? { id: share.id, url: `${env.appUrl}/r/${share.token}`, expires_at: share.expires_at, view_count: share.view_count } : null}
    />
  );
}
