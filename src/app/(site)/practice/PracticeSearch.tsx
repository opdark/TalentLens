"use client";
import { useState } from "react";
import { useParamNav } from "../(board)/BoardControls";
import s from "./practice.module.css";

export function PracticeSearch() {
  const { params, go, pending } = useParamNav();
  const [q, setQ] = useState(params.get("q") ?? "");
  return (
    <form
      role="search"
      className={s.search}
      onSubmit={(e) => {
        e.preventDefault();
        go({ q: q.trim() || null });
      }}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M20 20l-3.5-3.5" />
      </svg>
      <label className="tl-sr-only" htmlFor="practice-q">
        Search roles
      </label>
      <input id="practice-q" type="search" placeholder="Search roles" value={q} onChange={(e) => setQ(e.target.value)} aria-busy={pending} />
    </form>
  );
}
