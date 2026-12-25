"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Modal, useToast } from "@/components/ui";
import { sendCodeAction, verifyCodeAction } from "@/app/account/actions";
import s from "./candidate.module.css";

const EMPTY = ["", "", "", "", "", ""];

export function PhoneVerify({ open, onClose, initialPhone, freePoints }: { open: boolean; onClose: () => void; initialPhone: string; freePoints: number }) {
  const toast = useToast();
  const router = useRouter();
  const [phone, setPhone] = useState(initialPhone);
  const [sent, setSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [code, setCode] = useState<string[]>(EMPTY);
  const [busy, setBusy] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const close = () => {
    setSent(false);
    setCode(EMPTY);
    setError(null);
    setWait(0);
    onClose();
  };

  const send = async () => {
    setBusy("send");
    setError(null);
    const r = await sendCodeAction(phone);
    setBusy(null);
    if (!r.ok) return setError(r.error);
    setPhone(r.phone);
    setSent(true);
    setWait(30);
    setCode(EMPTY);
    toast(r.devCode ? `Test mode: your code is ${r.devCode}` : `Code sent to ${r.phone}`);
    setTimeout(() => boxes.current[0]?.focus(), 50);
  };

  const verify = async () => {
    setBusy("verify");
    setError(null);
    const r = await verifyCodeAction(code.join(""));
    setBusy(null);
    if (!r.ok) return setError(r.error);
    toast(r.granted ? `Phone verified · ${freePoints} free points added` : "Phone verified");
    close();
    router.refresh();
  };

  const setDigit = (i: number, raw: string) => {
    const digits = raw.replace(/\D/g, "");
    if (digits.length > 1) {
      // pasted a whole code
      const next = EMPTY.map((_, k) => digits[k] ?? "");
      setCode(next);
      boxes.current[Math.min(digits.length, 6) - 1]?.focus();
      return;
    }
    const next = code.slice();
    next[i] = digits;
    setCode(next);
    if (digits && i < 5) boxes.current[i + 1]?.focus();
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Verify your phone"
      footer={
        <>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={close}>
            Cancel
          </button>
          <button type="button" className="tl-btn tl-btn-primary" disabled={code.join("").length < 6 || busy === "verify"} aria-busy={busy === "verify"} onClick={verify}>
            Verify
          </button>
        </>
      }
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <label className="tl-label" style={{ flex: "1 1 180px", display: "flex", flexDirection: "column", gap: 6 }}>
            Phone
            <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+233 24 555 0142" />
          </label>
          <button type="button" className="tl-btn tl-btn-secondary" onClick={send} disabled={sent || busy === "send"} aria-busy={busy === "send"}>
            Send code
          </button>
        </div>
        {sent ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span className="tl-label" id="vf-code-label">
              6-digit code
            </span>
            <div className={s.code} role="group" aria-labelledby="vf-code-label">
              {code.map((v, i) => (
                <input
                  key={i}
                  ref={(el) => {
                    boxes.current[i] = el;
                  }}
                  type="text"
                  inputMode="numeric"
                  autoComplete={i === 0 ? "one-time-code" : "off"}
                  maxLength={i === 0 ? 6 : 1}
                  value={v}
                  aria-label={`Digit ${i + 1}`}
                  onChange={(e) => setDigit(i, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Backspace" && !code[i] && i > 0) boxes.current[i - 1]?.focus();
                    if (e.key === "Enter" && code.join("").length === 6) verify();
                  }}
                />
              ))}
            </div>
            {wait > 0 ? (
              <span className="tl-help" style={{ minHeight: 40, display: "flex", alignItems: "center" }}>
                Resend in 0:{String(wait).padStart(2, "0")}
              </span>
            ) : (
              <button type="button" className="tl-btn tl-btn-ghost tl-btn-sm" onClick={send} style={{ alignSelf: "flex-start" }}>
                Resend code
              </button>
            )}
          </div>
        ) : null}
        {error ? (
          <span className="tl-error" role="alert">
            {error}
          </span>
        ) : null}
      </div>
    </Modal>
  );
}
