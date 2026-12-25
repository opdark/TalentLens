"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireEmployer, type EmployerContext } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { sendEmail } from "@/lib/email";
import { checkLimit } from "@/lib/employer/limits";
import { SERVER_DOMAINS } from "@/lib/employer/domains";
import type { ActionResult } from "@/lib/employer/format";

const canManage = (ctx: EmployerContext) => ctx.memberRole === "owner" || ctx.memberRole === "admin";
const NOT_ALLOWED = "Only workspace owners and admins can change this.";

const Company = z.object({
  name: z.string().trim().min(2, "Add your company name").max(120),
  industry: z.enum(SERVER_DOMAINS),
  about: z.string().trim().max(1000).default(""),
  website: z.string().trim().max(200).default(""),
  size: z.string().trim().max(40).default(""),
  data_retention_days: z.union([z.literal(90), z.literal(180), z.literal(365)]),
});

export async function saveCompany(input: Omit<z.input<typeof Company>, "industry"> & { industry: string }): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  const p = Company.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the form" };
  if (p.data.website && !/^https?:\/\/\S+\.\S+/.test(p.data.website)) return { ok: false, error: "The website must start with https://" };
  await db()
    .from("organizations")
    .update({ ...p.data, about: p.data.about || null, website: p.data.website || null, size: p.data.size || null })
    .eq("id", ctx.org.id);
  revalidatePath("/employer", "layout");
  return { ok: true, message: "Company saved" };
}

async function orgJobIds(orgId: string) {
  const { data } = await db().from("jobs").select("id").eq("org_id", orgId);
  return (data ?? []).map((j) => j.id);
}

export type CandidateHit = { id: string; name: string; email: string; applications: number };

export async function searchCandidates(q: string): Promise<ActionResult<CandidateHit[]>> {
  const ctx = await requireEmployer();
  if (ctx.org.status !== "approved") return { ok: true, data: [] };
  const ids = await orgJobIds(ctx.org.id);
  if (!ids.length) return { ok: true, data: [] };
  const { data: apps } = await db().from("applications").select("candidate_id").in("job_id", ids).limit(5000);
  const count = new Map<string, number>();
  for (const a of apps ?? []) count.set(a.candidate_id, (count.get(a.candidate_id) ?? 0) + 1);
  const cand = [...count.keys()];
  if (!cand.length) return { ok: true, data: [] };
  const { data: profs } = await db().from("profiles").select("id, full_name, email").in("id", cand);
  const term = q.trim().toLowerCase();
  const hits = (profs ?? [])
    .map((p) => ({ id: p.id, name: p.full_name || p.email.split("@")[0], email: p.email, applications: count.get(p.id) ?? 0 }))
    .filter((p) => !term || p.name.toLowerCase().includes(term) || p.email.toLowerCase().includes(term))
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 20);
  return { ok: true, data: hits };
}

/** Deletes a candidate's applications, interviews and reports for this organisation only. */
export async function deleteCandidateData(candidateId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  if (!z.string().uuid().safeParse(candidateId).success) return { ok: false, error: "Candidate not found" };
  const ids = await orgJobIds(ctx.org.id);
  if (!ids.length) return { ok: false, error: "Candidate not found" };
  const { count } = await db().from("applications").select("id", { count: "exact", head: true }).in("job_id", ids).eq("candidate_id", candidateId);
  const { count: sessCount } = await db().from("interview_sessions").select("id", { count: "exact", head: true }).in("job_id", ids).eq("candidate_id", candidateId);
  if (!count && !sessCount) return { ok: false, error: "Candidate not found" };
  // Sessions cascade to turns, evaluations, reports, shares and proctoring events.
  await db().from("interview_sessions").delete().in("job_id", ids).eq("candidate_id", candidateId);
  // Applications cascade to bookings.
  await db().from("applications").delete().in("job_id", ids).eq("candidate_id", candidateId);
  await db().from("audit_log").insert({ actor_id: ctx.profile.id, action: "employer.candidate_data_deleted", target: candidateId, detail: { org_id: ctx.org.id } });
  revalidatePath("/employer");
  return { ok: true, message: "Candidate data deleted" };
}

const Invite = z.object({ email: z.string().trim().toLowerCase().email("Enter a valid email"), role: z.enum(["admin", "recruiter", "hiring_manager"]) });

