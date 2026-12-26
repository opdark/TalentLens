import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { loadSession } from "@/lib/interview/context";
import { sessionLang, sessionLanguages } from "@/lib/interview/language";
import { PageHeader } from "@/components/interview/PageHeader";
import { CheckClient } from "@/components/interview/CheckClient";

export const metadata: Metadata = { title: "Room and device check" };

export default async function CheckPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ mode?: string }> }) {
  const { id } = await params;
  const { mode } = await searchParams;
  const profile = await requireRole("candidate", `/interview/${id}/check`);
  const l = await loadSession(id);
  if (!l || l.session.candidate_id !== profile.id) notFound();
  if (l.session.status === "completed" || l.session.status === "abandoned") redirect(`/interview/${id}/feedback`);
  return (
    <div className="tl-iv">
      <PageHeader wide sub={`${l.job.title} · ${l.org.name}`} />
      <main id="main" style={{ maxWidth: 760, width: "100%", margin: "0 auto", padding: "40px 24px 64px", display: "flex", flexDirection: "column", gap: 24 }}>
        <CheckClient
          sessionId={id}
          live={l.session.kind === "live"}
          verifiedAt={l.session.proctoring_verified_at}
          mode={mode === "text" ? "text" : "voice"}
          resuming={l.session.status === "in_progress"}
          language={sessionLang(l)}
          languages={await sessionLanguages(l)}
        />
      </main>
    </div>
  );
}
