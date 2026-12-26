"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { magicLinkAction, signInAction, signUpAction, type AuthState } from "./actions";
import s from "./auth.module.css";

/** Demo sign-ins come from the server, and only on a local dev server, so they never reach a production bundle. */
export type DemoLogins = { password: string; accounts: [string, string][] };

function Seg({ mode, next }: { mode: "in" | "up"; next: string }) {
  const q = next ? `?next=${encodeURIComponent(next)}` : "";
  return (
    <div className={`tl-seg ${s.seg}`} role="group" aria-label="Account">
      <Link href={`/sign-in${q}`} role="button" aria-pressed={mode === "in"}>
        Sign in
      </Link>
      <Link href={`/sign-up${q}`} role="button" aria-pressed={mode === "up"}>
        Create account
      </Link>
    </div>
  );
}

function EyeButton({ shown, onClick }: { shown: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className="tl-icon-btn"
      onClick={onClick}
      aria-label={shown ? "Hide password" : "Show password"}
      aria-pressed={shown}
      style={{ position: "absolute", right: 4, top: 4, width: 40, height: 36, border: 0, background: "transparent" }}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
        <circle cx="12" cy="12" r="3" />
        {shown ? <path d="M3 3l18 18" /> : null}
      </svg>
    </button>
  );
}

export function SignInForm({ next, demoLogins, initialError }: { next: string; demoLogins?: DemoLogins | null; initialError?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signInAction, initialError ? { ok: false, error: initialError } : null);
  const [linkState, linkAction, linkPending] = useActionState<AuthState, FormData>(magicLinkAction, null);
  const [magic, setMagic] = useState(false);
  const [email, setEmail] = useState(state?.email ?? "");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [demo, setDemo] = useState("");

  return (
    <>
      <h1 className="tl-h1">{magic ? "Get a sign-in link" : "Welcome back"}</h1>
      <Seg mode="in" next={next} />
      {magic ? (
        <form action={linkAction} className={s.form} noValidate>
          <input type="hidden" name="next" value={next} />
          <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>We&apos;ll email you a link that signs you in. You can set a new password from your account.</p>
          <label className="tl-label">
            Email
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          {linkState?.error ? (
            <span className="tl-error" role="alert">
              {linkState.error}
            </span>
          ) : null}
          {linkState?.ok ? (
            <div className={s.notice} role="status">
              {linkState.notice}
            </div>
          ) : null}
          <button type="submit" className="tl-btn tl-btn-primary tl-btn-lg" aria-busy={linkPending} disabled={linkPending} style={{ width: "100%" }}>
            Email me a link
          </button>
          <button type="button" className={s.linkBtn} style={{ alignSelf: "center", margin: 0 }} onClick={() => setMagic(false)}>
            Back to sign in
          </button>
        </form>
      ) : (
        <form action={action} className={s.form} noValidate>
          <input type="hidden" name="next" value={next} />
          <label className="tl-label">
            Email
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <label className="tl-label" htmlFor="si-pw">
                Password
              </label>
              <button type="button" className={s.linkBtn} onClick={() => setMagic(true)}>
                Forgot password?
              </button>
            </div>
            <div style={{ position: "relative" }}>
              <input
                id="si-pw"
                name="password"
                type={show ? "text" : "password"}
                autoComplete="current-password"
                placeholder="Password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                aria-invalid={state?.error ? "true" : "false"}
                aria-describedby="si-pw-err"
                style={{ paddingRight: 52 }}
              />
              <EyeButton shown={show} onClick={() => setShow((v) => !v)} />
            </div>
            {state?.error ? (
              <span id="si-pw-err" className="tl-error" role="alert">
                {state.error}
              </span>
            ) : null}
          </div>
          <button type="submit" className="tl-btn tl-btn-primary tl-btn-lg" aria-busy={pending} disabled={pending} style={{ width: "100%" }}>
            Sign in
          </button>
        </form>
      )}
      {demoLogins && !magic ? (
        <div className={s.demo}>
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-2)", marginRight: 4 }}>Demo:</span>
          {demoLogins.accounts.map(([label, em]) => (
            <button
              key={label}
              type="button"
              className="tl-btn tl-btn-ghost tl-btn-sm"
              aria-pressed={demo === label}
              style={{ minHeight: 40 }}
              onClick={() => {
                setDemo(label);
                setEmail(em);
                setPassword(demoLogins.password);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function SignUpForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signUpAction, null);
  const [show, setShow] = useState(false);
  return (
    <>
      <h1 className="tl-h1">Create your account</h1>
      <Seg mode="up" next={next} />
      <div role="group" aria-labelledby="su-role" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span id="su-role" className="tl-label">
          I am a…
        </span>
        <button type="button" className={s.role} aria-pressed="true">
          <span className={s.roleIcon} style={{ background: "var(--accent-tint)", color: "var(--accent-ink)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21a8 8 0 0 1 16 0" />
            </svg>
          </span>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Candidate</span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Find jobs and practise</span>
          </span>
        </button>
        <Link className={s.role} href="/employer/sign-up">
          <span className={s.roleIcon} style={{ background: "var(--soft-2)", color: "var(--ink-2)" }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="7" width="18" height="13" rx="2" />
              <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2" />
            </svg>
          </span>
          <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 15, fontWeight: 600 }}>Employer</span>
            <span style={{ fontSize: 13, color: "var(--muted)" }}>Hire with AI interviews</span>
          </span>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" style={{ color: "var(--muted)" }}>
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
      </div>
      {state?.ok ? (
        <div className={s.notice} role="status">
          {state.notice}
        </div>
      ) : (
        <form action={action} className={s.form} noValidate>
          <label className="tl-label">
            Full name
            <input type="text" name="name" autoComplete="name" placeholder="Ama Mensah" />
          </label>
          <label className="tl-label">
            Email
            <input type="email" name="email" autoComplete="email" placeholder="you@example.com" defaultValue={state?.email ?? ""} />
          </label>
          <label className="tl-label" htmlFor="su-pw">
            Password
          </label>
          <div style={{ position: "relative", marginTop: -10 }}>
            <input id="su-pw" type={show ? "text" : "password"} name="password" autoComplete="new-password" placeholder="At least 8 characters" style={{ paddingRight: 52 }} />
            <EyeButton shown={show} onClick={() => setShow((v) => !v)} />
          </div>
          {state?.error ? (
            <span className="tl-error" role="alert">
              {state.error}
            </span>
          ) : null}
          <button type="submit" className="tl-btn tl-btn-primary tl-btn-lg" aria-busy={pending} disabled={pending} style={{ width: "100%" }}>
            Create account
          </button>
        </form>
      )}
    </>
  );
}
