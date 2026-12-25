import { requireAdmin } from "@/lib/auth";
import { loadUsage, type Period } from "@/lib/admin/usage";
import { UsageView } from "@/components/admin/UsageView";

export const metadata = { title: "Clients and usage" };

export default async function AdminUsagePage({ searchParams }: { searchParams: Promise<{ period?: string }> }) {
  await requireAdmin();
  const { period } = await searchParams;
  const p: Period = period === "last" || period === "q" ? period : "this";
  return <UsageView data={await loadUsage(p)} />;
}
