"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Drawer, LogoMark, ThemeToggle, useConfirm } from "@/components/ui";
import s from "./site.module.css";

export type HeaderUser = { name: string; email: string; initials: string; home: string; role: string; points?: number } | null;

const NAV = [
  { href: "/", label: "Jobs", match: (p: string) => p === "/" || p.startsWith("/jobs") },
  { href: "/practice", label: "Practice", match: (p: string) => p.startsWith("/practice") },
  { href: "/for-employers", label: "For employers", match: (p: string) => p.startsWith("/for-employers") || p.startsWith("/pricing") || p.startsWith("/demo") },
];

export async function signOut() {
  await fetch("/sign-out", { method: "POST" });
  // Full reload so no signed-in state survives in memory.
  window.location.assign(window.location.origin);
}

export function HeaderBar({ user }: { user: HeaderUser }) {
  const path = usePathname() || "/";
  const [menu, setMenu] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const ask = useConfirm();
  const postJob = user?.role === "employer" ? "/employer/jobs/new" : "/employer/sign-up";

  const askSignOut = async () => {
    setMenu(false);
    setDrawer(false);
    if (await ask({ title: "Sign out?", body: "You will need to sign in again.", confirmLabel: "Sign out" })) await signOut();
  };

  return (
    <header className={s.header}>
      <div className={s.headerIn}>
        <Link href="/" aria-label="TalentLens home" className={s.brand}>
          <LogoMark />
          TalentLens
        </Link>
        <nav aria-label="Main" className={`${s.nav} ${s.desk}`}>
          {NAV.map((n) => (
            <Link key={n.label} href={n.href} className="tl-nav" aria-current={n.match(path) ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className={s.right}>
          <ThemeToggle />
          {user ? (
            <>
              <button
                type="button"
                className={`${s.avatar} ${s.desk}`}
                aria-label={`Account menu for ${user.name}`}
                aria-haspopup="menu"
                aria-expanded={menu}
                onClick={() => setMenu((m) => !m)}
              >
                {user.initials}
              </button>
              {menu ? (
                <>
                  <div className={s.scrim} onClick={() => setMenu(false)} />
                  <div role="menu" aria-label="Account" className={s.menu}>
                    <div className={s.who}>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{user.name}</span>
                      <span style={{ fontSize: 12, color: "var(--muted)" }}>{user.email}</span>
                    </div>
                    <Link role="menuitem" href={user.home} onClick={() => setMenu(false)}>
                      {user.role === "candidate" ? "My account" : "Dashboard"}
                    </Link>
                    {user.role === "candidate" ? (
                      <Link role="menuitem" href="/account?tab=points" onClick={() => setMenu(false)} className={s.pointsItem}>
                        Points left
                        <span className={s.pointsPill}>{(user.points ?? 0).toLocaleString("en-GB")} pts</span>
                      </Link>
                    ) : null}
                    <button type="button" role="menuitem" onClick={askSignOut}>
                      Sign out
                    </button>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <Link className={`tl-btn tl-btn-ghost ${s.desk}`} href={`/sign-in${path !== "/" ? `?next=${encodeURIComponent(path)}` : ""}`} style={{ color: "var(--ink)" }}>
              Sign in
            </Link>
          )}
          {user?.role !== "candidate" ? (
            <Link className={`tl-btn tl-btn-dark ${s.desk}`} href={postJob}>
              Post a job
            </Link>
          ) : null}
          <button type="button" className={`tl-icon-btn ${s.menuBtn}`} aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
        </div>
      </div>
      <Drawer
        open={drawer}
        onClose={() => setDrawer(false)}
        title="Menu"
        footer={
          <div style={{ display: "flex", flexDirection: "column", gap: 8, width: "100%" }}>
            {user ? (
              <button type="button" className="tl-btn tl-btn-secondary" onClick={askSignOut}>
                Sign out
              </button>
            ) : (
              <Link className="tl-btn tl-btn-secondary" href="/sign-in" onClick={() => setDrawer(false)}>
                Sign in
              </Link>
            )}
            {user?.role !== "candidate" ? (
              <Link className="tl-btn tl-btn-dark" href={postJob} onClick={() => setDrawer(false)}>
                Post a job
              </Link>
            ) : null}
          </div>
        }
      >
        <nav aria-label="Menu" className={s.drawerNav}>
          {NAV.map((n) => (
            <Link key={n.label} href={n.href} className="tl-nav" aria-current={n.match(path) ? "page" : undefined} onClick={() => setDrawer(false)}>
              {n.label}
            </Link>
          ))}
          {user ? (
            <Link href={user.home} className="tl-nav" aria-current={path.startsWith(user.home) ? "page" : undefined} onClick={() => setDrawer(false)}>
              {user.role === "candidate" ? "My account" : "Dashboard"}
            </Link>
          ) : null}
          {user?.role === "candidate" ? (
            <Link href="/account?tab=points" className={`tl-nav ${s.pointsItem}`} onClick={() => setDrawer(false)}>
              Points left
              <span className={s.pointsPill}>{(user.points ?? 0).toLocaleString("en-GB")} pts</span>
            </Link>
          ) : null}
        </nav>
      </Drawer>
      {ask.element}
    </header>
  );
}
