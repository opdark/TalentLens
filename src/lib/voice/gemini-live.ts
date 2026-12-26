import "server-only";
import { db } from "@/lib/supabase/server";
import { getIntegration } from "@/lib/integrations";
import { assertUnderDailyCap, recordUsage, type UsageCtx } from "@/lib/usage";
import { sha256 } from "@/lib/crypto";
import { field } from "@/lib/payments/fields";
import { isEnglish, langOf } from "@/lib/languages";
import { LIVE_RATE, LIVE_URL, newState, onServerMessage, pcmToWav, readFaithfully, setupMessage, turnMessage, type LiveState } from "@/lib/voice/gemini-live-protocol";

const BUCKET = "tts-cache";
const DEFAULT_MODEL = "gemini-3.8-live";
const DEFAULT_COST_PER_MIN = 0.018; // audio output, USD per minute (Google's list price)
const TIMEOUT_MS = 20_000;

/** One short Live session: send the line, collect the spoken audio and its transcript. */
function speak(key: string, setup: object, text: string): Promise<LiveState> {
  return new Promise((resolve) => {
    let st = newState();
    let settled = false;
    const ws = new WebSocket(`${LIVE_URL}?key=${encodeURIComponent(key)}`);
    const finish = (err?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        ws.close(1000);
      } catch {
        /* already closed */
      }
      resolve(err && !st.error ? { ...st, error: err, done: true } : st);
    };
    const timer = setTimeout(() => finish("timeout"), TIMEOUT_MS);
    ws.onopen = () => ws.send(JSON.stringify(setup));
    ws.onmessage = async (e: MessageEvent) => {
      const raw = typeof e.data === "string" ? e.data : e.data instanceof Blob ? await e.data.text() : Buffer.from(e.data as ArrayBuffer).toString("utf8");
      const wasReady = st.ready;
      st = onServerMessage(st, raw);
      if (st.ready && !wasReady) ws.send(JSON.stringify(turnMessage(text)));
      if (st.done) finish();
    };
    ws.onerror = () => finish("socket error");
    ws.onclose = (e: CloseEvent) => finish(st.done ? undefined : `closed ${e.code} ${e.reason}`.trim());
  });
}

/** Gemini Live reading the interviewer's line. Null when not connected, failed, or it didn't read the line faithfully. */
export async function geminiLiveVoice(text: string, ctx: UsageCtx, lang?: string | null): Promise<{ audio: ArrayBuffer; contentType: string } | null> {
  const it = await getIntegration("gemini_live").catch(() => null);
  const key = field(it, "api_key");
  if (!it || !key) return null;
  const model = field(it, "model") || DEFAULT_MODEL;
  const voice = field(it, "voice_name") || null;
  // The session language wins; the integration's accent applies to English.
  const language = lang && !isEnglish(lang) ? langOf(lang).code : field(it, "language_code") || null;

  const hash = sha256(`gemini|${model}|${voice ?? "default"}|${language ?? ""}|${text}`);
  const objectPath = `${hash.slice(0, 2)}/${hash}.wav`;
  const cached = await db().storage.from(BUCKET).download(objectPath);
  if (cached.data) return { audio: await cached.data.arrayBuffer(), contentType: "audio/wav" };

  try {
    await assertUnderDailyCap();
  } catch {
    return null;
  }
  const st = await speak(key, setupMessage({ model, voice, language }), text);
  const bytes = st.pcm.reduce((n, c) => n + c.length, 0);
  const sec = bytes / (LIVE_RATE * 2);
  if (bytes) {
    const perMin = Number(it.config.cost_per_min_usd ?? DEFAULT_COST_PER_MIN) || DEFAULT_COST_PER_MIN;
    await recordUsage(ctx, {
      service: "voice",
      provider: "gemini_live",
      model,
      purpose: "interview.tts",
      units: { seconds: Math.round(sec * 10) / 10, chars: text.length },
      costUsd: (sec / 60) * perMin,
    }).catch(() => {});
  }
  if (st.error || !bytes) {
    console.error("[voice] Gemini Live", st.error ?? "no audio");
    return null;
  }
  if (!readFaithfully(text, st.said, langOf(lang).spaced)) {
    console.error("[voice] Gemini Live did not read the line as written", { want: text.slice(0, 80), said: st.said.slice(0, 80) });
    return null;
  }
  const wav = pcmToWav(st.pcm);
  await db()
    .storage.from(BUCKET)
    .upload(objectPath, wav, { contentType: "audio/wav", upsert: true })
    .catch((e) => console.error("[voice] cache write failed", e));
  return { audio: wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength) as ArrayBuffer, contentType: "audio/wav" };
}
