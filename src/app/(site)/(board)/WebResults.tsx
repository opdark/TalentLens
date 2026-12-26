import Link from "next/link";
import { Suspense } from "react";
import { UrlPager } from "@/components/site/UrlPager";
import { InfoTip } from "@/components/ui";
import { postedLabel } from "@/lib/candidate/format";
import { openWebJob } from "@/lib/jobsources/actions";
import type { WebJob } from "@/lib/jobsources/search";
import { WebActionButton } from "./WebActionButton";
import s from "./board.module.css";

const EXT = { target: "_blank", rel: "noopener noreferrer nofollow" } as const;

/**
 * "From the web": jobs from public feeds matching the same search. Candidates apply on the
 * original site; Check my fit and Practise turn the listing into a TalentLens job on first use.
 */
export function WebResults({
  jobs,
  total,
  page,
  size,
  back,
  signedIn,
  error,
}: {
  jobs: WebJob[];
  total: number;
  page: number;
  size: number;
  back: string;
  signedIn: boolean;
  error: string | null;
}) {
  if (!total && !error) return null;
  const now = new Date();
  const signIn = `/sign-in?next=${encodeURIComponent(back)}`;
  return (
    <section id="web" aria-labelledby="web-h" className={s.web} style={{ scrollMarginTop: 16 }}>
      <div className={s.webHead}>
        <h2 id="web-h" className={s.webTitle}>
          From the web
          <InfoTip label="About jobs from the web">Jobs from other job sites. Apply on their site. You can still check your fit and practise here.</InfoTip>
        </h2>
        <p className={s.webCount}>
          {total} {total === 1 ? "role" : "roles"}
        </p>
      </div>
      {error ? (
        <p className="tl-error" role="alert">
          {error}
        </p>
      ) : null}
      <ul className={`tl-card ${s.webList}`}>
        {jobs.map((j) => {
          const place = [j.location && !(j.remote && /^remote$/i.test(j.location)) ? j.location : null, j.remote && !/remote/i.test(j.location ?? "") ? "Remote" : null]
            .filter(Boolean)
            .join(" · ");
          return (
            <li key={j.id} className={s.webRow} data-testid="web-job">
              <div className={s.webBody}>
                <a href={j.url} {...EXT} className={s.webJobTitle}>
                  {j.title}
                </a>
                <p className={s.webMeta}>{[j.company, place].filter(Boolean).join(" · ")}</p>
                <p className={s.webMeta}>
                  {j.posted_at ? `${postedLabel(j.posted_at, now)} · ` : ""}
                  via{" "}
                  <a href={j.sourceHome} {...EXT} className={s.webSource}>
                    {j.sourceName}
                  </a>
                </p>
              </div>
              <div className={s.webActions}>
                <a href={j.url} {...EXT} className="tl-btn tl-btn-secondary tl-btn-sm">
                  Apply on site
                  <span className="tl-sr-only"> (opens {j.sourceName})</span>
                </a>
                {signedIn ? (
                  <>
                    <form action={openWebJob}>
                      <input type="hidden" name="listing" value={j.id} />
                      <input type="hidden" name="to" value="cv" />
                      <input type="hidden" name="back" value={back} />
                      <WebActionButton label="Check my fit" primary />
                    </form>
                    <form action={openWebJob}>
                      <input type="hidden" name="listing" value={j.id} />
                      <input type="hidden" name="to" value="practice" />
                      <input type="hidden" name="back" value={back} />
                      <WebActionButton label="Practise" />
                    </form>
                  </>
                ) : (
                  <>
                    <Link href={signIn} className="tl-btn tl-btn-primary tl-btn-sm">
                      Check my fit
                    </Link>
                    <Link href={signIn} className="tl-btn tl-btn-secondary tl-btn-sm">
                      Practise
                    </Link>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {total > 0 ? (
        <Suspense>
          <UrlPager page={page} size={size} total={total} pageKey="wpage" sizeKey="wsize" />
        </Suspense>
      ) : null}
    </section>
  );
}
