import { requireAdmin } from "@/lib/auth";
import { loadApprovals } from "@/lib/admin/approvals";
import { ApprovalsView } from "@/components/admin/ApprovalsView";

export const metadata = { title: "Approvals" };

export default async function AdminApprovalsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireAdmin();
  const [{ tab }, data] = await Promise.all([searchParams, loadApprovals()]);
  return <ApprovalsView {...data} initialTab={tab} />;
}
