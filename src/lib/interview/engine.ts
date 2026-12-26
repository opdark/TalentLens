import "server-only";
import { after } from "next/server";
import { db } from "@/lib/supabase/server";
import { HttpError } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { emit } from "@/lib/automation";
import { decideNext, generateMcqs, nextUtterance, planQuestions, summarize, type Turn } from "@/lib/ai/agents/interviewer";
import { evaluatePhase, type Evaluation } from "@/lib/ai/agents/evaluator";
import { writeReport } from "@/lib/ai/agents/reporter";
import { scenarioFor } from "@/lib/ai/agents/scenario";
import { loadSession, type Loaded, type PhaseRow } from "./context";
import { mockClosing, mockTransitionLine } from "./mocks";
import type { ClientPrompt, PhaseRun, PhaseState, Prep, SessionView } from "./types";
import { englishLines, sessionLang, sessionLanguages, translatePack, welcomeLine, type Pack } from "./language";
import { DEFAULT_LANG, isEnglish } from "@/lib/languages";

/** Answers that arrive this long after the phase clock ran out are still accepted. */
const GRACE_MS = 8000;
/** A gap between heartbeats longer than this counts as a connection drop (tab closed, offline). */
const DROP_MS = 30000;
/** Most connection-drop time credited back per phase; beyond it the clock keeps running (the drop is still logged). */
const MAX_PAUSE_MS = 180_000;

/** Credits up to `ms` back to the phase clock within the per-phase cap. Returns what was credited. */
function creditPause(run: PhaseRun, ms: number, now: number): number {
  if (!run.running_since) return 0;
  const room = Math.max(0, MAX_PAUSE_MS - (run.paused_ms ?? 0));
  const credit = Math.max(0, Math.min(ms, now - Date.parse(run.running_since), room));
  if (credit > 0) {
    run.running_since = iso(Math.min(now, Date.parse(run.running_since) + credit));
    run.paused_ms = (run.paused_ms ?? 0) + credit;
  }
  return credit;
}

export class ConflictError extends HttpError {
  constructor(message = "The interview moved on. Refreshing.") {
    super(409, message);
  }
}

const iso = (t = Date.now()) => new Date(t).toISOString();
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

export function usedMs(run: PhaseRun | undefined, at = Date.now()): number {
  if (!run) return 0;
  return run.used_ms + (run.running_since ? Math.max(0, at - Date.parse(run.running_since)) : 0);
}

function stop(run: PhaseRun, at = Date.now()) {
  run.used_ms = usedMs(run, at);
  run.running_since = null;
}

/* ---------- persistence ---------- */

type Patch = { status?: Loaded["session"]["status"]; current_phase?: number; started_at?: string; ended_at?: string; language?: string };

/** Writes the new state if nobody else changed it since it was read (optimistic lock on phase_state.v). */
async function commit(l: Loaded, state: PhaseState, patch: Patch = {}) {
  const prev = l.session.phase_state.v ?? 0;
  state.v = prev + 1;
  const q = db()
    .from("interview_sessions")
    .update({ phase_state: state as never, ...patch })
    .eq("id", l.session.id);
  // v is written from 1 upwards; a session that was never started has no v yet.
  const { data, error } = await (prev > 0 ? q.eq("phase_state->>v", String(prev)) : q.or("phase_state->>v.is.null,phase_state->>v.eq.0")).select("id");
  if (error) throw error;
  if (!data?.length) throw new ConflictError();
  l.session.phase_state = state;
  Object.assign(l.session, patch);
}

export async function getTurns(sessionId: string): Promise<(Turn & { id: number })[]> {
  const { data } = await db().from("session_turns").select("id, role, content, phase_position").eq("session_id", sessionId).order("id");
  return (data ?? []) as (Turn & { id: number })[];
}

