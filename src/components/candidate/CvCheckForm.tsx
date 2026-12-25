"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Combobox } from "@/components/ui";
import { shortDate } from "@/lib/candidate/format";
import { cvCheckAction } from "@/app/cv-check/actions";
import { FileIcon, UploadCvButton } from "./CvsTab";
import s from "./candidate.module.css";

type Cv = { id: string; file_name: string; is_default: boolean; created_at: string };

const STEPS = ["Reading your CV", "Matching it to the role", "Writing suggestions"];

export function AiAtWork({ title = "Checking your CV" }: { title?: string }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((x) => Math.min(STEPS.length - 1, x + 1)), 1600);
    return () => clearInterval(t);
  }, []);
  return (
    <section className="tl-card" role="status" aria-live="polite" style={{ display: "flex", flexDirection: "column", gap: 14, padding: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em", flex: 1 }}>{title}</span>
        <span className="tl-pill tl-pill-indigo">About 10 seconds</span>
      </div>
      <div className="tl-progress">
        <span style={{ width: `${((step + 1) / (STEPS.length + 1)) * 100}%` }} />
      </div>
      <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {STEPS.map((label, i) => (
          <li key={label} style={{ display: "flex", alignItems: "center", gap: 12, fontSize: 14, color: i <= step ? "var(--ink)" : "var(--muted)" }}>
            {i < step ? (
              <span style={{ width: 22, height: 22, borderRadius: "50%", background: "var(--ok-tint)", color: "var(--ok-ink)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              </span>
            ) : i === step ? (
              <span style={{ width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", color: "var(--accent-text)", flex: "none" }}>
                <span className="tl-spinner" />
              </span>
            ) : (
              <span style={{ width: 22, height: 22, borderRadius: "50%", border: "2px solid var(--line-strong)", flex: "none" }} />
            )}
            <span style={{ fontWeight: i === step ? 600 : 500 }}>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CvCheckForm({
  cvs,
  jobs,
  presetJob,
  presetCv,
  balance,
  cost,
  resetsOn,
  phoneVerified,
  freePoints,
}: {
  cvs: Cv[];
  jobs: { id: string; title: string; org: string }[];
  presetJob: string | null;
  presetCv: string | null;
  balance: number;
  cost: number;
  resetsOn: string;
  phoneVerified: boolean;
  freePoints: number;
}) {
  const [cvId, setCvId] = useState(presetCv && cvs.some((c) => c.id === presetCv) ? presetCv : (cvs.find((c) => c.is_default)?.id ?? cvs[0]?.id ?? ""));
  const [jobId, setJobId] = useState<string>(presetJob ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const short = balance < cost;
  const job = jobs.find((j) => j.id === jobId);

  if (busy) return <AiAtWork title={job ? `Checking your fit for ${job.title}` : "Checking your CV"} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className={s.head}>
          <h2 className="tl-h2">Your CV</h2>
          <UploadCvButton label={cvs.length ? "Upload new" : "Upload your CV"} className={cvs.length ? "tl-btn tl-btn-secondary tl-btn-sm" : "tl-btn tl-btn-primary"} onDone={(c) => setCvId(c.id)} />
        </div>
        {cvs.length ? (
          <div role="radiogroup" aria-label="Your CVs" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {cvs.map((c) => (
              <label key={c.id} className={s.pack} style={{ alignItems: "center", padding: "12px 14px" }}>
                <input type="radio" name="cv" checked={cvId === c.id} onChange={() => setCvId(c.id)} />
                <FileIcon />
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis" }}>{c.file_name}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>Uploaded {shortDate(c.created_at)}</span>
                </span>
                {c.is_default ? <span className="tl-pill tl-pill-indigo">Default</span> : null}
              </label>
            ))}
          </div>
        ) : (
          <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
            PDF, Word, Markdown or text, up to 8 MB.
          </p>
        )}
      </section>

      <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="tl-h2">Job</h2>
        <Combobox
          label={job ? `${job.title} · ${job.org}` : "No job · general check"}
          placeholder="Search open jobs"
          options={[{ value: "", label: "No job · general check" }, ...jobs.map((j) => ({ value: j.id, label: `${j.title} · ${j.org}` }))]}
          value={[jobId]}
          onChange={(v) => setJobId(v[0] ?? "")}
          fullWidth
        />
        <span className="tl-help">Pick a job to see how well you match it, or leave it empty for a general review.</span>
      </section>

      <div className="tl-card" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", padding: "14px 16px" }}>
        {short ? (
          <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", flex: 1 }}>
            <span className="tl-pill tl-pill-warn">Not enough points. You need {cost}.</span>
            <span style={{ flex: "1 1 140px", fontSize: 13, color: "var(--muted)" }}>
              {phoneVerified ? `Free points reset ${resetsOn}` : `Verify your phone to get ${freePoints} free points`}
            </span>
            <Link href="/account?tab=points" className="tl-btn tl-btn-secondary tl-btn-sm">
              {phoneVerified ? "Top up" : "Verify or top up"}
            </Link>
          </div>
        ) : (
          <>
            <span style={{ flex: "1 1 160px", fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
              Uses {cost} pts · {balance - cost} left
            </span>
            <button
              type="button"
              className="tl-btn tl-btn-primary"
              disabled={!cvId}
              onClick={async () => {
                setBusy(true);
                setError(null);
                const r = await cvCheckAction(cvId, jobId || null);
                if (r && !r.ok) {
                  setBusy(false);
                  setError(r.error);
                }
              }}
            >
              Check my CV
            </button>
          </>
        )}
      </div>
      {error ? (
        <span className="tl-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
