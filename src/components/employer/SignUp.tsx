"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Confirm, useToast } from "@/components/ui";
import { createWorkspace, signUpEmployer } from "@/lib/employer/actions/onboarding";
import { CheckIcon, LockIcon } from "./icons";
import { CompanyFields, EMPTY_COMPANY, PublicFrame, type CompanyForm } from "./PublicFrame";

const LABELS = ["Account", "Company", "Review", "Approval"];
const TITLES = ["Create your employer account", "Tell us about your company", "Review and submit", "Your account is under review"];
type Submitted = { company: string; status: "pending" | "approved" | "rejected" | "info_requested"; submittedAt: string; rejectReason: string | null; infoRequest: string | null };
const STATUS_TITLE: Record<Submitted["status"], string> = { pending: "Your account is under review", info_requested: "One more detail needed", rejected: "Application not approved", approved: "Welcome to TalentLens" };

function Steps({ cur, go }: { cur: number; go: (n: number) => void }) {
  return (
    <ol className="emp-steps" aria-label="Sign-up steps">
      {LABELS.map((label, i) => {
        const n = i + 1;
        const done = n < cur;
        const on = n === cur;
        const locked = cur === 4 ? n !== 4 : n > cur;
        return (
          <li key={label}>
            <button type="button" className="emp-step" data-on={on || done} disabled={locked} aria-current={on ? "step" : undefined} aria-label={`${label}${done ? ", done" : on ? ", current" : ""}`} onClick={() => go(n)}>
              <i style={done ? { background: "var(--accent-tint)", color: "var(--accent-ink)" } : undefined}>{done ? "✓" : n}</i>
              <span className="lbl">{label}</span>
            </button>
            {n < 4 ? <span className="emp-step-bar" data-on={n < cur} /> : null}
          </li>
        );
      })}
    </ol>
  );
}

function companyError(f: CompanyForm): string | null {
  if (f.company.trim().length < 2) return "Add your company name";
  if (!f.industry) return "Pick your industry";
  if (f.about.trim().length < 10) return "Tell us what your business does, in a sentence or two";
  if (f.website && !/^https?:\/\/\S+\.\S+/.test(f.website)) return "The website must start with https://";
  return null;
}

