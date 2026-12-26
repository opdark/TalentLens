"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal, Select } from "@/components/ui";
import { langOf } from "@/lib/languages";
import { CheckRowIcon, ShieldIcon } from "./icons";
import { browserInfo, measureRtt, meterBars, playChime, useMicMeter } from "./media";
import { checkFrame, screenExtended } from "./proctor";
import "./interview.css";

type Tone = "ok" | "bad" | "info" | "warn";
const TONES: Record<Tone, { ink: string; tint: string; icon: string; pill: string }> = {
  ok: { ink: "var(--ok-ink)", tint: "var(--ok-tint)", icon: "M5 12l5 5L20 7", pill: "tl-pill tl-pill-ok" },
  bad: { ink: "var(--bad-ink)", tint: "var(--bad-tint)", icon: "M6 6l12 12M18 6L6 18", pill: "tl-pill tl-pill-bad" },
  info: { ink: "var(--info-ink)", tint: "var(--info-tint)", icon: "M12 8v5M12 16.5v.5", pill: "tl-pill tl-pill-info" },
  warn: { ink: "var(--warn-ink)", tint: "var(--warn-tint)", icon: "M12 8v5M12 16.5v.5", pill: "tl-pill tl-pill-warn" },
};

type Row = { key: string; name: string; tone: Tone; status: string; detail: string; retry?: boolean; camera?: boolean; mic?: boolean; required: boolean };

type Face = { state: "loading" | "ok" | "none" | "many" | "blur" | "error" | "off"; faces: number };

