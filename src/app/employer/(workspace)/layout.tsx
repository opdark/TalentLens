import type { ReactNode } from "react";
import { requireEmployer } from "@/lib/auth";
import { EmployerShell } from "@/components/employer/Shell";
import { initials } from "@/lib/candidate/format";

// The signed-in employer workspace: sidebar shell plus the pending-approval banner.
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const ctx = await requireEmployer();
  const name = ctx.profile.full_name || ctx.profile.email;
  const user = { name, email: ctx.profile.email, initials: initials(name), role: ctx.org.name, settingsHref: "/employer/settings" };
  return (
    <EmployerShell orgName={ctx.org.name} pending={ctx.org.status !== "approved"} user={user}>
      {children}
    </EmployerShell>
  );
}
