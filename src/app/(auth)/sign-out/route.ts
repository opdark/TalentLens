import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuth } from "@/lib/supabase/server";

/** POST signs out (used by the header's confirm dialog). GET also works for plain links. */
async function signOut(req: NextRequest) {
  const supa = await supabaseAuth();
  await supa.auth.signOut();
  return NextResponse.redirect(new URL("/", req.nextUrl.origin), { status: 303 });
}
export const POST = signOut;
export const GET = signOut;
