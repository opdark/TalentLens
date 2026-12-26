import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { sha256 } from "@/lib/crypto";
import { fetchAll } from "@/lib/admin/common";

export type Period = "this" | "last" | "q";
const DAY = 86400000;

export function periodRange(p: Period, now = new Date()) {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (p === "last") {
    const start = new Date(Date.UTC(y, m - 1, 1));
    const end = new Date(Date.UTC(y, m, 1));
    return { start, end, months: 1 };
  }
  if (p === "q") return { start: new Date(now.getTime() - 90 * DAY), end: now, months: 3 };
  return { start: new Date(Date.UTC(y, m, 1)), end: now, months: 1 };
}

export type ClientRow = {
  id: string;
  name: string;
  sector: string;
  plan: string;
  status: string;
  used: number;
  included: number | null;
  cv: number;
  cost: number;
  revenue: number;
  margin: number | null;
  health: "ok" | "near" | "over";
  alert: number | null;
  svc: { label: string; amt: number }[];
  days: { label: string; n: number }[];
  jobs: { title: string; n: number; cost: number }[];
};

export type UsageData = {
  period: Period;
  tiles: { revenue: number; cost: number; margin: number | null; active: number };
  clients: ClientRow[];
  practice: { cost: number; topup: number; net: number; sessions: number; topupOther: string[]; top: { id: string; used: number; paid: number; cost: number; sessions: number }[] };
  spend: { today: number; cap: number };
};

const SERVICE_LABEL: Record<string, string> = { llm: "AI", voice: "Voice", video: "Video", automation: "Automation", storage: "Storage", sms: "SMS", email: "Email" };

type Ev = { org_id: string | null; user_id: string | null; session_id: string | null; service: string; cost_usd: number; created_at: string };

