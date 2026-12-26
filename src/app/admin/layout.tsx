import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";
import { initials } from "@/lib/candidate/format";

export const metadata: Metadata = { title: { default: "Admin", template: "%s · Admin · TalentLens" }, robots: { index: false } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const p = await requireAdmin();
  const name = p.full_name || p.email;
  return <AdminShell user={{ name, email: p.email, initials: initials(name), role: "Platform admin" }}>{children}</AdminShell>;
}
