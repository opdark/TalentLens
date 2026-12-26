"use client";
// Presentational pieces of the interview room, ported from the approved designs.
import type { ReactNode } from "react";
import { Drawer, Spinner } from "@/components/ui";
import type { ClientPhase, ClientTurn } from "@/lib/interview/types";
import { HourglassIcon, LockIcon, MicIcon, PauseIcon, TickIcon } from "./icons";

export const fmt = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

export type OrbMode = "speaking" | "listening" | "answering" | "paused" | "thinking";

export const LOOK: Record<OrbMode, { label: string; fg: string; aria: string; hint: string }> = {
  speaking: { label: "Speaking", fg: "var(--accent)", aria: "Assistant is speaking", hint: "Answer any time. I will stop and listen." },
  listening: { label: "Listening", fg: "var(--ok-ink)", aria: "Assistant is listening", hint: "Mic on. Speak when you are ready." },
  answering: { label: "You are speaking", fg: "var(--ok-ink)", aria: "Assistant is listening to you", hint: "Take your time. I will wait until you finish." },
  paused: { label: "Muted", fg: "var(--muted)", aria: "Microphone muted", hint: "Muted. Unmute to answer." },
  thinking: { label: "One moment", fg: "var(--accent)", aria: "Assistant is thinking", hint: "Your answer is saved." },
};

export function Orb({ mode, size = 176, className }: { mode: OrbMode; size?: number; className?: string }) {
  const look = LOOK[mode];
  return (
    <div className={`tl-orb ${className ?? ""}`} style={{ width: size, height: size }} role="img" aria-label={look.aria} data-mode={mode}>
      {mode === "speaking" ? (
        <>
          <span className="tl-ring" />
          <span className="tl-ring tl-d2" />
          <span className="tl-ring tl-d3" />
          <span className="tl-halo" />
          <span className="tl-core tl-talk">
            <span className="tl-eq" />
            <span className="tl-eq" />
            <span className="tl-eq" />
            <span className="tl-eq" />
            <span className="tl-eq" />
          </span>
        </>
      ) : mode === "paused" ? (
        <>
          <span className="tl-soft" style={{ background: "var(--soft-2)" }} />
          <span className="tl-core" style={{ background: "#344054" }}>
            <PauseIcon />
          </span>
        </>
      ) : mode === "thinking" ? (
        <>
          <span className="tl-soft" style={{ background: "var(--accent-tint)" }} />
          <span className="tl-core">
            <Spinner />
          </span>
        </>
      ) : (
        <>
          <span className="tl-soft" style={{ background: "var(--ok-tint)" }} />
          <span className="tl-core tl-breathe">
            <svg width="34%" height="34%" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
          </span>
        </>
      )}
    </div>
  );
}

export function StateLabel({ mode, prefix }: { mode: OrbMode; prefix?: string }) {
  const l = LOOK[mode];
  return (
    <span style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, color: l.fg, fontWeight: 600 }} aria-live="polite">
      <span style={{ width: 8, height: 8, borderRadius: "50%", background: l.fg }} />
      {prefix ? `${prefix} · ` : ""}
      {l.label}
    </span>
  );
}

