"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/ui";
import { startPractice } from "@/app/practice/[jobId]/actions";
import { MicIcon } from "./icons";
import { useMicMeter } from "./media";

export function SetupClient(p: { jobId: string; orgName: string; sponsored: boolean; cost: number; balance: number; blocked: string | null; resumeId: string | null }) {
  const router = useRouter();
  const [mode, setMode] = useState<"voice" | "text">("voice");
  const [out, setOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const mic = useMicMeter();
  const short = !p.sponsored && !p.resumeId && p.balance < p.cost;

  const go = () => {
    setError(null);
    if (short) return setOut(true);
    start(async () => {
      mic.stop();
      const r = await startPractice({ jobId: p.jobId });
      if (r.ok) router.push(`/interview/${r.id}/check?mode=${mode}`);
      else if (r.needPoints) setOut(true);
      else setError(r.error);
    });
  };

  const bars = [6, 10, 16, 12, 18, 9, 5];
  const lit = Math.round(mic.level * bars.length * 1.4);

  return (
    <>
      <section style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <h2 className="tl-h2" style={{ flex: "1 1 120px" }}>
          Answer by
        </h2>
        <div role="group" aria-label="Answer mode" className="tl-seg">
          <button type="button" aria-pressed={mode === "voice"} onClick={() => setMode("voice")}>
            Voice
          </button>
          <button
            type="button"
            aria-pressed={mode === "text"}
            onClick={() => {
              setMode("text");
              mic.stop();
            }}
          >
            Text
          </button>
        </div>
      </section>

      {mode === "voice" ? (
        <div className="tl-card" style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", padding: "12px 14px" }}>
          <MicIcon size={18} color="var(--muted)" />
          <div aria-hidden="true" style={{ flex: "1 1 120px", display: "flex", gap: 3, alignItems: "flex-end", height: 18 }}>
            {bars.map((h, i) => (
              <span
                key={i}
                style={{
                  width: 6,
                  height: mic.state === "on" ? Math.max(4, h * Math.min(1, mic.level * 2.2)) : h,
                  background: mic.state === "on" ? (i < lit ? "var(--accent)" : "var(--accent-line)") : "var(--line-strong)",
                  borderRadius: 2,
                  transition: "height .1s",
                }}
              />
            ))}
          </div>
          <span role="status" style={{ fontSize: 13, fontWeight: 600, color: mic.state === "blocked" ? "var(--bad-ink)" : mic.heard ? "var(--ok-ink)" : "var(--muted)" }}>
            {mic.state === "blocked"
              ? "Mic blocked"
              : mic.state === "on"
                ? mic.heard
                  ? "Mic working"
                  : "Say something"
                : mic.state === "asking"
                  ? "Allow the mic"
                  : "Mic not tested"}
          </span>
          <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => (mic.state === "on" ? mic.stop() : mic.start())}>
            {mic.state === "on" ? "Stop" : "Test"}
          </button>
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
        {p.blocked && !p.resumeId ? (
          <>
            <button type="button" className="tl-btn tl-btn-primary tl-btn-lg" disabled>
              Start practice
            </button>
            <span style={{ fontSize: 14, fontWeight: 600, color: "var(--warn-ink)" }}>{p.blocked}</span>
          </>
        ) : (
          <>
            <button type="button" className="tl-btn tl-btn-primary tl-btn-lg" onClick={go} aria-busy={busy} disabled={busy} aria-haspopup={short ? "dialog" : undefined}>
              {p.resumeId ? "Continue practice" : "Start practice"}
            </button>
            {p.resumeId ? (
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>Already paid · pick up where you left off</span>
            ) : p.sponsored ? (
              <span className="tl-pill tl-pill-ok">Sponsored by {p.orgName} · free</span>
            ) : (
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
                Uses {p.cost} pts · {p.balance} left
              </span>
            )}
          </>
        )}
        {error ? <span className="tl-error">{error}</span> : null}
        <span style={{ fontSize: 13, color: "var(--muted)" }}>Answers are transcribed for feedback. No video recorded.</span>
      </div>

      <Modal
        open={out}
        onClose={() => setOut(false)}
        title={`Not enough points. You need ${p.cost}.`}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setOut(false)}>
              Not now
            </button>
            <Link href="/account?tab=points" className="tl-btn tl-btn-primary">
              Top up
            </Link>
          </>
        }
      >
        <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
          Top up to keep going.
        </p>
      </Modal>
    </>
  );
}
