import "server-only";
// Field names the services read from each integration (secrets are encrypted; config is plain).
// Admin → Integrations should collect these. Every reader also accepts a single generic
// "api_key"/"secret_key"/"key" so a one-key form still works for the simple providers.

export const INTEGRATION_FIELDS: Record<string, { secrets: string[]; config: string[] }> = {
  paystack: { secrets: ["secret_key"], config: ["mode", "currencies"] },
  flutterwave: { secrets: ["secret_key", "webhook_hash"], config: ["mode", "currencies"] },
  stripe: { secrets: ["secret_key", "webhook_secret"], config: ["mode", "currencies"] },
  hubtel: { secrets: ["client_id", "client_secret"], config: ["merchant_account", "currencies"] },
  twilio: { secrets: ["account_sid", "auth_token"], config: ["from", "messaging_service_sid", "cost_per_sms_usd"] },
  smallest: { secrets: ["api_key"], config: ["voice_id", "model", "cost_per_1k_chars_usd"] },
  smtp: { secrets: ["password"], config: ["host", "port", "secure", "user", "from"] },
  n8n: { secrets: ["shared_secret"], config: ["webhook_base_url"] },
  calcom: { secrets: ["webhook_secret"], config: [] },
  google: { secrets: ["client_id", "client_secret"], config: [] },
};

type It = { config: Record<string, unknown>; secrets: Record<string, string> };

/** First non-empty value among `names`, looked up in secrets, then config. */
export function field(it: It | null | undefined, ...names: string[]): string | undefined {
  if (!it) return undefined;
  for (const n of names) {
    const v = it.secrets?.[n] ?? it.config?.[n];
    if (v !== undefined && v !== null && String(v).trim() !== "") return String(v).trim();
  }
  return undefined;
}

/** The main secret of a single-key provider. */
export const mainKey = (it: It | null | undefined, primary = "secret_key") => field(it, primary, "secret_key", "api_key", "key");
