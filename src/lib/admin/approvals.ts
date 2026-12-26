import "server-only";
import { db } from "@/lib/supabase/server";

export type OrgStatus = "pending" | "approved" | "rejected" | "info_requested";

export type Check = { key: string; label: string; ok: boolean; note?: string };

export type OrgRow = {
  id: string;
  name: string;
  industry: string | null;
  website: string | null;
  country: string | null;
  size: string | null;
  registration_no: string | null;
  status: OrgStatus;
  source: "self_serve" | "demo";
  created_at: string;
  approved_at: string | null;
  reject_reason: string | null;
  info_request: string | null;
  plan: string | null;
  owner: { name: string; email: string; phone: string | null; role: string } | null;
  checks: Check[];
  passed: number;
  note: string;
};

export type LeadRow = {
  id: string;
  name: string;
  email: string;
  company: string;
  company_size: string | null;
  job_title: string | null;
  phone: string | null;
  preferred_at: string | null;
  notes: string | null;
  status: "new" | "booked" | "done" | "converted" | "lost";
  org_id: string | null;
  created_at: string;
};

const FREE_MAIL = new Set(["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "aol.com", "proton.me", "protonmail.com", "live.com", "ymail.com", "mail.com"]);

export function hostOf(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(url) ? url : `https://${url}`);
    return u.hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** Email domain matches the website when one is a suffix of the other (mail.acme.com ~ acme.com). */
export function domainMatches(email: string | undefined, website: string | null): { ok: boolean; note: string } {
  const domain = email?.split("@")[1]?.toLowerCase();
  const host = hostOf(website);
  if (!domain) return { ok: false, note: "No applicant email" };
  if (FREE_MAIL.has(domain)) return { ok: false, note: `${domain} is a personal email provider` };
  if (!host) return { ok: false, note: "No website given" };
  const ok = domain === host || domain.endsWith("." + host) || host.endsWith("." + domain);
  return { ok, note: `${domain} vs ${host}` };
}

export async function loadApprovals(): Promise<{ orgs: OrgRow[]; leads: LeadRow[]; plans: { id: string; name: string; slug: string }[] }> {
  const sb = db();
  const [{ data: orgs }, { data: leads }, { data: plans }] = await Promise.all([
    sb
      .from("organizations")
      .select("id, name, industry, website, country, size, registration_no, status, source, created_at, approved_at, reject_reason, info_request, plan_id")
      .eq("is_system", false)
      .order("created_at", { ascending: false }),
    sb.from("demo_leads").select("*").order("created_at", { ascending: false }),
    sb.from("plans").select("id, name, slug, status").order("sort"),
  ]);
  const list = orgs ?? [];
  const ids = list.map((o) => o.id);
  const [{ data: members }, { data: notes }] = await Promise.all([
    ids.length
      ? sb.from("org_members").select("org_id, role, created_at, profiles(full_name, email, phone, headline)").in("org_id", ids).order("created_at")
      : Promise.resolve({ data: [] as never[] }),
    ids.length
      ? sb.from("audit_log").select("target, detail, created_at").eq("action", "org.note").in("target", ids).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] as never[] }),
  ]);

  type M = { org_id: string; role: string; profiles: { full_name: string | null; email: string; phone: string | null; headline: string | null } | null };
  const ownerOf = new Map<string, M>();
  for (const m of (members ?? []) as unknown as M[]) {
    const cur = ownerOf.get(m.org_id);
    if (!cur || (cur.role !== "owner" && m.role === "owner")) ownerOf.set(m.org_id, m);
  }
  const noteOf = new Map<string, string>();
  for (const n of (notes ?? []) as { target: string; detail: { note?: string } }[]) if (!noteOf.has(n.target)) noteOf.set(n.target, n.detail?.note ?? "");

  const planName = new Map((plans ?? []).map((p) => [p.id, p.name]));
  const nameKey = (s: string) => s.trim().toLowerCase();

  const rows: OrgRow[] = list.map((o) => {
    const m = ownerOf.get(o.id);
    const owner = m?.profiles
      ? { name: m.profiles.full_name || m.profiles.email, email: m.profiles.email, phone: m.profiles.phone, role: m.profiles.headline || (m.role === "owner" ? "Owner" : m.role) }
      : null;
    const dm = domainMatches(owner?.email, o.website);
    const host = hostOf(o.website);
    const dupe = list.find((x) => x.id !== o.id && (nameKey(x.name) === nameKey(o.name) || (host && hostOf(x.website) === host)));
    const checks: Check[] = [
      { key: "domain", label: "Work email domain matches website", ok: dm.ok, note: dm.note },
      { key: "reg", label: "Registration number provided", ok: !!o.registration_no?.trim(), note: "Missing from the form" },
      { key: "dupe", label: "Not a duplicate workspace", ok: !dupe, note: dupe ? `Same as ${dupe.name}` : undefined },
    ];
    return {
      ...o,
      status: o.status as OrgStatus,
      source: o.source as OrgRow["source"],
      plan: o.plan_id ? (planName.get(o.plan_id) ?? null) : null,
      owner,
      checks,
      passed: checks.filter((c) => c.ok).length,
      note: noteOf.get(o.id) ?? "",
    };
  });

  return {
    orgs: rows,
    leads: (leads ?? []) as LeadRow[],
    plans: (plans ?? []).filter((p) => p.status === "live" && p.slug !== "trial").map(({ id, name, slug }) => ({ id, name, slug })),
  };
}
