import "server-only";
import { db } from "@/lib/supabase/server";
import { field, mainKey } from "../fields";
import { verifyStripeSignature } from "../signatures";
import { readJson, type PaymentProvider, PaymentConfigError } from "../types";

type It = { config: Record<string, unknown>; secrets: Record<string, string> };
const API = "https://api.stripe.com/v1";

// Checkout Sessions over plain fetch (form-encoded): POST /v1/checkout/sessions, GET /v1/checkout/sessions/{id}.
// Webhook: Stripe-Signature t=…,v1=… = HMAC-SHA256("<t>.<raw body>", whsec_ secret).
export function stripe(it: It): PaymentProvider {
  const key = mainKey(it);
  if (!key) throw new PaymentConfigError("Stripe secret key is missing");
  const auth = { Authorization: `Bearer ${key}` };
  return {
    id: "stripe",
    async initialize(o) {
      const form = new URLSearchParams({
        mode: "payment",
        success_url: o.callbackUrl,
        cancel_url: o.callbackUrl.replace(/paid=[^&]*/, "cancelled=1"),
        customer_email: o.email,
        client_reference_id: o.reference,
        "line_items[0][quantity]": "1",
        "line_items[0][price_data][currency]": o.currency.toLowerCase(),
        "line_items[0][price_data][unit_amount]": String(o.amountCents),
        "line_items[0][price_data][product_data][name]": o.metadata.pack_name ? `TalentLens ${o.metadata.pack_name} points` : "TalentLens points",
        "metadata[reference]": o.reference,
        "payment_intent_data[metadata][reference]": o.reference,
      });
      for (const [k, v] of Object.entries(o.metadata)) form.set(`metadata[${k}]`, v);
      const body = await readJson(
        await fetch(`${API}/checkout/sessions`, {
          method: "POST",
          headers: { ...auth, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": o.reference },
          body: form,
        }),
        "Stripe",
      );
      return { url: String(body.url), providerRef: String(body.id) };
    },
    async verify(reference) {
      const { data } = await db().from("payments").select("raw").eq("reference", reference).maybeSingle();
      const sessionId = (data?.raw as { checkout?: { provider_ref?: string } } | null)?.checkout?.provider_ref;
      if (!sessionId) return { status: "pending", amountCents: 0, currency: "", raw: null };
      const s = await readJson(await fetch(`${API}/checkout/sessions/${encodeURIComponent(sessionId)}`, { headers: auth }), "Stripe");
      if (s.client_reference_id !== reference) return { status: "failed", amountCents: 0, currency: "", raw: s };
      const status = s.payment_status === "paid" ? "success" : s.status === "expired" ? "failed" : "pending";
      return { status, amountCents: Number(s.amount_total), currency: String(s.currency).toUpperCase(), raw: s };
    },
    async verifyWebhook(req) {
      const raw = await req.text();
      if (!verifyStripeSignature(raw, req.headers.get("stripe-signature"), field(it, "webhook_secret") ?? "")) return null;
      const evt = JSON.parse(raw) as { type: string; data?: { object?: { client_reference_id?: string; metadata?: { reference?: string } } } };
      const ref = evt.data?.object?.client_reference_id ?? evt.data?.object?.metadata?.reference;
      if (!ref) return null;
      return { reference: ref, event: evt.type };
    },
  };
}
