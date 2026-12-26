import type { Listing } from "../types";
import { htmlToText, makeExcerpt, oneLine, safeHttpUrl } from "../text";

/** Longest plain-text description kept per listing. */
export const MAX_DESCRIPTION = 20_000;

export type RawListing = {
  source: string;
  external_id: unknown;
  title: unknown;
  company: unknown;
  location?: unknown;
  remote?: boolean;
  url: unknown;
  html?: unknown;
  excerpt?: unknown;
  keepDescription: boolean;
  tags?: unknown;
  posted_at: string | null;
  expires_at?: string | null;
};

/** Shared normalisation for every adapter: plain text, caps, and dropping rows without the basics. */
export function normalise(r: RawListing): Listing | null {
  const id = oneLine(r.external_id, 300);
  const title = oneLine(r.title, 200);
  const url = safeHttpUrl(r.url);
  if (!id || !title || !url) return null;
  const text = htmlToText(String(r.html ?? "")).slice(0, MAX_DESCRIPTION);
  const ex = r.excerpt ? htmlToText(String(r.excerpt)) : text;
  const location = oneLine(r.location, 160) || null;
  const tags = (Array.isArray(r.tags) ? r.tags : [])
    .map((t) => oneLine(t, 40))
    .filter(Boolean)
    .filter((t, i, a) => a.findIndex((x) => x.toLowerCase() === t.toLowerCase()) === i)
    .slice(0, 8);
  return {
    source: r.source,
    external_id: id,
    title,
    company: oneLine(r.company, 160),
    location,
    remote: r.remote ?? /\b(remote|anywhere|worldwide)\b/i.test(location ?? ""),
    url,
    excerpt: makeExcerpt(ex, 600),
    description_text: r.keepDescription && text ? text : null,
    tags,
    posted_at: r.posted_at,
    expires_at: r.expires_at ?? null,
  };
}
