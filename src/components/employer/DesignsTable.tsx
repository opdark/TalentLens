"use client";
import Link from "next/link";
import { Pager, usePager } from "@/components/ui";
import { minutes } from "@/lib/employer/format";

type Row = { id: string; title: string; status: "draft" | "open" | "closed"; domain: string; persona: string | null; phases: number; duration_sec: number; practice: boolean };
const STATUS = { open: ["tl-pill tl-pill-ok", "Live"], draft: ["tl-pill tl-pill-warn", "Draft"], closed: ["tl-pill tl-pill-grey", "Closed"] } as const;

export function DesignsTable({ jobs }: { jobs: Row[] }) {
  const pg = usePager(jobs);
  return (
    <div className="tl-table-wrap">
      <div className="tl-table-scroll">
        <table className="tl-table" style={{ minWidth: 680 }}>
          <thead>
            <tr>
              <th>Job</th>
              <th>Interviewer</th>
              <th>Phases</th>
              <th>Length</th>
              <th>Practice</th>
              <th>Status</th>
              <th><span className="tl-sr-only">Edit</span></th>
            </tr>
          </thead>
          <tbody>
            {pg.rows.length === 0 ? (
              <tr>
                <td colSpan={7} className="tl-empty">
                  No jobs yet. <Link href="/employer/jobs/new" style={{ color: "var(--accent-text)", fontWeight: 600 }}>Post a job</Link>
                </td>
              </tr>
            ) : (
              pg.rows.map((j) => (
                <tr key={j.id}>
                  <td style={{ fontWeight: 600, color: "var(--ink)" }}>{j.title}</td>
                  <td>
                    <span className="tl-pill tl-pill-indigo">{j.domain}</span> <span style={{ marginLeft: 6 }}>{j.persona ?? ""}</span>
                  </td>
                  <td>{j.phases || "—"}</td>
                  <td>{j.phases ? minutes(j.duration_sec) : "—"}</td>
                  <td>{j.practice ? "On" : "Off"}</td>
                  <td><span className={STATUS[j.status][0]}>{STATUS[j.status][1]}</span></td>
                  <td style={{ textAlign: "right" }}>
                    <Link href={`/employer/jobs/${j.id}/design`} className="tl-btn tl-btn-secondary tl-btn-sm">
                      {j.phases ? "Edit" : "Design"}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <Pager {...pg} />
    </div>
  );
}
