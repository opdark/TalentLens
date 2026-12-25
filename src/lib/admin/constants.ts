// Shared by admin server actions and client components (no secrets here).
export const REJECT_REASONS = ["Can't verify the company", "Email domain doesn't match", "Duplicate workspace", "Not a hiring company", "Other"] as const;

export const CATEGORY_LABEL: Record<string, string> = {
  ai: "AI models",
  voice: "Voice",
  automation: "Automation",
  calendar: "Calendar",
  storage: "Storage",
  video: "Video",
  email: "Email",
  payments: "Payments",
  sms: "SMS",
};

export const CONTEXT_LAYERS: [string, string][] = [
  ["Platform rules", "fairness, safety, speaking style"],
  ["Company profile", "industry, what they do"],
  ["Job pack", "domain, persona, terms, must-verify"],
  ["Phase competency", "what to probe now"],
  ["CV highlights", "claims to check"],
  ["Rolling summary", "answers so far"],
];
