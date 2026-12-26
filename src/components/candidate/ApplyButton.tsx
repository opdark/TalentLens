"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { InfoTip, Modal, useToast } from "@/components/ui";
import { applyAction } from "@/app/(site)/jobs/[id]/actions";
import { shortDate } from "@/lib/candidate/format";
import { CV_ACCEPT, FileIcon } from "./CvsTab";
import s from "./candidate.module.css";

export type ApplyCv = { id: string; file_name: string; is_default: boolean; created_at: string };

/** Apply: pick one of your CVs or upload a new one. The employer screens it; no points are used. */
export function ApplyButton({
  jobId,
  jobTitle,
  company,
  cvs,
  presetCvId,
  label = "Apply",
  className = "tl-btn tl-btn-primary tl-btn-lg",
}: {
  jobId: string;
  jobTitle: string;
  company: string;
  cvs: ApplyCv[];
  presetCvId?: string;
  label?: string;
  className?: string;
}) {
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [cvId, setCvId] = useState(presetCvId ?? cvs.find((c) => c.is_default)?.id ?? cvs[0]?.id ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const preset = presetCvId ? cvs.find((c) => c.id === presetCvId) : null;

  const submit = async () => {
    setBusy(true);
    setError(null);
    const fd = new FormData();
    if (file) fd.set("file", file);
    else fd.set("cvId", cvId);
    const r = await applyAction(jobId, fd);
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setOpen(false);
    toast(`Applied to ${jobTitle}`);
    router.refresh();
  };

  return (
    <>
      <button type="button" className={className} onClick={() => setOpen(true)} aria-haspopup="dialog">
        {label}
      </button>
      <Modal
        open={open}
        onClose={() => !busy && setOpen(false)}
        title={`Apply to ${jobTitle}?`}
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setOpen(false)} disabled={busy}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" onClick={submit} disabled={busy || (!file && !cvId)} aria-busy={busy}>
              Apply
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>Your CV is shared with {company}.</p>
          {preset ? (
            <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600 }}>
              <FileIcon />
              {preset.file_name}
            </div>
          ) : (
            <>
              {cvs.length ? (
                <div role="radiogroup" aria-label="Your CVs" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {cvs.map((c) => (
                    <label key={c.id} className={s.pack} style={{ alignItems: "center", padding: "12px 14px" }}>
                      <input
                        type="radio"
                        name="cv"
                        checked={!file && cvId === c.id}
                        onChange={() => {
                          setFile(null);
                          setCvId(c.id);
                        }}
                      />
                      <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis" }}>{c.file_name}</span>
                        <span style={{ fontSize: 12, color: "var(--muted)" }}>Uploaded {shortDate(c.created_at)}</span>
                      </span>
                      {c.is_default ? <span className="tl-pill tl-pill-indigo">Default</span> : null}
                    </label>
                  ))}
                </div>
              ) : null}
              <span style={{ display: "flex", alignItems: "center", gap: 4, alignSelf: "flex-start", minWidth: 0, maxWidth: "100%" }}>
                <label className={`tl-btn tl-btn-secondary ${s.up}`} style={{ minWidth: 0 }}>
                  {file ? `Selected: ${file.name}` : cvs.length ? "Upload a different CV" : "Upload your CV"}
                  <input type="file" accept={CV_ACCEPT} aria-label="Upload a CV (PDF, Word, Markdown or text, up to 8 MB)" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
                </label>
                <InfoTip label="About CV files">PDF, Word, Markdown or text, up to 8 MB.</InfoTip>
              </span>
            </>
          )}
          {error ? (
            <span className="tl-error" role="alert">
              {error}
            </span>
          ) : null}
        </div>
      </Modal>
    </>
  );
}

export function SignInToApply({ jobId }: { jobId: string }) {
  return (
    <Link className="tl-btn tl-btn-primary tl-btn-lg" href={`/sign-in?next=${encodeURIComponent(`/jobs/${jobId}`)}`}>
      Sign in to apply
    </Link>
  );
}