export async function loadUsage(period: Period): Promise<UsageData> {
  const sb = db();
  const { start, end, months } = periodRange(period);
  const s = start.toISOString();
  const e = end.toISOString();

  const [{ data: orgs }, { data: plans }, events, sessions, apps, payments, ledger, settings, { data: today }] = await Promise.all([
    sb.from("organizations").select("id, name, industry, status, plan_id, approved_at, cost_alert_usd, created_at").neq("status", "rejected").eq("is_system", false),
    sb.from("plans").select("id, name, price_monthly_cents, currency, limits"),
    fetchAll<Ev>((a, b) =>
      sb.from("usage_events").select("org_id, user_id, session_id, service, cost_usd, created_at").gte("created_at", s).lt("created_at", e).order("id").range(a, b),
    ),
    fetchAll<{ id: string; kind: string; sponsored: boolean; candidate_id: string; created_at: string; job_id: string; jobs: { org_id: string; title: string } | null }>(
      (a, b) =>
        sb
          .from("interview_sessions")
          .select("id, kind, sponsored, candidate_id, created_at, job_id, jobs(org_id, title)")
          .gte("created_at", s)
          .lt("created_at", e)
          .order("created_at")
          .range(a, b) as never,
    ),
    fetchAll<{ id: string; jobs: { org_id: string } | null }>(
      (a, b) => sb.from("applications").select("id, jobs(org_id)").not("fit_score", "is", null).gte("created_at", s).lt("created_at", e).order("created_at").range(a, b) as never,
    ),
    fetchAll<{ user_id: string; amount_cents: number; currency: string; points: number }>((a, b) =>
      sb.from("payments").select("user_id, amount_cents, currency, points").eq("status", "success").gte("paid_at", s).lt("paid_at", e).order("paid_at").range(a, b),
    ),
    fetchAll<{ user_id: string; delta: number; reason: string; bucket: string }>((a, b) =>
      sb.from("points_ledger").select("user_id, delta, reason, bucket").gte("created_at", s).lt("created_at", e).order("id").range(a, b),
    ),
    getSettings(),
    sb.rpc("spend_today_usd"),
  ]);

  const planOf = new Map((plans ?? []).map((p) => [p.id, p]));
  // One month of plan price covers this many ms (calendar month, or 30 days for the 90-day view)
  const monthMs = period === "q" ? 30 * DAY : new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1)).getTime() - start.getTime();

  // 14 day buckets ending at the period end
  const dayKeys: string[] = [];
  for (let i = 13; i >= 0; i--) dayKeys.push(new Date(end.getTime() - 1 - i * DAY).toISOString().slice(0, 10));

  const clients: ClientRow[] = (orgs ?? [])
    .filter((o) => o.status === "approved")
    .map((o) => {
      const plan = o.plan_id ? planOf.get(o.plan_id) : undefined;
      const limits = (plan?.limits ?? {}) as { interviews?: number | null };
      const evs = events.filter((x) => x.org_id === o.id);
      const cost = evs.reduce((a, x) => a + Number(x.cost_usd), 0);
      const orgSessions = sessions.filter((x) => x.jobs?.org_id === o.id);
      const counted = orgSessions.filter((x) => x.kind === "live" || x.sponsored);
      // Plan revenue, prorated simply: the share of the period's months that has elapsed.
      const monthly = (plan?.price_monthly_cents ?? 0) / 100;
      const revenue = monthly * ((end.getTime() - start.getTime()) / monthMs);
      const included = limits.interviews == null ? null : limits.interviews * months;
      const margin = revenue > 0 ? ((revenue - cost) / revenue) * 100 : null;
      const pct = included ? counted.length / included : 0;
      const alert = o.cost_alert_usd == null ? null : Number(o.cost_alert_usd);
      const over = (alert != null && alert > 0 && cost >= alert) || (margin != null && margin < 0);
      const health: ClientRow["health"] = over ? "over" : pct >= 0.85 ? "near" : "ok";

      const svcMap = new Map<string, number>();
      for (const x of evs) svcMap.set(x.service, (svcMap.get(x.service) ?? 0) + Number(x.cost_usd));
      const svc = [...svcMap].map(([k, amt]) => ({ label: SERVICE_LABEL[k] ?? k, amt })).sort((a, b) => b.amt - a.amt);

      const dayCount = new Map<string, number>();
      for (const x of counted) dayCount.set(x.created_at.slice(0, 10), (dayCount.get(x.created_at.slice(0, 10)) ?? 0) + 1);
      const days = dayKeys.map((k) => ({
        label: new Date(k + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" }),
        n: dayCount.get(k) ?? 0,
      }));

      const jobOfSession = new Map(orgSessions.map((x) => [x.id, x]));
      const jobAgg = new Map<string, { title: string; ids: Set<string>; cost: number }>();
      for (const x of orgSessions) {
        const j = jobAgg.get(x.job_id) ?? { title: x.jobs?.title ?? "Job", ids: new Set<string>(), cost: 0 };
        j.ids.add(x.id);
        jobAgg.set(x.job_id, j);
      }
      for (const x of evs) {
        const sess = x.session_id ? jobOfSession.get(x.session_id) : undefined;
        if (sess) jobAgg.get(sess.job_id)!.cost += Number(x.cost_usd);
      }
      const jobs = [...jobAgg.values()]
        .map((j) => ({ title: j.title, n: j.ids.size, cost: j.cost }))
        .sort((a, b) => b.cost - a.cost || b.n - a.n)
        .slice(0, 5);

      return {
        id: o.id,
        name: o.name,
        sector: o.industry ?? "—",
        plan: plan?.name ?? "No plan",
        status: o.status,
        used: counted.length,
        included,
        cv: apps.filter((a) => a.jobs?.org_id === o.id).length,
        cost,
        revenue,
        margin,
        health,
        alert,
        svc,
        days,
        jobs,
      };
    })
    .sort((a, b) => b.cost - a.cost || b.revenue - a.revenue || a.name.localeCompare(b.name));

  const revenue = clients.reduce((a, c) => a + c.revenue, 0);
  // Cost includes every org (also pending ones) plus candidate practice and platform overhead.
  const cost = events.reduce((a, x) => a + Number(x.cost_usd), 0);

  // Candidate practice: usage with a user and no org
  const free = events.filter((x) => x.user_id && !x.org_id);
  const freeCost = free.reduce((a, x) => a + Number(x.cost_usd), 0);
  const usdPay = payments.filter((p) => p.currency === "USD");
  const topup = usdPay.reduce((a, p) => a + p.amount_cents / 100, 0);
  const otherCur = new Map<string, number>();
  for (const p of payments) if (p.currency !== "USD") otherCur.set(p.currency, (otherCur.get(p.currency) ?? 0) + p.amount_cents / 100);
  const practiceSessions = sessions.filter((x) => x.kind === "practice" && !x.sponsored);

  const byUser = new Map<string, { cost: number; used: number; paid: number; sessions: number }>();
  const u = (id: string) => byUser.get(id) ?? (byUser.set(id, { cost: 0, used: 0, paid: 0, sessions: 0 }), byUser.get(id)!);
  for (const x of free) u(x.user_id!).cost += Number(x.cost_usd);
  const heavy = [...byUser.keys()];
  for (const l of ledger) {
    if (!byUser.has(l.user_id)) continue;
    if (l.delta < 0 && l.reason !== "monthly_reset") u(l.user_id).used += -l.delta;
    if (l.delta > 0 && l.reason === "refund") u(l.user_id).used -= l.delta;
  }
  for (const p of payments) if (byUser.has(p.user_id)) u(p.user_id).paid += p.points;
  for (const x of practiceSessions) if (byUser.has(x.candidate_id)) u(x.candidate_id).sessions += 1;
  const top = heavy
    .map((id) => ({ id: "C-" + sha256(id).slice(0, 4).toUpperCase(), ...byUser.get(id)! }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 5);

  return {
    period,
    tiles: { revenue, cost, margin: revenue > 0 ? ((revenue - cost) / revenue) * 100 : null, active: clients.filter((c) => c.used > 0 || c.cost > 0).length },
    clients,
    practice: {
      cost: freeCost,
      topup,
      net: topup - freeCost,
      sessions: practiceSessions.length,
      topupOther: [...otherCur].map(([c, v]) => `${c} ${v.toLocaleString("en-US", { maximumFractionDigits: 2 })}`),
      top,
    },
    spend: { today: Number(today ?? 0), cap: Number(settings.daily_spend_cap_usd) },
  };
}
