import type { Metadata } from "next";
import Link from "next/link";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { listJobs } from "@/lib/employer/data";
import { JobsTable } from "@/components/employer/JobsTable";
import { JobsViewSwitch } from "@/components/employer/JobsViewSwitch";

export const metadata: Metadata = { title: "All jobs" };

export default async function JobsListPage() {
  const ctx = await requireEmployer();
  const jobs = await listJobs(ctx.org.id);
  const ids = jobs.map((j) => j.id);
  const { data: done } = ids.length
    ? await db().from("interview_sessions").select("job_id").in("job_id", ids).eq("kind", "live").eq("status", "completed")
    : { data: [] as { job_id: string }[] };
  const interviewed = new Map<string, number>();
  for (const s of done ?? []) interviewed.set(s.job_id, (interviewed.get(s.job_id) ?? 0) + 1);
  return (
    <div className="emp-page">
      <div className="emp-head">
        <h1 className="tl-h1">Jobs</h1>
        <span style={{ flex: 1 }} />
        <JobsViewSwitch current="list" />
        <Link href="/employer/jobs/new" className="tl-btn tl-btn-primary">
          Post a job
        </Link>
      </div>
      <JobsTable
        jobs={jobs.map((j) => ({ id: j.id, title: j.title, status: j.status, location: j.location, applicants: j.applicants, interviewed: interviewed.get(j.id) ?? 0, phases: j.phases, published_at: j.published_at, closes_at: j.closes_at }))}
      />
    </div>
  );
}
