"use client";
import "./employer.css";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Drawer, LogoMark } from "@/components/ui";
import { DashUser, type DashUserInfo } from "@/components/dash/DashUser";
import { CollapseButton, DashNavLink, useSideCollapsed } from "@/components/dash/nav";
import { InfoIcon, MenuIcon } from "./icons";

const NAV = [
  { href: "/employer", label: "Jobs", icon: "jobs", match: (p: string) => p === "/employer" || p === "/employer/jobs" || p === "/employer/jobs/new" || /^\/employer\/jobs\/[^/]+(\/edit)?$/.test(p) },
  { href: "/employer/candidates", label: "Candidates", icon: "candidates", match: (p: string) => p.startsWith("/employer/candidates") || p.startsWith("/employer/reports") },
  { href: "/employer/designs", label: "Interview designs", icon: "designs", match: (p: string) => p.startsWith("/employer/designs") || /^\/employer\/jobs\/[^/]+\/design/.test(p) },
  { href: "/employer/settings", label: "Settings", icon: "settings", match: (p: string) => p.startsWith("/employer/settings") },
];

function NavLinks({ path, onPick }: { path: string; onPick?: () => void }) {
  return (
    <>
      {NAV.map((n) => (
        <DashNavLink key={n.href} href={n.href} label={n.label} icon={n.icon} current={n.match(path)} onClick={onPick} />
      ))}
    </>
  );
}

export function EmployerShell({ orgName, pending, user, children }: { orgName: string; pending: boolean; user: DashUserInfo; children: ReactNode }) {
  const path = usePathname() ?? "/employer";
  const [open, setOpen] = useState(false);
  const [collapsed, toggleSide] = useSideCollapsed();
  return (
    <div className="emp-shell tl-dash" data-collapsed={collapsed}>
      <aside className="emp-side tl-dash-side">
        <Link href="/employer" className="emp-brand tl-dash-brand">
          <LogoMark />
          <span className="tl-dash-brand-name">
            <b>TalentLens</b>
            <span>{orgName}</span>
          </span>
        </Link>
        <nav aria-label="Employer" className="emp-nav">
          <NavLinks path={path} />
        </nav>
        <div className="tl-dash-side-user">
          <DashUser user={user} />
        </div>
        <button type="button" className="tl-icon-btn emp-menu" aria-label="Open menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <MenuIcon />
        </button>
      </aside>
      <main id="main" className="emp-main tl-dash-main">
        <header className="tl-dash-top">
          <CollapseButton collapsed={collapsed} onToggle={toggleSide} />
          <DashUser user={user} />
        </header>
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
        </nav>
      </Drawer>
    </div>
  );
}
