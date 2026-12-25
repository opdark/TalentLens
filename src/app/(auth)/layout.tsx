import Link from "next/link";
import { LogoMark, ThemeToggle } from "@/components/ui";
import s from "./auth.module.css";

const PROOFS: [string, React.ReactNode][] = [
  ["CV fit score in seconds", <path key="a" d="M5 12.5l4.5 4.5L19 7.5" />],
  ["Practise with a voice AI interviewer", <path key="b" d="M9 3h6v11a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v3" />],
  ["Employers see skills, not keywords", <path key="c" d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z" />],
];

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={s.grid}>
      <aside className={s.brand} aria-label="About TalentLens">
        <Link href="/" aria-label="TalentLens home" className={s.logo}>
          <LogoMark />
          TalentLens
        </Link>
        <div style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", gap: 28, maxWidth: 480 }}>
          <p className={s.claim}>Find the role. Prove your fit.</p>
          <ul className={s.proofs}>
            {PROOFS.map(([label, icon]) => (
              <li key={label}>
                <span className={s.proofIcon}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    {icon}
                  </svg>
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <span style={{ fontSize: 13, color: "var(--muted)" }}>© 2026 TalentLens</span>
      </aside>
      <main id="main" className={s.col}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <Link className={`${s.logo} ${s.phoneLogo}`} href="/" aria-label="TalentLens home">
            <LogoMark />
            TalentLens
          </Link>
          <span style={{ marginLeft: "auto" }}>
            <ThemeToggle />
          </span>
        </div>
        <div className={s.center}>
          <div className={s.box}>{children}</div>
        </div>
      </main>
    </div>
  );
}
