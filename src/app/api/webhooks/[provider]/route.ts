// Payment provider webhooks: /api/webhooks/paystack | flutterwave | stripe | hubtel.
// Each provider validates authenticity its own way, then verifyAndCredit re-checks with the provider's API
// and credits exactly once (idempotent: repeats return 200 without crediting again).
import { NextResponse } from "next/server";
import { handlePaymentWebhook } from "@/lib/payments";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ provider: string }> }) {
  const { provider } = await ctx.params;
  const r = await handlePaymentWebhook(provider, req);
  return NextResponse.json(r.body, { status: r.status });
}
