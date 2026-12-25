import "server-only";
import { field, mainKey } from "../fields";
import { verifyPaystackSignature } from "../signatures";
import { readJson, type PaymentProvider, PaymentConfigError } from "../types";

type It = { config: Record<string, unknown>; secrets: Record<string, string> };
const API = "https://api.paystack.co";

// Docs: POST /transaction/initialize (amount in the smallest unit), GET /transaction/verify/{reference},
// webhook header x-paystack-signature = HMAC-SHA512(raw body, secret key).
export function paystack(it: It): PaymentProvider {
  const key = mainKey(it);
  if (!key) throw new PaymentConfigError("Paystack secret key is missing");
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  return {
    id: "paystack",
    async initialize(o) {
      const body = await readJson(
        await fetch(`${API}/transaction/initialize`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            email: o.email,
            amount: o.amountCents,
            currency: o.currency,
            reference: o.reference,
            callback_url: o.callbackUrl,
            metadata: o.metadata,
          }),
        }),
        "Paystack",
      );
      const data = body.data as { authorization_url: string; access_code: string };
      return { url: data.authorization_url, providerRef: data.access_code };
    },
    async verify(reference) {
      const body = await readJson(await fetch(`${API}/transaction/verify/${encodeURIComponent(reference)}`, { headers }), "Paystack");
      const d = body.data as { status: string; amount: number; currency: string };
      const status = d.status === "success" ? "success" : ["failed", "abandoned", "reversed"].includes(d.status) ? "failed" : "pending";
      return { status, amountCents: Number(d.amount), currency: String(d.currency).toUpperCase(), raw: body.data };
    },
    async verifyWebhook(req) {
      const raw = await req.text();
      if (!verifyPaystackSignature(raw, req.headers.get("x-paystack-signature"), field(it, "secret_key", "api_key", "key") ?? "")) return null;
      const evt = JSON.parse(raw) as { event: string; data?: { reference?: string } };
      if (!evt.data?.reference) return null;
      return { reference: evt.data.reference, event: evt.event };
    },
  };
}
