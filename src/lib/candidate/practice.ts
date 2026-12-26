import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings, getPointRate } from "@/lib/settings";
import { practiceAction } from "@/lib/rates";

/**
 * Practice is sponsored (free to the candidate) when the platform lets employers cover practice
 * from their plan AND the candidate has applied to this job. Otherwise it costs the practice rate.
 * Workstream B should use the same rule when it creates the session.
 */
export async function practiceSponsored(jobId: string, candidateId: string | null): Promise<boolean> {
  if (!candidateId) return false;
  const s = await getSettings();
  if (!s.sponsored_practice_uses_employer_plan) return false;
  const { data } = await db().from("applications").select("id").eq("job_id", jobId).eq("candidate_id", candidateId).maybeSingle();
  return !!data;
}

/** Native jobs use the practice rate; web and pasted jobs use the outside-job rate and are never sponsored. */
export async function practiceCost(job: { id: string; source?: string | null }, candidateId: string | null): Promise<{ sponsored: boolean; points: number }> {
  const action = practiceAction(job.source);
  const [sponsored, points] = await Promise.all([action === "practice_interview" ? practiceSponsored(job.id, candidateId) : false, getPointRate(action)]);
  return { sponsored, points };
}
