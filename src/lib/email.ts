import "server-only";
// CONTRACT (owned by the services workstream). Sends a transactional email via the SMTP integration.
// Local dev: Supabase's Mailpit (http://127.0.0.1:54324) or console log when not configured.
//
// Dev fallback order when SMTP is not configured and mocks are allowed:
//   1. Mailpit SMTP on 127.0.0.1:${MAILPIT_SMTP_PORT:-54325} (needs "smtp_port": 54325 in supabase/config.jsonc)
//   2. Mailpit's HTTP send API on 127.0.0.1:54324 (always available with `supabase start`)
//   3. console.info
import nodemailer from "nodemailer";
import { env } from "@/lib/env";
import { getIntegration } from "@/lib/integrations";
import { recordUsage } from "@/lib/usage";
import { field } from "@/lib/payments/fields";

type Mail = { to: string; subject: string; text: string; html?: string };
const DEFAULT_FROM = "TalentLens <no-reply@talentlens.app>";

function parseFrom(from: string) {
  const m = from.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return m ? { Name: m[1].replace(/^"|"$/g, ""), Email: m[2] } : { Name: "", Email: from.trim() };
}

async function viaSmtp(opts: { host: string; port: number; secure: boolean; user?: string; pass?: string }, from: string, o: Mail) {
  const t = nodemailer.createTransport({
    host: opts.host,
    port: opts.port,
    secure: opts.secure,
    auth: opts.user ? { user: opts.user, pass: opts.pass ?? "" } : undefined,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
  await t.sendMail({ from, to: o.to, subject: o.subject, text: o.text, html: o.html });
}

async function viaMailpitApi(from: string, o: Mail) {
  const base = process.env.MAILPIT_URL || "http://127.0.0.1:54324";
  const res = await fetch(`${base}/api/v1/send`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ From: parseFrom(from), To: [{ Email: o.to }], Subject: o.subject, Text: o.text, HTML: o.html ?? "" }),
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`Mailpit ${res.status}: ${await res.text()}`);
}

export async function sendEmail(o: { to: string; subject: string; text: string; html?: string }): Promise<{ ok: boolean; mocked: boolean }> {
  const it = await getIntegration("smtp").catch(() => null);
  const host = field(it, "host");
  if (it && host) {
    const from = field(it, "from") ?? DEFAULT_FROM;
    const port = Number(field(it, "port") ?? 587);
    const secureCfg = field(it, "secure");
    try {
      await viaSmtp({ host, port, secure: secureCfg ? secureCfg === "true" : port === 465, user: field(it, "user", "username"), pass: field(it, "password", "pass") }, from, o);
      await recordUsage({}, { service: "email", provider: "smtp", purpose: "email.send", units: { emails: 1 }, costUsd: 0 }).catch(() => {});
      return { ok: true, mocked: false };
    } catch (e) {
      console.error("[email] SMTP send failed", e);
      return { ok: false, mocked: false };
    }
  }

  if (!env.allowMocks) {
    console.error("[email] SMTP is not configured; email not sent:", o.subject);
    return { ok: false, mocked: false };
  }
  try {
    await viaSmtp({ host: "127.0.0.1", port: Number(process.env.MAILPIT_SMTP_PORT || 54325), secure: false }, DEFAULT_FROM, o);
    return { ok: true, mocked: true };
  } catch {
    try {
      await viaMailpitApi(DEFAULT_FROM, o);
      return { ok: true, mocked: true };
    } catch (e) {
      console.info(`[email:mock] to ${o.to}: ${o.subject}\n${o.text}`, e instanceof Error ? `(${e.message})` : "");
      return { ok: true, mocked: true };
    }
  }
}

/* ---------- Branded template ---------- */

const escHtml = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * A plain, branded email: logo mark, a heading, short paragraphs and at most one button.
 * Returns both html and text; pass them straight to sendEmail({ to, subject, ...emailTemplate(...) }).
 */
export function emailTemplate(o: { heading: string; paragraphs: string[]; button?: { label: string; url: string }; footer?: string }): { html: string; text: string } {
  const accent = "#4F46E5";
  const ink = "#0F1222";
  const muted = "#5B6172";
  const footer = o.footer ?? "You are getting this email because you have a TalentLens account.";
  const paras = o.paragraphs.map((p) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55;color:${ink}">${escHtml(p)}</p>`).join("");
  const button = o.button
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:8px 0 18px"><tr><td style="border-radius:10px;background:${accent}">
<a href="${escHtml(o.button.url)}" style="display:inline-block;padding:12px 20px;font-size:14px;font-weight:600;color:#FFFFFF;text-decoration:none;border-radius:10px">${escHtml(o.button.label)}</a></td></tr></table>`
    : "";
  const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#F7F8FB;font-family:Inter,-apple-system,'Segoe UI',Roboto,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F7F8FB;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border:1px solid #E6E8EC;border-radius:14px">
<tr><td style="padding:24px 28px 8px"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td style="width:28px;height:28px;border-radius:8px;background:${accent};text-align:center;vertical-align:middle">
<span style="display:inline-block;width:10px;height:10px;border:2.5px solid #FFFFFF;border-radius:50%;margin-top:2px"></span></td>
<td style="padding-left:10px;font-size:17px;font-weight:700;color:${ink}">TalentLens</td></tr></table></td></tr>
<tr><td style="padding:16px 28px 12px"><h1 style="margin:0 0 14px;font-size:20px;line-height:1.3;color:${ink}">${escHtml(o.heading)}</h1>${paras}${button}</td></tr>
<tr><td style="padding:14px 28px 22px;border-top:1px solid #E6E8EC;font-size:12px;line-height:1.5;color:${muted}">${escHtml(footer)}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [o.heading, "", ...o.paragraphs.flatMap((p) => [p, ""]), ...(o.button ? [`${o.button.label}: ${o.button.url}`, ""] : []), "—", footer].join("\n");
  return { html, text };
}
