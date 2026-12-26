import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ db: vi.fn() }));
import { authorizationServerMetadata, protectedResourceMetadata, redirectWith, validRedirect } from "@/lib/oauth/server";
import { handleRpc, type Tool } from "@/lib/mcp/protocol";

describe("OAuth", () => {
  it("accepts https and loopback redirects only", () => {
    expect(validRedirect("https://claude.ai/api/mcp/auth_callback")).toBe(true);
    expect(validRedirect("http://localhost:8976/callback")).toBe(true);
    expect(validRedirect("http://127.0.0.1:3000/cb")).toBe(true);
    expect(validRedirect("http://evil.example/cb")).toBe(false);
    expect(validRedirect("https://claude.ai/cb#frag")).toBe(false);
    expect(validRedirect("javascript:alert(1)")).toBe(false);
  });
  it("advertises PKCE S256 and points the resource at its server", () => {
    const as = authorizationServerMetadata();
    const pr = protectedResourceMetadata();
    expect(as.code_challenge_methods_supported).toEqual(["S256"]);
    expect(pr.authorization_servers).toEqual([as.issuer]);
    expect(pr.resource).toBe(`${as.issuer}/api/mcp`);
  });
  it("returns code, state and issuer to the client", () => {
    const u = new URL(redirectWith("https://claude.ai/cb?x=1", { code: "abc", state: "s1", error: null }));
    expect(u.searchParams.get("code")).toBe("abc");
    expect(u.searchParams.get("state")).toBe("s1");
    expect(u.searchParams.get("x")).toBe("1");
    expect(u.searchParams.has("error")).toBe(false);
    expect(u.searchParams.get("iss")).toBeTruthy();
  });
});

describe("write tool annotations", () => {
  it("marks write and destructive tools", async () => {
    const tools: Tool<null>[] = [
      { name: "r", title: "R", description: "", inputSchema: { type: "object", properties: {} }, run: async () => ({}) },
      { name: "w", title: "W", description: "", inputSchema: { type: "object", properties: {} }, write: true, run: async () => ({}) },
      { name: "d", title: "D", description: "", inputSchema: { type: "object", properties: {} }, write: true, destructive: true, run: async () => ({}) },
    ];
    const r = await handleRpc({ jsonrpc: "2.0", id: 1, method: "tools/list" }, tools, null, "");
    const a = (r?.result as { tools: { annotations: Record<string, boolean> }[] }).tools.map((t) => t.annotations);
    expect(a[0].readOnlyHint).toBe(true);
    expect(a[1]).toMatchObject({ readOnlyHint: false, destructiveHint: false });
    expect(a[2]).toMatchObject({ readOnlyHint: false, destructiveHint: true });
  });
});
