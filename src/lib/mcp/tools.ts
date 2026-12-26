import "server-only";
import { db } from "@/lib/supabase/server";
import type { Profile } from "@/lib/auth";
import { getApplication, getJob, getReportBundle, listApplications, listJobs } from "@/lib/employer/data";
import { listApplications as myApplications, listLedger, listPractice } from "@/lib/candidate/account";
import { getBalance } from "@/lib/points";
import { argId, argInt, argStr, ToolError, type Tool } from "./protocol";
import { adminWriteTools, employerWriteTools } from "./write-tools";

/**
 * Read-only tools, by role. Every query is scoped exactly like the app: employers see their
 * organisation's jobs and live interviews, candidates see their own records, admins see the platform.
 */
export type McpCtx = { profile: Profile; orgId: string | null; orgName: string | null; scope: string };

const APP_STATUSES = ["applied", "screened", "shortlisted", "invited", "interviewed", "rejected", "hired"] as const;
const JOB_STATUSES = ["draft", "open", "closed"] as const;
const day = (d: string | null | undefined) => (d ? d.slice(0, 10) : null);
const since = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
const round = (n: number, p = 2) => Math.round(n * 10 ** p) / 10 ** p;
const obj = (props: Record<string, unknown>, required: string[] = []) => ({ type: "object" as const, properties: props, required, additionalProperties: false });
const org = (c: McpCtx) => {
  if (!c.orgId) throw new ToolError("Your account isn't linked to a company yet.");
  return c.orgId;
};

/* ---------- employer ---------- */

