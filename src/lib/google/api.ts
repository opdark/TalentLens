import "server-only";
// Drive, Sheets and Calendar helpers on the employer's own Google connection.
// drive.file scope: the platform only sees the folders and files it created.
import { randomUUID } from "node:crypto";
import { db } from "@/lib/supabase/server";
import { connectionConfig, gjson, patchConfig } from "./oauth";

const DRIVE = "https://www.googleapis.com/drive/v3";
const UPLOAD = "https://www.googleapis.com/upload/drive/v3";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets";
const FOLDER = "application/vnd.google-apps.folder";

export const SHEET_HEADERS = ["Applied", "Name", "Email", "Fit score", "Fit band", "CV", "Interview score", "Status", "Application ID"];
const COL = { cv: "F", interview: "G", status: "H", appId: "I" } as const;

async function createFolder(orgId: string, name: string, parent?: string) {
  const f = await gjson<{ id: string }>(orgId, "google", `${DRIVE}/files?fields=id`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER, ...(parent ? { parents: [parent] } : {}) }),
  });
  return f.id;
}

/** True if the file still exists and is not in the bin. */
async function alive(orgId: string, id: string | undefined) {
  if (!id) return false;
  try {
    const f = await gjson<{ trashed?: boolean }>(orgId, "google", `${DRIVE}/files/${encodeURIComponent(id)}?fields=id,trashed`);
    return !f.trashed;
  } catch {
    return false;
  }
}

async function rootFolder(orgId: string) {
  const cfg = await connectionConfig(orgId, "google");
  const id = cfg.drive_folder_id as string | undefined;
  if (await alive(orgId, id)) return id!;
  const created = await createFolder(orgId, "TalentLens");
  await patchConfig(orgId, "google", { drive_folder_id: created, job_folders: {} });
  return created;
}

/** The job's folder inside the employer's "TalentLens" Drive folder, created on first use. */
export async function ensureJobFolder(orgId: string, jobTitle: string): Promise<string> {
  const root = await rootFolder(orgId);
  const cfg = await connectionConfig(orgId, "google");
  const folders = { ...((cfg.job_folders ?? {}) as Record<string, string>) };
  const name = jobTitle.trim() || "Untitled job";
  if (await alive(orgId, folders[name])) return folders[name];
  folders[name] = await createFolder(orgId, name, root);
  await patchConfig(orgId, "google", { job_folders: folders });
  return folders[name];
}

/** Uploads a CV into the job's folder. Returns the Drive file id and a link employers can open. */
export async function uploadCv(orgId: string, jobId: string, fileName: string, bytes: ArrayBuffer | Uint8Array, mimeType = "application/octet-stream") {
  const { data: job } = await db().from("jobs").select("title").eq("id", jobId).eq("org_id", orgId).maybeSingle();
  if (!job) throw new Error("Job not found for this employer");
  const folder = await ensureJobFolder(orgId, job.title);
  const boundary = `tl-${randomUUID()}`;
  const meta = JSON.stringify({ name: fileName, parents: [folder] });
  const body = Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`),
    Buffer.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)),
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  return gjson<{ id: string; webViewLink?: string }>(orgId, "google", `${UPLOAD}/files?uploadType=multipart&fields=id,webViewLink`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
}

/** The employer's "TalentLens applicants" spreadsheet, created on first use. */
export async function ensureSheet(orgId: string): Promise<string> {
  const cfg = await connectionConfig(orgId, "google");
  const id = cfg.sheet_id as string | undefined;
  if (await alive(orgId, id)) return id!;
  const s = await gjson<{ spreadsheetId: string }>(orgId, "google", SHEETS, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ properties: { title: "TalentLens applicants" } }),
  });
  // Put it next to the job folders.
  const root = await rootFolder(orgId).catch(() => null);
  if (root) await gjson(orgId, "google", `${DRIVE}/files/${s.spreadsheetId}?addParents=${root}&fields=id`, { method: "PATCH" }).catch(() => null);
  await patchConfig(orgId, "google", { sheet_id: s.spreadsheetId, sheet_tabs: {} });
  return s.spreadsheetId;
}

/** Sheet tab names: max 100 chars, none of []:*?/\ . */
const tabName = (title: string, jobId: string) =>
  `${
    title
      .replace(/[[\]:*?/\\]/g, " ")
      .trim()
      .slice(0, 80) || "Job"
  } (${jobId.slice(0, 4)})`;
const a1 = (tab: string, range: string) => encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${range}`);

