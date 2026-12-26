// Shared interview types (server engine + client room). No server-only imports here.

export type PhaseKind = "conversation" | "mcq" | "video";
export type PhaseStatus = "pending" | "active" | "done" | "timed_out";

/** A multiple-choice item as stored on the server (the answer never leaves the server). */
export type McqItem = { q: string; options: string[]; answer: number; why?: string };

/** Per-phase run state, stored in interview_sessions.phase_state.phases[position]. */
export type PhaseRun = {
  status: PhaseStatus;
  started_at?: string;
  ended_at?: string;
  ended_by?: "complete" | "timeout" | "ended";
  /** Time used before the current running stretch (ms). */
  used_ms: number;
  /** When the clock last started running; null while paused or not active. */
  running_since: string | null;
  /** Main question index and follow-ups asked on it (conversation + video questions). */
  q: number;
  f: number;
  /** The interviewer's current question (what the candidate is answering). */
  prompt?: string;
  /** Video phase: watching the scenario, then questions. */
  stage?: "video" | "questions";
  mcq?: McqItem[];
  mcq_i?: number;
  mcq_answers?: (number | null)[];
  /** Video phase: the scenario shown (from the phase, or written once per role). */
  brief?: string;
  answered: number;
  /** First section only: the welcome said before the first question (until it's answered). */
  intro?: string;
  /** Connection-drop time credited back to this phase (ms), capped by MAX_PAUSE_MS. */
  paused_ms?: number;
};

export type Transition = { from: number; kind: "done" | "timeout"; until: string; line: string };

/**
 * Everything prepared before the interview starts (while the candidate does the room check):
 * a pool of main questions per conversation/video phase, the MCQs and the video scenarios.
 * Server only: never sent to the browser.
 */
export type Prep = {
  status: "running" | "ready";
  started_at: string;
  done_at?: string;
  /** Planned main questions per phase position, best first. The interviewer picks from them. */
  questions: Record<string, string[]>;
  mcq: Record<string, McqItem[]>;
  briefs: Record<string, string>;
  /** Language the prepared content is in (BCP-47, see lib/languages). Absent = English. */
  lang?: string;
  /** Fixed lines translated for non-English sessions: transition line per next phase, closing lines. */
  lines?: { transition: Record<string, string>; closing: string; ended: string; welcome?: string };
};

export type PhaseState = {
  v: number;
  prep?: Prep;
  phases: Record<string, PhaseRun>;
  transition: Transition | null;
  heartbeat_at?: string;
  turns_since_summary?: number;
};

/** What the browser receives. */
export type ClientPhase = {
  position: number;
  name: string;
  kind: PhaseKind;
  duration_sec: number;
  status: PhaseStatus;
  used_ms: number;
  running: boolean;
};

export type ClientPrompt =
  | { type: "question"; text: string; q: number; qTotal: number; followUp: number; followUpTotal: number; intro?: string }
  | { type: "mcq"; index: number; total: number; question: string; options: string[]; intro?: string }
  | { type: "video"; url: string | null; brief: string; questions: number }
  | { type: "none" };

export type ClientTurn = { id: number; role: "interviewer" | "candidate"; content: string; phase: number };

export type SessionView = {
  id: string;
  kind: "practice" | "live";
  status: "ready" | "in_progress" | "paused" | "completed" | "abandoned";
  jobTitle: string;
  orgName: string;
  candidateName: string;
  current: number;
  phases: ClientPhase[];
  transition:
    (Transition & { nextName: string | null; nextKind: PhaseKind | null; nextIndex: number; total: number; nextQuestions: number; nextMinutes: number; fromName: string }) | null;
  prompt: ClientPrompt;
  turns: ClientTurn[];
  serverNow: number;
  proctoringVerified: boolean;
  pauseSeconds: number;
  /** Whether the questions are ready (prepared before the start). */
  prep: "none" | "running" | "ready";
  /** The interviewer's last words once the interview is complete. */
  closing: string | null;
  /** Session language, and the languages the candidate may switch to (empty: English only). */
  language: string;
  languages: string[];
};
