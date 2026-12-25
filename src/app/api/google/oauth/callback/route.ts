// GET /api/google/oauth/callback — checks the signed state against the signed-in employer, stores encrypted tokens.
import { NextResponse, type NextRequest } from "next/server";
import { requireEmployer } from "@/lib/auth";
import { env } from "@/lib/env";
import { exchangeCode, readState, saveConnection, GoogleNotConfigured } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const back = `${env.appUrl}/employer/settings?tab=connected`;
  const q = req.nextUrl.searchParams;
  const ctx = await requireEmployer();
  const state = readState(q.get("state"));
  if (!state || state.org !== ctx.org.id || state.uid !== ctx.profile.id) return NextResponse.redirect(`${back}&error=expired`);
  if (q.get("error") || !q.get("code")) return NextResponse.redirect(`${back}&error=cancelled`);
  try {
    const { tokens, email } = await exchangeCode(q.get("code")!);
    await saveConnection(ctx.org.id, state.kind, tokens, email);
    return NextResponse.redirect(`${back}&connected=${state.kind}`);
  } catch (e) {
    if (e instanceof GoogleNotConfigured) return NextResponse.json({ error: e.message }, { status: 503 });
    console.error("[google] oauth callback failed", e);
    return NextResponse.redirect(`${back}&error=failed`);
  }
}
