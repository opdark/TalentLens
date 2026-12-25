"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/** Live microphone level (0..1) from a stream, or from its own getUserMedia call. */
export function useMicMeter() {
  const [level, setLevel] = useState(0);
  const [state, setState] = useState<"idle" | "asking" | "on" | "blocked">("idle");
  const [heard, setHeard] = useState(false);
  const raf = useRef<number | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const own = useRef<MediaStream | null>(null);

  const stop = useCallback(() => {
    if (raf.current) cancelAnimationFrame(raf.current);
    raf.current = null;
    ctx.current?.close().catch(() => {});
    ctx.current = null;
    own.current?.getTracks().forEach((t) => t.stop());
    own.current = null;
  }, []);

  const attach = useCallback(
    (stream: MediaStream) => {
      if (raf.current) cancelAnimationFrame(raf.current);
      ctx.current?.close().catch(() => {});
      const ac = new AudioContext();
      ctx.current = ac;
      const an = ac.createAnalyser();
      an.fftSize = 512;
      ac.createMediaStreamSource(stream).connect(an);
      const buf = new Uint8Array(an.fftSize);
      const loop = () => {
        an.getByteTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) {
          const v = (buf[i] - 128) / 128;
          sum += v * v;
        }
        const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4);
        setLevel((l) => l * 0.6 + rms * 0.4);
        if (rms > 0.08) setHeard(true);
        raf.current = requestAnimationFrame(loop);
      };
      loop();
      setState("on");
    },
    [],
  );

  const start = useCallback(async () => {
    setState("asking");
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      own.current?.getTracks().forEach((t) => t.stop());
      own.current = s;
      attach(s);
      return s;
    } catch {
      setState("blocked");
      return null;
    }
  }, [attach]);

  useEffect(() => stop, [stop]);
  return { level, state, heard, start, stop, attach };
}

/** Bars for a level meter (16 bars as in the Check design). */
export function meterBars(level: number, n = 16): { h: string; on: boolean }[] {
  const lit = Math.round(level * n);
  return Array.from({ length: n }, (_, i) => ({ h: `${20 + ((i * 37) % 70)}%`, on: i < lit }));
}

export function browserInfo(): { name: string; device: string; speech: boolean; media: boolean } {
  const ua = navigator.userAgent;
  const name = /Edg\//.test(ua)
    ? `Edge ${ua.match(/Edg\/(\d+)/)?.[1] ?? ""}`
    : /Chrome\//.test(ua)
      ? `Chrome ${ua.match(/Chrome\/(\d+)/)?.[1] ?? ""}`
      : /Firefox\//.test(ua)
        ? `Firefox ${ua.match(/Firefox\/(\d+)/)?.[1] ?? ""}`
        : /Safari\//.test(ua)
          ? `Safari ${ua.match(/Version\/(\d+)/)?.[1] ?? ""}`
          : "Browser";
  const device = /Mobi|Android|iPhone/.test(ua) ? "mobile" : "desktop";
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return { name: name.trim(), device, speech: !!(w.SpeechRecognition || w.webkitSpeechRecognition), media: !!navigator.mediaDevices?.getUserMedia };
}

/** Median round trip to the ping endpoint (ms), or null when unreachable. */
export async function measureRtt(samples = 3, sessionId?: string): Promise<number | null> {
  const out: number[] = [];
  for (let i = 0; i < samples; i++) {
    const t = performance.now();
    try {
      const ctl = new AbortController();
      const to = setTimeout(() => ctl.abort(), 4000);
      const r = await fetch(`/api/interview/ping${sessionId && i === 0 ? `?s=${sessionId}` : ""}`, { cache: "no-store", signal: ctl.signal });
      clearTimeout(to);
      if (r.ok) out.push(performance.now() - t);
    } catch {}
  }
  if (!out.length) return null;
  out.sort((a, b) => a - b);
  return Math.round(out[Math.floor(out.length / 2)]);
}

export function signalLevel(rtt: number | null): 0 | 1 | 2 | 3 | 4 {
  if (rtt == null) return 0;
  if (rtt < 150) return 4;
  if (rtt < 350) return 3;
  if (rtt < 800) return 2;
  return 1;
}

/** Plays a short two-note chime through the speakers. */
export function playChime() {
  const ac = new AudioContext();
  const g = ac.createGain();
  g.connect(ac.destination);
  g.gain.value = 0.0001;
  [660, 880].forEach((f, i) => {
    const o = ac.createOscillator();
    o.frequency.value = f;
    o.connect(g);
    const t = ac.currentTime + i * 0.25;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.25, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    o.start(t);
    o.stop(t + 0.25);
  });
  setTimeout(() => ac.close().catch(() => {}), 900);
}
