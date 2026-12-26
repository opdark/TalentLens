import { requireAdmin } from "@/lib/auth";
import { env } from "@/lib/env";
import { loadIntegrations } from "@/lib/admin/integrations";
import { IntegrationsView } from "@/components/admin/IntegrationsView";
import { JobSourcesView } from "@/components/admin/JobSourcesView";
import { loadJobSources } from "@/lib/jobsources/admin";

export const metadata = { title: "Integrations" };

export default async function AdminIntegrationsPage() {
  await requireAdmin();
  const [items, sources] = await Promise.all([loadIntegrations(), loadJobSources()]);
  return (
    <>
      <IntegrationsView items={items} appUrl={env.appUrl} mocks={env.allowMocks} />
      <JobSourcesView rows={sources.rows} hours={sources.hours} />
    </>
  );
}
