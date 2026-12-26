"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Drawer, Pager, useConfirm, usePager } from "@/components/ui";
import { rejectApplication, resendInvite, screenApplication, shortlistApplication } from "@/lib/employer/actions/pipeline";
import type { AppRow } from "@/lib/employer/data";
import { BAND_PILL, bandOf, dateTime, shortDate, STATUS_LABEL, type Band } from "@/lib/employer/format";
import { useAction } from "./useAction";

const FILTERS: ("All" | Band)[] = ["All", "Strong", "Good", "Partial", "Low"];
const SHORTLISTED = ["shortlisted", "invited", "interviewed", "hired"];

export function FitPill({ score, band }: { score: number | null; band: string | null }) {
  const b = bandOf(score, band);
  if (!b) return <span className="tl-pill tl-pill-grey">Not screened</span>;
  return <span className={BAND_PILL[b]}>{b} fit</span>;
}

function interviewCell(a: AppRow): string {
  if (a.report) return String(a.report.overall_score);
  if (a.session?.status === "in_progress" || a.session?.status === "paused") return "In progress";
  if (a.booking?.status === "booked") return `Booked ${shortDate(a.booking.starts_at)}`;
  if (a.session?.status === "ready") return "Invited";
  return "—";
}

export function Pipeline({ apps, threshold, jobOpen }: { apps: AppRow[]; threshold: number; jobOpen: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All");
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => apps.filter((a) => filter === "All" || bandOf(a.fit_score, a.fit_band) === filter), [apps, filter]);
  const pg = usePager(rows);
  const stages = [
    ["Applied", apps.length],
    ["Screened", apps.filter((a) => a.fit_score != null).length],
    ["Shortlisted", apps.filter((a) => SHORTLISTED.includes(a.status)).length],
    ["Booked", apps.filter((a) => a.booking?.status === "booked" || a.booking?.status === "done").length],
    ["Interviewed", apps.filter((a) => a.report || a.status === "interviewed").length],
    ["Recommended", apps.filter((a) => a.report && a.report.overall_score >= threshold).length],
  ] as const;
  const open = apps.find((a) => a.id === openId) ?? null;

  return (
    <>
      <ol aria-label="Pipeline" className="tl-card emp-stages" style={{ padding: 0 }}>
        {stages.map(([label, n]) => (
          <li key={label}>
            <span>{label}</span>
            <b>{n}</b>
          </li>
        ))}
      </ol>

      <div className="emp-filter-row">
        {FILTERS.map((f) => (
          <button key={f} type="button" className="tl-chip" aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === "All" ? "All" : `${f} fit`}
          </button>
        ))}
      </div>

      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 620 }}>
            <thead>
              <tr>
                <th>Candidate</th>
                <th className="tl-col-md">Applied</th>
                <th>Fit score</th>
                <th className="tl-col-sm">Fit level</th>
                <th>Status</th>
                <th className="tl-col-sm">Interview</th>
              </tr>
            </thead>
            <tbody>
              {pg.rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="tl-empty">
                    {apps.length === 0 ? (jobOpen ? "No applications yet." : "No applications.") : "No candidates at this fit level."}
                  </td>
                </tr>
              ) : (
                pg.rows.map((a) => (
                  <tr key={a.id} onClick={() => setOpenId(a.id)} className={a.id === openId ? "emp-row-on" : undefined} style={{ cursor: "pointer" }}>
                    <td>
                      <button
                        type="button"
                        className="emp-link-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenId(a.id);
                        }}
                      >
                        {a.candidate.name}
                      </button>
                    </td>
                    <td className="tl-col-md">{shortDate(a.applied_at)}</td>
                    <td style={{ fontWeight: 700 }}>{a.fit_score ?? "—"}</td>
                    <td className="tl-col-sm">
                      <FitPill score={a.fit_score} band={a.fit_band} />
                    </td>
                    <td>{STATUS_LABEL[a.status]}</td>
                    <td className="tl-col-sm" style={{ whiteSpace: "nowrap" }}>
                      {interviewCell(a)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <Pager {...pg} />
      </div>

      {open ? <CandidateDrawer app={open} onClose={() => setOpenId(null)} /> : null}
    </>
  );
}

const TABS = ["Overview", "CV fit", "Interview", "Activity"] as const;

