import "server-only";
import { isEnglish, langOf } from "@/lib/languages";
import { chat } from "@/lib/ai/gateway";
import { db } from "@/lib/supabase/server";
import { band } from "@/lib/phases";
import { usageCtx, type Loaded } from "@/lib/interview/context";
import type { PhaseRun } from "@/lib/interview/types";
import type { Evaluation } from "./evaluator";
import type { Turn } from "./interviewer";

export type PhaseSummary = { position: number; name: string; kind: string; score: number | null; feedback: string; note?: string; status: string };
export type QuoteItem = { title: string; quote: string };
export type ReportDetails = { strengths: QuoteItem[]; gaps: QuoteItem[]; model_answer: { question: string; parts: { label: string; text: string }[] } | null };

type ProctorRow = { kind: string; detail: { duration_ms?: number } | null };

const STATUS_LABEL: Record<string, string> = { done: "Completed", timed_out: "Time ran out", pending: "Not reached", active: "Ended early" };

/** Writes the final report for a session (idempotent: upserts on session_id). */
export async function writeReport(l: Loaded, evals: Evaluation[], turns: Turn[]): Promise<{ id: string; overall: number }> {
  const runs = l.session.phase_state.phases;
  const byPos = new Map(evals.map((e) => [e.phase_position, e]));
  const phaseSummaries: PhaseSummary[] = l.phases.map((p) => {
    const run: PhaseRun | undefined = runs[String(p.position)];
    const e = byPos.get(p.position);
    const status = run?.ended_by === "ended" ? "active" : (run?.status ?? "pending");
    return {
      position: p.position,
      name: p.name,
      kind: p.kind,
      score: e ? e.score : null,
      feedback: e?.feedback ?? "This section was not reached.",
      note: p.kind === "mcq" && e ? e.feedback : run?.ended_by === "timeout" ? "Time ran out" : undefined,
      status: STATUS_LABEL[status] ?? status,
    };
  });
  const scored = l.phases.filter((p) => byPos.has(p.position));
  const weight = scored.reduce((n, p) => n + p.duration_sec, 0) || 1;
  const overall = Math.round(scored.reduce((n, p) => n + byPos.get(p.position)!.score * p.duration_sec, 0) / weight) || 0;
  const b = band(overall);

  const { data: ev } = await db().from("proctor_events").select("kind, detail").eq("session_id", l.session.id);
  const events = (ev ?? []) as ProctorRow[];
  const counts: Record<string, number> = {};
  let dropMs = 0;
  for (const e of events) {
    counts[e.kind] = (counts[e.kind] ?? 0) + 1;
    if (e.kind === "connection_drop") dropMs += Number(e.detail?.duration_ms ?? 0);
  }
  const flagged = Object.entries(counts)
    .filter(([k]) => k !== "connection_drop")
    .reduce((n, [, c]) => n + c, 0);
  const integrity = {
    proctored: l.session.kind === "live",
    verified_at: l.session.proctoring_verified_at,
    counts,
    flags: flagged,
    connection_drops: counts.connection_drop ?? 0,
    connection_drop_seconds: Math.round(dropMs / 1000),
    note:
      l.session.kind !== "live"
        ? "Practice session: not proctored."
        : flagged === 0
          ? "No integrity flags."
          : `${flagged} integrity flag${flagged === 1 ? "" : "s"} for a person to review. Flags never reject a candidate.`,
    connection_note: counts.connection_drop
      ? `${counts.connection_drop} connection drop${counts.connection_drop === 1 ? "" : "s"} (${Math.round(dropMs / 1000)} s). The timer was paused; drops are not counted against the candidate.`
      : null,
  };

  const candidateAnswers = turns.filter((t) => t.role === "candidate" && t.content !== "(skipped)");
  const mock = mockReport(l, phaseSummaries, evals, candidateAnswers, turns, overall);
  const res = await chat<typeof mock>({
    agent: "reporter",
    purpose: "reporter.final",
    practice: l.session.kind === "practice",
    ctx: usageCtx(l),
    json: true,
    maxTokens: 1400,
    messages: [
      {
        role: "system",
        content:
          "You write the final report of a structured job interview. Short, plain feedback. Explain every score. People make the hiring decision, never you. No levels, model names or technical words about AI.",
      },
      { role: "system", content: `Role: ${l.job.title} at ${l.org.name} (${l.job.domain}). Must-haves: ${l.job.must_haves.join("; ")}` },
      ...(isEnglish(l.session.language)
        ? []
        : [
            {
              role: "system" as const,
              content:
                l.session.kind === "practice"
                  ? `The interview was in ${langOf(l.session.language).name}, and this report is for the candidate only: write every text field in ${langOf(l.session.language).name}. Quotes stay in the candidate's words.`
                  : `The interview was in ${langOf(l.session.language).name}. Write the report in English. Quotes: the candidate's words, then an English translation in brackets. Language and accent never lower a score.`,
            },
          ]),
      {
        role: "user",
        content: `Overall score ${overall} (${b}).\nSections:\n${phaseSummaries.map((p) => `- ${p.name}: ${p.score ?? "not scored"}. ${p.feedback}`).join("\n")}\n\nEvidence:\n${evals.flatMap((e) => e.evidence.map((x) => `[${e.phase_position}] ${x.quote}`)).join("\n")}\n\nTranscript (last part):\n${turns
          .slice(-30)
          .map((t) => `${t.role}: ${t.content}`)
          .join(
            "\n",
          )}\n\nReturn JSON with keys: recommendation (one sentence for the employer), summary (one sentence for the candidate), phase_feedback ({"<position>":"one plain sentence"}), strengths ([{"title","quote"}] up to 3, quotes are the candidate's words), gaps ([{"title","quote"}] up to 3), next_steps (one or two sentences), model_answer ({"question","parts":[{"label":"Situation|Action|Result","text"}]}) for the weakest answered question.`,
      },
    ],
    mock: () => mock,
  });
  const d = { ...mock, ...(res.data ?? {}) };
  for (const ps of phaseSummaries) {
    const f = d.phase_feedback?.[String(ps.position)];
    if (typeof f === "string" && f && ps.score != null && ps.kind !== "mcq") ps.feedback = f;
  }
  const details: ReportDetails = {
    strengths: arr(d.strengths).slice(0, 3),
    gaps: arr(d.gaps).slice(0, 3),
    model_answer: d.model_answer && Array.isArray(d.model_answer.parts) ? d.model_answer : mock.model_answer,
  };
  const { data, error } = await db()
    .from("reports")
    .upsert(
      {
        session_id: l.session.id,
        overall_score: overall,
        band: b,
        recommendation: String(d.recommendation ?? mock.recommendation),
        summary: String(d.summary ?? mock.summary),
        phase_summaries: phaseSummaries,
        strengths: details.strengths.map((s) => s.title),
        risks: details.gaps.map((s) => s.title),
        next_steps: String(d.next_steps ?? mock.next_steps),
        integrity,
        details,
      },
      { onConflict: "session_id" },
    )
    .select("id")
    .single();
  if (error) throw error;
  return { id: (data as { id: string }).id, overall };
}

