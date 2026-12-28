import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getJob } from "@/lib/employer/data";
import { getService } from "@/lib/ai/services";
import { Designer } from "@/components/employer/Designer";

export const metadata: Metadata = { title: "Interview design" };

export default async function DesignPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireEmployer();
  const { id } = await params;
  const job = await getJob(ctx.org.id, id);
  if (!job) notFound();
  const [{ data: phases }, { data: cal }] = await Promise.all([
    db()
      .from("phases")
      .select("id, kind, name, competency, duration_sec, live_level, follow_ups, question_count, rubric, video_url, video_brief")
      .eq("job_id", job.id)
      .order("position"),
    db().from("org_connections").select("provider").eq("org_id", ctx.org.id).eq("kind", "calendar").maybeSingle(),
  ]);
  return (
    <Designer
      key={(phases ?? []).map((p) => p.id).join("|") || "empty"}
      job={{
        id: job.id,
        title: job.title,
        status: job.status,
        domain: job.domain,
        persona: job.persona ?? "",
        key_terms: job.key_terms,
        practice_enabled: job.practice_enabled,
        shortlist_threshold: job.shortlist_threshold,
        interview_languages: (job as { interview_languages?: string[] }).interview_languages ?? [],
      }}
      phases={(phases ?? []).map((p) => ({ ...p, rubric: (p.rubric as { score: number; label: string; descriptor: string }[]) ?? [] }))}
      approved={ctx.org.status === "approved"}
      calendar={cal?.provider ?? null}
      multilingual={(await getService("interview_tts")).service === "gemini_live"}
    />
  );
}
