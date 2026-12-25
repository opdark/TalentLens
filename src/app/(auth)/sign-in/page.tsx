import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";
import { env } from "@/lib/env";
import { safeNext } from "@/lib/candidate/format";
import { SignInForm } from "../AuthForms";

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next) ?? "";
  const p = await getProfile();
  if (p) redirect(next || homeFor(p.role));
  const err = sp.error === "link" ? "That sign-in link has expired or was already used. Ask for a new one." : undefined;
  return <SignInForm next={next} showDemo={env.allowMocks || process.env.NEXT_PUBLIC_DEMO_LOGINS === "true"} initialError={err} />;
}