const employerTools: Tool<McpCtx>[] = [
  {
    name: "list_jobs",
    title: "List jobs",
    description: "The company's jobs with status, applicant count and interview length. Filter by status.",
    inputSchema: obj({ status: { type: "string", enum: JOB_STATUSES, description: "Only jobs with this status." } }),
    run: async (a, c) => {
      const status = argStr(a, "status", { oneOf: JOB_STATUSES });
      const jobs = (await listJobs(org(c))).filter((j) => !status || j.status === status);
      return {
        company: c.orgName,
        jobs: jobs.map((j) => ({
          job_id: j.id,
          title: j.title,
          status: j.status,
          location: j.location,
          work_mode: j.work_mode,
          seniority: j.seniority,
          applicants: j.applicants,
          interview_minutes: Math.round(j.duration_sec / 60),
          interview_sections: j.phases,
          published: day(j.published_at),
          closes: day(j.closes_at),
          shortlist_at_fit_score: j.shortlist_threshold,
        })),
      };
    },
  },
  {
    name: "get_job",
    title: "Job details",
    description: "One job: description summary, must-haves, interview sections and the pipeline by stage.",
    inputSchema: obj({ job_id: { type: "string", description: "From list_jobs." } }, ["job_id"]),
    run: async (a, c) => {
      const job = await getJob(org(c), argId(a, "job_id"));
      if (!job) throw new ToolError("No job with that id in your company.");
      const [{ data: phases }, apps] = await Promise.all([
        db().from("phases").select("position, name, kind, competency, duration_sec, question_count").eq("job_id", job.id).order("position"),
        listApplications(org(c), job.id),
      ]);
      const stages: Record<string, number> = {};
      for (const x of apps) stages[x.status] = (stages[x.status] ?? 0) + 1;
      const scored = apps.filter((x) => x.report);
      return {
        job_id: job.id,
        title: job.title,
        status: job.status,
        domain: job.domain,
        seniority: job.seniority,
        location: job.location,
        summary: job.summary,
        must_haves: job.must_haves,
        key_terms: job.key_terms,
        published: day(job.published_at),
        closes: day(job.closes_at),
        interview_sections: (phases ?? []).map((p) => ({
          name: p.name,
          kind: p.kind,
          competency: p.competency,
          minutes: Math.round(p.duration_sec / 60),
          questions: p.question_count,
        })),
        pipeline: {
          total: apps.length,
          by_stage: stages,
          interviewed: scored.length,
          average_interview_score: scored.length ? Math.round(scored.reduce((s, x) => s + x.report!.overall_score, 0) / scored.length) : null,
        },
      };
    },
  },
  {
    name: "list_candidates",
    title: "List candidates",
    description: "Applicants across the company's jobs (or one job), newest first, with fit score, stage and interview score. Filter by job, stage or minimum score.",
    inputSchema: obj({
      job_id: { type: "string", description: "Only this job." },
      stage: { type: "string", enum: APP_STATUSES },
      min_interview_score: { type: "number", minimum: 0, maximum: 100 },
      sort: { type: "string", enum: ["newest", "interview_score", "fit_score"], default: "newest" },
      limit: { type: "number", minimum: 1, maximum: 100, default: 25 },
    }),
    run: async (a, c) => {
      const jobId = a.job_id ? argId(a, "job_id") : undefined;
      const stage = argStr(a, "stage", { oneOf: APP_STATUSES });
      const min = a.min_interview_score === undefined ? null : argInt(a, "min_interview_score", 0, 0, 100);
      const sort = argStr(a, "sort", { oneOf: ["newest", "interview_score", "fit_score"] }) ?? "newest";
      const limit = argInt(a, "limit", 25, 1, 100);
      let rows = await listApplications(org(c), jobId);
      if (stage) rows = rows.filter((r) => r.status === stage);
      if (min !== null) rows = rows.filter((r) => (r.report?.overall_score ?? -1) >= min);
      if (sort === "interview_score") rows = [...rows].sort((x, y) => (y.report?.overall_score ?? -1) - (x.report?.overall_score ?? -1));
      if (sort === "fit_score") rows = [...rows].sort((x, y) => (y.fit_score ?? -1) - (x.fit_score ?? -1));
      return {
        total: rows.length,
        candidates: rows.slice(0, limit).map((r) => ({
          application_id: r.id,
          name: r.candidate.name,
          email: r.candidate.email,
          job: r.job_title,
          job_id: r.job_id,
          stage: r.status,
          applied: day(r.applied_at),
          fit_score: r.fit_score,
          fit_band: r.fit_band,
          interview: r.session ? r.session.status : null,
          interview_score: r.report?.overall_score ?? null,
          interview_band: r.report?.band ?? null,
          report_id: r.report?.id ?? null,
        })),
      };
    },
  },
  {
    name: "get_candidate",
    title: "Candidate details",
    description: "One application: CV screening summary (matched skills and gaps), stage, interview and booking state.",
    inputSchema: obj({ application_id: { type: "string", description: "From list_candidates." } }, ["application_id"]),
    run: async (a, c) => {
      const id = argId(a, "application_id");
      const got = await getApplication(org(c), id);
      if (!got) throw new ToolError("No application with that id in your company.");
      const row = (await listApplications(org(c), got.job.id)).find((r) => r.id === id);
      return {
        application_id: id,
        name: got.candidate.name,
        email: got.candidate.email,
        job: got.job.title,
        job_id: got.job.id,
        stage: got.app.status,
        applied: day(got.app.created_at),
        fit_score: got.app.fit_score,
        fit_band: got.app.fit_band,
        screening: row?.screening ?? {},
        interview: row?.session ? { status: row.session.status, date: day(row.session.ended_at ?? row.session.created_at) } : null,
        report: row?.report ? { report_id: row.report.id, score: row.report.overall_score, band: row.report.band } : null,
        booking: row?.booking ? { status: row.booking.status, starts_at: row.booking.starts_at } : null,
      };
    },
  },
  {
    name: "get_interview_report",
    title: "Interview report",
    description:
      "A live interview's report: overall score, recommendation, strengths, risks, score per section with evidence quotes, and integrity flags. Set include_transcript for the full transcript. People make hiring decisions; scores are evidence.",
    inputSchema: obj({ report_id: { type: "string", description: "From list_candidates or get_candidate." }, include_transcript: { type: "boolean", default: false } }, [
      "report_id",
    ]),
    run: async (a, c) => {
      const b = await getReportBundle(org(c), argId(a, "report_id"));
      if (!b) throw new ToolError("No interview report with that id in your company.");
      const r = b.report;
      const evalBy = new Map(b.evaluations.map((e) => [e.phase_position, e]));
      return {
        report_id: r.id,
        candidate: b.candidate.name,
        job: b.job.title,
        date: day(b.session.ended_at ?? r.created_at),
        language: b.session.language ?? "en-GB",
        overall_score: r.overall_score,
        band: r.band,
        recommendation: r.recommendation,
        summary: r.summary,
        strengths: r.strengths,
        risks: r.risks,
        next_steps: r.next_steps,
        sections: b.phases.map((p) => {
          const e = evalBy.get(p.position);
          return { name: p.name, kind: p.kind, competency: p.competency, score: e?.score ?? null, feedback: e?.feedback ?? null, evidence: e?.evidence ?? [] };
        }),
        integrity: r.integrity,
        fit_score: b.application?.fit_score ?? null,
        ...(a.include_transcript === true
          ? { transcript: b.turns.filter((t) => t.role !== "system").map((t) => ({ section: t.phase_position, who: t.role, text: t.content })) }
          : {}),
      };
    },
  },
  {
    name: "hiring_overview",
    title: "Hiring overview",
    description: "Company-wide numbers for a period: jobs by status, applications by stage, interviews completed, average scores and the top candidates per open job.",
    inputSchema: obj({ days: { type: "number", minimum: 1, maximum: 365, default: 30, description: "Look back this many days for applications and interviews." } }),
    run: async (a, c) => {
      const days = argInt(a, "days", 30, 1, 365);
      const from = since(days);
      const [jobs, apps] = await Promise.all([listJobs(org(c)), listApplications(org(c))]);
      const recent = apps.filter((x) => x.applied_at >= from);
      const byStage: Record<string, number> = {};
      for (const x of recent) byStage[x.status] = (byStage[x.status] ?? 0) + 1;
      const done = apps.filter((x) => x.report && x.report.created_at >= from);
      const jobsBy: Record<string, number> = {};
      for (const j of jobs) jobsBy[j.status] = (jobsBy[j.status] ?? 0) + 1;
      return {
        company: c.orgName,
        period_days: days,
        jobs_by_status: jobsBy,
        applications: recent.length,
        applications_by_stage: byStage,
        interviews_completed: done.length,
        average_interview_score: done.length ? Math.round(done.reduce((s, x) => s + x.report!.overall_score, 0) / done.length) : null,
        average_fit_score: recent.filter((x) => x.fit_score != null).length
          ? Math.round(recent.reduce((s, x) => s + (x.fit_score ?? 0), 0) / recent.filter((x) => x.fit_score != null).length)
          : null,
        top_candidates_by_open_job: jobs
          .filter((j) => j.status === "open")
          .map((j) => ({
            job: j.title,
            job_id: j.id,
            top: apps
              .filter((x) => x.job_id === j.id && x.report)
              .sort((x, y) => y.report!.overall_score - x.report!.overall_score)
              .slice(0, 3)
              .map((x) => ({ name: x.candidate.name, interview_score: x.report!.overall_score, stage: x.status, report_id: x.report!.id })),
          })),
      };
    },
  },
];

