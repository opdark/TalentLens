"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Combobox, Pager, usePager } from "@/components/ui";
import type { AppRow } from "@/lib/employer/data";
import { shortDate, STATUS_LABEL } from "@/lib/employer/format";
import { CandidateDrawer, FitPill } from "./Pipeline";
import { SearchIcon, XIcon } from "./icons";

export function CandidatesTable({ apps, jobs }: { apps: AppRow[]; jobs: { id: string; title: string; count: number }[] }) {
  const [q, setQ] = useState("");
  const [jobIds, setJobIds] = useState<string[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    return apps.filter((a) => (!jobIds.length || jobIds.includes(a.job_id)) && (!t || a.candidate.name.toLowerCase().includes(t) || a.candidate.email.toLowerCase().includes(t)));
  }, [apps, q, jobIds]);
  const pg = usePager(rows);
  const open = apps.find((a) => a.id === openId) ?? null;
  return (
    <>
      <div className="emp-filter-row">
        <div className="emp-search">
          <SearchIcon />
          <input type="search" placeholder="Search by name or email" aria-label="Search candidates" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Combobox label="Job" multiple placeholder="Search jobs" options={jobs.map((j) => ({ value: j.id, label: j.title, count: j.count }))} value={jobIds} onChange={setJobIds} />
        {jobIds.map((id) => (
          <span key={id} className="tl-filter-chip">
            {jobs.find((j) => j.id === id)?.title}
            <button type="button" aria-label="Remove filter" onClick={() => setJobIds(jobIds.filter((x) => x !== id))}>
              <XIcon size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 720 }}>
            <thead>
              <tr>
                <th>Candidate</th>
                <th className="tl-col-md">Email</th>
                <th className="tl-col-sm">Job</th>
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
                  <td colSpan={8} className="tl-empty">
                    {apps.length ? "No candidates match." : "No applications yet."}
                  </td>
                </tr>
              ) : (
                pg.rows.map((a) => (
                  <tr key={a.id} onClick={() => setOpenId(a.id)} style={{ cursor: "pointer" }}>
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
                    <td className="tl-col-md">{a.candidate.email}</td>
                    <td className="tl-col-sm">{a.job_title}</td>
                    <td className="tl-col-md">{shortDate(a.applied_at)}</td>
                    <td style={{ fontWeight: 700 }}>{a.fit_score ?? "—"}</td>
                    <td className="tl-col-sm">
                      <FitPill score={a.fit_score} band={a.fit_band} />
                    </td>
                    <td>{STATUS_LABEL[a.status]}</td>
                    <td className="tl-col-sm">
                      {a.report ? (
                        <Link href={`/employer/reports/${a.report.id}`} onClick={(e) => e.stopPropagation()} style={{ fontWeight: 600, color: "var(--accent-text)" }}>
                          {a.report.overall_score}
                        </Link>
                      ) : a.session ? (
                        "Invited"
                      ) : (
                        "—"
                      )}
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
