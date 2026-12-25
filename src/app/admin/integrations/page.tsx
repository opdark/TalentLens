import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { loadIntegrations } from "@/lib/admin/integrations";
import { IntegrationsView } from "@/components/admin/IntegrationsView";

export const metadata = { title: "Integrations" };

export default async function AdminIntegrationsPage() {
  await requireAdmin();
  return <IntegrationsView items={await loadIntegrations()} appUrl={env.appUrl} mocks={env.allowMocks} />;
}
