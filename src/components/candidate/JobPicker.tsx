"use client";
import { useEffect, useId, useRef, useState } from "react";
import { Spinner } from "@/components/ui";
import { confirmPastedJob, readPastedJob } from "@/lib/jobsources/actions";
import s from "./candidate.module.css";

export type PickJob = { id: string; title: string; org: string; external?: boolean };
type Found = { id: string; title: string; company: string; location: string | null; website: string | null };

/** A link, several lines, or a long text is a job to read; anything else searches TalentLens jobs. */
const isPaste = (v: string) => /^https?:\/\/\S+$/i.test(v.trim()) || /\n/.test(v.trim()) || v.trim().length > 120;
const label = (j: PickJob) => [j.title, j.org].filter(Boolean).join(" · ");

/**
 * One box for the CV check's job: type to search TalentLens jobs (pick from the list), or paste a
 * job link or description from elsewhere and confirm its title and company in place. Empty means
 * a general check.
 */
export function JobPicker({ jobs, value, onChange, labelledBy }: { jobs: PickJob[]; value: string; onChange: (id: string) => void; labelledBy?: string }) {
  const id = useId();
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const picked = jobs.find((j) => j.id === value) ?? null;
  // A confirmed paste redirects to ?job=<id> and the action never returns here: when the picked
  // job changes, leave the confirm step (adjusting state during render).
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    setFound(null);
    setBusy(false);
    setText("");
  }

  const q = text.trim().toLowerCase();
  const paste = isPaste(text);
  const matches = !q || paste ? [] : jobs.filter((j) => label(j).toLowerCase().includes(q)).slice(0, 8);
  const showList = open && !paste && q.length > 0;

  // Grow with pasted descriptions, up to about six lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    // Empty: one line, even when the placeholder would wrap on a narrow screen.
    el.style.height = text ? `${Math.min(el.scrollHeight, 140)}px` : "32px";
  }, [text, picked, found]);
  useEffect(() => {
    if (found) titleRef.current?.focus();
  }, [found]);
  useEffect(() => {
    const out = (e: PointerEvent) => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", out);
    return () => document.removeEventListener("pointerdown", out);
  }, []);

  function choose(j: PickJob) {
    onChange(j.id);
    setText("");
    setOpen(false);
    setError(null);
  }

  async function go() {
    if (busy || !text.trim()) return;
    if (!paste) {
      if (matches[active]) choose(matches[active]);
      else setError("No TalentLens job matches. Paste the job's link or description to check against it.");
      return;
    }
    setBusy(true);
    setError(null);
    const r = await readPastedJob({ value: text });
    setBusy(false);
    if (r.ok) setFound(r.job);
    else setError(r.error);
  }

  async function confirm() {
    if (!found || busy) return;
    setBusy(true);
    setError(null);
    // Redirects to /cv-check?job=<id>; the page then shows this job as picked.
    const r = await confirmPastedJob({ jobId: found.id, title: found.title, company: found.company, website: found.website ?? "", to: "cv" });
    setBusy(false);
    if (r && !r.ok) setError(r.error);
    else {
      setFound(null);
      setText("");
    }
  }

  if (picked && !found)
    return (
      <div className={s.pasteBox} data-testid="job-picked">
        <span className={s.pickedLabel} title={label(picked)}>
          {label(picked)}
        </span>
        <button type="button" className={s.pasteX} onClick={() => (onChange(""), setTimeout(() => box.current?.focus(), 0))} aria-label="Remove job (general check)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
    );

  return (
    <div ref={wrap} className={s.pickWrap}>
      {found ? (
        <form
          className={s.pasteConfirm}
          onSubmit={(e) => {
            e.preventDefault();
            confirm();
          }}
          aria-label="Is this the job?"
        >
          <label className={s.pasteField}>
            <span className="tl-sr-only">Job title</span>
            <input
              ref={titleRef}
              type="text"
              value={found.title}
              maxLength={120}
              placeholder="Job title"
              onChange={(e) => setFound({ ...found, title: e.target.value })}
              data-testid="paste-title"
            />
          </label>
          <label className={s.pasteField}>
            <span className="tl-sr-only">Company</span>
            <input
              type="text"
              value={found.company}
              maxLength={120}
              placeholder="Company"
              onChange={(e) => setFound({ ...found, company: e.target.value })}
              data-testid="paste-company"
            />
          </label>
          <label className={s.pasteField}>
            <span className="tl-sr-only">Company website (optional)</span>
            <input
              type="text"
              inputMode="url"
              value={found.website ?? ""}
              maxLength={200}
              placeholder="Company website (optional)"
              onChange={(e) => setFound({ ...found, website: e.target.value })}
              data-testid="paste-website"
            />
          </label>
          <button type="submit" className="tl-btn tl-btn-primary tl-btn-sm" disabled={busy || found.title.trim().length < 2} data-testid="paste-confirm">
            {busy ? <Spinner /> : null}
            Use this job
          </button>
          <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" disabled={busy} onClick={() => (setFound(null), setError(null))}>
            Back
          </button>
        </form>
      ) : (
        <div className={s.pasteBox}>
          <textarea
            ref={box}
            rows={1}
            value={text}
            maxLength={60000}
            placeholder="Search or paste a job link or text"
            role="combobox"
            aria-expanded={showList}
            aria-controls={`${id}-list`}
            aria-autocomplete="list"
            aria-activedescendant={showList && matches[active] ? `${id}-opt-${active}` : undefined}
            aria-labelledby={labelledBy}
            aria-invalid={!!error}
            aria-describedby={error ? `${id}-err` : undefined}
            disabled={busy}
            data-testid="job-picker"
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setText(e.target.value);
              setActive(0);
              setOpen(true);
              setError(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                if (showList) setOpen(false);
                else setText("");
              } else if (e.key === "ArrowDown" && showList) {
                e.preventDefault();
                setActive((a) => Math.min(a + 1, Math.max(0, matches.length - 1)));
              } else if (e.key === "ArrowUp" && showList) {
                e.preventDefault();
                setActive((a) => Math.max(a - 1, 0));
              } else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                go();
              }
            }}
          />
          <button type="button" className={s.pasteGo} onClick={go} disabled={busy || !text.trim()} aria-label={paste ? "Read this job" : "Find job"} data-testid="paste-read">
            {busy ? (
              <Spinner />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            )}
          </button>
        </div>
      )}
      {showList ? (
        <ul id={`${id}-list`} role="listbox" className={s.pickList}>
          {matches.length ? (
            matches.map((j, i) => (
              <li
                key={j.id}
                id={`${id}-opt-${i}`}
                role="option"
                aria-selected={i === active}
                data-active={i === active || undefined}
                onPointerEnter={() => setActive(i)}
                onPointerDown={(e) => {
                  e.preventDefault();
                  choose(j);
                }}
              >
                <span>{j.title}</span>
                {j.org ? <span className={s.pickOrg}>{j.org}</span> : null}
              </li>
            ))
          ) : (
            <li className={s.pickEmpty} role="presentation">
              No TalentLens job matches. Paste the job&apos;s link or description instead.
            </li>
          )}
        </ul>
      ) : null}
      {error ? (
        <p className="tl-error" role="alert" id={`${id}-err`} style={{ margin: 0, fontSize: 13 }}>
          {error}
        </p>
      ) : found ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Is this the job? Add the company website for a more realistic interview.</p>
      ) : null}
    </div>
  );
}
