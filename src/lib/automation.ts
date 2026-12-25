import "server-only";
// CONTRACT (owned by the services workstream). Fires platform events to n8n (if connected).
// Fire-and-forget: never throws, never blocks the user. Each call counts as 1 automation execution.
export type PlatformEvent =
  | "application.created" | "application.shortlisted" | "interview.completed"
  | "report.ready" | "demo.requested" | "employer.approved";
export async function emit(_event: PlatformEvent, _payload: Record<string, unknown>, _ctx?: { orgId?: string | null }): Promise<void> {}
