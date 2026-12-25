import "server-only";
import { db } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";

export type UsageCtx = { orgId?: string | null; userId?: string | null; sessionId?: string | null };

export async function recordUsage(
  ctx: UsageCtx,
  e: {
    service: "llm" | "voice" | "video" | "automation" | "storage" | "sms" | "email";
    provider: string;
    model?: string | null;
    purpose: string;
    units?: Record<string, number>;
    costUsd: number;
  },
) {
  await db()
    .from("usage_events")
    .insert({
      org_id: ctx.orgId ?? null,
      user_id: ctx.userId ?? null,
      session_id: ctx.sessionId ?? null,
      service: e.service,
      provider: e.provider,
      model: e.model ?? null,
      purpose: e.purpose,
      units: e.units ?? {},
      cost_usd: Number(e.costUsd.toFixed(6)),
    });
}

export class SpendCapError extends Error {
  constructor() {
    super("The platform's daily AI budget is used up. Please try again tomorrow.");
  }
}

/** Throws SpendCapError when today's platform-wide spend has reached the cap. */
export async function assertUnderDailyCap() {
  const [{ data }, settings] = await Promise.all([db().rpc("spend_today_usd"), getSettings()]);
  const spent = Number(data ?? 0);
  if (settings.daily_spend_cap_usd > 0 && spent >= settings.daily_spend_cap_usd) throw new SpendCapError();
}
