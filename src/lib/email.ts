import "server-only";
// CONTRACT (owned by the services workstream). Sends a transactional email via the SMTP integration.
// Local dev: Supabase's Mailpit (http://127.0.0.1:54324) or console log when not configured.
export async function sendEmail(_o: { to: string; subject: string; text: string; html?: string }): Promise<{ ok: boolean; mocked: boolean }> {
  return { ok: true, mocked: true };
}
