import "server-only";
// CONTRACT (owned by the services workstream). Text-to-speech via Smallest.ai.
// Returns null when no key is configured; the client then falls back to the browser's speechSynthesis.
// Implementations must cache by (voice, text) to save credits and record usage (service 'voice').
export async function synthesize(_o: { text: string; orgId?: string | null; userId?: string | null; sessionId?: string | null }): Promise<{ audio: ArrayBuffer; contentType: string } | null> {
  return null;
}