/** Phase stepper: done phases show a tick and a lock; the current one shows time used and left. */
export function Stepper({ phases, current, usedNow, inTransition }: { phases: ClientPhase[]; current: number; usedNow: number; inTransition: boolean }) {
  return (
    <div className="tl-iv-steps" aria-label="Interview sections">
      {phases.map((p) => {
        const closed = p.status === "done" || p.status === "timed_out";
        const now = p.position === current && !closed;
        const nextUp = inTransition && p.status === "pending" && phases.find((x) => x.status === "pending")?.position === p.position;
        const used = now ? usedNow : p.used_ms;
        const left = p.duration_sec * 1000 - used;
        const fill = closed ? 100 : now ? Math.min(100, (used / (p.duration_sec * 1000)) * 100) : 0;
        return (
          <div key={p.position} className="tl-iv-step" aria-current={now || nextUp ? "step" : undefined} data-status={p.status}>
            <span className="tl-iv-step-track">
              <span style={{ width: `${fill}%`, background: closed ? "var(--ok-ink)" : "var(--accent)" }} />
            </span>
            <span className="tl-iv-step-label" style={{ fontWeight: now || nextUp ? 600 : 500, color: now || nextUp ? "var(--ink)" : "var(--muted)" }}>
              {closed ? <TickIcon /> : null}
              <span>{p.name}</span>
              {closed ? <LockIcon /> : null}
              {now ? (
                <span
                  style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums", fontWeight: 600, color: left < 60000 ? "var(--warn-ink)" : "var(--muted)" }}
                  title={`${fmt(used)} used`}
                >
                  <span className="tl-sr-only">{fmt(used)} used, </span>
                  {fmt(left)} left
                </span>
              ) : nextUp ? (
                <span style={{ marginLeft: "auto", fontWeight: 600, color: "var(--accent-text)" }}>Next</span>
              ) : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}

/** Phone layout of the stepper (PhoneInterview design). */
export function CompactStepper({ phases, current, usedNow }: { phases: ClientPhase[]; current: number; usedNow: number }) {
  const cur = phases.find((p) => p.position === current);
  const prev = [...phases].reverse().find((p) => (p.status === "done" || p.status === "timed_out") && p.position < current);
  const closedCur = cur && (cur.status === "done" || cur.status === "timed_out");
  return (
    <div className="tl-iv-compact">
      <div style={{ display: "flex", gap: 4 }} aria-hidden="true">
        {phases.map((p) => {
          const closed = p.status === "done" || p.status === "timed_out";
          const now = p.position === current && !closed;
          return (
            <span key={p.position} style={{ flex: 1, height: 4, borderRadius: 4, background: closed ? "var(--ok-ink)" : "var(--line)", overflow: "hidden" }}>
              {now ? (
                <span style={{ display: "block", height: "100%", width: `${Math.min(100, (usedNow / (p.duration_sec * 1000)) * 100)}%`, background: "var(--accent)" }} />
              ) : null}
            </span>
          );
        })}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12, color: "var(--muted)" }}>
        {prev ? (
          <>
            <TickIcon />
            {prev.name}
            <span aria-hidden="true">·</span>
          </>
        ) : null}
        <strong style={{ color: "var(--ink)" }}>{cur?.name}</strong>
        {cur && !closedCur ? <span style={{ marginLeft: "auto", fontVariantNumeric: "tabular-nums" }}>{fmt(cur.duration_sec * 1000 - usedNow)} left</span> : null}
      </div>
    </div>
  );
}

export function TranscriptDrawer({ open, onClose, turns, name }: { open: boolean; onClose: () => void; turns: ClientTurn[]; name: string }) {
  return (
    <Drawer open={open} onClose={onClose} title="Transcript">
      {turns.length === 0 ? (
        <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
          Nothing yet.
        </p>
      ) : null}
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 14 }}>
        {turns.map((t) => (
          <Bubble key={t.id} who={t.role === "interviewer" ? "Assistant" : name} mine={t.role === "candidate"} text={t.content} />
        ))}
      </ol>
    </Drawer>
  );
}

export function Bubble({ who, mine, text, small }: { who?: string; mine: boolean; text: string; small?: boolean }) {
  return (
    <li style={{ display: "flex", flexDirection: "column", gap: 4, alignItems: mine ? "flex-end" : "flex-start" }}>
      {who ? <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>{who}</span> : null}
      <span
        style={{
          fontSize: small ? 13 : 14,
          lineHeight: small ? 1.45 : 1.5,
          background: mine ? "var(--accent)" : "var(--soft-2)",
          color: mine ? "#FFFFFF" : "var(--ink)",
          padding: small ? "8px 10px" : "10px 12px",
          borderRadius: small ? 10 : 12,
          maxWidth: small ? "90%" : "92%",
        }}
      >
        {text === "(skipped)" ? "Skipped" : text}
      </span>
    </li>
  );
}

export function MicPill({ muted, mode, onToggle }: { muted: boolean; mode: OrbMode; onToggle: () => void }) {
  const aria = muted ? "Unmute microphone" : "Mute microphone";
  return (
    <div
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 10,
        border: "1px solid var(--line-strong)",
        borderRadius: 999,
        padding: "6px 6px 6px 14px",
        background: "var(--surface)",
      }}
    >
      {!muted ? (
        <span className={`tl-mini tl-mic-meter ${mode === "answering" ? "" : "tl-mic-idle"}`} aria-hidden="true">
          <span />
          <span />
          <span />
        </span>
      ) : null}
      <span style={{ fontSize: 14, fontWeight: 600, color: LOOK[muted ? "paused" : mode].fg }}>{muted ? "Mic muted" : "Mic on"}</span>
      <button type="button" className="tl-icon-btn" onClick={onToggle} aria-label={aria} title={aria} aria-pressed={muted} style={{ borderRadius: 999 }}>
        {muted ? (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <path d="M3 3l18 18M9 9v2a3 3 0 0 0 5 2.2M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3" />
          </svg>
        ) : (
          <MicIcon />
        )}
      </button>
    </div>
  );
}

