import "server-only";
import { field, mainKey } from "../fields";
import { verifyFlutterwaveHash } from "../signatures";
import { readJson, toMinor, type PaymentProvider, PaymentConfigError } from "../types";

type It = { config: Record<string, unknown>; secrets: Record<string, string> };
const API = "https://api.flutterwave.com/v3";

// v3 Standard: POST /v3/payments (amount in major units) → data.link;
// GET /v3/transactions/verify_by_reference?tx_ref=...; webhook header verif-hash = dashboard secret hash.
export function flutterwave(it: It): PaymentProvider {
  const key = mainKey(it);
  if (!key) throw new PaymentConfigError("Flutterwave secret key is missing");
  const headers = { Authorization: `Bearer ${key}`, "Content-Type": "application/json" };
  return {
    id: "flutterwave",
    async initialize(o) {
      const body = await readJson(
        await fetch(`${API}/payments`, {
          method: "POST",
          headers,
          body: JSON.stringify({
            tx_ref: o.reference,
            amount: (o.amountCents / 100).toFixed(2),
            currency: o.currency,
            redirect_url: o.callbackUrl,
            customer: { email: o.email },
            meta: o.metadata,
            customizations: { title: "TalentLens points" },
          }),
        }),
        "Flutterwave",
      );
      return { url: (body.data as { link: string }).link };
    },
    async verify(reference) {
      const body = await readJson(
        await fetch(`${API}/transactions/verify_by_reference?tx_ref=${encodeURIComponent(reference)}`, { headers }),
        "Flutterwave",
      );
      const d = body.data as { status: string; amount: number; currency: string; tx_ref: string };
      if (d.tx_ref !== reference) return { status: "failed", amountCents: 0, currency: "", raw: body.data };
      const status = d.status === "successful" ? "success" : d.status === "failed" ? "failed" : "pending";
      return { status, amountCents: toMinor(d.amount), currency: String(d.currency).toUpperCase(), raw: body.data };
    },
    async verifyWebhook(req) {
      const hash = field(it, "webhook_hash", "secret_hash");
      if (!verifyFlutterwaveHash(req.headers.get("verif-hash"), hash ?? "")) return null;
      const evt = (await req.json()) as { event?: string; data?: { tx_ref?: string } };
      if (!evt.data?.tx_ref) return null;
      return { reference: evt.data.tx_ref, event: evt.event ?? "charge.completed" };
    },
  };
}
