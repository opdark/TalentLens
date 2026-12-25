"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/email";
import { emit } from "@/lib/automation";
import { env } from "@/lib/env";
import { audit, firstError, type ActionResult } from "@/lib/admin/common";
import { hostOf } from "@/lib/admin/approvals";
import { REJECT_REASONS } from "@/lib/admin/constants";

const id = z.string().uuid();

async function loadOrg(orgId: string) {
  const { data: org } = await db().from("organizations").select("id, name, status, plan_id").eq("id", orgId).maybeSingle();
  if (!org) return null;
  const { data: m } = await db()
    .from("org_members")
    .select("role, profiles(full_name, email)")
    .eq("org_id", orgId)
    .order("created_at")
    .limit(5);
  const members = (m ?? []) as unknown as { role: string; profiles: { full_name: string | null; email: string } | null }[];
  const owner = (members.find((x) => x.role === "owner") ?? members[0])?.profiles ?? null;
  return { org, owner };
}

const greet = (name: string | null | undefined) => `Hi ${name?.split(" ")[0] || "there"},`;

export async function approveOrg(orgId: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!id.safeParse(orgId).success) return { ok: false, error: "Unknown employer." };
  const found = await loadOrg(orgId);
  if (!found) return { ok: false, error: "Employer not found." };
  const { org, owner } = found;
  if (org.status === "approved") return { ok: false, error: "Already approved." };

  const now = new Date();
  const patch: {
    status: "approved";
    approved_by: string;
    approved_at: string;
    reject_reason: null;
    info_request: null;
    plan_id?: string;
    trial_ends_at?: string;
  } = { status: "approved", approved_by: admin.id, approved_at: now.toISOString(), reject_reason: null, info_request: null };
  if (!org.plan_id) {
    const { data: trial } = await db().from("plans").select("id").eq("slug", "trial").maybeSingle();
    if (trial) {
      patch.plan_id = trial.id;
      patch.trial_ends_at = new Date(now.getTime() + 14 * 86400000).toISOString();
    }
  }
  const { error } = await db().from("organizations").update(patch).eq("id", orgId);
  if (error) return { ok: false, error: "Could not approve. Try again." };

  if (owner?.email) {
    await sendEmail({
      to: owner.email,
      subject: `${org.name} is approved on TalentLens`,
      text: `${greet(owner.full_name)}\n\nGood news: ${org.name} is approved. You can now publish jobs and see candidates.\n\nSign in to get started: ${env.appUrl}/employer\n\nThe TalentLens team`,
    }).catch(() => null);
  }
  await emit("employer.approved", { orgId, name: org.name, ownerEmail: owner?.email ?? null }, { orgId });
  await audit(admin.id, "org.approve", orgId, { name: org.name, plan_id: patch.plan_id ?? org.plan_id });
  revalidatePath("/admin");
  return { ok: true, message: `${org.name} approved` };
}

const rejectSchema = z.object({ orgId: id, reason: z.enum(REJECT_REASONS, { message: "Choose a reason." }), note: z.string().max(1000).optional() });

export async function rejectOrg(input: z.input<typeof rejectSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = rejectSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const found = await loadOrg(p.data.orgId);
  if (!found) return { ok: false, error: "Employer not found." };
  const { org, owner } = found;
  const note = p.data.note?.trim();
  const reason = note ? `${p.data.reason}: ${note}` : p.data.reason;
  const { error } = await db().from("organizations").update({ status: "rejected", reject_reason: reason }).eq("id", org.id);
  if (error) return { ok: false, error: "Could not reject. Try again." };
  if (owner?.email) {
    await sendEmail({
      to: owner.email,
      subject: `About your TalentLens application for ${org.name}`,
      text: `${greet(owner.full_name)}\n\nThank you for applying. We could not approve ${org.name} this time.\n\nReason: ${p.data.reason}${note ? `\n\n${note}` : ""}\n\nIf you think this is a mistake, reply to this email.\n\nThe TalentLens team`,
    }).catch(() => null);
  }
  await audit(admin.id, "org.reject", org.id, { reason: p.data.reason, note });
  revalidatePath("/admin");
  return { ok: true, message: `${org.name} rejected` };
}

const infoSchema = z.object({ orgId: id, message: z.string().trim().min(3, "Write a message first.").max(2000) });

export async function requestInfo(input: z.input<typeof infoSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = infoSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const found = await loadOrg(p.data.orgId);
  if (!found) return { ok: false, error: "Employer not found." };
  const { org, owner } = found;
  const { error } = await db().from("organizations").update({ status: "info_requested", info_request: p.data.message }).eq("id", org.id);
  if (error) return { ok: false, error: "Could not send. Try again." };
  if (owner?.email) {
    await sendEmail({
      to: owner.email,
      subject: `We need a little more about ${org.name}`,
      text: `${greet(owner.full_name)}\n\nThanks for applying to TalentLens. Before we can approve ${org.name}, we need a little more information:\n\n${p.data.message}\n\nUpdate your details here: ${env.appUrl}/employer/onboarding\n\nThe TalentLens team`,
    }).catch(() => null);
  }
  await audit(admin.id, "org.request_info", org.id, { message: p.data.message });
  revalidatePath("/admin");
  return { ok: true, message: `Request sent to ${owner?.full_name || owner?.email || org.name}` };
}