async function addTurn(l: Loaded, phase: number, role: Turn["role"], content: string, meta: Record<string, unknown> = {}) {
  await db()
    .from("session_turns")
    .insert({ session_id: l.session.id, phase_position: phase, role, content, meta: meta as never });
}

async function summaryText(sessionId: string): Promise<string> {
  const { data } = await db().from("session_summaries").select("phase_position, summary").eq("session_id", sessionId).order("phase_position");
  return ((data ?? []) as { summary: string }[]).map((r) => r.summary).join("\n");
}

async function proctor(sessionId: string, kind: string, detail: Record<string, unknown>) {
  await db()
    .from("proctor_events")
    .insert({ session_id: sessionId, kind, detail: detail as never });
}

/* ---------- view ---------- */

export async function viewOf(l: Loaded): Promise<SessionView> {
  const [turns, settings] = await Promise.all([getTurns(l.session.id), getSettings()]);
  const st = l.session.phase_state;
  const now = Date.now();
  const phases = l.phases.map((p) => {
    const run = st.phases[String(p.position)];
    return {
      position: p.position,
      name: p.name,
      kind: p.kind,
      duration_sec: p.duration_sec,
      status: run?.status ?? "pending",
      used_ms: usedMs(run, now),
      running: !!run?.running_since,
    };
  });
  const cur = l.phases.find((p) => p.position === l.session.current_phase);
  const run = cur ? st.phases[String(cur.position)] : undefined;
  let prompt: ClientPrompt = { type: "none" };
  if (cur && run?.status === "active" && !st.transition) {
    if (cur.kind === "mcq" && run.mcq && run.mcq_i != null && run.mcq[run.mcq_i]) {
      const it = run.mcq[run.mcq_i];
      prompt = { type: "mcq", index: run.mcq_i, total: run.mcq.length, question: it.q, options: it.options, ...(run.intro && run.mcq_i === 0 ? { intro: run.intro } : {}) };
    } else if (cur.kind === "video" && run.stage === "video") {
      prompt = { type: "video", url: cur.video_url, brief: run.brief ?? "", questions: cur.question_count };
    } else if (run.prompt) {
      prompt = {
        type: "question",
        text: run.prompt,
        q: run.q,
        qTotal: cur.question_count,
        followUp: run.f,
        followUpTotal: cur.follow_ups,
        ...(run.intro && run.answered === 0 ? { intro: run.intro } : {}),
      };
    }
  }
  let transition: SessionView["transition"] = null;
  if (st.transition) {
    const from = l.phases.find((p) => p.position === st.transition!.from);
    const idx = l.phases.findIndex((p) => p.position === st.transition!.from) + 1;
    const nxt = l.phases[idx];
    transition = {
      ...st.transition,
      fromName: from?.name ?? "",
      nextName: nxt?.name ?? null,
      nextKind: nxt?.kind ?? null,
      nextIndex: idx + 1,
      total: l.phases.length,
      nextQuestions: nxt?.question_count ?? 0,
      nextMinutes: Math.max(1, Math.round((nxt?.duration_sec ?? 60) / 60)),
    };
  }
  const lastInterviewer = [...turns].reverse().find((t) => t.role === "interviewer");
  return {
    id: l.session.id,
    kind: l.session.kind,
    status: l.session.status,
    jobTitle: l.job.title,
    orgName: l.org.name,
    candidateName: l.candidate.name,
    current: l.session.current_phase,
    phases,
    transition,
    prompt,
    turns: turns.filter((t) => t.role !== "system").map((t) => ({ id: t.id, role: t.role as "interviewer" | "candidate", content: t.content, phase: t.phase_position })),
    serverNow: now,
    proctoringVerified: !!l.session.proctoring_verified_at,
    pauseSeconds: settings.phase_pause_seconds,
    prep: st.prep?.status ?? "none",
    closing: l.session.status === "completed" ? (lastInterviewer?.content ?? null) : null,
    language: sessionLang(l),
    languages: await sessionLanguages(l),
  };
}