export function CandidateDrawer({ app, onClose }: { app: AppRow; onClose: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Overview");
  const ask = useConfirm();
  const act = useAction();
  const [busy, setBusy] = useState(false);
  const shortlisted = SHORTLISTED.includes(app.status);
  const name = app.candidate.name;

  const doShortlist = async () => {
    if (!(await ask({ title: `Shortlist ${name}?`, body: "They move to Shortlisted and get an email with the interview link.", confirmLabel: "Shortlist" }))) return;
    setBusy(true);
    await act.run(() => shortlistApplication(app.id));
    setBusy(false);
  };
  const doReject = async () => {
    if (!(await ask({ title: `Reject ${name}?`, body: "They get a rejection email. This can't be undone.", confirmLabel: "Reject", danger: true }))) return;
    setBusy(true);
    await act.run(() => rejectApplication(app.id));
    setBusy(false);
  };
  const doResend = async () => {
    if (!(await ask({ title: "Send the invite again?", body: `${name} gets the interview link and booking link again.`, confirmLabel: "Send" }))) return;
    await act.run(() => resendInvite(app.id), { refresh: false });
  };
  const doScreen = async () => {
    setBusy(true);
    await act.run(() => screenApplication(app.id));
    setBusy(false);
  };

  const activity: { what: string; when: string }[] = [{ what: "Applied", when: dateTime(app.applied_at) }];
  if (app.fit_score != null) activity.push({ what: `Screened by the Assistant: ${app.fit_score} · ${bandOf(app.fit_score, app.fit_band)} fit`, when: dateTime(app.applied_at) });
  if (app.session) activity.push({ what: "Shortlisted, interview link sent", when: dateTime(app.session.created_at) });
  if (app.booking?.status === "booked") activity.push({ what: "Interview booked", when: app.booking.starts_at ? dateTime(app.booking.starts_at) : "—" });
  if (app.report) activity.push({ what: `Interview completed · score ${app.report.overall_score}`, when: dateTime(app.report.created_at) });
  if (app.status === "rejected") activity.push({ what: "Rejected", when: "—" });
  if (app.status === "hired") activity.push({ what: "Hired", when: "—" });

  return (
    <>
      <Drawer
        open
        onClose={onClose}
        title={name}
        subtitle={`${app.candidate.email} · applied ${shortDate(app.applied_at)}`}
        footer={
          app.report ? (
            <Link href={`/employer/reports/${app.report.id}`} className="tl-btn tl-btn-dark">
              Open full report
            </Link>
          ) : undefined
        }
      >
        <div role="tablist" className="tl-tabs" style={{ margin: "-20px -20px 0" }}>
          {TABS.map((t) => (
            <button key={t} type="button" role="tab" className="tl-tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        {tab === "Overview" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
              <div style={{ flex: "1 1 140px", display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>CV fit</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span style={{ fontSize: 26, fontWeight: 700 }}>{app.fit_score ?? "—"}</span>
                  <FitPill score={app.fit_score} band={app.fit_band} />
                </span>
              </div>
              <div style={{ flex: "1 1 140px", display: "flex", flexDirection: "column", gap: 6 }}>
                <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>Status</span>
                <span style={{ fontSize: 16, fontWeight: 600 }}>{STATUS_LABEL[app.status]}</span>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>Interview {interviewCell(app)}</span>
              </div>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Assistant summary</h3>
              <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)", lineHeight: 1.55 }}>{app.screening.summary || "The summary appears after the CV is screened."}</p>
            </div>
            {app.status !== "rejected" && app.status !== "hired" ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Next step</h3>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {!shortlisted ? (
                    <button type="button" className="tl-btn tl-btn-primary" aria-busy={busy} disabled={busy} onClick={doShortlist}>
                      Shortlist
                    </button>
                  ) : app.session && !app.report ? (
                    <button type="button" className="tl-btn tl-btn-secondary" onClick={doResend}>
                      Send invite again
                    </button>
                  ) : null}
                  {app.fit_score == null ? (
                    <button type="button" className="tl-btn tl-btn-secondary" disabled={busy} onClick={doScreen}>
                      Screen CV
                    </button>
                  ) : null}
                  <button type="button" className="tl-btn tl-btn-danger-outline" disabled={busy} onClick={doReject}>
                    Reject
                  </button>
                </div>
                <span style={{ fontSize: 12, color: "var(--muted)" }}>The Assistant recommends; you decide.</span>
              </div>
            ) : null}
          </div>
        ) : null}
        {tab === "CV fit" ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            {(app.screening.matched ?? []).map((m) => (
              <div key={`m-${m}`} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{m}</span>
                <span className="tl-pill tl-pill-strong">Met</span>
              </div>
            ))}
            {(app.screening.gaps ?? []).map((m) => (
              <div key={`g-${m}`} style={{ padding: "12px 0", borderBottom: "1px solid var(--line)", display: "flex", alignItems: "center", gap: 8 }}>
                <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{m}</span>
                <span className="tl-pill tl-pill-low">Missing</span>
              </div>
            ))}
            {!app.screening.matched?.length && !app.screening.gaps?.length ? (
              <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
                Not screened yet.
              </p>
            ) : null}
          </div>
        ) : null}
        {tab === "Interview" ? (
          app.report ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <span style={{ fontSize: 14, color: "var(--ink-2)" }}>
                Overall <strong style={{ fontSize: 20 }}>{app.report.overall_score}</strong> · {app.report.band}
              </span>
              <Link href={`/employer/reports/${app.report.id}`} className="tl-btn tl-btn-secondary" style={{ alignSelf: "flex-start" }}>
                View report
              </Link>
            </div>
          ) : (
            <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
              {app.session ? "Invited. Not interviewed yet." : "Not interviewed yet."}
            </p>
          )
        ) : null}
        {tab === "Activity" ? (
          <ol className="emp-timeline">
            {activity.map((e, i) => (
              <li key={i}>
                <span className="dot">
                  <i />
                  <u />
                </span>
                <span className="txt">
                  <b>{e.what}</b>
                  <span>{e.when}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : null}
      </Drawer>
      {ask.element}
      {act.element}
    </>
  );
}
