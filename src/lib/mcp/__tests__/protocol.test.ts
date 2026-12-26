import { describe, expect, it } from "vitest";
import { argId, argInt, handleRpc, ToolError, type Tool } from "@/lib/mcp/protocol";

type C = { who: string };
const tools: Tool<C>[] = [
  {
    name: "hello",
    title: "Hello",
    description: "Says hello",
    inputSchema: { type: "object", properties: { n: { type: "number" } } },
    run: async (a, c) => ({ hi: c.who, n: argInt(a, "n", 1, 1, 5) }),
  },
  {
    name: "fails",
    title: "Fails",
    description: "Bad input",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      throw new ToolError("Nope.");
    },
  },
  {
    name: "crashes",
    title: "Crashes",
    description: "Bug",
    inputSchema: { type: "object", properties: {} },
    run: async () => {
      throw new Error("secret db detail");
    },
  },
];
const call = (msg: unknown) => handleRpc(msg, tools, { who: "ama" }, "Read-only.");

describe("MCP protocol", () => {
  it("initializes, echoing a supported version", async () => {
    const r = await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } });
    expect(r?.result).toMatchObject({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "talentlens" }, instructions: "Read-only." });
    const r2 = await call({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } });
    expect((r2?.result as { protocolVersion: string }).protocolVersion).toBe("2025-11-25");
  });
  it("ignores notifications", async () => {
    expect(await call({ jsonrpc: "2.0", method: "notifications/initialized" })).toBeNull();
  });
  it("lists tools as read-only", async () => {
    const r = await call({ jsonrpc: "2.0", id: 3, method: "tools/list" });
    const list = (r?.result as { tools: { name: string; annotations: { readOnlyHint: boolean } }[] }).tools;
    expect(list.map((t) => t.name)).toEqual(["hello", "fails", "crashes"]);
    expect(list.every((t) => t.annotations.readOnlyHint)).toBe(true);
    expect(JSON.stringify(list)).not.toContain("run");
  });
  it("calls a tool with the caller's context", async () => {
    const r = await call({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "hello", arguments: { n: 9 } } });
    expect(r?.result).toMatchObject({ isError: false, structuredContent: { hi: "ama", n: 5 } });
  });
  it("returns tool errors as results, and hides internal errors", async () => {
    const a = await call({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "fails" } });
    expect(a?.result).toMatchObject({ isError: true, content: [{ text: "Nope." }] });
    const b = await call({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "crashes" } });
    expect(JSON.stringify(b)).not.toContain("secret");
  });
  it("rejects unknown tools, methods and bad requests", async () => {
    expect((await call({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "nope" } }))?.error?.code).toBe(-32602);
    expect((await call({ jsonrpc: "2.0", id: 8, method: "resources/list" }))?.error?.code).toBe(-32601);
    expect((await call({ id: 9, method: "ping" }))?.error?.code).toBe(-32600);
    expect((await call({ jsonrpc: "2.0", id: 10, method: "ping" }))?.result).toEqual({});
  });
  it("validates ids", () => {
    expect(() => argId({ x: "1; drop table" }, "x")).toThrow(ToolError);
    expect(argId({ x: "6cb43989-5785-40c6-bb18-fdbf57290d86" }, "x")).toBe("6cb43989-5785-40c6-bb18-fdbf57290d86");
  });
});
