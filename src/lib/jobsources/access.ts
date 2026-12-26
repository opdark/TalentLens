/** Who may see a job, and which company name to show (pure; no server imports). */

export type JobSourceCols = { source?: string | null; owner_id?: string | null; company_name?: string | null };

/** Native and web jobs are open to every candidate; a pasted job only to the candidate who pasted it. */
export function canUseJob(job: JobSourceCols, viewerId: string | null | undefined): boolean {
  if (job.source === "pasted") return !!viewerId && job.owner_id === viewerId;
  return true;
}

export const isExternal = (job: JobSourceCols) => !!job.source && job.source !== "native";

/** The company to show: the employer's organisation for native jobs, the listing's company otherwise. */
export function companyName(job: JobSourceCols, orgName: string | null | undefined): string {
  if (isExternal(job)) return job.company_name?.trim() || "";
  return orgName ?? "";
}
