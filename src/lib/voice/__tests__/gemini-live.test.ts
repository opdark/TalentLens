import { describe, expect, it } from "vitest";
import { newState, onServerMessage, pcmToWav, readFaithfully, setupMessage, turnMessage } from "@/lib/voice/gemini-live-protocol";

const b64 = (bytes: number[]) => Buffer.from(bytes).toString("base64");

describe("Gemini Live protocol", () => {
  it("builds the setup and the turn", () => {
    const s = setupMessage({ model: "gemini-3.8-live", voice: "Zephyr", language: "en-GB" }).setup;
    expect(s.model).toBe("models/gemini-3.8-live");
    expect(s.generationConfig).toEqual({ responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } }, languageCode: "en-GB" } });
    expect(s.outputAudioTranscription).toEqual({});
    expect(setupMessage({ model: "models/x" }).setup.generationConfig.speechConfig).toEqual({});
    expect(turnMessage("Hi")).toEqual({ clientContent: { turns: [{ role: "user", parts: [{ text: "Hi" }] }], turnComplete: true } });
  });

  it("collects audio and transcript until the turn completes", () => {
    let st = onServerMessage(newState(), JSON.stringify({ setupComplete: {} }));
    expect(st.ready).toBe(true);
    st = onServerMessage(st, JSON.stringify({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: b64([1, 2, 3, 4]) } }] }, outputTranscription: { text: "Tell me " } } }));
    st = onServerMessage(st, JSON.stringify({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: b64([5, 6]) } }] }, outputTranscription: { text: "about yourself." } } }));
    expect(st.done).toBe(false);
    st = onServerMessage(st, JSON.stringify({ serverContent: { turnComplete: true } }));
    expect(st).toMatchObject({ done: true, error: null, said: "Tell me about yourself." });
    expect(st.pcm.map((c) => [...c])).toEqual([[1, 2, 3, 4], [5, 6]]);
  });

  it("stops on errors and interruptions; ignores junk", () => {
    expect(onServerMessage(newState(), "not json")).toEqual(newState());
    expect(onServerMessage(newState(), JSON.stringify({ error: { message: "bad key" } }))).toMatchObject({ done: true, error: "bad key" });
    expect(onServerMessage(newState(), JSON.stringify({ serverContent: { interrupted: true } }))).toMatchObject({ done: true, error: "interrupted" });
  });

  it("accepts a faithful reading and rejects a conversational reply", () => {
    const line = "Thanks, Ama. Tell me about a dashboard you built and who used it.";
    expect(readFaithfully(line, "Thanks Ama, tell me about a dashboard you built, and who used it.")).toBe(true);
    expect(readFaithfully(line, "")).toBe(true);
    expect(readFaithfully(line, "Sure! I'd be happy to help. Here is a question you could ask about dashboards and their users in your interview.")).toBe(false);
    expect(readFaithfully(line, `${line} Is there anything else I can help you with today, perhaps another question?`)).toBe(false);
  });

  it("wraps PCM in a 24 kHz mono WAV", () => {
    const wav = pcmToWav([new Uint8Array([1, 2]), new Uint8Array([3, 4])]);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe("RIFF");
    expect([v.getUint16(22, true), v.getUint32(24, true), v.getUint16(34, true), v.getUint32(40, true)]).toEqual([1, 24000, 16, 4]);
    expect([...wav.subarray(44)]).toEqual([1, 2, 3, 4]);
  });
});
