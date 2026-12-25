// POST /api/google/drive-upload {application_id} — called by n8n (signed). Copies the applicant's CV from
// platform storage into the job's folder in the employer's Google Drive. Returns { file_id, link }.
import { NextResponse } from "next/server";
import { db } from "@/lib/supabase/server";
import { verifyN8nRequest, uploadCv, googleClient, GoogleNotConfigured, GoogleNotConnected } from "@/lib/google";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await verifyN8nRequest(req);
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const appId = String(auth.body.application_id ?? auth.body.applicationId ?? "");
  try {
    await googleClient();
    const { data: app } = await db().from("applications").select("id, job_id, jobs(org_id), cvs(file_name, file_path), profiles(full_name)").eq("id", appId).maybeSingle();
    if (!app) return NextResponse.json({ error: "application not found" }, { status: 404 });
    const orgId = (app.jobs as { org_id: string } | null)?.org_id;
    const cv = app.cvs as { file_name: string; file_path: string } | null;
    if (!orgId) return NextResponse.json({ error: "job not found" }, { status: 404 });
    if (!cv) return NextResponse.json({ ok: true, skipped: "no cv" });
    const file = await db().storage.from("cvs").download(cv.file_path);
    if (!file.data) return NextResponse.json({ error: "cv file missing" }, { status: 404 });
    const who = (app.profiles as { full_name: string | null } | null)?.full_name;
    const name = who ? `${who} - ${cv.file_name}` : cv.file_name;
    const up = await uploadCv(orgId, app.job_id, name, await file.data.arrayBuffer(), file.data.type || "application/octet-stream");
    return NextResponse.json({ ok: true, file_id: up.id, link: up.webViewLink ?? null });
  } catch (e) {
    if (e instanceof GoogleNotConfigured) return NextResponse.json({ error: e.message }, { status: 503 });
    if (e instanceof GoogleNotConnected) return NextResponse.json({ ok: false, skipped: e.message }, { status: 409 });
    console.error("[google] drive-upload failed", e);
    return NextResponse.json({ error: "upload failed" }, { status: 502 });
  }
}
