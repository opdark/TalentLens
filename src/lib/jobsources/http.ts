import "server-only";

/** Generic client name for every outgoing request (no personal details). */
export const USER_AGENT = "TalentLens job search";
export const FETCH_TIMEOUT_MS = 8000;

/** GET JSON with a timeout. Throws on network errors, timeouts and non-2xx answers. */
export async function getJson<T>(url: string, timeoutMs = FETCH_TIMEOUT_MS): Promise<T> {
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}`);
  return (await res.json()) as T;
}
