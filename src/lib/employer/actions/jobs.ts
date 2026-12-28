"use server";
import { revalidatePath } from "next/cache";
import { DEFAULT_LANG, LANGS, validLang } from "@/lib/languages";
import { z } from "zod";
import { requireEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { contentTypeFor, fileToText } from "@/lib/files";
import { LEVELS } from "@/lib/phases";
import { analyseJobDescription, designPhases, type JobPack } from "@/lib/ai/agents/analyst";
import { checkLimit } from "@/lib/employer/limits";
import { getJob } from "@/lib/employer/data";
import { SENIORITIES, SERVER_DOMAINS } from "@/lib/employer/domains";
import type { ActionResult } from "@/lib/employer/format";

/** Workspaces waiting for approval can read this many job descriptions per UTC day. */
const PENDING_ANALYSES_PER_DAY = 5;

async function pendingAnalysesToday(orgId: string): Promise<number> {
  const d = new Date();
  const dayStart = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())).toISOString();
  const { count } = await db().from("usage_events").select("id", { count: "exact", head: true }).eq("org_id", orgId).eq("purpose", "analyst.jd").gte("created_at", dayStart);
  return count ?? 0;
}

export type AnalyseResult = { pack: JobPack; text: string; fileName: string | null; filePath: string | null; practiceDefault: boolean };

/** Step 1 of Post a job: read the JD (file or pasted text) and run the Analyst. */
export async function analyseJd(form: FormData): Promise<ActionResult<AnalyseResult>> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved" && (await pendingAnalysesToday(ctx.org.id)) >= PENDING_ANALYSES_PER_DAY) {
    return { ok: false, error: `While your workspace is being reviewed, you can read ${PENDING_ANALYSES_PER_DAY} job descriptions a day. Try again tomorrow.` };
  }
  const file = form.get("file");
  const pasted = String(form.get("text") ?? "").trim();
  let text = pasted;
  let fileName: string | null = null;
  let filePath: string | null = null;
  if (file instanceof File && file.size > 0) {
    try {
      text = await fileToText(file);
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : "Could not read that file" };
    }
    fileName = file.name;
    const safe = file.name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(-80);
    const path = `${ctx.org.id}/${Date.now()}-${safe}`;
    const up = await db()
      .storage.from("job-files")
      .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: contentTypeFor(file.name), upsert: false });
    if (!up.error) filePath = path;
  }
  if (text.length < 40) return { ok: false, error: "The job description looks too short. Add more detail and try again." };
  try {
    const { data: org } = await db().from("organizations").select("name, industry, about, defaults").eq("id", ctx.org.id).single();
    const pack = await analyseJobDescription({
      text,
      company: { name: org?.name ?? ctx.org.name, industry: org?.industry ?? null, about: org?.about ?? null },
      ctx: { orgId: ctx.org.id, userId: ctx.profile.id },
    });
    const defaults = (org?.defaults ?? {}) as { practice?: boolean };
    return { ok: true, data: { pack, text, fileName, filePath, practiceDefault: defaults.practice !== false } };
  } catch (e) {
    return { ok: false, error: e instanceof Error && /budget/i.test(e.message) ? e.message : "The Assistant could not read this job description right now. Please try again." };
  }
}

const list = z.array(z.string().trim().min(1).max(120)).max(20);
const JobInput = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2, "Add a job title").max(120),
  domain: z.enum(SERVER_DOMAINS),
  persona: z.string().trim().max(120).default(""),
  seniority: z.enum(SENIORITIES),
  summary: z.string().trim().max(1000).default(""),
  location: z.string().trim().max(120).nullable().default(null),
  work_mode: z.enum(["onsite", "remote", "hybrid"]).default("onsite"),
  must_haves: list,
  nice_to_haves: list,
  red_flags: list,
  key_terms: list,
  must_verify: list,
  shortlist_threshold: z.coerce.number().int().min(0).max(100),
  opens_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick an open date"),
  closes_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a close date"),
  practice_enabled: z.boolean(),
  description_md: z.string().max(60_000).default(""),
  jd_file_path: z.string().max(300).nullable().default(null),
});
export type JobInputT = Omit<z.input<typeof JobInput>, "domain"> & { domain: string };

