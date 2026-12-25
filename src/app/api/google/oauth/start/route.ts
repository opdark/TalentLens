// GET /api/google/oauth/start?kind=google|calendar — employer owner/admin only. Redirects to Google's consent screen.
import { NextResponse, type NextRequest } from "next/server";
import { requireEmployer } from "@/lib/auth";
import { env } from "@/lib/env";
import { authUrl, makeState, GoogleNotConfigured } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const ctx = await requireEmployer();
  const kind = req.nextUrl.searchParams.get("kind") === "calendar" ? "calendar" : "google";
  const back = `${env.appUrl}/employer/settings?tab=connected`;
  if (ctx.memberRole !== "owner" && ctx.memberRole !== "admin") return NextResponse.redirect(`${back}&error=not_allowed`);
  try {
    const state = makeState({ org: ctx.org.id, uid: ctx.profile.id, kind });
    return NextResponse.redirect(await authUrl(state, kind, ctx.profile.email));
  } catch (e) {
    if (e instanceof GoogleNotConfigured) return NextResponse.json({ error: e.message }, { status: 503 });
    throw e;
  }
}
