import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const ACCEPTED = [".pdf", ".docx", ".md", ".txt"];

/** Storage content type from the (already accepted) extension, never the browser's claim. */
export function contentTypeFor(fileName: string): string {
  const n = fileName.toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (n.endsWith(".md") || n.endsWith(".txt")) return "text/plain; charset=utf-8";
  return "application/octet-stream";
}

/** Extract plain text from a PDF, Word (.docx), Markdown or text file. */
export async function fileToText(file: File): Promise<string> {
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("File is larger than 8 MB");
  const name = file.name.toLowerCase();
  const buf = Buffer.from(await file.arrayBuffer());
  if (name.endsWith(".pdf")) {
    const pdf = await getDocumentProxy(new Uint8Array(buf));
    const { text } = await extractText(pdf, { mergePages: true });
    return clean(text as string);
  }
  if (name.endsWith(".docx")) {
    // Through HTML so headings and bullets survive as Markdown (job pages render description_md).
    const { value } = await mammoth.convertToHtml(
      { buffer: buf },
      {
        styleMap: ["p[style-name='Title'] => h1:fresh", "p[style-name='Heading 1'] => h2:fresh", "p[style-name='Heading 2'] => h3:fresh", "p[style-name='Heading 3'] => h4:fresh"],
      },
    );
    return clean(htmlToMarkdown(value));
  }
  if (name.endsWith(".md") || name.endsWith(".txt")) return clean(buf.toString("utf8"));
  throw new Error("Use a PDF, Word (.docx), Markdown or text file");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** Minimal HTML → Markdown for mammoth output: headings, list items, paragraphs, bold/italic. */
function htmlToMarkdown(html: string): string {
  return html
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n: string, t: string) => `\n\n${"#".repeat(Math.min(Number(n), 4))} ${t}\n\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<\/(ul|ol)>/gi, "\n\n")
    .replace(/<p[^>]*>([\s\S]*?)<\/p>/gi, "\n\n$1\n\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "_$2_")
    .replace(/<[^>]+>/g, "")
    .replace(/\*\*\s*\*\*/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, e: string) => ENTITIES[e])
    .replace(/\n- \n/g, "\n");
}

const clean = (s: string) => s.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000);
