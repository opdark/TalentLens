import "server-only";
import { db } from "@/lib/supabase/server";

// Read models for the employer workspace. Every function takes the org id from requireEmployer()
// and scopes its queries by it (jobs.org_id), directly or through the org's job ids.

export type JobRow = {
  id: string;
  title: string;
  domain: string;
  persona: string | null;
  seniority: string | null;
  location: string | null;
  work_mode: "onsite" | "remote" | "hybrid";
  status: "draft" | "open" | "closed";
  practice_enabled: boolean;
  opens_at: string;
  closes_at: string | null;
  published_at: string | null;
  created_at: string;
  shortlist_threshold: number;
  applicants: number;
  phases: number;
  duration_sec: number;
};

export async function listJobs(orgId: string): Promise<JobRow[]> {
  const { data: jobs } = await db()
    .from("jobs")
    .select("id, title, domain, persona, seniority, location, work_mode, status, practice_enabled, opens_at, closes_at, published_at, created_at, shortlist_threshold")
    .eq("org_id", orgId)
    .order("created_at", { ascending: false });
  const ids = (jobs ?? []).map((j) => j.id);
  const [apps, phases] = ids.length
    ? await Promise.all([
        db().from("applications").select("job_id").in("job_id", ids),
        db().from("phases").select("job_id, duration_sec").in("job_id", ids),
      ])
    : [{ data: [] }, { data: [] }];
  const count = new Map<string, number>();
  for (const a of apps.data ?? []) count.set(a.job_id, (count.get(a.job_id) ?? 0) + 1);
  const ph = new Map<string, { n: number; s: number }>();
  for (const p of phases.data ?? []) {
    const cur = ph.get(p.job_id) ?? { n: 0, s: 0 };
    ph.set(p.job_id, { n: cur.n + 1, s: cur.s + p.duration_sec });
  }
  const rank = { open: 0, draft: 1, closed: 2 } as const;
  return (jobs ?? [])
    .map((j) => ({ ...j, work_mode: j.work_mode as JobRow["work_mode"], applicants: count.get(j.id) ?? 0, phases: ph.get(j.id)?.n ?? 0, duration_sec: ph.get(j.id)?.s ?? 0 }))
    .sort((a, b) => rank[a.status] - rank[b.status] || (b.published_at ?? b.created_at).localeCompare(a.published_at ?? a.created_at));
}

export async function getJob(orgId: string, jobId: string) {
  if (!isUuid(jobId)) return null;
  const { data } = await db().from("jobs").select("*").eq("id", jobId).eq("org_id", orgId).maybeSingle();
  return data;
}

export type AppRow = {
  id: string;
  job_id: string;
  job_title: string;
  candidate: { id: string; name: string; email: string };
  applied_at: string;
  fit_score: number | null;
  fit_band: string | null;
  status: "applied" | "screened" | "shortlisted" | "invited" | "interviewed" | "rejected" | "hired";
  screening: { summary?: string; matched?: string[]; gaps?: string[] };
  session: { id: string; status: string; created_at: string; ended_at: string | null } | null;
  report: { id: string; overall_score: number; band: string; created_at: string } | null;
  booking: { status: string; starts_at: string | null; created_at: string } | null;
};

/** Applications for the org's jobs (optionally one job), newest first, with interview and report state. */
export async function listApplications(orgId: string, jobId?: string): Promise<AppRow[]> {
  let jq = db().from("jobs").select("id, title").eq("org_id", orgId);
  if (jobId) jq = jq.eq("id", jobId);
  const { data: jobs } = await jq;
  const ids = (jobs ?? []).map((j) => j.id);
  if (!ids.length) return [];
  const titles = new Map((jobs ?? []).map((j) => [j.id, j.title]));
  const { data: apps } = await db()
    .from("applications")
    .select("id, job_id, candidate_id, fit_score, fit_band, status, screening, created_at")
    .in("job_id", ids)
    .order("created_at", { ascending: false })
    .limit(5000);
  const list = apps ?? [];
  if (!list.length) return [];
  const appIds = list.map((a) => a.id);
  const candIds = [...new Set(list.map((a) => a.candidate_id))];
  const [profiles, sessions, bookings] = await Promise.all([
    db().from("profiles").select("id, full_name, email").in("id", candIds),
    db().from("interview_sessions").select("id, application_id, status, created_at, ended_at").in("application_id", appIds).eq("kind", "live").order("created_at", { ascending: false }),
    db().from("bookings").select("application_id, status, starts_at, created_at").in("application_id", appIds).order("created_at", { ascending: false }),
  ]);
  const sessIds = (sessions.data ?? []).map((s) => s.id);
  const reports = sessIds.length ? await db().from("reports").select("id, session_id, overall_score, band, created_at").in("session_id", sessIds) : { data: [] };
  const prof = new Map((profiles.data ?? []).map((p) => [p.id, p]));
  const sessByApp = new Map<string, NonNullable<AppRow["session"]>>();
  for (const s of sessions.data ?? []) if (s.application_id && !sessByApp.has(s.application_id)) sessByApp.set(s.application_id, s);
  const repBySess = new Map((reports.data ?? []).map((r) => [r.session_id, r]));
  const bookByApp = new Map<string, NonNullable<AppRow["booking"]>>();
  for (const b of bookings.data ?? []) if (!bookByApp.has(b.application_id)) bookByApp.set(b.application_id, b);
  return list.map((a) => {
    const p = prof.get(a.candidate_id);
    const s = sessByApp.get(a.id) ?? null;
    const r = s ? repBySess.get(s.id) ?? null : null;
    return {
      id: a.id,
      job_id: a.job_id,
      job_title: titles.get(a.job_id) ?? "",
      candidate: { id: a.candidate_id, name: p?.full_name || p?.email?.split("@")[0] || "Candidate", email: p?.email ?? "" },
      applied_at: a.created_at,
      fit_score: a.fit_score,
      fit_band: a.fit_band,
      status: a.status,
      screening: (a.screening ?? {}) as AppRow["screening"],
      session: s ? { id: s.id, status: s.status, created_at: s.created_at, ended_at: s.ended_at } : null,
      report: r ? { id: r.id, overall_score: r.overall_score, band: r.band, created_at: r.created_at } : null,
      booking: bookByApp.get(a.id) ?? null,
    };
  });
}

