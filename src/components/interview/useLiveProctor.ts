"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { checkFrame, screenExtended } from "./proctor";

export type FaceState = "ok" | "none" | "two" | "blur" | "away" | "loading" | "off";
export type ProctorNotice = { kind: "two" | "none" | "blur" | "away" | "screen" | "tab"; title: string; text: string; tone: "bad" | "warn" };

const NOTICES: Record<ProctorNotice["kind"], Omit<ProctorNotice, "kind">> = {
  two: { title: "Two faces in view", text: "Make sure you are alone. This is noted for a person to review.", tone: "bad" },
  none: { title: "We can't see you", text: "Face the camera so we can see you.", tone: "warn" },
  blur: { title: "We can't see you clearly", text: "Face the light and check your camera.", tone: "warn" },
  screen: { title: "Extra screen connected", text: "Disconnect the extra screen to continue fairly.", tone: "bad" },
  tab: { title: "You left the interview tab", text: "Stay on this tab until the interview ends.", tone: "warn" },
  away: { title: "Look at the screen", text: "Keep your eyes on the interview while you answer.", tone: "warn" },
};
/** Practice is private: same reminders, without "noted for review". */
const PRACTICE_TEXT: Partial<Record<ProctorNotice["kind"], string>> = {
  two: "Make sure you are alone, as you would be in the real interview.",
  screen: "Use one screen, as you would in the real interview.",
};

/**
 * Camera checks during a session (live and practice): self-view, face count, focus and looking away.
 * Only live sessions log events for the employer (`log`); practice just shows the reminders.
 * Continuous proctoring for live sessions: samples a camera frame every ~3 s for face count and
 * focus, watches tab switches and extra screens, and posts events. Never blocks; never uploads video.
 */
export function useLiveProctor(sessionId: string, enabled: boolean, log = true) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /** Callback ref: the self-view can mount and unmount as the stages change. */
  const attachVideo = useCallback((el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && streamRef.current && el.srcObject !== streamRef.current) {
      el.srcObject = streamRef.current;
      void el.play().catch(() => {});
    }
  }, []);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [face, setFace] = useState<FaceState>("loading");
  const [notice, setNotice] = useState<ProctorNotice | null>(null);
  const streak = useRef<{ kind: string; n: number }>({ kind: "ok", n: 0 });
  const lastSent = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!enabled) return;
    let stop = false;
    let stream: MediaStream | null = null;
    canvas.current = document.createElement("canvas");
    const post = (kind: string, detail: Record<string, unknown> = {}) => {
      if (!log) return;
      const t = Date.now();
      if (t - (lastSent.current[kind] ?? 0) < 30000) return;
      lastSent.current[kind] = t;
      void fetch(`/api/interview/${sessionId}/proctor`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, detail }), keepalive: true }).catch(() => {});
    };
    const show = (k: ProctorNotice["kind"] | null) => setNotice(k ? { kind: k, ...NOTICES[k], ...(!log && PRACTICE_TEXT[k] ? { text: PRACTICE_TEXT[k]! } : {}) } : null);

    (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
        if (stop) return stream.getTracks().forEach((t) => t.stop());
        streamRef.current = stream;
        if (videoRef.current && stream) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
      } catch {
        setFace("off");
        post("no_face", { reason: "camera_blocked" });
      }
    })();

    const sample = async () => {
      const v = videoRef.current;
      // The self-view element can mount after the camera starts (e.g. after "Continue"): attach lazily.
      if (v && stream && v.srcObject !== stream) {
        v.srcObject = stream;
        await v.play().catch(() => {});
      }
      if (stop || !v || !v.videoWidth || !canvas.current) return;
      try {
        const r = await checkFrame(v, canvas.current);
        const kind = r.faces === 0 ? "none" : r.faces > 1 ? "two" : !r.sharp ? "blur" : r.lookingAway ? "away" : "ok";
        streak.current = streak.current.kind === kind ? { kind, n: streak.current.n + 1 } : { kind, n: 1 };
        setFace(kind as FaceState);
        if (kind === "ok") {
          setNotice((n) => (n && ["two", "none", "blur", "away"].includes(n.kind) ? null : n));
        } else if (streak.current.n >= 2) {
          show(kind as ProctorNotice["kind"]);
          post(kind === "none" ? "no_face" : kind === "two" ? "multiple_faces" : kind === "away" ? "looking_away" : "out_of_focus", { faces: r.faces, sharpness: r.sharpness });
        }
      } catch {
        /* detector unavailable: keep going */
      }
    };
    const iv = setInterval(sample, 2000); // 2 samples in a row (~4 s) before a reminder

    // Leaving full screen, tab switches and app switches are handled by useFocusLock (blocking overlay + timed events).
    const scr = async () => {
      if (await screenExtended()) {
        show("screen");
        post("external_monitor", {});
      } else setNotice((n) => (n?.kind === "screen" ? null : n));
    };
    const siv = setInterval(scr, 10000);
    void scr();

    return () => {
      stop = true;
      clearInterval(iv);
      clearInterval(siv);
      stream?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [enabled, sessionId, log]);

  return { videoRef: attachVideo, face, notice, dismiss: () => setNotice(null) };
}