export function CheckClient({
  sessionId,
  live,
  verifiedAt,
  mode,
  resuming,
  language,
  languages,
}: {
  sessionId: string;
  live: boolean;
  verifiedAt: string | null;
  mode: "voice" | "text";
  resuming: boolean;
  language: string;
  languages: string[];
}) {
  const [lang, setLang] = useState(language);
  const [langBusy, setLangBusy] = useState(false);
  const [langError, setLangError] = useState<string | null>(null);
  const pickLanguage = async (code: string) => {
    if (code === lang) return;
    const before = lang;
    setLang(code);
    setLangBusy(true);
    setLangError(null);
    try {
      const r = await fetch(`/api/interview/${sessionId}/language`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language: code }),
        cache: "no-store",
      });
      if (!r.ok) {
        setLang(before);
        setLangError(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? "Couldn't change the language. Try again.");
      }
    } catch {
      setLang(before);
      setLangError("Couldn't change the language. Try again.");
    } finally {
      setLangBusy(false);
    }
  };
  // Start preparing the interview (questions, scenarios) while the candidate does the checks.
  useEffect(() => {
    if (resuming) return;
    void fetch(`/api/interview/${sessionId}/prepare`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}", cache: "no-store", keepalive: true }).catch(
      () => {},
    );
  }, [sessionId, resuming]);
  const router = useRouter();
  const mic = useMicMeter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cam, setCam] = useState<"asking" | "on" | "blocked">("asking");
  const [face, setFace] = useState<Face>({ state: "loading", faces: 0 });
  const [screen, setScreen] = useState<"checking" | "single" | "extended">("checking");
  const [rtt, setRtt] = useState<number | null | "checking">("checking");
  const [speaker, setSpeaker] = useState<"untested" | "played">("untested");
  const [browser, setBrowser] = useState<ReturnType<typeof browserInfo> | null>(null);
  const [consent, setConsent] = useState(false);
  const [verify, setVerify] = useState<{ state: "no" | "busy" | "done"; at: string | null; ref?: string; error?: string }>({ state: verifiedAt ? "done" : "no", at: verifiedAt });
  const [info, setInfo] = useState(false);

  const startMedia = useCallback(async () => {
    setCam("asking");
    streamRef.current?.getTracks().forEach((t) => t.stop());
    let s: MediaStream | null = null;
    try {
      s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true }, video: { width: 640, height: 480, facingMode: "user" } });
    } catch {
      try {
        s = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch {}
    }
    streamRef.current = s;
    if (s?.getAudioTracks().length) mic.attach(s);
    else await mic.start();
    if (s?.getVideoTracks().length && videoRef.current) {
      videoRef.current.srcObject = s;
      await videoRef.current.play().catch(() => {});
      setCam("on");
    } else {
      setCam("blocked");
      setFace({ state: "off", faces: 0 });
    }
  }, [mic]);

  const checkNet = useCallback(async () => {
    setRtt("checking");
    setRtt(await measureRtt(5));
  }, []);

  const checkScreen = useCallback(async () => {
    setScreen("checking");
    setScreen((await screenExtended()) ? "extended" : "single");
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setBrowser(browserInfo());
      void startMedia();
      void checkNet();
      if (live) void checkScreen();
    }, 0);
    const onScreen = () => void checkScreen();
    const scr = window.screen as unknown as EventTarget;
    if (live) scr.addEventListener?.("change", onScreen);
    return () => {
      clearTimeout(t);
      if (live) scr.removeEventListener?.("change", onScreen);
      streamRef.current?.getTracks().forEach((x) => x.stop());
    };
    // run once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Live: sample the camera every second for face count and focus.
  useEffect(() => {
    if (!live || cam !== "on") return;
    let stop = false;
    const tick = async () => {
      const v = videoRef.current;
      const c = canvasRef.current;
      if (!v || !c || stop) return;
      try {
        const r = await checkFrame(v, c);
        if (stop) return;
        setFace({ faces: r.faces, state: r.faces === 0 ? "none" : r.faces > 1 ? "many" : !r.sharp ? "blur" : "ok" });
      } catch {
        if (!stop) setFace({ state: "error", faces: 0 });
      }
    };
    const id = setInterval(tick, 1000);
    void tick();
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [live, cam]);

  const textMode = mode === "text" && !live;
  const micTone: Tone = mic.state === "blocked" ? (textMode ? "info" : "bad") : mic.heard ? "ok" : textMode ? "info" : "warn";
  const rows: Row[] = [];
  if (live) {
    rows.push(
      screen === "extended"
        ? { key: "screen", name: "Single screen", tone: "bad", status: "Failed", detail: "Disconnect the extra screen to continue", retry: true, required: true }
        : {
            key: "screen",
            name: "Single screen",
            tone: screen === "single" ? "ok" : "info",
            status: screen === "single" ? "Passed" : "Checking",
            detail: "One display",
            retry: true,
            required: true,
          },
      { key: "fs", name: "Fullscreen", tone: "info", status: "On start", detail: "Turns on when you start.", required: false },
    );
  }
  const faceRow: Record<Face["state"], [Tone, string, string]> = {
    loading: ["info", "Checking", "Look at the camera."],
    ok: ["ok", "Passed", "One face, in focus. Not recorded."],
    none: ["bad", "Failed", "We can't see a face. Face the camera."],
    many: ["bad", "Failed", `${face.faces} faces in view. Make sure you are alone.`],
    blur: ["warn", "Out of focus", "Face the light and wipe the lens."],
    error: ["bad", "Failed", "The face check could not load. Check your connection."],
    off: ["bad", "Blocked", "Allow the camera in your browser, then check again."],
  };
  if (live) {
    const [tone, status, detail] = faceRow[face.state];
    rows.push({ key: "face", name: "Face check", tone, status, detail, camera: true, retry: true, required: true });
  } else {
    rows.push({
      key: "cam",
      name: "Camera",
      tone: cam === "on" ? "ok" : cam === "asking" ? "info" : "info",
      status: cam === "on" ? "Working" : cam === "asking" ? "Checking" : "Off",
      detail: cam === "on" ? "Shows your video and a nudge if you look away. Never recorded." : "Optional for practice.",
      camera: true,
      retry: true,
      required: false,
    });
  }
  rows.push({
    key: "mic",
    name: "Microphone",
    tone: micTone,
    status: mic.state === "blocked" ? "Blocked" : mic.heard ? "Passed" : "Say something",
    detail: mic.state === "blocked" ? (textMode ? "Not needed when typing." : "Allow the mic in your browser.") : mic.heard ? "Clear" : "Speak to test the level.",
    mic: mic.state === "on",
    retry: true,
    required: !textMode,
  });
  rows.push({
    key: "spk",
    name: "Speakers",
    tone: speaker === "played" ? "ok" : "info",
    status: speaker === "played" ? "Played" : "Test",
    detail: speaker === "played" ? "Heard the chime? Turn the volume up if not." : "Play a short sound.",
    retry: true,
    required: false,
  });
  rows.push({
    key: "net",
    name: "Connection",
    tone: rtt === "checking" ? "info" : rtt == null ? "bad" : rtt > 800 ? "warn" : "ok",
    status: rtt === "checking" ? "Checking" : rtt == null ? "Offline" : rtt > 800 ? "Weak" : "Passed",
    detail: rtt === "checking" ? "Measuring…" : rtt == null ? "We can't reach TalentLens." : rtt > 800 ? `${rtt} ms · you can switch to text if voice lags` : `${rtt} ms`,
    retry: true,
    required: true,
  });
  if (browser) {
    const ok = browser.media && (browser.speech || textMode);
    rows.push({
      key: "br",
      name: "Browser",
      tone: ok ? "ok" : browser.media ? "warn" : "bad",
      status: ok ? "Passed" : browser.media ? "Text only" : "Failed",
      detail: ok
        ? `${browser.name} · ${browser.device}`
        : browser.media
          ? "Voice answers need Chrome or Edge. You can type instead."
          : "Please use a recent Chrome, Edge or Safari.",
      retry: true,
      required: !browser.media,
    });
  }
  if (live) rows.push({ key: "tabs", name: "Other tabs", tone: "warn", status: "Tip", detail: "Close them and mute notifications.", required: false });

  const failing = rows.filter((r) => r.required && r.tone !== "ok" && !(r.key === "br" && r.tone === "warn"));
  const passedAll = failing.length === 0;
  const ready = passedAll && consent;
  const verified = verify.state === "done";

  const doVerify = async () => {
    setVerify({ state: "busy", at: null });
    const extended = await screenExtended();
    const r = await fetch(`/api/interview/${sessionId}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ faces: face.faces, sharp: face.state === "ok", extended, consent, mic: mic.heard }),
    });
    const j = (await r.json().catch(() => ({}))) as { at?: string; ref?: string; error?: string };
    if (r.ok) setVerify({ state: "done", at: j.at ?? new Date().toISOString(), ref: j.ref });
    else setVerify({ state: "no", at: null, error: j.error ?? "Verification failed." });
  };

  const go = async () => {
    if (live) {
      try {
        await document.documentElement.requestFullscreen?.();
      } catch {}
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    mic.stop();
    router.push(`/interview/${sessionId}${textMode ? "?mode=text" : ""}`);
  };

  function retry(key: string) {
    if (key === "screen") void checkScreen();
    else if (key === "net") void checkNet();
    else if (key === "br") setBrowser(browserInfo());
    else if (key === "spk") {
      playChime();
      setSpeaker("played");
    } else void startMedia();
  }

  const bars = meterBars(mic.level);
  const readyNote = !passedAll
    ? failing.length === 1
      ? "Fix the failed check."
      : "Fix the failed checks."
    : live && !consent && !verified
      ? "Tick the box."
      : live && verified
        ? "Fullscreen starts on click."
        : "";

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="tl-h1">Room and device check</h1>
        <p style={{ margin: 0, fontSize: 16, color: "var(--muted)" }}>
          About a minute
          {live ? (
            <>
              {" · "}
              <button
                type="button"
                onClick={() => setInfo(true)}
                style={{ border: 0, background: "transparent", color: "var(--accent-text)", fontWeight: 600, fontSize: 16, cursor: "pointer", padding: 0, fontFamily: "inherit" }}
              >
                What we monitor
              </button>
            </>
          ) : null}
        </p>
      </div>

      {languages.length > 1 ? (
        <section className="tl-card tl-iv-langpick" data-testid="check-language">
          <div style={{ flex: 1, minWidth: 0 }}>
            <h2 className="tl-h2">Interview language</h2>
            <p style={{ margin: "4px 0 0", fontSize: 14, color: "var(--muted)" }}>{langError ?? "You can change it during the interview."}</p>
          </div>
          <Select
            label="Interview language"
            value={lang}
            disabled={langBusy}
            onChange={(c) => void pickLanguage(c)}
            options={languages.map((c) => ({ value: c, label: langOf(c).native, hint: langOf(c).native !== langOf(c).name ? langOf(c).name : undefined }))}
          />
        </section>
      ) : null}

      <section className="tl-card" style={{ padding: 0, overflow: "hidden" }}>
        <div style={{ padding: "16px 20px", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <h2 className="tl-h2" style={{ flex: 1 }}>
            Checks
          </h2>
          <span role="status" style={{ fontSize: 13, fontWeight: 600, color: passedAll ? "var(--ok-ink)" : "var(--bad-ink)" }}>
            {passedAll ? "All checks passed" : `${failing.length} check${failing.length === 1 ? " needs" : "s need"} attention`}
          </span>
        </div>
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {rows.map((c) => {
            const t = TONES[c.tone];
            return (
              <li
                key={c.key}
                data-check={c.key}
                style={{ display: "flex", gap: 14, alignItems: "flex-start", padding: "16px 20px", borderBottom: "1px solid var(--line)", flexWrap: "wrap" }}
              >
                <span style={{ width: 36, height: 36, borderRadius: 10, background: t.tint, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                  <CheckRowIcon path={t.icon} color={t.ink} />
                </span>
                <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span style={{ fontSize: 15, fontWeight: 600 }}>{c.name}</span>
                    <span className={t.pill}>{c.status}</span>
                  </div>
                  <span style={{ fontSize: 14, color: "var(--muted)" }}>{c.detail}</span>
                  {c.camera ? (
                    <div style={{ display: "flex", gap: 12, alignItems: "center", marginTop: 6 }}>
                      <div
                        style={{
                          position: "relative",
                          width: 96,
                          aspectRatio: "4 / 3",
                          borderRadius: 10,
                          background: "var(--accent-tint)",
                          color: "var(--accent-ink)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 12,
                          fontWeight: 600,
                          overflow: "hidden",
                        }}
                      >
                        {cam !== "on" ? <span>Camera preview</span> : null}
                        <video
                          ref={videoRef}
                          muted
                          playsInline
                          aria-label="Camera preview"
                          style={{
                            position: "absolute",
                            inset: 0,
                            width: "100%",
                            height: "100%",
                            objectFit: "cover",
                            transform: "scaleX(-1)",
                            display: cam === "on" ? "block" : "none",
                          }}
                        />
                      </div>
                    </div>
                  ) : null}
                  {c.mic ? (
                    <div style={{ display: "flex", gap: 3, alignItems: "flex-end", height: 20, marginTop: 6 }} aria-label="Microphone level" role="img">
                      {bars.map((m, i) => (
                        <span key={i} style={{ width: 6, height: m.h, borderRadius: 2, background: m.on ? "var(--ok-ink)" : "var(--line)" }} />
                      ))}
                    </div>
                  ) : null}
                </div>
                {c.retry ? (
                  <button type="button" onClick={() => retry(c.key)} className="tl-btn tl-btn-secondary tl-btn-sm">
                    {c.key === "spk" ? "Play sound" : "Check again"}
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        <canvas ref={canvasRef} hidden />
        <div style={{ padding: "18px 20px", display: "flex", flexDirection: "column", gap: 14 }}>
          {live ? (
            <>
              {!verified ? (
                <label style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14, cursor: "pointer" }}>
                  <input type="checkbox" checked={consent} onChange={() => setConsent((c) => !c)} />
                  <span>I agree to the monitoring.</span>
                </label>
              ) : (
                <div role="status" style={{ display: "flex", gap: 12, alignItems: "center" }}>
                  <ShieldIcon />
                  <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    <span style={{ fontSize: 15, fontWeight: 600, color: "var(--ok-ink)" }}>Proctoring verified</span>
                    <span style={{ fontSize: 13, color: "var(--ink-2)" }}>
                      {verify.at ? new Date(verify.at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : ""}
                      {verify.ref ? ` · Ref ${verify.ref}` : ""}
                    </span>
                  </div>
                </div>
              )}
              {verify.error ? <span className="tl-error">{verify.error}</span> : null}
              <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                {verified ? (
                  <button type="button" onClick={go} className="tl-btn tl-btn-primary tl-btn-lg">
                    {resuming ? "Continue live interview" : "Start live interview"}
                  </button>
                ) : ready ? (
                  <button type="button" onClick={doVerify} className="tl-btn tl-btn-dark tl-btn-lg" aria-busy={verify.state === "busy"}>
                    {verify.state === "busy" ? "Verifying…" : "Verify proctoring"}
                  </button>
                ) : (
                  <button type="button" disabled aria-disabled="true" className="tl-btn tl-btn-primary tl-btn-lg">
                    Verify proctoring
                  </button>
                )}
                <span style={{ fontSize: 13, color: "var(--muted)" }}>{readyNote}</span>
              </div>
            </>
          ) : (
            <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
              <button type="button" onClick={go} className="tl-btn tl-btn-primary tl-btn-lg" disabled={!passedAll} aria-disabled={!passedAll}>
                {resuming ? "Continue practice" : "Start practice"}
              </button>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>{passedAll ? "Practice is not monitored." : readyNote}</span>
            </div>
          )}
        </div>
      </section>

      <Modal open={info} onClose={() => setInfo(false)} title="What we monitor">
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--ink-2)", display: "flex", flexDirection: "column", gap: 6 }}>
          <li>Second screen</li>
          <li>Fullscreen</li>
          <li>Tab or window switches</li>
          <li>One face, in focus</li>
        </ul>
        <h3 style={{ margin: "14px 0 8px", fontSize: 14, fontWeight: 600 }}>Never</h3>
        <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, color: "var(--ink-2)", display: "flex", flexDirection: "column", gap: 6 }}>
          <li>Video or screen recording</li>
          <li>Software installs</li>
        </ul>
        <p style={{ margin: "14px 0 0", fontSize: 13, color: "var(--muted)" }}>
          Flags go to a person. They never reject you.{" "}
          <Link href="/account" style={{ fontWeight: 600, color: "var(--accent-text)" }}>
            Need an adjustment?
          </Link>
        </p>
      </Modal>
    </>
  );
}
