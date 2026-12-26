import { NextResponse } from "next/server";
import { getEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getService } from "@/lib/ai/services";
import { ASR_MAX_BYTES, isAcceptedAudio, transcribeDeepSeek } from "@/lib/ai/asr";
import { writeJdFromNotes } from "@/lib/ai/agents/jd-writer";
import { SpendCapError } from "@/lib/usage";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

/** Voice notes turned into job descriptions per workspace per UTC day (approved / under review). */
const PER_DAY = { approved: 40, pending: 5 };
const MAX_TRANSCRIPT = 6000;

async function usedToday(orgId: string) {
  const d = new Date();
  const dayStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
  const { count } = await db().from("usage_events").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("purpose", "jd_writer.voice").gte("created_at", dayStart);
  return count ?? 0;
}

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/**
 * Post a job by voice: takes the recording (16-bit WAV) and the browser's own live transcript,
 * transcribes with the admin's chosen service (falling back to the browser transcript), then
 * drafts the job description. The audio is never stored.
 */
export async function POST(req: Request) {
  const ctx = await getEmployer();
  if (!ctx) return fail("Please sign in.", 401);
  const limit = ctx.org.status === "approved" ? PER_DAY.approved : PER_DAY.pending;
  if ((await usedToday(ctx.org.id)) >= limit) return fail(`You can write ${limit} job descriptions by voice a day. Try again tomorrow, or paste the text.`, 429);

  const form = await req.formData().catch(() => null);
  if (!form) return fail("Something went wrong. Please try again.");
  const audio = form.get("audio");
  const browserText = String(form.get("transcript") ?? "")
    .trim()
    .slice(0, MAX_TRANSCRIPT);

  const usage = { orgId: ctx.org.id, userId: ctx.profile.id };
  const choice = await getService("job_voice_stt");
  let transcript = "";
  let source: "deepseek" | "browser" | null = null;

  if (choice.service === "deepseek" && audio instanceof File && audio.size > 0) {
    if (audio.size > ASR_MAX_BYTES) return fail("That recording is too long. Keep it under 2 minutes.", 413);
    const bytes = new Uint8Array(await audio.arrayBuffer());
    if (!isAcceptedAudio(bytes)) return fail("We couldn't read that recording. Please try again.");
    try {
      const text = await transcribeDeepSeek(bytes, { ...usage, purpose: "stt.job_voice" });
      if (text) [transcript, source] = [text, "deepseek"];
    } catch (e) {
      if (e instanceof SpendCapError) return fail(e.message, 503);
      console.error("[voice job] transcription failed", e);
    }
  }
  const browserAllowed = choice.service === "browser" || choice.fallback === "browser";
  if (!transcript && browserAllowed && browserText) [transcript, source] = [browserText, "browser"];
  if (transcript.split(/\s+/).filter(Boolean).length < 12) return fail("We couldn't make out enough. Try again closer to the microphone, or paste the text.", 422);

  try {
    const { data: org } = await db().from("organizations").select("name, industry, about").eq("id", ctx.org.id).single();
    const jd = await writeJdFromNotes({ transcript, company: { name: org?.name ?? ctx.org.name, industry: org?.industry ?? null, about: org?.about ?? null }, ctx: usage });
    return NextResponse.json({ ...jd, transcript, source });
  } catch (e) {
    if (e instanceof SpendCapError) return fail(e.message, 503);
    console.error("[voice job] writing failed", e);
    return fail("The Assistant could not write this right now. Please try again.", 502);
  }
}
