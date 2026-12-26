"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { audit, firstError, type ActionResult } from "@/lib/admin/common";
import { purposeSpec, SERVICE_PURPOSES, type ServicePurpose } from "@/lib/ai/service-catalog";

const schema = z.object({
  agent: z.enum(["analyst", "interviewer", "evaluator", "reporter", "scenario_writer", "jd_writer"]),
  provider: z.string().min(1, "Choose a provider.").max(40),
  model: z.string().trim().min(1, "Choose a model.").max(80),
  practice_model: z.string().trim().max(80).nullable(),
  tone: z.enum(["friendly", "neutral", "formal"]),
  turn_length: z.enum(["short", "standard"]),
  temperature: z.number().min(0).max(1),
  rules: z.array(z.string().trim().min(1).max(300)).max(40),
});

export async function saveAgent(input: z.input<typeof schema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = schema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const d = p.data;
  const { data: integ } = await db().from("integrations").select("id, category").eq("id", d.provider).maybeSingle();
  if (!integ || integ.category !== "ai") return { ok: false, error: "Choose an AI provider." };
  const row = {
    provider: d.provider,
    model: d.model,
    practice_model: d.agent === "interviewer" ? d.practice_model || null : null,
    tone: d.tone,
    turn_length: d.turn_length,
    temperature: Math.round(d.temperature * 100) / 100,
    rules: d.rules,
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("agent_configs").update(row).eq("agent", d.agent);
  if (error) return { ok: false, error: "Could not save. Try again." };
  await audit(admin.id, "agent.update", d.agent, row);
  revalidatePath("/admin/agents");
  return { ok: true, message: "Saved" };
}

const serviceSchema = z.object({
  purpose: z.enum(SERVICE_PURPOSES.map((p) => p.purpose) as [ServicePurpose, ...ServicePurpose[]]),
  service: z.string().min(1).max(40),
  fallback: z.string().max(40).nullable(),
});

/** Which service does a speech or voice job (Admin → AI agents → Services). */
export async function saveService(input: z.input<typeof serviceSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = serviceSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const spec = purposeSpec(p.data.purpose);
  if (!spec.options.some((o) => o.id === p.data.service)) return { ok: false, error: "Choose a service." };
  const fallback = p.data.fallback && p.data.fallback !== p.data.service && spec.fallbacks.includes(p.data.fallback as never) ? p.data.fallback : null;
  const row = { purpose: p.data.purpose, service: p.data.service, fallback, updated_at: new Date().toISOString() };
  const { error } = await db().from("ai_services").upsert(row);
  if (error) return { ok: false, error: "Could not save. Try again." };
  await audit(admin.id, "ai_service.update", p.data.purpose, row);
  revalidatePath("/admin/agents");
  return { ok: true, message: "Saved" };
}
