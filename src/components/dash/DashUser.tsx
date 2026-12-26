"use client";
import Link from "next/link";
import { useState } from "react";
import { ThemeToggle, useConfirm } from "@/components/ui";
import { signOut } from "@/components/site/HeaderBar";

export type DashUserInfo = { name: string; email: string; initials: string; role: string; settingsHref?: string };

/** Theme toggle and profile menu for the dashboard header (admin and employer). */
export function DashUser({ user }: { user: DashUserInfo }) {
  const [open, setOpen] = useState(false);
  const ask = useConfirm();
  const askSignOut = async () => {
    setOpen(false);
    if (await ask({ title: "Sign out?", body: "You will need to sign in again.", confirmLabel: "Sign out" })) await signOut();
  };
  return (
    <div className="tl-dash-user">
      <ThemeToggle />
      <button type="button" className="tl-dash-avatar" aria-label={`Account menu for ${user.name}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {user.initials}
      </button>
      {open ? (
        <>
          <div className="tl-dash-scrim" onClick={() => setOpen(false)} />
          <div role="menu" aria-label="Account" className="tl-dash-menu">
            <div className="tl-dash-who">
              <b>{user.name}</b>
              <span>{user.email}</span>
              <span>{user.role}</span>
            </div>
            {user.settingsHref ? (
              <Link role="menuitem" href={user.settingsHref} onClick={() => setOpen(false)}>
                Settings
              </Link>
            ) : null}
            <Link role="menuitem" href="/" onClick={() => setOpen(false)}>
              View site
            </Link>
            <button type="button" role="menuitem" onClick={askSignOut}>
              Sign out
            </button>
          </div>
        </>
      ) : null}
      {ask.element}
    </div>
  );
}
