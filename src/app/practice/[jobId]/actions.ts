"use server";
import { z } from "zod";
import { db } from "@/lib/supabase/server";
import { getProfile } from "@/lib/auth";
import { InsufficientPointsError, refund, spend } from "@/lib/points";
import { practiceAction } from "@/lib/rates";
import { eligibility, getPracticeJob } from "@/lib/interview/practice";

export type StartResult = { ok: true; id: string } | { ok: false; error: string; needPoints?: number };

const Input = z.object({ jobId: z.string().uuid() });

export async function startPractice(input: { jobId: string }): Promise<StartResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "That job was not found." };
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Please sign in." };
  if (profile.role !== "candidate") return { ok: false, error: "Practice interviews are for candidate accounts." };
  const job = await getPracticeJob(parsed.data.jobId, profile.id);
  if (!job) return { ok: false, error: "That job was not found." };
  const el = await eligibility(profile, job);
  if (el.resumeId) return { ok: true, id: el.resumeId };
  if (el.blocked) return { ok: false, error: el.blocked.message };

  const id = crypto.randomUUID();
  let spent = 0;
  if (!el.sponsored) {
    try {
      spent = (await spend(profile.id, practiceAction(job.source), id)).spent;
    } catch (e) {
      if (e instanceof InsufficientPointsError) return { ok: false, error: e.message, needPoints: e.needed };
      return { ok: false, error: "We couldn't use your points. Please try again." };
    }
  }
  const { error } = await db().from("interview_sessions").insert({ id, kind: "practice", job_id: job.id, candidate_id: profile.id, sponsored: el.sponsored, points_spent: spent });
  if (error) {
    await refund(profile.id, spent, id);
    return { ok: false, error: "We couldn't start the practice. Your points were returned." };
  }
  return { ok: true, id };
}
