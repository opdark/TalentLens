// Local test checkout (TL_ALLOW_MOCKS only). Shows a confirm page, marks the payment paid, credits, redirects back.
import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/lib/env";
import { getProfile } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { verifyAndCredit } from "@/lib/payments";

export const dynamic = "force-dynamic";

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

async function styles() {
  try {
    const dir = path.join(process.cwd(), "src/styles");
    return (await Promise.all(["theme.css", "components.css"].map((f) => readFile(path.join(dir, f), "utf8")))).join("\n");
  } catch {
    return "";
  }
}

async function load(reference: string | null) {
  if (!env.allowMocks || !reference) return { error: "Test payments are turned off.", status: 404 } as const;
  const { data: pay } = await db().from("payments").select("*, point_packs(name)").eq("reference", reference).maybeSingle();
  if (!pay || pay.provider !== "mock") return { error: "Payment not found.", status: 404 } as const;
  const me = await getProfile();
  if (!me || me.id !== pay.user_id) return { error: "Sign in with the account that started this payment.", status: 403 } as const;
  return { pay } as const;
}

function page(body: string, css: string) {
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Test payment · TalentLens</title><style>${css}
body{margin:0;font-family:Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
.wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;background:var(--soft)}
.box{width:100%;max-width:420px;display:flex;flex-direction:column;gap:16px}
.badge{align-self:flex-start;font-size:12px;font-weight:600;padding:4px 10px;border-radius:999px;background:var(--warn-tint);color:var(--warn-ink)}
.row{display:flex;justify-content:space-between;font-size:14px;color:var(--ink-2)}.row b{color:var(--ink)}
h1{margin:0;font-size:20px}p{margin:0;font-size:14px;color:var(--muted)}.acts{display:flex;gap:8px}.acts .tl-btn{flex:1}
</style><script>try{var t=localStorage.getItem('tl-theme');if(t)document.documentElement.setAttribute('data-theme',t)}catch(e){}</script></head>
<body class="tl-root"><div class="wrap"><div class="tl-card box">${body}</div></div>
<script>document.body.setAttribute('data-theme',document.documentElement.getAttribute('data-theme')||'light')</script></body></html>`;
}

export async function GET(req: NextRequest) {
  const reference = req.nextUrl.searchParams.get("reference");
  const r = await load(reference);
  const css = await styles();
  if ("error" in r) return new NextResponse(page(`<h1>Test payment</h1><p>${esc(r.error ?? "")}</p>`, css), { status: r.status, headers: { "content-type": "text/html; charset=utf-8" } });
  const { pay } = r;
  const packName = (pay.point_packs as { name: string } | null)?.name;
  const amount = `${pay.currency} ${(pay.amount_cents / 100).toFixed(2)}`;
  const done = pay.status !== "pending";
  const body = `<span class="badge">Test payment</span><h1>${esc(packName ? `${packName} pack` : "Custom amount")}</h1>
<p>No money moves. This page stands in for the payment provider while testing.</p>
<div class="row"><span>Points</span><b>${pay.points}</b></div><div class="row"><span>Amount</span><b>${esc(amount)}</b></div>
${done ? `<p>This payment is already ${esc(pay.status === "success" ? "paid" : pay.status)}.</p><a class="tl-btn tl-btn-primary" href="${esc(`${env.appUrl}/account?tab=points&paid=${encodeURIComponent(pay.reference)}`)}">Back to points</a>` : `<form method="post" class="acts">
<input type="hidden" name="reference" value="${esc(pay.reference)}">
<button class="tl-btn tl-btn-secondary" name="action" value="cancel" data-testid="mock-pay-cancel">Cancel</button>
<button class="tl-btn tl-btn-primary" name="action" value="pay" data-testid="mock-pay-confirm">Pay ${esc(amount)}</button></form>`}`;
  return new NextResponse(page(body, css), { headers: { "content-type": "text/html; charset=utf-8" } });
}

export async function POST(req: NextRequest) {
  const form = await req.formData();
  const reference = String(form.get("reference") ?? "");
  const r = await load(reference);
  if ("error" in r) return NextResponse.json({ error: r.error }, { status: r.status });
  const raw = { ...((r.pay.raw ?? {}) as Record<string, unknown>) };
  if (form.get("action") === "pay") raw.mock_paid = true;
  else raw.mock_cancelled = true;
  await db().from("payments").update({ raw: raw as never }).eq("reference", reference).eq("status", "pending");
  await verifyAndCredit(reference);
  const back = form.get("action") === "pay" ? `paid=${encodeURIComponent(reference)}` : "cancelled=1";
  return NextResponse.redirect(`${env.appUrl}/account?tab=points&${back}`, 303);
}