export function CountdownRing({ count, total, size = 52 }: { count: number; total: number; size?: number }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <svg width={size} height={size} viewBox="0 0 52 52" role="img" aria-label={`Starting in ${count} seconds`}>
      <circle cx="26" cy="26" r={r} fill="none" stroke="currentColor" strokeWidth={5} style={{ color: "var(--line)" }} />
      <circle
        cx="26"
        cy="26"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth={5}
        strokeLinecap="round"
        strokeDasharray={c.toFixed(1)}
        strokeDashoffset={(c * (1 - count / Math.max(1, total))).toFixed(1)}
        transform="rotate(-90 26 26)"
        style={{ color: "var(--accent)", transition: "stroke-dashoffset 1s linear" }}
      />
      <text x="26" y="31" textAnchor="middle" fontSize="15" fontWeight="700" fill="currentColor" fontFamily="Inter, sans-serif">
        {count}
      </text>
    </svg>
  );
}

export function TimerRing({ left, total, running }: { left: number; total: number; running: boolean }) {
  const r = 27;
  const c = 2 * Math.PI * r;
  const secs = Math.max(0, Math.ceil(left / 1000));
  return (
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={running ? `${secs} seconds left` : `${secs} seconds, starts after the reading`}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="currentColor" strokeWidth={6} style={{ color: "var(--line)" }} />
      <circle
        cx="32"
        cy="32"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth={6}
        strokeLinecap="round"
        strokeDasharray={c.toFixed(1)}
        strokeDashoffset={(c * (1 - left / total)).toFixed(1)}
        transform="rotate(-90 32 32)"
        style={{ transition: "stroke-dashoffset .5s linear" }}
      />
      <text x="32" y="37" textAnchor="middle" fontSize="16" fontWeight="700" fill="currentColor" fontFamily="Inter, sans-serif">
        {secs}s
      </text>
    </svg>
  );
}

export function TransitionStage(p: {
  kind: "done" | "timeout";
  fromName: string;
  nextName: string;
  nextKindLabel: string;
  nextIndex: number;
  total: number;
  extras: string[];
  line: string;
  count: number;
  totalCount: number;
  speaking: boolean;
  busy: boolean;
  onStart: () => void;
}) {
  const done = p.kind === "done";
  return (
    <main
      id="main"
      style={{
        flex: 1,
        width: "100%",
        maxWidth: 640,
        margin: "0 auto",
        padding: "56px 24px 64px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 22,
        textAlign: "center",
      }}
      data-stage="transition"
    >
      <span className="tl-phase-badge" style={{ background: done ? "var(--ok-tint)" : "var(--warn-tint)", color: done ? "var(--ok-ink)" : "var(--warn-ink)" }}>
        {done ? <TickIcon size={34} color="currentColor" /> : <HourglassIcon />}
      </span>
      <div role="status" style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "center" }}>
        <h1 className="tl-h1">{done ? `${p.fromName} complete` : `Time's up for ${p.fromName}`}</h1>
        <p style={{ margin: 0, fontSize: 15, color: "var(--muted)" }}>
          {done ? "Your answers are saved. This section is now closed." : "Your answers so far are saved. This section is now closed."}
        </p>
      </div>
      <section className="tl-card" style={{ width: "100%", display: "flex", flexDirection: "column", gap: 14, textAlign: "left", padding: 22 }}>
        <span style={{ fontSize: 12, fontWeight: 600, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--muted)" }}>
          Up next · {p.nextIndex} of {p.total}
        </span>
        <span style={{ fontSize: 22, fontWeight: 700, letterSpacing: "-0.02em" }}>{p.nextName}</span>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          <span className="tl-pill tl-pill-indigo">{p.nextKindLabel}</span>
          {p.extras.map((x) => (
            <span key={x} className="tl-pill tl-pill-grey">
              {x}
            </span>
          ))}
        </div>
        <div style={{ display: "flex", gap: 12, alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          <span className={`tl-mini ${p.speaking ? "" : "tl-mic-idle"}`} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span style={{ fontSize: 14, color: "var(--ink-2)", fontStyle: "italic" }}>&ldquo;{p.line}&rdquo;</span>
        </div>
      </section>
      <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "center" }}>
        <CountdownRing count={p.count} total={p.totalCount} />
        <button type="button" className="tl-btn tl-btn-primary tl-btn-lg" onClick={p.onStart} aria-busy={p.busy} disabled={p.busy}>
          Start now
        </button>
      </div>
      <p style={{ margin: 0, fontSize: 13, color: "var(--muted)", display: "flex", alignItems: "center", gap: 6 }}>
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
          <rect x="5" y="11" width="14" height="10" rx="2" />
          <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
        Finished sections can&apos;t be reopened.
      </p>
    </main>
  );
}

