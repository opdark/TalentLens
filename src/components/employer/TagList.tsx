"use client";
import { useState } from "react";
import { XIcon } from "./icons";

/** Editable list of short phrases, shown as removable pills with an "+ Add" control. */
export function TagList({ label, values, onChange, tone = "grey", max = 12 }: { label: string; values: string[]; onChange: (v: string[]) => void; tone?: "grey" | "indigo" | "info" | "warn"; max?: number }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const commit = () => {
    const v = draft.trim();
    if (v && !values.some((x) => x.toLowerCase() === v.toLowerCase()) && values.length < max) onChange([...values, v.slice(0, 80)]);
    setDraft("");
    setAdding(false);
  };
  return (
    <div className="tl-label" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="emp-tags">
        {values.map((v) => (
          <span key={v} className={`tl-pill tl-pill-${tone} emp-tag`}>
            {v}
            <button type="button" aria-label={`Remove ${v}`} onClick={() => onChange(values.filter((x) => x !== v))}>
              <XIcon />
            </button>
          </span>
        ))}
        {adding ? (
          <input
            type="text"
            className="emp-tag-input"
            autoFocus
            value={draft}
            aria-label={`Add to ${label}`}
            placeholder="Type, then press Enter"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                commit();
              } else if (e.key === "Escape") {
                setDraft("");
                setAdding(false);
              }
            }}
          />
        ) : values.length < max ? (
          <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setAdding(true)}>
            + Add
          </button>
        ) : null}
      </div>
    </div>
  );
}
