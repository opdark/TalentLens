"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useConfirm, useToast } from "@/components/ui";
import { deleteAccountAction, saveProfileAction } from "@/app/account/actions";
import { PhoneVerify } from "./PhoneVerify";
import { PointsBalance, type CreditView } from "./BuyCredit";
import s from "./candidate.module.css";

export type ProfileView = { full_name: string; email: string; headline: string; location: string; phone: string; phoneVerified: boolean };

export function ProfileTab({ p, freePoints, credit }: { p: ProfileView; freePoints: number; credit: CreditView }) {
  const toast = useToast();
  const ask = useConfirm();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState(false);
  return (
    <section aria-label="Profile" className={`${s.section} ${s.narrow}`}>
      <div className="tl-card" aria-label="Points">
        <PointsBalance v={credit} />
      </div>
      <form
        className="tl-card"
        style={{ display: "flex", flexDirection: "column", gap: 20 }}
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const r = await saveProfileAction(new FormData(e.currentTarget));
          setBusy(false);
          toast(r.ok ? "Profile saved" : r.error);
          if (r.ok) router.refresh();
        }}
      >
        <div className={s.fields}>
          <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            Full name
            <input type="text" name="full_name" defaultValue={p.full_name} autoComplete="name" required />
          </label>
          <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            Email
            <input type="email" value={p.email} disabled readOnly />
          </label>
          <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            Headline
            <input type="text" name="headline" defaultValue={p.headline} placeholder="e.g. ICU nurse, 6 years" maxLength={120} />
          </label>
          <label className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            Location
            <input type="text" name="location" defaultValue={p.location} placeholder="City, country" autoComplete="address-level2" />
          </label>
          <div className="tl-label" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            Phone
            <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44 }}>
              <span style={{ fontWeight: 400, color: p.phone ? "var(--ink)" : "var(--muted)" }}>{p.phone || "Not added"}</span>
              {p.phoneVerified ? (
                <span className="tl-pill tl-pill-ok">✓ Verified</span>
              ) : (
                <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setVerify(true)} aria-haspopup="dialog">
                  Verify
                </button>
              )}
            </div>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button type="submit" className="tl-btn tl-btn-primary" aria-busy={busy} disabled={busy}>
            Save
          </button>
        </div>
      </form>
      <div className="tl-card" style={{ borderColor: "var(--bad-line)", display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
        <div style={{ flex: "1 1 240px", display: "flex", flexDirection: "column", gap: 4 }}>
          <h2 className="tl-h2" style={{ color: "var(--bad-ink)" }}>
            Danger zone
          </h2>
          <span style={{ fontSize: 14, color: "var(--muted)" }}>Permanent. This can&apos;t be undone.</span>
        </div>
        <button
          type="button"
          className="tl-btn tl-btn-danger"
          onClick={async () => {
            if (!(await ask({ title: "Delete your account?", body: "This removes your CVs, applications, points and practice history.", confirmLabel: "Delete account", danger: true }))) return;
            const r = await deleteAccountAction();
            if (r && !r.ok) toast(r.error);
          }}
        >
          Delete account
        </button>
      </div>
      <PhoneVerify open={verify} onClose={() => setVerify(false)} initialPhone={p.phone} freePoints={freePoints} />
      {ask.element}
    </section>
  );
}
