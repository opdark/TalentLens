import Link from "next/link";
import { Suspense } from "react";
import { LEVELS, listBoardJobs, sectorCounts } from "@/lib/candidate/jobs";
import { closeInfo, domainTint, postedLabel } from "@/lib/candidate/format";
import { UrlPager } from "@/components/site/UrlPager";
import { LensArt } from "@/components/site/LensArt";
import { getProfile } from "@/lib/auth";
import { searchWebJobs } from "@/lib/jobsources/search";
import { BoardFilters, HeroSearch, LevelSelect } from "./BoardControls";
import { WebResults } from "./WebResults";
import s from "./board.module.css";

export const metadata = { title: { absolute: "TalentLens · Find the role. Prove your fit." } };

const WEB_ERRORS: Record<string, string> = {
  cap: "The Assistant has reached today's limit. Please try again tomorrow.",
  gone: "That job is no longer listed.",
  fail: "The Assistant could not prepare that job right now. Please try again.",
};

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default async function JobBoard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = one(sp.q);
  const loc = one(sp.loc);
  const sector = one(sp.sector);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const size = [10, 25, 50, 100].includes(Number(one(sp.size))) ? Number(one(sp.size)) : 10;
  const wpage = Math.max(1, Math.min(50, Number(one(sp.wpage)) || 1));
  const profile = await getProfile();
  // Employers never see web jobs; everyone else sees them when they search.
  const showWeb = (!!q || !!loc) && profile?.role !== "employer";
  const [{ jobs, total }, counts, web] = await Promise.all([
    listBoardJobs({
      q,
      loc,
      sectors: sector ? sector.split(",") : [],
      remote: one(sp.remote) === "1",
      practice: one(sp.practice) === "1",
      level: one(sp.level),
      page,
      size,
    }),
    sectorCounts(),
    showWeb ? searchWebJobs({ q, loc, remote: one(sp.remote) === "1", page: wpage, size: 10 }) : Promise.resolve({ jobs: [], total: 0 }),
  ]);
  const now = new Date();
  const qsWith = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) if (typeof v === "string") p.set(k, v);
    for (const [k, v] of Object.entries(patch)) {
      if (v == null) p.delete(k);
      else p.set(k, v);
    }
    const qs = p.toString();
    return qs ? `/?${qs}` : "/";
  };
  const back = qsWith({ weberr: null }) + "#web";

  return (
    <>
      <section className="tl-hero" style={{ borderBottom: "1px solid var(--line)" }}>
        <div className={s.heroIn}>
          <div className={s.heroText}>
            <div className={`tl-pill tl-pill-indigo ${s.heroPill}`} style={{ alignSelf: "flex-start" }}>
              Free for candidates
            </div>
            <h1 className={s.h1}>Find the role. Prove your fit.</h1>
            <p className={s.lead}>Check your CV. Practise the interview. Apply with confidence.</p>
            <Suspense>
              <HeroSearch />
            </Suspense>
          </div>
          <div className={s.art}>
            <LensArt />
          </div>
        </div>
      </section>

      <main className={s.main} id="jobs" style={{ scrollMarginTop: 16 }}>
        <Suspense>
          <BoardFilters key={sector} counts={counts} />
        </Suspense>
        <div className={s.countRow}>
          <p>
            {total} {total === 1 ? "role" : "roles"}
          </p>
          <Suspense>
            <LevelSelect levels={LEVELS} />
          </Suspense>
        </div>

        {jobs.map((j) => {
          const c = closeInfo(j, now);
          const tint = domainTint(j.domain);
          const canPractise = j.practice_enabled && !c.closed;
          const place = [j.location, j.work_mode === "remote" && !/remote/i.test(j.location ?? "") ? "Remote" : null].filter(Boolean).join(" · ");
          return (
            <article key={j.id} className={`tl-card ${s.card}`}>
              <div className={s.logo} style={{ background: tint.bg, color: tint.fg }} aria-hidden="true">
                {(j.org_name || j.title)[0]}
              </div>
              <div className={s.body}>
                <div className={s.titleRow}>
                  <Link href={`/jobs/${j.id}`} className={s.title}>
                    {j.title}
                  </Link>
                  {j.seniority ? <span className={`tl-pill tl-pill-indigo ${s.levelPill}`}>{j.seniority}</span> : null}
                  {c.closed ? <span className={`tl-pill tl-pill-grey ${s.levelPill}`}>Closed</span> : null}
                </div>
                <div className={s.meta}>
                  {[j.org_name, place].filter(Boolean).join(" · ")}
                  <span className={s.more}> · </span>
                  <span className={s.more}>
                    {postedLabel(j.opens_at, now)}
                    {c.label ? (
                      <>
                        {" · "}
                        <span style={{ color: c.soon ? "var(--warn-ink)" : "var(--muted)", fontWeight: c.soon ? 600 : 400 }}>{c.label}</span>
                      </>
                    ) : null}
                  </span>
                </div>
                <div className={`${s.meta} ${s.phonePills}`} style={{ marginTop: 0 }}>
                  {postedLabel(j.opens_at, now)}
                  {c.label ? (
                    <>
                      {" · "}
                      <span style={{ color: c.soon ? "var(--warn-ink)" : "var(--muted)", fontWeight: c.soon ? 600 : 400 }}>{c.label}</span>
                    </>
                  ) : null}
                </div>
                {j.key_terms.length ? (
                  <div className={s.tags}>
                    {j.key_terms.slice(0, 3).map((t) => (
                      <span key={t} className="tl-pill tl-pill-grey">
                        {t}
                      </span>
                    ))}
                  </div>
                ) : null}
                <div className={s.phonePills}>
                  {j.seniority ? <span className="tl-pill tl-pill-indigo">{j.seniority}</span> : null}
                  {canPractise ? <span className="tl-pill tl-pill-ok">Practice available</span> : null}
                  {c.closed ? <span className="tl-pill tl-pill-grey">Closed</span> : null}
                </div>
              </div>
              <div className={s.actions}>
                {c.closed ? (
                  <button type="button" className="tl-btn tl-btn-primary tl-btn-sm" disabled>
                    Check my fit
                  </button>
                ) : (
                  <Link className="tl-btn tl-btn-primary tl-btn-sm" href={`/cv-check?job=${j.id}`}>
                    Check my fit
                  </Link>
                )}
                {canPractise ? (
                  <Link className="tl-btn tl-btn-secondary tl-btn-sm" href={`/practice/${j.id}`}>
                    Practise
                  </Link>
                ) : null}
              </div>
            </article>
          );
        })}
        {jobs.length === 0 ? (
          <div className={s.empty}>No jobs on TalentLens match these filters{showWeb && web.total > 0 ? ". See matching jobs from the web below." : "."}</div>
        ) : null}
        {total > 0 ? (
          <Suspense>
            <UrlPager page={page} size={size} total={total} />
          </Suspense>
        ) : null}
        {showWeb ? (
          <WebResults
            jobs={web.jobs}
            total={web.total}
            page={wpage}
            size={10}
            hrefFor={(n) => qsWith({ wpage: n > 1 ? String(n) : null, weberr: null }) + "#web"}
            back={back}
            signedIn={profile?.role === "candidate"}
            error={WEB_ERRORS[one(sp.weberr)] ?? null}
          />
        ) : null}
      </main>
    </>
  );
}
