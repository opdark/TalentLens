"use client";
import Link from "next/link";
import { useState } from "react";
import { Combobox, Confirm, DOMAINS, Drawer, Modal, useConfirm } from "@/components/ui";
import { LEVEL_LABEL, LEVELS, practiceLevel, type Level } from "@/lib/phases";
import { closeJob, draftPhases, publishJob, savePhases, setPractice, updateExpertise, updateJobSettings, type PhaseInputT } from "@/lib/employer/actions/jobs";
import { GearIcon, PlusIcon, SparkIcon, TrashIcon } from "./icons";
import { TagList } from "./TagList";
import { useAction } from "./useAction";

type Phase = Omit<PhaseInputT, "live_level" | "video_url" | "video_brief"> & { live_level: string; video_url: string | null; video_brief: string | null };
type Job = { id: string; title: string; status: "draft" | "open" | "closed"; domain: string; persona: string; key_terms: string[]; practice_enabled: boolean; shortlist_threshold: number };

const KIND_LABEL = { conversation: "Conversation", mcq: "Voice multiple-choice", video: "Video scenario" } as const;
const KIND_PILL = { conversation: "tl-pill tl-pill-indigo", mcq: "tl-pill tl-pill-good", video: "tl-pill tl-pill-warn" } as const;

const rubricFor = (c: string) => [
  { score: 1, label: "Limited", descriptor: `Little evidence of ${c.toLowerCase()}.` },
  { score: 2, label: "Developing", descriptor: `Some evidence of ${c.toLowerCase()}, with gaps.` },
  { score: 3, label: "Strong", descriptor: `Clear, specific evidence of ${c.toLowerCase()}.` },
  { score: 4, label: "Exceptional", descriptor: `Deep, well-reasoned evidence of ${c.toLowerCase()}, with results.` },
];

const ADD_OPTS = [
  { key: "conversation", label: "Conversation", note: "Questions with follow-ups" },
  { key: "mcq", label: "Voice multiple-choice", note: "Read aloud, quick checks" },
  { key: "video", label: "Video scenario", note: "Short video, then questions" },
  { key: "leadership", label: "Leadership", note: "People and decisions" },
] as const;

function newPhase(key: (typeof ADD_OPTS)[number]["key"]): Phase {
  const base = { live_level: "intermediate", follow_ups: 1, question_count: 2, duration_sec: 300, video_url: null, video_brief: null };
  if (key === "mcq") return { ...base, kind: "mcq", name: "Knowledge check", competency: "Key facts and judgement", follow_ups: 0, question_count: 5, rubric: rubricFor("Key facts and judgement") };
  if (key === "video") return { ...base, kind: "video", name: "Video scenario", competency: "Handling a realistic situation from the role", rubric: rubricFor("Handling a realistic situation") };
  if (key === "leadership") return { ...base, kind: "conversation", name: "Leadership", competency: "Leading people and decisions", live_level: "advanced", rubric: rubricFor("Leading people and decisions") };
  return { ...base, kind: "conversation", name: "New conversation", competency: "Role skills", rubric: rubricFor("Role skills") };
}

const lengthOf = (p: Phase) => (p.kind === "mcq" ? `${p.question_count} questions · ${Math.round(p.duration_sec / 60)} min` : `${Math.round(p.duration_sec / 60)} min`);

