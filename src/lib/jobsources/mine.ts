import "server-only";
import { db } from "@/lib/supabase/server";

export type PastedJob = { id: string; title: string; company: string; source_name: string | null; source_url: string | null; created_at: string };

/** The candidate's own pasted jobs that are still open, newest first. */
export async function myPastedJobs(ownerId: string): Promise<PastedJob[]> {
  const { data } = await db()
    .from("jobs")
    .select("id, title, company_name, source_name, source_url, created_at")
    .eq("owner_id", ownerId)
    .eq("source", "pasted")
    .eq("status", "open")
    .order("created_at", { ascending: false })
    .limit(20);
  return (data ?? []).map((j) => ({ id: j.id, title: j.title, company: j.company_name ?? "", source_name: j.source_name, source_url: j.source_url, created_at: j.created_at }));
}
