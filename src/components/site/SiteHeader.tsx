import { getProfile, homeFor } from "@/lib/auth";
import { initials } from "@/lib/candidate/format";
import { HeaderBar, type HeaderUser } from "./HeaderBar";

/** Public header: logo, nav, theme toggle, sign in or account menu, Post a job. */
export async function SiteHeader() {
  const p = await getProfile();
  const user: HeaderUser = p
    ? { name: p.full_name || p.email, email: p.email, initials: initials(p.full_name || p.email), home: homeFor(p.role), role: p.role }
    : null;
  return <HeaderBar user={user} />;
}
