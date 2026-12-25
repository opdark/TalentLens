import "server-only";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import type { PaymentProvider } from "../types";

// Local test payments (TL_ALLOW_MOCKS). The confirm page at /api/payments/mock marks the row as paid
// (raw.mock_paid) and then calls verifyAndCredit, which reads it back here.
export const mock: PaymentProvider = {
  id: "mock",
  async initialize(o) {
    return { url: `${env.appUrl}/api/payments/mock?reference=${encodeURIComponent(o.reference)}` };
  },
  async verify(reference) {
    const { data } = await db().from("payments").select("amount_cents, currency, raw").eq("reference", reference).maybeSingle();
    if (!data) return { status: "failed", amountCents: 0, currency: "", raw: null };
    const raw = (data.raw ?? {}) as { mock_paid?: boolean; mock_cancelled?: boolean };
    const status = raw.mock_paid ? "success" : raw.mock_cancelled ? "failed" : "pending";
    return { status, amountCents: data.amount_cents, currency: data.currency, raw: { mock: true, reference, status } };
  },
  async verifyWebhook() {
    return null;
  },
};
