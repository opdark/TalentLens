import "server-only";
import { db } from "@/lib/supabase/server";
import { companyName } from "@/lib/jobsources/access";

export type AppRow = {
  id: string;
  job_id: string;
  job: string;
  company: string;
  applied: string;
  score: number | null;
  band: string | null;
  status: string;
  summary: string | null;
  canBook: boolean;
  /** The live interview to start or continue (from the shortlist invite). */
  liveId: string | null;
  booking: { starts_at: string | null; status: string; meeting_url: string | null } | null;
};

export async function listApplications(candidateId: string): Promise<AppRow[]> {
  const { data } = await db()
    .from("applications")
    .select(
      "id, job_id, fit_score, fit_band, status, screening, created_at, jobs(title, organizations(name)), bookings(status, starts_at, meeting_url, created_at), interview_sessions(id, kind, status)",
    )
    .eq("candidate_id", candidateId)
    .order("created_at", { ascending: false });
  type R = {
    id: string;
    job_id: string;
    fit_score: number | null;
    fit_band: string | null;
    status: string;
    screening: { summary?: string } | null;
    created_at: string;
    jobs: { title: string; organizations: { name: string } | null } | null;
    bookings: { status: string; starts_at: string | null; meeting_url: string | null; created_at: string }[];
    interview_sessions: { id: string; kind: string; status: string }[];
  };
  return ((data ?? []) as unknown as R[]).map((r) => {
    const booking = [...(r.bookings ?? [])].filter((b) => b.status !== "cancelled").sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
    return {
      id: r.id,
      job_id: r.job_id,
      job: r.jobs?.title ?? "Job",
      company: r.jobs?.organizations?.name ?? "",
      applied: r.created_at,
      score: r.fit_score,
      band: r.fit_band,
      status: r.status,
      summary: r.screening?.summary ?? null,
      booking: booking ? { starts_at: booking.starts_at, status: booking.status, meeting_url: booking.meeting_url } : null,
      canBook: r.status === "shortlisted" || r.status === "invited",
      liveId: (r.interview_sessions ?? []).find((x) => x.kind === "live" && ["ready", "in_progress", "paused"].includes(x.status))?.id ?? null,
    };
  });
}

export type PracticeRow = { id: string; role: string; company: string; date: string; status: string; score: number | null; band: string | null };

export async function listPractice(candidateId: string): Promise<PracticeRow[]> {
  const { data } = await db()
    .from("interview_sessions")
    .select("id, status, created_at, ended_at, jobs(title, source, company_name, organizations(name)), reports(overall_score, band)")
    .eq("candidate_id", candidateId)
    .eq("kind", "practice")
    .order("created_at", { ascending: false })
    .limit(500);
  type R = {
    id: string;
    status: string;
    created_at: string;
    ended_at: string | null;
    jobs: { title: string; source: string; company_name: string | null; organizations: { name: string } | null } | null;
    reports: { overall_score: number; band: string } | { overall_score: number; band: string }[] | null;
  };
  return ((data ?? []) as unknown as R[]).map((r) => {
    const rep = Array.isArray(r.reports) ? r.reports[0] : r.reports;
    return {
      id: r.id,
      role: r.jobs?.title ?? "Practice",
      company: r.jobs ? companyName(r.jobs, r.jobs.organizations?.name) : "",
      date: r.ended_at ?? r.created_at,
      status: r.status,
      score: rep?.overall_score ?? null,
      band: rep?.band ?? null,
    };
  });
}

export type LedgerRow = { id: string; date: string; item: string; points: number; amount: string };