/** Step 2: save the reviewed job as a draft. With design=true, also draft the interview phases. */
export async function saveJobDraft(input: JobInputT, opts: { design: boolean }): Promise<ActionResult<{ id: string }>> {
  const ctx = await requireEmployer();
  const p = JobInput.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the form" };
  const v = p.data;
  if (v.closes_at < v.opens_at) return { ok: false, error: "Applications must close after they open" };
  if (v.jd_file_path && (!v.jd_file_path.startsWith(`${ctx.org.id}/`) || v.jd_file_path.includes(".."))) return { ok: false, error: "File not found" };
  const row = {
    title: v.title,
    domain: v.domain,
    persona: v.persona || null,
    seniority: v.seniority,
    summary: v.summary || null,
    location: v.location || null,
    work_mode: v.work_mode,
    must_haves: v.must_haves,
    nice_to_haves: v.nice_to_haves,
    red_flags: v.red_flags,
    key_terms: v.key_terms,
    must_verify: v.must_verify,
    shortlist_threshold: v.shortlist_threshold,
    opens_at: new Date(`${v.opens_at}T00:00:00Z`).toISOString(),
    closes_at: new Date(`${v.closes_at}T23:59:59Z`).toISOString(),
    practice_enabled: v.practice_enabled,
    description_md: v.description_md || null,
    jd_file_path: v.jd_file_path,
  };
  let id = v.id;
  if (id) {
    const job = await getJob(ctx.org.id, id);
    if (!job) return { ok: false, error: "Job not found" };
    await db().from("jobs").update(row).eq("id", id).eq("org_id", ctx.org.id);
  } else {
    const { data, error } = await db()
      .from("jobs")
      .insert({ ...row, org_id: ctx.org.id, status: "draft", created_by: ctx.profile.id })
      .select("id")
      .single();
    if (error || !data) return { ok: false, error: "Could not save the job. Please try again." };
    id = data.id;
  }
  if (opts.design) {
    const { count } = await db().from("phases").select("id", { count: "exact", head: true }).eq("job_id", id);
    if (!count) await draftPhasesFor(ctx.org.id, ctx.profile.id, id);
  }
  revalidatePath("/employer");
  return { ok: true, data: { id }, message: "Draft saved" };
}

async function draftPhasesFor(orgId: string, userId: string, jobId: string) {
  const { data: job } = await db().from("jobs").select("title, domain, seniority, persona, must_haves, key_terms").eq("id", jobId).eq("org_id", orgId).single();
  if (!job) return;
  const plan = await designPhases({ job, ctx: { orgId, userId } });
  await db().from("phases").delete().eq("job_id", jobId);
  await db()
    .from("phases")
    .insert(plan.map((ph) => ({ ...ph, job_id: jobId })));
}

/** Designer empty state: let the AI draft phases. */
export async function draftPhases(jobId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  // Live interviews already started use these phases; replacing them would break their reports.
  const { count: live } = await db().from("interview_sessions").select("id", { count: "exact", head: true }).eq("job_id", jobId).eq("kind", "live");
  if (live) return { ok: false, error: "Candidates have already been invited to this interview, so it can't be redrafted. Edit the phases instead." };
  await draftPhasesFor(ctx.org.id, ctx.profile.id, jobId);
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Interview drafted" };
}

const Rubric = z.array(z.object({ score: z.number().int().min(1).max(4), label: z.string().trim().max(40), descriptor: z.string().trim().max(400) })).length(4);
const PhaseInput = z.object({
  kind: z.enum(["conversation", "mcq", "video"]),
  name: z.string().trim().min(1, "Every phase needs a name").max(80),
  competency: z.string().trim().min(1, "Every phase needs a competency").max(200),
  duration_sec: z.number().int().min(60).max(3600),
  live_level: z.enum(LEVELS as [string, ...string[]]),
  follow_ups: z.number().int().min(0).max(5),
  question_count: z.number().int().min(1).max(20),
  rubric: Rubric,
  video_url: z.string().trim().max(500).nullable().optional(),
  video_brief: z.string().trim().max(2000).nullable().optional(),
});
export type PhaseInputT = z.input<typeof PhaseInput>;

export async function savePhases(jobId: string, phases: PhaseInputT[]): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  const p = z.array(PhaseInput).min(1, "Add at least one phase").max(12).safeParse(phases);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the phases" };
  if (p.data.filter((x) => x.kind === "video").length > 1) return { ok: false, error: "Use one video phase per role" };
  for (const ph of p.data) if (ph.video_url && !/^https?:\/\//i.test(ph.video_url)) return { ok: false, error: "The video link must start with https://" };
  await db().from("phases").delete().eq("job_id", jobId);
  const { error } = await db()
    .from("phases")
    .insert(
      p.data.map((ph, i) => ({
        ...ph,
        live_level: ph.live_level as (typeof LEVELS)[number],
        video_url: ph.kind === "video" ? ph.video_url || null : null,
        video_brief: ph.kind === "video" ? ph.video_brief || null : null,
        position: i,
        job_id: jobId,
      })),
    );
  if (error) return { ok: false, error: "Could not save the phases. Please try again." };
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Interview saved" };
}

