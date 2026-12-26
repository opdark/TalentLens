"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { InfoTip, Modal, Select, useConfirm, useToast } from "@/components/ui";
import { markHired, rejectApplication } from "@/lib/employer/actions/pipeline";
import { createShare, revokeShare, type ShareInfo } from "@/lib/employer/actions/reports";
import { BAND_PILL, bandOf, initials, longDate, shortDate } from "@/lib/employer/format";
import { CheckIcon, DownloadIcon, FileIcon, ShareIcon, XIcon } from "./icons";
import { useAction } from "./useAction";

type Phase = { position: number; name: string; level: string; score: number | null; feedback: string | null; evidence: { quote: string; note: string | null; at: string | null }[] };
type Props = {
  report: { id: string; overall: number; band: string; recommendation: string | null; summary: string | null; strengths: string[]; risks: string[]; next_steps: string | null; created_at: string };
  job: { id: string; title: string };
  candidate: { name: string; email: string; anon: string };
  application: { id: string; status: string; fit_score: number | null; fit_band: string | null } | null;
  phases: Phase[];
  events: { id: number; at: string; kind: string; label: string }[];
  turns: { id: number; at: string; role: string; content: string; phase: number }[];
  phaseNames: Record<number, string>;
  share: ShareInfo | null;
};

const TABS = ["Summary", "Evidence", "Integrity", "Transcript"] as const;
const SECTIONS = [
  ["summary", "Summary and recommendation"],
  ["phases", "Phase scores with evidence"],
  ["strengths", "Strengths and risks"],
  ["integrity", "Integrity checks"],
  ["transcript", "Transcript appendix"],
] as const;
const T_OPTS = [
  ["timestamps", "Timestamps"],
  ["phases", "Phase headings"],
] as const;
type Kind = "report" | "transcript_pdf" | "transcript_txt";

