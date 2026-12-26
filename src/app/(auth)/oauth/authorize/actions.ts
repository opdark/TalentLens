"use server";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { canWrite } from "@/lib/mcp/tools";
import { checkAuthorize, issueCode, redirectWith } from "@/lib/oauth/server";

/** The user's answer on the consent page. Re-checks the whole request; the code is bound to it. */
export async function decide(query: string, allow: boolean, allowChanges: boolean) {
  const q = Object.fromEntries(new URLSearchParams(query)) as Record<string, string>;
  const r = await checkAuthorize(q);
  const p = await getProfile();
  if (!p) redirect(`/sign-in?next=${encodeURIComponent(`/oauth/authorize?${query}`)}`);
  if (!allow) redirect(redirectWith(r.redirect_uri, { error: "access_denied", error_description: "The user declined.", state: r.state }));
  const scope = allowChanges && canWrite(p.role) ? "read write" : "read";
  const code = await issueCode(r, p.id, scope);
  redirect(redirectWith(r.redirect_uri, { code, state: r.state }));
}
