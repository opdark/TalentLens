import "server-only";
// CONTRACT (owned by the services workstream). Interview booking links for shortlisted candidates.
// Uses the employer's connected calendar (org_connections kind='calendar'): a Cal.com booking URL,
// or a platform-generated link. Returns null if the employer has no calendar connected.
//
// Decision: a Google Calendar connection returns null. There is no public booking page for it, so the
// employer proposes times and the platform creates the event (createCalendarEvent in src/lib/google).
import { db } from "@/lib/supabase/server";

export async function bookingLinkFor(o: { orgId: string; applicationId: string; candidateEmail: string; candidateName: string }): Promise<string | null> {
  const { data } = await db().from("org_connections").select("provider, config").eq("org_id", o.orgId).eq("kind", "calendar").maybeSingle();
  if (!data || data.provider !== "calcom") return null;
  const bookingUrl = (data.config as { booking_url?: string } | null)?.booking_url;
  if (!bookingUrl) return null;
  let url: URL;
  try {
    url = new URL(bookingUrl);
  } catch {
    return null;
  }
  // Cal.com prefills from name/email and passes metadata[...] through to the booking webhooks.
  url.searchParams.set("name", o.candidateName);
  url.searchParams.set("email", o.candidateEmail);
  url.searchParams.set("metadata[applicationId]", o.applicationId);
  return url.toString();
}
