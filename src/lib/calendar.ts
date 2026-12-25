import "server-only";
// CONTRACT (owned by the services workstream). Interview booking links for shortlisted candidates.
// Uses the employer's connected calendar (org_connections kind='calendar'): a Cal.com booking URL,
// or a platform-generated link. Returns null if the employer has no calendar connected.
export async function bookingLinkFor(_o: { orgId: string; applicationId: string; candidateEmail: string; candidateName: string }): Promise<string | null> {
  return null;
}
