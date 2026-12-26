"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Pager, usePager, useToast } from "@/components/ui";
import { fmtInt, shortDate } from "@/lib/candidate/format";
import type { LedgerRow } from "@/lib/candidate/account";
import { confirmPaymentAction } from "@/app/account/actions";
import { PhoneVerify } from "./PhoneVerify";
import { PointsBalance, type CreditView } from "./BuyCredit";
import s from "./candidate.module.css";

export type PointsView = {
  credit: CreditView;
  resetsOn: string;
  emailVerified: boolean;
  phoneVerified: boolean;
  phone: string;
  freePoints: number;
  rates: { action: string; points: number }[];
  ledger: LedgerRow[];
  paid: string | null;
};

const RATE_LABEL: Record<string, string> = { cv_review: "CV review", practice_interview: "Practice interview" };

export function PointsTab({ v }: { v: PointsView }) {
  const toast = useToast();
  const router = useRouter();
  const path = usePathname();
  const pg = usePager(v.ledger);
  const [verify, setVerify] = useState(false);
  const checked = useRef(false);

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
        <div style={{ padding: "16px 0", borderBottom: "1px solid var(--line)" }}>
          <PointsBalance v={v.credit}>
            {v.phoneVerified ? (
              <span className="tl-help">Free points reset {v.resetsOn}</span>
            ) : (
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--warn-ink)" }}>Verify your phone to get {v.freePoints} free points</span>
            )}
          </PointsBalance>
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

      <PhoneVerify open={verify} onClose={() => setVerify(false)} initialPhone={v.phone} freePoints={v.freePoints} />
    </section>
  );
}
