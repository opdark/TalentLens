import "server-only";
import type { ReportBundle } from "@/lib/employer/data";
import { anonLabel } from "@/lib/employer/data";
import { LEVEL_LABEL, type Level } from "@/lib/phases";
import { C, safe, Writer } from "./writer";

export const REPORT_SECTIONS = ["summary", "phases", "strengths", "integrity", "transcript"] as const;
export type ReportSection = (typeof REPORT_SECTIONS)[number];
export const TRANSCRIPT_OPTIONS = ["timestamps", "phases"] as const;
export type TranscriptOption = (typeof TRANSCRIPT_OPTIONS)[number];

const FOOTER = "Prepared by the TalentLens Assistant. Decisions stay with you. Confidential.";
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const day = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};

export type Evidence = { quote: string; note: string | null; at: string | null };

/** Evaluations store evidence as strings or objects; read either. */
export function readEvidence(raw: unknown): Evidence[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((e) => {
      if (typeof e === "string") return { quote: e, note: null, at: null };
      if (e && typeof e === "object") {
        const o = e as Record<string, unknown>;
        const quote = String(o.quote ?? o.text ?? o.excerpt ?? o.evidence ?? "");
        const note = (o.note ?? o.rubric ?? o.reason ?? o.criterion ?? null) as string | null;
        const at = (o.at ?? o.time ?? o.timestamp ?? null) as string | null;
        return { quote, note: note ? String(note) : null, at: at ? String(at) : null };
      }
      return { quote: "", note: null, at: null };
    })
    .filter((e) => e.quote);
}

export function candidateLabel(b: ReportBundle, anon: boolean) {
  return anon ? anonLabel(b.candidate.id) : b.candidate.name;
}

