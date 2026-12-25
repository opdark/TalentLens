import "server-only";
// CONTRACT (owned by the services workstream). Sends an SMS through the active SMS integration.
// In local dev with no key, logs the message to the server console and returns { mocked: true }.
import { env } from "@/lib/env";
import { getActive } from "@/lib/integrations";
import { recordUsage } from "@/lib/usage";
import { twilio } from "./twilio";
import { segments, type SmsIntegration, type SmsProvider } from "./types";

export type { SmsProvider } from "./types";

const PROVIDERS: Record<string, (it: SmsIntegration) => SmsProvider | null> = { twilio };

/** Approximate USD per segment when the integration has no cost_per_sms_usd set (international average). */
const DEFAULT_COST_PER_SEGMENT = 0.05;

export async function sendSms(to: string, body: string): Promise<{ ok: boolean; mocked: boolean }> {
  const active = await getActive("sms").catch(() => null);
  const provider = active && active.status === "connected" ? PROVIDERS[active.id]?.(active) ?? null : null;

  if (!provider) {
    if (env.allowMocks) {
      console.info(`[sms:mock] to ${to}: ${body}`);
      return { ok: true, mocked: true };
    }
    console.error("[sms] no SMS provider is connected");
    return { ok: false, mocked: false };
  }

  try {
    const r = await provider.send(to, body);
    if (!r.ok) {
      console.error(`[sms] ${provider.id} failed:`, r.error);
      return { ok: false, mocked: false };
    }
    const n = segments(body);
    const per = Number(active?.config?.cost_per_sms_usd ?? DEFAULT_COST_PER_SEGMENT) || DEFAULT_COST_PER_SEGMENT;
    await recordUsage({}, { service: "sms", provider: provider.id, purpose: "sms.send", units: { messages: 1, segments: n }, costUsd: n * per }).catch(() => {});
    return { ok: true, mocked: false };
  } catch (e) {
    console.error(`[sms] ${provider.id} error`, e);
    return { ok: false, mocked: false };
  }
}
