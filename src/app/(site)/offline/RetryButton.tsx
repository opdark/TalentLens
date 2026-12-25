"use client";
import { useEffect, useState } from "react";

export function RetryButton() {
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const back = () => window.location.reload();
    window.addEventListener("online", back);
    return () => window.removeEventListener("online", back);
  }, []);
  return (
    <button
      type="button"
      className="tl-btn tl-btn-secondary"
      aria-busy={busy}
      style={{ width: "100%" }}
      onClick={() => {
        setBusy(true);
        window.location.reload();
      }}
    >
      Try again
    </button>
  );
}
