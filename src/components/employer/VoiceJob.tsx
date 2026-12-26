"use client";
import { useEffect, useRef, useState } from "react";
import { MicIcon, PauseIcon, PlayIcon } from "./icons";
import { toWav16k } from "./wav";

const MAX_SEC = 120;

type SR = {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const recognitionCtor = (): (new () => SR) | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};

type Written = { title: string; markdown: string; missing: string[] };
type Phase = "idle" | "recording" | "recorded" | "writing" | "review";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/**
 * Post a job by voice. Records up to 2 minutes; the browser's own speech recognition runs alongside
 * (free) as the fallback transcript. The server transcribes with the admin's chosen service and the
 * Assistant drafts the job description, which the employer edits before it is read.
 */
export function VoiceJob({ onUse }: { onUse: (text: string) => void }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [sec, setSec] = useState(0);
  const [err, setErr] = useState("");
  const [live, setLive] = useState("");
  const [playing, setPlaying] = useState(false);
  const [jd, setJd] = useState<Written | null>(null);
  const [text, setText] = useState("");

  const rec = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const blob = useRef<Blob | null>(null);
  const url = useRef<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const sr = useRef<SR | null>(null);
  const finals = useRef("");
  const listening = useRef(false);
  const started = useRef(0);
  const timer = useRef<number | null>(null);

  const cleanup = () => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    listening.current = false;
    sr.current?.abort();
    sr.current = null;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
  };
  useEffect(
    () => () => {
      cleanup();
      if (url.current) URL.revokeObjectURL(url.current);
    },
    [],
  );

  const stop = () => {
    if (rec.current?.state === "recording") rec.current.stop();
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    listening.current = false;
    sr.current?.stop();
  };

  const start = async () => {
    setErr("");
    setLive("");
    finals.current = "";
    chunks.current = [];
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setErr("Allow the microphone to record, or paste the text instead.");
      return;
    }
    const mr = new MediaRecorder(stream.current);
    rec.current = mr;
    mr.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
    mr.onstop = () => {
      blob.current = new Blob(chunks.current, { type: mr.mimeType || "audio/webm" });
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(blob.current);
      cleanup();
      setPhase("recorded");
    };
    mr.start(1000);

    // Free fallback transcript from the browser, where supported. Chrome stops after silences: restart.
    const Ctor = recognitionCtor();
    if (Ctor) {
      const r = new Ctor();
      r.continuous = true;
      r.interimResults = true;
      r.lang = navigator.language || "en-GB";
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finals.current += `${res[0].transcript.trim()} `;
          else interim += res[0].transcript;
        }
        setLive(`${finals.current}${interim}`.trim());
      };
      r.onerror = () => {};
      r.onend = () => {
        if (listening.current) {
          try {
            r.start();
          } catch {
            /* already started */
          }
        }
      };
      sr.current = r;
      listening.current = true;
      try {
        r.start();
      } catch {
        /* ignore */
      }
    }

    started.current = Date.now();
    setSec(0);
    setPhase("recording");
    timer.current = window.setInterval(() => {
      const s = (Date.now() - started.current) / 1000;
      setSec(s);
      if (s >= MAX_SEC) stop();
    }, 250);
  };

  const toggleplay = () => {
    if (!url.current) return;
    if (!audio.current) {
      audio.current = new Audio(url.current);
      audio.current.onended = () => setPlaying(false);
    }
    if (audio.current.src !== url.current) audio.current.src = url.current;
    if (playing) {
      audio.current.pause();
      setPlaying(false);
    } else {
      void audio.current.play();
      setPlaying(true);
    }
  };

  const write = async () => {
    if (!blob.current) return;
    audio.current?.pause();
    setPlaying(false);
    setErr("");
    setPhase("writing");
    const fd = new FormData();
    fd.set("transcript", finals.current.trim() || live);
    try {
      fd.set("audio", await toWav16k(blob.current), "speech.wav");
    } catch {
      /* can't convert here: the browser transcript is still sent */
    }
    const res = await fetch("/api/employer/jobs/voice", { method: "POST", body: fd }).catch(() => null);
    const out = (await res?.json().catch(() => null)) as (Written & { error?: string }) | null;
    if (!res?.ok || !out || out.error) {
      setErr(out?.error ?? "Something went wrong. Please try again.");
      setPhase("recorded");
      return;
    }
    setJd(out);
    setText(out.markdown);
    setPhase("review");
  };

  const again = () => {
    audio.current?.pause();
    audio.current = null;
    setPlaying(false);
    setJd(null);
    setText("");
    setPhase("idle");
  };

  return (
    <section className="tl-card emp-voice" aria-live="polite">
      {phase === "idle" ? (
        <>
          <button type="button" className="emp-voice-rec" onClick={start} aria-label="Start recording">
            <MicIcon size={22} />
          </button>
          <b>Describe the job out loud</b>
          <span className="tl-muted">What the person will do, the skills you need, where, and the pay. Up to 2 minutes.</span>
        </>
      ) : phase === "recording" ? (
        <>
          <button type="button" className="emp-voice-rec" data-on="true" onClick={stop} aria-label="Stop recording">
            <span className="emp-voice-stop" />
          </button>
          <b className="emp-voice-time">
            {clock(sec)} <span className="tl-muted">/ {clock(MAX_SEC)}</span>
          </b>
          <div className="tl-progress" style={{ width: 220 }} aria-hidden="true">
            <span style={{ width: `${Math.min(100, (sec / MAX_SEC) * 100)}%` }} />
          </div>
          {live ? <p className="emp-voice-live">{live.length > 240 ? `…${live.slice(-240)}` : live}</p> : <span className="tl-muted">Listening…</span>}
        </>
      ) : phase === "recorded" ? (
        <>
          <button type="button" className="emp-voice-rec emp-voice-play" onClick={toggleplay} aria-label={playing ? "Pause" : "Play recording"}>
            {playing ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
          </button>
          <b>Recording ready · {clock(sec)}</b>
          <div className="emp-voice-actions">
            <button type="button" className="tl-btn tl-btn-secondary" onClick={again}>
              Record again
            </button>
            <button type="button" className="tl-btn tl-btn-primary" onClick={write}>
              Write job description
            </button>
          </div>
        </>
      ) : phase === "writing" ? (
        <>
          <span className="tl-loader">
            <span className="tl-loader-mark" />
          </span>
          <b>Writing your job description</b>
          <div className="tl-progress tl-progress-indeterminate" style={{ width: 220 }} aria-hidden="true">
            <span />
          </div>
        </>
      ) : jd ? (
        <div className="emp-voice-review">
          <label className="tl-label">
            {jd.title}
            <textarea rows={14} value={text} onChange={(e) => setText(e.target.value)} />
          </label>
          {jd.missing.length ? (
            <div className="emp-voice-missing">
              <span className="tl-muted">Not mentioned</span>
              {jd.missing.map((m) => (
                <span key={m} className="tl-pill tl-pill-warn">
                  {m}
                </span>
              ))}
            </div>
          ) : null}
          <div className="emp-voice-actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="tl-btn tl-btn-ghost" onClick={again}>
              Record again
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={text.trim().length < 40} onClick={() => onUse(`# ${jd.title}\n\n${text.trim()}`)}>
              Read it
            </button>
          </div>
        </div>
      ) : null}
      {err ? (
        <p className="tl-error" role="alert" style={{ margin: 0 }}>
          {err}
        </p>
      ) : null}
    </section>
  );
}