/** Application, scoped to the org. */
export async function getApplication(orgId: string, appId: string) {
  if (!isUuid(appId)) return null;
  const { data: app } = await db().from("applications").select("*").eq("id", appId).maybeSingle();
  if (!app) return null;
  const { data: job } = await db().from("jobs").select("id, title, org_id, status").eq("id", app.job_id).eq("org_id", orgId).maybeSingle();
  if (!job) return null;
  const { data: cand } = await db().from("profiles").select("id, full_name, email").eq("id", app.candidate_id).maybeSingle();
  return { app, job, candidate: { id: app.candidate_id, name: cand?.full_name || cand?.email?.split("@")[0] || "Candidate", email: cand?.email ?? "" } };
}

export type ReportBundle = NonNullable<Awaited<ReturnType<typeof getReportBundle>>>;

/** A report and everything shown on the report page, scoped to the org. */
export async function getReportBundle(orgId: string, reportId: string) {
  if (!isUuid(reportId)) return null;
  const { data: report } = await db().from("reports").select("*").eq("id", reportId).maybeSingle();
  if (!report) return null;
  // Live interviews only: a candidate's practice runs are theirs, even on this org's jobs.
  const { data: session } = await db().from("interview_sessions").select("*").eq("id", report.session_id).eq("kind", "live").maybeSingle();
  if (!session) return null;
  const { data: job } = await db().from("jobs").select("id, title, org_id, domain, seniority, shortlist_threshold").eq("id", session.job_id).eq("org_id", orgId).maybeSingle();
  if (!job) return null;
  const [cand, phases, evals, turns, events, shares, app] = await Promise.all([
    db().from("profiles").select("id, full_name, email").eq("id", session.candidate_id).maybeSingle(),
    db().from("phases").select("position, name, kind, competency, live_level").eq("job_id", job.id).order("position"),
    db().from("evaluations").select("phase_position, score, rubric_level, evidence, feedback").eq("session_id", session.id).order("phase_position"),
    db().from("session_turns").select("id, phase_position, role, content, created_at").eq("session_id", session.id).order("id").limit(2000),
    db().from("proctor_events").select("id, kind, detail, at").eq("session_id", session.id).order("at"),
    db().from("report_shares").select("id, token, note, expires_at, revoked_at, view_count, created_at").eq("report_id", report.id).order("created_at", { ascending: false }),
    session.application_id ? db().from("applications").select("id, fit_score, fit_band, status").eq("id", session.application_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const now = Date.now();
  const activeShare = (shares.data ?? []).find((s) => !s.revoked_at && new Date(s.expires_at).getTime() > now) ?? null;
  return {
    report,
    session,
    job,
    application: app.data,
    candidate: { id: session.candidate_id, name: cand.data?.full_name || cand.data?.email?.split("@")[0] || "Candidate", email: cand.data?.email ?? "" },
    phases: phases.data ?? [],
    evaluations: evals.data ?? [],
    turns: turns.data ?? [],
    events: events.data ?? [],
    activeShare,
  };
}

export function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

/** Stable anonymous label for a candidate, e.g. "Candidate #A41". */
export function anonLabel(id: string): string {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `Candidate #${String.fromCharCode(65 + (h % 26))}${String((h >>> 5) % 100).padStart(2, "0")}`;
}
