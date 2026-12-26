import "server-only";
import { db } from "@/lib/supabase/server";
import { after } from "next/server";
import { analyseJobDescription, designExternalPhases, designPhases, type JobPack } from "@/lib/ai/agents/analyst";
import { getSettings } from "@/lib/settings";
import { sourceById, WEB_ORG_ID } from "./index";
import { companyBrief, siteRoot } from "./company";
import { researchCompany } from "./research";

/** Longest job text sent to the Analyst and stored on the job. */
export const MAX_JOB_TEXT = 20_000;

export class MaterialiseError extends Error {}

/** Job columns from the Analyst's job pack (the same fields employers' jobs get). */
function packColumns(pack: JobPack) {
  return {
    domain: pack.domain,
    persona: pack.persona || null,
    seniority: pack.seniority,
    summary: pack.summary || null,
    must_haves: pack.must_haves,
    nice_to_haves: pack.nice_to_haves,
    red_flags: pack.red_flags,
    key_terms: pack.key_terms,
    must_verify: pack.must_verify,
    shortlist_threshold: pack.shortlist_threshold,
    jd_brief: pack.brief || pack.summary || null,
    company_industry: pack.company_industry ?? null,
    company_about: pack.company_about ?? null,
  };
}

/**
 * The interview phases, designed once per job. Outside jobs first research the company (cached
 * per company), then get an interview designed from the job description and that research;
 * employers' jobs use the standard designer.
 */
export async function ensurePhases(jobId: string, userId: string) {
  const { count } = await db().from("phases").select("id", { count: "exact", head: true }).eq("job_id", jobId);
  if (count) return;
  const { data: job } = await db()
    .from("jobs")
    .select("title, domain, seniority, persona, must_haves, nice_to_haves, key_terms, red_flags, source, company_name, company_website, jd_brief, summary")
    .eq("id", jobId)
    .single();
  if (!job) return;
  let plan;
  if (job.source !== "native") {
    const brief = job.jd_brief || job.summary || "";
    const research = await researchCompany({ name: job.company_name ?? "", website: job.company_website, jobTitle: job.title, jdBrief: brief, userId });
    if (research) {
      await db()
        .from("jobs")
        .update({
          company_brief: companyBrief(research),
          ...(research.industry ? { company_industry: research.industry } : {}),
          ...(research.about ? { company_about: research.about } : {}),
        })
        .eq("id", jobId);
    }
    const { phase_pause_seconds } = await getSettings();
    plan = await designExternalPhases({
      job: {
        title: job.title,
        domain: job.domain,
        seniority: job.seniority,
        persona: job.persona,
        must_haves: job.must_haves,
        nice_to_haves: job.nice_to_haves,
        key_terms: job.key_terms,
        red_flags: job.red_flags,
        brief: brief || null,
        company: job.company_name ?? "",
      },
      research,
      pauseSec: phase_pause_seconds,
      ctx: { userId },
    });
  } else {
    plan = await designPhases({ job, ctx: { userId } });
  }
  const { count: again } = await db().from("phases").select("id", { count: "exact", head: true }).eq("job_id", jobId);
  if (again) return; // another request finished first
  const { error } = await db()
    .from("phases")
    .insert(plan.map((ph) => ({ ...ph, job_id: jobId })));
  if (error && error.code !== "23505") throw error;
}

/** Designs the interview now (practice) or after the response (CV check: no need to wait). */
function phasesFor(jobId: string, userId: string, now: boolean) {
  if (now) return ensurePhases(jobId, userId);
  after(() => ensurePhases(jobId, userId).catch((e) => console.error("[jobsources] phases failed", e)));
}

export async function analyse(text: string, company: string, userId: string): Promise<JobPack> {
  return analyseJobDescription({ text: text.slice(0, MAX_JOB_TEXT), company: { name: company || "The employer", industry: null, about: null }, ctx: { userId } });
}

