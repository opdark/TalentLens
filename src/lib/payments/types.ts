import "server-only";

export type PaymentStatus = "success" | "pending" | "failed";

export type InitializeInput = {
  reference: string;
  email: string;
  amountCents: number;
  currency: string;
  callbackUrl: string;
  metadata: Record<string, string>;
};

export interface PaymentProvider {
  id: string;
  /** Starts a hosted checkout. providerRef is stored with the payment (e.g. a Stripe session id). */
  initialize(o: InitializeInput): Promise<{ url: string; providerRef?: string }>;
  /** Asks the provider for the payment's state. amountCents is in the smallest unit; currency upper-case. */
  verify(reference: string): Promise<{ status: PaymentStatus; amountCents: number; currency: string; raw: unknown }>;
  /** Checks a webhook's authenticity. Returns the payment reference, or null if invalid or irrelevant. */
  verifyWebhook(req: Request): Promise<{ reference: string; event: string } | null>;
}

export class PaymentConfigError extends Error {}

export async function readJson(res: Response, provider: string) {
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = { text };
  }
  if (!res.ok) {
    const msg = (body as { message?: string; error?: { message?: string } } | null)?.message ?? (body as { error?: { message?: string } })?.error?.message ?? text.slice(0, 200);
    throw new Error(`${provider} ${res.status}: ${msg}`);
  }
  return body as Record<string, unknown>;
}

export const toMinor = (major: unknown) => Math.round(Number(major) * 100);
