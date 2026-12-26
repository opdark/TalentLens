"use client";
import { useState } from "react";
import { Field, Modal, useToast } from "@/components/ui";
import { fmtInt, money } from "@/lib/candidate/format";
import { checkoutAction } from "@/app/account/actions";
import { CUSTOM_CURRENCY, CUSTOM_MAX, CUSTOM_MIN, pointsForCents, pointsWorth, toCents } from "@/lib/payments/credit";
import s from "./candidate.module.css";

export type CreditPack = { id: string; name: string; points: number; price_cents: number; currency: string; best_value: boolean };
/** Everything the balance card and the Buy credit modal need. */
export type CreditView = {
  balance: number;
  free: number;
  purchased: number;
  packs: CreditPack[];
  pointsPerUsd: number;
  cost: { practice: number; cv: number };
};

/** The candidate's points total, what it is worth, and the Buy credit button. */
export function PointsBalance({ v, children }: { v: CreditView; children?: React.ReactNode }) {
  const worth = pointsWorth(v.balance, v.cost);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 220px", display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: "var(--muted)" }}>Points left</span>
        <span className={s.num} data-testid="points-balance" style={{ fontSize: 32, fontWeight: 700, letterSpacing: "-0.02em", color: "var(--ink)", lineHeight: 1.1 }}>
          {fmtInt(v.balance)} pts
        </span>
        <span className={s.num} style={{ fontSize: 14, color: "var(--ink-2)" }}>
          {fmtInt(v.free)} free · {fmtInt(v.purchased)} bought{worth ? ` · ${worth}` : ""}
        </span>
        {children}
      </div>
      <BuyCredit v={v} />
    </div>
  );
}

/** "Buy credit" button and its modal: a pack, or any amount from $1 to $200. */
export function BuyCredit({ v }: { v: CreditView }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [pack, setPack] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [err, setErr] = useState("");
  const [paying, setPaying] = useState(false);

  const start = () => {
    setPack(v.packs.find((p) => p.best_value)?.id ?? v.packs[0]?.id ?? null);
    setAmount("");
    setErr("");
    setOpen(true);
  };

  const sel = pack ? v.packs.find((p) => p.id === pack) : undefined;
  const cents = sel ? null : toCents(amount);
  const customOk = cents != null && cents >= CUSTOM_MIN * 100 && cents <= CUSTOM_MAX * 100;
  const points = sel ? sel.points : customOk ? pointsForCents(cents, v.pointsPerUsd) : 0;
  const price = sel ? money(sel.price_cents, sel.currency) : customOk ? money(cents, CUSTOM_CURRENCY) : "";
  const canPay = points > 0 && !paying;
  const worth = pointsWorth(points, v.cost);
  const rangeHelp = `${money(CUSTOM_MIN * 100)} to ${money(CUSTOM_MAX * 100)} · ${fmtInt(v.pointsPerUsd)} pts per ${money(100)}`;

  const pay = async () => {
    if (!sel && !customOk) return setErr(`Enter an amount from ${money(CUSTOM_MIN * 100)} to ${money(CUSTOM_MAX * 100)}.`);
    setPaying(true);
    const r = await checkoutAction(sel ? { packId: sel.id } : { amount: cents! / 100 });
    // On success the action redirects to the payment page.
    if (r && !r.ok) {
      setPaying(false);
      toast(r.error);
    }
  };

  return (
    <>
      <button type="button" className="tl-btn tl-btn-primary" onClick={start} aria-haspopup="dialog" data-testid="buy-credit">
        Buy credit
      </button>
      <Modal
        open={open}
        onClose={() => !paying && setOpen(false)}
        title="Buy credit"
        footer={
          <>
            <button type="button" className="tl-btn tl-btn-secondary" onClick={() => setOpen(false)} disabled={paying}>
              Cancel
            </button>
            <button type="button" className="tl-btn tl-btn-primary" aria-busy={paying} disabled={!canPay} onClick={pay} data-testid="buy-credit-pay">
              {price ? `Pay ${price}` : "Pay"}
            </button>
          </>
        }
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {v.packs.length ? (
            <div role="radiogroup" aria-label="Packs" style={{ display: "grid", gridTemplateColumns: `repeat(${Math.min(v.packs.length, 3)}, minmax(0, 1fr))`, gap: 8 }}>
              {v.packs.map((k) => (
                <label key={k.id} className={s.pack} style={{ padding: 12, gap: 4, flexDirection: "column", alignItems: "stretch", borderRadius: 12 }}>
                  <input
                    type="radio"
                    name="credit-pack"
                    className="tl-sr-only"
                    checked={k.id === pack}
                    onChange={() => {
                      setPack(k.id);
                      setAmount("");
                      setErr("");
                    }}
                  />
                  <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink)" }}>{fmtInt(k.points)} pts</span>
                  <span className={s.num} style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>
                    {money(k.price_cents, k.currency)}
                  </span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: k.best_value ? "var(--ok-ink)" : "var(--muted)" }}>{k.best_value ? `${k.name} · Popular` : k.name}</span>
                </label>
              ))}
            </div>
          ) : null}
          <Field label={v.packs.length ? "Or choose your own amount" : "Amount"} help={err ? undefined : rangeHelp} error={err || undefined}>
            <span style={{ position: "relative", display: "block" }}>
              <span aria-hidden="true" style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", fontSize: 15 }}>
                $
              </span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="10"
                value={amount}
                aria-invalid={!!err || undefined}
                data-testid="buy-credit-amount"
                style={{ width: "100%", paddingLeft: 24 }}
                onFocus={() => setPack(null)}
                onChange={(e) => {
                  setAmount(e.target.value.replace(/[^\d.]/g, ""));
                  setPack(null);
                  setErr("");
                }}
                onBlur={() => {
                  if (amount && !customOk) setErr(`Enter an amount from ${money(CUSTOM_MIN * 100)} to ${money(CUSTOM_MAX * 100)}.`);
                }}
              />
            </span>
          </Field>
          <div className={s.sum} style={{ borderBottom: "1px solid var(--line)", flexWrap: "wrap", gap: "4px 12px" }} aria-live="polite">
            <span style={{ flex: 1, color: "var(--ink-2)" }}>You get</span>
            <span className={s.num} data-testid="buy-credit-points" style={{ fontWeight: 700, color: "var(--ink)" }}>
              {fmtInt(points)} pts
            </span>
            {worth ? <span style={{ flexBasis: "100%", fontSize: 13, color: "var(--muted)" }}>{worth}</span> : null}
          </div>
          <p className="tl-help" style={{ margin: 0 }}>
            You&apos;ll pay on our payment partner&apos;s secure page, by card or mobile money.
          </p>
        </div>
      </Modal>
    </>
  );
}
