"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Combobox, DOMAINS, InfoTip, Select, useToast } from "@/components/ui";
import { analyseJd, saveJobDraft, type AnalyseResult } from "@/lib/employer/actions/jobs";
import { dateInput } from "@/lib/employer/format";
import { DriveIcon, FileIcon, MicIcon, UploadIcon } from "./icons";
import { VoiceJob } from "./VoiceJob";
import { TagList } from "./TagList";

const SENIORITY = ["Graduate", "Mid-level", "Senior", "Lead"] as const;
export type Draft = AnalyseResult["pack"] & { opens_at: string; closes_at: string; practice_enabled: boolean };
export type EditJob = { id: string; draft: Draft; source: { text: string; fileName: string | null; filePath: string | null } };

export function NewJob({ driveConnected, edit }: { driveConnected: boolean; edit?: EditJob }) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<1 | 2>(edit ? 2 : 1);
  const [busy, setBusy] = useState<null | "read" | "save" | "design">(null);
  const [pasting, setPasting] = useState(false);
  const [voice, setVoice] = useState(false);
  const [pasted, setPasted] = useState("");
  const [over, setOver] = useState(false);
  const [source, setSource] = useState<{ text: string; fileName: string | null; filePath: string | null } | null>(edit?.source ?? null);
  const [d, setD] = useState<Draft | null>(edit?.draft ?? null);
  const fileRef = useRef<HTMLInputElement>(null);

  const analyse = async (fd: FormData, keepFile = false) => {
    setBusy("read");
    const res = await analyseJd(fd).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
    setBusy(null);
    if (!res.ok) {
      toast(res.error);
      return;
    }
    const r = res.data!;
    const today = new Date();
    setSource((prev) => (keepFile && prev ? { ...prev, text: r.text } : { text: r.text, fileName: r.fileName, filePath: r.filePath }));
    setD({
      ...r.pack,
      opens_at: dateInput(today.toISOString()),
      closes_at: dateInput(new Date(today.getTime() + 21 * 86400000).toISOString()),
      practice_enabled: r.practiceDefault,
    });
    setStep(2);
  };
  const onFile = (f: File | undefined | null) => {
    if (!f) return;
    const fd = new FormData();
    fd.set("file", f);
    void analyse(fd);
  };
  const reanalyse = () => {
    if (!source) return;
    const fd = new FormData();
    fd.set("text", source.text);
    void analyse(fd, true);
  };
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((cur) => (cur ? { ...cur, [k]: v } : cur));

  const save = async (design: boolean) => {
    if (!d || !source) return;
    setBusy(design ? "design" : "save");
    const res = await saveJobDraft({ ...d, ...(edit ? { id: edit.id } : {}), description_md: source.text, jd_file_path: source.filePath, location: d.location || null }, { design }).catch(() => ({
      ok: false as const,
      error: "Something went wrong. Please try again.",
    }));
    if (!res.ok) {
      setBusy(null);
      toast(res.error);
      return;
    }
    if (edit) {
      toast("Job saved");
      router.push(design ? `/employer/jobs/${edit.id}/design` : "/employer/jobs");
      return;
    }
    toast(design ? "Interview drafted" : "Draft saved");
    router.push(design ? `/employer/jobs/${res.data!.id}/design` : `/employer?job=${res.data!.id}`);
  };

  const steps = [
    { n: 1, label: "Upload" },
    { n: 2, label: "Review" },
  ];

  return (
    <div className="emp-page emp-narrow">
      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        <Link href={edit ? "/employer/jobs" : "/employer"} className="emp-back">
          Back to jobs
        </Link>
        <h1 className="tl-h1">{edit ? `Edit ${edit.draft.title}` : "Post a job"}</h1>
      </div>

      {edit ? null : (
      <ol aria-label="Steps" className="emp-steps">
        {steps.map((s) => (
          <li key={s.n}>
            <button
              type="button"
              className="emp-step"
              data-on={s.n <= step}
              aria-current={s.n === step ? "step" : undefined}
              disabled={s.n === 2 && !d}
              onClick={() => (s.n === 1 || d) && setStep(s.n as 1 | 2)}
            >
              <i>{s.n < step ? "✓" : s.n}</i>
              <span className="lbl">{s.label}</span>
            </button>
            {s.n === 1 ? <span className="emp-step-bar" data-on={step > 1} /> : null}
          </li>
        ))}
      </ol>
      )}

      {busy === "read" ? (
        <section
          className="tl-card"
          style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, padding: "48px 24px", textAlign: "center" }}
          aria-live="polite"
        >
          <span className="tl-loader">
            <span className="tl-loader-mark" />
          </span>
          <span style={{ fontSize: 16, fontWeight: 600 }}>Reading the job description</span>
          <span className="tl-muted" style={{ fontSize: 13 }}>
            The Assistant is finding the domain, key terms and what to check.
          </span>
          <div className="tl-progress tl-progress-indeterminate" style={{ width: 220 }}>
            <span />
          </div>
        </section>
      ) : step === 1 ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label
            className="emp-drop"
            data-over={over}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setOver(false);
              onFile(e.dataTransfer.files?.[0]);
            }}
          >
            <span style={{ color: "var(--accent-text)" }}>
              <UploadIcon />
            </span>
            <span style={{ fontSize: 16, fontWeight: 600 }}>
              Drop the job description, or <span style={{ color: "var(--accent-text)" }}>browse</span>
            </span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>PDF, Word or Markdown</span>
            <input ref={fileRef} type="file" accept=".pdf,.docx,.md,.txt" aria-label="Job description file" onChange={(e) => onFile(e.target.files?.[0])} />
          </label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
            <button
              type="button"
              className="tl-btn tl-btn-secondary"
              disabled={!driveConnected}
              title={driveConnected ? undefined : "Connect your Google account in Settings first"}
              onClick={() => toast("Choosing from Google Drive is coming soon. Download the file and drop it here.")}
            >
              <DriveIcon /> Google Drive
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-secondary"
              aria-expanded={pasting}
              onClick={() => {
                setPasting((p) => !p);
                setVoice(false);
              }}
            >
              Paste text
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-secondary"
              aria-expanded={voice}
              data-testid="voice-job"
              onClick={() => {
                setVoice((v) => !v);
                setPasting(false);
              }}
            >
              <MicIcon /> Record
            </button>
          </div>
          {pasting ? (
            <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label className="tl-label">
                Job description
                <textarea rows={10} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Paste the full job description" />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end" }}>
                <button
                  type="button"
                  className="tl-btn tl-btn-primary"
                  disabled={pasted.trim().length < 40}
                  onClick={() => {
                    const fd = new FormData();
                    fd.set("text", pasted);
                    void analyse(fd);
                  }}
                >
                  Read it
                </button>
              </div>
            </section>
          ) : null}
          {voice ? (
            <VoiceJob
              onUse={(text) => {
                const fd = new FormData();
                fd.set("text", text);
                void analyse(fd);
              }}
            />
          ) : null}
          {!driveConnected ? (
            <p className="tl-help" style={{ margin: 0, textAlign: "center" }}>
              Connect your Google account in Settings to pick files from Drive.
            </p>
          ) : null}
        </div>
      ) : d ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--muted)" }}>
            <FileIcon />
            <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{source?.fileName ?? "Pasted job description"}</span>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setStep(1)}>
              Replace
            </button>
          </div>

          <div role="group" aria-label="Assistant context" style={{ display: "flex", flexDirection: "column", gap: 14, paddingBottom: 18, borderBottom: "1px solid var(--line)" }}>
            <div className="emp-grid">
              <div className="tl-label">
                <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
                  Domain
                  <InfoTip label="About these details">
                    Domain, persona, key terms and must verify are detected from the job description and your company profile. You can change them.
                  </InfoTip>
                </span>
                <Combobox
                  label="Domain"
                  fullWidth
                  placeholder="Search domains"
                  options={DOMAINS.map((x) => ({ value: x, label: x }))}
                  value={[d.domain]}
                  onChange={(v) => v[0] && set("domain", v[0])}
                />
              </div>
              <label className="tl-label">
                Assistant persona
                <input type="text" value={d.persona} onChange={(e) => set("persona", e.target.value)} />
              </label>
            </div>
            <TagList label="Key terms" values={d.key_terms} onChange={(v) => set("key_terms", v)} />
            <TagList label="Must verify" tone="info" values={d.must_verify} onChange={(v) => set("must_verify", v)} />
          </div>

          <div className="emp-grid">
            <label className="tl-label">
              Job title
              <input type="text" value={d.title} onChange={(e) => set("title", e.target.value)} />
            </label>
            <div className="tl-label">
              Seniority
              <Select
                label="Seniority"
                fullWidth
                value={d.seniority}
                onChange={(v) => set("seniority", v as Draft["seniority"])}
                options={SENIORITY.map((s) => ({ value: s, label: s }))}
              />
            </div>
          </div>
          <div className="emp-grid">
            <label className="tl-label">
              Location
              <input type="text" value={d.location ?? ""} placeholder="City or region" onChange={(e) => set("location", e.target.value)} />
            </label>
            <div className="tl-label">
              Work mode
              <Select
                label="Work mode"
                fullWidth
                value={d.work_mode}
                onChange={(v) => set("work_mode", v as Draft["work_mode"])}
                options={[
                  { value: "onsite", label: "On-site" },
                  { value: "hybrid", label: "Hybrid" },
                  { value: "remote", label: "Remote" },
                ]}
              />
            </div>
          </div>
          <label className="tl-label">
            Summary
            <textarea rows={2} value={d.summary} onChange={(e) => set("summary", e.target.value)} />
          </label>
          <TagList label="Must-haves" tone="indigo" values={d.must_haves} onChange={(v) => set("must_haves", v)} />
          <TagList label="Nice-to-haves" values={d.nice_to_haves} onChange={(v) => set("nice_to_haves", v)} />
          <TagList label="Red flags to probe" tone="warn" values={d.red_flags} onChange={(v) => set("red_flags", v)} />

          <div className="emp-grid-sm" style={{ paddingTop: 18, borderTop: "1px solid var(--line)" }}>
            <label className="tl-label">
              Applications open
              <input type="date" value={d.opens_at} onChange={(e) => set("opens_at", e.target.value)} />
            </label>
            <label className="tl-label">
              Applications close
              <input type="date" value={d.closes_at} min={d.opens_at} onChange={(e) => set("closes_at", e.target.value)} />
            </label>
            <label className="tl-label">
              Shortlist at
              <input type="number" min={0} max={100} value={d.shortlist_threshold} onChange={(e) => set("shortlist_threshold", Number(e.target.value))} />
            </label>
          </div>
          <label className="emp-switch-row">
            <input type="checkbox" role="switch" aria-label="Allow practice interviews" checked={d.practice_enabled} onChange={(e) => set("practice_enabled", e.target.checked)} />
            <span style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
              <b>Allow practice interviews</b>
              <InfoTip label="About practice interviews">Candidates can practise before the live interview.</InfoTip>
            </span>
          </label>
          <div className="emp-actions">
            <button type="button" className="tl-btn tl-btn-ghost" disabled={!!busy} onClick={reanalyse}>
              Re-analyse
            </button>
            <button type="button" className="tl-btn tl-btn-secondary" aria-busy={busy === "save"} disabled={!!busy} onClick={() => save(false)}>
              {edit ? "Save changes" : "Save draft"}
            </button>
            <button type="button" className="tl-btn tl-btn-primary" aria-busy={busy === "design"} disabled={!!busy} onClick={() => save(true)}>
              {edit ? "Save and open the interview" : "Design the interview"}
            </button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
