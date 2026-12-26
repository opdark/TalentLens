"use client";
import { useEffect, useRef, useState } from "react";
import { Modal, Spinner } from "@/components/ui";
import { confirmPastedJob, readPastedJob } from "@/lib/jobsources/actions";
import s from "./candidate.module.css";

type Found = { id: string; title: string; company: string; location: string | null };

/**
 * "Found a job elsewhere? Paste it": one box for a link or the job text, then a quick confirm
 * of the title and company before going to practice or the CV check.
 */
export function PasteJob({ to, label = "Paste a job", className = "tl-btn tl-btn-secondary tl-btn-sm" }: { to: "practice" | "cv"; label?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setFound(null);
    setError(null);
  };

  async function read() {
    setBusy(true);
    setError(null);
    const r = await readPastedJob({ value });
    setBusy(false);
    if (r.ok) setFound(r.job);
    else setError(r.error);
  }

  async function confirm() {
    if (!found) return;
    setBusy(true);
    setError(null);
    const r = await confirmPastedJob({ jobId: found.id, title: found.title, company: found.company, to });
    // Success redirects; we only get here on an error.
    setBusy(false);
    if (r && !r.ok) setError(r.error);
  }

  const footer = found ? (
    <>
      <button type="button" className="tl-btn tl-btn-ghost" disabled={busy} onClick={() => (setFound(null), setError(null))}>
        Back
      </button>
      <button type="button" className="tl-btn tl-btn-primary" disabled={busy || found.title.trim().length < 2} onClick={confirm} data-testid="paste-confirm">
        {busy ? <Spinner /> : null}
        {to === "cv" ? "Check my fit" : "Continue to practice"}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="tl-btn tl-btn-ghost" disabled={busy} onClick={close}>
        Cancel
      </button>
      <button type="button" className="tl-btn tl-btn-primary" disabled={busy || !value.trim()} onClick={read} data-testid="paste-read">
        {busy ? <Spinner /> : null}
        {busy ? "Reading" : "Continue"}
      </button>
    </>
  );

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} data-testid={`paste-open-${to}`}>
        {label}
      </button>
      <Modal open={open} onClose={close} title={found ? "Is this the job?" : "Paste a job"} footer={footer}>
        {found ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <label className="tl-label">
              Job title
              <input type="text" value={found.title} maxLength={120} onChange={(e) => setFound({ ...found, title: e.target.value })} data-testid="paste-title" />
            </label>
            <label className="tl-label">
              Company
              <input
                type="text"
                value={found.company}
                maxLength={120}
                placeholder="Company name"
                onChange={(e) => setFound({ ...found, company: e.target.value })}
                data-testid="paste-company"
              />
            </label>
            {found.location ? <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>{found.location}</p> : null}
          </div>
        ) : (
          <label className="tl-label">
            <span className="tl-sr-only">Job link or text</span>
            <textarea
              rows={8}
              value={value}
              maxLength={60000}
              placeholder="Paste a job link, or the full job description"
              onChange={(e) => setValue(e.target.value)}
              aria-invalid={!!error}
              data-testid="paste-value"
              style={{ width: "100%" }}
            />
          </label>
        )}
        {error ? (
          <p className="tl-error" role="alert" style={{ marginTop: 8 }}>
            {error}
          </p>
        ) : null}
      </Modal>
    </>
  );
}

/**
 * Inline "Paste it": a link button that turns into a box (link or job text) with a search button
 * inside. Enter or the button reads the job; the title and company are then confirmed in place.
 * Shift+Enter adds a line; the box grows when a full description is pasted.
 */
export function PasteJobInline({ to, label = "Paste it" }: { to: "practice" | "cv"; label?: string }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const title = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open && !found) box.current?.focus();
  }, [open, found]);
  useEffect(() => {
    if (found) title.current?.focus();
  }, [found]);
  // Grow with the content, up to about six lines.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [value, open]);

  const close = () => {
    if (busy) return;
    setOpen(false);
    setFound(null);
    setError(null);
    setValue("");
  };

  async function read() {
    if (!value.trim() || busy) return;
    setBusy(true);
    setError(null);
    const r = await readPastedJob({ value });
    setBusy(false);
    if (r.ok) setFound(r.job);
    else setError(r.error);
  }

  async function confirm() {
    if (!found || busy) return;
    setBusy(true);
    setError(null);
    const r = await confirmPastedJob({ jobId: found.id, title: found.title, company: found.company, to });
    // Success redirects; we only get here on an error.
    setBusy(false);
    if (r && !r.ok) setError(r.error);
  }

  if (!open)
    return (
      <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setOpen(true)} data-testid={`paste-open-${to}`}>
        {label}
      </button>
    );

  return (
    <div className={s.pasteInline}>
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
              ref={title}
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
          <button type="submit" className="tl-btn tl-btn-primary tl-btn-sm" disabled={busy || found.title.trim().length < 2} data-testid="paste-confirm">
            {busy ? <Spinner /> : null}
            {to === "cv" ? "Check my fit" : "Practise"}
          </button>
          <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" disabled={busy} onClick={() => (setFound(null), setError(null))}>
            Back
          </button>
        </form>
      ) : (
        <div className={s.pasteBox} role="search">
          <label className="tl-sr-only" htmlFor={`paste-${to}`}>
            Job link or text
          </label>
          <textarea
            id={`paste-${to}`}
            ref={box}
            rows={1}
            value={value}
            maxLength={60000}
            placeholder="Paste a job link or description"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") close();
              else if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                read();
              }
            }}
            aria-invalid={!!error}
            aria-describedby={error ? `paste-${to}-err` : undefined}
            disabled={busy}
            data-testid="paste-value"
          />
          <button type="button" className={s.pasteGo} onClick={read} disabled={busy || !value.trim()} aria-label="Find this job" data-testid="paste-read">
            {busy ? (
              <Spinner />
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
            )}
          </button>
          <button type="button" className={s.pasteX} onClick={close} disabled={busy} aria-label="Close">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
      )}
      {error ? (
        <p className="tl-error" role="alert" id={`paste-${to}-err`} style={{ margin: 0, fontSize: 13 }}>
          {error}
        </p>
      ) : found ? (
        <p style={{ margin: 0, fontSize: 12, color: "var(--muted)" }}>Is this the job? Fix the title or company if needed.</p>
      ) : null}
    </div>
  );
}
