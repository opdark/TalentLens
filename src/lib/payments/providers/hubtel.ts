import "server-only";
import { env } from "@/lib/env";
import { field } from "../fields";
import { readJson, toMinor, type PaymentProvider, PaymentConfigError } from "../types";

type It = { config: Record<string, unknown>; secrets: Record<string, string> };

// Online checkout: POST https://payproxyapi.hubtel.com/items/initiate (Basic auth, amount in major units)
// → data.checkoutUrl. Status: GET https://api-txnstatus.hubtel.com/transactions/{merchant}/status?clientReference=…
// (Hubtel only answers status checks from whitelisted server IPs). Callbacks are unsigned, so the webhook
// only extracts the reference and the status API is the source of truth.
export function hubtel(it: It): PaymentProvider {
  const id = field(it, "client_id", "api_id", "username");
  const secret = field(it, "client_secret", "api_key", "password");
  const merchant = field(it, "merchant_account", "merchant_account_number", "pos_sales_id");
  if (!id || !secret || !merchant) throw new PaymentConfigError("Hubtel client id, client secret and merchant account are required");
  const auth = { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}` };
  return {
    id: "hubtel",
    async initialize(o) {
      if (o.currency !== "GHS") throw new PaymentConfigError("Hubtel only takes payments in GHS");
      const body = await readJson(
        await fetch("https://payproxyapi.hubtel.com/items/initiate", {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/json" },
          body: JSON.stringify({
            totalAmount: Number((o.amountCents / 100).toFixed(2)),
            description: o.metadata.pack_name ? `TalentLens ${o.metadata.pack_name} points` : "TalentLens points",
            callbackUrl: `${env.appUrl}/api/webhooks/hubtel`,
            returnUrl: o.callbackUrl,
            cancellationUrl: o.callbackUrl.replace(/paid=[^&]*/, "cancelled=1"),
            merchantAccountNumber: merchant,
            clientReference: o.reference,
            payeeEmail: o.email,
          }),
        }),
        "Hubtel",
      );
      const data = body.data as { checkoutUrl: string; checkoutId: string };
      return { url: data.checkoutUrl, providerRef: data.checkoutId };
    },
    async verify(reference) {
      const body = await readJson(
        await fetch(`https://api-txnstatus.hubtel.com/transactions/${encodeURIComponent(merchant)}/status?clientReference=${encodeURIComponent(reference)}`, {
          headers: auth,
        }),
        "Hubtel",
      );
      const d = (body.data ?? {}) as { status?: string; amount?: number; currencyCode?: string; clientReference?: string };
      if (d.clientReference && d.clientReference !== reference) return { status: "failed", amountCents: 0, currency: "", raw: body };
      const s = String(d.status ?? "").toLowerCase();
      const status = s === "paid" || s === "success" || s === "successful" ? "success" : s === "unpaid" || s === "" ? "pending" : "failed";
      return { status, amountCents: toMinor(d.amount ?? 0), currency: String(d.currencyCode ?? "GHS").toUpperCase(), raw: body };
    },
    async verifyWebhook(req) {
      const evt = (await req.json().catch(() => null)) as { Data?: { ClientReference?: string }; data?: { clientReference?: string }; Status?: string } | null;
      const ref = evt?.Data?.ClientReference ?? evt?.data?.clientReference;
      if (!ref) return null;
      return { reference: ref, event: `callback.${evt?.Status ?? "unknown"}` };
    },
  };
}
