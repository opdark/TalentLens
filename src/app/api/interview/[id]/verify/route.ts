import { NextResponse } from "next/server";
import { HttpError } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { requireOwnSession } from "@/lib/interview/context";

/**
 * Live sessions: records that the room check passed (one face in focus, a single screen, mic, consent).
 * The checks run in the browser; no image or video is sent.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await ctx.params;
    const { loaded } = await requireOwnSession(id);
    const b = (await req.json().catch(() => ({}))) as { faces?: number; sharp?: boolean; extended?: boolean; consent?: boolean; mic?: boolean };
    if (loaded.session.kind !== "live") return NextResponse.json({ ok: true, at: null });
    if (loaded.session.status === "completed" || loaded.session.status === "abandoned") throw new HttpError(409, "This interview has finished.");
    if (b.faces !== 1 || !b.sharp) throw new HttpError(400, "We need to see exactly one face, in focus.");
    if (b.extended) throw new HttpError(400, "Disconnect the extra screen to continue.");
    if (!b.consent) throw new HttpError(400, "Please agree to the monitoring.");
    const at = new Date().toISOString();
    await db().from("interview_sessions").update({ proctoring_verified_at: at }).eq("id", id);
    await db().from("proctor_events").insert({ session_id: id, kind: "verified", detail: { faces: 1, sharp: true, extended: false } });
    return NextResponse.json({ ok: true, at, ref: `PV-${id.replace(/-/g, "").slice(0, 4).toUpperCase()}` });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    return NextResponse.json({ error: e instanceof HttpError ? e.message : "Something went wrong." }, { status });
  }
}
