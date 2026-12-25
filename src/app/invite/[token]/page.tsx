import type { Metadata } from "next";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { InviteAccept } from "@/components/employer/InviteAccept";

export const metadata: Metadata = { title: "Join your team" };

function isOpen(inv: { accepted_at: string | null; expires_at: string }) {
  return !inv.accepted_at && new Date(inv.expires_at).getTime() > Date.now();
}

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valid = /^[a-f0-9]{16,96}$/i.test(token);
  const { data: inv } = valid ? await db().from("org_invites").select("email, role, expires_at, accepted_at, pre_approved, org_id").eq("token", token).maybeSingle() : { data: null };
  const live = inv && isOpen(inv);
  const { data: org } = live ? await db().from("organizations").select("name").eq("id", inv.org_id).maybeSingle() : { data: null };
  const profile = await getProfile();
  return (
    <InviteAccept
      token={token}
      invite={live && inv ? { email: inv.email, role: inv.role, org: org?.name ?? "your team", preApproved: inv.pre_approved } : null}
      signedInAs={profile ? profile.email : null}
    />
  );
}