export function EmployerSignUp({ submitted }: { submitted?: Submitted }) {
  const toast = useToast();
  const [step, setStep] = useState(submitted ? 4 : 1);
  const [acc, setAcc] = useState({ full_name: "", email: "", password: "" });
  const [co, setCo] = useState<CompanyForm>(EMPTY_COMPANY);
  const [agreed, setAgreed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [signedIn, setSignedIn] = useState(true);
  const setC = <K extends keyof CompanyForm>(k: K, v: CompanyForm[K]) => setCo((c) => ({ ...c, [k]: v }));

  const nextFromAccount = () => {
    if (acc.full_name.trim().length < 2) return toast("Add your full name");
    if (!/^\S+@\S+\.\S+$/.test(acc.email)) return toast("Enter a valid work email");
    if (acc.password.length < 8) return toast("Use at least 8 characters for your password");
    setStep(2);
  };
  const nextFromCompany = () => {
    const e = companyError(co);
    if (e) return toast(e);
    setStep(3);
  };
  const submit = async () => {
    setBusy(true);
    const res = await signUpEmployer(acc, co).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
    setBusy(false);
    setConfirm(false);
    if (!res.ok) {
      toast(res.error);
      return;
    }
    setSignedIn(res.data?.signedIn ?? false);
    setStep(4);
  };

  return (
    <PublicFrame signIn={step < 4}>
      <h1 className="tl-h1">{step === 4 && submitted ? STATUS_TITLE[submitted.status] : TITLES[step - 1]}</h1>
      <Steps cur={step} go={setStep} />
      {step === 1 ? (
        <section className="tl-card" aria-label="Account" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 24 }}>
          <label className="tl-label">
            Full name
            <input type="text" autoComplete="name" value={acc.full_name} onChange={(e) => setAcc({ ...acc, full_name: e.target.value })} />
          </label>
          <label className="tl-label">
            Work email
            <input type="email" autoComplete="email" value={acc.email} onChange={(e) => setAcc({ ...acc, email: e.target.value })} />
            <span className="tl-help">Use your company email</span>
          </label>
          <label className="tl-label">
            Password
            <input type="password" autoComplete="new-password" placeholder="At least 8 characters" value={acc.password} onChange={(e) => setAcc({ ...acc, password: e.target.value })} />
          </label>
          <div style={{ display: "flex", gap: 8, justifyContent: "space-between", alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 16, marginTop: 4, flexWrap: "wrap" }}>
            <span className="tl-help">
              Have an account? <Link href="/sign-in?next=/employer" style={{ color: "var(--accent-text)", fontWeight: 600 }}>Sign in</Link>
            </span>
            <button type="button" className="tl-btn tl-btn-primary" onClick={nextFromAccount}>
              Continue
            </button>
          </div>
        </section>
      ) : null}
      {step === 2 ? (
        <section className="tl-card" aria-label="Company" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 24 }}>
          <CompanyFields f={co} set={setC} />
          <div style={{ display: "flex", gap: 8, justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: 16, marginTop: 4 }}>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setStep(1)}>
              Back
            </button>
            <button type="button" className="tl-btn tl-btn-primary" onClick={nextFromCompany}>
              Continue
            </button>
          </div>
        </section>
      ) : null}
      {step === 3 ? (
        <section className="tl-card" aria-label="Review" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 className="tl-h2">Account</h2>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setStep(1)}>
              Edit
            </button>
          </div>
          <dl className="emp-rows">
            <dt>Full name</dt>
            <dd>{acc.full_name}</dd>
            <dt>Work email</dt>
            <dd>{acc.email}</dd>
          </dl>
          <div style={{ height: 1, background: "var(--line)" }} />
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <h2 className="tl-h2">Company</h2>
            <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={() => setStep(2)}>
              Edit
            </button>
          </div>
          <dl className="emp-rows">
            <dt>Company</dt>
            <dd>{co.company}</dd>
            <dt>Industry</dt>
            <dd>{co.industry}</dd>
            <dt>Website</dt>
            <dd>{co.website || "—"}</dd>
            <dt>Size</dt>
            <dd>{co.size}</dd>
            <dt>Country</dt>
            <dd>{co.country}</dd>
            <dt>Registration no.</dt>
            <dd>{co.registration_no || "Not given"}</dd>
            <dt>What you do</dt>
            <dd>{co.about}</dd>
          </dl>
          <label style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "var(--ink-2)", minHeight: 40, cursor: "pointer", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
            I agree to the Employer terms
          </label>
          <div style={{ display: "flex", gap: 8, justifyContent: "space-between" }}>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setStep(2)}>
              Back
            </button>
            <button type="button" className="tl-btn tl-btn-primary" disabled={!agreed} onClick={() => setConfirm(true)}>
              Submit for approval
            </button>
          </div>
        </section>
      ) : null}
      {step === 4 ? <Pending company={submitted?.company ?? co.company} signedIn={signedIn} submitted={submitted} /> : null}
      <Confirm open={confirm} title="Submit for review?" body="Our team checks new employers, usually within 1 business day." confirmLabel="Submit" busy={busy} onConfirm={submit} onCancel={() => setConfirm(false)} />
    </PublicFrame>
  );
}

