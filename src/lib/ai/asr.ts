import "server-only";
import { getIntegration } from "@/lib/integrations";
import { assertUnderDailyCap, recordUsage, type UsageCtx } from "@/lib/usage";
import { DEEPSEEK_ASR_USD_PER_HOUR } from "@/lib/ai/service-catalog";

export const ASR_MAX_BYTES = 8 * 1024 * 1024;
export const ASR_MAX_SECONDS = 120;

/** True for 16-bit PCM WAV or Ogg (Opus): the formats DeepSeek accepts. Checked from the bytes. */
export function isAcceptedAudio(b: Uint8Array): boolean {
  const s = (o: number, n: number) => String.fromCharCode(...b.subarray(o, o + n));
  if (b.length > 44 && s(0, 4) === "RIFF" && s(8, 4) === "WAVE") return b[34] === 16; // bits per sample (canonical header)
  return b.length > 4 && s(0, 4) === "OggS";
}

/**
 * DeepSeek speech to text. Returns the transcript, or null when DeepSeek isn't connected.
 * Throws on a failed call so the caller can fall back.
 */
export async function transcribeDeepSeek(audio: Uint8Array, ctx: UsageCtx & { purpose: string }): Promise<string | null> {
  const it = await getIntegration("deepseek").catch(() => null);
  const key = it?.secrets.api_key;
  if (!key) return null;
  await assertUnderDailyCap();
  const base = ((it.config.base_url as string) || "https://api.deepseek.com").replace(/\/+$/, "").replace(/\/v1$/, "");
  const fd = new FormData();
  fd.set("file", new Blob([new Uint8Array(audio)]), "speech.wav");
  const res = await fetch(`${base}/v1/tools/asr`, { method: "POST", headers: { Authorization: `Bearer ${key}` }, body: fd, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`DeepSeek speech to text failed (${res.status}): ${(await res.text()).slice(0, 160)}`);
  const out = (await res.json()) as { text?: string; duration_ms?: number };
  const sec = Math.ceil((out.duration_ms ?? 0) / 1000);
  await recordUsage(ctx, {
    service: "voice",
    provider: "deepseek",
    model: "asr",
    purpose: ctx.purpose,
    units: { seconds: sec },
    costUsd: (sec / 3600) * DEEPSEEK_ASR_USD_PER_HOUR,
  });
  return (out.text ?? "").trim();
}