export function ReconnectOverlay() {
  return (
    <div className="tl-reconnect" role="alertdialog" aria-modal="true" aria-labelledby="rc-title" style={{ position: "fixed" }}>
      <div className="tl-modal" style={{ alignItems: "center", textAlign: "center" }}>
        <Spinner large />
        <h2 id="rc-title">Reconnecting…</h2>
        <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
          Your timer is paused. Stay on this page.
        </p>
      </div>
    </div>
  );
}

/** Blocks the interview while the candidate is out of full screen, on another tab or in another app. */
export function AwayOverlay({
  reason,
  live,
  canFullscreen,
  onReturn,
}: {
  reason: "fullscreen_exit" | "tab_hidden" | "window_blur";
  live: boolean;
  canFullscreen: boolean;
  onReturn: () => void;
}) {
  const title = reason === "fullscreen_exit" ? "You left full screen" : reason === "tab_hidden" ? "You left the interview" : "You switched to another app";
  return (
    <div className="tl-reconnect" role="alertdialog" aria-modal="true" aria-labelledby="away-title" aria-describedby="away-text" style={{ position: "fixed", zIndex: 90 }}>
      <div className="tl-modal" style={{ alignItems: "center", textAlign: "center", gap: 12 }}>
        <span
          style={{ width: 48, height: 48, borderRadius: 14, display: "grid", placeItems: "center", background: "var(--warn-tint)", color: "var(--warn-ink)" }}
          aria-hidden="true"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3M16 21h3a2 2 0 0 0 2-2v-3" />
          </svg>
        </span>
        <h2 id="away-title" style={{ margin: 0 }}>
          {title}
        </h2>
        <p id="away-text" className="tl-muted" style={{ margin: 0, fontSize: 14, maxWidth: 340, lineHeight: 1.5 }}>
          {live
            ? "Stay in full screen until the interview ends. The clock keeps running, and the employer will see that you left."
            : "Stay in full screen until the practice ends. The clock keeps running."}
        </p>
        <button type="button" className="tl-btn tl-btn-primary" onClick={onReturn} autoFocus style={{ marginTop: 4 }}>
          {canFullscreen ? "Return to full screen" : "Continue"}
        </button>
      </div>
    </div>
  );
}

export function Notice({ tone, title, children, action }: { tone: "bad" | "warn" | "info"; title: string; children?: ReactNode; action?: ReactNode }) {
  const fg = tone === "bad" ? "var(--bad-ink)" : tone === "warn" ? "var(--warn-ink)" : "var(--info-ink)";
  const bg = tone === "bad" ? "var(--bad-tint)" : tone === "warn" ? "var(--warn-tint)" : "var(--info-tint)";
  return (
    <div role="status" className="tl-iv-notice" style={{ background: bg, borderColor: bg }}>
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={fg} strokeWidth={2.2} strokeLinecap="round" aria-hidden="true" style={{ flex: "none", marginTop: 1 }}>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 8v5M12 16.5v.5" />
      </svg>
      <div style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 15, fontWeight: 600, color: fg }}>{title}</span>
        {children ? <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.5 }}>{children}</span> : null}
      </div>
      {action}
    </div>
  );
}

/** Which language the candidate answers in by voice: the interview's, or English. */
export function AnswerLang({ lang, english, onChange }: { lang: string; english: boolean; onChange: (english: boolean) => void }) {
  return (
    <div className="tl-iv-anslang" role="group" aria-label="I'm answering in">
      <span className="tl-iv-anslang-k">Answering in</span>
      <button type="button" aria-pressed={!english} onClick={() => onChange(false)}>
        {lang}
      </button>
      <button type="button" aria-pressed={english} onClick={() => onChange(true)}>
        English
      </button>
    </div>
  );
}
