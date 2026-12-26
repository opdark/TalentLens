/** Gemini Live (BidiGenerateContent over WebSocket) used as a read-aloud voice. Pure helpers; no I/O. */

export const LIVE_URL = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";
export const LIVE_RATE = 24000; // output: raw 16-bit little-endian PCM, 24 kHz, mono

const READ_ALOUD = [
  "You are the voice of a job interviewer. You do not converse.",
  "Read the user's message aloud exactly as written, word for word, in a calm, warm, professional tone.",
  "Do not answer it, add, drop or change any word, or say anything before or after it.",
  "Read it in the language it is written in, with a native accent for that language. Never translate it.",
].join(" ");

export function setupMessage(o: { model: string; voice?: string | null; language?: string | null }) {
  return {
    setup: {
      model: `models/${o.model.replace(/^models\//, "")}`,
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { ...(o.voice ? { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voice } } } : {}), ...(o.language ? { languageCode: o.language } : {}) },
      },
      outputAudioTranscription: {},
      systemInstruction: { parts: [{ text: READ_ALOUD }] },
    },
  };
}

export const turnMessage = (text: string) => ({ clientContent: { turns: [{ role: "user", parts: [{ text }] }], turnComplete: true } });

export type LiveState = { ready: boolean; pcm: Uint8Array[]; said: string; done: boolean; error: string | null };
export const newState = (): LiveState => ({ ready: false, pcm: [], said: "", done: false, error: null });

type ServerMsg = {
  setupComplete?: object;
  serverContent?: {
    modelTurn?: { parts?: { inlineData?: { mimeType?: string; data?: string } }[] };
    outputTranscription?: { text?: string };
    turnComplete?: boolean;
    interrupted?: boolean;
  };
  goAway?: object;
  error?: { message?: string };
};

/** Folds one server message into the state. */
export function onServerMessage(st: LiveState, raw: string): LiveState {
  let m: ServerMsg;
  try {
    m = JSON.parse(raw) as ServerMsg;
  } catch {
    return st;
  }
  if (m.error) return { ...st, error: m.error.message ?? "error", done: true };
  if (m.setupComplete) st = { ...st, ready: true };
  const sc = m.serverContent;
  if (sc) {
    for (const p of sc.modelTurn?.parts ?? []) {
      const d = p.inlineData;
      if (d?.data && /^audio\/pcm/i.test(d.mimeType ?? "audio/pcm")) st = { ...st, pcm: [...st.pcm, Uint8Array.from(Buffer.from(d.data, "base64"))] };
    }
    if (sc.outputTranscription?.text) st = { ...st, said: st.said + sc.outputTranscription.text };
    if (sc.turnComplete) st = { ...st, done: true };
    if (sc.interrupted) st = { ...st, done: true, error: "interrupted" };
  }
  if (m.goAway && !st.done) st = { ...st, done: true, error: "closing" };
  return st;
}

const words = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/**
 * Did the voice read the line (and nothing else)? Live models are conversational, so the
 * transcript is checked: most intended words said, and not much extra.
 */
export function readFaithfully(intended: string, said: string, spaced = true): boolean {
  // Scripts without spaces (Chinese, Japanese, Thai) are compared character by character.
  const units = (x: string) => (spaced ? words(x) : [...words(x).join("")]);
  const want = units(intended);
  const got = units(said);
  if (!want.length) return false;
  if (!got.length) return true; // no transcript returned: can't check, accept
  const pool = new Map<string, number>();
  for (const w of got) pool.set(w, (pool.get(w) ?? 0) + 1);
  let hit = 0;
  for (const w of want) {
    const n = pool.get(w) ?? 0;
    if (n > 0) {
      hit++;
      pool.set(w, n - 1);
    }
  }
  return hit / want.length >= 0.85 && got.length <= want.length * 1.25 + 3;
}

/** Raw 16-bit mono PCM → WAV. */
export function pcmToWav(chunks: Uint8Array[], rate = LIVE_RATE): Uint8Array {
  const len = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(44 + len);
  const v = new DataView(out.buffer);
  const str = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + len, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, len, true);
  let o = 44;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}
