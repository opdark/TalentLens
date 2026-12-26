"use client";
import Link from "next/link";
import { Pager, usePager } from "@/components/ui";
import { shortDate } from "@/lib/candidate/format";
import type { PracticeRow } from "@/lib/candidate/account";
import s from "./candidate.module.css";

const STATUS: Record<string, string> = { ready: "Not started", in_progress: "In progress", paused: "Paused", completed: "Completed", abandoned: "Not finished" };

export function PracticeTab({ rows }: { rows: PracticeRow[] }) {
  const pg = usePager(rows);
  return (
    <section aria-label="Practice" className={s.section}>
      <div className={s.head}>
        <h2 className="tl-h2">Practice sessions</h2>
        <Link href="/practice" className="tl-btn tl-btn-primary">
          Start a practice
        </Link>
      </div>
      {rows.length ? (
        <div className="tl-table-wrap">
          <div className="tl-table-scroll">
            <table className="tl-table" style={{ minWidth: 600 }}>
              <thead>
                <tr>
                  <th>Role</th>
                  <th className="tl-col-sm">Company</th>
                  <th className="tl-col-md">Date</th>
                  <th className="tl-col-sm">Status</th>
                  <th>Score</th>
                  <th>
                    <span className="tl-sr-only">Action</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {pg.rows.map((p) => (
                  <tr key={p.id}>
                    <td className={s.strong}>{p.role}</td>
                    <td className="tl-col-sm">{p.company || "—"}</td>
                    <td className={`${s.nowrap} tl-col-md`}>{shortDate(p.date)}</td>
                    <td className="tl-col-sm">{STATUS[p.status] ?? p.status}</td>
                    <td className={s.num} style={{ fontWeight: 700, color: "var(--ink)" }}>
                      {p.score ?? "–"}
                    </td>
                    <td style={{ textAlign: "right" }}>
                      {p.status === "completed" ? (
                        <Link href={`/interview/${p.id}/feedback`} className="tl-btn tl-btn-secondary tl-btn-sm">
                          View feedback
                        </Link>
                      ) : p.status === "ready" || p.status === "in_progress" || p.status === "paused" ? (
                        <Link href={`/interview/${p.id}`} className="tl-btn tl-btn-secondary tl-btn-sm">
                          Continue
                        </Link>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager {...pg} />
        </div>
      ) : (
        <div className="tl-card">
          <div className={s.empty}>No practice sessions yet. Pick a job with practice available to start.</div>
        </div>
      )}
    </section>
  );
}
