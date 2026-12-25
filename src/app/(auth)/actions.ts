"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { supabaseAuth, db } from "@/lib/supabase/server";
import { homeFor, type Role } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/candidate/format";

export type AuthState = { ok: boolean; error?: string; notice?: string; email?: string } | null;

const SignIn = z.object({ email: z.string().trim().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export async function signInAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const parsed = SignIn.safeParse({ email: fd.get("email"), password: fd.get("password") });
  const email = String(fd.get("email") ?? "");
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, email };
  const supa = await supabaseAuth();
  const { data, error } = await supa.auth.signInWithPassword(parsed.data);
  if (error || !data.user) return { ok: false, error: "Wrong email or password", email };
  const { data: prof } = await db().from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  const next = safeNext(String(fd.get("next") ?? ""));
  redirect(next ?? homeFor((prof?.role as Role) ?? "candidate"));
}

export async function magicLinkAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") ?? "").trim();
  if (!z.string().email().safeParse(email).success) return { ok: false, error: "Enter a valid email", email };
  const next = safeNext(String(fd.get("next") ?? "")) ?? "";
  const supa = await supabaseAuth();
  const { error } = await supa.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${env.appUrl}/auth/callback${next ? `?next=${encodeURIComponent(next)}` : ""}` },
  });
  // Same message whether or not the account exists, so emails can't be probed.
  if (error && /rate|seconds|too many/i.test(error.message)) return { ok: false, error: "Please wait a minute before asking for another link.", email };
  return { ok: true, notice: "If that email has an account, a sign-in link is on its way. It works once.", email };
}

const SignUp = z.object({
  name: z.string().trim().min(2, "Enter your full name").max(100),
  email: z.string().trim().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(72),
});

export async function signUpAction(_: AuthState, fd: FormData): Promise<AuthState> {
  const email = String(fd.get("email") ?? "");
  const parsed = SignUp.safeParse({ name: fd.get("name"), email: fd.get("email"), password: fd.get("password") });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0].message, email };
  const supa = await supabaseAuth();
  const { data, error } = await supa.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: { data: { full_name: parsed.data.name, role: "candidate" }, emailRedirectTo: `${env.appUrl}/auth/callback?next=/account` },
  });
  if (error) {
    if (/already|registered|exists/i.test(error.message)) return { ok: false, error: "An account with this email already exists. Sign in instead.", email };
    if (/password/i.test(error.message)) return { ok: false, error: "Choose a stronger password.", email };
    return { ok: false, error: "We couldn't create your account. Try again.", email };
  }
  // Supabase returns a user with no identities when the email is already taken (no enumeration).
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return { ok: false, error: "An account with this email already exists. Sign in instead.", email };
  }
  if (!data.session) return { ok: true, notice: "Check your email to confirm your account, then sign in.", email };
  redirect("/account");
}