/* ---------- candidate ---------- */

const candidateTools: Tool<McpCtx>[] = [
  {
    name: "my_applications",
    title: "My applications",
    description: "Jobs you've applied to, with stage and dates.",
    inputSchema: obj({}),
    run: async (_a, c) => ({ applications: await myApplications(c.profile.id) }),
  },
  {
    name: "my_practice_interviews",
    title: "My practice interviews",
    description: "Your practice interviews, newest first, with score and band.",
    inputSchema: obj({ limit: { type: "number", minimum: 1, maximum: 100, default: 20 } }),
    run: async (a, c) => ({ practice: (await listPractice(c.profile.id)).slice(0, argInt(a, "limit", 20, 1, 100)).map((p) => ({ ...p, session_id: p.id, date: day(p.date) })) }),
  },
  {
    name: "get_practice_feedback",
    title: "Practice feedback",
    description: "Feedback from one of your practice interviews: score, what went well, what to improve and per-section notes.",
    inputSchema: obj({ session_id: { type: "string", description: "From my_practice_interviews." } }, ["session_id"]),
    run: async (a, c) => {
      const id = argId(a, "session_id");
      const { data: s } = await db()
        .from("interview_sessions")
        .select("id, kind, job_id, status, ended_at, language")
        .eq("id", id)
        .eq("candidate_id", c.profile.id)
        .eq("kind", "practice")
        .maybeSingle();
      if (!s) throw new ToolError("No practice interview with that id on your account.");
      const [{ data: r }, { data: job }] = await Promise.all([
        db().from("reports").select("overall_score, band, summary, strengths, risks, next_steps, phase_summaries").eq("session_id", id).maybeSingle(),
        db().from("jobs").select("title").eq("id", s.job_id).maybeSingle(),
      ]);
      if (!r) return { session_id: id, job: job?.title ?? null, status: s.status, feedback: null, note: "No feedback yet: the interview isn't finished." };
      return {
        session_id: id,
        job: job?.title ?? null,
        date: day(s.ended_at),
        score: r.overall_score,
        band: r.band,
        summary: r.summary,
        went_well: r.strengths,
        to_improve: r.risks,
        next_steps: r.next_steps,
        sections: r.phase_summaries,
      };
    },
  },
  {
    name: "my_points",
    title: "My points",
    description: "Your points balance and recent point activity.",
    inputSchema: obj({}),
    run: async (_a, c) => {
      const [bal, ledger] = await Promise.all([getBalance(c.profile.id), listLedger(c.profile.id)]);
      return { ...bal, recent: ledger.slice(0, 20) };
    },
  },
];

