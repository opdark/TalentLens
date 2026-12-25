import "server-only";
// CONTRACT (owned by the services workstream). Sends an SMS through the active SMS integration.
// In local dev with no key, logs the message to the server console and returns { mocked: true }.
export async function sendSms(_to: string, _body: string): Promise<{ ok: boolean; mocked: boolean }> {
  throw new Error("sms.sendSms not implemented yet");
}
