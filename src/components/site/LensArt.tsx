/** The hero lens visual from the approved design (decorative). */
export function LensArt({ chips = true }: { chips?: boolean }) {
  return (
    <div className="tl-lens" aria-hidden="true" style={{ maxWidth: 360 }}>
      <span className="tl-lens-ring" />
      <span className="tl-lens-ring" />
      <span className="tl-lens-ring" />
      <span className="tl-lens-sweep" />
      <span className="tl-lens-core">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="11" cy="11" r="6.5" />
          <path d="M16 16l4.5 4.5" />
        </svg>
      </span>
      {chips ? (
        <>
          <span className="tl-lens-chip" style={{ top: "6%", left: "-10%" }}>
            <span style={{ width: 8, height: 8, borderRadius: "50%", background: "var(--ok-ink)", flex: "none" }} />
            <span style={{ color: "var(--ink-2)" }}>
              CV fit · <b style={{ color: "var(--ok-ink)" }}>82 Strong</b>
            </span>
          </span>
          <span className="tl-lens-chip" style={{ top: "47%", right: "-20%" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" style={{ color: "var(--accent-ink)" }}>
              <rect x="9" y="3" width="6" height="11" rx="3" />
              <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
            </svg>
            <span style={{ color: "var(--ink-2)" }}>
              Mock interview · <b style={{ color: "var(--accent-ink)" }}>Ready</b>
            </span>
          </span>
          <span className="tl-lens-chip" style={{ bottom: "6%", left: "-6%" }}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" style={{ color: "var(--ok-ink)" }}>
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            <span style={{ color: "var(--ink-2)" }}>
              Registered Nurse, ICU · <b style={{ color: "var(--ok-ink)" }}>Shortlisted</b>
            </span>
          </span>
        </>
      ) : null}
    </div>
  );
}
