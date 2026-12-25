import { NextResponse, type NextRequest } from "next/server";
import { getEmployer } from "@/lib/auth";
import { db } from "@/lib/supabase/server";
import { getReportBundle } from "@/lib/employer/data";
import { buildReportPdf, buildTranscriptPdf, buildTranscriptTxt, candidateLabel, REPORT_SECTIONS, TRANSCRIPT_OPTIONS, type ReportSection, type TranscriptOption } from "@/lib/pdf/report";

const FORMATS = ["report", "transcript_pdf", "transcript_txt"] as const;
type Format = (typeof FORMATS)[number];

function fileSlug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "candidate";
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await getEmployer();
  if (!ctx) return NextResponse.json({ error: "Sign in as an employer" }, { status: 401 });
  if (ctx.org.status !== "approved") return NextResponse.json({ error: "Candidates open after approval" }, { status: 403 });
  const { id } = await params;
  const b = await getReportBundle(ctx.org.id, id);
  if (!b) return NextResponse.json({ error: "Report not found" }, { status: 404 });

  const q = req.nextUrl.searchParams;
  const format = (FORMATS as readonly string[]).includes(q.get("format") ?? "") ? (q.get("format") as Format) : "report";
  const anon = q.get("anon") === "1";
  const pick = <T extends string>(raw: string | null, allowed: readonly T[], fallback: readonly T[]): T[] => {
    if (raw === null) return [...fallback];
    return raw.split(",").filter((x): x is T => (allowed as readonly string[]).includes(x));
  };
  const sections = pick<ReportSection>(q.get("sections"), REPORT_SECTIONS, REPORT_SECTIONS);
  const options = pick<TranscriptOption>(q.get("options"), TRANSCRIPT_OPTIONS, TRANSCRIPT_OPTIONS);

  await db().from("download_logs").insert({ report_id: b.report.id, user_id: ctx.profile.id, kind: format, options: { sections: format === "report" ? sections : undefined, options: format === "report" ? undefined : options, anon } });

  const base = `${fileSlug(candidateLabel(b, anon))}-${fileSlug(b.job.title)}`;
  if (format === "transcript_txt") {
    const body = buildTranscriptTxt(b, { options, anon, orgName: ctx.org.name });
    return new NextResponse(body, {
      headers: { "Content-Type": "text/plain; charset=utf-8", "Content-Disposition": `attachment; filename="${base}-transcript.txt"`, "Cache-Control": "no-store" },
    });
  }
  const bytes = format === "report" ? await buildReportPdf(b, { sections, anon, orgName: ctx.org.name }) : await buildTranscriptPdf(b, { options, anon, orgName: ctx.org.name });
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${base}-${format === "report" ? "report" : "transcript"}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
