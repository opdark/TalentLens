import "server-only";
// CONTRACT (owned by the candidate workstream; also used by employer screening).
export type CvReview = {
  score: number;               // 0..100 fit against the job (or general quality if no job)
  band: "Strong" | "Good" | "Partial" | "Low";
  summary: string;             // one plain sentence
  matched: string[];           // must-haves / skills found
  gaps: string[];              // missing or weak
  suggestions: { section: string; before?: string; after: string; why: string }[];
};
export async function reviewCv(_o: {
  cvText: string;
  job?: { title: string; domain: string; summary: string | null; must_haves: string[]; nice_to_haves: string[]; key_terms: string[] } | null;
  ctx?: { orgId?: string | null; userId?: string | null };
}): Promise<CvReview> {
  throw new Error("reviewCv not implemented yet");
}
