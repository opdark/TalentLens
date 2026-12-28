import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getJob } from "@/lib/employer/data";
import { dateInput } from "@/lib/employer/format";
import { NewJob, type Draft } from "@/components/employer/NewJob";

export const metadata: Metadata = { title: "Edit job" };

export default async function EditJobPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployer();
  const { id } = await params;
  const job = await getJob(ctx.org.id, id);
  if (!job) notFound();
  const { data: google } = await db().from("org_connections").select("account_email").eq("org_id", ctx.org.id).eq("kind", "google").maybeSingle();
  const draft: Draft = {
    title: job.title,
    domain: job.domain,
    persona: job.persona ?? "",
    seniority: (job.seniority ?? "Mid-level") as Draft["seniority"],
    summary: job.summary ?? "",
    location: job.location,
    work_mode: job.work_mode as Draft["work_mode"],
    must_haves: job.must_haves ?? [],
    nice_to_haves: job.nice_to_haves ?? [],
    red_flags: job.red_flags ?? [],
    key_terms: job.key_terms ?? [],
    must_verify: job.must_verify ?? [],
    shortlist_threshold: job.shortlist_threshold,
    opens_at: dateInput(job.opens_at ?? job.created_at),
    closes_at: dateInput(job.closes_at ?? new Date(new Date(job.created_at).getTime() + 21 * 86400000).toISOString()),
    practice_enabled: job.practice_enabled,
  };
  const fileName = job.jd_file_path ? job.jd_file_path.split("/").pop()!.replace(/^\d+-/, "") : null;
  return <NewJob driveConnected={!!google} edit={{ id: job.id, draft, source: { text: job.description_md ?? "", fileName, filePath: job.jd_file_path } }} />;
}