/* ---------- phase lifecycle ---------- */

async function beginPhase(l: Loaded, st: PhaseState, p: PhaseRow, first: boolean) {
  const existing = st.phases[String(p.position)];
  if (existing && existing.status !== "pending") throw new ConflictError("That section is closed.");
  const run: PhaseRun = { status: "active", started_at: iso(), used_ms: 0, running_since: iso(), q: 0, f: 0, answered: 0 };
  const turns = await getTurns(l.session.id);
  const summary = await summaryText(l.session.id);
  const prep = st.prep?.status === "ready" ? st.prep : null;
  const key = String(p.position);
  // The welcome comes before the very first question (in the session language when prepared).
  if (first && p.kind !== "video") run.intro = prep?.lines?.welcome ?? welcomeLine(l);
  const intro = run.intro ? `${run.intro}\n\n` : "";
  if (p.kind === "mcq") {
    run.mcq = prep?.mcq[key]?.length ? prep.mcq[key] : await generateMcqs(l, p);
    run.mcq_i = 0;
    run.mcq_answers = [];
    await addTurn(l, p.position, "interviewer", `${intro}Question 1 of ${run.mcq.length}. ${run.mcq[0].q}`, { mcq: 0 });
  } else if (p.kind === "video") {
    run.stage = "video";
    run.brief = prep?.briefs[key] || (await scenarioFor(l, p));
    await addTurn(l, p.position, "system", "Scenario shown", {});
  } else {
    run.prompt = prep?.questions[key]?.[0] ?? (await nextUtterance({ l, phase: p, mode: "open", q: 0, turns, summary, first }));
    await addTurn(l, p.position, "interviewer", `${intro}${run.prompt}`, { q: 0, f: 0 });
  }
  // The clock starts once the first question is ready.
  run.running_since = iso();
  st.phases[String(p.position)] = run;
}

/** Closes a phase. Returns true when the whole interview is over. */
function closePhase(l: Loaded, st: PhaseState, p: PhaseRow, how: "complete" | "timeout", pauseSeconds: number): boolean {
  const run = st.phases[String(p.position)];
  stop(run);
  run.status = how === "timeout" ? "timed_out" : "done";
  run.ended_at = iso();
  run.ended_by = how;
  const idx = l.phases.findIndex((x) => x.position === p.position);
  const nxt = l.phases[idx + 1];
  scheduleEvaluation(l, p, clone(run));
  if (!nxt) {
    st.transition = null;
    return true;
  }
  st.transition = {
    from: p.position,
    kind: how === "timeout" ? "timeout" : "done",
    until: iso(Date.now() + pauseSeconds * 1000),
    line: st.prep?.lines?.transition[String(nxt.position)] ?? mockTransitionLine({ firstName: l.candidate.firstName, nextName: nxt.name, nextKind: nxt.kind }),
  };
  return false;
}

function scheduleEvaluation(l: Loaded, p: PhaseRow, run: PhaseRun) {
  after(async () => {
    try {
      await evaluatePhase(l, p, run, await getTurns(l.session.id));
    } catch (e) {
      console.error("evaluatePhase failed", e);
    }
  });
}

function maybeSummarize(l: Loaded, st: PhaseState, p: PhaseRow) {
  st.turns_since_summary = (st.turns_since_summary ?? 0) + 1;
  if (st.turns_since_summary < 4) return;
  st.turns_since_summary = 0;
  after(async () => {
    try {
      const { data } = await db().from("session_summaries").select("summary").eq("session_id", l.session.id).eq("phase_position", p.position).maybeSingle();
      const turns = (await getTurns(l.session.id)).filter((t) => t.phase_position === p.position).slice(-8);
      const text = await summarize(l, p, (data as { summary: string } | null)?.summary ?? "", turns);
      await db().from("session_summaries").upsert({ session_id: l.session.id, phase_position: p.position, summary: text, updated_at: iso() });
    } catch (e) {
      console.error("summary failed", e);
    }
  });
}