export function Designer({ job, phases: initial, approved, calendar }: { job: Job; phases: Phase[]; approved: boolean; calendar: string | null }) {
  const act = useAction();
  const ask = useConfirm();
  const [phases, setPhases] = useState<Phase[]>(initial);
  const [tab, setTab] = useState<"Phases" | "Settings">("Phases");
  const [cfg, setCfg] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [expertOpen, setExpertOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [practice, setPracticeOn] = useState(job.practice_enabled);
  const [threshold, setThreshold] = useState(job.shortlist_threshold);

  const persist = async (next: Phase[], success?: string) => {
    const prev = phases;
    setPhases(next);
    const res = await act.run(() => savePhases(job.id, next.map((p) => ({ ...p, live_level: p.live_level as Level }))), { success });
    if (!res.ok) setPhases(prev);
    return res.ok;
  };

  const total = phases.reduce((s, p) => s + p.duration_sec, 0);
  const statusPill = job.status === "open" ? <span className="tl-pill tl-pill-ok">Live</span> : job.status === "closed" ? <span className="tl-pill tl-pill-grey">Closed</span> : <span className="tl-pill tl-pill-warn">Draft</span>;

  const doPublish = async () => {
    setBusy(true);
    const res = await act.run(() => publishJob(job.id));
    setBusy(false);
    if (res.ok || res.upgrade) setPublishOpen(false);
  };

  return (
    <div className="emp-page emp-mid">
      <div className="emp-head" style={{ gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: "1 1 320px", minWidth: 0 }}>
          <Link href={`/employer?job=${job.id}`} className="emp-back">Back to jobs</Link>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <h1 className="tl-h1">{job.title} interview</h1>
            {statusPill}
          </div>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>{phases.length ? `About ${Math.round(total / 60)} min · ${phases.length} phases` : "No phases yet"}</span>
        </div>
        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: "var(--ink-2)", minHeight: 40, cursor: "pointer" }}>
          <input
            type="checkbox"
            role="switch"
            checked={practice}
            onChange={async (e) => {
              const on = e.target.checked;
              setPracticeOn(on);
              const r = await act.run(() => setPractice(job.id, on));
              if (!r.ok) setPracticeOn(!on);
            }}
          />
          Practice
        </label>
        {job.status === "open" ? (
          <button
            type="button"
            className="tl-btn tl-btn-secondary"
            onClick={async () => {
              if (await ask({ title: "Close applications?", body: "Candidates can no longer apply. People already shortlisted can still interview.", confirmLabel: "Close", danger: true })) await act.run(() => closeJob(job.id));
            }}
          >
            Close applications
          </button>
        ) : (
          <button type="button" className="tl-btn tl-btn-primary" disabled={!phases.length} onClick={() => setPublishOpen(true)} title={approved ? undefined : "Publishing opens after approval"}>
            Publish
          </button>
        )}
      </div>

      <div role="tablist" aria-label="Interview design" className="tl-tabs">
        {(["Phases", "Settings"] as const).map((t) => (
          <button key={t} type="button" role="tab" className="tl-tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Phases" ? (
        <section aria-label="Phases" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 14, paddingBottom: 4 }}>
            <span className="tl-muted">Interviewer:</span>
            <span className="tl-pill tl-pill-indigo">{job.domain}</span>
            <strong style={{ fontWeight: 600 }}>{job.persona || "Not set"}</strong>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setExpertOpen(true)}>
              Edit
            </button>
          </div>
          {phases.length === 0 ? (
            <div className="tl-card emp-locked">
              <h2 className="tl-h2">No interview yet</h2>
              <span>The AI drafts phases from the job description. You can change everything after.</span>
              <button
                type="button"
                className="tl-btn tl-btn-primary"
                aria-busy={busy}
                disabled={busy}
                style={{ marginTop: 8 }}
                onClick={async () => {
                  setBusy(true);
                  await act.run(() => draftPhases(job.id));
                  setBusy(false);
                }}
              >
                Draft the interview
              </button>
            </div>
          ) : (
            phases.map((p, i) => (
              <article key={`${i}-${p.name}`} className="tl-card emp-phase">
                <div style={{ flex: "1 1 220px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h3>{p.name}</h3>
                    <span className={KIND_PILL[p.kind]}>{KIND_LABEL[p.kind]}</span>
                    <span className="emp-ai" title="Drafted by AI">
                      <SparkIcon /> AI
                    </span>
                  </div>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: "var(--muted)" }}>
                    <strong style={{ color: "var(--ink)", fontWeight: 600 }}>{p.competency}</strong>
                    <span>{lengthOf(p)}</span>
                    <span className="tl-pill tl-pill-grey">{p.kind === "video" ? "Same for every candidate" : "Unique per candidate"}</span>
                  </span>
                </div>
                <div className="emp-phase-lv">
                  <label>
                    Live
                    <select
                      aria-label={`Live level for ${p.name}`}
                      value={p.live_level}
                      onChange={(e) => persist(phases.map((x, j) => (j === i ? { ...x, live_level: e.target.value } : x)), `${p.name}: ${LEVEL_LABEL[e.target.value as Level]}`)}
                    >
                      {LEVELS.map((l) => (
                        <option key={l} value={l}>
                          {LEVEL_LABEL[l]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {practice ? <span style={{ fontSize: 12, color: "var(--muted)", textAlign: "right" }}>Practice: {LEVEL_LABEL[practiceLevel(p.live_level as Level)]}</span> : null}
                </div>
                <button type="button" className="tl-icon-btn" aria-label={`Configure ${p.name}`} onClick={() => setCfg(i)}>
                  <GearIcon />
                </button>
                <button
                  type="button"
                  className="tl-icon-btn"
                  style={{ color: "var(--bad-ink)" }}
                  aria-label={`Remove ${p.name}`}
                  disabled={phases.length <= 1}
                  onClick={async () => {
                    if (await ask({ title: `Remove ${p.name}?`, body: "Its questions and scoring are deleted.", confirmLabel: "Remove", danger: true })) await persist(phases.filter((_, j) => j !== i), `${p.name} removed`);
                  }}
                >
                  <TrashIcon />
                </button>
              </article>
            ))
          )}
          {phases.length ? (
            <button type="button" className="tl-btn tl-btn-secondary" style={{ width: "100%" }} onClick={() => setAdding(true)}>
              <PlusIcon /> Add phase
            </button>
          ) : null}
        </section>
      ) : (
        <section aria-label="Settings" className="tl-card" style={{ padding: 0, display: "flex", flexDirection: "column" }}>
          <div className="emp-setrow">
            <span className="k">Shortlist at fit score</span>
            <input type="number" min={0} max={100} value={threshold} onChange={(e) => setThreshold(Number(e.target.value))} style={{ width: 96 }} aria-label="Shortlist at fit score" />
            <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => act.run(() => updateJobSettings(job.id, { shortlist_threshold: threshold }))}>
              Save
            </button>
          </div>
          <div className="emp-setrow">
            <span className="k">Booking</span>
            {calendar ? (
              <>
                <span style={{ fontSize: 14, color: "var(--ink-2)" }}>{{ calcom: "Cal.com", google_calendar: "Google Calendar", outlook: "Outlook" }[calendar] ?? "Calendar"}</span>
                <span className="tl-pill tl-pill-ok">Connected</span>
              </>
            ) : (
              <>
                <span className="tl-pill tl-pill-grey">Not connected</span>
                <Link href="/employer/settings?tab=accounts" className="tl-btn tl-btn-ghost tl-btn-sm">
                  Connect a calendar
                </Link>
              </>
            )}
          </div>
          <div className="emp-setrow" style={{ fontSize: 12, color: "var(--muted)" }}>
            Practice interviews run one level easier than live and are never proctored.
          </div>
        </section>
      )}

      {cfg !== null && phases[cfg] ? (
        <PhaseDrawer
          key={cfg}
          index={cfg}
          phase={phases[cfg]}
          practice={practice}
          hasOtherVideo={phases.some((p, j) => j !== cfg && p.kind === "video")}
          onClose={() => setCfg(null)}
          onSave={async (p) => {
            if (await persist(phases.map((x, j) => (j === cfg ? p : x)), "Phase saved")) setCfg(null);
          }}
        />
      ) : null}

      <AddPhase
        open={adding}
        hasVideo={phases.some((p) => p.kind === "video")}
        onClose={() => setAdding(false)}
        onAdd={async (key) => {
          const p = newPhase(key);
          const last = phases[phases.length - 1];
          const next = last && /wrap/i.test(last.name) ? [...phases.slice(0, -1), p, last] : [...phases, p];
          if (await persist(next, "Phase added")) setAdding(false);
        }}
      />

      {expertOpen ? <ExpertModal job={job} onClose={() => setExpertOpen(false)} onSave={async (v) => (await act.run(() => updateExpertise(job.id, v))).ok && setExpertOpen(false)} /> : null}

      <Confirm
        open={publishOpen}
        title="Publish this interview?"
        body={approved ? "The job opens for applications and shortlisted candidates can take the interview right away." : "Your workspace is being reviewed. You can publish after approval."}
        confirmLabel="Publish"
        busy={busy}
        onConfirm={doPublish}
        onCancel={() => setPublishOpen(false)}
      />
      {ask.element}
      {act.element}
    </div>
  );
}

function PhaseDrawer({ index, phase, practice, hasOtherVideo, onClose, onSave }: { index: number; phase: Phase; practice: boolean; hasOtherVideo: boolean; onClose: () => void; onSave: (p: Phase) => void }) {
  const [p, setP] = useState<Phase>(phase);
  const [tab, setTab] = useState<"Competency" | "Scoring" | "Timing">("Competency");
  const set = <K extends keyof Phase>(k: K, v: Phase[K]) => setP((c) => ({ ...c, [k]: v }));
  const lv = p.live_level as Level;
  return (
    <Drawer
      open
      onClose={onClose}
      title={p.name || "Phase"}
      subtitle={`Phase ${index + 1} · ${KIND_LABEL[p.kind]} · Live: ${LEVEL_LABEL[lv]}${practice ? ` · Practice: ${LEVEL_LABEL[practiceLevel(lv)]}` : ""}`}
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => onSave(p)}>
            Save phase
          </button>
        </>
      }
    >
      <div role="tablist" className="tl-tabs" style={{ margin: "-20px -20px 0" }}>
        {(["Competency", "Scoring", "Timing"] as const).map((t) => (
          <button key={t} type="button" role="tab" className="tl-tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === "Competency" ? (
        <>
          <label className="tl-label">
            Name
            <input type="text" value={p.name} onChange={(e) => set("name", e.target.value)} />
          </label>
          <label className="tl-label">
            Kind
            <select value={p.kind} onChange={(e) => set("kind", e.target.value as Phase["kind"])}>
              <option value="conversation">Conversation</option>
              <option value="mcq">Voice multiple-choice</option>
              <option value="video" disabled={hasOtherVideo}>
                Video scenario{hasOtherVideo ? " (one per role)" : ""}
              </option>
            </select>
          </label>
          <label className="tl-label">
            Competency
            <textarea rows={2} value={p.competency} onChange={(e) => set("competency", e.target.value)} />
          </label>
          <div className="emp-two">
            <label className="tl-label">
              Live level
              <select value={p.live_level} onChange={(e) => set("live_level", e.target.value)}>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {LEVEL_LABEL[l]}
                  </option>
                ))}
              </select>
            </label>
            <label className="tl-label">
              Questions
              <input type="number" min={1} max={20} value={p.question_count} onChange={(e) => set("question_count", Math.max(1, Number(e.target.value) || 1))} />
            </label>
          </div>
          {practice ? <span className="tl-help">Practice: {LEVEL_LABEL[practiceLevel(lv)]}</span> : null}
          <label className="emp-switch-row" style={{ padding: "12px 0", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
            <span style={{ flex: 1 }}>
              <b>{p.kind === "video" ? "One video per role" : "New questions for each candidate"}</b>
              <span className="tl-help">{p.kind === "video" ? "Every candidate sees the same video." : "Same competency and rubric, different questions."}</span>
            </span>
            <input type="checkbox" role="switch" checked={p.kind !== "video"} disabled readOnly aria-label="New questions for each candidate" />
          </label>
          {p.kind === "video" ? (
            <>
              <label className="tl-label">
                Video link
                <input type="url" placeholder="https://" value={p.video_url ?? ""} onChange={(e) => set("video_url", e.target.value || null)} />
                <span className="tl-help">Leave empty and the AI writes a scenario from the brief.</span>
              </label>
              <label className="tl-label">
                Scenario brief
                <textarea rows={3} value={p.video_brief ?? ""} placeholder="What happens in the video, and what a strong answer notices" onChange={(e) => set("video_brief", e.target.value || null)} />
              </label>
            </>
          ) : null}
        </>
      ) : null}
      {tab === "Scoring" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {p.rubric.map((r, i) => (
            <div key={r.score} style={{ display: "flex", flexDirection: "column", gap: 6, paddingBottom: 14, borderBottom: "1px solid var(--line)" }}>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="tl-pill tl-pill-grey">{r.score}</span>
                <input type="text" aria-label={`Label for score ${r.score}`} value={r.label} onChange={(e) => set("rubric", p.rubric.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} style={{ flex: 1 }} />
              </div>
              <textarea rows={2} aria-label={`What score ${r.score} looks like`} value={r.descriptor} style={{ minHeight: 64 }} onChange={(e) => set("rubric", p.rubric.map((x, j) => (j === i ? { ...x, descriptor: e.target.value } : x)))} />
            </div>
          ))}
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Every candidate is scored on this rubric.</span>
        </div>
      ) : null}
      {tab === "Timing" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="tl-label">
            Length (minutes)
            <input type="number" min={1} max={60} value={Math.round(p.duration_sec / 60)} style={{ maxWidth: 160 }} onChange={(e) => set("duration_sec", Math.max(1, Math.min(60, Number(e.target.value) || 1)) * 60)} />
          </label>
          <label className="tl-label">
            Follow-ups per question
            <select value={p.follow_ups} style={{ maxWidth: 160 }} onChange={(e) => set("follow_ups", Number(e.target.value))}>
              {[0, 1, 2, 3].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </label>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Overtime: finish the answer, then move on.</span>
        </div>
      ) : null}
    </Drawer>
  );
}

