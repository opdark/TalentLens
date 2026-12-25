import type { Metadata } from "next";
import { requireEmployer } from "@/lib/auth";
import { listApplications, listJobs } from "@/lib/employer/data";
import { CandidatesTable } from "@/components/employer/CandidatesTable";
import { LockIcon } from "@/components/employer/icons";

export const metadata: Metadata = { title: "Candidates" };

export default async function CandidatesPage() {
  const ctx = await requireEmployer();
  const approved = ctx.org.status === "approved";
  const [apps, jobs] = approved ? await Promise.all([listApplications(ctx.org.id), listJobs(ctx.org.id)]) : [[], []];
  return (
    <div className="emp-page">
      <div className="emp-head">
        <h1 className="tl-h1">Candidates</h1>
      </div>
      {approved ? (
        <CandidatesTable apps={apps} jobs={jobs.map((j) => ({ id: j.id, title: j.title, count: j.applicants }))} />
      ) : (
        <section className="tl-card emp-locked">
          <LockIcon size={20} />
          <h2 className="tl-h2">Candidates open after approval</h2>
          <span>We will email you when your workspace is approved.</span>
        </section>
      )}
    </div>
  );
}
