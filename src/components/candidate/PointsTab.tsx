"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Modal, Pager, usePager, useToast } from "@/components/ui";
import { fmtInt, money, shortDate } from "@/lib/candidate/format";
import type { LedgerRow } from "@/lib/candidate/account";
import { checkoutAction, confirmPaymentAction } from "@/app/account/actions";
import { PhoneVerify } from "./PhoneVerify";
import s from "./candidate.module.css";

export type PointsView = {
  balance: number;
  free: number;
  purchased: number;
  resetsOn: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  phone: string;
  freePoints: number;
  rates: { action: string; points: number }[];
  packs: { id: string; name: string; points: number; price_cents: number; currency: string; best_value: boolean }[];
  ledger: LedgerRow[];
  paid: string | null;
};

const RATE_LABEL: Record<string, string> = { cv_review: "CV review", practice_interview: "Practice interview" };

export function PointsTab({ v }: { v: PointsView }) {
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();
  const pg = usePager(v.ledger);
  const [pack, setPack] = useState(v.packs.find((p) => p.best_value)?.id ?? v.packs[0]?.id ?? "");
  const [payOpen, setPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [verify, setVerify] = useState(false);
  const checked = useRef(false);
  const sel = v.packs.find((p) => p.id === pack);

  useEffect(() => {
    if (!v.paid || checked.current) return;
    checked.current = true;
    confirmPaymentAction(v.paid).then((r) => {
      if (!r.ok) toast(r.error);
      else if (r.status === "success") toast(`${fmtInt(r.points ?? 0)} pts added`);
      else if (r.status === "pending") toast("Your payment is still processing. Points appear once it clears.");
      else toast("The payment didn't go through. You were not charged.");
      router.replace(`${path}?tab=points`, { scroll: false });
      router.refresh();
    });
  }, [v.paid, path, router, toast]);

  return (
    <section aria-label="Points" className={`${s.section} ${s.narrow}`}>
      <div className="tl-card" style={{ display: "flex", flexDirection: "column" }}>
        <div className={s.vrow}>
          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>Email</span>
          {v.emailVerified ? <span className="tl-pill tl-pill-ok">✓ Verified</span> : <span className="tl-pill tl-pill-warn">Check your inbox</span>}
          <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)", marginLeft: 12 }}>Phone</span>
          {v.phoneVerified ? (
            <span className="tl-pill tl-pill-ok">✓ Verified</span>
          ) : (
            <button type="button" className="tl-btn tl-btn-secondary tl-btn-sm" onClick={() => setVerify(true)} aria-haspopup="dialog">
              Verify
            </button>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 6, padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
          <span className={s.num} style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--ink)" }}>
            {fmtInt(v.balance)} pts
          </span>
          <span className={s.num} style={{ fontSize: 14, color: "var(--ink-2)" }}>
            {fmtInt(v.free)} free · {fmtInt(v.purchased)} purchased
          </span>
          {v.phoneVerified ? (
            <span className="tl-help">Free points reset {v.resetsOn}</span>
          ) : (
            <span style={{ fontSize: 13, fontWeight: 600, color: "var(--warn-ink)" }}>Verify your phone to get {v.freePoints} free points</span>
          )}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: "6px 16px", flexWrap: "wrap", paddingTop: 14, fontSize: 13, color: "var(--muted)" }}>
          <span style={{ fontWeight: 600, color: "var(--ink-2)" }}>What things cost</span>
          {v.rates.map((r) => (
            <span key={r.action}>
              {RATE_LABEL[r.action] ?? r.action} <strong style={{ color: "var(--ink)" }}>{r.points} pts</strong>
            </span>
          ))}
        </div>
      </div>

      {v.packs.length ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 className="tl-h2">Top up</h2>
          <div role="radiogroup" aria-label="Point packs" className={s.packs}>
            {v.packs.map((k) => (
              <label key={k.id} className={s.pack}>
                <input type="radio" name="pack" checked={k.id === pack} onChange={() => setPack(k.id)} />
                <span style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ fontSize: 14, fontWeight: 600, color: "var(--ink)" }}>{fmtInt(k.points)} pts</span>
                  <span className={s.num} style={{ fontSize: 20, fontWeight: 700, color: "var(--ink)" }}>
                    {money(k.price_cents, k.currency)}
                  </span>
                </span>
                {k.best_value ? <span className="tl-pill tl-pill-ok">Best value</span> : null}
              </label>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end" }}>
            <button type="button" className="tl-btn tl-btn-primary" onClick={() => setPayOpen(true)} disabled={!sel} aria-haspopup="dialog">
              Continue to payment
            </button>
          </div>
        </div>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <h2 className="tl-h2">History</h2>
        {v.ledger.length ? (
          <div className="tl-table-wrap">
            <div className="tl-table-scroll">
              <table className="tl-table" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Item</th>
                    <th style={{ textAlign: "right" }}>Points</th>
                    <th style={{ textAlign: "right" }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {pg.rows.map((h) => (
                    <tr key={h.id}>
                      <td className={s.nowrap}>{shortDate(h.date)}</td>
                      <td className={s.strong}>{h.item}</td>
                      <td className={`${s.num} ${s.nowrap}`} style={{ textAlign: "right", fontWeight: 600, color: "var(--ink)" }}>
                        {h.points > 0 ? `+${fmtInt(h.points)}` : h.points < 0 ? `−${fmtInt(-h.points)}` : "0"}
                      </td>
                      <td className={`${s.num} ${s.nowrap}`} style={{ textAlign: "right" }}>
                        {h.amount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager {...pg} />
          </div>
        ) : (
          <div className="tl-card">
            <div className={s.empty}>No points activity yet.</div>
          </div>
        )}
      </div>

      <Modal
        open={payOpen && !!sel}
        onClose={() => !paying && setPayOpen(false)}
        title="Confirm top-up"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setPayOpen(false)} disabled={paying}>
              Cancel
            </button>
            <button
              type="button"
              className="tl-btn tl-btn-primary"
              aria-busy={paying}
              disabled={paying}
              onClick={async () => {
                setPaying(true);
                const r = await checkoutAction(pack);
                // On success the action redirects to the payment page.
                if (r && !r.ok) {
                  setPaying(false);
                  toast(r.error);
                }
              }}
            >
              Pay {sel ? money(sel.price_cents, sel.currency) : ""}
            </button>
          </>
        }
      >
        {sel ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <div className={s.sum}>
                <span style={{ flex: 1, fontWeight: 600, color: "var(--ink)" }}>{fmtInt(sel.points)} pts</span>
                <span className={s.num} style={{ fontWeight: 700, color: "var(--ink)" }}>
                  {money(sel.price_cents, sel.currency)}
                </span>
              </div>
              <div className={s.sum} style={{ borderBottom: "1px solid var(--line)" }}>
                <span style={{ flex: 1, color: "var(--ink-2)" }}>Continue to secure payment · card or mobile money</span>
              </div>
            </div>
            <p className="tl-help" style={{ margin: 0 }}>
              You&apos;ll finish on our payment partner&apos;s secure page.
            </p>
          </div>
        ) : null}
      </Modal>
      <PhoneVerify open={verify} onClose={() => setVerify(false)} initialPhone={v.phone} freePoints={v.freePoints} />
    </section>
  );
}
