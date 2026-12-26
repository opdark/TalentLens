/** Point-rate actions and their labels (pure; safe in client components). */

export type PointAction = "cv_review" | "practice_interview" | "practice_interview_external";

export const POINT_ACTIONS: readonly PointAction[] = ["cv_review", "practice_interview", "practice_interview_external"];

/** Used only when a rate row is missing. */
export const RATE_DEFAULTS: Record<PointAction, number> = { cv_review: 10, practice_interview: 50, practice_interview_external: 70 };

export const RATE_LABEL: Record<PointAction, string> = {
  cv_review: "CV review",
  practice_interview: "Practice, TalentLens job",
  practice_interview_external: "Practice, outside job",
};

/** Jobs posted on TalentLens use the practice rate; web and pasted jobs use the outside-job rate. */
export function practiceAction(source: string | null | undefined): "practice_interview" | "practice_interview_external" {
  return source && source !== "native" ? "practice_interview_external" : "practice_interview";
}
