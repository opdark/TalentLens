"use client";
import { ViewTransition } from "react";

/**
 * Subtle page change: the old page fades out quickly, the new one fades in with a small rise.
 * Used from template.tsx files (they remount per navigation, so enter/exit fire) placed inside
 * each layout, so headers and sidebars stay still. Styles: .tl-page-in / .tl-page-out in globals.css.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  return (
    <ViewTransition enter="tl-page-in" exit="tl-page-out" default="none">
      <div className="tl-page-body">{children}</div>
    </ViewTransition>
  );
}
