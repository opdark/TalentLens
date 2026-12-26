import "server-only";
import { getService } from "@/lib/ai/services";
// CONTRACT (owned by the services workstream). Text-to-speech via Smallest.ai.
// Returns null when no key is configured; the client then falls back to the browser's speechSynthesis.
// Implementations must cache by (voice, text) to save credits and record usage (service 'voice').
//
// API (Waves): POST https://api.smallest.ai/waves/v1/tts, "Authorization: Bearer <key>",
// JSON { text, voice_id, model?, sample_rate, speed, output_format: "mp3" } → audio/mpeg bytes.
// Audio is cached in the private 'tts-cache' bucket under sha256(voice|model|text).
import { db } from "@/lib/supabase/server";
import { getIntegration } from "@/lib/integrations";
import { recordUsage } from "@/lib/usage";
import { sha256 } from "@/lib/crypto";
import { field } from "@/lib/payments/fields";
import { geminiLiveVoice } from "@/lib/voice/gemini-live";
import { isEnglish } from "@/lib/languages";

const BUCKET = "tts-cache";
const API = "https://api.smallest.ai/waves/v1/tts";
/** Approximate USD per 1,000 characters when the integration has no cost_per_1k_chars_usd set. */
const DEFAULT_COST_PER_1K = 0.04;
const DEFAULT_VOICE = "emily";

type Ctx = { orgId?: string | null; userId?: string | null; sessionId?: string | null };
type Audio = { audio: ArrayBuffer; contentType: string };

/**
 * The interviewer's voice, from the service the admin chose (Admin → AI agents → Speech and voice),
 * then its fallback. Null means the browser speaks (free; the default).
 */
export async function synthesize(o: { text: string; lang?: string | null } & Ctx): Promise<Audio | null> {
  const text = o.text.trim().slice(0, 8000);
  if (!text) return null;
  const { service, fallback } = await getService("interview_tts");
  for (const id of [service, fallback]) {
    if (id === "smallest") {
      if (!isEnglish(o.lang)) continue; // Smallest.ai voices here are English
      const out = await smallest(text, o);
      if (out) return out;
    } else if (id === "gemini_live") {
      const out = await geminiLiveVoice(text, o, o.lang);
      if (out) return out;
    }
  }
  return null;
}

async function smallest(text: string, o: Ctx): Promise<Audio | null> {
  const it = await getIntegration("smallest").catch(() => null);
  const key = field(it, "api_key", "secret_key", "key");
  if (!it || !key) return null;

  const voice = field(it, "voice_id") ?? DEFAULT_VOICE;
  // Only current model ids are sent; older seed values (e.g. "lightning-v2") fall back to the API default.
  const cfgModel = field(it, "model");
  const model = cfgModel && /^lightning_v3/.test(cfgModel) ? cfgModel : undefined;
  const hash = sha256(`${voice}|${model ?? "default"}|${text}`);
  const objectPath = `${hash.slice(0, 2)}/${hash}.mp3`;

  const cached = await db().storage.from(BUCKET).download(objectPath);
  if (cached.data) return { audio: await cached.data.arrayBuffer(), contentType: "audio/mpeg" };

  let audio: ArrayBuffer;
  try {
    const res = await fetch(API, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({ text, voice_id: voice, ...(model ? { model } : {}), sample_rate: 24000, speed: 1, language: "en", output_format: "mp3" }),
      signal: AbortSignal.timeout(20000),
    });
    if (!res.ok) {
      console.error("[voice] Smallest.ai", res.status, (await res.text()).slice(0, 200));
      return null;
    }
    audio = await res.arrayBuffer();
    if (!audio.byteLength) return null;
  } catch (e) {
    console.error("[voice] Smallest.ai request failed", e);
    return null;
  }

  await db()
    .storage.from(BUCKET)
    .upload(objectPath, new Uint8Array(audio), { contentType: "audio/mpeg", upsert: true })
    .catch((e) => console.error("[voice] cache write failed", e));
  const per1k = Number(it.config.cost_per_1k_chars_usd ?? DEFAULT_COST_PER_1K) || DEFAULT_COST_PER_1K;
  await recordUsage(
    { orgId: o.orgId, userId: o.userId, sessionId: o.sessionId },
    {
      service: "voice",
      provider: "smallest",
      model: model ?? "lightning_v3.1_pro",
      purpose: "interview.tts",
      units: { chars: text.length },
      costUsd: (text.length / 1000) * per1k,
    },
  ).catch(() => {});
  return { audio, contentType: "audio/mpeg" };
}