export function ReportView(p: Props) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Summary");
  const [menu, setMenu] = useState(false);
  const [dl, setDl] = useState<Kind | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [share, setShare] = useState<ShareInfo | null>(p.share);
  const ask = useConfirm();
  const act = useAction();
  const app = p.application;
  const fit = app ? bandOf(app.fit_score, app.fit_band) : null;
  const flags = p.events.filter((e) => e.kind !== "connection_drop");

  return (
    <div className="emp-page emp-report">
      <Link href={`/employer?job=${p.job.id}`} className="emp-back">Back to applicants</Link>

      <section style={{ display: "flex", flexWrap: "wrap", gap: 16, alignItems: "center" }}>
        <div className="emp-avatar">{initials(p.candidate.name)}</div>
        <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ display: "flex", alignItems: "baseline", gap: 12, flexWrap: "wrap" }}>
            <h1 className="tl-h1">{p.candidate.name}</h1>
            <span style={{ fontSize: 26, fontWeight: 700, letterSpacing: "-0.03em", color: "var(--accent-ink)" }}>{p.report.overall}</span>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            {app?.status === "rejected" ? <span className="tl-pill tl-pill-bad">Rejected</span> : app?.status === "hired" ? <span className="tl-pill tl-pill-ok">Hired</span> : p.report.recommendation ? <span className="tl-pill tl-pill-indigo" style={{ whiteSpace: "normal", lineHeight: 1.35 }}>{p.report.recommendation}</span> : null}
            {fit ? <span className={BAND_PILL[fit]}>{fit} fit · {app?.fit_score}</span> : null}
            {share ? (
              <span className="tl-pill tl-pill-info">
                <ShareIcon size={12} /> Shared with candidate
              </span>
            ) : null}
            <span style={{ fontSize: 12, color: "var(--muted)" }}>{shortDate(p.report.created_at)} · a person decides</span>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <div className="emp-dl">
            <button type="button" className="tl-btn tl-btn-secondary" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
              <DownloadIcon /> Download
            </button>
            {menu ? (
              <>
                <div onClick={() => setMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 34 }} />
                <div role="menu" aria-label="Download" className="emp-menu-pop">
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); setDl("report"); }}>
                    <FileIcon /> <span className="emp-menu-t">Performance report (PDF)<span>Scores, evidence, insights</span></span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); setDl("transcript_pdf"); }}>
                    <FileIcon /> <span className="emp-menu-t">Transcript (PDF)<span>Full conversation with timestamps</span></span>
                  </button>
                  <button type="button" role="menuitem" onClick={() => { setMenu(false); setDl("transcript_txt"); }}>
                    <FileIcon /> <span className="emp-menu-t">Transcript (TXT)</span>
                  </button>
                </div>
              </>
            ) : null}
          </div>
          <button type="button" className="tl-btn tl-btn-secondary" aria-haspopup="dialog" onClick={() => setShareOpen(true)}>
            <ShareIcon /> Share with candidate
          </button>
          {app && app.status !== "rejected" && app.status !== "hired" ? (
            <>
              <button
                type="button"
                className="tl-btn tl-btn-danger-outline"
                onClick={async () => {
                  if (await ask({ title: `Reject ${p.candidate.name}?`, body: "They get a rejection email. This can't be undone.", confirmLabel: "Reject", danger: true })) await act.run(() => rejectApplication(app.id));
                }}
              >
                Reject
              </button>
              <button
                type="button"
                className="tl-btn tl-btn-primary"
                onClick={async () => {
                  if (await ask({ title: `Mark ${p.candidate.name} as hired?`, body: "The application moves to Hired. No email is sent.", confirmLabel: "Mark as hired" })) await act.run(() => markHired(app.id));
                }}
              >
                Mark as hired
              </button>
            </>
          ) : null}
        </div>
      </section>

      <div role="tablist" aria-label="Report" className="tl-tabs">
        {TABS.map((t) => (
          <button key={t} type="button" role="tab" className="tl-tab" aria-selected={tab === t} onClick={() => setTab(t)}>
            {t}
          </button>
        ))}
      </div>

      {tab === "Summary" ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {p.report.summary ? <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ink)" }}>{p.report.summary}</p> : null}
          {p.phases.map((ph) => (
            <div key={ph.position} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                <span style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "baseline", gap: "4px 10px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{ph.name}</span>
                  <span style={{ fontSize: 12, color: "var(--muted)" }}>{ph.level}</span>
                </span>
                <span style={{ fontSize: 15, fontWeight: 700 }}>{ph.score ?? "—"}</span>
              </div>
              <div className="tl-bar"><span style={{ width: `${ph.score ?? 0}%` }} /></div>
            </div>
          ))}
          {p.report.strengths.length ? (
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 className="tl-h2" style={{ fontSize: 14 }}>Strengths</h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.55, color: "var(--ink-2)", display: "flex", flexDirection: "column", gap: 4 }}>
                {p.report.strengths.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          ) : null}
          {p.report.risks.length ? (
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 className="tl-h2" style={{ fontSize: 14 }}>Concerns</h2>
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14, lineHeight: 1.55, color: "var(--ink-2)", display: "flex", flexDirection: "column", gap: 4 }}>
                {p.report.risks.map((s) => <li key={s}>{s}</li>)}
              </ul>
            </div>
          ) : null}
          {p.report.next_steps ? (
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 8 }}>
              <h2 className="tl-h2" style={{ fontSize: 14 }}>Next steps</h2>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)", lineHeight: 1.55 }}>{p.report.next_steps}</p>
            </div>
          ) : null}
        </section>
      ) : null}

      {tab === "Evidence" ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", padding: 0 }}>
          {p.phases.flatMap((ph) => ph.evidence.map((e, i) => ({ ...e, phase: ph.name, key: `${ph.position}-${i}`, score: ph.score }))).map((e, i) => (
            <figure key={e.key} style={{ margin: 0, padding: "16px 20px", borderTop: i ? "1px solid var(--line)" : 0, display: "flex", flexDirection: "column", gap: 8 }}>
              <blockquote style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--ink)" }}>“{e.quote}”</blockquote>
              <figcaption style={{ display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12, alignItems: "center" }}>
                <span className="tl-pill tl-pill-indigo">{e.phase}</span>
                {e.note ? <span style={{ color: "var(--ink-2)" }}>{e.note}</span> : null}
                {e.at ? <span style={{ color: "var(--muted)" }}>{e.at}</span> : null}
              </figcaption>
            </figure>
          ))}
          {p.phases.every((ph) => !ph.evidence.length) ? (
            <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 12 }}>
              {p.phases.map((ph) => (
                <div key={ph.position} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: 14, fontWeight: 600 }}>{ph.name} · {ph.score ?? "—"}</span>
                  <span style={{ fontSize: 14, color: "var(--ink-2)", lineHeight: 1.5 }}>{ph.feedback ?? "No notes for this phase."}</span>
                </div>
              ))}
            </div>
          ) : null}
          <p className="tl-help" style={{ margin: 0, padding: "12px 20px", borderTop: "1px solid var(--line)" }}>Questions differed per candidate; scored on the same rubric.</p>
        </section>
      ) : null}

      {tab === "Integrity" ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h2 className="tl-h2">{flags.length ? `${flags.length} ${flags.length === 1 ? "flag" : "flags"} to review` : "No flags"}</h2>
          <ol style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10, fontSize: 14, color: "var(--ink-2)" }}>
            {p.events.map((e) => (
              <li key={e.id} style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
                <span style={{ fontWeight: 600, fontVariantNumeric: "tabular-nums", color: "var(--ink)", width: 44, flex: "none" }}>{e.at}</span>
                {e.kind === "connection_drop" ? (
                  <span style={{ lineHeight: 1.7 }}>
                    <span className="tl-pill tl-pill-info" style={{ marginRight: 6 }}>Connection</span>Not counted against the candidate.
                  </span>
                ) : (
                  <span style={{ color: "var(--warn-ink)", fontWeight: 600 }}>{e.label}</span>
                )}
              </li>
            ))}
            {!flags.length ? (
              <li style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <span style={{ width: 44, flex: "none", display: "flex", color: "var(--ok-ink)" }}><CheckIcon /></span>
                <span>One screen · one face · in focus</span>
              </li>
            ) : null}
          </ol>
          <span style={{ fontSize: 12, color: "var(--muted)" }}>Flags are signals, not proof.</span>
        </section>
      ) : null}

      {tab === "Transcript" ? (
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <h2 className="tl-h2" style={{ flex: 1 }}>Transcript</h2>
            <button type="button" className="tl-icon-btn" aria-label="Download transcript" title="Download transcript" onClick={() => setDl("transcript_pdf")}>
              <DownloadIcon />
            </button>
          </div>
          <div>
            {p.turns.length === 0 ? <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>No transcript for this interview.</p> : null}
            {p.turns.map((t) => (
              <div key={t.id} className="emp-turn">
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)", fontVariantNumeric: "tabular-nums" }}>{t.at}</span>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ink)" }}>{t.role === "interviewer" ? "Assistant" : t.role === "candidate" ? "Candidate" : "Note"}</span>
                <span />
                <p style={{ margin: 0, fontSize: 14, lineHeight: 1.55, color: "var(--ink-2)" }}>{t.content}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <footer style={{ marginTop: 8, fontSize: 12, color: "var(--muted)" }}>Downloads are logged.</footer>

      {dl ? <DownloadModal kind={dl} reportId={p.report.id} anonLabel={p.candidate.anon} onClose={() => setDl(null)} /> : null}
      {shareOpen ? <ShareModal reportId={p.report.id} candidateName={p.candidate.name} share={share} setShare={setShare} onClose={() => setShareOpen(false)} /> : null}
      {ask.element}
      {act.element}
    </div>
  );
}

