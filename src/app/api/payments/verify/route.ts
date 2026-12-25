// GET /api/payments/verify?reference=… — the signed-in user's own payment: verify with the provider and credit once.
import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { verifyAndCredit } from "@/lib/payments";

export async function GET(req: NextRequest) {
  const me = await getProfile();
  if (!me) return NextResponse.json({ error: "Sign in first" }, { status: 401 });
  const reference = req.nextUrl.searchParams.get("reference") ?? "";
  const { data } = await db().from("payments").select("user_id").eq("reference", reference).maybeSingle();
  if (!data || data.user_id !== me.id) return NextResponse.json({ error: "Payment not found" }, { status: 404 });
  return NextResponse.json(await verifyAndCredit(reference));
}