function Pending({ company, signedIn, submitted }: { company: string; signedIn: boolean; submitted?: Submitted }) {
  const [when] = useState(() => new Date(submitted?.submittedAt ?? Date.now()).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
  const status = submitted?.status ?? "pending";
  const timeline: [string, string, "done" | "on" | "off"][] = [
    ["Submitted", when, "done"],
    ["Admin review", "Usually within 1 business day", "on"],
    ["Approved", "", "off"],
  ];
  return (
    <section className="tl-card" aria-label="Approval" style={{ display: "flex", flexDirection: "column", gap: 20, padding: 24 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <div style={{ width: 44, height: 44, borderRadius: 12, background: "var(--accent-tint)", color: "var(--accent-ink)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, flex: "none" }}>{company.charAt(0).toUpperCase()}</div>
        <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 className="tl-h2">{company}</h2>
          <span style={{ fontSize: 13, color: "var(--muted)" }}>Submitted {when}</span>
        </div>
        {status === "rejected" ? <span className="tl-pill tl-pill-bad">Rejected</span> : status === "info_requested" ? <span className="tl-pill tl-pill-info">Info requested</span> : <span className="tl-pill tl-pill-warn">Pending approval</span>}
      </div>
      {status === "rejected" || status === "info_requested" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 20 }}>
          <div style={{ background: status === "rejected" ? "var(--bad-tint)" : "var(--info-tint)", borderRadius: 12, padding: "14px 16px", display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: status === "rejected" ? "var(--bad-ink)" : "var(--info-ink)" }}>{status === "rejected" ? "Reason" : "TalentLens review team"}</span>
            <span style={{ fontSize: 15, color: "var(--ink)" }}>{(status === "rejected" ? submitted?.rejectReason : submitted?.infoRequest) || (status === "rejected" ? "We couldn't verify the company with the details given." : "Please send us a little more detail about your company.")}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <a className="tl-btn tl-btn-primary" href={`mailto:support@talentlens.app?subject=${encodeURIComponent(`${company} employer review`)}`}>{status === "rejected" ? "Contact support" : "Reply by email"}</a>
          </div>
        </div>
      ) : null}
      <div className="emp-two" style={{ borderTop: "1px solid var(--line)", paddingTop: 20, gap: 20 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>Available now</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {["Explore TalentLens", "Draft a job", "Set up the interview"].map((a) => (
              <li key={a} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14 }}>
                <span style={{ color: "var(--ok-ink)", display: "flex" }}><CheckIcon /></span>
                {a}
              </li>
            ))}
          </ul>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>Locked until approved</h3>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
            {["Publish jobs", "See candidates", "Send invites"].map((a) => (
              <li key={a} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, color: "var(--muted)" }}>
                <LockIcon />
                {a}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, borderTop: "1px solid var(--line)", paddingTop: 20 }}>
        <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>Progress</h3>
        <ol aria-label="Approval progress" style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column" }}>
          {timeline.map(([label, time, state], i) => (
            <li key={label} aria-current={state === "on" ? "step" : undefined} style={{ display: "flex", gap: 12 }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flex: "none" }}>
                <span style={{ width: 22, height: 22, borderRadius: "50%", background: state === "done" ? "var(--accent)" : "var(--surface)", border: `2px solid ${state === "off" ? "var(--line-strong)" : "var(--accent)"}`, color: "#FFFFFF", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 700 }}>{state === "done" ? "✓" : ""}</span>
                {i < timeline.length - 1 ? <span style={{ width: 2, flex: 1, minHeight: 18, background: state === "done" ? "var(--accent)" : "var(--line-strong)" }} /> : null}
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap", paddingBottom: 14 }}>
                <span style={{ fontSize: 14, fontWeight: state === "on" ? 600 : 500, color: state === "off" ? "var(--muted)" : "var(--ink)" }}>{label}</span>
                <span style={{ fontSize: 13, color: "var(--muted)" }}>{time}</span>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", flexWrap: "wrap", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
        {signedIn ? (
          <>
            <Link className="tl-btn tl-btn-secondary" href="/employer">Go to dashboard</Link>
            <Link className="tl-btn tl-btn-primary" href="/employer/jobs/new">Draft a job</Link>
          </>
        ) : (
          <>
            <span className="tl-help" style={{ flex: 1 }}>Check your email to confirm your address, then sign in.</span>
            <Link className="tl-btn tl-btn-primary" href="/sign-in?next=/employer">Sign in</Link>
          </>
        )}
      </div>
    </section>
  );
}

export function Onboarding() {
  const toast = useToast();
  const router = useRouter();
  const [co, setCo] = useState<CompanyForm>(EMPTY_COMPANY);
  const [busy, setBusy] = useState(false);
  const setC = <K extends keyof CompanyForm>(k: K, v: CompanyForm[K]) => setCo((c) => ({ ...c, [k]: v }));
  return (
    <PublicFrame signIn={false}>
      <h1 className="tl-h1">Tell us about your company</h1>
      <p className="tl-muted" style={{ margin: 0, fontSize: 14 }}>One step to set up your workspace. Our team reviews new employers, usually within 1 business day.</p>
      <section className="tl-card" aria-label="Company" style={{ display: "flex", flexDirection: "column", gap: 16, padding: 24 }}>
        <CompanyFields f={co} set={setC} />
        <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
          <button
            type="button"
            className="tl-btn tl-btn-primary"
            aria-busy={busy}
            disabled={busy}
            onClick={async () => {
              const e = companyError(co);
              if (e) return toast(e);
              setBusy(true);
              const r = await createWorkspace(co).catch(() => ({ ok: false as const, error: "Something went wrong. Please try again." }));
              if (!r.ok) {
                setBusy(false);
                return toast(r.error);
              }
              router.replace("/employer");
              router.refresh();
            }}
          >
            Submit for approval
          </button>
        </div>
      </section>
    </PublicFrame>
  );
}
