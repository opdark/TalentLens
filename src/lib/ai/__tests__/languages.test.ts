import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/ai/gateway", () => ({ chat: vi.fn() }));
vi.mock("@/lib/ai/services", () => ({ getService: vi.fn() }));
import { mergeTranslation } from "@/lib/interview/language";
import { DEFAULT_LANG, isEnglish, langOf, validLang } from "@/lib/languages";
import { readFaithfully } from "@/lib/voice/gemini-live-protocol";

describe("languages", () => {
  it("falls back to English", () => {
    expect(langOf(null).code).toBe(DEFAULT_LANG);
    expect(langOf("xx").code).toBe(DEFAULT_LANG);
    expect(isEnglish(undefined)).toBe(true);
    expect(isEnglish("fr-FR")).toBe(false);
    expect(validLang("fr-FR")).toBe(true);
    expect(validLang("fr")).toBe(false);
  });
});

describe("mergeTranslation", () => {
  const src = {
    questions: { "1": ["Tell me about a project.", "What went wrong?"] },
    mcq: { "2": [{ q: "What is 2+2?", options: ["3", "4"], answer: 1, why: "Maths" }] },
    lines: { transition: { "2": "Thanks. Next, a quiz." }, closing: "Thank you.", ended: "It has ended." },
    prompt: "Tell me about a project.",
  };

  it("takes a complete translation, keeping the answer key", () => {
    const got = {
      questions: { "1": ["Parlez-moi d'un projet.", "Qu'est-ce qui a mal tourné ?"] },
      mcq: { "2": [{ q: "Combien font 2+2 ?", options: ["3", "4"], why: "Maths", answer: 0 }] },
      lines: { transition: { "2": "Merci. Ensuite, un quiz." }, closing: "Merci.", ended: "C'est terminé." },
      prompt: "Parlez-moi d'un projet.",
    };
    const t = mergeTranslation(src, got);
    expect(t.questions?.["1"][0]).toBe("Parlez-moi d'un projet.");
    expect(t.mcq?.["2"][0].q).toBe("Combien font 2+2 ?");
    expect(t.mcq?.["2"][0].answer).toBe(1); // never from the model
    expect(t.lines?.transition["2"]).toBe("Merci. Ensuite, un quiz.");
    expect(t.prompt).toBe("Parlez-moi d'un projet.");
  });

  it("keeps the original where the translation is missing or has the wrong shape", () => {
    const t = mergeTranslation(src, { questions: { "1": ["Only one"] }, mcq: { "2": [{ q: "", options: ["a"] }] }, lines: {} });
    expect(t.questions?.["1"]).toEqual(src.questions["1"]);
    expect(t.mcq?.["2"][0]).toEqual(src.mcq["2"][0]);
    expect(t.lines).toEqual(src.lines);
    expect(t.prompt).toBe(src.prompt);
    expect(mergeTranslation(src, null)).toEqual({ ...src, briefs: undefined, transition: undefined });
  });
});

describe("readFaithfully without spaces", () => {
  it("compares characters for Chinese", () => {
    expect(readFaithfully("请介绍一下你最近的项目。", "请介绍一下你最近的项目", false)).toBe(true);
    expect(readFaithfully("请介绍一下你最近的项目。", "好的，我很高兴回答这个问题，我们开始吧，首先请你告诉我", false)).toBe(false);
  });
  it("still compares words for French", () => {
    expect(readFaithfully("Parlez-moi de votre dernier projet.", "Parlez-moi de votre dernier projet")).toBe(true);
  });
});
