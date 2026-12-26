"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { emit } from "@/lib/automation";
import { bookingLinkFor } from "@/lib/calendar";
import { reviewCv } from "@/lib/ai/agents/cv";
import { checkLimit } from "@/lib/employer/limits";
import { getApplication } from "@/lib/employer/data";
import type { ActionResult } from "@/lib/employer/format";

const Id = z.string().uuid();
const PENDING = "Your workspace is being reviewed. Candidates open after approval.";

function inviteEmail(o: { name: string; org: string; job: string; booking: string | null; interview: string }) {
  const first = o.name.split(" ")[0] || "there";
  const lines = [
    `Hi ${first},`,
    "",
    `${o.org} would like you to take the next step for the ${o.job} role: a short interview with the TalentLens Assistant.`,
    "",
    o.booking ? `1. Pick a time that suits you: ${o.booking}` : null,
    `${o.booking ? "2. " : ""}When you are ready, start the interview here: ${o.interview}`,
    "",
    "The interview checks your camera, microphone and connection first. Find a quiet place with good light.",
    "A person at the company reviews every result and makes the decision.",
    "",
    "Good luck,",
    "TalentLens",
  ].filter((l) => l !== null);
  return lines.join("\n");
}

export async function shortlistApplication(appId: string): Promise<ActionResult<{ sessionId: string }>> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: PENDING };
  if (!Id.safeParse(appId).success) return { ok: false, error: "Application not found" };
  const found = await getApplication(ctx.org.id, appId);
  if (!found) return { ok: false, error: "Application not found" };
  const { app, job, candidate } = found;
  if (["shortlisted", "invited", "interviewed", "hired"].includes(app.status)) return { ok: false, error: `${candidate.name} is already shortlisted` };

  const over = await checkLimit(ctx.org.id, "interviews");
  if (over) return { ok: false, error: over, upgrade: true };

  const { data: session, error: sErr } = await db()
    .from("interview_sessions")
    .insert({ kind: "live", status: "ready", job_id: job.id, candidate_id: app.candidate_id, application_id: app.id, sponsored: false })
    .select("id")
    .single();
  if (sErr || !session) return { ok: false, error: "Could not create the interview. Please try again." };

  await db().from("applications").update({ status: "shortlisted" }).eq("id", app.id);

  const { data: cal } = await db().from("org_connections").select("provider").eq("org_id", ctx.org.id).eq("kind", "calendar").maybeSingle();
  let link: string | null = null;
  try {
    link = await bookingLinkFor({ orgId: ctx.org.id, applicationId: app.id, candidateEmail: candidate.email, candidateName: candidate.name });
  } catch {
    link = null;
  }
  await db().from("bookings").insert({ application_id: app.id, provider: cal?.provider ?? "none", meeting_url: link, status: "invited" });

  const interview = `${env.appUrl}/interview/${session.id}/check`;
  if (candidate.email) {
    await sendEmail({
      to: candidate.email,
      subject: `Interview invitation: ${job.title} at ${ctx.org.name}`,
      text: inviteEmail({ name: candidate.name, org: ctx.org.name, job: job.title, booking: link, interview }),
    });
  }
  await emit("application.shortlisted", { applicationId: app.id, jobId: job.id, sessionId: session.id, candidateId: app.candidate_id, bookingUrl: link }, { orgId: ctx.org.id });
  revalidatePath("/employer");
  revalidatePath("/employer/candidates");
  return { ok: true, data: { sessionId: session.id }, message: `${candidate.name} shortlisted` };
}

export async function resendInvite(appId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: PENDING };
  const found = Id.safeParse(appId).success ? await getApplication(ctx.org.id, appId) : null;
  if (!found) return { ok: false, error: "Application not found" };
  const { data: session } = await db().from("interview_sessions").select("id, status").eq("application_id", appId).eq("kind", "live").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!session) return { ok: false, error: "Shortlist the candidate first" };
  const { data: booking } = await db().from("bookings").select("meeting_url").eq("application_id", appId).order("created_at", { ascending: false }).limit(1).maybeSingle();
  await sendEmail({
    to: found.candidate.email,
    subject: `Reminder: interview for ${found.job.title} at ${ctx.org.name}`,
    text: inviteEmail({ name: found.candidate.name, org: ctx.org.name, job: found.job.title, booking: booking?.meeting_url ?? null, interview: `${env.appUrl}/interview/${session.id}/check` }),
  });
  return { ok: true, message: "Invite sent again" };
}

export async function rejectApplication(appId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: PENDING };
  const found = Id.safeParse(appId).success ? await getApplication(ctx.org.id, appId) : null;
  if (!found) return { ok: false, error: "Application not found" };
  if (found.app.status === "rejected") return { ok: false, error: "Already rejected" };
  await db().from("applications").update({ status: "rejected" }).eq("id", appId);
  // Cancel an interview that has not started yet.
  await db().from("interview_sessions").update({ status: "abandoned" }).eq("application_id", appId).eq("kind", "live").eq("status", "ready");
  if (found.candidate.email) {
    await sendEmail({
      to: found.candidate.email,
      subject: `Your application for ${found.job.title}`,
      text: [
        `Hi ${found.candidate.name.split(" ")[0] || "there"},`,
        "",
        `Thank you for applying for the ${found.job.title} role at ${ctx.org.name}. After careful review, they have decided not to move forward with your application.`,
        "",
        "You can keep practising and apply for other roles on TalentLens.",
        "",
        "TalentLens",
      ].join("\n"),
    });
  }
  revalidatePath("/employer");
  revalidatePath("/employer/candidates");
  return { ok: true, message: `${found.candidate.name} rejected` };
}

export async function markHired(appId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: PENDING };
  const found = Id.safeParse(appId).success ? await getApplication(ctx.org.id, appId) : null;
  if (!found) return { ok: false, error: "Application not found" };
  await db().from("applications").update({ status: "hired" }).eq("id", appId);
  revalidatePath("/employer");
  return { ok: true, message: `${found.candidate.name} marked as hired` };
}

/** Screen an application's CV against the job (counts toward the plan's CV screens). */
export async function screenApplication(appId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: PENDING };
  const found = Id.safeParse(appId).success ? await getApplication(ctx.org.id, appId) : null;
  if (!found) return { ok: false, error: "Application not found" };
  const over = await checkLimit(ctx.org.id, "cv_screens");
  if (over) return { ok: false, error: over, upgrade: true };
  const { data: cv } = found.app.cv_id ? await db().from("cvs").select("text").eq("id", found.app.cv_id).maybeSingle() : { data: null };
  if (!cv?.text) return { ok: false, error: "This candidate has no CV text to screen" };
  const { data: job } = await db().from("jobs").select("title, domain, summary, must_haves, nice_to_haves, key_terms").eq("id", found.job.id).single();
  try {
    const r = await reviewCv({ cvText: cv.text, job, ctx: { orgId: ctx.org.id, userId: ctx.profile.id } });
    await db()
      .from("applications")
      .update({ fit_score: r.score, fit_band: r.band, screening: { summary: r.summary, matched: r.matched, gaps: r.gaps }, status: found.app.status === "applied" ? "screened" : found.app.status })
      .eq("id", appId);
  } catch {
    return { ok: false, error: "CV screening is not available right now. Please try again later." };
  }
  revalidatePath("/employer");
  return { ok: true, message: "CV screened" };
}
