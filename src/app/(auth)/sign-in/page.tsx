import { redirect } from "next/navigation";
import { getProfile, homeFor } from "@/lib/auth";
import { safeNext } from "@/lib/candidate/format";
import { SignInForm, type DemoLogins } from "../AuthForms";

// Local development only: `next build` sets NODE_ENV=production, so Vercel never shows or ships these.
const demoLogins: DemoLogins | null =
  process.env.NODE_ENV === "development"
    ? {
        password: "TalentLens!2026",
        accounts: [
          ["Candidate", "emily@candidate.example"],
          ["Employer", "hiring@northwind.example"],
          ["Admin", "admin@talentlens.example"],
        ],
      }
    : null;

export const metadata = { title: "Sign in" };

export default async function SignInPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const sp = await searchParams;
  const next = safeNext(sp.next) ?? "";
  const p = await getProfile();
  if (p) redirect(next || homeFor(p.role));
  const err = sp.error === "link" ? "That sign-in link has expired or was already used. Ask for a new one." : undefined;
  return <SignInForm next={next} demoLogins={demoLogins} initialError={err} />;
}
