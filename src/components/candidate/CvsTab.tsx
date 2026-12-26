"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Pager, usePager, useConfirm, useToast } from "@/components/ui";
import { shortDate } from "@/lib/candidate/format";
import type { CvRow } from "@/lib/candidate/cvs";
import { deleteCvAction, setDefaultCvAction, uploadCvAction } from "@/app/account/actions";
import s from "./candidate.module.css";

export const CV_ACCEPT = ".pdf,.docx,.md,.txt";

export const FileIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)", flex: "none" }}>
    <path d="M14 3H6v18h12V7z" />
    <path d="M14 3v4h4" />
  </svg>
);

export function UploadCvButton({ label = "Upload new", onDone, className = "tl-btn tl-btn-primary" }: { label?: string; onDone?: (cv: { id: string; file_name: string }) => void; className?: string }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <label className={`${className} ${s.up}`} aria-busy={busy}>
      {busy ? "Reading your CV…" : label}
      <input
        type="file"
        accept={CV_ACCEPT}
        aria-label="Upload a CV (PDF, Word, Markdown or text)"
        disabled={busy}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          setBusy(true);
          const fd = new FormData();
          fd.set("file", f);
          const r = await uploadCvAction(fd);
          setBusy(false);
          if (!r.ok) return toast(r.error);
          toast("CV uploaded");
          onDone?.({ id: r.id, file_name: r.file_name });
          router.refresh();
        }}
      />
    </label>
  );
}

export function CvsTab({ cvs }: { cvs: CvRow[] }) {
  const pg = usePager(cvs);
  const ask = useConfirm();
  const toast = useToast();
  const router = useRouter();
  return (
    <section aria-label="CVs" className={s.section}>
      <div className={s.head}>
        <h2 className="tl-h2">CVs</h2>
        <UploadCvButton />
      </div>
      {cvs.length ? (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 520 }}>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Uploaded</th>
                  <th>
                    <span className="tl-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 10, fontWeight: 600, color: "var(--ink)" }}>
                        <FileIcon />
                        {c.file_name}
                        {c.is_default ? <span className="tl-pill tl-pill-indigo">Default</span> : null}
                      </span>
                    </td>
                    <td className={s.nowrap}>{shortDate(c.created_at)}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <a href={`/cv-check?cv=${c.id}`} className="tl-btn tl-btn-ghost tl-btn-sm">
                          Check
                        </a>
                        {!c.is_default ? (
                          <button
                            type="button"
                            className="tl-btn tl-btn-secondary tl-btn-sm"
                            onClick={async () => {
                              const r = await setDefaultCvAction(c.id);
                              toast(r.ok ? `${c.file_name} is now your default` : r.error);
                              router.refresh();
                            }}
                          >
                            Set default
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="tl-icon-btn"
                          aria-label={`Delete ${c.file_name}`}
                          style={{ width: 36, height: 36 }}
                          onClick={async () => {
                            if (!(await ask({ title: `Delete ${c.file_name}?`, body: "It is removed from your account, with its CV checks.", confirmLabel: "Delete", danger: true }))) return;
                            const r = await deleteCvAction(c.id);
                            toast(r.ok ? "CV deleted" : r.error);
                            router.refresh();
                          }}
                        >
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
                          </svg>
                        </button>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...pg} />
        </div>
      ) : (
        <div className="tl-card">
          <div className={s.empty}>Upload your CV to check your fit and apply. PDF, Word, Markdown or text, up to 8 MB.</div>
        </div>
      )}
      {ask.element}
    </section>
  );
}
