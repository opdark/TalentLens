import Link from "next/link";
import { notFound } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getPublicJob } from "@/lib/candidate/jobs";
import { listCvs } from "@/lib/candidate/cvs";
import { practiceCost } from "@/lib/candidate/practice";
import { getPointRate } from "@/lib/settings";
import { appStatus, closeInfo, domainTint, shortDate } from "@/lib/candidate/format";
import { Markdown } from "@/components/site/Markdown";
import { ApplyButton, SignInToApply } from "@/components/candidate/ApplyButton";
import { InterviewFormat } from "@/components/candidate/InterviewFormat";
import s from "./job.module.css";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props) {
  const job = await getPublicJob((await params).id);
  return { title: job ? `${job.title} · ${job.org_name}` : "Job not found" };
}

export default async function JobPage({ params }: Props) {
  const { id } = await params;
  const job = await getPublicJob(id);
  if (!job) notFound();
  const profile = await getProfile();
  const candidate = profile?.role === "candidate" ? profile : null;
  const c = closeInfo(job);
  const tint = domainTint(job.domain);

  const [cvs, app, practice, cvRate] = await Promise.all([
    candidate ? listCvs(candidate.id) : Promise.resolve([]),
    candidate
      ? db()
          .from("applications")
          .select("id, status")
          .eq("job_id", job.id)
          .eq("candidate_id", candidate.id)
          .maybeSingle()
          .then((r) => r.data)
      : Promise.resolve(null),
    practiceCost(job, candidate?.id ?? null),
    getPointRate("cv_review"),
  ]);
  const canPractise = job.practice_enabled && !c.closed;
  const place = [job.location, job.work_mode === "remote" && !/remote/i.test(job.location ?? "") ? "Remote" : null].filter(Boolean).join(" · ");

  return (
    <div className={s.wrap}>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/">Jobs</Link>
        <span aria-hidden="true">/</span>
        <span style={{ color: "var(--ink)" }}>{job.title}</span>
      </nav>

      <div className={s.top}>
        <div className={s.logo} style={{ background: tint.bg, color: tint.fg }} aria-hidden="true">
          {(job.org_name || job.title)[0]}
        </div>
        <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
          <h1 className={s.h1}>{job.title}</h1>
          <div className={s.meta}>
            <span>{job.org_name}</span>
            {place ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{place}</span>
              </>
            ) : null}
            {job.employment_type ? (
              <>
                <span aria-hidden="true">·</span>
                <span>{job.employment_type}</span>
              </>
            ) : null}
            {job.seniority ? <span className="tl-pill tl-pill-indigo">{job.seniority}</span> : null}
            <span style={{ fontSize: 13 }}>
              Posted {shortDate(job.opens_at)}
              {c.label ? (
                <>
                  {" · "}
                  <span style={{ color: c.soon ? "var(--warn-ink)" : undefined, fontWeight: c.soon ? 600 : undefined }}>{c.label}</span>
                </>
              ) : null}
            </span>
            {c.closed ? <span className="tl-pill tl-pill-grey">Applications closed</span> : null}
          </div>
        </div>
      </div>

      <div className={s.cols}>
        <article className={s.article}>
          {job.description_md ? (
            <Markdown text={job.description_md} headingClass={s.h2} />
          ) : job.summary ? (
            <>
              <h2 className={s.h2}>About the role</h2>
              <p style={{ margin: 0 }}>{job.summary}</p>
            </>
          ) : null}
          {job.salary ? (
            <>
              <h2 className={s.h2}>Pay</h2>
              <p style={{ margin: 0 }}>{job.salary}</p>
            </>
          ) : null}
          {job.org_about ? (
            <>
              <h2 className={s.h2}>About {job.org_name}</h2>
              <p style={{ margin: 0 }}>{job.org_about}</p>
            </>
          ) : null}
        </article>

        <aside className={s.aside}>
          <div className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {job.must_haves.length ? (
              <div className={s.group}>
                <div className={s.groupLabel}>Must-haves</div>
                <div className={s.pills}>
                  {job.must_haves.map((m) => (
                    <span key={m} className="tl-pill tl-pill-indigo">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            {job.nice_to_haves.length ? (
              <div className={s.group}>
                <div className={s.groupLabel}>Nice-to-haves</div>
                <div className={s.pills}>
                  {job.nice_to_haves.map((m) => (
                    <span key={m} className="tl-pill tl-pill-grey">
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
            <div className={s.actions}>
              {c.closed ? (
                <button type="button" className="tl-btn tl-btn-primary tl-btn-lg" disabled>
                  Applications closed
                </button>
              ) : app ? (
                <div role="status" className={s.applied}>
                  <span>✓ Applied</span>
                  <span className={appStatus(app.status)[1]}>{appStatus(app.status)[0]}</span>
                  <Link href="/account" style={{ fontSize: 13, fontWeight: 600, marginLeft: "auto" }}>
                    Track it
                  </Link>
                </div>
              ) : candidate ? (
                <ApplyButton jobId={job.id} jobTitle={job.title} company={job.org_name} cvs={cvs} />
              ) : !profile ? (
                <SignInToApply jobId={job.id} />
              ) : null}
              {!c.closed && (candidate || !profile) ? (
                <Link className="tl-btn tl-btn-secondary tl-btn-lg" href={`/cv-check?job=${job.id}`}>
                  Check my CV fit<span className={s.metaInBtn}>{cvRate} pts</span>
                </Link>
              ) : null}
              {canPractise && (candidate || !profile) ? (
                <Link className="tl-btn tl-btn-secondary tl-btn-lg" href={`/practice/${job.id}`}>
                  Practise interview<span className={s.metaInBtn}>{practice.sponsored ? "Free · sponsored" : `${practice.points} pts`}</span>
                </Link>
              ) : null}
            </div>
            <InterviewFormat phases={job.phases} />
          </div>
        </aside>
      </div>
    </div>
  );
}
