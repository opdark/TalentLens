"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Modal, Select } from "@/components/ui";
import { requestDemoAction } from "./actions";

const SLOTS = ["09:00", "10:00", "11:30", "14:00", "15:30", "16:30"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WDL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONL = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The next 10 weekdays (from tomorrow), in UTC/GMT. */
function nextWeekdays(): Date[] {
  const out: Date[] = [];
  const d = new Date();
  d.setUTCHours(0, 0, 0, 0);
  while (out.length < 10) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) out.push(new Date(d));
  }
  return out;
}

const chipOn: React.CSSProperties = { background: "var(--accent)", borderColor: "var(--accent)", color: "#FFFFFF" };

export function DemoForm() {
  const days = useMemo(() => nextWeekdays(), []);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [f, setF] = useState({ name: "", email: "", company: "", company_size: "", hires: "", role: "" });
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });
  const d = days[day];
  const summary = `${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} · ${slot ? `${slot} GMT` : "Pick a time"} · 30 min`;

  const next = () => {
    if (f.name.trim().length < 2) return setError("Enter your name");
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setError("Enter a valid work email");
    if (f.company.trim().length < 2) return setError("Enter your company");
    setError(null);
    setStep(2);
  };

  const submit = async () => {
    if (!slot) return;
    setBusy(true);
    const [h, m] = slot.split(":").map(Number);
    const at = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, m));
    const r = await requestDemoAction({ ...f, preferred_at: at.toISOString() });
    setBusy(false);
    setConfirm(false);
    if (!r.ok) return setError(r.error);
    setStep(3);
  };

  return (
    <section aria-labelledby="dm-step-title" className="tl-card" style={{ flex: "1.6 1 480px", minWidth: 0, padding: 24, display: "flex", flexDirection: "column", gap: 20 }}>
      {step !== 3 ? (
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          {step === 2 ? (
            <button type="button" className="tl-icon-btn" onClick={() => setStep(1)} aria-label="Back to your details">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M15 6l-6 6 6 6" />
              </svg>
            </button>
          ) : null}
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: "var(--muted)" }}>Step {step} of 2</span>
            <h2 id="dm-step-title" style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>
              {step === 1 ? "Your details" : "Pick a time"}
            </h2>
          </div>
        </div>
      ) : null}

      {step === 1 ? (
        <form
          style={{ display: "flex", flexDirection: "column", gap: 16 }}
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
          noValidate
        >
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 16 }}>
            {(
              [
                ["Name", "name", "text", "name", "Emily Carter"],
                ["Work email", "email", "email", "email", "emily@company.com"],
                ["Company", "company", "text", "organization", "Company name"],
              ] as const
            ).map(([label, k, type, ac, ph]) => (
              <label key={k} className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {label}
                <input type={type} autoComplete={ac} placeholder={ph} value={f[k]} onChange={set(k)} style={{ width: "100%" }} />
              </label>
            ))}
            <div className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              Team size
              <Select
                label="Team size"
                fullWidth
                value={f.company_size}
                onChange={(v) => setF({ ...f, company_size: v })}
                placeholder="Choose"
                options={[{ value: "", label: "Choose" }, ...["1–10", "11–50", "51–200", "201–1,000", "1,000+"].map((o) => ({ value: o, label: o }))]}
              />
            </div>
            <div className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              Hires per month
              <Select
                label="Hires per month"
                fullWidth
                value={f.hires}
                onChange={(v) => setF({ ...f, hires: v })}
                placeholder="Choose"
                options={[{ value: "", label: "Choose" }, ...["1–2", "3–5", "6–20", "20+"].map((o) => ({ value: o, label: o }))]}
              />
            </div>
            <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span>
                What role are you hiring for? <span className="tl-help">Optional</span>
              </span>
              <input type="text" placeholder="e.g. Backend engineer" value={f.role} onChange={set("role")} style={{ width: "100%" }} />
            </label>
          </div>
          {error ? (
            <span className="tl-error" role="alert">
              {error}
            </span>
          ) : null}
          <div style={{ display: "flex", justifyContent: "flex-end", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            <button type="submit" className="tl-btn tl-btn-primary tl-btn-lg">
              Continue
            </button>
          </div>
        </form>
      ) : null}

      {step === 2 ? (
        <>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 24 }}>
            <div style={{ flex: "1 1 260px", maxWidth: 360, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <span style={{ fontSize: 15, fontWeight: 600, minHeight: 40, display: "flex", alignItems: "center" }}>
                {MONL[days[0].getUTCMonth()]}
                {days[9].getUTCMonth() !== days[0].getUTCMonth() ? ` – ${MONL[days[9].getUTCMonth()]}` : ""} {days[9].getUTCFullYear()}
              </span>
              <div role="group" aria-label="Available days" style={{ display: "grid", gridTemplateColumns: "repeat(5, minmax(0, 1fr))", gap: 4 }}>
                {days.map((x, i) => (
                  <button
                    key={i}
                    type="button"
                    className="tl-chip"
                    aria-pressed={i === day}
                    aria-label={`${WDL[x.getUTCDay()]} ${x.getUTCDate()} ${MONL[x.getUTCMonth()]}`}
                    onClick={() => {
                      setDay(i);
                      setSlot(null);
                    }}
                    style={{ width: "100%", height: 52, padding: 0, flexDirection: "column", justifyContent: "center", gap: 0, fontWeight: 600, lineHeight: 1.2, ...(i === day ? chipOn : { background: "var(--accent-tint)", borderColor: "var(--accent-tint)", color: "var(--accent-ink)" }) }}
                  >
                    <span style={{ fontSize: 11, fontWeight: 500 }}>{WD[x.getUTCDay()]}</span>
                    {x.getUTCDate()}
                  </button>
                ))}
              </div>
            </div>
            <div style={{ flex: "1 1 200px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ fontSize: 14, fontWeight: 600, minHeight: 40, display: "flex", alignItems: "center" }}>
                {WDL[d.getUTCDay()]}, {d.getUTCDate()} {MONL[d.getUTCMonth()]}
              </div>
              <div role="group" aria-label="Available times" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(96px, 1fr))", gap: 8 }}>
                {SLOTS.map((t) => (
                  <button key={t} type="button" className="tl-chip" aria-pressed={slot === t} onClick={() => setSlot(t)} style={{ justifyContent: "center", minHeight: 40, fontWeight: 600, ...(slot === t ? chipOn : {}) }}>
                    {t}
                  </button>
                ))}
              </div>
              <div style={{ fontSize: 13, color: "var(--muted)" }}>Times in GMT</div>
            </div>
          </div>
          {error ? (
            <span className="tl-error" role="alert">
              {error}
            </span>
          ) : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, alignItems: "center", borderTop: "1px solid var(--line)", paddingTop: 16 }}>
            <div style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 2 }}>
              <span style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)" }}>{summary}</span>
              <span style={{ fontSize: 12, color: "var(--muted)" }}>We confirm the time by email</span>
            </div>
            <button className="tl-btn tl-btn-primary tl-btn-lg" type="button" onClick={() => setConfirm(true)} disabled={!slot}>
              Confirm demo
            </button>
          </div>
        </>
      ) : null}

      {step === 3 ? (
        <div role="status" style={{ display: "flex", flexDirection: "column", gap: 14, alignItems: "flex-start", padding: "8px 0" }}>
          <span style={{ width: 48, height: 48, borderRadius: "50%", background: "var(--ok-tint)", color: "var(--ok-ink)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
          </span>
          <h2 id="dm-step-title" style={{ margin: 0, fontSize: 24, fontWeight: 700, letterSpacing: "-0.02em" }}>
            Request received
          </h2>
          <p style={{ margin: 0, fontSize: 15, color: "var(--ink-2)" }}>{summary} · We&apos;ll confirm by email to {f.email}.</p>
          <p style={{ margin: 0, fontSize: 15, color: "var(--muted)" }}>After the call we set up your workspace. No approval wait.</p>
          <Link className="tl-btn tl-btn-primary" href="/" style={{ marginTop: 6 }}>
            Back to TalentLens
          </Link>
        </div>
      ) : null}

      <Modal
        open={confirm}
        onClose={() => !busy && setConfirm(false)}
        title={`Book ${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}, ${slot ?? ""} GMT?`}
        footer={
          <>
            <button className="tl-btn tl-btn-secondary" type="button" onClick={() => setConfirm(false)} disabled={busy}>
              Cancel
            </button>
            <button className="tl-btn tl-btn-primary" type="button" onClick={submit} aria-busy={busy} disabled={busy}>
              Confirm
            </button>
          </>
        }
      >
        <p style={{ margin: 0, fontSize: 14, color: "var(--muted)" }}>30-minute demo · We confirm by email</p>
      </Modal>
    </section>
  );
}