export async function inviteMember(input: z.input<typeof Invite>): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  const p = Invite.safeParse(input);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Check the form" };
  const { data: existing } = await db().from("profiles").select("id").eq("email", p.data.email).maybeSingle();
  if (existing) {
    const { data: m } = await db().from("org_members").select("user_id").eq("org_id", ctx.org.id).eq("user_id", existing.id).maybeSingle();
    if (m) return { ok: false, error: "They are already on your team" };
  }
  const { count: pending } = await db().from("org_invites").select("id", { count: "exact", head: true }).eq("org_id", ctx.org.id).is("accepted_at", null).gt("expires_at", new Date().toISOString());
  const over = await checkLimit(ctx.org.id, "seats", 1 + (pending ?? 0));
  if (over) return { ok: false, error: over, upgrade: true };
  const { data: inv, error } = await db().from("org_invites").insert({ org_id: ctx.org.id, email: p.data.email, role: p.data.role }).select("token").single();
  if (error || !inv) return { ok: false, error: "Could not create the invite. Please try again." };
  const link = `${env.appUrl}/invite/${inv.token}`;
  await sendEmail({
    to: p.data.email,
    subject: `${ctx.profile.full_name || "A colleague"} invited you to ${ctx.org.name} on TalentLens`,
    text: [`Hi,`, "", `${ctx.profile.full_name || "A colleague"} invited you to join ${ctx.org.name} on TalentLens to help with hiring.`, "", `Accept the invite: ${link}`, "", "The link works for 14 days.", "", "TalentLens"].join("\n"),
  });
  revalidatePath("/employer/settings");
  return { ok: true, message: "Invite sent" };
}

export async function cancelInvite(inviteId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  if (!z.string().uuid().safeParse(inviteId).success) return { ok: false, error: "Invite not found" };
  await db().from("org_invites").delete().eq("id", inviteId).eq("org_id", ctx.org.id).is("accepted_at", null);
  revalidatePath("/employer/settings");
  return { ok: true, message: "Invite cancelled" };
}

export async function removeMember(userId: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  if (!z.string().uuid().safeParse(userId).success) return { ok: false, error: "Member not found" };
  if (userId === ctx.profile.id) return { ok: false, error: "You can't remove yourself" };
  const { data: m } = await db().from("org_members").select("role").eq("org_id", ctx.org.id).eq("user_id", userId).maybeSingle();
  if (!m) return { ok: false, error: "Member not found" };
  if (m.role === "owner" && ctx.memberRole !== "owner") return { ok: false, error: "Only an owner can remove another owner" };
  await db().from("org_members").delete().eq("org_id", ctx.org.id).eq("user_id", userId);
  revalidatePath("/employer/settings");
  return { ok: true, message: "Member removed" };
}

export async function setMemberRole(userId: string, role: "admin" | "recruiter" | "hiring_manager"): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  if (!z.string().uuid().safeParse(userId).success || !["admin", "recruiter", "hiring_manager"].includes(role)) return { ok: false, error: "Member not found" };
  const { data: m } = await db().from("org_members").select("role").eq("org_id", ctx.org.id).eq("user_id", userId).maybeSingle();
  if (!m) return { ok: false, error: "Member not found" };
  if (m.role === "owner") return { ok: false, error: "The owner's role can't be changed" };
  await db().from("org_members").update({ role }).eq("org_id", ctx.org.id).eq("user_id", userId);
  revalidatePath("/employer/settings");
  return { ok: true, message: "Role changed" };
}

const Defaults = z.object({
  tone: z.enum(["friendly", "neutral", "formal"]),
  turn_length: z.enum(["short", "standard"]),
  practice: z.boolean(),
  level: z.enum(["foundation", "intermediate", "advanced", "expert"]),
});

export async function saveInterviewDefaults(input: z.input<typeof Defaults>): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  const p = Defaults.safeParse(input);
  if (!p.success) return { ok: false, error: "Check the form" };
  await db().from("organizations").update({ defaults: p.data }).eq("id", ctx.org.id);
  revalidatePath("/employer/settings");
  return { ok: true, message: "Interview defaults saved" };
}

export async function connectCalcom(bookingUrl: string): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  const u = z.string().trim().url().safeParse(bookingUrl);
  if (!u.success || !/^https:\/\//i.test(u.data)) return { ok: false, error: "Paste your booking page link, starting with https://" };
  await db()
    .from("org_connections")
    .upsert({ org_id: ctx.org.id, kind: "calendar", provider: "calcom", account_email: null, secret_ciphertext: null, config: { booking_url: u.data }, connected_at: new Date().toISOString() }, { onConflict: "org_id,kind" });
  revalidatePath("/employer/settings");
  return { ok: true, message: "Cal.com connected" };
}

export async function disconnectAccount(kind: "calendar" | "google"): Promise<ActionResult> {
  const ctx = await requireEmployer();
  if (!canManage(ctx)) return { ok: false, error: NOT_ALLOWED };
  if (kind !== "calendar" && kind !== "google") return { ok: false, error: "Not found" };
  await db().from("org_connections").delete().eq("org_id", ctx.org.id).eq("kind", kind);
  revalidatePath("/employer/settings");
  return { ok: true, message: kind === "calendar" ? "Calendar disconnected" : "Google account disconnected" };
}