/** Points history, newest first, with spends split across buckets merged into one row. */
export async function listLedger(userId: string): Promise<LedgerRow[]> {
  const { data } = await db()
    .from("points_ledger")
    .select("id, delta, bucket, reason, ref_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1000);
  const rows = data ?? [];
  const reviewIds = rows.filter((r) => r.reason === "cv_review" && r.ref_id).map((r) => r.ref_id!) as string[];
  const sessionIds = rows.filter((r) => r.reason === "practice_interview" && r.ref_id).map((r) => r.ref_id!) as string[];
  const payRefs = rows.filter((r) => r.reason === "topup" && r.ref_id).map((r) => r.ref_id!) as string[];
  const refundIds = rows.filter((r) => r.reason === "refund" && r.ref_id).map((r) => r.ref_id!) as string[];

  const uuid = (ids: string[]) => ids.filter((x) => /^[0-9a-f-]{36}$/i.test(x));
  const [reviews, sessions, pays] = await Promise.all([
    uuid([...reviewIds, ...refundIds]).length
      ? db()
          .from("cv_reviews")
          .select("id, jobs(title, source, company_name, organizations(name))")
          .in("id", uuid([...reviewIds, ...refundIds]))
      : Promise.resolve({ data: [] }),
    uuid([...sessionIds, ...refundIds]).length
      ? db()
          .from("interview_sessions")
          .select("id, jobs(title)")
          .in("id", uuid([...sessionIds, ...refundIds]))
      : Promise.resolve({ data: [] }),
    payRefs.length ? db().from("payments").select("reference, amount_cents, currency").in("reference", payRefs) : Promise.resolve({ data: [] }),
  ]);
  const revMap = new Map(
    ((reviews.data ?? []) as unknown as { id: string; jobs: { title: string; source: string; company_name: string | null; organizations: { name: string } | null } | null }[]).map(
      (r) => [r.id, r.jobs],
    ),
  );
  const sesMap = new Map(((sessions.data ?? []) as unknown as { id: string; jobs: { title: string } | null }[]).map((r) => [r.id, r.jobs?.title ?? null]));
  const payMap = new Map(((pays.data ?? []) as { reference: string; amount_cents: number; currency: string }[]).map((p) => [p.reference, p]));

  const out: LedgerRow[] = [];
  const merged = new Map<string, LedgerRow>();
  for (const r of rows) {
    let item = r.reason;
    let amount = r.bucket === "free" ? "Free points" : "Purchased";
    if (r.reason === "cv_review") {
      const j = r.ref_id ? revMap.get(r.ref_id) : null;
      item = j ? `CV review · ${companyName(j, j.organizations?.name) || j.title}` : "CV review";
    } else if (r.reason === "practice_interview") {
      const t = r.ref_id ? sesMap.get(r.ref_id) : null;
      item = t ? `Practice · ${t}` : "Practice interview";
    } else if (r.reason === "topup") {
      item = `${r.delta.toLocaleString("en-US")} pts`;
      const p = r.ref_id ? payMap.get(r.ref_id) : null;
      amount = p ? new Intl.NumberFormat("en-US", { style: "currency", currency: p.currency }).format(p.amount_cents / 100) : "Purchased";
    } else if (r.reason === "monthly_free") {
      item = "Free monthly points";
      amount = "Free";
    } else if (r.reason === "monthly_reset") {
      item = "Unused free points expired";
      amount = "Free";
    } else if (r.reason === "refund") {
      item = r.ref_id && revMap.has(r.ref_id) ? "Refund · CV review" : r.ref_id && sesMap.has(r.ref_id) ? "Refund · Practice" : "Refund";
      amount = "Refund";
    } else if (r.reason === "adjust") {
      item = "Adjustment";
    }
    const key = (r.reason === "cv_review" || r.reason === "practice_interview") && r.ref_id ? `${r.reason}:${r.ref_id}` : `id:${r.id}`;
    const prev = merged.get(key);
    if (prev) {
      prev.points += r.delta;
      if (prev.amount !== amount) prev.amount = "Free + purchased";
      continue;
    }
    const row = { id: String(r.id), date: r.created_at, item, points: r.delta, amount };
    merged.set(key, row);
    out.push(row);
  }
  return out;
}

/** First day of next month (UTC), when free points reset. */
export function nextReset(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}