/** One tab per job, with a header row. */
async function ensureTab(orgId: string, sheetId: string, jobId: string, jobTitle: string) {
  const cfg = await connectionConfig(orgId, "google");
  const tabs = { ...((cfg.sheet_tabs ?? {}) as Record<string, string>) };
  const meta = await gjson<{ sheets?: { properties: { title: string; sheetId: number } }[] }>(
    orgId,
    "google",
    `${SHEETS}/${sheetId}?fields=sheets.properties.title,sheets.properties.sheetId`,
  );
  const sheets = meta.sheets ?? [];
  const existing = new Set(sheets.map((s) => s.properties.title));
  if (tabs[jobId] && existing.has(tabs[jobId])) return tabs[jobId];
  const name = tabName(jobTitle, jobId);
  if (!existing.has(name)) {
    // A new spreadsheet comes with one empty default tab ("Sheet1"). The first job tab replaces it,
    // so the sheet opens on applicants rather than a blank page.
    const jobTabs = new Set(Object.values(tabs));
    const blank = sheets.length === 1 && !jobTabs.has(sheets[0].properties.title) ? sheets[0].properties.sheetId : null;
    await gjson(orgId, "google", `${SHEETS}/${sheetId}:batchUpdate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        requests: [
          { addSheet: { properties: { title: name, index: 0, gridProperties: { frozenRowCount: 1 } } } },
          ...(blank !== null ? [{ deleteSheet: { sheetId: blank } }] : []),
        ],
      }),
    });
    await gjson(orgId, "google", `${SHEETS}/${sheetId}/values/${a1(name, "A1:I1")}?valueInputOption=RAW`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values: [SHEET_HEADERS] }),
    });
  }
  tabs[jobId] = name;
  await patchConfig(orgId, "google", { sheet_tabs: tabs });
  return name;
}

/** 1-based row number of the application in the tab, or null. */
async function findRow(orgId: string, sheetId: string, tab: string, applicationId: string) {
  const r = await gjson<{ values?: string[][] }>(orgId, "google", `${SHEETS}/${sheetId}/values/${a1(tab, `${COL.appId}:${COL.appId}`)}`);
  const i = (r.values ?? []).findIndex((row) => row[0] === applicationId);
  return i >= 0 ? i + 1 : null;
}

export type ApplicantRow = {
  jobId: string;
  jobTitle: string;
  applicationId: string;
  name: string;
  email: string;
  fitScore: number | null;
  fitBand: string;
  cvLink?: string | null;
  appliedAt?: string;
  status?: string;
};

/** Adds the applicant to the job's tab. Idempotent: an existing row (same application id) is updated instead. */
export async function appendApplicantRow(orgId: string, row: ApplicantRow) {
  const sheetId = await ensureSheet(orgId);
  const tab = await ensureTab(orgId, sheetId, row.jobId, row.jobTitle);
  const values = [
    (row.appliedAt ?? new Date().toISOString()).slice(0, 10),
    row.name,
    row.email,
    row.fitScore ?? "",
    row.fitBand,
    row.cvLink ?? "",
    "",
    row.status ?? "Applied",
    row.applicationId,
  ];
  const at = await findRow(orgId, sheetId, tab, row.applicationId);
  if (at) {
    await gjson(orgId, "google", `${SHEETS}/${sheetId}/values/${a1(tab, `A${at}:F${at}`)}?valueInputOption=USER_ENTERED`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ values: [values.slice(0, 6)] }),
    });
    return { sheetId, tab, row: at, updated: true };
  }
  await gjson(orgId, "google", `${SHEETS}/${sheetId}/values/${a1(tab, "A1")}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ values: [values] }),
  });
  return { sheetId, tab, row: null, updated: false };
}

/** Updates the interview score / status / CV link on an applicant's existing row. Returns false if no row. */
export async function updateApplicantRow(
  orgId: string,
  jobId: string,
  jobTitle: string,
  applicationId: string,
  patch: { interviewScore?: number | null; status?: string; cvLink?: string },
) {
  const sheetId = await ensureSheet(orgId);
  const tab = await ensureTab(orgId, sheetId, jobId, jobTitle);
  const at = await findRow(orgId, sheetId, tab, applicationId);
  if (!at) return false;
  const data: { range: string; values: (string | number)[][] }[] = [];
  const range = (c: string) => `'${tab.replace(/'/g, "''")}'!${c}${at}`;
  if (patch.cvLink !== undefined) data.push({ range: range(COL.cv), values: [[patch.cvLink]] });
  if (patch.interviewScore !== undefined) data.push({ range: range(COL.interview), values: [[patch.interviewScore ?? ""]] });
  if (patch.status !== undefined) data.push({ range: range(COL.status), values: [[patch.status]] });
  if (!data.length) return true;
  await gjson(orgId, "google", `${SHEETS}/${sheetId}/values:batchUpdate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ valueInputOption: "USER_ENTERED", data }),
  });
  return true;
}

/** Creates an event with a Google Meet link on the employer's connected Google calendar and invites the attendees. */
export async function createCalendarEvent(orgId: string, e: { summary: string; description?: string; start: string; end: string; attendees: string[]; timeZone?: string }) {
  const ev = await gjson<{ id: string; htmlLink: string; hangoutLink?: string }>(
    orgId,
    "calendar",
    "https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1&sendUpdates=all",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        summary: e.summary,
        description: e.description,
        start: { dateTime: e.start, ...(e.timeZone ? { timeZone: e.timeZone } : {}) },
        end: { dateTime: e.end, ...(e.timeZone ? { timeZone: e.timeZone } : {}) },
        attendees: e.attendees.map((email) => ({ email })),
        conferenceData: { createRequest: { requestId: randomUUID(), conferenceSolutionKey: { type: "hangoutsMeet" } } },
      }),
    },
  );
  return { id: ev.id, htmlLink: ev.htmlLink, meetingUrl: ev.hangoutLink ?? null };
}
