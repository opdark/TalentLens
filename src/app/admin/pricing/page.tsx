import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { POINT_ACTIONS, RATE_DEFAULTS, type PointAction } from "@/lib/rates";
import { PricingView, type PlanRow, type PackRow } from "@/components/admin/PricingView";

export const metadata = { title: "Pricing" };

export default async function AdminPricingPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const sb = db();
  const [{ tab }, { data: plans }, { data: rates }, { data: packs }, settings] = await Promise.all([
    searchParams,
    sb.from("plans").select("*").order("sort"),
    sb.from("point_rates").select("action, points"),
    sb.from("point_packs").select("*").order("sort"),
    getSettings(),
  ]);
  const byAction = Object.fromEntries(POINT_ACTIONS.map((a) => [a, rates?.find((r) => r.action === a)?.points ?? RATE_DEFAULTS[a]])) as Record<PointAction, number>;
  return (
    <PricingView
      initialTab={tab === "candidates" ? "candidates" : "plans"}
      plans={(plans ?? []).map((p) => ({ ...p, limits: (p.limits ?? {}) as PlanRow["limits"] }))}
      packs={(packs ?? []) as PackRow[]}
      rates={byAction}
      pointsPerUsd={Number(settings.points_per_usd)}
      practice={{
        candidate_free_points: settings.candidate_free_points,
        attempts_per_job: settings.attempts_per_job,
        practice_cooldown_hours: settings.practice_cooldown_hours,
        require_verification: settings.require_verification,
        sponsored_practice_uses_employer_plan: settings.sponsored_practice_uses_employer_plan,
      }}
    />
  );
}
