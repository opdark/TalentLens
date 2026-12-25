import type { ReactNode } from "react";
import "@/components/employer/employer.css";

// Employer area. The workspace pages live in the (workspace) group with the sidebar shell;
// sign-up and onboarding render on their own.
export default function EmployerLayout({ children }: { children: ReactNode }) {
  return <>{children}</>;
}
