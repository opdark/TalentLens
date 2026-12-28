"use client";
import Link from "next/link";
import { DEFAULT_LANG, LANGS } from "@/lib/languages";
import { useEffect, useId, useRef, useState } from "react";
import { Combobox, Confirm, DOMAINS, Drawer, Field, InfoTip, Modal, Select, useConfirm } from "@/components/ui";
import { LEVEL_LABEL, LEVELS, practiceLevel, type Level } from "@/lib/phases";
import { closeJob, draftPhases, publishJob, savePhases, setPractice, updateExpertise, updateJobSettings, type PhaseInputT } from "@/lib/employer/actions/jobs";
import { GearIcon, PlusIcon, SparkIcon, TrashIcon } from "./icons";
import { TagList } from "./TagList";
import { useAction } from "./useAction";

type Phase = Omit<PhaseInputT, "live_level" | "video_url" | "video_brief"> & { live_level: string; video_url: string | null; video_brief: string | null };
type Job = {
  id: string;
  title: string;
  status: "draft" | "open" | "closed";
  domain: string;
  persona: string;
  key_terms: string[];
  practice_enabled: boolean;
  shortlist_threshold: number;
  interview_languages: string[];
};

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
  if (key === "mcq")
    return { ...base, kind: "mcq", name: "Knowledge check", competency: "Key facts and judgement", follow_ups: 0, question_count: 5, rubric: rubricFor("Key facts and judgement") };
  if (key === "video")
    return { ...base, kind: "video", name: "Video scenario", competency: "Handling a realistic situation from the role", rubric: rubricFor("Handling a realistic situation") };
  if (key === "leadership")
    return {
      ...base,
      kind: "conversation",
      name: "Leadership",
      competency: "Leading people and decisions",
      live_level: "advanced",
      rubric: rubricFor("Leading people and decisions"),
    };
  return { ...base, kind: "conversation", name: "New conversation", competency: "Role skills", rubric: rubricFor("Role skills") };
}

const lengthOf = (p: Phase) => (p.kind === "mcq" ? `${p.question_count} questions · ${Math.round(p.duration_sec / 60)} min` : `${Math.round(p.duration_sec / 60)} min`);

