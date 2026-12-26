/**
 * The board's location box takes one place or several, separated by commas, semicolons, "/" or
 * " or " (e.g. "Accra, Lagos, remote"). A job matches when it matches any of them.
 */
export type LocationFilter = { remote: boolean; places: string[] };

const MAX_PLACES = 5;

export function parseLocations(input: string | null | undefined): LocationFilter {
  const parts = (input ?? "")
    .slice(0, 200)
    .split(/[,;/|]|\s+or\s+/i)
    // Characters with meaning in PostgREST filter strings go; the rest is matched as typed.
    .map((p) =>
      p
        .replace(/[()*%\\:"'{}.]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 60),
    )
    .filter(Boolean);
  let remote = false;
  const places: string[] = [];
  for (const p of parts) {
    if (/^(remote|anywhere|worldwide|work from home|wfh)$/i.test(p)) remote = true;
    else if (!places.some((x) => x.toLowerCase() === p.toLowerCase())) places.push(p);
  }
  return { remote, places: places.slice(0, MAX_PLACES) };
}

/** PostgREST `or` filter for a location filter, or null when there is nothing to filter. */
export function locationOr(f: LocationFilter, cols: { location: string; remote: string }): string | null {
  const ors = f.places.map((p) => `${cols.location}.ilike.%${p}%`);
  if (f.remote) ors.push(cols.remote);
  return ors.length ? ors.join(",") : null;
}