function arr(x: unknown): QuoteItem[] {
  return Array.isArray(x) ? x.filter((i) => i && typeof i.title === "string").map((i) => ({ title: String(i.title), quote: String(i.quote ?? "") })) : [];
}

function mockReport(l: Loaded, ps: PhaseSummary[], evals: Evaluation[], answers: Turn[], turns: Turn[], overall: number) {
  const b = band(overall);
  const scored = ps.filter((p) => p.score != null).sort((a, b2) => (b2.score ?? 0) - (a.score ?? 0));
  const top = scored.slice(0, 2);
  const low = [...scored]
    .reverse()
    .slice(0, 2)
    .filter((p) => (p.score ?? 0) < 80);
  const quoteFor = (pos: number) => {
    const e = evals.find((x) => x.phase_position === pos);
    const q = e?.evidence[0]?.quote;
    return q ? (q.startsWith('"') ? q : `"${q}"`) : (e?.feedback ?? "");
  };
  const strengths: QuoteItem[] = top.map((p) => ({
    title: p.kind === "mcq" ? `Solid knowledge in ${p.name.toLowerCase()}` : `Clear answers in ${p.name.toLowerCase()}`,
    quote: p.kind === "mcq" ? p.feedback : quoteFor(p.position),
  }));
  const gaps: QuoteItem[] = low.map((p) => ({
    title: p.kind === "mcq" ? `Review ${p.name.toLowerCase()} topics` : `More detail in ${p.name.toLowerCase()}`,
    quote: p.kind === "mcq" ? p.feedback : quoteFor(p.position),
  }));
  if (!strengths.length && answers.length) strengths.push({ title: "You completed the interview", quote: `"${answers[0].content.slice(0, 100)}"` });
  // Model answer for the weakest answered conversation question
  const weakest = [...scored].reverse().find((p) => p.kind !== "mcq");
  const qTurn = weakest ? [...turns].reverse().find((t) => t.role === "interviewer" && t.phase_position === weakest.position && t.content.includes("?")) : undefined;
  const question = qTurn
    ? qTurn.content.slice(qTurn.content.lastIndexOf(".", qTurn.content.indexOf("?")) + 1).trim()
    : `Tell me about a hard problem you solved as a ${l.job.title}.`;
  const term = (l.job.key_terms[0] ?? l.job.domain).toLowerCase();
  const sum: Record<string, string> = {
    Strong: "Clear, specific answers. You are well prepared for the real interview.",
    Good: "Good answers overall. Add numbers and results to the weaker sections.",
    Partial: "Some solid points. Use real examples with what you did and what happened.",
    Low: "A good first try. Practise short stories: the situation, what you did, and the result.",
  };
  return {
    recommendation:
      b === "Strong"
        ? "Strong evidence against the rubric. Worth a final interview."
        : b === "Good"
          ? "Good evidence in most sections. Probe the weaker areas in person."
          : b === "Partial"
            ? "Mixed evidence. Review the transcript before deciding."
            : "Limited evidence for this role so far.",
    summary: sum[b],
    phase_feedback: {} as Record<string, string>,
    strengths,
    gaps,
    next_steps: low.length
      ? `Practise ${low.map((p) => p.name.toLowerCase()).join(" and ")}. Prepare two real stories with numbers.`
      : "Keep your examples short and specific. You are ready.",
    model_answer: {
      question: question.replace(/^["\s]+/, ""),
      parts: [
        { label: "Situation", text: `Name the setting in one line: the team, the ${term} problem, and why it mattered.` },
        { label: "Action", text: "Say what you did yourself, step by step, and why you chose that path." },
        { label: "Result", text: "Give the outcome with a number, and what you changed afterwards." },
      ],
    } as ReportDetails["model_answer"],
  };
}
