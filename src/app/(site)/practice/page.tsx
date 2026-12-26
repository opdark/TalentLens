import Link from "next/link";
import { Suspense } from "react";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getBalance } from "@/lib/points";
import { getSettings, getPointRate } from "@/lib/settings";
import { listBoardJobs, sectorCounts } from "@/lib/candidate/jobs";
import { listPractice } from "@/lib/candidate/account";
import { closeInfo, domainTint, shortDate } from "@/lib/candidate/format";
import { UrlPager } from "@/components/site/UrlPager";
import { BoardFilters } from "../(board)/BoardControls";
import { PracticeSearch } from "./PracticeSearch";
import { PastedJobs } from "./PastedJobs";
import { PasteJobInline } from "@/components/candidate/PasteJob";
import { myPastedJobs } from "@/lib/jobsources/mine";
import { PracticeArt } from "./PracticeArt";
import { AssistantPromises, FeedbackInfographic, FormatsInfographic, PointsInfographic } from "./PracticeStory";
import s from "./practice.module.css";

export const metadata = { title: "Practice interviews" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

// Smooth "stair" curve through the four icon centres (x = 12.5/37.5/62.5/87.5 %, rising left to right).
const FLOW_PATH = "M50 76 C100 76 100 58 150 58 S200 41 250 41 S300 24 350 24";

// Hero flow: icon + 2–3 words each (no paragraphs).
const STEPS: [string, string][] = [
  ["Pick a role", "M4 8h16v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM9 8V6a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M4 13h16"],
  ["Check your setup", "M3 5h18v11H3zM1 20h22M8.5 10.5l2.5 2.5 4.5-4.5"],
  ["Take the interview", "M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"],
  ["Get feedback", "M4 20V10M10 20V4M16 20v-7M22 20H2"],
];

const STATUS: Record<string, string> = {
  ready: "Not started",
  in_progress: "In progress",
  paused: "Paused",
  completed: "Completed",
  abandoned: "Not finished",
};

export default async function PracticePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = one(sp.q);
  const sector = one(sp.sector);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const size = [10, 25, 50, 100].includes(Number(one(sp.size))) ? Number(one(sp.size)) : 10;

  const profile = await getProfile();
  const candidate = profile?.role === "candidate" ? profile : null;

  const [{ jobs, total }, counts, settings, rate, outsideRate, cvRate, balance, recent, attempts, applied, pasted] = await Promise.all([
    listBoardJobs({
      q,
      sectors: sector ? sector.split(",") : [],
      practice: true,
      page,
      size,
    }),
    sectorCounts(),
    getSettings(),
    getPointRate("practice_interview"),
    getPointRate("practice_interview_external"),
    getPointRate("cv_review"),
    candidate ? getBalance(candidate.id) : null,
    candidate ? listPractice(candidate.id) : [],
    candidate
      ? db()
          .from("interview_sessions")
          .select("job_id")
          .eq("candidate_id", candidate.id)
          .eq("kind", "practice")
          .then((r) => (r.data ?? []) as { job_id: string }[])
      : [],
    candidate
      ? db()
          .from("applications")
          .select("job_id")
          .eq("candidate_id", candidate.id)
          .then((r) => (r.data ?? []) as { job_id: string }[])
      : [],
    candidate ? myPastedJobs(candidate.id) : [],
  ]);

  const used = new Map<string, number>();
  for (const a of attempts) used.set(a.job_id, (used.get(a.job_id) ?? 0) + 1);
  const appliedIds = new Set(applied.map((a) => a.job_id));
  const allowed = settings.attempts_per_job;
  const now = new Date();
  const signInHref = `/sign-in?next=${encodeURIComponent("/practice")}`;

  return (
    <>
      <section className={s.hero}>
        <div className={s.heroIn}>
          <div className={s.heroText}>
            <div className={`tl-pill tl-pill-ok`} style={{ alignSelf: "flex-start" }}>
              Practice interviews
            </div>
            <h1 className={s.h1}>Rehearse the real interview.</h1>
            <p className={s.lead}>Practise with an Assistant who knows your field, then see how you did.</p>
            <div className={s.flowWrap}>
              {/* Rising path behind the steps; the solid copy sweeps from step 1 to 4 on a loop. */}
              <span className={s.flowTrack} aria-hidden="true">
                <svg viewBox="0 0 400 100" preserveAspectRatio="none">
                  <path d={FLOW_PATH} className={s.flowBase} />
                </svg>
                <span className={s.flowFill}>
                  <svg viewBox="0 0 400 100" preserveAspectRatio="none">
                    <path d={FLOW_PATH} className={s.flowLine} />
                  </svg>
                </span>
              </span>
              <ol className={s.flow} aria-label="How practice works">
                {STEPS.map(([title, path], i) => (
                  <li key={title} className={s.flowStep}>
                    <span className={s.flowIcon} aria-hidden="true">
                      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d={path} />
                      </svg>
                      <span className={s.flowNum}>{i + 1}</span>
                    </span>
                    <span className={s.flowLabel}>{title}</span>
                  </li>
                ))}
              </ol>
            </div>
            <p className={s.cost}>
              <strong>{rate} pts</strong> per practice ({outsideRate} for jobs from elsewhere) · <strong>Free</strong> when you&apos;ve applied and the employer covers it ·{" "}
              {allowed} {allowed === 1 ? "try" : "tries"} per role
            </p>
          </div>
          <PracticeArt />
        </div>
      </section>

      <main className={s.main}>
        {candidate ? (
          <section className={s.mine} aria-label="Your practice">
            <div className={`tl-card ${s.balance}`}>
              <p className={s.label}>Your points</p>
              <p className={s.big}>{balance?.balance ?? 0}</p>
              <p className={s.small}>
                {balance && balance.balance >= rate
                  ? `Enough for ${Math.floor(balance.balance / rate)} practice${Math.floor(balance.balance / rate) === 1 ? "" : "s"}`
                  : "Not enough for a paid practice"}
              </p>
              <Link href="/account?tab=points" className="tl-btn tl-btn-secondary tl-btn-sm" style={{ alignSelf: "flex-start" }}>
                Top up
              </Link>
            </div>
            <div className={`tl-card ${s.recent}`}>
              <div className={s.recentHead}>
                <h2 className={s.h2}>Recent practice</h2>
                {recent.length > 3 ? (
                  <Link href="/account?tab=practice" className={s.link}>
                    See all
                  </Link>
                ) : null}
              </div>
              {recent.length ? (
                <ul className={s.list}>
                  {recent.slice(0, 3).map((p) => (
                    <li key={p.id} className={s.row}>
                      <div className={s.rowText}>
                        <p className={s.rowTitle}>{p.role}</p>
                        <p className={s.small}>
                          {[p.company, shortDate(p.date), STATUS[p.status] ?? p.status].filter(Boolean).join(" · ")}
                          {p.score != null ? ` · ${p.score}` : ""}
                        </p>
                      </div>
                      {p.status === "completed" ? (
                        <Link href={`/interview/${p.id}/feedback`} className="tl-btn tl-btn-ghost tl-btn-sm">
                          Feedback
                        </Link>
                      ) : p.status === "ready" || p.status === "in_progress" || p.status === "paused" ? (
                        <Link href={`/interview/${p.id}`} className="tl-btn tl-btn-secondary tl-btn-sm">
                          Continue
                        </Link>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={s.empty}>No practice yet. Pick a role below to start.</p>
              )}
            </div>
          </section>
        ) : !profile ? (
          <section className={`tl-card ${s.signin}`} aria-label="Sign in">
            <div>
              <h2 className={s.h2}>Sign in to start</h2>
              <p className={s.small}>New accounts get {settings.candidate_free_points} free points after verifying email and phone.</p>
            </div>
            <div className={s.signinBtns}>
              <Link href={signInHref} className="tl-btn tl-btn-primary">
                Sign in
              </Link>
              <Link href={`/sign-up?next=${encodeURIComponent("/practice")}`} className="tl-btn tl-btn-secondary">
                Create account
              </Link>
            </div>
          </section>
        ) : null}
        <FormatsInfographic pause={settings.phase_pause_seconds} />

        <section aria-labelledby="roles" className={s.roles}>
          <div className={s.rolesHead}>
            <h2 id="roles" className={s.h2}>
              Roles you can practise for
            </h2>
            <p className={s.small}>
              {total} {total === 1 ? "role" : "roles"}
            </p>
          </div>
          <div className={s.filters}>
            <Suspense>
              <PracticeSearch />
            </Suspense>
            <Suspense>
              <BoardFilters key={sector} counts={counts} toggles={false} />
            </Suspense>
          </div>
          {candidate || !profile ? (
            <div className={s.small} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              Found a job elsewhere?
              {candidate ? (
                <PasteJobInline to="practice" />
              ) : !profile ? (
                <Link href={signInHref} className="tl-btn tl-btn-secondary tl-btn-sm">
                  Sign in to paste it
                </Link>
              ) : null}
            </div>
          ) : null}
          {candidate ? <PastedJobs jobs={pasted} /> : null}

          {jobs.length ? (
            <ul className={s.jobs}>
              {jobs.map((j) => {
                const tint = domainTint(j.domain);
                const c = closeInfo(j, now);
                const tries = used.get(j.id) ?? 0;
                const left = Math.max(0, allowed - tries);
                return (
                  <li key={j.id} className={s.job}>
                    <div className={s.logo} style={{ background: tint.bg, color: tint.fg }} aria-hidden="true">
                      {(j.org_name || j.title)[0]}
                    </div>
                    <div className={s.jobBody}>
                      <div className={s.jobTitleRow}>
                        <Link href={`/jobs/${j.id}`} className={s.jobTitle}>
                          {j.title}
                        </Link>
                        {candidate && appliedIds.has(j.id) ? <span className="tl-pill tl-pill-ok">Applied</span> : null}
                      </div>
                      <p className={s.small}>
                        {[j.org_name, j.domain].filter(Boolean).join(" · ")}
                        {c.label ? (
                          <>
                            {" · "}
                            <span
                              style={{
                                color: c.soon ? "var(--warn-ink)" : undefined,
                                fontWeight: c.soon ? 600 : 400,
                              }}
                            >
                              {c.label}
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className={s.jobAction}>
                      {candidate ? (
                        <span className={s.tries}>
                          {left} of {allowed} {allowed === 1 ? "try" : "tries"} left
                        </span>
                      ) : null}
                      {candidate && left === 0 ? (
                        <button type="button" className="tl-btn tl-btn-secondary" disabled>
                          Practise
                        </button>
                      ) : (
                        <Link href={profile ? `/practice/${j.id}` : `/sign-in?next=${encodeURIComponent(`/practice/${j.id}`)}`} className="tl-btn tl-btn-primary">
                          Practise
                        </Link>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className={s.empty}>No roles with practice match these filters</div>
          )}
          {total > 0 ? (
            <Suspense>
              <UrlPager page={page} size={size} total={total} />
            </Suspense>
          ) : null}
        </section>
        <FeedbackInfographic />
        <PointsInfographic free={settings.candidate_free_points} practice={rate} outside={outsideRate} cv={cvRate} attempts={allowed} cooldown={settings.practice_cooldown_hours} />
        <AssistantPromises />
      </main>
    </>
  );
}
