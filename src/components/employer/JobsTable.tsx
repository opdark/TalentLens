"use client";
import Link from "next/link";
import { useState } from "react";
import { useConfirm } from "@/components/ui";
import { deleteJob, jobDeletionImpact } from "@/lib/employer/actions/jobs";
import { shortDate } from "@/lib/employer/format";
import { EditIcon, TrashIcon } from "./icons";
import { useAction } from "./useAction";

export type JobListRow = { id: string; title: string; status: "draft" | "open" | "closed"; location: string | null; applicants: number; interviewed: number; phases: number; published_at: string | null; closes_at: string | null };

const STATUS: Record<JobListRow["status"], [string, string]> = {
  open: ["tl-pill tl-pill-ok", "Open"],
  draft: ["tl-pill tl-pill-warn", "Draft"],
  closed: ["tl-pill tl-pill-grey", "Closed"],
};

/** Every job in one table, with quick links and edit and delete on each row. */
export function JobsTable({ jobs }: { jobs: JobListRow[] }) {
  const act = useAction();
  const ask = useConfirm();
  const [busy, setBusy] = useState<string | null>(null);

  const remove = async (j: JobListRow) => {
    setBusy(j.id);
    const impact = await jobDeletionImpact(j.id).catch(() => null);
    setBusy(null);
    const n = impact?.ok ? impact.data! : { applications: j.applicants, interviews: j.interviewed };
    const lost = [n.applications ? `${n.applications} ${n.applications === 1 ? "application" : "applications"}` : "", n.interviews ? `${n.interviews} ${n.interviews === 1 ? "interview and its report" : "interviews and their reports"}` : ""].filter(Boolean);
    const ok = await ask({
      title: `Delete ${j.title}?`,
      body: lost.length
        ? `This also deletes ${lost.join(" and ")}, and the interview design. It can't be undone. To stop new applications but keep everything, close the job instead.`
        : "This deletes the job and its interview design. It can't be undone.",
      confirmLabel: "Delete job",
      danger: true,
    });
    if (!ok) return;
    setBusy(j.id);
    await act.run(() => deleteJob(j.id));
    setBusy(null);
  };

  return (
    <div className="tl-table-wrap">
      <div className="tl-table-scroll">
        <table className="tl-table" style={{ minWidth: 720 }} data-testid="jobs-table">
          <thead>
            <tr>
              <th>Job</th>
              <th>Status</th>
              <th>Applicants</th>
              <th className="tl-col-sm">Interviewed</th>
              <th className="tl-col-md">Posted</th>
              <th className="tl-col-md">Closes</th>
              <th>
                <span className="tl-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {jobs.length === 0 ? (
              <tr>
                <td colSpan={7} className="tl-empty">
                  No jobs yet. <Link href="/employer/jobs/new">Post your first job</Link>.
                </td>
              </tr>
            ) : (
              jobs.map((j) => (
                <tr key={j.id}>
                  <td>
                    <Link href={`/employer?job=${j.id}`} style={{ fontWeight: 600, color: "var(--ink)" }}>
                      {j.title}
                    </Link>
                    {j.location ? <div style={{ fontSize: 12, color: "var(--muted)" }}>{j.location}</div> : null}
                  </td>
                  <td>
                    <span className={STATUS[j.status][0]}>{STATUS[j.status][1]}</span>
                  </td>
                  <td style={{ fontWeight: 600 }}>{j.applicants}</td>
                  <td className="tl-col-sm">{j.interviewed}</td>
                  <td className="tl-col-md">{j.published_at ? shortDate(j.published_at) : "—"}</td>
                  <td className="tl-col-md">{j.closes_at ? shortDate(j.closes_at) : "—"}</td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                    <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                      <Link href={`/employer/jobs/${j.id}/design`} className="tl-btn tl-btn-ghost tl-btn-sm">
                        {j.phases ? "Interview" : "Design"}
                      </Link>
                      <Link href={`/employer/jobs/${j.id}/edit`} className="tl-icon-btn" aria-label={`Edit ${j.title}`} title="Edit job">
                        <EditIcon />
                      </Link>
                      <button type="button" className="tl-icon-btn" aria-label={`Delete ${j.title}`} title="Delete job" disabled={busy === j.id} aria-busy={busy === j.id} onClick={() => remove(j)}>
                        <TrashIcon />
                      </button>
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {ask.element}
      {act.element}
    </div>
  );
}
