// Which fields each integration needs. Shared by the admin server actions and the drawer UI.
// kind "secret" values are encrypted (secret_ciphertext); everything else goes in integrations.config.
import { DEFAULT_PRICES } from "@/lib/ai/pricing";

export type FieldKind = "secret" | "text" | "url" | "number" | "select" | "json" | "currencies";
export type FieldSpec = {
  key: string;
  label: string;
  kind: FieldKind;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  help?: string;
};
export type IntegrationSpec = {
  fields: FieldSpec[];
  /** Shown read-only with a Copy button. "{app}" is replaced with NEXT_PUBLIC_APP_URL. */
  readonly?: { label: string; value: string; help?: string }[];
  budget: boolean;
  /** Payments and SMS: exactly one active provider. */
  activatable: boolean;
};

const MODEL_PREFIX: Record<string, string> = { deepseek: "deepseek", openai: "gpt", anthropic: "claude", moonshot: "kimi" };
export const modelsFor = (provider: string, extra: (string | null | undefined)[] = []) => {
  const pre = MODEL_PREFIX[provider];
  const known = pre ? Object.keys(DEFAULT_PRICES).filter((m) => m.startsWith(pre)) : [];
  return [...new Set([...known, ...extra.filter((x): x is string => !!x)])];
};

const PAY_CURRENCIES = ["USD", "GHS", "NGN", "KES", "ZAR", "UGX", "EUR", "GBP"];
const mode: FieldSpec = { key: "mode", label: "Mode", kind: "select", options: ["test", "live"], required: true };
const currencies: FieldSpec = { key: "currencies", label: "Currencies", kind: "currencies", options: PAY_CURRENCIES };
const webhook = (id: string) => [{ label: "Webhook URL", value: `{app}/api/webhooks/${id}`, help: "Paste this in the provider's dashboard" }];

export function specFor(id: string, category: string): IntegrationSpec {
  switch (category) {
    case "ai":
      return {
        fields: [
          { key: "api_key", label: "API key", kind: "secret", required: true },
          ...(id === "anthropic" ? [] : [{ key: "base_url", label: "Base URL", kind: "url", placeholder: "https://…" } as FieldSpec]),
          { key: "default_model", label: "Default model", kind: "select", options: modelsFor(id) },
          {
            key: "prices",
            label: "Price overrides",
            kind: "json",
            placeholder: '{ "model-name": { "in": 0.27, "cached": 0.07, "out": 1.1 } }',
            help: "Optional. USD per 1M tokens, per model.",
          },
        ],
        budget: true,
        activatable: false,
      };
    case "payments": {
      const base: FieldSpec[] =
        id === "hubtel"
          ? [
              { key: "client_id", label: "Client ID", kind: "text", required: true },
              { key: "client_secret", label: "Client secret", kind: "secret", required: true },
              { key: "merchant_account", label: "Merchant account number", kind: "text", required: true },
            ]
          : [
              { key: "public_key", label: "Public key", kind: "text", required: true },
              { key: "secret_key", label: "Secret key", kind: "secret", required: true },
              ...(id === "stripe" || id === "flutterwave"
                ? [
                    {
                      key: id === "flutterwave" ? "webhook_hash" : "webhook_secret",
                      label: id === "flutterwave" ? "Webhook secret hash" : "Webhook signing secret",
                      kind: "secret",
                      required: true,
                    } as FieldSpec,
                  ]
                : []),
            ];
      return { fields: [...base, mode, currencies], readonly: webhook(id), budget: false, activatable: true };
    }
    case "sms":
      return {
        fields:
          id === "twilio"
            ? [
                { key: "account_sid", label: "Account SID", kind: "text", required: true },
                { key: "auth_token", label: "Auth token", kind: "secret", required: true },
                { key: "from", label: "From number or sender ID", kind: "text", required: true, placeholder: "+1… or TalentLens" },
              ]
            : [
                { key: "api_key", label: "API key", kind: "secret", required: true },
                { key: "from", label: "Sender ID", kind: "text", required: true },
              ],
        budget: true,
        activatable: true,
      };
    case "voice":
      if (id === "gemini_live")
        return {
          fields: [
            { key: "api_key", label: "API key", kind: "secret", required: true, help: "A Google AI Studio key" },
            { key: "voice_name", label: "Voice", kind: "text", placeholder: "Zephyr" },
            { key: "language_code", label: "Accent", kind: "text", placeholder: "en-GB" },
            { key: "model", label: "Model", kind: "text", placeholder: "gemini-3.8-live" },
          ],
          budget: true,
          activatable: false,
        };
      return {
        fields: [
          { key: "api_key", label: "API key", kind: "secret", required: true },
          { key: "voice_id", label: "Voice ID", kind: "text", placeholder: "emily" },
          { key: "model", label: "Voice model", kind: "text", placeholder: "lightning-v2" },
        ],
        budget: true,
        activatable: false,
      };
    case "automation":
      return {
        fields: [
          { key: "webhook_base_url", label: "Webhook base URL", kind: "url", required: true, placeholder: "https://n8n.example.com/webhook" },
          { key: "shared_secret", label: "Shared secret", kind: "secret", required: true },
        ],
        budget: true,
        activatable: false,
      };
    case "calendar":
      return {
        fields: [
          { key: "api_key", label: "API key", kind: "secret", help: "Optional. Booking links work without it." },
          { key: "webhook_secret", label: "Webhook signing secret", kind: "secret", help: "Optional. Verifies booking updates." },
        ],
        readonly: [{ label: "Webhook URL", value: "{app}/api/webhooks/calcom", help: "Paste this in Cal.com → Webhooks" }],
        budget: true,
        activatable: false,
      };
    case "storage":
      return {
        fields: [
          { key: "client_id", label: "OAuth client ID", kind: "text", required: true },
          { key: "client_secret", label: "OAuth client secret", kind: "secret", required: true },
        ],
        readonly: [{ label: "Redirect URI", value: "{app}/api/google/oauth/callback", help: "Add this to the OAuth client in Google Cloud" }],
        budget: true,
        activatable: false,
      };
    case "video":
      return { fields: [{ key: "api_key", label: "API key", kind: "secret", required: true }], budget: true, activatable: false };
    case "email":
      return {
        fields: [
          { key: "host", label: "Host", kind: "text", required: true, placeholder: "smtp.example.com" },
          { key: "port", label: "Port", kind: "number", required: true, placeholder: "587" },
          { key: "user", label: "Username", kind: "text" },
          { key: "password", label: "Password", kind: "secret" },
          { key: "from", label: "From address", kind: "text", required: true, placeholder: "TalentLens <hello@example.com>" },
        ],
        budget: true,
        activatable: false,
      };
    default:
      return { fields: [{ key: "api_key", label: "API key", kind: "secret", required: true }], budget: true, activatable: false };
  }
}
