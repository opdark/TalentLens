import Link from "next/link";
import { notFound } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getBalance } from "@/lib/points";
import { getPointRate } from "@/lib/settings";
import { isJobOpen } from "@/lib/candidate/jobs";
import { listCvs } from "@/lib/candidate/cvs";
import { practiceCost } from "@/lib/candidate/practice";
import { asBand, BAND_PILL, longDate } from "@/lib/candidate/format";
import type { CvReview } from "@/lib/ai/agents/cv";
import { ScoreRing } from "@/components/candidate/ScoreRing";
import { CvResultTabs } from "@/components/candidate/CvResultTabs";
import { ApplyButton } from "@/components/candidate/ApplyButton";
import { FileIcon } from "@/components/candidate/CvsTab";
import { companyName, isExternal } from "@/lib/jobsources/access";
import s from "../cv.module.css";

export const metadata = { title: "CV fit" };

export default async function CvResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await requireRole("candidate", `/cv-check/${id}`);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const { data } = await db()
    .from("cv_reviews")
    .select(
      "id, score, band, result, created_at, cv_id, job_id, cvs(file_name), jobs(id, title, status, closes_at, practice_enabled, source, source_url, source_name, company_name, owner_id, organizations(name))",
    )
    .eq("id", id)
    .eq("candidate_id", profile.id)
    .maybeSingle();
  if (!data) notFound();
  const row = data as unknown as {
    score: number;
    band: string;
    result: CvReview;
    created_at: string;
    cv_id: string;
    job_id: string | null;
    cvs: { file_name: string } | null;
    jobs: {
      id: string;
      title: string;
      status: string;
      closes_at: string | null;
      practice_enabled: boolean;
      source: string;
      source_url: string | null;
      source_name: string | null;
      company_name: string | null;
      owner_id: string | null;
      organizations: { name: string } | null;
    } | null;
  };
  const review = row.result;
  const b = asBand(row.band, row.score);
  const job = row.jobs;
  const external = !!job && isExternal(job);
  const company = job ? companyName(job, job.organizations?.name) : "";
  const jobOpen = !!job && isJobOpen(job);
  const reqs = review.requirements?.filter((r) => !r.nice) ?? [];
  const met = reqs.filter((r) => r.status === "Met").length;

  const [bal, cost, applied, cvs, practice] = await Promise.all([
    getBalance(profile.id),
    getPointRate("cv_review"),
    job
      ? db()
          .from("applications")
          .select("id")
          .eq("job_id", job.id)
          .eq("candidate_id", profile.id)
          .maybeSingle()
          .then((r) => !!r.data)
      : Promise.resolve(false),
    listCvs(profile.id),
    job ? practiceCost(job.id, profile.id) : Promise.resolve(null),
  ]);
  const again = `/cv-check?cv=${row.cv_id}${job ? `&job=${job.id}` : ""}`;

  return (
    <div className={s.wrap}>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/">Jobs</Link>
        <span aria-hidden="true">/</span>
        {job ? (
          <>
            {external ? <span>{job.title}</span> : <Link href={`/jobs/${job.id}`}>{job.title}</Link>}
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span style={{ color: "var(--ink)" }}>CV fit</span>
      </nav>

      <div className={`tl-card ${s.fileCard}`}>
        <FileIcon />
        <div style={{ flex: "1 1 220px", minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{row.cvs?.file_name ?? "CV"}</div>
          <div style={{ fontSize: 13, color: "var(--muted)" }}>
            Checked {longDate(row.created_at)}
            {job ? ` · ${job.title}${company ? `, ${company}` : ""}` : " · General check"}
          </div>
        </div>
        <Link className="tl-btn tl-btn-secondary" href="/account?tab=cvs">
          Replace
        </Link>
        {bal.balance >= cost ? (
          <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", flex: "1 1 100%", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <span style={{ flex: "1 1 160px", fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
              Uses {cost} pts · {bal.balance} left
            </span>
            <Link className="tl-btn tl-btn-secondary" href={again}>
              Check again
            </Link>
          </div>
        ) : (
          <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", flex: "1 1 100%", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <span className="tl-pill tl-pill-warn">Not enough points. You need {cost}.</span>
            <span style={{ flex: "1 1 140px" }} />
            <Link href="/account?tab=points" className="tl-btn tl-btn-secondary tl-btn-sm">
              Top up
            </Link>
          </div>
        )}
      </div>

      <section className={`tl-card ${s.result}`}>
        <ScoreRing score={row.score} band={b} />
        <div style={{ flex: "1 1 320px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
          <span className={BAND_PILL[b]} style={{ alignSelf: "flex-start" }}>
            {b} fit
          </span>
          <h1 className={s.h1}>{review.summary}</h1>
          {reqs.length ? (
            <p style={{ margin: 0, fontSize: 15, lineHeight: 1.55, color: "var(--muted)" }}>
              {met} of {reqs.length} requirements met.
            </p>
          ) : null}
        </div>
        {job ? (
          <div className={s.actions}>
            {jobOpen && job.practice_enabled ? (
              <Link className="tl-btn tl-btn-primary tl-btn-lg" href={`/practice/${job.id}`}>
                Practise interview
              </Link>
            ) : null}
            {external ? (
              job.source === "web" && !jobOpen ? (
                <span role="status" style={{ textAlign: "center", fontSize: 14, color: "var(--muted)", padding: "11px 0" }}>
                  No longer listed{job.source_name ? ` on ${job.source_name}` : ""}
                </span>
              ) : job.source_url ? (
                <a className="tl-btn tl-btn-secondary tl-btn-lg" href={job.source_url} target="_blank" rel="noopener noreferrer nofollow">
                  Apply on {job.source_name ?? "site"}
                </a>
              ) : null
            ) : applied ? (
              <span role="status" style={{ textAlign: "center", fontSize: 15, fontWeight: 600, color: "var(--ok-ink)", padding: "11px 0" }}>
                Applied
              </span>
            ) : jobOpen ? (
              <ApplyButton
                jobId={job.id}
                jobTitle={job.title}
                company={company || "the employer"}
                cvs={cvs}
                presetCvId={row.cv_id}
                label="Apply with this CV"
                className={job.practice_enabled ? "tl-btn tl-btn-secondary tl-btn-lg" : "tl-btn tl-btn-primary tl-btn-lg"}
              />
            ) : (
              <button type="button" className="tl-btn tl-btn-secondary tl-btn-lg" disabled>
                Applications closed
              </button>
            )}
            {practice && jobOpen && job.practice_enabled ? (
              <span style={{ fontSize: 12, color: "var(--muted)", textAlign: "center" }}>Practice: {practice.sponsored ? "Free · sponsored" : `${practice.points} pts`}</span>
            ) : null}
          </div>
        ) : (
          <div className={s.actions}>
            <Link className="tl-btn tl-btn-primary tl-btn-lg" href="/">
              Find a job to match
            </Link>
          </div>
        )}
      </section>

      <CvResultTabs review={review} />
      <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>Assistant score · Shared only if you apply</p>
    </div>
  );
}