async function finish(l: Loaded, st: PhaseState, how: "complete" | "ended") {
  for (const p of l.phases) {
    const run = st.phases[String(p.position)];
    if (run?.status === "active") {
      stop(run);
      run.status = "done";
      run.ended_at = iso();
      run.ended_by = "ended";
      scheduleEvaluation(l, p, clone(run));
    }
  }
  st.transition = null;
  const last = l.phases[l.phases.length - 1];
  await addTurn(
    l,
    last?.position ?? 0,
    "interviewer",
    how === "ended"
      ? (st.prep?.lines?.ended ?? `Thank you, ${l.candidate.firstName}. The interview has ended. Your answers so far are saved.`)
      : (st.prep?.lines?.closing ?? mockClosing(l.candidate.firstName)),
    { closing: true },
  );
  await commit(l, st, { status: "completed", ended_at: iso() });
  after(() => completeSession(l.session.id));
}

/** Evaluates any unscored phases, writes the report and fires interview.completed. Safe to call twice. */
export async function completeSession(sessionId: string) {
  const l = await loadSession(sessionId);
  if (!l) return;
  try {
    const turns = await getTurns(sessionId);
    const { data } = await db().from("evaluations").select("phase_position, score, rubric_level, evidence, feedback").eq("session_id", sessionId);
    const have = new Map(((data ?? []) as Evaluation[]).map((e) => [e.phase_position, e]));
    const evals: Evaluation[] = [];
    for (const p of l.phases) {
      const run = l.session.phase_state.phases[String(p.position)];
      if (!run || run.status === "pending") continue;
      evals.push(have.get(p.position) ?? (await evaluatePhase(l, p, run, turns)));
    }
    const rep = await writeReport(l, evals, turns);
    if (l.session.kind === "live" && l.session.application_id) {
      await db().from("applications").update({ status: "interviewed" }).eq("id", l.session.application_id).in("status", ["shortlisted", "invited"]);
    }
    await emit(
      "interview.completed",
      {
        session_id: sessionId,
        kind: l.session.kind,
        job_id: l.job.id,
        job_title: l.job.title,
        candidate_id: l.candidate.id,
        application_id: l.session.application_id,
        report_id: rep.id,
        overall_score: rep.overall,
      },
      { orgId: l.session.kind === "live" || l.session.sponsored ? l.job.org_id : null },
    );
  } catch (e) {
    console.error("completeSession failed", e);
  }
}

/* ---------- timers ---------- */

/**
 * Brings server state up to date: credits long heartbeat gaps (connection drops) and times out
 * the active phase when its clock has run out. Call at the start of every request.
 */
export async function sync(l: Loaded, opts: { heartbeat?: boolean } = {}): Promise<void> {
  if (l.session.status !== "in_progress") return;
  const st = clone(l.session.phase_state);
  const now = Date.now();
  let changed = false;
  const cur = l.phases.find((p) => p.position === l.session.current_phase);
  const run = cur ? st.phases[String(cur.position)] : undefined;
  const hb = st.heartbeat_at ? Date.parse(st.heartbeat_at) : now;
  if (run?.running_since && now - hb > DROP_MS) {
    const gap = now - hb;
    creditPause(run, gap, now);
    after(() => proctor(l.session.id, "connection_drop", { duration_ms: gap, source: "heartbeat" }));
    changed = true;
  }
  // A credited gap is used up: move the heartbeat on so the same gap can't be credited again.
  if (opts.heartbeat !== false || changed) st.heartbeat_at = iso(now);
  let over = false;
  if (cur && run?.status === "active" && usedMs(run, now) >= cur.duration_sec * 1000 + GRACE_MS) {
    const s = await getSettings();
    over = closePhase(l, st, cur, "timeout", s.phase_pause_seconds);
    changed = true;
  }
  if (!changed) {
    // Heartbeat only: write without bumping the version so in-flight actions are not rejected.
    if (opts.heartbeat === false || !st.v) return;
    await db()
      .from("interview_sessions")
      .update({ phase_state: st as never })
      .eq("id", l.session.id)
      .eq("phase_state->>v", String(st.v));
    l.session.phase_state = st;
    return;
  }
  if (over) return finish(l, st, "complete");
  try {
    await commit(l, st);
  } catch (e) {
    if (!(e instanceof ConflictError)) throw e;
    const fresh = await loadSession(l.session.id);
    if (fresh) Object.assign(l, fresh);
  }
}

