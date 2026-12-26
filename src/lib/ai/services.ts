import "server-only";
import { db } from "@/lib/supabase/server";
import { purposeSpec, type ServiceId, type ServicePurpose } from "@/lib/ai/service-catalog";

export type ServiceChoice = { service: ServiceId; fallback: ServiceId | null };

/** The admin's choice for a purpose, or the cheapest default. */
export async function getService(purpose: ServicePurpose): Promise<ServiceChoice> {
  const spec = purposeSpec(purpose);
  const { data } = await db().from("ai_services").select("service, fallback").eq("purpose", purpose).maybeSingle();
  const ok = (id: unknown): id is ServiceId => spec.options.some((o) => o.id === id) || spec.fallbacks.includes(id as ServiceId);
  const service = data && ok(data.service) ? data.service : spec.defaultService;
  const fallback = data ? (ok(data.fallback) && data.fallback !== service ? data.fallback : null) : spec.defaultFallback;
  return { service, fallback };
}

export async function listServices(): Promise<Record<ServicePurpose, ServiceChoice>> {
  const out = {} as Record<ServicePurpose, ServiceChoice>;
  for (const p of ["job_voice_stt", "interview_stt", "interview_tts"] as ServicePurpose[]) out[p] = await getService(p);
  return out;
}