function DownloadModal({ kind, reportId, anonLabel, onClose }: { kind: Kind; reportId: string; anonLabel: string; onClose: () => void }) {
  const toast = useToast();
  const isReport = kind === "report";
  const [inc, setInc] = useState<string[]>(isReport ? SECTIONS.slice(0, 4).map(([k]) => k) : T_OPTS.map(([k]) => k));
  const [anon, setAnon] = useState(false);
  const anonId = useId();
  const [busy, setBusy] = useState(false);
  const items = isReport ? SECTIONS : T_OPTS;
  const go = async () => {
    setBusy(true);
    const qs = new URLSearchParams({ format: kind, anon: anon ? "1" : "0", [isReport ? "sections" : "options"]: inc.join(",") });
    try {
      const res = await fetch(`/api/employer/reports/${reportId}/download?${qs}`);
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const name = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") ?? "")?.[1] ?? "download";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(isReport ? "Report downloaded" : "Transcript downloaded");
      onClose();
    } catch {
      toast("Download failed. Please try again.");
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={() => !busy && onClose()}
      title="Download report"
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="button" className="tl-btn tl-btn-primary" aria-busy={busy} disabled={busy || (isReport && inc.length === 0)} onClick={go}>
            Download
          </button>
        </>
      }
    >
      <span className="tl-help" style={{ marginTop: -10 }}>{{ report: "Performance report · PDF", transcript_pdf: "Transcript · PDF", transcript_txt: "Transcript · TXT" }[kind]}</span>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
        <legend className="tl-label" style={{ padding: 0, marginBottom: 4 }}>Include</legend>
        {items.map(([k, label]) => (
          <label key={k} className="emp-check">
            <input type="checkbox" checked={inc.includes(k)} onChange={() => setInc((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]))} />
            {label}
          </label>
        ))}
      </fieldset>
      <label htmlFor={anonId} style={{ display: "flex", alignItems: "center", gap: 12, paddingTop: 12, borderTop: "1px solid var(--line)", cursor: "pointer" }}>
        <span style={{ flex: 1, display: "flex", alignItems: "center", gap: 4, fontSize: 14, fontWeight: 600, color: "var(--ink-2)" }}>
          Hide candidate name
          <InfoTip label="About hiding the name">Shares as {anonLabel}</InfoTip>
        </span>
        <input id={anonId} type="checkbox" role="switch" aria-label="Hide candidate name" checked={anon} onChange={(e) => setAnon(e.target.checked)} />
      </label>
      <span style={{ fontSize: 12, color: "var(--muted)" }}>Prepared by the TalentLens Assistant. Decisions stay with you.</span>
    </Modal>
  );
}

