import "server-only";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

// A small layout helper over pdf-lib: A4 pages, a cursor, wrapped text and a footer on every page.

export const C = {
  ink: rgb(0.059, 0.071, 0.133),
  ink2: rgb(0.204, 0.251, 0.329),
  muted: rgb(0.357, 0.38, 0.447),
  line: rgb(0.902, 0.91, 0.925),
  soft: rgb(0.953, 0.957, 0.973),
  accent: rgb(0.31, 0.275, 0.898),
  accentTint: rgb(0.933, 0.941, 1),
  ok: rgb(0.024, 0.463, 0.278),
  warn: rgb(0.71, 0.278, 0.031),
  bad: rgb(0.706, 0.137, 0.094),
  white: rgb(1, 1, 1),
};

const W = 595.28;
const H = 841.89;
const M = 56;

/** Helvetica only encodes WinAnsi: transliterate everything else. */
export function safe(s: string | null | undefined): string {
  if (!s) return "";
  return s
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u2022\u2027]/g, "-")
    .replace(/\u00A0/g, " ")
    .replace(/\t/g, "  ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x0A\x20-\x7E\xA0-\xFF]/g, "");
}

export class Writer {
  doc!: PDFDocument;
  page!: PDFPage;
  font!: PDFFont;
  bold!: PDFFont;
  y = 0;
  readonly left = M;
  readonly right = W - M;
  readonly width = W - 2 * M;
  private footer: string;

  private constructor(footer: string) {
    this.footer = footer;
  }

  static async create(title: string, footer: string) {
    const w = new Writer(footer);
    w.doc = await PDFDocument.create();
    w.doc.setTitle(safe(title));
    w.doc.setProducer("TalentLens");
    w.doc.setCreator("TalentLens");
    w.font = await w.doc.embedFont(StandardFonts.Helvetica);
    w.bold = await w.doc.embedFont(StandardFonts.HelveticaBold);
    w.addPage();
    return w;
  }

  addPage() {
    this.page = this.doc.addPage([W, H]);
    this.y = H - M;
  }

  ensure(h: number) {
    if (this.y - h < M + 24) this.addPage();
  }

  gap(h: number) {
    this.y -= h;
  }

  /** Logo mark: rounded square with a lens. */
  logo(x: number, top: number, size = 22) {
    const r = size * 0.29;
    const s = size;
    this.page.drawSvgPath(`M ${r} 0 H ${s - r} Q ${s} 0 ${s} ${r} V ${s - r} Q ${s} ${s} ${s - r} ${s} H ${r} Q 0 ${s} 0 ${s - r} V ${r} Q 0 0 ${r} 0 Z`, { x, y: top, color: C.accent });
    const k = s / 28;
    this.page.drawCircle({ x: x + 12.5 * k, y: top - 12.5 * k, size: 5.5 * k, borderColor: C.white, borderWidth: 2.2 * k });
    this.page.drawLine({ start: { x: x + 16.6 * k, y: top - 16.6 * k }, end: { x: x + 21 * k, y: top - 21 * k }, thickness: 2.2 * k, color: C.white });
  }

  brandHeader(right: string) {
    this.logo(this.left, this.y, 22);
    this.page.drawText("TalentLens", { x: this.left + 30, y: this.y - 15, size: 13, font: this.bold, color: C.ink });
    const t = safe(right);
    const tw = this.font.widthOfTextAtSize(t, 10);
    this.page.drawText(t, { x: this.right - tw, y: this.y - 14, size: 10, font: this.font, color: C.muted });
    this.y -= 34;
    this.rule();
    this.gap(18);
  }

  rule(color: RGB = C.line) {
    this.page.drawLine({ start: { x: this.left, y: this.y }, end: { x: this.right, y: this.y }, thickness: 0.8, color });
  }

  wrap(text: string, size: number, font: PDFFont, width: number): string[] {
    const out: string[] = [];
    for (const para of safe(text).split("\n")) {
      const words = para.split(/\s+/).filter(Boolean);
      if (!words.length) {
        out.push("");
        continue;
      }
      let line = "";
      for (const w of words) {
        const next = line ? `${line} ${w}` : w;
        if (font.widthOfTextAtSize(next, size) <= width) line = next;
        else {
          if (line) out.push(line);
          // Break very long words.
          let rest = w;
          while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
            let n = rest.length;
            while (n > 1 && font.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
            out.push(rest.slice(0, n));
            rest = rest.slice(n);
          }
          line = rest;
        }
      }
      if (line) out.push(line);
    }
    return out;
  }

  text(text: string, o: { size?: number; bold?: boolean; color?: RGB; indent?: number; lineGap?: number; width?: number } = {}) {
    const size = o.size ?? 10.5;
    const font = o.bold ? this.bold : this.font;
    const indent = o.indent ?? 0;
    const lh = size * (o.lineGap ?? 1.45);
    for (const line of this.wrap(text, size, font, (o.width ?? this.width) - indent)) {
      this.ensure(lh);
      this.page.drawText(line, { x: this.left + indent, y: this.y - size, size, font, color: o.color ?? C.ink2 });
      this.y -= lh;
    }
  }

  heading(t: string) {
    this.ensure(48);
    this.gap(10);
    this.page.drawText(safe(t), { x: this.left, y: this.y - 13, size: 13, font: this.bold, color: C.ink });
    this.y -= 22;
    this.rule();
    this.gap(10);
  }

  label(t: string) {
    this.text(t, { size: 9, bold: true, color: C.muted });
  }

  bullets(items: string[], color: RGB = C.ink2) {
    for (const it of items) {
      this.ensure(16);
      this.page.drawCircle({ x: this.left + 4, y: this.y - 6.5, size: 1.6, color: C.muted });
      this.text(it, { indent: 14, color });
    }
  }

  /** Name + right-aligned score, then a bar. */
  scoreRow(name: string, sub: string, score: number | null) {
    this.ensure(44);
    const s = score == null ? "-" : String(score);
    this.page.drawText(safe(name), { x: this.left, y: this.y - 11, size: 11, font: this.bold, color: C.ink });
    if (sub) {
      const nw = this.bold.widthOfTextAtSize(safe(name), 11);
      this.page.drawText(safe(sub), { x: this.left + nw + 8, y: this.y - 11, size: 9, font: this.font, color: C.muted });
    }
    const sw = this.bold.widthOfTextAtSize(s, 12);
    this.page.drawText(s, { x: this.right - sw, y: this.y - 12, size: 12, font: this.bold, color: C.ink });
    this.y -= 20;
    this.page.drawRectangle({ x: this.left, y: this.y - 5, width: this.width, height: 5, color: C.soft });
    if (score != null) this.page.drawRectangle({ x: this.left, y: this.y - 5, width: (this.width * Math.max(0, Math.min(100, score))) / 100, height: 5, color: C.accent });
    this.y -= 14;
  }

  async finish(): Promise<Uint8Array> {
    const pages = this.doc.getPages();
    pages.forEach((p, i) => {
      const f = safe(this.footer);
      p.drawText(f, { x: M, y: 32, size: 8, font: this.font, color: C.muted });
      const n = `${i + 1} / ${pages.length}`;
      p.drawText(n, { x: W - M - this.font.widthOfTextAtSize(n, 8), y: 32, size: 8, font: this.font, color: C.muted });
    });
    return this.doc.save();
  }
}
