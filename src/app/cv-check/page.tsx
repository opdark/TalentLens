import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { getBalance } from "@/lib/points";
import { getPointRate, getSettings } from "@/lib/settings";
import { listCvs } from "@/lib/candidate/cvs";
import { openJobOptions } from "@/lib/candidate/jobs";
import { nextReset } from "@/lib/candidate/account";
import { shortDate } from "@/lib/candidate/format";
import { CvCheckForm } from "@/components/candidate/CvCheckForm";
import s from "./cv.module.css";

export const metadata = { title: "Check my CV" };

export default async function CvCheckPage({ searchParams }: { searchParams: Promise<{ job?: string; cv?: string }> }) {
  const sp = await searchParams;
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => typeof v === "string") as [string, string][]).toString();
  const profile = await requireRole("candidate", `/cv-check${qs ? `?${qs}` : ""}`);
  const [cvs, jobs, bal, cost, settings] = await Promise.all([
    listCvs(profile.id),
    openJobOptions(profile.id, sp.job ?? null),
    getBalance(profile.id),
    getPointRate("cv_review"),
    getSettings(),
  ]);
  const presetJob = sp.job && jobs.some((j) => j.id === sp.job) ? sp.job : null;
  const job = jobs.find((j) => j.id === presetJob);

  return (
    <div className={`${s.wrap} ${s.narrow}`}>
      <nav aria-label="Breadcrumb" className={s.crumbs}>
        <Link href="/">Jobs</Link>
        <span aria-hidden="true">/</span>
        {job ? (
          <>
            {job.external ? <span>{job.title}</span> : <Link href={`/jobs/${job.id}`}>{job.title}</Link>}
            <span aria-hidden="true">/</span>
          </>
        ) : null}
        <span style={{ color: "var(--ink)" }}>CV fit</span>
      </nav>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <h1 className="tl-h1">Check my CV</h1>
        <p className="tl-muted" style={{ margin: 0, fontSize: 15 }}>
          See your fit, what&apos;s missing, and the edits that help most.
        </p>
      </div>
      <CvCheckForm
        cvs={cvs}
        jobs={jobs}
        presetJob={presetJob}
        presetCv={sp.cv ?? null}
        balance={bal.balance}
        cost={cost}
        resetsOn={shortDate(nextReset())}
        phoneVerified={!!profile.phone_verified_at}
        freePoints={settings.candidate_free_points}
      />
      <p style={{ margin: 0, fontSize: 13, color: "var(--muted)" }}>Assistant score · Shared only if you apply</p>
    </div>
  );
}
