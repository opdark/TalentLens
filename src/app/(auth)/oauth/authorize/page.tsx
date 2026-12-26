import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { canWrite } from "@/lib/mcp/tools";
import { checkAuthorize, OAuthError, redirectWith } from "@/lib/oauth/server";
import { Consent } from "./Consent";

export const metadata = { title: "Connect an app" };
export const dynamic = "force-dynamic";

const READS = {
  employer: "Your jobs, candidates, interview reports and hiring numbers",
  candidate: "Your applications, practice interviews, feedback and points",
  platform_admin: "Users, companies, interviews and AI spend",
} as const;
const WRITES = {
  employer: "Shortlist, reject or hire candidates, and create, publish or close jobs",
  candidate: "",
  platform_admin: "Approve or reject companies, or ask them for details",
} as const;

export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const q = Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Record<string, string | undefined>;
  const query = new URLSearchParams(Object.entries(q).filter((e): e is [string, string] => typeof e[1] === "string")).toString();
  let req;
  try {
    req = await checkAuthorize(q);
  } catch (e) {
    const err = e as OAuthError & { redirect_uri?: string; state?: string | null };
    if (err instanceof OAuthError && err.redirect_uri) redirect(redirectWith(err.redirect_uri, { error: err.code, error_description: err.message, state: err.state }));
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h1 className="tl-h1">Can&apos;t connect</h1>
        <p style={{ margin: 0, color: "var(--muted)" }}>{err instanceof OAuthError ? err.message : "Something went wrong."} Go back to the app and try again.</p>
      </div>
    );
  }
  const p = await requireUser(`/oauth/authorize?${query}`);
  const host = new URL(req.redirect_uri).hostname;
  return (
    <Consent
      query={query}
      app={req.client.name}
      host={host}
      email={p.email}
      reads={READS[p.role]}
      writes={canWrite(p.role) ? WRITES[p.role] : null}
      writeAsked={req.scope.includes("write")}
    />
  );
}
