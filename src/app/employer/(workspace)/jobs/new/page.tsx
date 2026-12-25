import type { Metadata } from "next";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { NewJob } from "@/components/employer/NewJob";

export const metadata: Metadata = { title: "Post a job" };

export default async function NewJobPage() {
  const ctx = await requireEmployer();
  const { data: google } = await db().from("org_connections").select("account_email").eq("org_id", ctx.org.id).eq("kind", "google").maybeSingle();
  return <NewJob driveConnected={!!google} />;
}
