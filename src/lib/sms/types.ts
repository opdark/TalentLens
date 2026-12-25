import "server-only";

export type SmsIntegration = { config: Record<string, unknown>; secrets: Record<string, string> };

/** Add a provider (e.g. Hubtel SMS) by implementing this and registering it in ./index.ts. */
export interface SmsProvider {
  id: string;
  send(to: string, body: string): Promise<{ ok: boolean; id?: string; error?: string }>;
}

/** Rough GSM-7 segment count (160 chars, or 153 per part when split; 70/67 for unicode). */
export function segments(body: string) {
  const gsm = /^[\x0A\x0D\x20-\x7E£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/.test(body);
  const [single, multi] = gsm ? [160, 153] : [70, 67];
  return body.length <= single ? 1 : Math.ceil(body.length / multi);
}