/**
 * A web listing as a TalentLens job (status open, practice on), created once per listing and
 * reused after that, so the Analyst runs only on the first CV check or practice for it.
 */
export async function materialiseListing(listingId: string, userId: string, phasesNow = true): Promise<string> {
  const existing = await db().from("jobs").select("id").eq("listing_id", listingId).maybeSingle();
  if (existing.data) {
    await phasesFor(existing.data.id, userId, phasesNow);
    return existing.data.id;
  }
  const { data: l } = await db().from("external_listings").select("*").eq("id", listingId).maybeSingle();
  if (!l) throw new MaterialiseError("That job is no longer listed");
  const src = sourceById(l.source);
  const body = l.description_text || l.excerpt || "";
  const text = [l.title, l.company ? `Company: ${l.company}` : null, l.location ? `Location: ${l.location}` : null, "", body].filter((x) => x !== null).join("\n");
  const pack = await analyse(text, l.company, userId);
  const now = new Date().toISOString();
  const { data, error } = await db()
    .from("jobs")
    .insert({
      ...packColumns(pack),
      org_id: WEB_ORG_ID,
      title: l.title,
      location: l.location,
      work_mode: l.remote ? "remote" : pack.work_mode,
      description_md: body.slice(0, MAX_JOB_TEXT) || null,
      status: "open",
      practice_enabled: true,
      opens_at: l.posted_at ?? now,
      published_at: now,
      source: "web",
      source_name: src?.name ?? l.source,
      source_url: l.url,
      company_name: l.company || null,
      listing_id: l.id,
    })
    .select("id")
    .single();
  let id = data?.id;
  if (error) {
    if (error.code !== "23505") throw error;
    const again = await db().from("jobs").select("id").eq("listing_id", listingId).single();
    id = again.data?.id;
  }
  if (!id) throw new MaterialiseError("Could not prepare that job");
  await phasesFor(id, userId, phasesNow);
  return id;
}

/** Step 1 of a pasted job: read it with the Analyst and keep it as a private draft for the owner. */
export async function createPastedDraft(o: {
  userId: string;
  text: string;
  title: string | null;
  company: string | null;
  location: string | null;
  remote: boolean;
  url: string | null;
  website: string | null;
}) {
  const pack = await analyse(o.text, o.company ?? "", o.userId);
  const title = (o.title || pack.title || "Job").slice(0, 120);
  const { data, error } = await db()
    .from("jobs")
    .insert({
      ...packColumns(pack),
      org_id: WEB_ORG_ID,
      title,
      location: o.location ?? pack.location,
      work_mode: o.remote ? "remote" : pack.work_mode,
      description_md: o.text.slice(0, MAX_JOB_TEXT),
      status: "draft",
      practice_enabled: true,
      source: "pasted",
      source_name: o.url ? new URL(o.url).hostname.replace(/^www\./, "") : null,
      source_url: o.url,
      company_name: o.company?.slice(0, 120) || null,
      company_website: o.website,
      owner_id: o.userId,
      created_by: o.userId,
    })
    .select("id, title, company_name, company_website, location")
    .single();
  if (error || !data) throw error ?? new MaterialiseError("Could not save that job");
  return data;
}

/** Step 2: the owner confirms the title and company; the job opens (privately) and gets its phases. */
export async function confirmPasted(o: { userId: string; jobId: string; title: string; company: string; website: string | null; phasesNow: boolean }) {
  const now = new Date().toISOString();
  const { data } = await db()
    .from("jobs")
    .update({ title: o.title, company_name: o.company || null, company_website: siteRoot(o.website), status: "open", opens_at: now, published_at: now })
    .eq("id", o.jobId)
    .eq("owner_id", o.userId)
    .eq("source", "pasted")
    .in("status", ["draft", "open"])
    .select("id")
    .maybeSingle();
  if (!data) throw new MaterialiseError("That job was not found");
  await phasesFor(data.id, o.userId, o.phasesNow);
  return data.id;
}