/* ---------- actions ---------- */

function activePhase(l: Loaded, position: number): { p: PhaseRow; run: PhaseRun; st: PhaseState } {
  if (l.session.status !== "in_progress") throw new ConflictError("The interview is not running.");
  const st = clone(l.session.phase_state);
  if (st.transition) throw new ConflictError("That section is closed.");
  if (position !== l.session.current_phase) throw new ConflictError("That section is closed.");
  const p = l.phases.find((x) => x.position === position);
  const run = st.phases[String(position)];
  if (!p || !run || run.status !== "active") throw new ConflictError("That section is closed.");
  return { p, run, st };
}

/** A preparation still "running" after this long is assumed dead and may be redone. */
const PREP_STALE_MS = 150_000;

/** Questions, MCQs and scenarios for the whole interview, in parallel (scenarios first: video questions use them). */
async function buildPrep(l: Loaded, startedAt: string): Promise<Prep> {
  const briefsP = Promise.all(l.phases.filter((p) => p.kind === "video").map(async (p) => [String(p.position), await scenarioFor(l, p)] as const)).then(Object.fromEntries);
  const mcqP = Promise.all(l.phases.filter((p) => p.kind === "mcq").map(async (p) => [String(p.position), await generateMcqs(l, p)] as const)).then(Object.fromEntries);
  const questionsP = briefsP.then((b: Record<string, string>) => planQuestions(l, b));
  const [briefs, mcq, questions] = await Promise.all([briefsP, mcqP, questionsP]);
  const lang = sessionLang(l);
  const prep: Prep = { status: "ready", started_at: startedAt, done_at: iso(), questions, mcq, briefs, lang };
  // Questions and MCQs are written in the session language; the shared scenarios and fixed lines are English.
  if (!isEnglish(lang)) {
    const t = await translatePack(l, { briefs, lines: englishLines(l) }, lang);
    prep.briefs = t.briefs ?? briefs;
    prep.lines = t.lines;
  }
  return prep;
}

/** Translates what's prepared (and what's on screen now) into `lang`. Back to English drops the fixed lines (templates are English). */
async function translateState(l: Loaded, st: PhaseState, lang: string): Promise<void> {
  const run = st.phases[String(l.session.current_phase)];
  const pack: Pack = {};
  if (st.prep?.status === "ready") {
    pack.questions = st.prep.questions;
    pack.mcq = st.prep.mcq;
    pack.briefs = st.prep.briefs;
    if (!isEnglish(lang)) pack.lines = st.prep.lines ?? englishLines(l);
  }
  if (run?.status === "active") {
    if (run.prompt) pack.prompt = run.prompt;
    if (run.intro) pack.intro = run.intro;
    if (run.mcq?.length) pack.mcq = { ...pack.mcq, __run: run.mcq };
    if (run.brief) pack.briefs = { ...pack.briefs, __run: run.brief };
  }
  if (st.transition) pack.transition = st.transition.line;
  if (!Object.keys(pack).length) return;
  const t = await translatePack(l, pack, lang);
  if (st.prep?.status === "ready") {
    const { __run: _m, ...mcq } = t.mcq ?? {};
    const { __run: _b, ...briefs } = t.briefs ?? {};
    void _m;
    void _b;
    st.prep = { ...st.prep, questions: t.questions ?? st.prep.questions, mcq, briefs, lang, lines: isEnglish(lang) ? undefined : t.lines };
  }
  if (run?.status === "active") {
    if (t.prompt) run.prompt = t.prompt;
    if (t.intro) run.intro = t.intro;
    if (t.mcq?.__run) run.mcq = t.mcq.__run;
    if (t.briefs?.__run) run.brief = t.briefs.__run;
  }
  if (st.transition && t.transition) st.transition.line = t.transition;
}