/** mm:ss from the start of the interview. */
export function clock(at: string, start: string | null): string {
  const s = start ? Math.max(0, Math.round((new Date(at).getTime() - new Date(start).getTime()) / 1000)) : 0;
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export const EVENT_LABEL: Record<string, string> = {
  no_face: "No face in view",
  multiple_faces: "More than one face",
  out_of_focus: "Face not clear",
  external_monitor: "Second screen detected",
  tab_hidden: "Switched tab",
  fullscreen_exit: "Left full screen",
  window_blur: "Switched to another app",
  looking_away: "Looked away from the screen",
  connection_drop: "Connection dropped",
};

/** Event label with how long the candidate was away, when known (e.g. "Left full screen · 12 s"). */
export function eventLabel(kind: string, detail: unknown): string {
  const base = EVENT_LABEL[kind] ?? kind;
  const sec = detail && typeof detail === "object" ? Number((detail as { seconds?: unknown }).seconds) : NaN;
  if (!Number.isFinite(sec) || sec <= 0) return base;
  return `${base} · ${sec >= 60 ? `${Math.floor(sec / 60)} min ${sec % 60} s` : `${sec} s`}`;
}

export type PhaseLine = { position: number; name: string; level: string; score: number | null; feedback: string | null; evidence: Evidence[] };

export function phaseLines(b: ReportBundle): PhaseLine[] {
  const sums = (Array.isArray(b.report.phase_summaries) ? b.report.phase_summaries : []) as { position?: number; name?: string; score?: number; feedback?: string }[];
  const positions = new Set<number>([...b.phases.map((p) => p.position), ...b.evaluations.map((e) => e.phase_position), ...sums.map((s) => s.position ?? -1).filter((n) => n >= 0)]);
  return [...positions]
    .sort((a, c) => a - c)
    .map((pos) => {
      const ph = b.phases.find((p) => p.position === pos);
      const ev = b.evaluations.find((e) => e.phase_position === pos);
      const sm = sums.find((s) => s.position === pos);
      return {
        position: pos,
        name: ph?.name ?? sm?.name ?? `Phase ${pos + 1}`,
        level: ph ? `Set ${LEVEL_LABEL[ph.live_level as Level] ?? ph.live_level}` : "",
        score: ev?.score ?? sm?.score ?? null,
        feedback: ev?.feedback ?? sm?.feedback ?? null,
        evidence: readEvidence(ev?.evidence),
      };
    })
    .filter((l) => l.score != null || l.feedback || l.evidence.length);
}

function headerBlock(w: Writer, b: ReportBundle, anon: boolean, kind: string, orgName: string) {
  w.brandHeader(`${kind} · ${day(b.report.created_at)}`);
  const name = safe(candidateLabel(b, anon));
  w.page.drawText(name, { x: w.left, y: w.y - 22, size: 22, font: w.bold, color: C.ink });
  if (kind === "Performance report") {
    const s = String(b.report.overall_score);
    const sw = w.bold.widthOfTextAtSize(s, 28);
    w.page.drawText(s, { x: w.right - sw, y: w.y - 26, size: 28, font: w.bold, color: C.accent });
    const lbl = "Overall";
    w.page.drawText(lbl, { x: w.right - w.font.widthOfTextAtSize(lbl, 9), y: w.y - 38, size: 9, font: w.font, color: C.muted });
  }
  w.y -= 34;
  w.text(`${b.job.title} · ${orgName}`, { color: C.muted, size: 10.5 });
  w.gap(10);
}

export async function buildReportPdf(b: ReportBundle, o: { sections: ReportSection[]; anon: boolean; orgName: string }): Promise<Uint8Array> {
  const w = await Writer.create(`Performance report - ${candidateLabel(b, o.anon)}`, FOOTER);
  const has = (s: ReportSection) => o.sections.includes(s);
  headerBlock(w, b, o.anon, "Performance report", o.orgName);

  // Score strip
  w.ensure(46);
  w.page.drawRectangle({ x: w.left, y: w.y - 40, width: w.width, height: 40, color: C.accentTint });
  const chips = [
    `Band: ${b.report.band}`,
    b.report.recommendation ? `Recommendation: ${b.report.recommendation}` : null,
    b.application?.fit_score != null ? `CV fit: ${b.application.fit_score}` : null,
  ].filter(Boolean) as string[];
  let x = w.left + 14;
  for (const c of chips) {
    const t = safe(c);
    if (x + w.bold.widthOfTextAtSize(t, 10) > w.right - 10) break;
    w.page.drawText(t, { x, y: w.y - 24, size: 10, font: w.bold, color: C.ink });
    x += w.bold.widthOfTextAtSize(t, 10) + 24;
  }
  w.y -= 52;

  if (has("summary")) {
    w.heading("Summary and recommendation");
    if (b.report.summary) w.text(b.report.summary);
    if (b.report.recommendation) {
      w.gap(6);
      w.label("RECOMMENDATION");
      w.text(b.report.recommendation, { bold: true, color: C.ink });
    }
    if (b.report.next_steps) {
      w.gap(6);
      w.label("NEXT STEPS");
      w.text(b.report.next_steps);
    }
    w.gap(4);
    w.text("The Assistant recommends; a person decides.", { size: 9, color: C.muted });
  }

  if (has("phases")) {
    w.heading("Phase scores with evidence");
    for (const l of phaseLines(b)) {
      w.scoreRow(l.name, l.level, l.score);
      if (l.feedback) w.text(l.feedback, { size: 10 });
      for (const e of l.evidence.slice(0, 4)) {
        w.gap(2);
        w.text(`"${e.quote}"`, { size: 10, color: C.ink, indent: 12 });
        const meta = [e.note, e.at].filter(Boolean).join(" · ");
        if (meta) w.text(meta, { size: 8.5, color: C.muted, indent: 12 });
      }
      w.gap(10);
    }
    w.text("Questions differed per candidate; everyone is scored on the same rubric.", { size: 9, color: C.muted });
  }

  if (has("strengths")) {
    w.heading("Strengths and risks");
    w.label("STRENGTHS");
    if (b.report.strengths.length) w.bullets(b.report.strengths);
    else w.text("None noted.", { color: C.muted });
    w.gap(8);
    w.label("RISKS TO PROBE");
    if (b.report.risks.length) w.bullets(b.report.risks);
    else w.text("None noted.", { color: C.muted });
  }

  if (has("integrity")) {
    w.heading("Integrity checks");
    const flags = b.events.filter((e) => e.kind !== "connection_drop");
    const drops = b.events.filter((e) => e.kind === "connection_drop");
    w.text(flags.length ? `${flags.length} ${flags.length === 1 ? "flag" : "flags"} to review.` : "No flags. One screen, one face, in focus throughout.", { bold: true, color: flags.length ? C.warn : C.ok });
    for (const e of b.events) w.text(`${clock(e.at, b.session.started_at)}  ${eventLabel(e.kind, e.detail)}${e.kind === "connection_drop" ? " (not counted against the candidate)" : ""}`, { size: 10, indent: 12 });
    if (drops.length && !flags.length) w.gap(2);
    w.gap(4);
    w.text("Flags are signals, not proof.", { size: 9, color: C.muted });
  }

  if (has("transcript")) {
    w.addPage();
    w.brandHeader("Transcript appendix");
    transcriptBody(w, b, o.anon, { timestamps: true, phases: true });
  }
  return w.finish();
}

function transcriptBody(w: Writer, b: ReportBundle, anon: boolean, o: { timestamps: boolean; phases: boolean }) {
  const who = (r: string) => (r === "interviewer" ? "Assistant" : r === "candidate" ? (anon ? "Candidate" : b.candidate.name.split(" ")[0] || "Candidate") : "Note");
  const names = new Map(b.phases.map((p) => [p.position, p.name]));
  let cur = -1;
  if (!b.turns.length) w.text("No transcript for this interview.", { color: C.muted });
  for (const t of b.turns) {
    if (o.phases && t.phase_position !== cur) {
      cur = t.phase_position;
      w.ensure(40);
      w.gap(6);
      w.text(names.get(cur) ?? `Phase ${cur + 1}`, { bold: true, size: 11, color: C.accent });
      w.gap(2);
    }
    w.ensure(30);
    const head = `${o.timestamps ? `${clock(t.created_at, b.session.started_at)}  ` : ""}${who(t.role)}`;
    w.text(head, { size: 9, bold: true, color: t.role === "candidate" ? C.ink : C.muted });
    w.text(t.content, { size: 10.5, indent: 0 });
    w.gap(6);
  }
}

export async function buildTranscriptPdf(b: ReportBundle, o: { options: TranscriptOption[]; anon: boolean; orgName: string }): Promise<Uint8Array> {
  const w = await Writer.create(`Transcript - ${candidateLabel(b, o.anon)}`, FOOTER);
  headerBlock(w, b, o.anon, "Transcript", o.orgName);
  transcriptBody(w, b, o.anon, { timestamps: o.options.includes("timestamps"), phases: o.options.includes("phases") });
  return w.finish();
}

export function buildTranscriptTxt(b: ReportBundle, o: { options: TranscriptOption[]; anon: boolean; orgName: string }): string {
  const ts = o.options.includes("timestamps");
  const ph = o.options.includes("phases");
  const names = new Map(b.phases.map((p) => [p.position, p.name]));
  const who = (r: string) => (r === "interviewer" ? "Assistant" : r === "candidate" ? (o.anon ? "Candidate" : b.candidate.name) : "Note");
  const lines = [
    `TalentLens interview transcript`,
    `Candidate: ${candidateLabel(b, o.anon)}`,
    `Role: ${b.job.title} · ${o.orgName}`,
    `Date: ${day(b.session.started_at ?? b.report.created_at)}`,
    "",
  ];
  let cur = -1;
  for (const t of b.turns) {
    if (ph && t.phase_position !== cur) {
      cur = t.phase_position;
      lines.push("", `== ${names.get(cur) ?? `Phase ${cur + 1}`} ==`, "");
    }
    lines.push(`${ts ? `[${clock(t.created_at, b.session.started_at)}] ` : ""}${who(t.role)}: ${t.content}`);
  }
  if (!b.turns.length) lines.push("No transcript for this interview.");
  lines.push("", "Prepared by the TalentLens Assistant. Decisions stay with you.");
  return lines.join("\n");
}
