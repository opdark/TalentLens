import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getEmployer, getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { EmployerSignUp } from "@/components/employer/SignUp";

export const metadata: Metadata = { title: "Employer sign-up" };

export default async function EmployerSignUpPage() {
  const profile = await getProfile();
  if (profile?.role === "employer") {
    const ctx = await getEmployer();
    if (!ctx) redirect("/employer/onboarding");
    if (ctx.org.status === "approved") redirect("/employer");
    // Submitted: show where the review stands.
    const { data: org } = await db().from("organizations").select("created_at, reject_reason, info_request").eq("id", ctx.org.id).single();
    return (
      <EmployerSignUp
        submitted={{ company: ctx.org.name, status: ctx.org.status, submittedAt: org?.created_at ?? new Date().toISOString(), rejectReason: org?.reject_reason ?? null, infoRequest: org?.info_request ?? null }}
      />
    );
  }
  return <EmployerSignUp />;
}
