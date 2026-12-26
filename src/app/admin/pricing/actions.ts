"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { setSetting } from "@/lib/settings";
import { RATE_LABEL } from "@/lib/rates";
import { audit, firstError, type ActionResult } from "@/lib/admin/common";

const money = z.number().min(0, "Prices can't be negative.").max(1_000_000).nullable();
const limit = z.number().int("Use whole numbers.").min(0).max(10_000_000).nullable();

const planSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().min(2, "Enter a plan name.").max(60),
  currency: z.enum(["USD", "GHS", "NGN", "KES", "ZAR", "EUR", "GBP"]),
  monthly: money,
  annual: money,
  limits: z.object({ jobs: limit, interviews: limit, cv_screens: limit, seats: limit }),
  features: z.array(z.string().trim().max(120)).max(30),
  is_public: z.boolean(),
  is_popular: z.boolean(),
  status: z.enum(["live", "draft"]),
});

const cents = (v: number | null) => (v == null ? null : Math.round(v * 100));
const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40) || "plan";

export async function savePlan(input: z.input<typeof planSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = planSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const d = p.data;
  const row = {
    name: d.name,
    currency: d.currency,
    price_monthly_cents: cents(d.monthly),
    price_annual_cents: cents(d.annual),
    limits: d.limits,
    features: d.features.filter(Boolean),
    is_public: d.is_public,
    is_popular: d.is_popular,
    status: d.status,
    updated_at: new Date().toISOString(),
  };
  const sb = db();
  let planId = d.id;
  if (planId) {
    const { error } = await sb.from("plans").update(row).eq("id", planId);
    if (error) return { ok: false, error: "Could not save the plan." };
  } else {
    const base = slugify(d.name);
    const { data: taken } = await sb.from("plans").select("slug, sort").order("sort", { ascending: false });
    const slugs = new Set((taken ?? []).map((t) => t.slug));
    let slug = base;
    for (let i = 2; slugs.has(slug); i++) slug = `${base}-${i}`;
    const { data, error } = await sb
      .from("plans")
      .insert({ ...row, slug, sort: (taken?.[0]?.sort ?? 0) + 1 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Could not create the plan." };
    planId = data.id;
  }
  // Only one plan is marked "Most popular"
  if (d.is_popular) await sb.from("plans").update({ is_popular: false }).neq("id", planId!);
  await audit(admin.id, d.id ? "plan.update" : "plan.create", planId, row);
  revalidatePath("/admin/pricing");
  revalidatePath("/pricing");
  return { ok: true, message: `${d.name} plan ${d.id ? "updated" : "created"}` };
}

const practiceSchema = z.object({
  candidate_free_points: z.number().int().min(0).max(100_000),
  attempts_per_job: z.number().int().min(0).max(100),
  practice_cooldown_hours: z
    .number()
    .int()
    .min(0)
    .max(24 * 90),
  require_verification: z.boolean(),
  sponsored_practice_uses_employer_plan: z.boolean(),
});

export async function savePracticeSettings(input: z.input<typeof practiceSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = practiceSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  await Promise.all((Object.keys(p.data) as (keyof typeof p.data)[]).map((k) => setSetting(k, p.data[k] as never)));
  await audit(admin.id, "settings.candidates", null, p.data);
  revalidatePath("/admin/pricing");
  return { ok: true, message: "Free plan updated" };
}

const rateSchema = z.object({
  action: z.enum(["cv_review", "practice_interview", "practice_interview_external"]),
  points: z.number().int("Use whole points.").min(0).max(100_000),
});

export async function setPointRate(input: z.input<typeof rateSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = rateSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const { error } = await db().from("point_rates").upsert({ action: p.data.action, points: p.data.points, updated_at: new Date().toISOString() });
  if (error) return { ok: false, error: "Could not save the rate." };
  await audit(admin.id, "point_rate.update", p.data.action, { points: p.data.points });
  revalidatePath("/admin/pricing");
  return { ok: true, message: `${RATE_LABEL[p.data.action]} now ${p.data.points} pts` };
}

const perUsdSchema = z.number().int("Use whole points.").min(1, "Use at least 1 point.").max(10_000);

/** Points a custom top-up buys per US dollar. Packs keep their own fixed points. */
export async function setPointsPerUsd(input: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = perUsdSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  await setSetting("points_per_usd", p.data);
  await audit(admin.id, "settings.points_per_usd", null, { points_per_usd: p.data });
  revalidatePath("/admin/pricing");
  revalidatePath("/account");
  return { ok: true, message: `Custom amounts now ${p.data} pts per $1` };
}

const packSchema = z.object({
  id: z.string().uuid().nullable(),
  name: z.string().trim().min(2, "Enter a pack name.").max(40),
  points: z.number().int("Use whole points.").min(1, "Points must be at least 1.").max(1_000_000),
  price: z.number().positive("Enter a price above 0.").max(100_000),
  currency: z.enum(["USD", "GHS", "NGN", "KES", "ZAR", "EUR", "GBP"]),
  best_value: z.boolean(),
  live: z.boolean(),
});

export async function savePack(input: z.input<typeof packSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = packSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const d = p.data;
  const row = { name: d.name, points: d.points, price_cents: Math.round(d.price * 100), currency: d.currency, best_value: d.best_value, live: d.live };
  const sb = db();
  let packId = d.id;
  if (packId) {
    const { error } = await sb.from("point_packs").update(row).eq("id", packId);
    if (error) return { ok: false, error: "Could not save the pack." };
  } else {
    const { data: last } = await sb.from("point_packs").select("sort").order("sort", { ascending: false }).limit(1).maybeSingle();
    const { data, error } = await sb
      .from("point_packs")
      .insert({ ...row, sort: (last?.sort ?? 0) + 1 })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Could not create the pack." };
    packId = data.id;
  }
  if (d.best_value) await sb.from("point_packs").update({ best_value: false }).neq("id", packId!);
  await audit(admin.id, d.id ? "pack.update" : "pack.create", packId, row);
  revalidatePath("/admin/pricing");
  return { ok: true, message: `${d.name} ${d.id ? "updated" : "created"}` };
}

export async function deletePack(packId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!z.string().uuid().safeParse(packId).success) return { ok: false, error: "Unknown pack." };
  const sb = db();
  const { count } = await sb.from("payments").select("id", { count: "exact", head: true }).eq("pack_id", packId);
  if (count) {
    // Bought before: keep it for the payment history, just take it off sale.
    await sb.from("point_packs").update({ live: false }).eq("id", packId);
    await audit(admin.id, "pack.unlist", packId);
    revalidatePath("/admin/pricing");
    return { ok: true, message: "Pack has purchases, so it was moved to draft" };
  }
  const { error } = await sb.from("point_packs").delete().eq("id", packId);
  if (error) return { ok: false, error: "Could not delete the pack." };
  await audit(admin.id, "pack.delete", packId);
  revalidatePath("/admin/pricing");
  return { ok: true, message: "Pack deleted" };
}
