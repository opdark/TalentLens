import { describe, expect, it } from "vitest";
import { contentSecurityPolicy, securityHeaders } from "../security-headers";

describe("security headers", () => {
  it("blocks framing and plugins, and allows Supabase", () => {
    const csp = contentSecurityPolicy({ supabaseUrl: "https://abc.supabase.co", dev: false });
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("connect-src 'self' https://abc.supabase.co wss://abc.supabase.co");
    expect(csp).toContain("upgrade-insecure-requests");
    expect(csp).not.toContain("'unsafe-eval'");
  });
  it("relaxes only for local development", () => {
    const csp = contentSecurityPolicy({ supabaseUrl: "http://127.0.0.1:54321", dev: true });
    expect(csp).toContain("'unsafe-eval'");
    expect(csp).toContain("ws://127.0.0.1:54321");
    expect(csp).not.toContain("upgrade-insecure-requests");
    expect(securityHeaders({ dev: true }).some((h) => h.key === "Strict-Transport-Security")).toBe(false);
  });
  it("sends HSTS in production", () => {
    expect(securityHeaders({ dev: false }).find((h) => h.key === "Strict-Transport-Security")?.value).toContain("max-age=63072000");
  });
});
