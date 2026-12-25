import "server-only";
import mammoth from "mammoth";
import { extractText, getDocumentProxy } from "unpdf";

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const ACCEPTED = [".pdf", ".docx", ".md", ".txt"];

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
    const { value } = await mammoth.extractRawText({ buffer: buf });
    return clean(value);
  }
  if (name.endsWith(".md") || name.endsWith(".txt")) return clean(buf.toString("utf8"));
  throw new Error("Use a PDF, Word (.docx), Markdown or text file");
}

const clean = (s: string) => s.replace(/\r/g, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000);