/**
 * The candidate picks or switches the interview language (room check or during the interview).
 * Saves it, then translates what's prepared and what's on screen in one call.
 */
export async function setLanguage(l: Loaded, code: string): Promise<void> {
  if (l.session.status === "completed" || l.session.status === "abandoned") throw new ConflictError("This interview has finished.");
  const allowed = await sessionLanguages(l);
  if (code !== DEFAULT_LANG && !allowed.includes(code)) throw new HttpError(400, "That language isn't available for this interview.");
  if (code === sessionLang(l)) return;
  const st = clone(l.session.phase_state);
  l.session.language = code; // so translation and later calls use it
  if (st.prep?.status === "ready" || st.phases[String(l.session.current_phase)]?.status === "active" || st.transition) await translateState(l, st, code);
  await commit(l, st, { language: code });
}

/** After preparing: if the language changed while it ran, bring the prepared content into the current language. */
async function ensurePrepLanguage(l: Loaded): Promise<void> {
  const prep = l.session.phase_state.prep;
  if (prep?.status !== "ready" || (prep.lang ?? DEFAULT_LANG) === sessionLang(l)) return;
  const st = clone(l.session.phase_state);
  await translateState(l, st, sessionLang(l));
  await commit(l, st);
}

/**
 * Prepares the interview before it starts (called when the room check opens and again from the
 * room). Idempotent: returns at once when ready, or while another request is preparing (callers
 * poll the state). On failure the preparation is cleared, and phases fall back to live generation.
 */
export async function prepare(l: Loaded): Promise<void> {
  if (l.session.status !== "ready") return;
  const cur = l.session.phase_state.prep;
  if (cur?.status === "ready") return;
  if (cur?.status === "running" && Date.now() - Date.parse(cur.started_at) < PREP_STALE_MS) return;
  if (!l.phases.length) throw new HttpError(400, "This interview has no sections yet.");
  const st = clone(l.session.phase_state);
  const startedAt = iso();
  st.prep = { status: "running", started_at: startedAt, questions: {}, mcq: {}, briefs: {} };
  try {
    await commit(l, st); // claims the work; a concurrent caller gets a conflict
  } catch (e) {
    if (e instanceof ConflictError) return;
    throw e;
  }
  let prep: Prep | null = null;
  try {
    prep = await buildPrep(l, startedAt);
  } catch (e) {
    console.error("prepare failed", e);
  }
  // Write onto the latest state (the candidate may have pressed Begin meanwhile).
  for (let i = 0; i < 3; i++) {
    const fresh = await loadSession(l.session.id);
    if (!fresh) return;
    const nst = clone(fresh.session.phase_state);
    if (nst.prep?.started_at !== startedAt) return; // someone else took over
    if (prep) nst.prep = prep;
    else delete nst.prep;
    try {
      await commit(fresh, nst);
      Object.assign(l, fresh);
      return;
    } catch (e) {
      if (!(e instanceof ConflictError)) throw e;
    }
  }
}

