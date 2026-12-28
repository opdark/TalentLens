import type { Metadata } from "next";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getPlan, getUsage } from "@/lib/employer/limits";
import { SettingsView, type SettingsTab } from "@/components/employer/SettingsView";

export const metadata: Metadata = { title: "Settings" };

const TABS: SettingsTab[] = ["company", "team", "interviews", "accounts", "apps", "billing"];

function renewal(createdAt: string, trialEnds: string | null, slug: string): string {
  if (slug === "trial" && trialEnds) return trialEnds;
  const c = new Date(createdAt);
  const now = new Date();
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), Math.min(c.getUTCDate(), 28)));
  if (d.getTime() <= now.getTime()) d.setUTCMonth(d.getUTCMonth() + 1);
  return d.toISOString();
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const ctx = await requireEmployer();
  const { tab } = await searchParams;
  const orgId = ctx.org.id;
  const [{ data: org }, { data: members }, { data: invites }, { data: conns }, plan, usage, { data: plans }, { data: due }, { data: lastRun }] = await Promise.all([
    db().from("organizations").select("name, industry, about, website, size, data_retention_days, defaults, created_at, trial_ends_at").eq("id", orgId).single(),
    db().from("org_members").select("user_id, role, created_at").eq("org_id", orgId).order("created_at"),
    db().from("org_invites").select("id, email, role, expires_at").eq("org_id", orgId).is("accepted_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
    db().from("org_connections").select("kind, provider, account_email, config, connected_at").eq("org_id", orgId),
    getPlan(orgId),
    getUsage(orgId),
    db().from("plans").select("id, slug, name, price_monthly_cents, limits, features, is_popular").eq("is_public", true).eq("status", "live").order("sort"),
    // What the daily cleanup will delete in the next 30 days, and what it last deleted.
    db().rpc("purge_candidate_data", { p_dry_run: true, p_org: orgId, p_ahead_days: 30 }),
    db().from("audit_log").select("created_at, detail").eq("action", "retention.purged").eq("target", orgId).order("id", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const dueRow = due?.[0];
  const last = lastRun ? { at: lastRun.created_at, ...(lastRun.detail as { applications?: number; interviews?: number }) } : null;
  const ids = (members ?? []).map((m) => m.user_id);
  const { data: profs } = ids.length ? await db().from("profiles").select("id, full_name, email").in("id", ids) : { data: [] };
  const pmap = new Map((profs ?? []).map((p) => [p.id, p]));
  const cal = (conns ?? []).find((c) => c.kind === "calendar") ?? null;
  const google = (conns ?? []).find((c) => c.kind === "google") ?? null;
  const defaults = (org?.defaults ?? {}) as { tone?: string; turn_length?: string; practice?: boolean; level?: string };
  return (
    <SettingsView
      initialTab={TABS.includes(tab as SettingsTab) ? (tab as SettingsTab) : "company"}
      orgName={ctx.org.name}
      canManage={ctx.memberRole === "owner" || ctx.memberRole === "admin"}
      approved={ctx.org.status === "approved"}
      me={ctx.profile.id}
      company={{
        name: org?.name ?? ctx.org.name,
        industry: org?.industry ?? "Other",
        about: org?.about ?? "",
        website: org?.website ?? "",
        size: org?.size ?? "",
        data_retention_days: org?.data_retention_days ?? 180,
      }}
      retention={{
        due: { applications: dueRow?.applications ?? 0, interviews: dueRow?.interviews ?? 0 },
        last: last ? { at: last.at, applications: last.applications ?? 0, interviews: last.interviews ?? 0 } : null,
      }}
      members={(members ?? []).map((m) => ({ id: m.user_id, role: m.role, name: pmap.get(m.user_id)?.full_name || pmap.get(m.user_id)?.email.split("@")[0] || "Member", email: pmap.get(m.user_id)?.email ?? "" }))}
      invites={(invites ?? []).map((i) => ({ id: i.id, email: i.email, role: i.role, expires_at: i.expires_at }))}
      defaults={{ tone: (defaults.tone as "friendly") ?? "neutral", turn_length: (defaults.turn_length as "short") ?? "short", practice: defaults.practice !== false, level: (defaults.level as "intermediate") ?? "intermediate" }}
      calendar={cal ? { provider: cal.provider, email: cal.account_email, bookingUrl: ((cal.config ?? {}) as { booking_url?: string }).booking_url ?? null } : null}
      google={google ? { email: google.account_email } : null}
      plan={{ name: plan.name, slug: plan.slug, limits: plan.limits, renews: renewal(org?.created_at ?? new Date().toISOString(), org?.trial_ends_at ?? null, plan.slug) }}
      usage={usage}
      plans={(plans ?? []).map((p) => ({ id: p.id, slug: p.slug, name: p.name, price: p.price_monthly_cents, features: p.features, popular: p.is_popular }))}
    />
  );
}
