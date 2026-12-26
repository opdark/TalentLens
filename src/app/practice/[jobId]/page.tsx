import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { ensureMonthlyFree } from "@/lib/points";
import { db } from "@/lib/supabase/server";
import { eligibility, getPracticeJob, isOpen } from "@/lib/interview/practice";
import { PageHeader } from "@/components/interview/PageHeader";
import { SetupClient } from "@/components/interview/SetupClient";
import { InfoTip } from "@/components/ui";
import { ensurePhases } from "@/lib/jobsources/materialise";

export const metadata: Metadata = { title: "Practice interview" };

const backStyle = { fontSize: 14, fontWeight: 500, color: "var(--ink)", padding: "10px 12px", textDecoration: "none" } as const;

export default async function PracticeSetupPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await params;
  const profile = await requireRole("candidate", `/practice/${jobId}`);
  const job = await getPracticeJob(jobId, profile.id);
  if (!job) notFound();
  await ensureMonthlyFree(profile);
  // Outside jobs opened from a CV check get their interview designed in the background; make sure it's ready.
  if (job.source !== "native") await ensurePhases(job.id, profile.id).catch((e) => console.error("[practice] phases", e));
  const [el, { data: phases }] = await Promise.all([
    eligibility(profile, job),
    db().from("phases").select("position, kind, name, duration_sec, question_count").eq("job_id", job.id).order("position"),
  ]);
  const rows = (phases ?? []) as { position: number; kind: string; name: string; duration_sec: number; question_count: number }[];
  const minutes = Math.max(5, Math.round(rows.reduce((n, p) => n + p.duration_sec, 0) / 60 / 5) * 5);
  const now = new Date();
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

  return (
    <div className="tl-iv">
      <PageHeader sub={`${job.title}${job.org.name ? ` · ${job.org.name}` : ""} · Practice`}>
        {job.source === "native" ? (
          <Link href={`/jobs/${job.id}`} style={backStyle}>
            Back to job
          </Link>
        ) : job.source_url && isOpen(job) ? (
          <a href={job.source_url} target="_blank" rel="noopener noreferrer nofollow" style={backStyle}>
            View job{job.source_name ? ` on ${job.source_name}` : ""}
          </a>
        ) : (
          <Link href="/practice" style={backStyle}>
            Back to practice
          </Link>
        )}
      </PageHeader>
      <main id="main" style={{ maxWidth: 760, width: "100%", margin: "0 auto", padding: "48px 24px 64px", display: "flex", flexDirection: "column", gap: 28 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h1 className="tl-h1">Practice interview</h1>
          <p style={{ margin: 0, fontSize: 16, color: "var(--muted)" }}>About {minutes} minutes · new questions every attempt</p>
        </div>

        <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h2 className="tl-h2" style={{ display: "flex", alignItems: "center", gap: 6 }}>
            Phases
            <InfoTip label="About the real interview">The real interview may ask different questions, and the employer can set it up differently.</InfoTip>
          </h2>
          <ol style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {rows.map((p, i) => (
              <li key={p.position} style={{ display: "flex", gap: 12, padding: "10px 0", borderTop: "1px solid var(--line)", alignItems: "center" }}>
                <span
                  style={{
                    width: 26,
                    height: 26,
                    borderRadius: 8,
                    background: "var(--soft-2)",
                    color: "var(--ink-2)",
                    fontSize: 12,
                    fontWeight: 700,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flex: "none",
                  }}
                >
                  {i + 1}
                </span>
                <span style={{ flex: 1, minWidth: 0, fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{p.name}</span>
                <span style={{ fontSize: 14, color: "var(--muted)" }}>
                  {p.kind === "mcq" ? `${p.question_count} questions` : `${Math.max(1, Math.round(p.duration_sec / 60))} min`}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <SetupClient
          jobId={job.id}
          orgName={job.org.name}
          sponsored={el.sponsored}
          cost={el.cost}
          balance={el.balance}
          blocked={el.blocked?.message ?? null}
          resumeId={el.resumeId}
          resetLabel={reset}
        />
      </main>
    </div>
  );
}
