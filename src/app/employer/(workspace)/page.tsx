import type { Metadata } from "next";
import Link from "next/link";
import { requireEmployer } from "@/lib/auth";
import { listApplications, listJobs } from "@/lib/employer/data";
import { jobMeta, minutes, shortDate } from "@/lib/employer/format";
import { Pipeline } from "@/components/employer/Pipeline";
import { LockIcon } from "@/components/employer/icons";
import { JobsViewSwitch } from "@/components/employer/JobsViewSwitch";

export const metadata: Metadata = { title: "Jobs" };

export default async function EmployerJobsPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const ctx = await requireEmployer();
  const { job: jobParam } = await searchParams;
  const jobs = await listJobs(ctx.org.id);
  const approved = ctx.org.status === "approved";
  const sel = jobs.find((j) => j.id === jobParam) ?? jobs[0] ?? null;
  const apps = sel && approved ? await listApplications(ctx.org.id, sel.id) : [];

  return (
    <div className="emp-page">
      <div className="emp-head">
        <h1 className="tl-h1">Jobs</h1>
        <span style={{ flex: 1 }} />
        <JobsViewSwitch current="job" />
        <Link href="/employer/jobs/new" className="tl-btn tl-btn-primary">
          Post a job
        </Link>
      </div>

      {!sel ? (
        <section className="tl-card emp-locked">
          <h2 className="tl-h2">No jobs yet</h2>
          <span>Upload a job description and the Assistant drafts the interview for you.</span>
          <Link href="/employer/jobs/new" className="tl-btn tl-btn-primary" style={{ marginTop: 8 }}>
            Post a job
          </Link>
        </section>
      ) : (
        <>
          <div role="tablist" aria-label="Job" className="tl-tabs">
            {jobs.map((j) => (
              <Link key={j.id} href={`/employer?job=${j.id}`} scroll={false} role="tab" className="tl-tab" aria-selected={j.id === sel.id} style={{ textDecoration: "none" }}>
                {j.title} <span style={{ color: "var(--muted)", fontWeight: 500 }}>{j.status === "draft" ? "Draft" : j.status === "closed" ? "Closed" : j.applicants}</span>
              </Link>
            ))}
          </div>

          <section style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div className="emp-meta" style={{ marginTop: -4 }}>
              <span>
                {[jobMeta(sel), sel.published_at ? `Posted ${shortDate(sel.published_at)}` : "Not published", sel.closes_at ? `Closes ${shortDate(sel.closes_at)}` : null].filter(Boolean).join(" · ")}
              </span>
              {sel.practice_enabled ? <span className="tl-pill tl-pill-ok">Practice on</span> : <span className="tl-pill tl-pill-grey">Practice off</span>}
              {sel.status === "draft" ? <span className="tl-pill tl-pill-warn">Draft</span> : null}
              {sel.status === "closed" ? <span className="tl-pill tl-pill-grey">Closed</span> : null}
              <span style={{ flex: 1 }} />
              {sel.phases ? (
                <span style={{ fontSize: 13, color: "var(--muted)" }}>
                  Interview: {sel.phases} {sel.phases === 1 ? "phase" : "phases"} · {minutes(sel.duration_sec)}
                </span>
              ) : null}
              <Link href={`/employer/jobs/${sel.id}/design`} className="tl-btn tl-btn-secondary tl-btn-sm" data-testid="job-design-link">
                {sel.phases ? "View interview design" : "Design the interview"}
              </Link>
            </div>

            {approved ? (
              <>
                <Pipeline key={sel.id} apps={apps} threshold={sel.shortlist_threshold} jobOpen={sel.status !== "closed"} />
                <Interviewed apps={apps} threshold={sel.shortlist_threshold} />
              </>
            ) : (
              <section className="tl-card emp-locked">
                <LockIcon size={20} />
                <h2 className="tl-h2">Candidates open after approval</h2>
                <span>Keep drafting jobs and interviews. We will email you when your workspace is approved.</span>
              </section>
            )}
          </section>
        </>
      )}
    </div>
  );
}

type App = Awaited<ReturnType<typeof listApplications>>[number];

/** Candidates who have taken this job's interview, with the headline result of each. */
function Interviewed({ apps, threshold }: { apps: App[]; threshold: number }) {
  const rows = apps.filter((a) => a.session && (a.session.status === "completed" || a.report));
  return (
    <section aria-labelledby="interviewed-h" style={{ display: "flex", flexDirection: "column", gap: 8 }} data-testid="interviewed">
      <h2 id="interviewed-h" className="tl-h2">
        Interviewed <span style={{ color: "var(--muted)", fontWeight: 500 }}>{rows.length}</span>
      </h2>
      <div className="tl-table-wrap">
        <div className="tl-table-scroll">
          <table className="tl-table" style={{ minWidth: 560 }}>
            <thead>
              <tr>
                <th>Candidate</th>
                <th className="tl-col-md">Interviewed</th>
                <th className="tl-col-sm">Length</th>
                <th>Score</th>
                <th>Result</th>
                <th>
                  <span className="tl-sr-only">Report</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="tl-empty">
                    No one has taken this interview yet. Shortlisted candidates appear here once they finish it.
                  </td>
                </tr>
              ) : (
                rows.map((a) => {
                  const s = a.session!;
                  const len = s.ended_at ? Math.max(60, (new Date(s.ended_at).getTime() - new Date(s.created_at).getTime()) / 1000) : 0;
                  const score = a.report?.overall_score ?? null;
                  return (
                    <tr key={a.id}>
                      <td style={{ fontWeight: 600, color: "var(--ink)" }}>{a.candidate.name}</td>
                      <td className="tl-col-md">{shortDate(s.ended_at ?? s.created_at)}</td>
                      <td className="tl-col-sm">{len ? minutes(len) : "—"}</td>
                      <td style={{ fontWeight: 700 }}>{score ?? "—"}</td>
                      <td>
                        {score == null ? (
                          <span className="tl-pill tl-pill-grey">Report on the way</span>
                        ) : score >= threshold ? (
                          <span className="tl-pill tl-pill-ok">Recommended{a.report?.band ? ` · ${a.report.band}` : ""}</span>
                        ) : (
                          <span className="tl-pill tl-pill-warn">Below your bar{a.report?.band ? ` · ${a.report.band}` : ""}</span>
                        )}
                      </td>
                      <td style={{ textAlign: "right" }}>
                        {a.report ? (
                          <Link href={`/employer/reports/${a.report.id}`} className="tl-btn tl-btn-secondary tl-btn-sm">
                            View report
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