export function Designer({
  job,
  phases: initial,
  approved,
  calendar,
  multilingual,
}: {
  job: Job;
  phases: Phase[];
  approved: boolean;
  calendar: string | null;
  multilingual: boolean;
}) {
  const act = useAction();
  const ask = useConfirm();
  const [phases, setPhases] = useState<Phase[]>(initial);
  const [tab, setTab] = useState<"Phases" | "Settings">("Phases");
  const [cfg, setCfg] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [expertOpen, setExpertOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [busy, setBusy] = useState(initial.length === 0);
  const [practice, setPracticeOn] = useState(job.practice_enabled);
  const [threshold, setThreshold] = useState(job.shortlist_threshold);
  // No interview yet: the Assistant drafts one straight away so the employer starts from a design, not a blank page.
  const autoDrafted = useRef(false);
  useEffect(() => {
    if (initial.length || autoDrafted.current) return;
    autoDrafted.current = true;
    void act.run(() => draftPhases(job.id)).finally(() => setBusy(false));
  }, [initial.length, job.id, act]);
  const [langs, setLangs] = useState<string[]>(job.interview_languages.length ? job.interview_languages : [DEFAULT_LANG]);
  const toggleLang = async (code: string) => {
    if (code === DEFAULT_LANG) return;
    const prev = langs;
    const next = langs.includes(code) ? langs.filter((c) => c !== code) : [...langs, code];
    setLangs(next);
    const res = await act.run(() => updateJobSettings(job.id, { interview_languages: next }));
    if (!res.ok) setLangs(prev);
  };

  const persist = async (next: Phase[], success?: string) => {
    const prev = phases;
    setPhases(next);
    const res = await act.run(
      () =>
        savePhases(
          job.id,
          next.map((p) => ({ ...p, live_level: p.live_level as Level })),
        ),
      { success },
    );
    if (!res.ok) setPhases(prev);
    return res.ok;
  };

  const total = phases.reduce((s, p) => s + p.duration_sec, 0);
  const statusPill =
    job.status === "open" ? (
      <span className="tl-pill tl-pill-ok">Live</span>
    ) : job.status === "closed" ? (
      <span className="tl-pill tl-pill-grey">Closed</span>
    ) : (
      <span className="tl-pill tl-pill-warn">Draft</span>
    );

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
          <Link href={`/employer?job=${job.id}`} className="emp-back">
            Back to jobs
          </Link>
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
              if (
                await ask({
                  title: "Close applications?",
                  body: "Candidates can no longer apply. People already shortlisted can still interview.",
                  confirmLabel: "Close",
                  danger: true,
                })
              )
                await act.run(() => closeJob(job.id));
            }}
          >
            Close applications
          </button>
        ) : (
          <button
            type="button"
            className="tl-btn tl-btn-primary"
            disabled={!phases.length}
            onClick={() => setPublishOpen(true)}
            title={approved ? undefined : "Publishing opens after approval"}
          >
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
            <span className="tl-muted">Assistant:</span>
            <span className="tl-pill tl-pill-indigo">{job.domain}</span>
            <strong style={{ fontWeight: 600 }}>{job.persona || "Not set"}</strong>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setExpertOpen(true)}>
              Edit
            </button>
          </div>
          {phases.length === 0 ? (
            <div className="tl-card emp-locked">
              <h2 className="tl-h2">{busy ? "Drafting the interview…" : "No interview yet"}</h2>
              <span>{busy ? "The Assistant is designing phases from the job description. This takes a few seconds." : "The Assistant drafts phases from the job description. You can change everything after."}</span>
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
                    <span className="emp-ai" title="Drafted by the Assistant">
                      <SparkIcon /> Assistant
                    </span>
                  </div>
                  <span style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13, color: "var(--muted)" }}>
                    <strong style={{ color: "var(--ink)", fontWeight: 600 }}>{p.competency}</strong>
                    <span>{lengthOf(p)}</span>
                    <span className="tl-pill tl-pill-grey">{p.kind === "video" ? "Same for every candidate" : "Unique per candidate"}</span>
                  </span>
                </div>
                <div className="emp-phase-lv">
                  <div>
                    Live
                    <Select
                      size="sm"
                      label={`Live level for ${p.name}`}
                      value={p.live_level}
                      onChange={(v) =>
                        persist(
                          phases.map((x, j) => (j === i ? { ...x, live_level: v } : x)),
                          `${p.name}: ${LEVEL_LABEL[v as Level]}`,
                        )
                      }
                      options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))}
                    />
                  </div>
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
                    if (await ask({ title: `Remove ${p.name}?`, body: "Its questions and scoring are deleted.", confirmLabel: "Remove", danger: true }))
                      await persist(
                        phases.filter((_, j) => j !== i),
                        `${p.name} removed`,
                      );
                  }}
                >
                  <TrashIcon />
                </button>
              </article>
            ))
          )}
          {phases.length ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="tl-btn tl-btn-secondary" style={{ flex: "1 1 200px" }} onClick={() => setAdding(true)}>
                <PlusIcon /> Add phase
              </button>
              <button
                type="button"
                className="tl-btn tl-btn-secondary"
                style={{ flex: "1 1 200px" }}
                data-testid="redraft-interview"
                aria-busy={busy}
                disabled={busy}
                onClick={async () => {
                  const ok = await ask({
                    title: "Redraft the interview?",
                    body: "The Assistant replaces these phases with a new draft from the job description. Your changes to the current phases will be lost.",
                    confirmLabel: "Redraft",
                  });
                  if (!ok) return;
                  setBusy(true);
                  await act.run(() => draftPhases(job.id));
                  setBusy(false);
                }}
              >
                <SparkIcon /> Redraft with the Assistant
              </button>
            </div>
          ) : null}
        </section>
      ) : (
        <section aria-label="Settings" className="tl-card" style={{ padding: 0, display: "flex", flexDirection: "column" }}>
          <div className="emp-setrow">
            <span className="k">Shortlist at fit score</span>
            <input
              type="number"
              min={0}
              max={100}
              value={threshold}
              onChange={(e) => setThreshold(Number(e.target.value))}
              style={{ width: 96 }}
              aria-label="Shortlist at fit score"
            />
            <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => act.run(() => updateJobSettings(job.id, { shortlist_threshold: threshold }))}>
              Save
            </button>
          </div>
          {multilingual ? (
            <div className="emp-setrow emp-setrow-wrap" data-testid="job-languages">
              <span className="k">Interview languages</span>
              <div className="emp-langs" role="group" aria-label="Interview languages">
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    className="emp-lang"
                    aria-pressed={langs.includes(l.code)}
                    disabled={l.code === DEFAULT_LANG}
                    title={l.code === DEFAULT_LANG ? "Always offered" : undefined}
                    onClick={() => void toggleLang(l.code)}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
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
            if (
              await persist(
                phases.map((x, j) => (j === cfg ? p : x)),
                "Phase saved",
              )
            )
              setCfg(null);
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

      {expertOpen ? (
        <ExpertModal job={job} onClose={() => setExpertOpen(false)} onSave={async (v) => (await act.run(() => updateExpertise(job.id, v))).ok && setExpertOpen(false)} />
      ) : null}

      <Confirm
        open={publishOpen}
        title="Publish this interview?"
        body={
          approved
            ? "The job opens for applications and shortlisted candidates can take the interview right away."
            : "Your workspace is being reviewed. You can publish after approval."
        }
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

function PhaseDrawer({
  index,
  phase,
  practice,
  hasOtherVideo,
  onClose,
  onSave,
}: {
  index: number;
  phase: Phase;
  practice: boolean;
  hasOtherVideo: boolean;
  onClose: () => void;
  onSave: (p: Phase) => void;
}) {
  const [p, setP] = useState<Phase>(phase);
  const [tab, setTab] = useState<"Competency" | "Scoring" | "Timing">("Competency");
  const switchId = useId();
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
          <div className="tl-label">
            Kind
            <Select
              label="Kind"
              fullWidth
              value={p.kind}
              onChange={(v) => set("kind", v as Phase["kind"])}
              options={[
                { value: "conversation", label: "Conversation" },
                { value: "mcq", label: "Voice multiple-choice" },
                { value: "video", label: `Video scenario${hasOtherVideo ? " (one per role)" : ""}`, disabled: hasOtherVideo },
              ]}
            />
          </div>
          <label className="tl-label">
            Competency
            <textarea rows={2} value={p.competency} onChange={(e) => set("competency", e.target.value)} />
          </label>
          <div className="emp-two">
            <div className="tl-label">
              Live level
              <Select label="Live level" fullWidth value={p.live_level} onChange={(v) => set("live_level", v)} options={LEVELS.map((l) => ({ value: l, label: LEVEL_LABEL[l] }))} />
            </div>
            <label className="tl-label">
              Questions
              <input type="number" min={1} max={20} value={p.question_count} onChange={(e) => set("question_count", Math.max(1, Number(e.target.value) || 1))} />
            </label>
          </div>
          {practice ? <span className="tl-help">Practice: {LEVEL_LABEL[practiceLevel(lv)]}</span> : null}
          <label className="emp-switch-row" htmlFor={switchId} style={{ padding: "12px 0", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
            <span style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 4 }}>
              <b>{p.kind === "video" ? "One video per role" : "New questions for each candidate"}</b>
              <InfoTip label={p.kind === "video" ? "About one video per role" : "About new questions"}>
                {p.kind === "video" ? "Every candidate sees the same video." : "Same competency and rubric, different questions."}
              </InfoTip>
            </span>
            <input id={switchId} type="checkbox" role="switch" checked={p.kind !== "video"} disabled readOnly aria-label="New questions for each candidate" />
          </label>
          {p.kind === "video" ? (
            <>
              <Field label="Video link" help="Leave empty and the Assistant writes a scenario from the brief.">
                <input type="url" placeholder="https://" value={p.video_url ?? ""} onChange={(e) => set("video_url", e.target.value || null)} />
              </Field>
              <label className="tl-label">
                Scenario brief
                <textarea
                  rows={3}
                  value={p.video_brief ?? ""}
                  placeholder="What happens in the video, and what a strong answer notices"
                  onChange={(e) => set("video_brief", e.target.value || null)}
                />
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
                <input
                  type="text"
                  aria-label={`Label for score ${r.score}`}
                  value={r.label}
                  onChange={(e) =>
                    set(
                      "rubric",
                      p.rubric.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)),
                    )
                  }
                  style={{ flex: 1 }}
                />
              </div>
              <textarea
                rows={2}
                aria-label={`What score ${r.score} looks like`}
                value={r.descriptor}
                style={{ minHeight: 64 }}
                onChange={(e) =>
                  set(
                    "rubric",
                    p.rubric.map((x, j) => (j === i ? { ...x, descriptor: e.target.value } : x)),
                  )
                }
              />
            </div>
          ))}
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Every candidate is scored on this rubric.</span>
        </div>
      ) : null}
      {tab === "Timing" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <label className="tl-label">
            Length (minutes)
            <input
              type="number"
              min={1}
              max={60}
              value={Math.round(p.duration_sec / 60)}
              style={{ maxWidth: 160 }}
              onChange={(e) => set("duration_sec", Math.max(1, Math.min(60, Number(e.target.value) || 1)) * 60)}
            />
          </label>
          <div className="tl-label">
            Follow-ups per question
            <div style={{ maxWidth: 160 }}>
              <Select
                label="Follow-ups per question"
                value={String(p.follow_ups)}
                onChange={(v) => set("follow_ups", Number(v))}
                options={[0, 1, 2, 3].map((n) => ({ value: String(n), label: String(n) }))}
              />
            </div>
          </div>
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
        <legend className="tl-label" style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 4, padding: 0, marginBottom: 6 }}>
          Phase type
          <InfoTip label="About phases">The Assistant drafts the questions. You can edit them.</InfoTip>
        </legend>
        {ADD_OPTS.map((o) => {
          const off = o.key === "video" && hasVideo;
          return (
            <label
              key={o.key}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "12px 0",
                borderBottom: "1px solid var(--line)",
                cursor: off ? "not-allowed" : "pointer",
                opacity: off ? 0.55 : 1,
              }}
            >
              <input type="radio" name="add-kind" aria-label={o.label} checked={pick === o.key} disabled={off} onChange={() => setPick(o.key)} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 15, fontWeight: 600 }}>
                  {o.label}
                  {off ? null : <InfoTip label={`About ${o.label.toLowerCase()}`}>{o.note}</InfoTip>}
                </span>
                {off ? <span className="tl-help">One video per role</span> : null}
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
      title="Assistant"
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
          <span style={{ display: "flex", alignItems: "center", gap: 4 }}>
            Domain
            <InfoTip label="About these details">Taken from the job description and used to write questions. Changes apply to new sessions.</InfoTip>
          </span>
          <Combobox
            label="Domain"
            fullWidth
            placeholder="Search domains"
            options={DOMAINS.map((x) => ({ value: x, label: x }))}
            value={[domain]}
            onChange={(v) => v[0] && setDomain(v[0])}
          />
        </div>
        <label className="tl-label">
          Persona
          <input type="text" value={persona} onChange={(e) => setPersona(e.target.value)} />
        </label>
        <TagList label="Expert in" tone="indigo" values={terms} onChange={setTerms} />
      </div>
    </Modal>
  );
}
