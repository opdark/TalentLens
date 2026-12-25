import Link from "next/link";
import type { ReactNode } from "react";
import { LogoMark, ThemeToggle } from "@/components/ui";
import "./interview.css";

/** Slim header used by Setup, Check and the completion screens. */
export function PageHeader({ sub, children, wide }: { sub: ReactNode; children?: ReactNode; wide?: boolean }) {
  return (
    <header className="tl-iv-head">
      <div className="tl-iv-bar" style={{ maxWidth: wide ? 1240 : 1180, flexWrap: "wrap" }}>
        <Link href="/" className="tl-iv-brand" aria-label="TalentLens home">
          <LogoMark size={26} />
          <span>TalentLens</span>
        </Link>
        <span style={{ width: 1, height: 20, background: "var(--line)" }} className="tl-iv-hide-sm" />
        <span style={{ fontSize: 14, color: "var(--muted)", flex: "1 1 200px", minWidth: 0 }}>{sub}</span>
        <ThemeToggle />
        {children}
      </div>
    </header>
  );
}
