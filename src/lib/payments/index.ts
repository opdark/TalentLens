import "server-only";
// CONTRACT (owned by the services workstream). Provider-agnostic payments.
// The active provider is the integrations row with category='payments' and is_active=true.
import { randomBytes } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { getActive, getIntegration } from "@/lib/integrations";
import type { Json } from "@/lib/database.types";
import { PaymentConfigError, type PaymentProvider } from "./types";
import { paystack } from "./providers/paystack";
import { flutterwave } from "./providers/flutterwave";
import { stripe } from "./providers/stripe";
import { hubtel } from "./providers/hubtel";
import { mock } from "./providers/mock";
import { getSettings } from "@/lib/settings";
import { CUSTOM_CURRENCY, parseCheckout, pointsForCents, type CheckoutInput } from "./credit";

export type { PaymentProvider } from "./types";
export { PaymentConfigError } from "./types";

export type CheckoutResult = { url: string; reference: string; provider: string };

type It = { config: Record<string, unknown>; secrets: Record<string, string> };
const FACTORIES: Record<string, (it: It) => PaymentProvider> = { paystack, flutterwave, stripe, hubtel };
export const PAYMENT_PROVIDERS = Object.keys(FACTORIES);

/** A provider by id, using its stored keys. Throws PaymentConfigError when it is not connected. */
export async function providerById(id: string): Promise<PaymentProvider> {
  if (id === "mock") {
    if (!env.allowMocks) throw new PaymentConfigError("Test payments are turned off");
    return mock;
  }
  const make = FACTORIES[id];
  if (!make) throw new PaymentConfigError(`Unknown payment provider ${id}`);
  const it = await getIntegration(id);
  if (!it) throw new PaymentConfigError(`${id} is not connected`);
  return make(it);
}

/** The provider new checkouts use: the active one, or the mock when it has no key and mocks are allowed. */
async function activeProvider(): Promise<PaymentProvider> {
  const active = await getActive("payments");
  if (active && active.status === "connected" && FACTORIES[active.id]) return FACTORIES[active.id](active);
  if (env.allowMocks) return mock;
  throw new PaymentConfigError("Payments are not set up yet. Please try again later.");
}

/** Paystack allows only letters, digits, "-", "." and "="; this fits every provider. */
export const newReference = () => `tl-${Date.now().toString(36)}-${randomBytes(6).toString("hex")}`;

/** What is being bought, worked out on the server: a pack's fixed points, or floor(amount × points_per_usd). */
export type Purchase = { packId: string | null; label: string; points: number; amountCents: number; currency: string };

export async function resolvePurchase(input: CheckoutInput): Promise<Purchase> {
  if ("packId" in input) {
    const { data: pack } = await db().from("point_packs").select("*").eq("id", input.packId).eq("live", true).maybeSingle();
    if (!pack) throw new PaymentConfigError("This pack is not available");
    return { packId: pack.id, label: pack.name, points: pack.points, amountCents: pack.price_cents, currency: pack.currency.toUpperCase() };
  }
  const amountCents = Math.round(input.amount * 100);
  const { points_per_usd } = await getSettings();
  const points = pointsForCents(amountCents, Number(points_per_usd));
  if (points < 1) throw new PaymentConfigError("This amount is too small to buy points");
  return { packId: null, label: points.toLocaleString("en-US"), points, amountCents, currency: CUSTOM_CURRENCY };
}

/**
 * Creates a pending payment for a points pack or a custom amount and returns the hosted checkout URL.
 * The points are fixed on the payment row here; credit_payment credits exactly that number.
 * In local dev with no provider key, returns a mock checkout URL (/api/payments/mock?reference=...).
 */
export async function createCheckout(o: { userId: string; email: string } & CheckoutInput): Promise<CheckoutResult> {
  const parsed = parseCheckout("packId" in o ? { packId: o.packId } : { amount: o.amount });
  if (!parsed.ok) throw new PaymentConfigError(parsed.error);
  const buy = await resolvePurchase(parsed.data);
  const provider = await activeProvider();
  const reference = newReference();
  const currency = buy.currency;

  const { error } = await db().from("payments").insert({
    user_id: o.userId,
    provider: provider.id,
    reference,
    pack_id: buy.packId,
    points: buy.points,
    amount_cents: buy.amountCents,
    currency,
    status: "pending",
  });
  if (error) throw error;

  const callbackUrl = `${env.appUrl}/account?tab=points&paid=${encodeURIComponent(reference)}`;
  try {
    const { url, providerRef } = await provider.initialize({
      reference,
      email: o.email,
      amountCents: buy.amountCents,
      currency,
      callbackUrl,
      metadata: { reference, user_id: o.userId, ...(buy.packId ? { pack_id: buy.packId } : {}), pack_name: buy.label, points: String(buy.points) },
    });
    await db()
      .from("payments")
      .update({ raw: { checkout: { provider_ref: providerRef ?? null, url } } })
      .eq("reference", reference);
    return { url, reference, provider: provider.id };
  } catch (e) {
    await db().from("payments").update({ status: "failed", raw: { error: String((e as Error).message) } }).eq("reference", reference);
    throw e;
  }
}

/** Verifies a payment by reference with the provider and credits points once. */
export async function verifyAndCredit(reference: string): Promise<{ ok: boolean; status: string }> {
  const { data: pay } = await db().from("payments").select("*").eq("reference", reference).maybeSingle();
  if (!pay) return { ok: false, status: "not_found" };
  if (pay.status === "success") return { ok: true, status: "success" };

  let result: Awaited<ReturnType<PaymentProvider["verify"]>>;
  try {
    result = await (await providerById(pay.provider)).verify(reference);
  } catch (e) {
    console.error("[payments] verify failed", reference, e);
    return { ok: false, status: "error" };
  }

  if (result.status === "pending") return { ok: false, status: "pending" };
  if (result.status === "failed") {
    await db().from("payments").update({ status: "failed" }).eq("reference", reference).eq("status", "pending");
    return { ok: false, status: "failed" };
  }
  if (result.amountCents !== pay.amount_cents || result.currency.toUpperCase() !== pay.currency.toUpperCase()) {
    console.error("[payments] amount/currency mismatch", reference, { expected: [pay.amount_cents, pay.currency], got: [result.amountCents, result.currency] });
    return { ok: false, status: "mismatch" };
  }

  // credit_payment locks the row and credits only if it is not already 'success': exactly once.
  const { error } = await db().rpc("credit_payment", { p_reference: reference, p_raw: (result.raw ?? {}) as Json });
  if (error) {
    console.error("[payments] credit failed", reference, error);
    return { ok: false, status: "error" };
  }
  return { ok: true, status: "success" };
}

/** Webhook entry: validates with the named provider, then verifies and credits. Never credits unverified data. */
export async function handlePaymentWebhook(providerId: string, req: Request) {
  if (!FACTORIES[providerId]) return { status: 404, body: { error: "unknown provider" } };
  let provider: PaymentProvider;
  try {
    provider = await providerById(providerId);
  } catch {
    return { status: 503, body: { error: "provider not connected" } };
  }
  const hit = await provider.verifyWebhook(req).catch(() => null);
  if (!hit) return { status: 401, body: { error: "invalid signature" } };
  // Only act on payments this provider created.
  const { data } = await db().from("payments").select("provider").eq("reference", hit.reference).maybeSingle();
  if (!data || data.provider !== providerId) return { status: 200, body: { ok: true, ignored: true } };
  const r = await verifyAndCredit(hit.reference);
  return { status: 200, body: { ok: true, event: hit.event, result: r.status } };
}