function AddPhase({ open, hasVideo, onClose, onAdd }: { open: boolean; hasVideo: boolean; onClose: () => void; onAdd: (k: (typeof ADD_OPTS)[number]["key"]) => void }) {
  const [pick, setPick] = useState<(typeof ADD_OPTS)[number]["key"]>("conversation");
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a phase"
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => onAdd(pick)}>
            Add phase
          </button>
        </>
      }
    >
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
        <legend className="tl-help" style={{ marginBottom: 6 }}>AI drafts the questions. You can edit them.</legend>
        {ADD_OPTS.map((o) => {
          const off = o.key === "video" && hasVideo;
          return (
            <label key={o.key} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--line)", cursor: off ? "not-allowed" : "pointer", opacity: off ? 0.55 : 1 }}>
              <input type="radio" name="add-kind" checked={pick === o.key} disabled={off} onChange={() => setPick(o.key)} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 15, fontWeight: 600 }}>{o.label}</span>
                <span className="tl-help">{off ? "One video per role" : o.note}</span>
              </span>
            </label>
          );
        })}
      </fieldset>
    </Modal>
  );
}

function ExpertModal({ job, onClose, onSave }: { job: Job; onClose: () => void; onSave: (v: { domain: string; persona: string; key_terms: string[] }) => void }) {
  const [domain, setDomain] = useState(job.domain);
  const [persona, setPersona] = useState(job.persona);
  const [terms, setTerms] = useState(job.key_terms);
  return (
    <Modal
      open
      onClose={onClose}
      title="Interviewer"
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="tl-btn tl-btn-primary" onClick={() => onSave({ domain, persona, key_terms: terms })}>
            Save
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div className="tl-label">
          <span>Domain</span>
          <Combobox label="Domain" fullWidth placeholder="Search domains" options={DOMAINS.map((x) => ({ value: x, label: x }))} value={[domain]} onChange={(v) => v[0] && setDomain(v[0])} />
        </div>
        <label className="tl-label">
          Persona
          <input type="text" value={persona} onChange={(e) => setPersona(e.target.value)} />
        </label>
        <TagList label="Expert in" tone="indigo" values={terms} onChange={setTerms} />
        <span className="tl-help">From the job description · used to write questions. New sessions use these.</span>
      </div>
    </Modal>
  );
}
