import "server-only";
import type { JobSource, Listing } from "../types";
import { getJson } from "../http";
import { toIso } from "../text";
import { normalise } from "./normalise";

type Job = {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category: string;
  tags: string[];
  job_type: string;
  publication_date: string;
  candidate_required_location: string;
  description: string;
};

/**
 * Remotive: free, no key. Terms: link back to the Remotive URL AND name Remotive as the source;
 * fetch at most 4 times a day (we use 6 h as the floor); never show jobs only after a sign-up;
 * don't pass jobs on to other job boards. One request returns the whole public feed.
 */
export const remotive: JobSource = {
  id: "remotive",
  name: "Remotive",
  homepage: "https://remotive.com",
  minIntervalHours: 6,
  async fetch() {
    const res = await getJson<{ jobs: Job[] }>("https://remotive.com/api/remote-jobs?limit=500");
    const out: Listing[] = [];
    for (const j of res.jobs ?? []) {
      const l = normalise({
        source: "remotive",
        external_id: j.id,
        title: j.title,
        company: j.company_name,
        location: j.candidate_required_location ? `Remote · ${j.candidate_required_location}` : "Remote",
        remote: true,
        url: j.url,
        html: j.description,
        keepDescription: true,
        tags: [j.category, ...(j.tags ?? [])],
        posted_at: toIso(j.publication_date),
      });
      if (l) out.push(l);
    }
    return out;
  },
};
