import "server-only";
import { db } from "@/lib/supabase/server";
import { getProfile, HttpError, type Profile } from "@/lib/auth";
import type { UsageCtx } from "@/lib/usage";
import type { Level } from "@/lib/phases";
import { practiceLevel } from "@/lib/phases";
import type { PhaseKind, PhaseState } from "./types";

export type JobRow = {
  id: string;
  org_id: string;
  title: string;
  domain: string;
  persona: string | null;
  seniority: string | null;
  summary: string | null;
  must_haves: string[];
  nice_to_haves: string[];
  key_terms: string[];
  must_verify: string[];
  practice_enabled: boolean;
  status: "draft" | "open" | "closed";
  closes_at: string | null;
  source: "native" | "web" | "pasted";
  source_name: string | null;
  source_url: string | null;
  interview_languages?: string[] | null;
  company_name: string | null;
  owner_id: string | null;
  company_industry?: string | null;
  company_about?: string | null;
  company_brief?: string | null;
  jd_brief?: string | null;
};

export type OrgRow = { id: string; name: string; industry: string | null; about: string | null; plan_id: string | null };

export type PhaseRow = {
  id: string;
  position: number;
  kind: PhaseKind;
  name: string;
  competency: string;
  duration_sec: number;
  live_level: Level;
  follow_ups: number;
  question_count: number;
  rubric: { score: number; label: string; descriptor: string }[];
  video_url: string | null;
  video_brief: string | null;
};

export type SessionRow = {
  id: string;
  kind: "practice" | "live";
  job_id: string;
  candidate_id: string;
  application_id: string | null;
  status: "ready" | "in_progress" | "paused" | "completed" | "abandoned";
  current_phase: number;
  phase_state: PhaseState;
  sponsored: boolean;
  points_spent: number;
  proctoring_verified_at: string | null;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  language?: string | null;
};

export type Loaded = {
  session: SessionRow;
  job: JobRow;
  org: OrgRow;
  phases: PhaseRow[];
  candidate: { id: string; name: string; firstName: string };
  cvText: string;
};

/** For web and pasted jobs, the listing's company stands in for the system organisation everywhere. */
export function displayOrg(job: Pick<JobRow, "source" | "company_name" | "company_industry" | "company_about">, org: OrgRow): OrgRow {
  if (!job.source || job.source === "native") return org;
  return { id: org.id, name: job.company_name?.trim() || "the company", industry: job.company_industry ?? null, about: job.company_about ?? null, plan_id: null };
}

export function emptyState(): PhaseState {
  return { v: 0, phases: {}, transition: null, turns_since_summary: 0 };
}

export async function loadSession(id: string): Promise<Loaded | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data: s } = await db().from("interview_sessions").select("*").eq("id", id).maybeSingle();
  if (!s) return null;
  const session = s as unknown as SessionRow;
  if (!session.phase_state || typeof session.phase_state !== "object" || !("phases" in session.phase_state)) session.phase_state = emptyState();
  const [{ data: job }, { data: phases }, { data: prof }, { data: cv }] = await Promise.all([
    db().from("jobs").select("*").eq("id", session.job_id).single(),
    db().from("phases").select("*").eq("job_id", session.job_id).order("position"),
    db().from("profiles").select("id, full_name, email").eq("id", session.candidate_id).single(),
    db().from("cvs").select("text").eq("owner_id", session.candidate_id).order("is_default", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!job) return null;
  const { data: org } = await db()
    .from("organizations")
    .select("id, name, industry, about, plan_id")
    .eq("id", (job as JobRow).org_id)
    .single();
  const name = ((prof as { full_name: string | null } | null)?.full_name || "").trim() || "there";
  return {
    session,
    job: job as unknown as JobRow,
    org: displayOrg(job as unknown as JobRow, org as unknown as OrgRow),
    phases: ((phases ?? []) as unknown as PhaseRow[]).map((p) => ({ ...p, rubric: Array.isArray(p.rubric) ? p.rubric : [] })),
    candidate: { id: session.candidate_id, name, firstName: name.split(/\s+/)[0] },
    cvText: ((cv as { text: string | null } | null)?.text ?? "").slice(0, 6000),
  };
}

/** Loads a session for its candidate. Throws HttpError (for route handlers). */
export async function requireOwnSession(id: string): Promise<{ profile: Profile; loaded: Loaded }> {
  const profile = await getProfile();
  if (!profile) throw new HttpError(401, "Please sign in.");
  const loaded = await loadSession(id);
  if (!loaded || loaded.session.candidate_id !== profile.id) throw new HttpError(404, "Interview not found.");
  return { profile, loaded };
}

/** Cost attribution: employer pays for live and sponsored sessions, the candidate's own usage otherwise. */
export function usageCtx(l: Loaded): UsageCtx {
  const employerPays = l.session.kind === "live" || l.session.sponsored;
  return employerPays ? { orgId: l.job.org_id, sessionId: l.session.id } : { userId: l.candidate.id, sessionId: l.session.id };
}

/**
 * Practice runs one level below live for employers' jobs. Outside jobs have no live interview on
 * TalentLens, so their practice is the full-difficulty rehearsal.
 */
export function levelFor(l: Loaded, p: PhaseRow): Level {
  if (l.job.source && l.job.source !== "native") return p.live_level;
  return l.session.kind === "practice" ? practiceLevel(p.live_level) : p.live_level;
}
