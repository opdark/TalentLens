"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Drawer, LogoMark } from "@/components/ui";
import { DashUser, type DashUserInfo } from "@/components/dash/DashUser";
import { CollapseButton, DashNavLink, useSideCollapsed } from "@/components/dash/nav";
import { Icon } from "./bits";
import "./admin.css";

const NAV = [
  { href: "/admin", label: "Approvals", icon: "approvals" },
  { href: "/admin/usage", label: "Clients and usage", icon: "usage" },
  { href: "/admin/pricing", label: "Pricing", icon: "pricing" },
  { href: "/admin/integrations", label: "Integrations", icon: "integrations" },
  { href: "/admin/agents", label: "AI agents", icon: "agents" },
  { href: "/admin/apps", label: "Chat apps", icon: "apps" },
];

function NavLinks({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  return (
    <>
      {NAV.map((n) => {
        const on = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
        return <DashNavLink key={n.href} href={n.href} label={n.label} icon={n.icon} current={on} onClick={onNavigate} />;
      })}
    </>
  );
}

export function AdminShell({ user, children }: { user: DashUserInfo; children: ReactNode }) {
  const path = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  const [collapsed, toggleSide] = useSideCollapsed();
  return (
    <div className="adm-shell tl-dash" data-collapsed={collapsed}>
      <aside className="adm-side tl-dash-side">
        <Link href="/admin" className="adm-brand tl-dash-brand">
          <LogoMark />
          <span className="tl-dash-brand-name">
            <b>TalentLens</b>
            <span>Admin</span>
          </span>
        </Link>
        <nav aria-label="Admin" className="adm-nav">
          <NavLinks path={path} />
        </nav>
        <div className="tl-dash-side-user">
          <DashUser user={user} />
        </div>
        <button type="button" className="tl-icon-btn adm-menu" aria-label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(true)}>
          <Icon.menu />
        </button>
      </aside>
      <main id="main" className="adm-main tl-dash-main">
        <header className="tl-dash-top">
          <CollapseButton collapsed={collapsed} onToggle={toggleSide} />
          <DashUser user={user} />
        </header>
        {children}
      </main>
      <div className="adm-navdrawer">
        <Drawer open={navOpen} onClose={() => setNavOpen(false)} title="Menu">
          <nav aria-label="Admin menu" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <NavLinks path={path} onNavigate={() => setNavOpen(false)} />
          </nav>
        </Drawer>
      </div>
    </div>
  );
}
