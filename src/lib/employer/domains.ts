// Server-side copy of the domain list. The UI kit's DOMAINS lives in a "use client" module,
// which server code cannot read as a value. Keep both lists in the same order.
export const SERVER_DOMAINS = [
  "Healthcare", "Sales", "Agriculture", "Logistics", "Business", "Finance", "Technology", "Education",
  "Engineering", "Construction", "Hospitality", "Retail", "Manufacturing", "Legal", "Marketing", "Media",
  "Energy", "Mining", "Public sector", "NGO", "Telecoms", "Transport", "Real estate", "Other",
] as const;

export const SENIORITIES = ["Graduate", "Mid-level", "Senior", "Lead"] as const;
export type Seniority = (typeof SENIORITIES)[number];

export function normaliseDomain(d: string | null | undefined): string {
  if (!d) return "Other";
  const hit = SERVER_DOMAINS.find((x) => x.toLowerCase() === d.trim().toLowerCase());
  return hit ?? "Other";
}
