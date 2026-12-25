"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Drawer, Logo, ThemeToggle } from "@/components/ui";
import { Icon } from "./bits";
import "./admin.css";

const NAV = [
  { href: "/admin", label: "Approvals" },
  { href: "/admin/usage", label: "Clients and usage" },
  { href: "/admin/pricing", label: "Pricing" },
  { href: "/admin/integrations", label: "Integrations" },
  { href: "/admin/agents", label: "AI agents" },
];

function NavLinks({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  return (
    <>
      {NAV.map((n) => {
        const on = n.href === "/admin" ? path === "/admin" : path.startsWith(n.href);
        return (
          <Link key={n.href} href={n.href} className="tl-side-nav" aria-current={on ? "page" : undefined} onClick={onNavigate}>
            {n.label}
          </Link>
        );
      })}
    </>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const [navOpen, setNavOpen] = useState(false);
  return (
    <div className="adm-shell">
      <aside className="adm-side">
        <Link href="/admin" className="adm-brand">
          <Logo sub="Admin" />
        </Link>
        <nav aria-label="Admin" className="adm-nav">
          <NavLinks path={path} />
        </nav>
        <div className="adm-theme">
          <span className="adm-theme-label">Theme</span>
          <ThemeToggle />
        </div>
        <button type="button" className="tl-icon-btn adm-menu" aria-label="Open menu" aria-expanded={navOpen} onClick={() => setNavOpen(true)}>
          <Icon.menu />
        </button>
      </aside>
      <main id="main" className="adm-main">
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
