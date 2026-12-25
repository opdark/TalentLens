"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useToast } from "@/components/ui";
import { acceptInvite, acceptInviteWithAccount } from "@/lib/employer/actions/onboarding";
import { PublicFrame } from "./PublicFrame";

const ROLE: Record<string, string> = { owner: "owner", admin: "admin", recruiter: "recruiter", hiring_manager: "hiring manager" };

export function InviteAccept({ token, invite, signedInAs }: { token: string; invite: { email: string; role: string; org: string; preApproved: boolean } | null; signedInAs: string | null }) {
  const toast = useToast();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const done = () => {
    router.replace("/employer");
    router.refresh();
  };

  if (!invite) {
    return (
      <PublicFrame>
        <h1 className="tl-h1">This invite has expired</h1>
        <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 12, padding: 24 }}>
          <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>The link was already used or is more than 14 days old. Ask your teammate to send a new invite.</p>
          <div>
            <Link href="/sign-in?next=/employer" className="tl-btn tl-btn-secondary">Sign in</Link>
          </div>
        </section>
      </PublicFrame>
    );
  }

  const match = signedInAs && signedInAs.toLowerCase() === invite.email.toLowerCase();
  return (
    <PublicFrame signIn={!signedInAs}>
      <h1 className="tl-h1">Join {invite.org}</h1>
      <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>
        {invite.preApproved ? "Your workspace is ready. " : ""}You are invited as {ROLE[invite.role] ?? "a member"} for {invite.email}.
      </p>
      <section className="tl-card" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 24 }}>
        {match ? (
          <>
            <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>Signed in as {signedInAs}.</p>
            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button
                type="button"
                className="tl-btn tl-btn-primary"
                aria-busy={busy}
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const r = await acceptInvite(token).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
                  if (!r.ok) {
                    setBusy(false);
                    return toast(r.error);
                  }
                  done();
                }}
              >
                Join {invite.org}
              </button>
            </div>
          </>
        ) : signedInAs ? (
          <>
            <p style={{ margin: 0, fontSize: 14, color: "var(--ink-2)" }}>
              You are signed in as {signedInAs}. This invite is for {invite.email}. Sign out, then open the link again.
            </p>
            <div>
              <a href="/sign-out" className="tl-btn tl-btn-secondary">Sign out</a>
            </div>
          </>
        ) : (
          <>
            <label className="tl-label">
              Work email
              <input type="email" value={invite.email} readOnly disabled />
            </label>
            <label className="tl-label">
              Full name
              <input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label className="tl-label">
              Password
              <input type="password" autoComplete="new-password" placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
            </label>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
              <span className="tl-help">
                Have an account? <Link href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`} style={{ color: "var(--accent-text)", fontWeight: 600 }}>Sign in</Link>
              </span>
              <button
                type="button"
                className="tl-btn tl-btn-primary"
                aria-busy={busy}
                disabled={busy}
                onClick={async () => {
                  if (name.trim().length < 2) return toast("Add your full name");
                  if (password.length < 8) return toast("Use at least 8 characters for your password");
                  setBusy(true);
                  const r = await acceptInviteWithAccount(token, { full_name: name, password }).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
                  if (!r.ok) {
                    setBusy(false);
                    return toast(r.error);
                  }
                  done();
                }}
              >
                Create account and join
              </button>
            </div>
          </>
        )}
      </section>
    </PublicFrame>
  );
}
