import { NextResponse } from "next/server";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { synthesize } from "@/lib/voice";
import { loadSession, usageCtx, type Loaded } from "@/lib/interview/context";
import { getTurns } from "@/lib/interview/engine";

export const dynamic = "force-dynamic";

const MAX_CHARS = 600;
// Each MCQ uses 1 + one per option, so allow plenty; cost is still metered per character and capped daily.
const MAX_CALLS_PER_SESSION = 400;
const LETTERS = "ABCDEFGH";

const norm = (s: string) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/** Only what the interviewer is saying right now in this session can be spoken. */
async function isSpeakable(l: Loaded, text: string): Promise<boolean> {
  const t = norm(text);
  const st = l.session.phase_state;
  const exact = new Set<string>();
  const lastInterviewer = [...(await getTurns(l.session.id))].reverse().find((x) => x.role === "interviewer");
  if (lastInterviewer) exact.add(norm(lastInterviewer.content));
  if (l.session.status === "completed") return exact.has(t);
  if (st.transition?.line) exact.add(norm(st.transition.line));
  const run = st.phases[String(l.session.current_phase)];
  if (run?.prompt) exact.add(norm(run.prompt));
  const item = run?.mcq && run.mcq_i != null ? run.mcq[run.mcq_i] : undefined;
  if (item && run?.mcq) {
    exact.add(norm(item.q));
    exact.add(norm(`Question ${run.mcq_i! + 1} of ${run.mcq.length}. ${item.q}`));
    item.options.forEach((o, i) => {
      exact.add(norm(o));
      exact.add(norm(`${LETTERS[i]}. ${o}`));
    });
  }
  if (exact.has(t)) return true;
  // The scenario is read sentence by sentence.
  return !!(run?.stage === "video" && run.brief && t.length > 0 && norm(run.brief).includes(t));
}

/**
 * Text to speech for the interviewer. Returns audio, or 204 when no voice service is set up;
 * the browser then uses its own voice.
 */
export async function POST(req: Request) {
  const profile = await getProfile();
  if (!profile) return NextResponse.json({ error: "Please sign in." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { text?: unknown; sessionId?: unknown };
  const text = typeof b.text === "string" ? b.text.trim() : "";
  if (!text) return NextResponse.json({ error: "Nothing to say." }, { status: 400 });
  if (text.length > MAX_CHARS) return NextResponse.json({ error: "Too long." }, { status: 413 });
  if (typeof b.sessionId !== "string") return NextResponse.json({ error: "Not found." }, { status: 404 });
  const l = await loadSession(b.sessionId);
  if (!l || l.session.candidate_id !== profile.id) return NextResponse.json({ error: "Not found." }, { status: 404 });
  // ready: the first line; completed: the closing line (it is the latest interviewer turn).
  if (!["ready", "in_progress", "completed"].includes(l.session.status)) return NextResponse.json({ error: "This interview is not running." }, { status: 403 });
  if (!(await isSpeakable(l, text))) return NextResponse.json({ error: "Not allowed." }, { status: 403 });
  const { data: allowed, error } = await db().rpc("bump_tts_calls", { p_session: l.session.id, p_max: MAX_CALLS_PER_SESSION });
  if (error || !allowed) return NextResponse.json({ error: "Voice limit reached." }, { status: 429 });
  try {
    const out = await synthesize({ text, lang: l.session.language ?? null, ...usageCtx(l) });
    if (!out) return new NextResponse(null, { status: 204 });
    return new NextResponse(out.audio, { headers: { "Content-Type": out.contentType, "Cache-Control": "private, max-age=3600" } });
  } catch (e) {
    console.error("tts failed", e);
    return new NextResponse(null, { status: 204 });
  }
}
