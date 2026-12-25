import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { supabaseAuth, db } from "@/lib/supabase/server";
import { homeFor, type Role } from "@/lib/auth";
import { safeNext } from "@/lib/candidate/format";

/** Finishes email links (magic link, confirm sign-up): exchanges the code for a session, then routes by role. */
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const next = safeNext(url.searchParams.get("next"));
  const supa = await supabaseAuth();

  let userId: string | null = null;
  if (code) {
    const { data, error } = await supa.auth.exchangeCodeForSession(code);
    if (!error) userId = data.user?.id ?? null;
  } else if (tokenHash && type) {
    const { data, error } = await supa.auth.verifyOtp({ token_hash: tokenHash, type });
    if (!error) userId = data.user?.id ?? null;
  }
  if (!userId) return NextResponse.redirect(new URL("/sign-in?error=link", url.origin));

  const { data: prof } = await db().from("profiles").select("role, email_verified_at").eq("id", userId).maybeSingle();
  if (prof && !prof.email_verified_at) await db().from("profiles").update({ email_verified_at: new Date().toISOString() }).eq("id", userId);
  return NextResponse.redirect(new URL(next ?? homeFor((prof?.role as Role) ?? "candidate"), url.origin));
}
