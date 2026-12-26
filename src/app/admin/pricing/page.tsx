import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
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
  const rate = (a: string, d: number) => rates?.find((r) => r.action === a)?.points ?? d;
  return (
    <PricingView
      initialTab={tab === "candidates" ? "candidates" : "plans"}
      plans={(plans ?? []).map((p) => ({ ...p, limits: (p.limits ?? {}) as PlanRow["limits"] }))}
      packs={(packs ?? []) as PackRow[]}
      rates={{ cv_review: rate("cv_review", 10), practice_interview: rate("practice_interview", 50) }}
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
