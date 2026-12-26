import type { Metadata } from "next";
import Link from "next/link";
import { requireEmployer } from "@/lib/auth";
import { listApplications, listJobs } from "@/lib/employer/data";
import { jobMeta, shortDate } from "@/lib/employer/format";
import { Pipeline } from "@/components/employer/Pipeline";
import { LockIcon } from "@/components/employer/icons";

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
              <Link href={`/employer/jobs/${sel.id}/design`} className="tl-btn tl-btn-ghost tl-btn-sm">
                {sel.status === "draft" ? "Continue design" : "Interview design"}
              </Link>
            </div>

            {approved ? (
              <Pipeline key={sel.id} apps={apps} threshold={sel.shortlist_threshold} jobOpen={sel.status !== "closed"} />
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
