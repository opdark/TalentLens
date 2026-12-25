"use client";
import "./employer.css";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Drawer, LogoMark, ThemeToggle } from "@/components/ui";
import { InfoIcon, MenuIcon } from "./icons";

const NAV = [
  { href: "/employer", label: "Jobs", match: (p: string) => p === "/employer" || p === "/employer/jobs/new" || /^\/employer\/jobs\/[^/]+$/.test(p) },
  { href: "/employer/candidates", label: "Candidates", match: (p: string) => p.startsWith("/employer/candidates") || p.startsWith("/employer/reports") },
  { href: "/employer/designs", label: "Interview designs", match: (p: string) => p.startsWith("/employer/designs") || /^\/employer\/jobs\/[^/]+\/design/.test(p) },
  { href: "/employer/settings", label: "Settings", match: (p: string) => p.startsWith("/employer/settings") },
];

function NavLinks({ path, onPick }: { path: string; onPick?: () => void }) {
  return (
    <>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} className="tl-side-nav" aria-current={n.match(path) ? "page" : undefined} onClick={onPick}>
          {n.label}
        </Link>
      ))}
    </>
  );
}

export function EmployerShell({ orgName, pending, children }: { orgName: string; pending: boolean; children: ReactNode }) {
  const path = usePathname() ?? "/employer";
  const [open, setOpen] = useState(false);
  return (
    <div className="emp-shell">
      <aside className="emp-side">
        <Link href="/employer" className="emp-brand">
          <LogoMark />
          <span className="emp-brand-name">
            <b>TalentLens</b>
            <span>{orgName}</span>
          </span>
        </Link>
        <nav aria-label="Employer" className="emp-nav">
          <NavLinks path={path} />
        </nav>
        <div className="emp-theme">
          <span className="emp-theme-label">Theme</span>
          <ThemeToggle />
        </div>
        <div className="emp-side-foot">
          <a href="/sign-out" className="tl-side-nav">Sign out</a>
        </div>
        <button type="button" className="tl-icon-btn emp-menu" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <MenuIcon />
        </button>
      </aside>
      <main id="main" className="emp-main">
        {pending ? (
          <div className="emp-banner" role="status">
            <InfoIcon />
            <span>Your workspace is being reviewed. You can draft jobs; publishing and candidates open after approval.</span>
          </div>
        ) : null}
        {children}
      </main>
      {open ? <MobileNav path={path} onClose={() => setOpen(false)} /> : null}
    </div>
  );
}

function MobileNav({ path, onClose }: { path: string; onClose: () => void }) {
  return (
    <div className="emp-navwrap">
      <Drawer open onClose={onClose} title="Menu">
        <nav aria-label="Employer menu" style={{ display: "flex", flexDirection: "column", gap: 2, margin: -8 }}>
          <NavLinks path={path} onPick={onClose} />
          <a href="/sign-out" className="tl-side-nav">Sign out</a>
        </nav>
      </Drawer>
    </div>
  );
}