export async function saveOrgNote(orgId: string, note: string): Promise<ActionResult> {
  const admin = await requireAdmin();
  if (!id.safeParse(orgId).success) return { ok: false, error: "Unknown employer." };
  await audit(admin.id, "org.note", orgId, { note: note.slice(0, 2000) });
  return { ok: true, message: "Note saved" };
}

/** Light check: does the company website answer within 4 s? */
export async function checkWebsite(orgId: string): Promise<{ ok: boolean; note: string }> {
  await requireAdmin();
  if (!id.safeParse(orgId).success) return { ok: false, note: "Unknown employer" };
  const { data } = await db().from("organizations").select("website").eq("id", orgId).maybeSingle();
  const host = hostOf(data?.website);
  if (!host) return { ok: false, note: "No website given" };
  try {
    const res = await fetch(`https://${host}`, { method: "GET", redirect: "follow", signal: AbortSignal.timeout(4000), cache: "no-store" });
    return res.status < 500 ? { ok: true, note: host } : { ok: false, note: `${host} answered ${res.status}` };
  } catch {
    return { ok: false, note: `${host} did not answer` };
  }
}

/* ---------- Demo leads ---------- */

const leadStatus = z.object({ leadId: id, status: z.enum(["new", "booked", "done", "lost"]) });

export async function setLeadStatus(input: z.input<typeof leadStatus>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = leadStatus.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const { data: lead } = await db().from("demo_leads").select("status").eq("id", p.data.leadId).maybeSingle();
  if (!lead) return { ok: false, error: "Lead not found." };
  if (lead.status === "converted") return { ok: false, error: "This lead already has a workspace." };
  const { error } = await db().from("demo_leads").update({ status: p.data.status }).eq("id", p.data.leadId);
  if (error) return { ok: false, error: "Could not update. Try again." };
  await audit(admin.id, "lead.status", p.data.leadId, { status: p.data.status });
  revalidatePath("/admin");
  return { ok: true, message: p.data.status === "done" ? "Marked demo done" : "Lead updated" };
}

const wsSchema = z.object({
  leadId: id,
  company: z.string().trim().min(2, "Enter the company name.").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid admin email."),
  planId: id,
  trialEndsAt: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), "Enter a valid date."),
});

export async function createWorkspace(input: z.input<typeof wsSchema>): Promise<ActionResult> {
  const admin = await requireAdmin();
  const p = wsSchema.safeParse(input);
  if (!p.success) return { ok: false, error: firstError(p.error) };
  const sb = db();
  const { data: lead } = await sb.from("demo_leads").select("*").eq("id", p.data.leadId).maybeSingle();
  if (!lead) return { ok: false, error: "Lead not found." };
  if (lead.status === "converted") return { ok: false, error: "This lead already has a workspace." };
  const { data: plan } = await sb.from("plans").select("id, name").eq("id", p.data.planId).maybeSingle();
  if (!plan) return { ok: false, error: "Choose a plan." };

  const now = new Date().toISOString();
  const { data: org, error } = await sb
    .from("organizations")
    .insert({
      name: p.data.company,
      size: lead.company_size,
      status: "approved",
      source: "demo",
      plan_id: plan.id,
      approved_by: admin.id,
      approved_at: now,
      created_by: admin.id,
      trial_ends_at: p.data.trialEndsAt ? new Date(p.data.trialEndsAt + "T23:59:59Z").toISOString() : null,
    })
    .select("id")
    .single();
  if (error || !org) return { ok: false, error: "Could not create the workspace. Try again." };

  const { data: invite, error: invErr } = await sb
    .from("org_invites")
    .insert({ org_id: org.id, email: p.data.email, role: "owner", pre_approved: true })
    .select("token")
    .single();
  if (invErr || !invite) {
    await sb.from("organizations").delete().eq("id", org.id);
    return { ok: false, error: "Could not create the invite. Try again." };
  }

  await sb.from("demo_leads").update({ status: "converted", org_id: org.id }).eq("id", lead.id);
  const link = `${env.appUrl}/invite/${invite.token}`;
  await sendEmail({
    to: p.data.email,
    subject: `Your ${p.data.company} workspace on TalentLens is ready`,
    text: `${greet(lead.name)}\n\nThanks for the demo. Your ${p.data.company} workspace is ready on the ${plan.name} plan.\n\nAccept your invite to get started:\n${link}\n\nThis link works for 14 days.\n\nThe TalentLens team`,
  }).catch(() => null);
  await audit(admin.id, "lead.convert", lead.id, { org_id: org.id, plan_id: plan.id, email: p.data.email });
  revalidatePath("/admin");
  return { ok: true, message: `Workspace created. Invite sent to ${p.data.email}` };
}