/* ---------- platform admin ---------- */

async function spendBy(from: string, key: "service" | "purpose" | "org_id") {
  const { data } = await db().from("usage_events").select("service, purpose, org_id, cost_usd").gte("created_at", from).limit(50000);
  const m = new Map<string, { calls: number; usd: number }>();
  for (const e of data ?? []) {
    const k = (e[key] as string | null) ?? "(none)";
    const cur = m.get(k) ?? { calls: 0, usd: 0 };
    m.set(k, { calls: cur.calls + 1, usd: cur.usd + Number(e.cost_usd ?? 0) });
  }
  return [...m.entries()].map(([k, v]) => ({ key: k, calls: v.calls, usd: round(v.usd, 4) })).sort((x, y) => y.usd - x.usd);
}

const adminTools: Tool<McpCtx>[] = [
  {
    name: "platform_overview",
    title: "Platform overview",
    description: "Users, companies by status, interviews by kind and status, and AI spend for a period.",
    inputSchema: obj({ days: { type: "number", minimum: 1, maximum: 365, default: 7 } }),
    run: async (a) => {
      const days = argInt(a, "days", 7, 1, 365);
      const from = since(days);
      const [profiles, orgs, sessions, spend, today] = await Promise.all([
        db().from("profiles").select("role, created_at").limit(100000),
        db().from("organizations").select("status").eq("is_system", false),
        db().from("interview_sessions").select("kind, status").gte("created_at", from).limit(100000),
        spendBy(from, "service"),
        spendBy(new Date(new Date().toISOString().slice(0, 10)).toISOString(), "service"),
      ]);
      const count = <T>(rows: T[] | null, f: (r: T) => string) => (rows ?? []).reduce<Record<string, number>>((m, r) => ((m[f(r)] = (m[f(r)] ?? 0) + 1), m), {});
      return {
        period_days: days,
        users_by_role: count(profiles.data, (p) => p.role),
        new_users: (profiles.data ?? []).filter((p) => p.created_at >= from).length,
        companies_by_status: count(orgs.data, (o) => o.status),
        interviews: count(sessions.data, (s) => `${s.kind}:${s.status}`),
        ai_spend_usd: round(
          spend.reduce((s, x) => s + x.usd, 0),
          4,
        ),
        ai_spend_by_service: spend,
        ai_spend_today_usd: round(
          today.reduce((s, x) => s + x.usd, 0),
          4,
        ),
      };
    },
  },
  {
    name: "list_companies",
    title: "List companies",
    description: "Employer companies with status, plan, jobs and when they joined. Filter by status (e.g. pending approval).",
    inputSchema: obj({ status: { type: "string", description: "e.g. pending, approved, rejected." }, limit: { type: "number", minimum: 1, maximum: 200, default: 50 } }),
    run: async (a) => {
      const status = argStr(a, "status");
      let q = db()
        .from("organizations")
        .select("id, name, industry, country, status, created_at, approved_at, plans(name)")
        .eq("is_system", false)
        .order("created_at", { ascending: false })
        .limit(argInt(a, "limit", 50, 1, 200));
      if (status) q = q.eq("status", status as never);
      const { data } = await q;
      const ids = (data ?? []).map((o) => o.id);
      const { data: jobs } = ids.length ? await db().from("jobs").select("org_id, status").in("org_id", ids) : { data: [] };
      return {
        companies: (data ?? []).map((o) => ({
          org_id: o.id,
          name: o.name,
          industry: o.industry,
          country: o.country,
          status: o.status,
          plan: (o.plans as { name: string } | null)?.name ?? null,
          joined: day(o.created_at),
          approved: day(o.approved_at),
          jobs: (jobs ?? []).filter((j) => j.org_id === o.id).length,
          open_jobs: (jobs ?? []).filter((j) => j.org_id === o.id && j.status === "open").length,
        })),
      };
    },
  },
  {
    name: "ai_usage",
    title: "AI usage",
    description: "AI calls and spend for a period, grouped by service, purpose or company.",
    inputSchema: obj({ days: { type: "number", minimum: 1, maximum: 365, default: 7 }, group_by: { type: "string", enum: ["service", "purpose", "company"], default: "purpose" } }),
    run: async (a) => {
      const days = argInt(a, "days", 7, 1, 365);
      const g = argStr(a, "group_by", { oneOf: ["service", "purpose", "company"] }) ?? "purpose";
      const rows = await spendBy(since(days), g === "company" ? "org_id" : (g as "service" | "purpose"));
      if (g === "company") {
        const ids = rows.map((r) => r.key).filter((k) => k !== "(none)");
        const { data } = ids.length ? await db().from("organizations").select("id, name").in("id", ids) : { data: [] };
        const names = new Map((data ?? []).map((o) => [o.id, o.name]));
        return { period_days: days, group_by: g, rows: rows.map((r) => ({ ...r, key: names.get(r.key) ?? (r.key === "(none)" ? "Candidates and platform" : r.key) })) };
      }
      return { period_days: days, group_by: g, rows };
    },
  },
];

