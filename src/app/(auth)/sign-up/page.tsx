import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";
import { safeNext } from "@/lib/candidate/format";
import { SignUpForm } from "../AuthForms";

export const metadata = { title: "Create your account" };

export default async function SignUpPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const sp = await searchParams;
  const p = await getProfile();
  if (p) redirect(homeFor(p.role));
  return <SignUpForm next={safeNext(sp.next) ?? ""} />;
}