export async function start(l: Loaded) {
  if (l.session.status === "completed" || l.session.status === "abandoned") throw new ConflictError("This interview has finished.");
  if (l.session.status === "in_progress") return;
  if (l.session.kind === "live" && !l.session.proctoring_verified_at) throw new HttpError(403, "Please finish the room check first.");
  const first = l.phases[0];
  if (!first) throw new HttpError(400, "This interview has no sections yet.");
  // Normally prepared during the room check; if not, prepare now (or fall back to live questions).
  if (l.session.phase_state.prep?.status !== "ready") {
    await prepare(l).catch((e) => console.error("prepare at start failed", e));
    const fresh = await loadSession(l.session.id);
    if (fresh) Object.assign(l, fresh);
  }
  await ensurePrepLanguage(l).catch((e) => console.error("prep language failed", e));
  const st = clone(l.session.phase_state);
  st.phases = {};
  st.transition = null;
  st.heartbeat_at = iso();
  await beginPhase(l, st, first, true);
  await commit(l, st, { status: "in_progress", started_at: iso(), current_phase: first.position });
}

export async function answer(l: Loaded, o: { position: number; text: string; skip?: boolean }) {
  const { p, run, st } = activePhase(l, o.position);
  if (p.kind === "mcq" || (p.kind === "video" && run.stage === "video")) throw new ConflictError();
  const text = o.skip ? "(skipped)" : o.text.trim().slice(0, 4000);
  if (!text) throw new HttpError(400, "Say or type an answer first.");
  const now = Date.now();
  const timedOut = usedMs(run, now) >= p.duration_sec * 1000;
  if (usedMs(run, now) >= p.duration_sec * 1000 + GRACE_MS) {
    await sync(l);
    throw new ConflictError("Time is up for this section.");
  }
  await addTurn(l, p.position, "candidate", text, { q: run.q, f: run.f, skipped: !!o.skip });
  run.answered += 1;
  maybeSummarize(l, st, p);
  const s = await getSettings();
  const secondsLeft = (p.duration_sec * 1000 - usedMs(run, now)) / 1000;
  const canFollow = !o.skip && run.f < p.follow_ups;
  const moreMain = run.q + 1 < p.question_count;
  // No time for another full answer, or nothing left to ask: close without asking the model.
  if (timedOut || secondsLeft < 40 || (!canFollow && !moreMain)) {
    const over = closePhase(l, st, p, timedOut ? "timeout" : "complete", s.phase_pause_seconds);
    if (over) return finish(l, st, "complete");
    return commit(l, st);
  }
  const turns = await getTurns(l.session.id);
  const summary = await summaryText(l.session.id);
  const pool = st.prep?.questions?.[String(p.position)] ?? [];
  const d = await decideNext({
    l,
    phase: p,
    turns,
    summary,
    lastAnswer: text,
    asked: run.q + 1,
    followUps: run.f,
    remaining: pool.slice(run.q + 1),
    secondsLeft,
    brief: run.brief,
    canFollow,
    moreMain,
  });
  if (d.action === "end") {
    // The expert has enough evidence for this section: move on and save the time.
    const over = closePhase(l, st, p, "complete", s.phase_pause_seconds);
    if (over) return finish(l, st, "complete");
    return commit(l, st);
  }
  if (d.action === "follow_up") run.f += 1;
  else {
    run.q += 1;
    run.f = 0;
  }
  run.prompt = d.say;
  await commit(l, st);
  await addTurn(l, p.position, "interviewer", run.prompt, { q: run.q, f: run.f });
}

export async function mcqAnswer(l: Loaded, o: { position: number; index: number; choice: number | null }) {
  const { p, run, st } = activePhase(l, o.position);
  if (p.kind !== "mcq" || !run.mcq) throw new ConflictError();
  if (o.index !== run.mcq_i) throw new ConflictError("That question is closed.");
  const it = run.mcq[o.index];
  const choice = o.choice != null && o.choice >= 0 && o.choice < it.options.length ? o.choice : null;
  const now = Date.now();
  if (usedMs(run, now) >= p.duration_sec * 1000 + GRACE_MS) {
    await sync(l);
    throw new ConflictError("Time is up for this section.");
  }
  const answers = run.mcq_answers ?? [];
  answers[o.index] = choice;
  run.mcq_answers = answers;
  run.mcq_i = o.index + 1;
  run.answered += 1;
  await addTurn(l, p.position, "candidate", choice == null ? "(skipped)" : `${"ABCDEFGH"[choice]}. ${it.options[choice]}`, { mcq: o.index, choice });
  const s = await getSettings();
  if (run.mcq_i >= run.mcq.length || usedMs(run, now) >= p.duration_sec * 1000) {
    const over = closePhase(l, st, p, run.mcq_i >= run.mcq.length ? "complete" : "timeout", s.phase_pause_seconds);
    if (over) return finish(l, st, "complete");
    return commit(l, st);
  }
  await commit(l, st);
  await addTurn(l, p.position, "interviewer", `Question ${run.mcq_i + 1} of ${run.mcq.length}. ${run.mcq[run.mcq_i].q}`, { mcq: run.mcq_i });
}

