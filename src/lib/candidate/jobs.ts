import "server-only";
import { locationOr, parseLocations } from "@/lib/location";
import { db } from "@/lib/supabase/server";
import { DOMAINS } from "@/lib/candidate/domains";
import { canUseJob, companyName } from "@/lib/jobsources/access";

export type BoardJob = {
  id: string;
  title: string;
  domain: string;
  seniority: string | null;
  location: string | null;
  work_mode: string;
  employment_type: string | null;
  key_terms: string[];
  practice_enabled: boolean;
  status: string;
  opens_at: string;
  closes_at: string | null;
  org_name: string;
};

export type BoardFilters = {
  q?: string;
  loc?: string;
  sectors?: string[];
  practice?: boolean;
  level?: string;
  page?: number;
  size?: number;
};

export const LEVELS = ["Graduate", "Mid-level", "Senior", "Lead"];

/** Strip characters that have meaning in PostgREST filter strings. */
const clean = (s: string) =>
  s
    .replace(/[,()*%\\:"']/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);

const JOB_COLS = "id, title, domain, seniority, location, work_mode, employment_type, key_terms, practice_enabled, status, opens_at, closes_at, organizations(name)";

type Row = Omit<BoardJob, "org_name"> & { organizations: { name: string } | null };
const toJob = (r: Row): BoardJob => ({ ...r, org_name: r.organizations?.name ?? "" });

/** Public job board: published jobs (open or closed), newest first. */
export async function listBoardJobs(f: BoardFilters): Promise<{ jobs: BoardJob[]; total: number }> {
  const size = [10, 25, 50, 100].includes(f.size ?? 10) ? (f.size ?? 10) : 10;
  const page = Math.max(1, f.page ?? 1);
  const nowIso = new Date().toISOString();
  let query = db().from("jobs").select(JOB_COLS, { count: "exact" }).eq("source", "native").in("status", ["open", "closed"]).lte("opens_at", nowIso);

  const q = clean(f.q ?? "");
  if (q) {
    const { data: orgs } = await db().from("organizations").select("id").ilike("name", `%${q}%`).limit(50);
    const ors = [`title.ilike.%${q}%`, `summary.ilike.%${q}%`, `domain.ilike.%${q}%`];
    const ids = (orgs ?? []).map((o) => o.id);
    if (ids.length) ors.push(`org_id.in.(${ids.join(",")})`);
    // key_terms is text[]; match a whole term case-sensitively as typed and title-cased
    const term = q.replace(/\b\w/g, (c) => c.toUpperCase());
    ors.push(`key_terms.cs.{"${term}"}`);
    query = query.or(ors.join(","));
  }
  // One place or several ("Accra, Lagos, remote"): a job matches any of them.
  const locOr = locationOr(parseLocations(f.loc), { location: "location", remote: "work_mode.eq.remote" });
  if (locOr) query = query.or(locOr);
  const sectors = (f.sectors ?? []).filter((s) => DOMAINS.includes(s));
  if (sectors.length) query = query.in("domain", sectors);
  if (f.practice) query = query.eq("practice_enabled", true).eq("status", "open").or(`closes_at.is.null,closes_at.gt.${nowIso}`);
  if (f.level && LEVELS.includes(f.level)) query = query.eq("seniority", f.level);

  const from = (page - 1) * size;
  const { data, count, error } = await query.order("opens_at", { ascending: false }).range(from, from + size - 1);
  if (error) throw error;
  return { jobs: ((data ?? []) as unknown as Row[]).map(toJob), total: count ?? 0 };
}

/** Open-job counts per sector for the Sector filter. */
export async function sectorCounts(): Promise<Record<string, number>> {
  const { data } = await db().from("jobs").select("domain").eq("source", "native").in("status", ["open", "closed"]).lte("opens_at", new Date().toISOString());
  const out: Record<string, number> = {};
  for (const r of data ?? []) out[r.domain] = (out[r.domain] ?? 0) + 1;
  return out;
}

export type JobDetail = BoardJob & {
  org_id: string;
  summary: string | null;
  description_md: string | null;
  must_haves: string[];
  nice_to_haves: string[];
  salary: string | null;
  org_about: string | null;
  phases: { position: number; kind: string; name: string; duration_sec: number }[];
};

/** A published job, or null (drafts are never public). */
export async function getPublicJob(id: string): Promise<JobDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await db()
    .from("jobs")
    .select(
      `${JOB_COLS.replace("organizations(name)", "organizations(name, about)")}, org_id, summary, description_md, must_haves, nice_to_haves, salary, phases(position, kind, name, duration_sec)`,
    )
    .eq("id", id)
    .eq("source", "native")
    .in("status", ["open", "closed"])
    .maybeSingle();
  if (!data) return null;
  const r = data as unknown as Row & {
    organizations: { name: string; about: string | null } | null;
    org_id: string;
    summary: string | null;
    description_md: string | null;
    must_haves: string[];
    nice_to_haves: string[];
    salary: string | null;
    phases: JobDetail["phases"];
  };
  return {
    ...toJob(r),
    org_id: r.org_id,
    summary: r.summary,
    description_md: r.description_md,
    must_haves: r.must_haves,
    nice_to_haves: r.nice_to_haves,
    salary: r.salary,
    org_about: r.organizations?.about ?? null,
    phases: [...(r.phases ?? [])].sort((a, b) => a.position - b.position),
  };
}

export function isJobOpen(j: { status: string; closes_at: string | null }) {
  return j.status === "open" && (!j.closes_at || new Date(j.closes_at).getTime() > Date.now());
}

/**
 * Jobs for the CV check job picker: open TalentLens jobs, the candidate's own pasted jobs, and
 * (when given) one web job they came from. Web and pasted jobs show their own company name.
 */
export async function openJobOptions(viewerId?: string | null, includeId?: string | null): Promise<{ id: string; title: string; org: string; external: boolean }[]> {
  const nowIso = new Date().toISOString();
  type R = { id: string; title: string; source: string; owner_id: string | null; company_name: string | null; organizations: { name: string } | null };
  const cols = "id, title, source, owner_id, company_name, organizations(name)";
  const [{ data: native }, { data: mine }, { data: extra }] = await Promise.all([
    db()
      .from("jobs")
      .select(cols)
      .eq("source", "native")
      .eq("status", "open")
      .lte("opens_at", nowIso)
      .or(`closes_at.is.null,closes_at.gt.${nowIso}`)
      .order("opens_at", { ascending: false })
      .limit(200),
    viewerId
      ? db().from("jobs").select(cols).eq("source", "pasted").eq("owner_id", viewerId).eq("status", "open").order("created_at", { ascending: false }).limit(50)
      : Promise.resolve({ data: [] }),
    includeId && /^[0-9a-f-]{36}$/i.test(includeId)
      ? db().from("jobs").select(cols).eq("id", includeId).eq("status", "open").neq("source", "native").maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const rows = [...((mine ?? []) as unknown as R[]), ...((native ?? []) as unknown as R[])];
  const ex = extra as unknown as R | null;
  if (ex && canUseJob(ex, viewerId) && !rows.some((r) => r.id === ex.id)) rows.unshift(ex);
  return rows.map((j) => ({ id: j.id, title: j.title, org: companyName(j, j.organizations?.name), external: j.source !== "native" }));
}
