import "server-only";
import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { ACCEPTED, MAX_UPLOAD_BYTES, contentTypeFor, fileToText } from "@/lib/files";

export type CvRow = { id: string; file_name: string; is_default: boolean; created_at: string; chars: number };

export async function listCvs(ownerId: string): Promise<CvRow[]> {
  const { data } = await db()
    .from("cvs")
    .select("id, file_name, is_default, created_at, text")
    .eq("owner_id", ownerId)
    .order("created_at", { ascending: false });
  return (data ?? []).map((c) => ({ id: c.id, file_name: c.file_name, is_default: c.is_default, created_at: c.created_at, chars: (c.text ?? "").length }));
}

/** The candidate's own CV with its text, or null. */
export async function getOwnCv(ownerId: string, cvId: string) {
  const { data } = await db().from("cvs").select("id, file_name, text, is_default, created_at").eq("id", cvId).eq("owner_id", ownerId).maybeSingle();
  return data;
}

export class UserError extends Error {}

/** Validates, extracts text, stores the file privately, and records it. */
export async function saveCv(ownerId: string, file: File): Promise<{ id: string; file_name: string }> {
  if (!file || typeof file === "string" || file.size === 0) throw new UserError("Choose a file to upload");
  const name = file.name.toLowerCase();
  if (!ACCEPTED.some((ext) => name.endsWith(ext))) throw new UserError("Use a PDF, Word (.docx), Markdown or text file");
  if (file.size > MAX_UPLOAD_BYTES) throw new UserError("File is larger than 8 MB");
  let text = "";
  try {
    text = await fileToText(file);
  } catch {
    throw new UserError("We couldn't read that file. Try a PDF or Word file with selectable text.");
  }
  if (text.replace(/\s/g, "").length < 40) throw new UserError("We couldn't find readable text in that file. Try a PDF or Word file, not a scan.");

  const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
  const path = `${ownerId}/${randomUUID()}-${safe}`;
  const up = await db().storage.from("cvs").upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: contentTypeFor(file.name),
    upsert: false,
  });
  if (up.error) throw new Error(up.error.message);

  const { count } = await db().from("cvs").select("id", { count: "exact", head: true }).eq("owner_id", ownerId);
  const { data, error } = await db()
    .from("cvs")
    .insert({ owner_id: ownerId, file_name: file.name.slice(0, 160), file_path: path, text, is_default: (count ?? 0) === 0 })
    .select("id, file_name")
    .single();
  if (error) {
    await db().storage.from("cvs").remove([path]);
    throw error;
  }
  return data;
}

export async function setDefaultCv(ownerId: string, cvId: string) {
  const cv = await getOwnCv(ownerId, cvId);
  if (!cv) throw new UserError("CV not found");
  await db().from("cvs").update({ is_default: false }).eq("owner_id", ownerId);
  await db().from("cvs").update({ is_default: true }).eq("id", cvId).eq("owner_id", ownerId);
}

export async function deleteCv(ownerId: string, cvId: string) {
  const { data: cv } = await db().from("cvs").select("id, file_path, is_default").eq("id", cvId).eq("owner_id", ownerId).maybeSingle();
  if (!cv) throw new UserError("CV not found");
  await db().from("cvs").delete().eq("id", cvId).eq("owner_id", ownerId);
  await db().storage.from("cvs").remove([cv.file_path]);
  if (cv.is_default) {
    const { data: next } = await db().from("cvs").select("id").eq("owner_id", ownerId).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (next) await db().from("cvs").update({ is_default: true }).eq("id", next.id);
  }
}
