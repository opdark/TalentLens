"use client";
import { useCallback, useEffect, useRef, useState } from "react";

/* ---------- Text to speech ---------- */

/**
 * Speaks interviewer lines: server voice first (POST /api/voice/tts), then the browser's own voice.
 * speak() resolves when speech ends or is cancelled (barge-in).
 */
export function useSpeaker(sessionId: string, lang = "en-GB") {
  const langRef = useRef(lang);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  const [speaking, setSpeaking] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const token = useRef(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const done = useRef<(() => void) | null>(null);
  const cache = useRef(new Map<string, string | null>());
  const serverVoice = useRef<boolean | null>(null);

  const finish = useCallback((t: number) => {
    if (t !== token.current) return;
    setSpeaking(false);
    const d = done.current;
    done.current = null;
    d?.();
  }, []);

  const cancel = useCallback(() => {
    token.current++;
    audio.current?.pause();
    audio.current = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {}
    setSpeaking(false);
    const d = done.current;
    done.current = null;
    d?.();
  }, []);

  /**
   * Browser voice fallback. Speaks sentence by sentence (Chrome cuts utterances after ~15 s), waits a
   * tick after cancel() (Chrome can drop an utterance queued straight after it), and keeps a safety
   * timer only as a last resort: it starts when speech actually starts and is generous, so a slow
   * voice is never cut off mid-option.
   */
  const browserSpeak = useCallback(
    (text: string, t: number) => {
      const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
      const words = text.split(/\s+/).length;
      if (!synth || localStorage.getItem("tl-voice-off") === "1") {
        setTimeout(() => finish(t), localStorage.getItem("tl-voice-off") === "1" ? 400 : Math.min(6000, words * 300));
        return;
      }
      // Sentences, but keep short pieces (e.g. an option letter "A.") with the text that follows.
      const parts = (text.match(/[^.!?。！？]+[.!?。！？]+["')\]」]*|[^.!?。！？]+$/g) ?? [text])
        .map((x) => x.trim())
        .filter(Boolean)
        .reduce<string[]>((acc, x) => {
          const last = acc[acc.length - 1];
          if (last !== undefined && last.length <= 3) acc[acc.length - 1] = `${last} ${x}`;
          else acc.push(x);
          return acc;
        }, []);
      const voices = synth.getVoices();
      // A voice for the session language (exact locale first), else the browser default for it.
      const want = langRef.current;
      const base = want.split("-")[0].toLowerCase();
      const v = /^en/i.test(want)
        ? (voices.find((x) => /en-GB/i.test(x.lang) && /female|natural|google/i.test(x.name)) ?? voices.find((x) => /^en/i.test(x.lang)))
        : (voices.find((x) => x.lang.toLowerCase() === want.toLowerCase()) ?? voices.find((x) => x.lang.toLowerCase().split(/[-_]/)[0] === base));
      let i = 0;
      let safety: ReturnType<typeof setTimeout> | null = null;
      const arm = (part: string) => {
        if (safety) clearTimeout(safety);
        // ~2.5 words/s is slow speech; allow double that plus a margin before giving up on this part.
        safety = setTimeout(next, Math.max(4000, part.split(/\s+/).length * 800 + 3000));
      };
      const next = () => {
        if (t !== token.current) {
          if (safety) clearTimeout(safety);
          return;
        }
        if (i >= parts.length) {
          if (safety) clearTimeout(safety);
          finish(t);
          return;
        }
        const part = parts[i++];
        const u = new SpeechSynthesisUtterance(part);
        if (v) u.voice = v;
        u.lang = v?.lang ?? langRef.current;
        u.rate = 1;
        u.onstart = () => arm(part);
        u.onend = next;
        u.onerror = next;
        arm(part); // in case onstart never fires
        synth.speak(u);
      };
      if (synth.speaking || synth.pending) {
        synth.cancel();
        setTimeout(next, 60);
      } else next();
    },
    [finish],
  );

  const speak = useCallback(
    (text: string) =>
      new Promise<void>((resolve) => {
        cancel();
        const t = ++token.current;
        done.current = resolve;
        setSpeaking(true);
        setSpokenText(text);
        (async () => {
          let url = cache.current.get(text);
          if (url === undefined && serverVoice.current !== false && localStorage.getItem("tl-voice-off") !== "1") {
            try {
              const r = await fetch("/api/voice/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, sessionId }) });
              if (r.status === 200) {
                url = URL.createObjectURL(await r.blob());
                serverVoice.current = true;
              } else {
                url = null;
                if (r.status === 204) serverVoice.current = false;
              }
            } catch {
              url = null;
            }
            cache.current.set(text, url);
          }
          if (t !== token.current) return;
          if (url) {
            const a = new Audio(url);
            audio.current = a;
            a.onended = () => finish(t);
            a.onerror = () => browserSpeak(text, t);
            a.play().catch(() => browserSpeak(text, t));
          } else browserSpeak(text, t);
        })();
      }),
    [browserSpeak, cancel, finish, sessionId],
  );

  useEffect(() => cancel, [cancel]);
  return { speak, cancel, speaking, spokenText };
}

/* ---------- Speech to text ---------- */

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
  onstart: (() => void) | null;
};

export function speechSupported(): boolean {
  if (typeof window === "undefined") return false;
  const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/** Words of `heard` that also appear in what the interviewer is saying (echo from the speakers). */
function looksLikeEcho(heard: string, spoken: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, " ")
      .split(/\s+/)
      .filter(Boolean);
  const h = norm(heard);
  if (!h.length) return true;
  const sp = new Set(norm(spoken));
  const hits = h.filter((w) => sp.has(w)).length;
  return h.length < 2 || hits / h.length >= 0.6;
}

/**
 * Removes the interviewer's own words picked up at the start of an answer (speaker echo that the
 * recogniser finalised after the voice stopped). Needs 3+ leading words from the line to strip.
 */
export function stripEcho(heard: string, spoken: string): string {
  const words = heard.split(/\s+/).filter(Boolean);
  const sp = new Set(
    spoken
      .toLowerCase()
      .replace(/[^a-z0-9\s']/g, " ")
      .split(/\s+/)
      .filter(Boolean),
  );
  let n = 0;
  while (n < words.length && sp.has(words[n].toLowerCase().replace(/[^a-z0-9']/g, ""))) n++;
  return n >= 3 ? words.slice(n).join(" ") : heard;
}

/**
 * Always-on microphone. Calls onStart when the candidate starts speaking (for barge-in) and onTurn
 * with the full answer after `silenceMs` of quiet following speech.
 */
export function useListener(o: {
  enabled: boolean;
  silenceMs?: number;
  agentSpeaking: boolean;
  agentText: string;
  onStart: () => void;
  onTurn: (text: string) => void;
  lang?: string;
}) {
  const [status, setStatus] = useState<"off" | "on" | "blocked" | "unsupported">("off");
  const [hearing, setHearing] = useState(false);
  const [interim, setInterim] = useState("");
  const rec = useRef<SR | null>(null);
  const finalText = useRef("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const echo = useRef<{ text: string; until: number }>({ text: "", until: 0 });
  const live = useRef({ enabled: o.enabled, agentSpeaking: o.agentSpeaking, agentText: o.agentText, onStart: o.onStart, onTurn: o.onTurn, silence: o.silenceMs ?? 1600 });
  const started = useRef(false);
  const errors = useRef(0);

  useEffect(() => {
    live.current = { enabled: o.enabled, agentSpeaking: o.agentSpeaking, agentText: o.agentText, onStart: o.onStart, onTurn: o.onTurn, silence: o.silenceMs ?? 1600 };
    // Echo window: while the interviewer speaks, and 2 s after (the recogniser finalises late).
    if (o.agentSpeaking) echo.current = { text: o.agentText, until: Infinity };
    else if (echo.current.until === Infinity) echo.current = { ...echo.current, until: Date.now() + 2000 };
  });

  const reset = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    finalText.current = "";
    setInterim("");
    setHearing(false);
    started.current = false;
  }, []);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SR; webkitSpeechRecognition?: new () => SR };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      queueMicrotask(() => setStatus("unsupported"));
      return;
    }
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = true;
    // Session language when set (multilingual interviews); otherwise the browser's own.
    r.lang = o.lang || navigator.language || "en-GB";
    r.onstart = () => setStatus("on");
    r.onresult = (e) => {
      let fin = "";
      let mid = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += res[0].transcript + " ";
        else mid += res[0].transcript + " ";
      }
      const L = live.current;
      const candidateText = (finalText.current + fin + mid).trim();
      const E = echo.current;
      if ((L.agentSpeaking || Date.now() < E.until) && looksLikeEcho(candidateText, E.text || L.agentText)) return;
      if (fin) finalText.current += fin;
      setInterim((finalText.current + mid).trim());
      if (!candidateText) return;
      if (!started.current) {
        started.current = true;
        setHearing(true);
        L.onStart();
      }
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const text = stripEcho((finalText.current + " " + mid).replace(/\s+/g, " ").trim(), echo.current.text).trim();
        reset();
        if (text) live.current.onTurn(text);
      }, L.silence);
    };
    r.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") setStatus("blocked");
      else if (e.error !== "no-speech" && e.error !== "aborted") {
        errors.current++;
        if (errors.current > 4) setStatus("blocked");
      }
    };
    r.onend = () => {
      setStatus((s) => (s === "blocked" ? s : "off"));
      if (live.current.enabled && errors.current <= 4) {
        setTimeout(() => {
          if (live.current.enabled) {
            try {
              r.start();
            } catch {}
          }
        }, 250);
      }
    };
    rec.current = r;
    return () => {
      r.onend = null;
      r.abort();
      rec.current = null;
    };
  }, [reset, o.lang]);

  useEffect(() => {
    const r = rec.current;
    if (!r) return;
    if (o.enabled) {
      try {
        r.start();
      } catch {}
    } else {
      r.abort();
      queueMicrotask(reset);
    }
  }, [o.enabled, reset, o.lang]);

  return { status, hearing, interim, reset };
}

/** Reads a spoken multiple-choice answer: "B", "option two", "the second one", or the option's words. */
export function parseChoice(text: string, options: string[]): number | null {
  const t = ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")} `;
  const words = t.trim().split(" ");
  const letters: Record<string, number> = { a: 0, ay: 0, eh: 0, b: 1, be: 1, bee: 1, c: 2, see: 2, sea: 2, si: 2, d: 3, dee: 3, de: 3, e: 4 };
  const nums: Record<string, number> = {
    one: 0,
    first: 0,
    "1": 0,
    two: 1,
    second: 1,
    "2": 1,
    to: 1,
    too: 1,
    three: 2,
    third: 2,
    "3": 2,
    four: 3,
    fourth: 3,
    for: 3,
    "4": 3,
    five: 4,
    fifth: 4,
  };
  const m = t.match(/\b(?:option|answer|letter|choice|number|pick|choose|it's|its|is)\s+(\w+)/);
  if (m) {
    const k = m[1];
    if (k in letters && letters[k] < options.length) return letters[k];
    if (k in nums && nums[k] < options.length) return nums[k];
  }
  const ord = t.match(/\bthe (first|second|third|fourth|fifth|last) (?:one|option|answer)\b/);
  if (ord) return ord[1] === "last" ? options.length - 1 : Math.min(options.length - 1, nums[ord[1]]);
  if (words.length <= 3) {
    for (const w of words) {
      if (w in letters && letters[w] < options.length) return letters[w];
      if (w in nums && nums[w] < options.length && !["to", "too", "for"].includes(w)) return nums[w];
    }
  }
  // Fuzzy: most of an option's words were said
  let best = -1;
  let score = 0;
  options.forEach((o, i) => {
    const ow = o
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2);
    if (!ow.length) return;
    const hit = ow.filter((w) => t.includes(` ${w} `)).length / ow.length;
    if (hit > score) {
      score = hit;
      best = i;
    }
  });
  return score >= 0.6 ? best : null;
}

export const isConfirmWord = (text: string) => /\b(next|confirm|yes|that's it|thats it|submit|go on|continue)\b/i.test(text);
