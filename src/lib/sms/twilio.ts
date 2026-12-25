import "server-only";
import { field } from "@/lib/payments/fields";
import type { SmsIntegration, SmsProvider } from "./types";

// POST https://api.twilio.com/2010-04-01/Accounts/{AccountSid}/Messages.json, form-encoded To/From|MessagingServiceSid/Body,
// HTTP Basic auth (Account SID + Auth Token, or API key SID + secret with account_sid in the path).
export function twilio(it: SmsIntegration): SmsProvider | null {
  const sid = field(it, "account_sid");
  const user = field(it, "api_key_sid") ?? sid;
  const pass = field(it, "api_key_secret", "auth_token");
  const from = field(it, "from", "from_number");
  const service = field(it, "messaging_service_sid");
  if (!sid || !user || !pass || (!from && !service)) return null;
  return {
    id: "twilio",
    async send(to, body) {
      const form = new URLSearchParams({ To: to, Body: body });
      if (service) form.set("MessagingServiceSid", service);
      else form.set("From", from!);
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
        method: "POST",
        headers: { Authorization: `Basic ${Buffer.from(`${user}:${pass}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: form,
      });
      const json = (await res.json().catch(() => ({}))) as { sid?: string; message?: string };
      return res.ok ? { ok: true, id: json.sid } : { ok: false, error: json.message ?? `Twilio ${res.status}` };
    },
  };
}
