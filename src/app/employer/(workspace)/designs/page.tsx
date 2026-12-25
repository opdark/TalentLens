import type { Metadata } from "next";
import { requireEmployer } from "@/lib/auth";
import { listJobs } from "@/lib/employer/data";
import { DesignsTable } from "@/components/employer/DesignsTable";

export const metadata: Metadata = { title: "Interview designs" };

export default async function DesignsPage() {
  const ctx = await requireEmployer();
  const jobs = await listJobs(ctx.org.id);
  return (
    <div className="emp-page">
      <div className="emp-head">
        <h1 className="tl-h1">Interview designs</h1>
      </div>
      <DesignsTable jobs={jobs.map((j) => ({ id: j.id, title: j.title, status: j.status, domain: j.domain, persona: j.persona, phases: j.phases, duration_sec: j.duration_sec, practice: j.practice_enabled }))} />
    </div>
  );
}
