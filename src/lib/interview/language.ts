import "server-only";
import { chat } from "@/lib/ai/gateway";
import { getService } from "@/lib/ai/services";
import { DEFAULT_LANG, LANGS, langOf, validLang } from "@/lib/languages";
import { mockClosing, mockTransitionLine } from "@/lib/interview/mocks";
import type { Loaded } from "@/lib/interview/context";
import type { McqItem, Prep } from "@/lib/interview/types";

export const sessionLang = (l: Loaded) => langOf(l.session.language).code;

/**
 * Languages the candidate may use in this session. Empty means English only: other languages are
 * offered only when Gemini Live is the interviewer voice. Practice allows any; live interviews allow
 * what the employer chose for the job.
 */
export async function sessionLanguages(l: Loaded): Promise<string[]> {
  if ((await getService("interview_tts")).service !== "gemini_live") return [];
  const all = LANGS.map((x) => x.code);
  if (l.session.kind === "practice") return all;
  const allowed = [DEFAULT_LANG, ...(l.job.interview_languages ?? [])].filter((c, i, a) => validLang(c) && a.indexOf(c) === i);
  return allowed.length > 1 ? allowed : [];
}

/** The fixed lines (transitions, closing) in English, ready to translate. */
export function englishLines(l: Loaded): NonNullable<Prep["lines"]> {
  const first = l.candidate.firstName;
  const transition: Record<string, string> = {};
  for (const p of l.phases.slice(1)) transition[String(p.position)] = mockTransitionLine({ firstName: first, nextName: p.name, nextKind: p.kind });
  return { transition, closing: mockClosing(first), ended: `Thank you, ${first}. The interview has ended. Your answers so far are saved.`, welcome: welcomeLine(l) };
}

/** What the interviewer says first: a warm welcome, who it is, what to expect. */
export function welcomeLine(l: Loaded): string {
  const n = l.phases.length;
  const min = Math.max(1, Math.round(l.phases.reduce((s, p) => s + p.duration_sec, 0) / 60));
  return [
    `Hello ${l.candidate.firstName}, and welcome. Thank you for taking the time to join us today.`,
    `I'm the TalentLens Assistant, and I'll be your interviewer for the ${l.job.title} role at ${l.org.name}.`,
    `We'll go through ${n === 1 ? "one section" : `${n} short sections`}, about ${min} minutes in total.`,
    "Take your time with each answer. You can speak or type, and I'll wait until you've finished.",
    "Let's begin.",
  ].join(" ");
}

export type Pack = {
  questions?: Record<string, string[]>;
  mcq?: Record<string, McqItem[]>;
  briefs?: Record<string, string>;
  lines?: NonNullable<Prep["lines"]>;
  prompt?: string;
  intro?: string;
  transition?: string;
};

type WireMcq = { q: string; options: string[]; why?: string };
type Wire = Omit<Pack, "mcq"> & { mcq?: Record<string, WireMcq[]> };

const str = (v: unknown, fallback: string) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 2000) : fallback);
const strs = (v: unknown, fallback: string[]) => (Array.isArray(v) && v.length === fallback.length ? fallback.map((f, i) => str(v[i], f)) : fallback);
function rec<T>(src: Record<string, T> | undefined, got: unknown, each: (orig: T, got: unknown) => T): Record<string, T> | undefined {
  if (!src) return undefined;
  const g = got && typeof got === "object" ? (got as Record<string, unknown>) : {};
  return Object.fromEntries(Object.entries(src).map(([k, v]) => [k, each(v, g[k])]));
}

/** Keeps the original shape: anything missing or malformed in the translation stays as it was. */
export function mergeTranslation(src: Pack, got: unknown): Pack {
  const g = (got && typeof got === "object" ? got : {}) as Wire;
  return {
    questions: rec(src.questions, g.questions, (o, t) => strs(t, o)),
    mcq: rec(src.mcq, g.mcq, (items, t) =>
      items.map((it, i) => {
        const w = (Array.isArray(t) ? t[i] : undefined) as WireMcq | undefined;
        return { ...it, q: str(w?.q, it.q), options: strs(w?.options, it.options), ...(it.why ? { why: str(w?.why, it.why) } : {}) };
      }),
    ),
    briefs: rec(src.briefs, g.briefs, (o, t) => str(t, o)),
    lines: src.lines
      ? {
          transition: rec(src.lines.transition, g.lines?.transition, (o, t) => str(t, o)) ?? {},
          closing: str(g.lines?.closing, src.lines.closing),
          ended: str(g.lines?.ended, src.lines.ended),
          ...(src.lines.welcome ? { welcome: str(g.lines?.welcome, src.lines.welcome) } : {}),
        }
      : undefined,
    prompt: src.prompt !== undefined ? str(g.prompt, src.prompt) : undefined,
    ...(src.intro !== undefined ? { intro: str(g.intro, src.intro) } : {}),
    transition: src.transition !== undefined ? str(g.transition, src.transition) : undefined,
  };
}

/** One call: translates everything in the pack into `lang`, keeping keys, order and counts. */
export async function translatePack(l: Loaded, pack: Pack, lang: string): Promise<Pack> {
  const target = langOf(lang);
  const wire: Wire = {
    ...pack,
    mcq: pack.mcq
      ? Object.fromEntries(Object.entries(pack.mcq).map(([k, items]) => [k, items.map(({ q, options, why }) => ({ q, options, ...(why ? { why } : {}) }))]))
      : undefined,
  };
  const res = await chat<Wire>({
    agent: "interviewer",
    purpose: "interviewer.translate",
    json: true,
    maxTokens: 7000,
    ctx: { orgId: l.job.org_id, sessionId: l.session.id },
    practice: l.session.kind === "practice",
    messages: [
      {
        role: "system",
        content: [
          `Translate a job interview's content into ${target.name} (${target.code}).`,
          "Natural, simple, spoken style, as a professional interviewer would say it. Keep names, technical terms, product names and numbers as they are when that is what people say.",
          "Return the same JSON with the same keys, the same number of items in every list, in the same order. Multiple-choice options stay in the same order.",
        ].join("\n"),
      },
      { role: "user", content: JSON.stringify(wire) },
    ],
    mock: () => wire,
  });
  return mergeTranslation(pack, res.data);
}
