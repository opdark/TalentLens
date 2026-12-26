/** One job from a public feed, normalised. */
export type Listing = {
  source: string;
  external_id: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  /** The original listing: candidates apply there. */
  url: string;
  /** Short plain text (≤ 600 chars). */
  excerpt: string;
  /** Plain text, or null when the source's terms don't allow keeping it. */
  description_text: string | null;
  tags: string[];
  posted_at: string | null;
  expires_at: string | null;
};

/** A public job feed. Add one by writing an adapter in ./sources and listing it in ./index.ts. */
export type JobSource = {
  id: string;
  /** Shown to candidates as "via <name>". */
  name: string;
  homepage: string;
  /** Never fetch more often than this, whatever the admin setting says (the source's own terms). */
  minIntervalHours: number;
  fetch(): Promise<Listing[]>;
};
