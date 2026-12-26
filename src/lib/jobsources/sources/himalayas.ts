import "server-only";
import type { JobSource, Listing } from "../types";
import { getJson } from "../http";
import { toIso } from "../text";
import { normalise } from "./normalise";

type Job = {
  title: string;
  excerpt: string;
  companyName: string;
  employmentType: string;
  seniority: string[];
  locationRestrictions: string[];
  categories: string[];
  description: string;
  pubDate: number;
  expiryDate: number;
  applicationLink: string;
  guid: string;
};
type Page = { jobs: Job[]; nextCursor?: string | null };

/**
 * Himalayas: free without a key (shared public allowance; responses cached 2 h on their side).
 * Terms: visible Himalayas credit with a link back; every Apply uses the API's applicationLink;
 * don't pass jobs on to other job boards. We read 5 pages (100 newest jobs) at most every 2 h.
 */
export const himalayas: JobSource = {
  id: "himalayas",
  name: "Himalayas",
  homepage: "https://himalayas.app",
  minIntervalHours: 2,
  async fetch() {
    const out: Listing[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < 5; page++) {
      const url: string = `https://himalayas.app/jobs/api?limit=20${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
      const res: Page = await getJson<Page>(url);
      for (const j of res.jobs ?? []) {
        const where = (j.locationRestrictions ?? []).slice(0, 3).join(", ");
        const l = normalise({
          source: "himalayas",
          external_id: j.guid || j.applicationLink,
          title: j.title,
          company: j.companyName,
          location: where ? `Remote · ${where}` : "Remote · Worldwide",
          remote: true,
          url: j.applicationLink,
          html: j.description,
          excerpt: j.excerpt,
          keepDescription: true,
          tags: [...(j.categories ?? []).map((c) => c.replace(/-/g, " ")), ...(j.seniority ?? [])],
          posted_at: toIso(j.pubDate),
          expires_at: toIso(j.expiryDate),
        });
        if (l) out.push(l);
      }
      cursor = res.nextCursor ?? null;
      if (!cursor) break;
    }
    return out;
  },
};
