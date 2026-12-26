import { getProfile, homeFor } from "@/lib/auth";
import { initials } from "@/lib/candidate/format";
import { getBalance } from "@/lib/points";
import { HeaderBar, type HeaderUser } from "./HeaderBar";

/** Public header: logo, nav, theme toggle, sign in or account menu, Post a job. */
export async function SiteHeader() {
  const p = await getProfile();
  const user: HeaderUser = p
    ? { name: p.full_name || p.email, email: p.email, initials: initials(p.full_name || p.email), home: homeFor(p.role), role: p.role, points: p.role === "candidate" ? (await getBalance(p.id)).balance : undefined }
    : null;
  return <HeaderBar user={user} />;
}
