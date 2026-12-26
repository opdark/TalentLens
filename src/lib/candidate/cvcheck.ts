import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase/server";
import type { Profile } from "@/lib/auth";
import { reviewCv, type CvReview } from "@/lib/ai/agents/cv";
import { InsufficientPointsError, refund, spend } from "@/lib/points";
import { getOwnCv, UserError } from "@/lib/candidate/cvs";
import type { Json } from "@/lib/database.types";
import { canUseJob } from "@/lib/jobsources/access";

/** Spends the CV review rate, runs the review, and stores it. Refunds if anything fails after spending. */
export async function runCvCheck(profile: Profile, cvId: string, jobId: string | null): Promise<string> {
  const cv = await getOwnCv(profile.id, cvId);
  if (!cv) throw new UserError("Choose one of your CVs");
  let job = null;
  if (jobId) {
    const { data } = await db()
      .from("jobs")
      .select("id, org_id, title, domain, summary, must_haves, nice_to_haves, key_terms, status, source, owner_id")
      .eq("id", jobId)
      .in("status", ["open", "closed"])
      .maybeSingle();
    if (!data || !canUseJob(data, profile.id)) throw new UserError("That job is no longer available");
    job = data;
  }

  const reviewId = randomUUID();
  let spent = 0;
  try {
    spent = (await spend(profile.id, "cv_review", reviewId)).spent;
  } catch (e) {
    if (e instanceof InsufficientPointsError) throw new UserError(e.message);
    throw e;
  }

  try {
    // The candidate pays (points), so usage is attributed to the candidate, not the employer.
    const review: CvReview = await reviewCv({ cvText: cv.text ?? "", job, ctx: { userId: profile.id } });
    const { error } = await db()
      .from("cv_reviews")
      .insert({
        id: reviewId,
        candidate_id: profile.id,
        cv_id: cv.id,
        job_id: job?.id ?? null,
        score: review.score,
        band: review.band,
        result: review as unknown as NonNullable<Json>,
        points_spent: spent,
      });
    if (error) throw error;
    return reviewId;
  } catch (e) {
    await refund(profile.id, spent, reviewId);
    console.error("[cv-check] failed, refunded", e);
    throw new UserError(`We couldn't finish the check. Your ${spent} pts were returned.`);
  }
}
