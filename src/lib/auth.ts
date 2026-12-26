import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { db, supabaseAuth } from "@/lib/supabase/server";
import { actingProfile } from "@/lib/acting";

export type Role = "candidate" | "employer" | "platform_admin";

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  phone_verified_at: string | null;
  email_verified_at: string | null;
  role: Role;
  headline: string | null;
  location: string | null;
};

export type EmployerContext = {
  profile: Profile;
  org: {
    id: string;
    name: string;
    status: "pending" | "approved" | "rejected" | "info_requested";
    industry: string | null;
    about: string | null;
    plan_id: string | null;
  };
  memberRole: "owner" | "admin" | "recruiter" | "hiring_manager";
};

/** The signed-in user's profile (or the user an MCP call acts as), or null. Cached per request. */
export const getProfile = async (): Promise<Profile | null> => actingProfile() ?? sessionProfile();

const sessionProfile = cache(async (): Promise<Profile | null> => {
  const supa = await supabaseAuth();
  const {
    data: { user },
  } = await supa.auth.getUser();
  if (!user) return null;
  const { data } = await db().from("profiles").select("*").eq("id", user.id).maybeSingle();
  return (data as Profile | null) ?? null;
});

export async function requireUser(next?: string): Promise<Profile> {
  const p = await getProfile();
  if (!p) redirect(`/sign-in${next ? `?next=${encodeURIComponent(next)}` : ""}`);
  return p;
}

export async function requireRole(role: Role | Role[], next?: string): Promise<Profile> {
  const p = await requireUser(next);
  const roles = Array.isArray(role) ? role : [role];
  if (!roles.includes(p.role)) redirect(homeFor(p.role));
  return p;
}

/** Employer member + organisation. Pass approved=true for actions that need an approved org. */
export const getEmployer = cache(async (): Promise<EmployerContext | null> => {
  const profile = await getProfile();
  if (!profile || profile.role !== "employer") return null;
  const { data } = await db()
    .from("org_members")
    .select("role, organizations(id, name, status, industry, about, plan_id)")
    .eq("user_id", profile.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (!data) return null;
  const row = data as unknown as { role: EmployerContext["memberRole"]; organizations: EmployerContext["org"] };
  return { profile, org: row.organizations, memberRole: row.role };
});

export async function requireEmployer(opts: { approved?: boolean } = {}): Promise<EmployerContext> {
  await requireRole("employer");
  const ctx = await getEmployer();
  if (!ctx) redirect("/employer/onboarding");
  if (opts.approved && ctx.org.status !== "approved") redirect("/employer?pending=1");
  return ctx;
}

export const requireAdmin = () => requireRole("platform_admin");

export function homeFor(role: Role): string {
  if (role === "employer") return "/employer";
  if (role === "platform_admin") return "/admin";
  return "/account";
}

/** For route handlers / server actions: throw instead of redirect. */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
