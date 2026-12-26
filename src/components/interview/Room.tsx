"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { LogoMark, Signal, ThemeToggle, useConfirm } from "@/components/ui";
import type { SessionView } from "@/lib/interview/types";
import { ClockIcon, ListIcon, PlayIcon, ReplayIcon, TickIcon } from "./icons";
import { measureRtt, signalLevel } from "./media";
import {
  Bubble,
  CompactStepper,
  fmt,
  LOOK,
  MicPill,
  Notice,
  Orb,
  AwayOverlay,
  ReconnectOverlay,
  StateLabel,
  Stepper,
  TimerRing,
  TranscriptDrawer,
  TransitionStage,
  type OrbMode,
} from "./parts";
import { useFocusLock } from "./useFocusLock";
import { useLiveProctor } from "./useLiveProctor";
import { isConfirmWord, parseChoice, speechSupported, useListener, useSpeaker } from "./voice";
import "./interview.css";

const MCQ_SECONDS = 45;
const KIND_LABEL = { conversation: "Conversation", mcq: "Voice multiple-choice", video: "Video, then questions" } as const;
const LETTERS = "ABCDEFGH";

type Net = { rtt: number | null; offline: boolean; since: number | null };

export function Room({ initial, textMode }: { initial: SessionView; textMode: boolean }) {
  const router = useRouter();
  const ask = useConfirm();
  const [view, setView] = useState(initial);
  const [offset, setOffset] = useState(() => initial.serverNow - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [started, setStarted] = useState(false);
  const [typing, setTyping] = useState(textMode);
  const [muted, setMuted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showTranscript, setShowTranscript] = useState(false);
  const [hint, setHint] = useState(false);
  const [net, setNet] = useState<Net>({ rtt: null, offline: false, since: null });
  const [pick, setPick] = useState<number | null>(null);
  const [reading, setReading] = useState(-1); // MCQ: -1 idle, 0 question, 1.. option
  const [ringStart, setRingStart] = useState<number | null>(null);
  const [videoState, setVideoState] = useState<{ playing: boolean; plays: number; caption: number }>({ playing: false, plays: 0, caption: -1 });
  const [captions, setCaptions] = useState(true);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const { speak, cancel: cancelSpeech, speaking, spokenText } = useSpeaker(view.id);
  const readToken = useRef(0);
  const spokenKey = useRef<string | null>(null);
  const timeoutAsked = useRef<string | null>(null);
  const nextAsked = useRef<number | null>(null);
  const live = view.kind === "live";
  const { videoRef: selfRef, face: proctorFace, notice: proctorNotice, dismiss: dismissNotice } = useLiveProctor(view.id, view.status === "in_progress", live);

  const apply = useCallback((v: SessionView) => {
    setView(v);
    setOffset(v.serverNow - Date.now());
  }, []);

  // Before the start: wait for the prepared questions (started during the room check), polling the state.
  const preparing = view.status === "ready" && view.prep !== "ready";
  const [prepTried, setPrepTried] = useState(false);
  const [prepSince] = useState(() => Date.now());
  useEffect(() => {
    if (!preparing) return;
    let stopped = false;
    const hit = async (path: string, post = false) => {
      try {
        const r = await fetch(`/api/interview/${view.id}/${path}`, {
          method: post ? "POST" : "GET",
          headers: post ? { "Content-Type": "application/json" } : undefined,
          body: post ? "{}" : undefined,
          cache: "no-store",
        });
        const j = (await r.json().catch(() => null)) as SessionView | null;
        if (!stopped && r.ok && j) apply(j);
      } catch {
        /* offline: the poll retries */
      }
    };
    void hit("prepare", true).finally(() => !stopped && setPrepTried(true));
    const t = setInterval(() => void hit("state"), 2500);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [preparing, view.id, apply]);
  // If preparing failed or takes too long, let them begin anyway (questions are then written live).
  const prepWaiting = preparing && !(prepTried && view.prep === "none") && now - prepSince < 120_000;

  const call = useCallback(
    async (path: string, body?: Record<string, unknown>): Promise<SessionView | null> => {
      setBusy(true);
      setError(null);
      try {
        const r = await fetch(`/api/interview/${view.id}/${path}`, {
          method: body ? "POST" : "GET",
          headers: body ? { "Content-Type": "application/json" } : undefined,
          body: body ? JSON.stringify(body) : undefined,
          cache: "no-store",
        });
        const j = (await r.json().catch(() => null)) as (SessionView & { error?: string; view?: SessionView }) | null;
        if (r.ok && j) {
          apply(j);
          return j;
        }
        if (j?.view) apply(j.view);
        if (r.status !== 409) setError(j?.error ?? "Something went wrong. Please try again.");
        return j?.view ?? null;
      } catch {
        setNet((n) => (n.offline ? n : { ...n, offline: true, since: Date.now() }));
        return null;
      } finally {
        setBusy(false);
      }
    },
    [apply, view.id],
  );

  /* ---------- clock ---------- */
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  const serverNowEst = now + offset;
  const cur = view.phases.find((p) => p.position === view.current);
  const elapsedSinceFetch = Math.max(0, serverNowEst - view.serverNow);
  const usedNow = cur ? cur.used_ms + (cur.running && !net.offline ? elapsedSinceFetch : 0) : 0;
  const leftMs = cur ? cur.duration_sec * 1000 - usedNow : 0;
  const totalLeft = view.phases.reduce(
    (n, p) => (p.status === "pending" ? n + p.duration_sec * 1000 : p.position === view.current && p.status === "active" ? n + Math.max(0, leftMs) : n),
    0,
  );

  // When the phase clock runs out, let the server close it (it allows a short grace for an answer in flight).
  useEffect(() => {
    if (!cur || cur.status !== "active" || view.transition || net.offline) return;
    const key = `${cur.position}:${Math.floor((leftMs + 9000) / 5000)}`;
    if (leftMs < -9000 && timeoutAsked.current !== key && !busy) {
      timeoutAsked.current = key;
      void call("state");
    }
  }, [leftMs, cur, view.transition, net.offline, busy, call]);

  /* ---------- connection ---------- */
  useEffect(() => {
    let fails = 0;
    const probe = async () => {
      const rtt = await measureRtt(1, view.id);
      if (rtt == null || !navigator.onLine) {
        fails++;
        if (fails >= 2 || !navigator.onLine) setNet((n) => (n.offline ? n : { rtt: null, offline: true, since: Date.now() - 10000 }));
      } else {
        fails = 0;
        setNet((n) => ({ ...n, rtt }));
      }
    };
    void probe();
    const iv = setInterval(probe, 10000);
    const off = () => setNet((n) => (n.offline ? n : { rtt: null, offline: true, since: Date.now() }));
    const on = () => void probe();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      clearInterval(iv);
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, [view.id]);

  // Offline -> online: tell the server how long we were away (it pauses the timer for that long).
  useEffect(() => {
    if (!net.offline) return;
    cancelSpeech();
    let stop = false;
    const iv = setInterval(async () => {
      const rtt = await measureRtt(1);
      if (rtt == null || stop) return;
      clearInterval(iv);
      const offlineMs = Date.now() - (net.since ?? Date.now());
      setNet({ rtt, offline: false, since: null });
      spokenKey.current = null; // re-read the current question
      await call("resume", { offlineMs });
    }, 2000);
    return () => {
      stop = true;
      clearInterval(iv);
    };
  }, [net.offline, net.since, call, cancelSpeech]);

  const level = net.offline ? 0 : signalLevel(net.rtt);
  const weak = !net.offline && net.rtt != null && level <= 2;

  /* ---------- prompts ---------- */
  const prompt = view.prompt;
  const inProgress = view.status === "in_progress";
  // Full screen for the whole session; leaving it (or the tab/app) blocks the room until the candidate returns.
  const lock = useFocusLock({ sessionId: view.id, active: started && inProgress, live });
  const away = lock.away;
  useEffect(() => {
    if (!away) return;
    // Stop talking while they're away; repeat the current line when they come back.
    readToken.current++;
    cancelSpeech();
    spokenKey.current = null;
  }, [away, cancelSpeech]);
  const tr = view.transition;
  const promptKey = !inProgress
    ? `s:${view.status}`
    : tr
      ? `t:${tr.from}`
      : prompt.type === "question"
        ? `q:${view.current}:${prompt.text}`
        : prompt.type === "mcq"
          ? `m:${view.current}:${prompt.index}`
          : prompt.type === "video"
            ? `v:${view.current}`
            : "none";

  const readMcq = useCallback(
    async (p: Extract<SessionView["prompt"], { type: "mcq" }>) => {
      const t = ++readToken.current;
      setRingStart(null);
      setReading(0);
      await speak(`Question ${p.index + 1} of ${p.total}. ${p.question}`);
      for (let i = 0; i < p.options.length; i++) {
        if (t !== readToken.current) return;
        setReading(i + 1);
        await speak(`${LETTERS[i]}. ${p.options[i]}`);
      }
      if (t !== readToken.current) return;
      setReading(-1);
      setRingStart(Date.now());
    },
    [speak],
  );

  useEffect(() => {
    if (!started || net.offline || away || spokenKey.current === promptKey) return;
    spokenKey.current = promptKey;
    readToken.current++;
    const run = async () => {
      setPick(null);
      setHint(false);
      setVoiceNote(null);
      if (view.status === "completed") {
        if (view.closing) await speak(view.closing);
        void lock.exit();
        router.replace(`/interview/${view.id}/feedback`);
        return;
      }
      if (tr) return void speak(tr.line);
      if (prompt.type === "question") return void speak(prompt.text);
      if (prompt.type === "mcq") return void readMcq(prompt);
      if (prompt.type === "video") setVideoState({ playing: false, plays: 0, caption: -1 });
    };
    void run();
  }, [promptKey, started, net.offline, away, prompt, tr, view.status, view.closing, view.id, speak, readMcq, router, lock]);

  /* ---------- actions ---------- */
  const submitAnswer = useCallback(
    async (text: string, skip = false) => {
      if (!cur || busy) return;
      cancelSpeech();
      const r = await call("answer", { position: cur.position, text, skip });
      if (r) setDraft("");
    },
    [busy, call, cur, cancelSpeech],
  );

  const submitMcq = useCallback(
    async (choice: number | null) => {
      if (!cur || prompt.type !== "mcq" || busy) return;
      readToken.current++;
      cancelSpeech();
      setRingStart(null);
      await call("mcq", { position: cur.position, index: prompt.index, choice });
    },
    [busy, call, cur, prompt, cancelSpeech],
  );

  const goNext = useCallback(async () => {
    if (!tr || nextAsked.current === tr.from) return;
    nextAsked.current = tr.from;
    cancelSpeech();
    const r = await call("next", { from: tr.from });
    if (!r) nextAsked.current = null;
  }, [call, cancelSpeech, tr]);

  // Transition countdown (15 s by default): no pause, starts the next section at zero.
  // Clamped: a stale clock tick just after the view arrives must not show 16 for a 15 s pause.
  const count = tr ? Math.min(view.pauseSeconds, Math.max(0, Math.ceil((Date.parse(tr.until) - serverNowEst) / 1000))) : 0;
  useEffect(() => {
    if (tr && started && count <= 0 && !busy && !net.offline) void goNext();
  }, [tr, count, started, busy, net.offline, goNext]);

  // MCQ per-question timer: starts after the reading; unanswered when it runs out.
  const ringLeft = ringStart ? MCQ_SECONDS * 1000 - (now - ringStart) : MCQ_SECONDS * 1000;
  useEffect(() => {
    if (!(prompt.type === "mcq" && ringStart && ringLeft <= 0 && !busy)) return;
    const t = setTimeout(() => void submitMcq(pick), 0);
    return () => clearTimeout(t);
  }, [prompt.type, ringStart, ringLeft, busy, pick, submitMcq]);

  /* ---------- microphone ---------- */
  const canSpeakAnswer = started && inProgress && !tr && !net.offline && (prompt.type === "question" || prompt.type === "mcq");
  const listener = useListener({
    enabled: canSpeakAnswer && !muted && !typing && speechSupported(),
    agentSpeaking: speaking || reading >= 0,
    // While options are read, echo can lag behind the current line: compare with the whole question.
    agentText: prompt.type === "mcq" && reading >= 0 ? [prompt.question, ...prompt.options].join(" ") : spokenText,
    onStart: () => {
      // Barge-in: the candidate started talking, so the interviewer stops at once.
      // Not while options are being read: noise or echo must not cut the list short. A spoken
      // choice stops the reading in onTurn instead.
      if (speaking && prompt.type !== "mcq") {
        readToken.current++;
        cancelSpeech();
      }
    },
    onTurn: (text) => {
      if (busy) return;
      if (prompt.type === "question") void submitAnswer(text);
      else if (prompt.type === "mcq") {
        const c = parseChoice(text, prompt.options);
        const stopReading = () => {
          if (reading < 0) return;
          readToken.current++;
          cancelSpeech();
          setReading(-1);
          setRingStart((s) => s ?? Date.now());
        };
        if (pick != null && c == null && isConfirmWord(text)) void submitMcq(pick);
        else if (c != null) {
          stopReading();
          setPick(c);
          setVoiceNote(null);
        } else if (reading < 0)
          setVoiceNote(
            `Say ${prompt.options
              .map((_, i) => LETTERS[i])
              .join(", ")
              .replace(/, ([^,]*)$/, " or $1")}.`,
          );
      }
    },
  });
  useEffect(() => {
    if (listener.status === "blocked" || listener.status === "unsupported") {
      const t = setTimeout(() => setTyping(true), 0);
      return () => clearTimeout(t);
    }
  }, [listener.status]);

  const mode: OrbMode =
    net.offline || away ? "paused" : busy && !speaking ? "thinking" : speaking ? "speaking" : muted && !typing ? "paused" : listener.hearing ? "answering" : "listening";

  const begin = async () => {
    // A click unlocks audio playback in the browser.
    try {
      window.speechSynthesis?.resume();
    } catch {}
    await lock.enter();
    if (view.status === "ready") {
      const r = await call("start", {});
      if (!r) return;
    } else await call("state");
    spokenKey.current = null;
    setStarted(true);
  };

  const replay = () => {
    spokenKey.current = null;
    readToken.current++;
    cancelSpeech();
    if (prompt.type === "question") void speak(prompt.text);
    else if (prompt.type === "mcq") void readMcq(prompt);
    else if (tr) void speak(tr.line);
    spokenKey.current = promptKey;
  };

  const endIt = async () => {
    const ok = await ask({
      title: "End the interview?",
      body: live ? "Your answers so far will be scored. You can't resume. The employer will see that you ended early." : "Your answers so far will be scored. You can't resume.",
      confirmLabel: "End interview",
      danger: true,
    });
    if (!ok) return;
    readToken.current++;
    cancelSpeech();
    await call("end", {});
    void lock.exit();
    router.replace(`/interview/${view.id}/feedback`);
  };

  const skip = async () => {
    const ok = await ask({ title: "Skip this question?", body: "It will be scored as unanswered.", confirmLabel: "Skip question", danger: true });
    if (!ok) return;
    if (prompt.type === "mcq") void submitMcq(null);
    else void submitAnswer("", true);
  };

  const playScenario = async () => {
    if (prompt.type !== "video" || videoState.playing) return;
    setVideoState((v) => ({ ...v, playing: true, plays: v.plays + 1 }));
    const parts = prompt.brief.split(/(?<=[.!?])\s+/).filter(Boolean);
    const t = ++readToken.current;
    for (let i = 0; i < parts.length; i++) {
      if (t !== readToken.current) break;
      setVideoState((v) => ({ ...v, caption: i }));
      await speak(parts[i]);
    }
    setVideoState((v) => ({ ...v, playing: false, caption: parts.length }));
  };

  /* ---------- render ---------- */
  const turnsHere = view.turns;
  const lastTwo = turnsHere.slice(-2);
  const proctorOk = proctorFace === "ok" || proctorFace === "loading";
  const boxColor =
    proctorFace === "ok" ? "var(--ok-ink)" : proctorFace === "two" ? "var(--bad-ink)" : proctorFace === "loading" || proctorFace === "off" ? "var(--muted)" : "var(--warn-ink)";
  const boxLabel = { ok: "In focus", two: "Two faces", blur: "Blurred", none: "No face", away: "Look at the screen", loading: "Starting camera", off: "Camera off" }[proctorFace];

  const header = (
    <header className="tl-iv-head">
      <div className="tl-iv-bar">
        <Link href="/" aria-label="TalentLens home" className="tl-iv-brand" onClick={(e) => inProgress && e.preventDefault()}>
          <LogoMark size={26} />
          <span className="tl-iv-brand-text">TalentLens</span>
        </Link>
        <span className="tl-iv-sub">
          <span className="tl-iv-sub-desk">
            {view.jobTitle} · {live ? "Live" : "Practice interview"}
          </span>
          <span className="tl-iv-sub-mob">
            <strong>{view.jobTitle}</strong>
            <span>
              {live ? "Live" : "Practice"} · {fmt(totalLeft)}
            </span>
          </span>
        </span>
        {live ? (
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 13,
              fontWeight: 600,
              color: proctorOk ? "var(--ok-ink)" : "var(--bad-ink)",
              background: proctorOk ? "var(--ok-tint)" : "var(--bad-tint)",
              padding: "6px 10px",
              borderRadius: 999,
              whiteSpace: "nowrap",
            }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z" />
            </svg>
            <span className="tl-iv-hide-sm">{proctorOk ? "All clear" : "Check needed"}</span>
          </span>
        ) : null}
        <span className="tl-net" title={net.offline ? "Offline" : net.rtt != null ? `${net.rtt} ms` : "Checking connection"}>
          <Signal level={level} />
          <span className="tl-iv-hide-sm">{net.offline ? "Offline" : net.rtt == null ? "…" : level >= 3 ? "Good" : "Weak"}</span>
        </span>
        <span className="tl-iv-clock tl-iv-clock-desk" title="Time left">
          <ClockIcon />
          {fmt(totalLeft)}
        </span>
        <ThemeToggle />
        {inProgress ? (
          <button type="button" onClick={endIt} className="tl-btn tl-btn-danger-outline" data-testid="end">
            <span className="tl-iv-end-full">End interview</span>
            <span className="tl-iv-end-short">End</span>
          </button>
        ) : null}
      </div>
      <Stepper phases={view.phases} current={view.current} usedNow={usedNow} inTransition={!!tr} />
      <CompactStepper phases={view.phases} current={view.current} usedNow={usedNow} />
    </header>
  );

  const selfView = inProgress ? (
    <div className="tl-iv-self" style={{ zIndex: 2 }}>
      <div className="tl-iv-self-frame">
        <video ref={selfRef} muted playsInline aria-label="Your camera" />
        <span style={{ position: "absolute", left: "30%", top: "14%", width: "40%", height: "64%", border: `2px solid ${boxColor}`, borderRadius: 12 }} />
      </div>
      <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: boxColor }}>
        <span style={{ width: 7, height: 7, borderRadius: "50%", background: boxColor }} />
        {boxLabel}
      </span>
    </div>
  ) : null;

  const notices = (
    <>
      {proctorNotice ? (
        <Notice
          tone={proctorNotice.tone}
          title={proctorNotice.title}
          action={
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={dismissNotice}>
              OK
            </button>
          }
        >
          {proctorNotice.text}
        </Notice>
      ) : null}
      {weak && !typing ? (
        <Notice
          tone="warn"
          title="Your connection is weak"
          action={
            <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setTyping(true)}>
              Switch to text
            </button>
          }
        >
          Voice may lag. Typing works on any connection.
        </Notice>
      ) : null}
      {error ? <Notice tone="bad" title={error} /> : null}
    </>
  );

  // Preparing the session: questions, scenarios and checks are written before the start.
  if (!started && prepWaiting) {
    return (
      <div className="tl-iv">
        {header}
        <main id="main" className="tl-iv-main">
          <PreparingStage phases={view.phases} since={prepSince} now={now} />
        </main>
      </div>
    );
  }

  // Not started in this tab yet: one click to begin (also unlocks audio).
  if (!started && (view.status === "ready" || inProgress)) {
    return (
      <div className="tl-iv">
        {header}
        <main id="main" className="tl-iv-main">
          <section className="tl-card tl-iv-stage" style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }} data-stage="begin">
            <Orb mode="listening" size={140} />
            <h1 className="tl-h1">{view.status === "ready" ? (view.prep === "ready" ? "Your session is ready" : "Ready when you are") : "Welcome back"}</h1>
            <p style={{ margin: 0, fontSize: 15, color: "var(--muted)", maxWidth: 460 }}>
              {view.status === "ready"
                ? `${view.phases.length} sections. Answer out loud or type. The Assistant waits until you finish.`
                : "Your answers are saved. Pick up where you left off."}
              {lock.supported ? " It opens in full screen. Stay there until the end." : ""}
            </p>
            <button type="button" className="tl-btn tl-btn-primary tl-btn-lg" onClick={begin} aria-busy={busy} disabled={busy} data-testid="begin">
              {view.status === "ready" ? (live ? "Begin live interview" : "Begin interview") : "Continue"}
            </button>
            {error ? <span className="tl-error">{error}</span> : null}
          </section>
        </main>
      </div>
    );
  }

  let body: React.ReactNode;
  if (tr && tr.nextName) {
    const extras = [
      tr.nextKind === "mcq" ? `${tr.nextQuestions} questions` : tr.nextKind === "video" ? `${tr.nextQuestions} questions follow` : null,
      `About ${tr.nextMinutes} min`,
    ].filter(Boolean) as string[];
    body = (
      <TransitionStage
        kind={tr.kind}
        fromName={tr.fromName}
        nextName={tr.nextName}
        nextKindLabel={KIND_LABEL[tr.nextKind ?? "conversation"]}
        nextIndex={tr.nextIndex}
        total={tr.total}
        extras={extras}
        line={tr.line}
        count={count}
        totalCount={view.pauseSeconds}
        speaking={speaking}
        busy={busy}
        onStart={goNext}
      />
    );
  } else if (prompt.type === "mcq") {
    const readingNow = reading >= 0 && speaking;
    body = (
      <main
        id="main"
        style={{ maxWidth: 920, width: "100%", margin: "0 auto", padding: "32px 24px 64px", display: "flex", flexDirection: "column", gap: 20, position: "relative" }}
        data-stage="mcq"
      >
        {notices}
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }} className="tl-iv-row-self">
          <TimerRing left={ringLeft} total={MCQ_SECONDS * 1000} running={!!ringStart} />
          <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 200px" }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>
              Question {prompt.index + 1} of {prompt.total} · {ringStart ? "Timer running" : "Timer starts after reading"}
            </span>
            <span style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <span className="tl-pill tl-pill-indigo">{cur?.name}</span>
            </span>
          </div>
          {selfView}
        </div>
        <div className="tl-card" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "10px 14px" }}>
          <Orb mode={readingNow ? "speaking" : mode === "paused" ? "paused" : mode === "thinking" ? "thinking" : "listening"} size={64} />
          <div style={{ flex: "1 1 200px", display: "flex", flexDirection: "column" }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>
              Assistant ·{" "}
              <span style={{ color: readingNow ? "var(--accent)" : "var(--ok-ink)" }}>
                {readingNow
                  ? reading === 0
                    ? "Reading the question"
                    : `Reading option ${LETTERS[reading - 1]}`
                  : muted || typing
                    ? "Waiting"
                    : listener.hearing
                      ? "Hearing you"
                      : "Listening"}
              </span>
            </span>
            {listener.interim && !typing ? <span style={{ fontSize: 13, color: "var(--muted)" }}>&ldquo;{listener.interim}&rdquo;</span> : null}
          </div>
          {!typing ? <MicPill muted={muted} mode={mode} onToggle={() => setMuted((m) => !m)} /> : null}
          <button type="button" onClick={replay} className="tl-btn tl-btn-secondary">
            <ReplayIcon />
            Replay
          </button>
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: 28,
            lineHeight: 1.3,
            letterSpacing: "-0.02em",
            fontWeight: 600,
            padding: "6px 10px",
            marginLeft: -10,
            borderRadius: 10,
            background: readingNow && reading === 0 ? "var(--accent-tint)" : "transparent",
          }}
          className="tl-iv-mcq-q"
        >
          {prompt.question}
        </h1>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }} role="radiogroup" aria-label="Answer options">
          {prompt.options.map((o, i) => {
            const on = pick === i;
            const rd = readingNow && reading === i + 1;
            return (
              <button
                key={i}
                type="button"
                role="radio"
                aria-checked={on}
                onClick={() => {
                  setPick(i);
                  if (speaking) {
                    readToken.current++;
                    cancelSpeech();
                    setReading(-1);
                    setRingStart((s) => s ?? Date.now());
                  }
                }}
                className="tl-card"
                data-option={LETTERS[i]}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  textAlign: "left",
                  border: on ? "2px solid var(--accent)" : rd ? "2px solid var(--accent-line)" : "1px solid var(--line)",
                  background: on || rd ? "var(--accent-tint)" : "var(--surface)",
                  padding: "16px 18px",
                  cursor: "pointer",
                  minHeight: 60,
                  width: "100%",
                  font: "inherit",
                  color: "inherit",
                }}
              >
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 9,
                    background: on ? "var(--accent)" : "var(--soft-2)",
                    color: on ? "#FFFFFF" : "var(--ink-2)",
                    fontWeight: 700,
                    fontSize: 15,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "none",
                  }}
                >
                  {LETTERS[i]}
                </span>
                <span style={{ fontSize: 16, color: "var(--ink)", fontWeight: 500, flex: 1 }}>{o}</span>
                {rd ? (
                  <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, color: "var(--accent-ink)" }}>
                    <span className="tl-mini">
                      <span />
                      <span />
                      <span />
                    </span>
                    Reading
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
        {pick != null ? (
          <div className="tl-card" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "14px 16px" }}>
            <TickIcon size={20} />
            <span style={{ fontSize: 15, fontWeight: 600, flex: "1 1 200px" }}>You chose {LETTERS[pick]}</span>
            <button
              type="button"
              onClick={() => setPick(null)}
              style={{
                border: 0,
                background: "transparent",
                color: "var(--accent-text)",
                fontWeight: 600,
                fontSize: 14,
                padding: 10,
                cursor: "pointer",
                minHeight: 40,
                fontFamily: "inherit",
              }}
            >
              Change
            </button>
            <button type="button" className="tl-btn tl-btn-primary" onClick={() => submitMcq(pick)} aria-busy={busy} disabled={busy} data-testid="mcq-next">
              {prompt.index + 1 < prompt.total ? "Next question" : "Finish section"}
            </button>
          </div>
        ) : null}
        <p style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontSize: 14, color: "var(--muted)" }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <rect x="9" y="3" width="6" height="11" rx="3" />
            <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </svg>
          {voiceNote ?? (typing ? "Click your answer" : "Click or say your answer")}
          <span style={{ flex: 1 }} />
          <button
            type="button"
            onClick={skip}
            style={{ border: 0, background: "transparent", color: "var(--muted)", fontSize: 14, fontWeight: 600, cursor: "pointer", padding: 8, fontFamily: "inherit" }}
          >
            Skip
          </button>
        </p>
      </main>
    );
  } else if (prompt.type === "video") {
    const parts = prompt.brief.split(/(?<=[.!?])\s+/).filter(Boolean);
    const progress = videoState.caption < 0 ? 0 : Math.min(100, ((videoState.caption + (videoState.playing ? 0.5 : 0)) / Math.max(1, parts.length)) * 100);
    const caption = videoState.caption >= 0 && videoState.caption < parts.length ? parts[videoState.caption] : null;
    body = (
      <main
        id="main"
        style={{ maxWidth: 960, width: "100%", margin: "0 auto", padding: "28px 24px 48px", display: "flex", flexDirection: "column", gap: 16, position: "relative" }}
        data-stage="video"
      >
        {notices}
        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }} className="tl-iv-row-self">
            <span className="tl-pill tl-pill-indigo">{cur?.name}</span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>{prompt.questions} questions follow</span>
            {selfView}
          </div>
          <div style={{ background: "var(--band)", borderRadius: 16, overflow: "hidden", display: "flex", flexDirection: "column" }}>
            {prompt.url ? (
              <video
                src={prompt.url}
                controls
                playsInline
                style={{ width: "100%", aspectRatio: "16 / 9", background: "#1D2135", display: "block" }}
                onPlay={() => setVideoState((v) => ({ ...v, plays: v.plays + 1 }))}
              />
            ) : (
              <>
                <div
                  style={{
                    position: "relative",
                    width: "100%",
                    aspectRatio: "16 / 9",
                    background: "#252A42",
                    color: "#C7CAD6",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: "24px 48px",
                    textAlign: "center",
                  }}
                >
                  {!videoState.playing && videoState.plays === 0 ? (
                    <button
                      type="button"
                      aria-label="Play scenario"
                      onClick={playScenario}
                      style={{
                        width: 76,
                        height: 76,
                        borderRadius: "50%",
                        border: 0,
                        background: "#FFFFFF",
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                      data-testid="play-scenario"
                    >
                      <PlayIcon color="#0F1222" />
                    </button>
                  ) : !captions || !caption ? (
                    <span style={{ fontSize: 15, lineHeight: 1.6, maxWidth: 680 }}>{videoState.playing ? "" : prompt.brief}</span>
                  ) : null}
                  {captions && caption ? (
                    <div style={{ position: "absolute", left: 0, right: 0, bottom: 16, display: "flex", justifyContent: "center", padding: "0 24px" }}>
                      <span
                        style={{
                          background: "rgba(15,18,34,0.85)",
                          color: "#FFFFFF",
                          fontSize: 16,
                          lineHeight: 1.45,
                          padding: "8px 14px",
                          borderRadius: 8,
                          maxWidth: 760,
                          textAlign: "center",
                        }}
                      >
                        {caption}
                      </span>
                    </div>
                  ) : null}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 14, padding: "12px 16px", flexWrap: "wrap" }}>
                  <button type="button" aria-label="Play" className="tl-icon-btn" onClick={playScenario} disabled={videoState.playing || videoState.plays >= 2}>
                    <PlayIcon size={18} color="currentColor" />
                  </button>
                  <span style={{ fontSize: 13, color: "#FFFFFF", fontVariantNumeric: "tabular-nums" }}>
                    {Math.max(0, Math.min(parts.length, videoState.caption + (videoState.playing ? 1 : 0)))} / {parts.length}
                  </span>
                  <div style={{ flex: "1 1 200px", height: 6, borderRadius: 6, background: "#3A3F58", position: "relative" }}>
                    <span style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${progress}%`, background: "#A5A8F5", borderRadius: 6, transition: "width .4s" }} />
                  </div>
                  <button type="button" onClick={() => setCaptions((c) => !c)} aria-pressed={captions} className="tl-btn tl-btn-secondary tl-btn-sm">
                    Captions {captions ? "on" : "off"}
                  </button>
                  <button
                    type="button"
                    className="tl-btn tl-btn-secondary tl-btn-sm"
                    onClick={playScenario}
                    disabled={videoState.playing || videoState.plays === 0 || videoState.plays >= 2}
                  >
                    Replay ({Math.max(0, 2 - Math.max(1, videoState.plays))} left)
                  </button>
                </div>
              </>
            )}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ fontSize: 12, color: "var(--muted)", flex: "1 1 200px" }}>{prompt.url ? "AI-generated · watermarked" : "Scenario read aloud · captions on screen"}</span>
            <button
              type="button"
              className="tl-btn tl-btn-primary tl-btn-lg"
              aria-busy={busy}
              disabled={busy}
              data-testid="start-questions"
              onClick={async () => {
                readToken.current++;
                cancelSpeech();
                if (cur) await call("video", { position: cur.position });
              }}
            >
              Start questions
            </button>
          </div>
        </section>
      </main>
    );
  } else {
    const q = prompt.type === "question" ? prompt : null;
    // The interviewer may stop a section early once it has enough evidence, so no "of N".
    const sub = q ? (q.followUp > 0 ? "Follow-up" : `Question ${q.q + 1}`) : null;
    body = (
      <main id="main" className="tl-iv-main" data-stage="conversation">
        {notices}
        <section className="tl-card tl-iv-stage">
          {selfView}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }} className="tl-iv-live-pad">
            <span className="tl-pill tl-pill-indigo">{cur?.name}</span>
            {sub ? <span style={{ fontSize: 13, color: "var(--muted)" }}>{sub}</span> : null}
            <span style={{ flex: 1 }} />
            <button type="button" onClick={() => setShowTranscript(true)} className="tl-btn tl-btn-secondary tl-btn-sm tl-iv-hide-sm">
              <ListIcon />
              Transcript
            </button>
          </div>
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "12px 0 4px" }}>
            <Orb mode={mode} className="tl-iv-orb-lg" />
            <StateLabel mode={mode} />
          </div>
          <p className="tl-iv-q" data-testid="question">
            {q?.text ?? ""}
          </p>
          {listener.interim && !typing ? (
            <p style={{ margin: 0, textAlign: "center", fontSize: 15, color: "var(--muted)", maxWidth: 680, alignSelf: "center" }} aria-live="polite">
              &ldquo;{listener.interim}&rdquo;
            </p>
          ) : null}
          {typing ? (
            <form
              style={{ display: "flex", flexDirection: "column", gap: 8, maxWidth: 720, width: "100%", alignSelf: "center" }}
              onSubmit={(e) => {
                e.preventDefault();
                if (draft.trim()) void submitAnswer(draft);
              }}
            >
              <label htmlFor="tl-answer" style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
                Your answer
              </label>
              <textarea
                id="tl-answer"
                rows={4}
                placeholder="Type your answer"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onFocus={() => speaking && cancelSpeech()}
                data-testid="answer"
              />
              <button type="submit" className="tl-btn tl-btn-primary" style={{ alignSelf: "flex-end" }} aria-busy={busy} disabled={busy || !draft.trim()} data-testid="send">
                Send answer
              </button>
            </form>
          ) : null}
          <div className="tl-iv-mobile-transcript tl-card" style={{ padding: 12, flexDirection: "column", gap: 10 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>Transcript</span>
            <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {lastTwo.map((t) => (
                <Bubble key={t.id} mine={t.role === "candidate"} text={t.content} small />
              ))}
            </ol>
            <button type="button" className="tl-iv-link" style={{ color: "var(--accent-text)", alignSelf: "flex-start" }} onClick={() => setShowTranscript(true)}>
              Full transcript
            </button>
          </div>
          <div style={{ marginTop: "auto", display: "flex", alignItems: "center", justifyContent: "center", gap: 12, flexWrap: "wrap", paddingTop: 8 }}>
            <button type="button" onClick={() => setTyping((t) => !t)} className="tl-btn tl-btn-secondary" data-testid="type-toggle" disabled={!speechSupported() && typing}>
              {typing ? "Use voice" : "Type instead"}
            </button>
            {!typing ? <MicPill muted={muted} mode={mode} onToggle={() => setMuted((m) => !m)} /> : null}
            <button type="button" onClick={replay} className="tl-btn tl-btn-secondary">
              Replay
            </button>
          </div>
          <div style={{ display: "flex", justifyContent: "center", gap: 4, fontSize: 13, color: "var(--muted)", flexWrap: "wrap", textAlign: "center" }}>
            <span>{typing ? "Type your answer, then send it." : LOOK[mode].hint}</span>
            {!live ? (
              <>
                <span aria-hidden="true">·</span>
                <button type="button" className="tl-iv-link" style={{ color: "var(--accent-text)" }} onClick={() => setHint((h) => !h)} aria-expanded={hint}>
                  Hint
                </button>
              </>
            ) : null}
            <span aria-hidden="true">·</span>
            <button type="button" onClick={skip} className="tl-iv-link" style={{ color: "var(--muted)" }}>
              Skip
            </button>
          </div>
          {hint ? (
            <p style={{ margin: 0, textAlign: "center", fontSize: 14, color: "var(--ink-2)" }}>Pick one real example. Say the situation, what you did, and the result.</p>
          ) : null}
        </section>
      </main>
    );
  }

  return (
    <div className="tl-iv" style={{ position: "relative" }}>
      {header}
      <div style={{ position: "relative", flex: 1, display: "flex", flexDirection: "column" }}>{body}</div>
      <TranscriptDrawer open={showTranscript} onClose={() => setShowTranscript(false)} turns={turnsHere} name={view.candidateName} />
      {net.offline && inProgress ? <ReconnectOverlay /> : null}
      {away && !net.offline && inProgress ? <AwayOverlay reason={away} live={live} canFullscreen={lock.supported} onReturn={() => void lock.enter()} /> : null}
      {ask.element}
    </div>
  );
}

const PREP_STEPS = ["Reading the job", "Studying the company", "Writing your questions", "Setting up the knowledge check", "Preparing the scenario"];

/** "Preparing your session": an animated checklist while the questions are written. */
function PreparingStage({ phases, since, now }: { phases: SessionView["phases"]; since: number; now: number }) {
  const steps = PREP_STEPS.filter((st) =>
    st.includes("knowledge") ? phases.some((p) => p.kind === "mcq") : st.includes("scenario") ? phases.some((p) => p.kind === "video") : true,
  );
  // Steps tick on a gentle clock; the last one stays active until the work is done.
  const at = Math.min(steps.length - 1, Math.floor((now - since) / 3500));
  return (
    <section
      className="tl-card tl-iv-stage"
      style={{ alignItems: "center", justifyContent: "center", textAlign: "center" }}
      data-stage="preparing"
      role="status"
      aria-live="polite"
    >
      <Orb mode="thinking" size={140} />
      <h1 className="tl-h1">Preparing your session</h1>
      <p style={{ margin: 0, fontSize: 15, color: "var(--muted)", maxWidth: 460 }}>
        The Assistant is getting your interview ready, so it runs without waiting. This usually takes under a minute.
      </p>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10, textAlign: "left", minWidth: 240 }}>
        {steps.map((label, i) => {
          const state = i < at ? "done" : i === at ? "active" : "todo";
          return (
            <li
              key={label}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontSize: 15,
                color: state === "todo" ? "var(--muted)" : "var(--ink)",
                fontWeight: state === "active" ? 600 : 400,
              }}
            >
              <span
                aria-hidden="true"
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 10,
                  flex: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: state === "done" ? "var(--ok-tint)" : "transparent",
                  color: "var(--ok-ink)",
                  border: state === "done" ? "0" : `2px solid ${state === "active" ? "var(--accent)" : "var(--line-strong)"}`,
                  borderTopColor: state === "active" ? "transparent" : undefined,
                  animation: state === "active" ? "tl-spin 0.9s linear infinite" : undefined,
                }}
              >
                {state === "done" ? (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                ) : null}
              </span>
              {label}
              <span className="tl-sr-only">{state === "done" ? " (done)" : state === "active" ? " (in progress)" : ""}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
