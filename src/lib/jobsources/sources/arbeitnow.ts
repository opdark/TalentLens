import "server-only";
import type { JobSource, Listing } from "../types";
import { getJson } from "../http";
import { toIso } from "../text";
import { normalise } from "./normalise";

type Job = {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags: string[];
  job_types: string[];
  location: string;
  created_at: number;
};
type Page = { data: Job[]; links?: { next: string | null } };

/**
 * Arbeitnow: free, no key. Terms (in every response): "please do not abuse", link back to the site.
 * Jobs update hourly, so we never fetch more than once an hour. Two pages (≈600 newest jobs).
 */
export const arbeitnow: JobSource = {
  id: "arbeitnow",
  name: "Arbeitnow",
  homepage: "https://www.arbeitnow.com",
  minIntervalHours: 1,
  async fetch() {
    const out: Listing[] = [];
    for (let page = 1; page <= 2; page++) {
      const res = await getJson<Page>(`https://www.arbeitnow.com/api/job-board-api?page=${page}`);
      for (const j of res.data ?? []) {
        const l = normalise({
          source: "arbeitnow",
          external_id: j.slug,
          title: j.title,
          company: j.company_name,
          location: j.location,
          remote: !!j.remote,
          url: j.url,
          html: j.description,
          keepDescription: true,
          tags: [...(j.tags ?? []), ...(j.job_types ?? [])],
          posted_at: toIso(j.created_at),
        });
        if (l) out.push(l);
      }
      if (!res.links?.next) break;
    }
    return out;
  },
};
