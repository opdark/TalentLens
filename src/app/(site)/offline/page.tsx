import { RetryButton } from "./RetryButton";

export const metadata = { title: "You're offline" };

export default function Offline() {
  return (
    <main style={{ maxWidth: 420, margin: "0 auto", padding: "64px 22px", display: "flex", flexDirection: "column", gap: 24, alignItems: "stretch" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, textAlign: "center" }}>
        <span aria-hidden="true" style={{ width: 112, height: 112, borderRadius: "50%", background: "var(--soft-2)", display: "flex", alignItems: "center", justifyContent: "center", marginBottom: 8 }}>
          <span className="tl-signal" data-level="0" style={{ transform: "scale(3.2)" }}>
            <i />
            <i />
            <i />
            <i />
          </span>
        </span>
        <h1 className="tl-h2" style={{ fontSize: 20 }}>
          You&apos;re offline
        </h1>
        <span style={{ fontSize: 14, color: "var(--muted)" }}>Check your connection, then try again.</span>
      </div>
      <RetryButton />
    </main>
  );
}
