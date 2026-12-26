"use client";
import { useState, useTransition } from "react";
import { LogoMark } from "@/components/ui";
import { decide } from "./actions";

export function Consent(p: { query: string; app: string; host: string; email: string; reads: string; writes: string | null; writeAsked: boolean }) {
  const [changes, setChanges] = useState(p.writeAsked);
  const [busy, start] = useTransition();
  const [which, setWhich] = useState<"allow" | "deny" | null>(null);
  const go = (allow: boolean) => {
    setWhich(allow ? "allow" : "deny");
    start(() => decide(p.query, allow, changes));
  };
  return (
    <div className="tl-consent" data-testid="consent">
      <div className="tl-consent-marks" aria-hidden="true">
        <span className="tl-consent-app">{p.app.slice(0, 1).toUpperCase()}</span>
        <span className="tl-consent-dots">···</span>
        <LogoMark size={44} />
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 6, textAlign: "center" }}>
        <h1 className="tl-h1" style={{ fontSize: 24 }}>
          Connect {p.app}
        </h1>
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>
          to your TalentLens account <strong style={{ color: "var(--ink-2)" }}>{p.email}</strong>
        </p>
      </div>
      <ul className="tl-consent-list">
        <li>
          <span className="tl-consent-ic">✓</span>
          <span>
            <strong>Read</strong>
            <span>{p.reads}</span>
          </span>
        </li>
        {p.writes ? (
          <li>
            <label className="tl-consent-toggle">
              <input type="checkbox" checked={changes} onChange={(e) => setChanges(e.target.checked)} data-testid="allow-changes" />
              <span>
                <strong>Make changes</strong>
                <span>
                  {p.writes}. {p.app} asks you before each one.
                </span>
              </span>
            </label>
          </li>
        ) : null}
      </ul>
      <div style={{ display: "flex", gap: 10 }}>
        <button type="button" className="tl-btn tl-btn-secondary tl-btn-lg" style={{ flex: 1 }} disabled={busy} aria-busy={busy && which === "deny"} onClick={() => go(false)}>
          Cancel
        </button>
        <button
          type="button"
          className="tl-btn tl-btn-primary tl-btn-lg"
          style={{ flex: 1 }}
          disabled={busy}
          aria-busy={busy && which === "allow"}
          onClick={() => go(true)}
          data-testid="allow"
        >
          Allow
        </button>
      </div>
      <p style={{ margin: 0, fontSize: 12, color: "var(--muted)", textAlign: "center" }}>You&apos;ll return to {p.host}. Disconnect anytime under Chat apps.</p>
    </div>
  );
}
