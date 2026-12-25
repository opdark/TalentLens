import type { ReactNode } from "react";
import { requireEmployer } from "@/lib/auth";
import { EmployerShell } from "@/components/employer/Shell";

// The signed-in employer workspace: sidebar shell plus the pending-approval banner.
export default async function WorkspaceLayout({ children }: { children: ReactNode }) {
  const ctx = await requireEmployer();
  return (
    <EmployerShell orgName={ctx.org.name} pending={ctx.org.status !== "approved"}>
      {children}
    </EmployerShell>
  );
}
