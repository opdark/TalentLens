// Default phase plan and level helpers (shared by the AI designer, its mock, and the seed).
export type Level = "foundation" | "intermediate" | "advanced" | "expert";
export const LEVELS: Level[] = ["foundation", "intermediate", "advanced", "expert"];
export const LEVEL_LABEL: Record<Level, string> = {
  foundation: "Foundation",
  intermediate: "Intermediate",
  advanced: "Advanced",
  expert: "Expert",
};

/** Practice runs one level below live (lowest stays Foundation). */
export function practiceLevel(live: Level): Level {
  return LEVELS[Math.max(0, LEVELS.indexOf(live) - 1)];
}

export type PhasePlan = {
  position: number;
  kind: "conversation" | "mcq" | "video";
  name: string;
  competency: string;
  duration_sec: number;
  live_level: Level;
  follow_ups: number;
  question_count: number;
  rubric: { score: number; label: string; descriptor: string }[];
};

const RUBRIC = (c: string) => [
  { score: 1, label: "Limited", descriptor: `Little evidence of ${c.toLowerCase()}.` },
  { score: 2, label: "Developing", descriptor: `Some evidence of ${c.toLowerCase()}, with gaps.` },
  { score: 3, label: "Strong", descriptor: `Clear, specific evidence of ${c.toLowerCase()}.` },
  { score: 4, label: "Exceptional", descriptor: `Deep, well-reasoned evidence of ${c.toLowerCase()}, with results.` },
];

export function defaultPhases(o: { domain: string; title: string; seniority?: string | null }): PhasePlan[] {
  const senior = /senior|lead|manager|head|principal/i.test(`${o.title} ${o.seniority ?? ""}`);
  const lv: Level = senior ? "advanced" : "intermediate";
  const rows: Omit<PhasePlan, "position" | "rubric">[] = [
    { kind: "conversation", name: "Background", competency: "Relevant experience and motivation", duration_sec: 300, live_level: "intermediate", follow_ups: 1, question_count: 2 },
    { kind: "conversation", name: `${o.domain === "Technology" ? "Technical" : "Role"} depth`, competency: `Core ${o.domain.toLowerCase()} knowledge for a ${o.title}`, duration_sec: 480, live_level: lv, follow_ups: 2, question_count: 3 },
    { kind: "mcq", name: "Knowledge check", competency: `Key ${o.domain.toLowerCase()} facts and judgement`, duration_sec: 300, live_level: lv, follow_ups: 0, question_count: 5 },
    { kind: "video", name: "Video scenario", competency: "Handling a realistic situation from the role", duration_sec: 300, live_level: lv, follow_ups: 1, question_count: 2 },
    { kind: "conversation", name: senior ? "Leadership" : "Teamwork", competency: senior ? "Leading people and decisions" : "Working with others", duration_sec: 300, live_level: lv, follow_ups: 1, question_count: 2 },
    { kind: "conversation", name: "Wrap-up", competency: "Questions and closing", duration_sec: 180, live_level: "foundation", follow_ups: 0, question_count: 1 },
  ];
  return rows.map((r, i) => ({ ...r, position: i, rubric: RUBRIC(r.competency) }));
}

export function band(score: number): "Strong" | "Good" | "Partial" | "Low" {
  if (score >= 80) return "Strong";
  if (score >= 65) return "Good";
  if (score >= 50) return "Partial";
  return "Low";
}
