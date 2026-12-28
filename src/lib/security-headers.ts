// Security headers sent with every response (wired in next.config.ts).
//
// The CSP is static (no nonce) so static and cached pages keep working. It still blocks the attacks that
// matter most here: framing (clickjacking), plugins, <base> hijacking, and scripts or connections to any
// origin we don't use. Inline scripts stay allowed for the theme script in the root layout.
//
// Outside origins the browser really talks to:
// - Supabase (auth, storage, realtime): from NEXT_PUBLIC_SUPABASE_URL.
// - MediaPipe face check in the interview room: wasm from cdn.jsdelivr.net, model from storage.googleapis.com.
// - The booking page embeds the employer's own booking link (any https page).

export type HeaderPair = { key: string; value: string };

function origin(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

export function contentSecurityPolicy(opts: { supabaseUrl?: string; dev: boolean }): string {
  const sb = origin(opts.supabaseUrl);
  const sbWs = sb ? sb.replace(/^http/, "ws") : null;
  const media = ["https://cdn.jsdelivr.net", "https://storage.googleapis.com"];
  const dev = opts.dev ? ["http://localhost:*", "http://127.0.0.1:*", "ws://localhost:*", "ws://127.0.0.1:*"] : [];

  const directives: Record<string, string[]> = {
    "default-src": ["'self'"],
    "script-src": ["'self'", "'unsafe-inline'", "'wasm-unsafe-eval'", "https://cdn.jsdelivr.net", ...(opts.dev ? ["'unsafe-eval'"] : [])],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:", "blob:", "https:"],
    "font-src": ["'self'", "data:"],
    "media-src": ["'self'", "data:", "blob:", ...(sb ? [sb] : [])],
    "connect-src": ["'self'", ...(sb ? [sb] : []), ...(sbWs ? [sbWs] : []), ...media, ...dev],
    "worker-src": ["'self'", "blob:"],
    "frame-src": ["'self'", "https:"],
    "frame-ancestors": ["'none'"],
    "object-src": ["'none'"],
    "base-uri": ["'self'"],
    "manifest-src": ["'self'"],
  };
  const parts = Object.entries(directives).map(([k, v]) => `${k} ${[...new Set(v)].join(" ")}`);
  if (!opts.dev) parts.push("upgrade-insecure-requests");
  return parts.join("; ");
}

export function securityHeaders(opts: { supabaseUrl?: string; dev: boolean }): HeaderPair[] {
  const headers: HeaderPair[] = [
    { key: "Content-Security-Policy", value: contentSecurityPolicy(opts) },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    // Camera and microphone for the interview room and voice answers; nothing else.
    { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ];
  if (!opts.dev) headers.push({ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" });
  return headers;
}