/** Tools for a role; tools that change things only when the key or connection allows it. */
export function toolsFor(p: Profile, scope = "read"): Tool<McpCtx>[] {
  const write = scope.split(" ").includes("write");
  if (p.role === "employer") return write ? [...employerTools, ...employerWriteTools] : employerTools;
  if (p.role === "platform_admin") return write ? [...adminTools, ...adminWriteTools] : adminTools;
  return candidateTools;
}

/** Whether a role has anything to change (candidates don't). */
export const canWrite = (role: Profile["role"]) => role !== "candidate";

export async function contextFor(p: Profile, scope = "read"): Promise<McpCtx> {
  if (p.role !== "employer") return { profile: p, orgId: null, orgName: null, scope };
  const { data } = await db().from("org_members").select("organizations(id, name)").eq("user_id", p.id).order("created_at").limit(1).maybeSingle();
  const o = (data?.organizations ?? null) as { id: string; name: string } | null;
  return { profile: p, orgId: o?.id ?? null, orgName: o?.name ?? null, scope };
}

export function instructionsFor(c: McpCtx): string {
  const who = c.profile.full_name || "the user";
  if (c.profile.role === "employer")
    return `TalentLens${c.scope.includes("write") ? "" : ", read-only,"} for ${who} at ${c.orgName ?? "their company"}. Tools cover jobs, candidates, interview reports and hiring numbers. Interview scores are evidence for people to weigh; never present them as a hiring decision.${c.scope.includes("write") ? " Confirm with the user before shortlisting, rejecting, publishing or closing." : ""}`;
  if (c.profile.role === "platform_admin")
    return `TalentLens platform admin${c.scope.includes("write") ? "" : ", read-only,"} for ${who}: users, companies, interviews and AI spend.`;
  return `TalentLens, read-only, for ${who}: their applications, practice interviews, feedback and points.`;
}
