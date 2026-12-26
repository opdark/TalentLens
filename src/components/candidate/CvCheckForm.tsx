"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Combobox, InfoTip } from "@/components/ui";
import { shortDate } from "@/lib/candidate/format";
import { cvCheckAction } from "@/app/cv-check/actions";
import { CvDrop } from "./CvDrop";
import { PasteJob } from "./PasteJob";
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
              <span
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: "50%",
                  background: "var(--ok-tint)",
                  color: "var(--ok-ink)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flex: "none",
                }}
              >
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
  jobs: { id: string; title: string; org: string; external?: boolean }[];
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
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // Keep ?job= in step with the picker so the breadcrumb (rendered on the server) follows the chosen job.
  function pickJob(id: string) {
    setJobId(id);
    const q = new URLSearchParams(params.toString());
    if (id) q.set("job", id);
    else q.delete("job");
    const qs = q.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }
  const job = jobs.find((j) => j.id === jobId);

  if (busy) return <AiAtWork title={job ? `Checking your fit for ${job.title}` : "Checking your CV"} />;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className={`tl-card ${s.cvPanel}`}>
        <div className={s.cvStep}>
          <div className={s.cvTop}>
            <div className={s.cvField}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <h2 className={s.cvLabel} id="cv-job-label">
                  Job (optional)
                  <InfoTip label="About the job">Pick a job to see how well you fit it, or leave it on General check for an overall review.</InfoTip>
                </h2>
                <span style={{ marginLeft: "auto" }}>
                  <PasteJob to="cv" label="Paste a job" className="tl-btn tl-btn-ghost tl-btn-sm" />
                </span>
              </div>
              <Combobox
                label={job ? [job.title, job.org].filter(Boolean).join(" · ") : "General check"}
                placeholder="Search open jobs"
                options={[{ value: "", label: "General check" }, ...jobs.map((j) => ({ value: j.id, label: [j.title, j.org].filter(Boolean).join(" · ") }))]}
                value={[jobId]}
                onChange={(v) => pickJob(v[0] ?? "")}
                fullWidth
              />
            </div>
            <div className={s.cvField}>
              <h2 className={s.cvLabel}>
                Your CV
                <InfoTip label="About your CV">PDF, Word or text, up to 8 MB. Drop the file or choose it.</InfoTip>
              </h2>
              <CvDrop compact onDone={(c) => setCvId(c.id)} />
            </div>
          </div>
          {cvs.length ? (
            <div role="radiogroup" aria-label="Your CVs" className={s.cvList}>
              {cvs.map((c) => (
                <label key={c.id} className={s.cvRow} data-on={cvId === c.id || undefined}>
                  <input type="radio" name="cv" checked={cvId === c.id} onChange={() => setCvId(c.id)} />
                  <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, color: "var(--ink)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {c.file_name}
                  </span>
                  <span style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>
                    {c.is_default ? "Default · " : ""}
                    {shortDate(c.created_at)}
                  </span>
                </label>
              ))}
            </div>
          ) : null}
          <div className={s.cvFoot}>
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
                <span style={{ marginLeft: "auto", fontSize: 12, color: "var(--muted)" }}>Uses {cost} pts</span>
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
        </div>
      </div>
      {error ? (
        <span className="tl-error" role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