function Inc({ ok, children }: { ok: boolean; children: string }) {
  return (
    <li style={{ display: "flex", gap: 8, alignItems: "center", color: ok ? "var(--ink-2)" : "var(--muted)" }}>
      <span style={{ color: ok ? "var(--ok-ink)" : "var(--muted)", display: "flex" }}>{ok ? <CheckIcon size={14} /> : <XIcon size={14} />}</span>
      {children}
    </li>
  );
}

function ShareModal({ reportId, candidateName, share, setShare, onClose }: { reportId: string; candidateName: string; share: ShareInfo | null; setShare: (s: ShareInfo | null) => void; onClose: () => void }) {
  const toast = useToast();
  const ask = useConfirm();
  const act = useAction();
  const [days, setDays] = useState<7 | 14 | 30>(14);
  const [note, setNote] = useState("");
  const [email, setEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const create = async () => {
    setBusy(true);
    const res = await act.run(() => createShare({ reportId, days, note, email }));
    setBusy(false);
    if (res.ok && res.data) setShare(res.data);
  };
  const revoke = async () => {
    if (!share) return;
    if (!(await ask({ title: "Revoke this link?", body: "The candidate will lose access.", confirmLabel: "Revoke", danger: true }))) return;
    const res = await act.run(() => revokeShare(share.id));
    if (res.ok) setShare(null);
  };
  return (
    <>
      <Modal
        open={!ask.element}
        onClose={() => !busy && onClose()}
        title="Share with candidate"
        footer={
          share ? (
            <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="tl-btn tl-btn-danger-outline" onClick={revoke}>
                Revoke link
              </button>
              <button type="button" className="tl-btn tl-btn-primary" onClick={onClose}>
                Done
              </button>
            </div>
          ) : (
            <>
              <button type="button" className="tl-btn tl-btn-secondary" onClick={onClose} disabled={busy}>
                Cancel
              </button>
              <button type="button" className="tl-btn tl-btn-primary" aria-busy={busy} disabled={busy} onClick={create}>
                Create link
              </button>
            </>
          )
        }
      >
        {share ? (
          <>
            <div style={{ display: "flex", gap: 8 }}>
              <input readOnly aria-label="Candidate link" value={share.url} style={{ flex: 1, minWidth: 0 }} onFocus={(e) => e.target.select()} />
              <button
                type="button"
                className="tl-btn tl-btn-secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(share.url);
                    toast("Link copied");
                  } catch {
                    toast("Copy the link from the box");
                  }
                }}
              >
                Copy
              </button>
            </div>
            <span className="tl-help">
              Expires {longDate(share.expires_at)} · Viewed {share.view_count} {share.view_count === 1 ? "time" : "times"}
            </span>
            <a href={share.url} target="_blank" rel="noreferrer" style={{ fontSize: 14, fontWeight: 600, alignSelf: "flex-start", minHeight: 40, display: "inline-flex", alignItems: "center", color: "var(--accent-text)" }}>
              Preview as candidate
            </a>
          </>
        ) : (
          <>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px 24px" }}>
              <div style={{ flex: "1 1 160px", display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="tl-label">Included</span>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                  <Inc ok>Overall score</Inc>
                  <Inc ok>Summary per phase</Inc>
                  <Inc ok>Strengths</Inc>
                  <Inc ok>Next steps</Inc>
                </ul>
              </div>
              <div style={{ flex: "1 1 160px", display: "flex", flexDirection: "column", gap: 8 }}>
                <span className="tl-label">Not included</span>
                <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 6, fontSize: 14 }}>
                  <Inc ok={false}>Questions</Inc>
                  <Inc ok={false}>Transcript</Inc>
                  <Inc ok={false}>Evidence quotes</Inc>
                  <Inc ok={false}>Integrity checks</Inc>
                </ul>
              </div>
            </div>
            <div className="tl-label" style={{ paddingTop: 12, borderTop: "1px solid var(--line)" }}>
              Link expires
              <Select
                label="Link expires"
                fullWidth
                value={String(days)}
                onChange={(v) => setDays(Number(v) as 7 | 14 | 30)}
                options={[
                  { value: "7", label: "7 days" },
                  { value: "14", label: "14 days" },
                  { value: "30", label: "30 days" },
                ]}
              />
            </div>
            <label className="tl-label">
              Add a personal note (optional)
              <textarea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} style={{ minHeight: 64 }} />
            </label>
            <label className="emp-check">
              <input type="checkbox" checked={email} onChange={(e) => setEmail(e.target.checked)} />
              Email the link to {candidateName}
            </label>
          </>
        )}
      </Modal>
      {ask.element}
      {act.element}
    </>
  );
}
