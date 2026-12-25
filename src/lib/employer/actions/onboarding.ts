"use server";
import { z } from "zod";
import { getProfile } from "@/lib/auth";
import { db, supabaseAuth } from "@/lib/supabase/server";
import { env } from "@/lib/env";
import { SERVER_DOMAINS } from "@/lib/employer/domains";
import type { ActionResult } from "@/lib/employer/format";

const Company = z.object({
  company: z.string().trim().min(2, "Add your company name").max(120),
  industry: z.enum(SERVER_DOMAINS, { message: "Pick your industry" }),
  size: z.string().trim().min(1, "Pick a company size").max(40),
  country: z.string().trim().min(2, "Pick a country").max(60),
  registration_no: z.string().trim().max(60).optional().default(""),
  about: z.string().trim().min(10, "Tell us what your business does, in a sentence or two").max(1000),
  website: z.string().trim().max(200).optional().default(""),
});
export type CompanyInput = Omit<z.input<typeof Company>, "industry"> & { industry: string };

const Account = z.object({
  full_name: z.string().trim().min(2, "Add your full name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid work email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});
export type AccountInput = z.input<typeof Account>;

async function createOrg(userId: string, c: z.output<typeof Company>) {
  const { data: trial } = await db().from("plans").select("id").eq("slug", "trial").maybeSingle();
  const { data: org, error } = await db()
    .from("organizations")
    .insert({
      name: c.company,
      industry: c.industry,
      size: c.size,
      country: c.country,
      registration_no: c.registration_no || null,
      about: c.about,
      website: c.website || null,
      status: "pending",
      source: "self_serve",
      plan_id: trial?.id ?? null,
      trial_ends_at: new Date(Date.now() + 14 * 86400000).toISOString(),
      created_by: userId,
    })
    .select("id")
    .single();
  if (error || !org) throw new Error("org");
  await db().from("org_members").insert({ org_id: org.id, user_id: userId, role: "owner" });
  return org.id;
}

/** Public sign-up: employer account + organisation (pending approval, trial plan) + owner membership. */
export async function signUpEmployer(account: AccountInput, company: CompanyInput): Promise<ActionResult<{ signedIn: boolean }>> {
  const a = Account.safeParse(account);
  if (!a.success) return { ok: false, error: a.error.issues[0]?.message ?? "Check your account details" };
  const c = Company.safeParse(company);
  if (!c.success) return { ok: false, error: c.error.issues[0]?.message ?? "Check your company details" };
  if (c.data.website && !/^https?:\/\/\S+\.\S+/.test(c.data.website)) return { ok: false, error: "The website must start with https://" };
  const { data: exists } = await db().from("profiles").select("id").eq("email", a.data.email).maybeSingle();
  if (exists) return { ok: false, error: "An account with this email already exists. Sign in instead." };

  const supa = await supabaseAuth();
  const { data, error } = await supa.auth.signUp({
    email: a.data.email,
    password: a.data.password,
    options: { data: { full_name: a.data.full_name, role: "employer" }, emailRedirectTo: `${env.appUrl}/auth/callback?next=/employer` },
  });
  if (error || !data.user) return { ok: false, error: error?.message?.includes("registered") ? "An account with this email already exists. Sign in instead." : "Could not create your account. Please try again." };
  if (data.user.identities && data.user.identities.length === 0) return { ok: false, error: "An account with this email already exists. Sign in instead." };
  // The new-user trigger creates the profile with role employer; make sure it is there.
  await db().from("profiles").upsert({ id: data.user.id, email: a.data.email, full_name: a.data.full_name, role: "employer" }, { onConflict: "id" });
  try {
    await createOrg(data.user.id, c.data);
  } catch {
    return { ok: false, error: "Your account was created, but we could not save your company. Sign in to finish setting up." };
  }
  return { ok: true, data: { signedIn: !!data.session } };
}

/** Onboarding: an employer user who has no organisation yet. */
export async function createWorkspace(company: CompanyInput): Promise<ActionResult> {
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Sign in first" };
  if (profile.role !== "employer") return { ok: false, error: "This page is for employer accounts" };
  const { data: m } = await db().from("org_members").select("org_id").eq("user_id", profile.id).limit(1).maybeSingle();
  if (m) return { ok: true };
  const c = Company.safeParse(company);
  if (!c.success) return { ok: false, error: c.error.issues[0]?.message ?? "Check your company details" };
  try {
    await createOrg(profile.id, c.data);
  } catch {
    return { ok: false, error: "Could not save your company. Please try again." };
  }
  return { ok: true };
}

async function loadInvite(token: string) {
  if (!/^[a-f0-9]{16,96}$/i.test(token)) return null;
  const { data } = await db().from("org_invites").select("*").eq("token", token).maybeSingle();
  if (!data || data.accepted_at || new Date(data.expires_at).getTime() < Date.now()) return null;
  return data;
}

async function joinOrg(inv: NonNullable<Awaited<ReturnType<typeof loadInvite>>>, userId: string) {
  await db().from("org_members").upsert({ org_id: inv.org_id, user_id: userId, role: inv.role }, { onConflict: "org_id,user_id" });
  await db().from("org_invites").update({ accepted_at: new Date().toISOString() }).eq("id", inv.id);
  if (inv.pre_approved) {
    const { data: org } = await db().from("organizations").select("status, created_by").eq("id", inv.org_id).single();
    const patch: { status?: "approved"; approved_at?: string; created_by?: string } = {};
    if (org && org.status !== "approved") Object.assign(patch, { status: "approved", approved_at: new Date().toISOString() });
    if (org && !org.created_by) patch.created_by = userId;
    if (Object.keys(patch).length) await db().from("organizations").update(patch).eq("id", inv.org_id);
  }
}

/** Accept an invite as the signed-in user (their email must match the invite). */
export async function acceptInvite(token: string): Promise<ActionResult> {
  const inv = await loadInvite(token);
  if (!inv) return { ok: false, error: "This invite has expired or was already used" };
  const profile = await getProfile();
  if (!profile) return { ok: false, error: "Sign in first" };
  if (profile.email.toLowerCase() !== inv.email.toLowerCase()) return { ok: false, error: `This invite is for ${inv.email}. Sign in with that email.` };
  if (profile.role === "platform_admin") return { ok: false, error: "Platform admin accounts can't join a workspace" };
  if (profile.role !== "employer") await db().from("profiles").update({ role: "employer" }).eq("id", profile.id);
  await joinOrg(inv, profile.id);
  return { ok: true };
}

/** Accept an invite by creating a new account for the invited email. */
export async function acceptInviteWithAccount(token: string, input: { full_name: string; password: string }): Promise<ActionResult> {
  const inv = await loadInvite(token);
  if (!inv) return { ok: false, error: "This invite has expired or was already used" };
  const a = Account.safeParse({ ...input, email: inv.email });
  if (!a.success) return { ok: false, error: a.error.issues[0]?.message ?? "Check the form" };
  const { data: exists } = await db().from("profiles").select("id").eq("email", a.data.email).maybeSingle();
  if (exists) return { ok: false, error: "You already have an account. Sign in to accept the invite." };
  const supa = await supabaseAuth();
  const { data, error } = await supa.auth.signUp({ email: a.data.email, password: a.data.password, options: { data: { full_name: a.data.full_name, role: "employer" } } });
  if (error || !data.user) return { ok: false, error: "Could not create your account. Please try again." };
  await db().from("profiles").upsert({ id: data.user.id, email: a.data.email, full_name: a.data.full_name, role: "employer", email_verified_at: new Date().toISOString() }, { onConflict: "id" });
  await joinOrg(inv, data.user.id);
  return { ok: true };
}