export async function videoDone(l: Loaded, position: number) {
  const { p, run, st } = activePhase(l, position);
  if (p.kind !== "video" || run.stage !== "video") return;
  run.stage = "questions";
  const turns = await getTurns(l.session.id);
  const planned = st.prep?.status === "ready" ? st.prep.questions[String(p.position)]?.[0] : undefined;
  run.prompt = planned ?? (await nextUtterance({ l, phase: p, mode: "open", q: 0, turns, summary: await summaryText(l.session.id), brief: run.brief }));
  await commit(l, st);
  await addTurn(l, p.position, "interviewer", run.prompt, { q: 0, f: 0 });
}

/** Starts the next phase after a transition ("Start now" or the countdown ending). */
export async function nextPhase(l: Loaded, from: number) {
  if (l.session.status !== "in_progress") throw new ConflictError();
  const st = clone(l.session.phase_state);
  if (!st.transition || st.transition.from !== from) return; // already moved on
  const idx = l.phases.findIndex((p) => p.position === from);
  const nxt = l.phases[idx + 1];
  if (!nxt) return finish(l, st, "complete");
  await beginPhase(l, st, nxt, false);
  st.transition = null;
  await commit(l, st, { current_phase: nxt.position });
}

export async function endInterview(l: Loaded) {
  if (l.session.status === "completed") return;
  if (l.session.status === "ready") {
    await db().from("interview_sessions").update({ status: "abandoned", ended_at: iso() }).eq("id", l.session.id);
    return;
  }
  await finish(l, clone(l.session.phase_state), "ended");
}

/** The browser was offline for offlineMs: pause the clock for that long and note the drop. */
export async function resume(l: Loaded, offlineMs: number) {
  if (l.session.status !== "in_progress") return;
  const st = clone(l.session.phase_state);
  const now = Date.now();
  const hb = st.heartbeat_at ? Date.parse(st.heartbeat_at) : now;
  // Never credit more than the time since the last heartbeat, so repeated calls can't stretch the clock.
  const gap = Math.max(0, Math.min(offlineMs, now - hb, 30 * 60 * 1000));
  if (gap < 2000) return;
  const run = st.phases[String(l.session.current_phase)];
  if (run) creditPause(run, gap, now);
  st.heartbeat_at = iso(now);
  await proctor(l.session.id, "connection_drop", { duration_ms: gap, source: "client" });
  await commit(l, st);
}

const PROCTOR_KINDS = new Set(["no_face", "multiple_faces", "out_of_focus", "tab_hidden", "external_monitor", "fullscreen_exit", "window_blur", "looking_away", "paste"]);

export async function recordProctor(l: Loaded, kind: string, detail: Record<string, unknown>) {
  if (l.session.kind !== "live") return;
  if (!PROCTOR_KINDS.has(kind)) throw new HttpError(400, "Unknown event");
  const safe: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(detail).slice(0, 8)) if (["number", "string", "boolean"].includes(typeof v)) safe[k] = typeof v === "string" ? v.slice(0, 80) : v;
  await proctor(l.session.id, kind, { ...safe, phase: l.session.current_phase });
}
