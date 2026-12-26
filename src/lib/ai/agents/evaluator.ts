import "server-only";
import { isEnglish, langOf } from "@/lib/languages";
import { chat } from "@/lib/ai/gateway";
import { db } from "@/lib/supabase/server";
import { LEVEL_LABEL } from "@/lib/phases";
import { levelFor, usageCtx, type Loaded, type PhaseRow } from "@/lib/interview/context";
import { mockScore } from "@/lib/interview/mocks";
import type { PhaseRun } from "@/lib/interview/types";
import type { Turn } from "./interviewer";

export type Evaluation = {
  phase_position: number;
  score: number;
  rubric_level: number | null;
  evidence: { quote: string; note?: string }[];
  feedback: string;
  correct?: number;
  total?: number;
};

/** Scores one phase 0–100 against its rubric, with evidence. Upserts into evaluations. */
export async function evaluatePhase(l: Loaded, phase: PhaseRow, run: PhaseRun | undefined, turns: Turn[]): Promise<Evaluation> {
  const ev = await score(l, phase, run, turns);
  await db()
    .from("evaluations")
    .upsert(
      { session_id: l.session.id, phase_position: phase.position, score: ev.score, rubric_level: ev.rubric_level, evidence: ev.evidence, feedback: ev.feedback },
      { onConflict: "session_id,phase_position" },
    );
  return ev;
}

async function score(l: Loaded, phase: PhaseRow, run: PhaseRun | undefined, turns: Turn[]): Promise<Evaluation> {
  if (phase.kind === "mcq") {
    const items = run?.mcq ?? [];
    const ans = run?.mcq_answers ?? [];
    const total = items.length || phase.question_count;
    const correct = items.reduce((n, it, i) => n + (ans[i] === it.answer ? 1 : 0), 0);
    const s = total ? Math.round((correct / total) * 100) : 0;
    const wrong = items
      .map((it, i) => ({ it, a: ans[i] }))
      .filter((x) => x.a !== x.it.answer)
      .slice(0, 2);
    return {
      phase_position: phase.position,
      score: s,
      rubric_level: s >= 85 ? 4 : s >= 65 ? 3 : s >= 45 ? 2 : 1,
      evidence: wrong.map((w) => ({ quote: w.it.q, note: w.a == null ? "Not answered" : `Correct answer: ${w.it.options[w.it.answer]}` })),
      feedback: `${correct} of ${total} correct`,
      correct,
      total,
    };
  }
  const mine = turns.filter((t) => t.phase_position === phase.position && t.role !== "system");
  const answers = mine.filter((t) => t.role === "candidate").map((t) => t.content);
  const skipped = answers.filter((a) => a === "(skipped)").length;
  const real = answers.filter((a) => a !== "(skipped)");
  const m = mockScore({
    answers: real,
    job: { title: l.job.title, domain: l.job.domain, key_terms: l.job.key_terms, must_haves: l.job.must_haves, must_verify: l.job.must_verify, persona: l.job.persona },
    skipped,
  });
  if (!real.length) return { phase_position: phase.position, score: m.score, rubric_level: m.level, evidence: [], feedback: m.feedback };

  const res = await chat<{ score: number; rubric_level: number; evidence: { quote: string; note?: string }[]; feedback: string }>({
    agent: "evaluator",
    purpose: "evaluator.phase",
    practice: l.session.kind === "practice",
    ctx: usageCtx(l),
    json: true,
    maxTokens: 600,
    messages: [
      {
        role: "system",
        content:
          "You score one section of a job interview strictly against its rubric. Quote the candidate's own words as evidence. Do not guess beyond what was said. Feedback is one or two plain sentences to the candidate, with no scores or levels.",
      },
      { role: "system", content: `Role: ${l.job.title} (${l.job.domain}). Key terms: ${l.job.key_terms.join(", ")}` },
      ...(isEnglish(l.session.language)
        ? []
        : [
            {
              role: "system" as const,
              content: `The interview was in ${langOf(l.session.language).name}; answers may be in that language, in English or mixed. Score the content exactly as you would in English: language and accent never lower a score. Evidence quotes: the candidate's words, then an English translation in brackets. Notes in English. Feedback in ${l.session.kind === "practice" ? langOf(l.session.language).name : "English"}.`,
            },
          ]),
      {
        role: "system",
        content: `Section: ${phase.name}. Competency: ${phase.competency}. Expected difficulty: ${LEVEL_LABEL[levelFor(l, phase)]}.\nRubric (1–4):\n${phase.rubric.map((r) => `${r.score} ${r.label}: ${r.descriptor}`).join("\n")}`,
      },
      {
        role: "user",
        content: `Transcript:\n${mine.map((t) => `${t.role === "interviewer" ? "Interviewer" : "Candidate"}: ${t.content}`).join("\n")}\n\nReturn JSON: {"score":0-100,"rubric_level":1-4,"evidence":[{"quote":"...","note":"..."}],"feedback":"..."}`,
      },
    ],
    mock: () => ({ score: m.score, rubric_level: m.level, evidence: m.evidence.map((q) => ({ quote: q })), feedback: m.feedback }),
  });
  const d = res.data;
  const s = Math.max(0, Math.min(100, Math.round(Number(d?.score ?? m.score))));
  return {
    phase_position: phase.position,
    score: Number.isFinite(s) ? s : m.score,
    rubric_level: Math.max(1, Math.min(4, Math.round(Number(d?.rubric_level ?? m.level)))) || m.level,
    evidence: Array.isArray(d?.evidence) ? d!.evidence.filter((e) => e && typeof e.quote === "string").slice(0, 4) : m.evidence.map((q) => ({ quote: q })),
    feedback: typeof d?.feedback === "string" && d.feedback ? d.feedback : m.feedback,
  };
}
