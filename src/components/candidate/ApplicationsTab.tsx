"use client";
import Link from "next/link";
import { useState } from "react";
import { Drawer, Pager, usePager } from "@/components/ui";
import { appStatus, asBand, BAND_PILL, dateTime, shortDate } from "@/lib/candidate/format";
import type { AppRow } from "@/lib/candidate/account";
import s from "./candidate.module.css";

function FitBand({ score, band }: { score: number; band: string | null }) {
  const b = asBand(band, score);
  return <span className={BAND_PILL[b]}>{b} fit</span>;
}

function Fit({ score, band }: { score: number | null; band: string | null }) {
  if (score == null) return <span className="tl-muted">Checking</span>;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <strong className={s.num} style={{ color: "var(--ink)" }}>
        {score}
      </strong>
      <FitBand score={score} band={band} />
    </span>
  );
}

export function ApplicationsTab({ apps }: { apps: AppRow[] }) {
  const pg = usePager(apps);
  const [open, setOpen] = useState<AppRow | null>(null);
  if (!apps.length) {
    return (
      <section aria-label="Applications" className="tl-card">
        <div className={s.empty}>
          No applications yet.{" "}
          <Link href="/" style={{ fontWeight: 600 }}>
            Browse jobs
          </Link>
        </div>
      </section>
    );
  }
  return (
    <section aria-label="Applications" className="tl-table-wrap">
      <div className="tl-table-scroll">
        <table className="tl-table" style={{ minWidth: 760 }}>
          <thead>
            <tr>
              <th>Job</th>
              <th className="tl-col-sm">Company</th>
              <th className="tl-col-md">Applied</th>
              <th className="tl-col-sm">Fit score</th>
              <th className="tl-col-md">Fit level</th>
              <th>Status</th>
              <th>
                <span className="tl-sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.map((a) => {
              const [label, cls] = appStatus(a.status);
              return (
                <tr key={a.id} className={s.row} onClick={() => setOpen(a)}>
                  <td className={s.strong}>{a.job}</td>
                  <td className="tl-col-sm">{a.company}</td>
                  <td className={`${s.nowrap} tl-col-md`}>{shortDate(a.applied)}</td>
                  <td className={`${s.num} tl-col-sm`} style={{ fontWeight: 700, color: "var(--ink)" }}>
                    {a.score ?? (
                      <span className="tl-muted" style={{ fontWeight: 400 }}>
                        Checking
                      </span>
                    )}
                  </td>
                  <td className="tl-col-md">{a.score == null ? "—" : <FitBand score={a.score} band={a.band} />}</td>
                  <td>
                    <span className={cls}>{a.booking?.status === "booked" ? "Interview booked" : label}</span>
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }} onClick={(e) => e.stopPropagation()}>
                    <span style={{ display: "inline-flex", gap: 8 }}>
                      {a.liveId ? (
                        <Link href={`/interview/${a.liveId}/check`} className="tl-btn tl-btn-primary tl-btn-sm">
                          Start interview
                        </Link>
                      ) : a.canBook ? (
                        <Link href={`/book/${a.id}`} className="tl-btn tl-btn-primary tl-btn-sm">
                          Book interview
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        className={`tl-btn tl-btn-secondary tl-btn-sm${a.liveId || a.canBook ? ` ${s.hideSm}` : ""}`}
                        onClick={() => setOpen(a)}
                        aria-label={`View ${a.job} application`}
                      >
                        View
                      </button>
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />
      <Drawer
        open={!!open}
        onClose={() => setOpen(null)}
        title={open?.job ?? ""}
        subtitle={open ? `${open.company} · applied ${shortDate(open.applied)}` : undefined}
        footer={
          open ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href={`/jobs/${open.job_id}`} className="tl-btn tl-btn-secondary">
                View job
              </Link>
              {open.canBook ? (
                <Link href={`/book/${open.id}`} className={open.liveId ? "tl-btn tl-btn-secondary" : "tl-btn tl-btn-primary"}>
                  Book interview
                </Link>
              ) : null}
              {open.liveId ? (
                <Link href={`/interview/${open.liveId}/check`} className="tl-btn tl-btn-primary">
                  Start interview
                </Link>
              ) : null}
            </div>
          ) : null
        }
      >
        {open ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 24, flexWrap: "wrap", paddingBottom: 16, borderBottom: "1px solid var(--line)" }}>
              <div className={s.stat}>
                <span className={s.statLabel}>CV fit</span>
                <Fit score={open.score} band={open.band} />
              </div>
              <div className={s.stat}>
                <span className={s.statLabel}>Status</span>
                <span className={appStatus(open.status)[1]} style={{ alignSelf: "flex-start" }}>
                  {appStatus(open.status)[0]}
                </span>
              </div>
            </div>
            {open.summary ? <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>{open.summary}</p> : null}
            <h3 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Timeline</h3>
            <ol className={s.timeline}>
              {[
                ["Applied", dateTime(open.applied)],
                ...(open.score != null ? [[`CV screened · fit ${open.score}`, dateTime(open.applied)]] : []),
                ...(open.status === "shortlisted" || open.booking ? [["Shortlisted", ""]] : []),
                ...(open.booking?.starts_at ? [["Interview booked", dateTime(open.booking.starts_at)]] : []),
                ...(open.status === "rejected" ? [["Not selected", ""]] : []),
                ...(open.status === "applied" || open.status === "screened" ? [["In review by employer", "Now"]] : []),
              ].map(([what, when], i, arr) => (
                <li key={what}>
                  <span className={s.dotCol}>
                    <span className={s.dot} style={{ background: i === arr.length - 1 ? "var(--accent)" : "var(--line-strong)" }} />
                    <span className={s.dotLine} />
                  </span>
                  <span style={{ display: "flex", flexDirection: "column", gap: 2, paddingBottom: 16 }}>
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{what}</span>
                    {when ? <span style={{ fontSize: 12, color: "var(--muted)" }}>{when}</span> : null}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}
