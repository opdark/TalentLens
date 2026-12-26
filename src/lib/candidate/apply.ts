import "server-only";
import { db } from "@/lib/supabase/server";
import type { Profile } from "@/lib/auth";
import { reviewCv } from "@/lib/ai/agents/cv";
import { emit } from "@/lib/automation";
import { getOwnCv, UserError } from "@/lib/candidate/cvs";
import { isJobOpen } from "@/lib/candidate/jobs";
import type { Json } from "@/lib/database.types";

/**
 * Creates the application, screens the CV against the job (the employer pays; no candidate points),
 * stores the fit, and fires application.created.
 */
export async function applyWithCv(profile: Profile, jobId: string, cvId: string): Promise<{ applicationId: string }> {
  const { data: job } = await db()
    .from("jobs")
    .select("id, org_id, title, domain, summary, must_haves, nice_to_haves, key_terms, status, closes_at")
    .eq("id", jobId)
    .eq("source", "native") // web and pasted jobs are applied for on the original site
    .maybeSingle();
  if (!job || (job.status !== "open" && job.status !== "closed")) throw new UserError("This job is not available");
  if (!isJobOpen(job)) throw new UserError("Applications for this job are closed");
  const cv = await getOwnCv(profile.id, cvId);
  if (!cv) throw new UserError("Choose one of your CVs");

  const { data: existing } = await db().from("applications").select("id").eq("job_id", jobId).eq("candidate_id", profile.id).maybeSingle();
  if (existing) throw new UserError("You have already applied to this job");

  const { data: app, error } = await db().from("applications").insert({ job_id: jobId, candidate_id: profile.id, cv_id: cv.id, status: "applied" }).select("id").single();
  if (error) {
    if (error.code === "23505") throw new UserError("You have already applied to this job");
    throw error;
  }

  try {
    const review = await reviewCv({ cvText: cv.text ?? "", job, ctx: { orgId: job.org_id, userId: profile.id } });
    await db()
      .from("applications")
      .update({ fit_score: review.score, fit_band: review.band, screening: review as unknown as NonNullable<Json> })
      .eq("id", app.id);
  } catch (e) {
    // The application stands; the employer can re-screen later.
    console.error("[apply] CV screening failed", e);
  }

  await emit(
    "application.created",
    { application_id: app.id, job_id: job.id, job_title: job.title, candidate_id: profile.id, candidate_name: profile.full_name, candidate_email: profile.email },
    { orgId: job.org_id },
  );
  return { applicationId: app.id };
}
