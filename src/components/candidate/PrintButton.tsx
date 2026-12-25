"use client";

/** Saves the page as PDF through the browser's print dialog. */
export function PrintButton() {
  return (
    <button type="button" className="tl-btn tl-btn-secondary" onClick={() => window.print()}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
      </svg>
      Download PDF
    </button>
  );
}
