"use client";
import { useState } from "react";
import { Modal, Spinner } from "@/components/ui";
import { confirmPastedJob, readPastedJob } from "@/lib/jobsources/actions";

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
