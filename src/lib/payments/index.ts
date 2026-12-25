import "server-only";
// CONTRACT (owned by the services workstream). Provider-agnostic payments.
// The active provider is the integrations row with category='payments' and is_active=true.

export type CheckoutResult = { url: string; reference: string; provider: string };

/**
 * Creates a pending payment for a points pack and returns the hosted checkout URL.
 * In local dev with no provider key, returns a mock checkout URL (/api/payments/mock?reference=...).
 */
export async function createCheckout(_o: { userId: string; email: string; packId: string }): Promise<CheckoutResult> {
  throw new Error("payments.createCheckout not implemented yet");
}

/** Verifies a payment by reference with the provider and credits points once. */
export async function verifyAndCredit(_reference: string): Promise<{ ok: boolean; status: string }> {
  throw new Error("payments.verifyAndCredit not implemented yet");
}
