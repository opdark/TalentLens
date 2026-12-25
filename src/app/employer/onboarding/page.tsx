import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getEmployer, requireRole } from "@/lib/auth";
import { Onboarding } from "@/components/employer/SignUp";

export const metadata: Metadata = { title: "Set up your workspace" };

export default async function OnboardingPage() {
  await requireRole("employer", "/employer/onboarding");
  if (await getEmployer()) redirect("/employer");
  return <Onboarding />;
}
