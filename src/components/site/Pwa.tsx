"use client";
import { useEffect, useState } from "react";
import s from "./site.module.css";

type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "tl-install-dismissed";

/** Registers the service worker and shows a dismissible install banner when the browser offers one. */
export function Pwa() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    } else if ("serviceWorker" in navigator && localStorage.getItem("tl-sw-dev") === "1") {
      // Opt-in in dev (the dev server's assets change constantly): localStorage.setItem('tl-sw-dev','1')
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      try {
        if (localStorage.getItem(DISMISS_KEY)) return;
      } catch {}
      setEvt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => setEvt(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!evt) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    setEvt(null);
  };
  return (
    <div className={`tl-card ${s.install}`} role="region" aria-label="Install the app">
      <span aria-hidden="true" className={s.installIcon}>
        <svg width="20" height="20" viewBox="0 0 28 28">
          <circle cx="12.5" cy="12.5" r="6" fill="none" stroke="#FFFFFF" strokeWidth="2.6" />
          <path d="M17 17 L22 22" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </span>
      <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>Install the TalentLens app</span>
      <button
        type="button"
        className="tl-btn tl-btn-primary tl-btn-sm"
        onClick={async () => {
          await evt.prompt();
          await evt.userChoice.catch(() => null);
          setEvt(null);
        }}
      >
        Install
      </button>
      <button type="button" className="tl-icon-btn" aria-label="Dismiss install banner" title="Dismiss" onClick={dismiss}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>
    </div>
  );
}
