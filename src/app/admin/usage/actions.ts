"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { setSetting } from "@/lib/settings";
import { audit, firstError, type ActionResult } from "@/lib/admin/common";

const alertSchema = z.object({ orgId: z.string().uuid(), value: z.number().min(0, "Use 0 or more.").max(1_000_000).nullable() });

export async function setCostAlert(input: z.input<typeof alertSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = alertSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const { error } = await db().from("organizations").update({ cost_alert_usd: p.data.value }).eq("id", p.data.orgId);
  if (error) return { ok: false, error: "Could not save. Try again." };
  await audit(admin.id, "org.cost_alert", p.data.orgId, { value: p.data.value });
  revalidatePath("/admin/usage");
  return { ok: true, message: p.data.value == null ? "Alert removed" : `Alert set at $${p.data.value.toLocaleString("en-US")}` };
}

const capSchema = z.number().min(0, "Use 0 or more.").max(100_000);

export async function setDailyCap(value: number): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = capSchema.safeParse(value);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  await setSetting("daily_spend_cap_usd", p.data);
  await audit(admin.id, "settings.daily_spend_cap_usd", null, { value: p.data });
  revalidatePath("/admin/usage");
  return { ok: true, message: p.data === 0 ? "Daily cap turned off" : `Daily cap set at $${p.data}` };
}
