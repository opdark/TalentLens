import "server-only";
import { db } from "@/lib/supabase/server";

export type PlanLimits = { jobs: number; interviews: number; cv_screens: number; seats: number };
export type LimitKind = keyof PlanLimits;

export type PlanInfo = {
  id: string | null;
  slug: string;
  name: string;
  price_monthly_cents: number | null;
  limits: PlanLimits;
};

export type Usage = { jobs: number; interviews: number; cv_screens: number; seats: number };

const TRIAL_LIMITS: PlanLimits = { jobs: 1, interviews: 5, cv_screens: 50, seats: 1 };

export function monthStart(d = new Date()): string {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

export async function getPlan(orgId: string): Promise<PlanInfo> {
  const { data: org } = await db().from("organizations").select("plan_id").eq("id", orgId).maybeSingle();
  const q = db().from("plans").select("id, slug, name, price_monthly_cents, limits");
  const { data: plan } = org?.plan_id ? await q.eq("id", org.plan_id).maybeSingle() : await q.eq("slug", "trial").maybeSingle();
  const l = (plan?.limits ?? {}) as Partial<PlanLimits>;
  return {
    id: plan?.id ?? null,
    slug: plan?.slug ?? "trial",
    name: plan?.name ?? "Free trial",
    price_monthly_cents: plan?.price_monthly_cents ?? 0,
    limits: {
      jobs: Number(l.jobs ?? TRIAL_LIMITS.jobs),
      interviews: Number(l.interviews ?? TRIAL_LIMITS.interviews),
      cv_screens: Number(l.cv_screens ?? TRIAL_LIMITS.cv_screens),
      seats: Number(l.seats ?? TRIAL_LIMITS.seats),
    },
  };
}

async function orgJobIds(orgId: string): Promise<string[]> {
  const { data } = await db().from("jobs").select("id").eq("org_id", orgId);
  return (data ?? []).map((j) => j.id);
}

/** This month's usage in business units. */
export async function getUsage(orgId: string): Promise<Usage> {
  const since = monthStart();
  const ids = await orgJobIds(orgId);
  const [jobs, seats, live, sponsored, screens] = await Promise.all([
    db().from("jobs").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("status", "open"),
    db().from("org_members").select("user_id", { count: "exact", head: true }).eq("org_id", orgId),
    ids.length
      ? db().from("interview_sessions").select("id", { count: "exact", head: true }).in("job_id", ids).eq("kind", "live").gte("created_at", since)
      : Promise.resolve({ count: 0 }),
    ids.length
      ? db().from("interview_sessions").select("id", { count: "exact", head: true }).in("job_id", ids).eq("kind", "practice").eq("sponsored", true).gte("created_at", since)
      : Promise.resolve({ count: 0 }),
    ids.length
      ? db().from("applications").select("id", { count: "exact", head: true }).in("job_id", ids).not("fit_score", "is", null).gte("created_at", since)
      : Promise.resolve({ count: 0 }),
  ]);
  return {
    jobs: jobs.count ?? 0,
    seats: seats.count ?? 0,
    interviews: (live.count ?? 0) + (sponsored.count ?? 0),
    cv_screens: screens.count ?? 0,
  };
}

export const LIMIT_MESSAGE: Record<LimitKind, (n: number, plan: string) => string> = {
  jobs: (n, p) => `Your ${p} plan allows ${n} open ${n === 1 ? "job" : "jobs"}. Close a job or upgrade to publish more.`,
  interviews: (n, p) => `You have used all ${n} Assistant interviews on your ${p} plan this month. Upgrade to shortlist more candidates.`,
  cv_screens: (n, p) => `You have used all ${n} CV screens on your ${p} plan this month. Upgrade to screen more.`,
  seats: (n, p) => `Your ${p} plan allows ${n} team ${n === 1 ? "member" : "members"}. Upgrade to invite more.`,
};

/** Returns null when there is room for `add` more units, or a plain-language message when the hard limit is reached. */
export async function checkLimit(orgId: string, kind: LimitKind, add = 1): Promise<string | null> {
  const [plan, usage] = await Promise.all([getPlan(orgId), getUsage(orgId)]);
  if (usage[kind] + add > plan.limits[kind]) return LIMIT_MESSAGE[kind](plan.limits[kind], plan.name);
  return null;
}
