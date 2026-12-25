import "server-only";
// CONTRACT (owned by the services workstream). Fires platform events to n8n (if connected).
// Fire-and-forget: never throws, never blocks the user. Each call counts as 1 automation execution.
//
// POST <n8n webhook_base_url>/<event> with body {"event","id","ts","org_id","data"} (compact JSON) and
// header X-TalentLens-Signature: sha256=<hex HMAC-SHA256(body, shared_secret)>. 3 s timeout.
// Application events are enriched with fit score/band and names so workflows need no extra lookups.
import { after } from "next/server";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { getIntegration } from "@/lib/integrations";
import { recordUsage } from "@/lib/usage";
import { field } from "@/lib/payments/fields";
import { signBody } from "@/lib/payments/signatures";

export type PlatformEvent =
  | "application.created" | "application.shortlisted" | "interview.completed"
  | "report.ready" | "demo.requested" | "employer.approved";

export const SIGNATURE_HEADER = "x-talentlens-signature";

/** Fit band labels used in the employer's sheet. */
export function fitLabel(score: number | null | undefined) {
  if (score === null || score === undefined) return "Not scored";
  if (score >= 80) return "Strong";
  if (score >= 65) return "Good";
  if (score >= 50) return "Partial";
  return "Low";
}

async function enrich(payload: Record<string, unknown>) {
  const appId = (payload.application_id ?? payload.applicationId) as string | undefined;
  if (!appId) return payload;
  const { data } = await db()
    .from("applications")
    .select("id, job_id, fit_score, fit_band, status, jobs(title, org_id), profiles(full_name, email)")
    .eq("id", appId)
    .maybeSingle();
  if (!data) return payload;
  const job = data.jobs as { title?: string; org_id?: string } | null;
  const who = data.profiles as { full_name?: string | null; email?: string } | null;
  return {
    application_id: data.id,
    job_id: data.job_id,
    job_title: job?.title ?? null,
    candidate_name: who?.full_name ?? null,
    candidate_email: who?.email ?? null,
    fit_score: data.fit_score,
    fit_band: fitLabel(data.fit_score),
    application_status: data.status,
    ...payload,
  };
}

async function deliver(event: PlatformEvent, payload: Record<string, unknown>, orgId: string | null) {
  try {
    const it = await getIntegration("n8n");
    const base = field(it, "webhook_base_url", "base_url", "webhook_url");
    const secret = field(it, "shared_secret", "secret", "api_key", "key");
    if (!it || !base || !secret) return;
    const body = JSON.stringify({ event, id: randomUUID(), ts: new Date().toISOString(), org_id: orgId, data: await enrich(payload) });
    const res = await fetch(`${base.replace(/\/+$/, "")}/${event}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [SIGNATURE_HEADER]: `sha256=${signBody(body, secret)}` },
      body,
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) console.warn(`[automation] ${event} → ${res.status}`);
    await recordUsage({ orgId }, { service: "automation", provider: "n8n", purpose: event, units: { executions: 1 }, costUsd: 0 });
  } catch (e) {
    console.warn(`[automation] ${event} not delivered:`, e instanceof Error ? e.message : e);
  }
}

export async function emit(event: PlatformEvent, payload: Record<string, unknown>, ctx?: { orgId?: string | null }): Promise<void> {
  const work = () => deliver(event, payload, ctx?.orgId ?? null);
  try {
    after(work); // runs after the response is sent
  } catch {
    await work(); // outside a request (scripts, tests): bounded by the 3 s timeout
  }
}
