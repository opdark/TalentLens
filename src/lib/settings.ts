import "server-only";
import { db } from "@/lib/supabase/server";
import { RATE_DEFAULTS, type PointAction } from "@/lib/rates";

export type PlatformSettings = {
  /** One-time welcome grant, given once per candidate (after verification when required). */
  candidate_free_points: number;
  attempts_per_job: number;
  practice_cooldown_hours: number;
  require_verification: boolean;
  sponsored_practice_uses_employer_plan: boolean;
  daily_spend_cap_usd: number;
  phase_pause_seconds: number;
  /** Points a custom top-up buys per US dollar (packs keep their own fixed points). */
  points_per_usd: number;
  /** Public job feeds shown as "From the web" (adapter id → on). */
  job_sources: Record<string, boolean>;
  /** Hours between refreshes of the web job cache (each feed also has its own floor). */
  job_sync_hours: number;
};

const DEFAULTS: PlatformSettings = {
  candidate_free_points: 100,
  attempts_per_job: 2,
  practice_cooldown_hours: 24,
  require_verification: true,
  sponsored_practice_uses_employer_plan: true,
  daily_spend_cap_usd: 15,
  phase_pause_seconds: 15,
  points_per_usd: 33,
  job_sources: { remotive: true, himalayas: true, arbeitnow: true },
  job_sync_hours: 6,
};

export async function getSettings(): Promise<PlatformSettings> {
  const { data } = await db().from("platform_settings").select("key, value");
  const out = { ...DEFAULTS } as Record<string, unknown>;
  for (const row of (data ?? []) as { key: string; value: unknown }[]) out[row.key] = row.value;
  return out as PlatformSettings;
}

export async function setSetting<K extends keyof PlatformSettings>(key: K, value: PlatformSettings[K]) {
  await db()
    .from("platform_settings")
    .upsert({ key, value: value as never, updated_at: new Date().toISOString() });
}

export async function getPointRate(action: PointAction): Promise<number> {
  const { data } = await db().from("point_rates").select("points").eq("action", action).maybeSingle();
  return (data as { points: number } | null)?.points ?? RATE_DEFAULTS[action];
}
