import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings, getPointRate } from "@/lib/settings";
import { getBalance } from "@/lib/points";
import type { Profile } from "@/lib/auth";
import { displayOrg, type JobRow, type OrgRow } from "./context";
import { canUseJob, isExternal } from "@/lib/jobsources/access";
import { practiceAction } from "@/lib/rates";

export type PracticeJob = JobRow & { org: OrgRow };

export type Eligibility = {
  /** Why practice can't start (null = it can). */
  blocked: null | { kind: "closed" | "disabled" | "attempts" | "cooldown"; message: string };
  sponsored: boolean;
  cost: number;
  balance: number;
  attemptsUsed: number;
  attemptsAllowed: number;
  /** An unfinished practice for this job: continue it instead of paying again. */
  resumeId: string | null;
};

/**
 * A job the viewer can practise for. Pasted jobs are visible only to the candidate who pasted
 * them. For web and pasted jobs `org` shows the listing's company, never the system organisation.
 */
export async function getPracticeJob(jobId: string, viewerId: string | null): Promise<PracticeJob | null> {
  if (!/^[0-9a-f-]{36}$/i.test(jobId)) return null;
  const { data } = await db().from("jobs").select("*, org:organizations(id, name, industry, about, plan_id)").eq("id", jobId).in("status", ["open", "closed"]).maybeSingle();
  const job = (data as unknown as PracticeJob | null) ?? null;
  if (!job || !canUseJob(job, viewerId)) return null;
  return { ...job, org: displayOrg(job, job.org) };
}

const monthStart = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
};

/** Interviews left in the employer's plan this month (live + sponsored practice count). */
export async function employerInterviewsLeft(orgId: string, planId: string | null): Promise<number> {
  if (!planId) return 0;
  const { data: plan } = await db().from("plans").select("limits").eq("id", planId).maybeSingle();
  const limit = Number((plan as { limits: { interviews?: number } } | null)?.limits?.interviews ?? 0);
  if (!limit) return 0;
  const { data: jobs } = await db().from("jobs").select("id").eq("org_id", orgId);
  const ids = ((jobs ?? []) as { id: string }[]).map((j) => j.id);
  if (!ids.length) return limit;
  const { count } = await db()
    .from("interview_sessions")
    .select("id", { count: "exact", head: true })
    .in("job_id", ids)
    .gte("created_at", monthStart())
    .or("kind.eq.live,sponsored.eq.true");
  return Math.max(0, limit - (count ?? 0));
}

export function isOpen(job: JobRow): boolean {
  return job.status === "open" && (!job.closes_at || Date.parse(job.closes_at) > Date.now());
}

export async function eligibility(profile: Profile, job: PracticeJob): Promise<Eligibility> {
  const [settings, cost, bal, { data: rows }] = await Promise.all([
    getSettings(),
    getPointRate(practiceAction(job.source)),
    getBalance(profile.id),
    db()
      .from("interview_sessions")
      .select("id, status, created_at")
      .eq("candidate_id", profile.id)
      .eq("job_id", job.id)
      .eq("kind", "practice")
      .order("created_at", { ascending: false }),
  ]);
  const sessions = (rows ?? []) as { id: string; status: string; created_at: string }[];
  const unfinished = sessions.find((s) => s.status === "ready" || s.status === "in_progress" || s.status === "paused");
  // Sponsored (free) only when the setting is on, the candidate applied to this job, and the employer has interviews left.
  // Web and pasted jobs have no employer to sponsor them: always paid with points.
  let sponsored = false;
  if (settings.sponsored_practice_uses_employer_plan && !isExternal(job)) {
    const { count } = await db().from("applications").select("id", { count: "exact", head: true }).eq("job_id", job.id).eq("candidate_id", profile.id);
    sponsored = (count ?? 0) > 0 && (await employerInterviewsLeft(job.org_id, job.org.plan_id)) > 0;
  }
  const base = { sponsored, cost, balance: bal.balance, attemptsUsed: sessions.length, attemptsAllowed: settings.attempts_per_job, resumeId: unfinished?.id ?? null };
  if (!isOpen(job)) {
    // A paid web-job practice already under way can still be finished after the listing goes.
    if (unfinished && isExternal(job)) return { ...base, blocked: null };
    const message =
      job.source === "web" ? `This job is no longer listed${job.source_name ? ` on ${job.source_name}` : ""}. Your past feedback stays in your account.` : "This job is closed.";
    return { ...base, blocked: { kind: "closed", message } };
  }
  if (!job.practice_enabled) return { ...base, blocked: { kind: "disabled", message: "Practice is not available for this job." } };
  if (unfinished) return { ...base, blocked: null };
  if (sessions.length >= settings.attempts_per_job)
    return { ...base, blocked: { kind: "attempts", message: `You have used your ${settings.attempts_per_job} practice attempts for this job.` } };
  const last = sessions[0];
  if (last) {
    const until = Date.parse(last.created_at) + settings.practice_cooldown_hours * 3600 * 1000;
    if (until > Date.now()) {
      const hrs = Math.ceil((until - Date.now()) / 3600000);
      return { ...base, blocked: { kind: "cooldown", message: `You can practise again in ${hrs} hour${hrs === 1 ? "" : "s"}.` } };
    }
  }
  return { ...base, blocked: null };
}
