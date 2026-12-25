"use client";
import { useState } from "react";
import { Modal } from "@/components/ui";

export function InterviewFormat({ phases }: { phases: { name: string; kind: string; duration_sec: number }[] }) {
  const [open, setOpen] = useState(false);
  if (!phases.length) return null;
  const total = Math.round(phases.reduce((a, p) => a + p.duration_sec, 0) / 60);
  return (
    <>
      <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setOpen(true)} style={{ alignSelf: "center" }} aria-haspopup="dialog">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
        Interview format · {total} min
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title="Interview format">
        <ol style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 10 }}>
          {phases.map((p, i) => (
            <li key={i} style={{ display: "flex", gap: 10, alignItems: "center", fontSize: 14 }}>
              <span style={{ width: 24, height: 24, borderRadius: 7, background: "var(--soft)", border: "1px solid var(--line)", fontSize: 12, fontWeight: 600, display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                {i + 1}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>
                {p.name}
                {p.kind === "mcq" ? " · voice" : ""}
              </span>
              <span style={{ fontSize: 13, color: "var(--muted)" }}>{Math.max(1, Math.round(p.duration_sec / 60))} min</span>
            </li>
          ))}
        </ol>
        <p style={{ margin: "12px 0 0", fontSize: 13, color: "var(--muted)" }}>Voice or text · In your browser</p>
      </Modal>
    </>
  );
}
