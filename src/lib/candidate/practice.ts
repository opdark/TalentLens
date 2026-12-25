import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings, getPointRate } from "@/lib/settings";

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

export async function practiceCost(jobId: string, candidateId: string | null): Promise<{ sponsored: boolean; points: number }> {
  const [sponsored, points] = await Promise.all([practiceSponsored(jobId, candidateId), getPointRate("practice_interview")]);
  return { sponsored, points };
}