export async function setPractice(jobId: string, on: boolean): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  await db().from("jobs").update({ practice_enabled: !!on }).eq("id", jobId).eq("org_id", ctx.org.id);
  revalidatePath(`/employer/jobs/${jobId}/design`);
  revalidatePath("/employer");
  return { ok: true, message: on ? "Practice interviews on" : "Practice interviews off" };
}

const Expertise = z.object({ domain: z.enum(SERVER_DOMAINS), persona: z.string().trim().min(2, "Add a persona").max(120), key_terms: list });

export async function updateExpertise(jobId: string, input: { domain: string; persona: string; key_terms: string[] }): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  const p = Expertise.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the form" };
  await db().from("jobs").update(p.data).eq("id", jobId).eq("org_id", ctx.org.id);
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Assistant updated" };
}

export async function updateJobSettings(jobId: string, input: { shortlist_threshold?: number; interview_languages?: string[] }): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  const patch: { shortlist_threshold?: number; interview_languages?: string[] } = {};
  if (input.shortlist_threshold !== undefined) {
    const t = z.coerce.number().int().min(0).max(100).safeParse(input.shortlist_threshold);
    if (!t.success) return { ok: false, error: "Use a score from 0 to 100" };
    patch.shortlist_threshold = t.data;
  }
  if (input.interview_languages !== undefined) {
    if (!Array.isArray(input.interview_languages) || input.interview_languages.length > LANGS.length) return { ok: false, error: "Pick languages from the list" };
    patch.interview_languages = [DEFAULT_LANG, ...input.interview_languages.filter((c) => validLang(c) && c !== DEFAULT_LANG)].filter((c, i, a) => a.indexOf(c) === i);
  }
  await db().from("jobs").update(patch).eq("id", jobId).eq("org_id", ctx.org.id);
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Settings saved" };
}

/** Publish: approved org, at least one phase, and room under the plan's open-job limit. */
export async function publishJob(jobId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: false, error: "Your workspace is being reviewed. You can publish after approval." };
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  if (job.status === "open") return { ok: false, error: "This job is already published" };
  const { count } = await db().from("phases").select("id", { count: "exact", head: true }).eq("job_id", jobId);
  if (!count) return { ok: false, error: "Add at least one interview phase first" };
  if (job.closes_at && new Date(job.closes_at).getTime() < Date.now()) return { ok: false, error: "The close date has passed. Change it before publishing." };
  const over = await checkLimit(ctx.org.id, "jobs");
  if (over) return { ok: false, error: over, upgrade: true };
  const now = new Date().toISOString();
  await db()
    .from("jobs")
    .update({ status: "open", published_at: now, opens_at: new Date(job.opens_at).getTime() > Date.now() ? job.opens_at : now })
    .eq("id", jobId)
    .eq("org_id", ctx.org.id);
  revalidatePath("/employer");
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Interview published" };
}

export async function closeJob(jobId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  await db().from("jobs").update({ status: "closed" }).eq("id", jobId).eq("org_id", ctx.org.id);
  revalidatePath("/employer");
  revalidatePath(`/employer/jobs/${jobId}/design`);
  return { ok: true, message: "Applications closed" };
}

/** How much a job's deletion would remove, so the employer can confirm with the facts in front of them. */
export async function jobDeletionImpact(jobId: string): Promise<ActionResult<{ applications: number; interviews: number }>> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  const [apps, sessions] = await Promise.all([
    db().from("applications").select("id", { count: "exact", head: true }).eq("job_id", jobId),
    db().from("interview_sessions").select("id", { count: "exact", head: true }).eq("job_id", jobId).eq("kind", "live"),
  ]);
  return { ok: true, data: { applications: apps.count ?? 0, interviews: sessions.count ?? 0 } };
}

/** Deletes a job with its interview design, applications, interviews and reports, and its uploaded file. */
export async function deleteJob(jobId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  const job = z.string().uuid().safeParse(jobId).success ? await getJob(ctx.org.id, jobId) : null;
  if (!job) return { ok: false, error: "Job not found" };
  const { error } = await db().from("jobs").delete().eq("id", jobId).eq("org_id", ctx.org.id);
  if (error) return { ok: false, error: "Could not delete the job. Please try again." };
  if (job.jd_file_path?.startsWith(`${ctx.org.id}/`)) await db().storage.from("job-files").remove([job.jd_file_path]);
  revalidatePath("/employer");
  revalidatePath("/employer/jobs");
  revalidatePath("/employer/designs");
  return { ok: true, message: `${job.title} deleted` };
}
