// POST /api/google/sheet-row — called by n8n (signed).
//   {application_id, cv_link?}            → add (or refresh) the applicant's row in the job's tab
//   {application_id, interview_score, …}  → update the interview score (and status) on that row
import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { fitLabel } from "@/lib/automation";
import { verifyN8nRequest, appendApplicantRow, updateApplicantRow, googleClient, GoogleNotConfigured, GoogleNotConnected } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await verifyN8nRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const b = auth.body;
  const appId = String(b.application_id ?? b.applicationId ?? "");
  try {
    await googleClient();
    const { data: app } = await db()
      .from("applications")
      .select("id, job_id, fit_score, status, created_at, jobs(org_id, title), profiles(full_name, email)")
      .eq("id", appId)
      .maybeSingle();
    if (!app) return NextResponse.json({ error: "application not found" }, { status: 404 });
    const job = app.jobs as { org_id: string; title: string } | null;
    const who = app.profiles as { full_name: string | null; email: string } | null;
    if (!job) return NextResponse.json({ error: "job not found" }, { status: 404 });
    const cvLink = typeof b.cv_link === "string" ? b.cv_link : undefined;

    if (b.interview_score !== undefined || b.overall_score !== undefined) {
      const score = Number(b.interview_score ?? b.overall_score);
      const patch = { interviewScore: Number.isFinite(score) ? score : null, status: "Interviewed", ...(cvLink ? { cvLink } : {}) };
      let done = await updateApplicantRow(job.org_id, app.job_id, job.title, app.id, patch);
      if (!done) {
        await appendApplicantRow(job.org_id, { jobId: app.job_id, jobTitle: job.title, applicationId: app.id, name: who?.full_name ?? "", email: who?.email ?? "", fitScore: app.fit_score, fitBand: fitLabel(app.fit_score), cvLink, appliedAt: app.created_at });
        done = await updateApplicantRow(job.org_id, app.job_id, job.title, app.id, patch);
      }
      return NextResponse.json({ ok: done, action: "updated" });
    }

    const r = await appendApplicantRow(job.org_id, {
      jobId: app.job_id,
      jobTitle: job.title,
      applicationId: app.id,
      name: who?.full_name ?? "",
      email: who?.email ?? "",
      fitScore: app.fit_score,
      fitBand: fitLabel(app.fit_score),
      cvLink,
      appliedAt: app.created_at,
    });
    return NextResponse.json({ ok: true, action: r.updated ? "updated" : "appended" });
  } catch (e) {
    if (e instanceof GoogleNotConfigured) return NextResponse.json({ error: e.message }, { status: 503 });
    if (e instanceof GoogleNotConnected) return NextResponse.json({ ok: false, skipped: e.message }, { status: 409 });
    console.error("[google] sheet-row failed", e);
    return NextResponse.json({ error: "sheet update failed" }, { status: 502 });
  }
}
