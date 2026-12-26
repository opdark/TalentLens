"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui";
import { removePastedJob } from "@/lib/jobsources/actions";
import type { PastedJob } from "@/lib/jobsources/mine";
import s from "./practice.module.css";

/** The candidate's pasted jobs: practise again, or remove. */
export function PastedJobs({ jobs }: { jobs: PastedJob[] }) {
  const confirm = useConfirm();
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  if (!jobs.length) return null;

  const remove = async (j: PastedJob) => {
    if (!(await confirm({ title: "Remove this job?", body: `${j.title} leaves your list. Past feedback stays in your account.`, confirmLabel: "Remove", danger: true }))) return;
    setBusy(j.id);
    const r = await removePastedJob(j.id);
    setBusy(null);
    toast(r.ok ? "Job removed" : (r.error ?? "Could not remove it"));
    router.refresh();
  };

  return (
    <section aria-labelledby="pasted-h" className={s.roles}>
      <h2 id="pasted-h" className={s.h2}>
        Your pasted jobs
      </h2>
      <ul className={s.jobs}>
        {jobs.map((j) => (
          <li key={j.id} className={s.job} data-testid="pasted-job">
            <div className={s.jobBody}>
              <p className={s.jobTitle} style={{ margin: 0 }}>
                {j.title}
              </p>
              <p className={s.small}>
                {j.company || "Company not given"}
                {j.source_url ? (
                  <>
                    {" · "}
                    <a href={j.source_url} target="_blank" rel="noopener noreferrer nofollow" className={s.link}>
                      {j.source_name ?? "Original"}
                    </a>
                  </>
                ) : null}
              </p>
            </div>
            <div className={s.jobAction} style={{ flexWrap: "wrap", gap: 8 }}>
              <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" disabled={busy === j.id} onClick={() => remove(j)}>
                Remove
              </button>
              <Link href={`/cv-check?job=${j.id}`} className="tl-btn tl-btn-secondary tl-btn-sm">
                Check my fit
              </Link>
              <Link href={`/practice/${j.id}`} className="tl-btn tl-btn-primary tl-btn-sm">
                Practise
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {confirm.element}
    </section>
  );
}
