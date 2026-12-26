"use client";
import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useToast } from "@/components/ui";
import { uploadCvAction } from "@/app/account/actions";
import s from "./candidate.module.css";

const EXTS = [".pdf", ".docx", ".md", ".txt"];
const ACCEPT = EXTS.join(",");
const MAX = 8 * 1024 * 1024;

const size = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);

function check(f: File): string | null {
  const n = f.name.toLowerCase();
  if (!EXTS.some((e) => n.endsWith(e))) return "Use a PDF, Word (.docx), Markdown or text file.";
  if (f.size > MAX) return `That file is ${size(f.size)}. The limit is 8 MB.`;
  if (f.size === 0) return "That file is empty.";
  return null;
}

/** Drop or choose a CV; it uploads straight away (a compact file row shows while uploading). */
export function CvDrop({ onDone, compact = false }: { onDone?: (cv: { id: string; file_name: string }) => void; compact?: boolean }) {
  const toast = useToast();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const depth = useRef(0);
  const errId = useId();
  const [over, setOver] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function take(f: File | undefined) {
    if (!f || busy) return;
    const bad = check(f);
    if (bad) return setError(bad);
    setError(null);
    setFile(f);
    setBusy(true);
    const fd = new FormData();
    fd.set("file", f);
    const r = await uploadCvAction(fd);
    setBusy(false);
    if (!r.ok) {
      setFile(null);
      return setError(r.error);
    }
    toast("CV uploaded");
    // The saved CV now shows (and is selected) in the list above, so go back to the compact drop zone.
    setFile(null);
    onDone?.({ id: r.id, file_name: r.file_name });
    router.refresh();
  }

  const drag = {
    onDragEnter: (e: React.DragEvent) => {
      e.preventDefault();
      depth.current += 1;
      setOver(true);
    },
    onDragOver: (e: React.DragEvent) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = busy ? "none" : "copy";
    },
    onDragLeave: () => {
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setOver(false);
    },
    onDrop: (e: React.DragEvent) => {
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      take(e.dataTransfer.files?.[0]);
    },
  };

  return (
    <div className={`${s.drop} ${compact ? s.dropCompact : ""}`}>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        hidden
        tabIndex={-1}
        aria-label="Upload a CV (PDF, Word, Markdown or text)"
        data-testid="cv-drop-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          take(f);
        }}
      />
      {file ? (
        <div className={`${s.dropRow} ${over ? s.dropOver : ""}`} {...drag} data-testid="cv-drop-row">
          <span className={s.dropIcon} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M14 3H6v18h12V7z" />
              <path d="M14 3v4h4" />
            </svg>
          </span>
          <span className={s.dropMeta}>
            <span className={s.dropName}>{file.name}</span>
            <span className={s.dropSub} role="status">
              {size(file.size)} · {busy ? "Uploading…" : "Uploaded"}
            </span>
          </span>
          {busy ? (
            <span className="tl-spinner" style={{ color: "var(--accent-text)" }} aria-hidden="true" />
          ) : (
            <>
              <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => input.current?.click()}>
                Change
              </button>
              <button type="button" className="tl-icon-btn" style={{ width: 32, height: 32 }} aria-label="Remove from view" onClick={() => setFile(null)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </>
          )}
        </div>
      ) : (
        <button
          type="button"
          className={`${s.dropZone} ${over ? s.dropOver : ""} ${error ? s.dropBad : ""}`}
          onClick={() => input.current?.click()}
          aria-describedby={error ? errId : undefined}
          data-testid="cv-drop"
          {...drag}
        >
          <span className={s.dropIcon} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 15V4M7 9l5-5 5 5M5 15v5h14v-5" />
            </svg>
          </span>
          <span className={s.dropMeta}>
            <span className={s.dropName}>
              {over ? (
                "Drop to upload"
              ) : (
                <>
                  {compact ? "Drop it here or " : "Drop your CV here or "}
                  <span className={s.dropLink}>choose a file</span>
                </>
              )}
            </span>
            {compact ? null : <span className={s.dropSub}>PDF, Word or text · up to 8 MB</span>}
          </span>
        </button>
      )}
      {error ? (
        <span id={errId} className="tl-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
