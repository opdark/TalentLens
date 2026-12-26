import { requireAdmin } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { listIntegrations } from "@/lib/integrations";
import { modelsFor } from "@/lib/admin/integration-specs";
import { AgentsView, type AgentRow } from "@/components/admin/AgentsView";
import { listServices } from "@/lib/ai/services";

export const metadata = { title: "AI agents" };

const ORDER = ["analyst", "interviewer", "evaluator", "reporter", "scenario_writer", "jd_writer"];

export default async function AdminAgentsPage() {
  await requireAdmin();
  const [{ data: agents }, integrations, services] = await Promise.all([db().from("agent_configs").select("*"), listIntegrations(), listServices()]);
  const connected = Object.fromEntries(integrations.map((i) => [i.id, i.status === "connected"]));
  const ai = integrations.filter((i) => i.category === "ai");
  const providers = ai.map((i) => ({
    id: i.id,
    name: i.name,
    connected: i.status === "connected",
    models: modelsFor(i.id, [i.config.default_model as string | undefined, ...Object.keys((i.config.prices as object) ?? {})]),
  }));
  const rows = ((agents ?? []) as AgentRow[]).sort((a, b) => ORDER.indexOf(a.agent) - ORDER.indexOf(b.agent));
  return <AgentsView agents={rows} providers={providers} services={services} connected={connected} />;
}
