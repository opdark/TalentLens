import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { synthesize } from "@/lib/voice";
import { loadSession, usageCtx } from "@/lib/interview/context";

export const dynamic = "force-dynamic";

/**
 * Text to speech for the interviewer. Returns audio, or 204 when no voice service is set up;
 * the browser then uses its own voice.
 */
export async function POST(req: Request) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { text?: unknown; sessionId?: unknown };
  const text = typeof b.text === "string" ? b.text.trim().slice(0, 1200) : "";
  if (!text) return NextResponse.json({ error: "Nothing to say." }, { status: 400 });
  let ctx: { orgId?: string | null; userId?: string | null; sessionId?: string | null } = { userId: profile.id };
  if (typeof b.sessionId === "string") {
    const l = await loadSession(b.sessionId);
    if (!l || l.session.candidate_id !== profile.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
    ctx = usageCtx(l);
  }
  try {
    const out = await synthesize({ text, ...ctx });
    if (!out) return new NextResponse(null, { status: 204 });
    return new NextResponse(out.audio, { headers: { "Content-Type": out.contentType, "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    console.error("tts failed", e);
    return new NextResponse(null, { status: 204 });
  }
}
