"use client";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type AwayReason = "fullscreen_exit" | "tab_hidden" | "window_blur";

const noop = () => () => {};
type KeyboardLock = { lock?: (keys?: string[]) => Promise<void>; unlock?: () => void };
const keyboard = () => (navigator as Navigator & { keyboard?: KeyboardLock }).keyboard;

/**
 * Keeps the candidate in a full-screen interview while `active`.
 * Browsers never let a page trap the user (Esc and the OS app switcher always work), so this:
 *  - enters full screen and, where supported (Chromium), locks Esc so leaving needs a long press;
 *  - reports when the candidate is away: left full screen, hid the tab, or switched app;
 *  - for live sessions, logs each time away with its length (seconds) for the employer report.
 * The interview clock keeps running while away (so leaving can't be used to pause it).
 */
export function useFocusLock({ sessionId, active, live }: { sessionId: string; active: boolean; live: boolean }) {
  const [away, setAway] = useState<AwayReason | null>(null);
  const awayRef = useRef<{ reason: AwayReason; since: number } | null>(null);
  // Server render says "unsupported"; the browser's answer comes after hydration (no mismatch).
  const supported = useSyncExternalStore(
    noop,
    () => !!document.fullscreenEnabled,
    () => false,
  );

  const post = useCallback(
    (kind: AwayReason, seconds: number) => {
      if (!live) return;
      void fetch(`/api/interview/${sessionId}/proctor`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, detail: { seconds } }),
        keepalive: true,
      }).catch(() => {});
    },
    [live, sessionId],
  );

  const enter = useCallback(async () => {
    try {
      if (document.fullscreenEnabled && !document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: "hide" });
      await keyboard()?.lock?.(["Escape"]);
    } catch {
      /* not allowed (no user gesture) or unsupported: the overlay offers a button */
    }
  }, []);

  const exit = useCallback(async () => {
    keyboard()?.unlock?.();
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
    } catch {}
  }, []);

  useEffect(() => {
    if (!active) {
      awayRef.current = null;
      const t = setTimeout(() => setAway(null), 0);
      return () => clearTimeout(t);
    }
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    const check = () => {
      const reason: AwayReason | null =
        document.visibilityState === "hidden" ? "tab_hidden" : supported && !document.fullscreenElement ? "fullscreen_exit" : !document.hasFocus() ? "window_blur" : null;
      const cur = awayRef.current;
      if (reason && !cur) {
        awayRef.current = { reason, since: Date.now() };
        setAway(reason);
      } else if (!reason && cur) {
        post(cur.reason, Math.round((Date.now() - cur.since) / 1000));
        awayRef.current = null;
        setAway(null);
      } else if (reason && cur && reason !== cur.reason && reason === "tab_hidden") {
        // Escalate (e.g. left full screen, then switched tab): keep the start time.
        awayRef.current = { reason, since: cur.since };
        setAway(reason);
      }
    };
    // Window blur also fires for brief system prompts; give it a moment before counting.
    const onBlur = () => {
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(check, 1500);
    };
    const onFocus = () => {
      if (blurTimer) clearTimeout(blurTimer);
      check();
    };
    // Closing the tab while away: log what we have.
    const onHide = () => {
      const cur = awayRef.current;
      if (cur) post(cur.reason, Math.round((Date.now() - cur.since) / 1000));
    };

    document.addEventListener("fullscreenchange", check);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onHide);
    const first = setTimeout(check, 800); // after the entry request settles
    return () => {
      clearTimeout(first);
      if (blurTimer) clearTimeout(blurTimer);
      document.removeEventListener("fullscreenchange", check);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onHide);
    };
  }, [active, supported, post]);

  return { away, enter, exit, supported };
}
