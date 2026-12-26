import http from "node:http";
import type { AddressInfo, LookupFunction } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { checkUrl, isBlockedIp } from "../ssrf";
import { safeFetchHtml } from "../safefetch";

describe("isBlockedIp", () => {
  it.each(["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255"])(
    "blocks IPv4 %s",
    (ip) => {
      expect(isBlockedIp(ip)).toBe(true);
    },
  );
  it.each([
    "::1",
    "::",
    "fe80::1",
    "fc00::1",
    "fd12:3456::1",
    "::ffff:127.0.0.1",
    "::ffff:7f00:1",
    "::ffff:169.254.169.254",
    "64:ff9b::a00:1",
    "2002:7f00:1::",
    "ff02::1",
    "2001:db8::1",
    "[::1]",
  ])("blocks IPv6 %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });
  it.each(["8.8.8.8", "1.1.1.1", "172.32.0.1", "2606:4700:4700::1111", "::ffff:8.8.8.8"])("allows public %s", (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });
  it("treats garbage as blocked", () => {
    expect(isBlockedIp("not-an-ip")).toBe(true);
  });
});

describe("checkUrl", () => {
  it("allows public http(s) links", () => {
    expect(checkUrl("https://remotive.com/remote-jobs/x").hostname).toBe("remotive.com");
    expect(checkUrl("http://example.com:80/a").hostname).toBe("example.com");
  });
  it.each([
    "file:///etc/passwd",
    "ftp://example.com/",
    "javascript:alert(1)",
    "gopher://example.com",
    "http://localhost/",
    "http://LOCALHOST./",
    "http://127.0.0.1/",
    "http://169.254.169.254/latest/meta-data",
    "http://metadata.google.internal/",
    "http://[::1]/",
    "http://[::ffff:10.0.0.1]/",
    "http://2130706433/",
    "http://0x7f000001/",
    "http://user:pass@example.com/",
    "https://example.com:8443/",
    "http://intranet/",
    "not a url",
  ])("refuses %s", (u) => {
    expect(() => checkUrl(u)).toThrow();
  });
});

describe("safeFetchHtml", () => {
  let server: http.Server;
  let port = 0;
  // Every test hostname resolves to the local server; the real guard would refuse 127.0.0.1.
  const lookup: LookupFunction = (_h, opts, cb) => {
    if ((opts as { all?: boolean }).all) (cb as unknown as (e: null, a: { address: string; family: number }[]) => void)(null, [{ address: "127.0.0.1", family: 4 }]);
    else cb(null, "127.0.0.1", 4);
  };

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const u = req.url ?? "/";
      if (u === "/job") return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<html><body><h1>Nurse</h1></body></html>");
      if (u === "/to-job") return res.writeHead(302, { location: "/job" }).end();
      if (u === "/to-metadata") return res.writeHead(302, { location: "http://169.254.169.254/latest" }).end();
      if (u === "/to-file") return res.writeHead(302, { location: "file:///etc/passwd" }).end();
      if (u.startsWith("/loop")) return res.writeHead(302, { location: `/loop${u.length}` }).end();
      if (u === "/pdf") return res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF");
      if (u === "/big") return res.writeHead(200, { "content-type": "text/html" }).end("x".repeat(5000));
      if (u === "/slow") return setTimeout(() => res.writeHead(200, { "content-type": "text/html" }).end("late"), 1500);
      res.writeHead(404).end();
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    port = (server.address() as AddressInfo).port;
  });
  afterAll(() => server.close());

  const opts = () => ({ lookup, ports: [port] });
  const at = (path: string) => `http://jobs.example.com:${port}${path}`;

  it("fetches HTML and follows a safe redirect", async () => {
    const r = await safeFetchHtml(at("/to-job"), opts());
    expect(r.html).toContain("Nurse");
    expect(r.url).toBe(at("/job"));
  });
  it("refuses redirects to metadata IPs and other schemes", async () => {
    await expect(safeFetchHtml(at("/to-metadata"), opts())).rejects.toThrow(/not allowed|port/);
    await expect(safeFetchHtml(at("/to-file"), opts())).rejects.toThrow(/http/);
  });
  it("stops after 3 redirects", async () => {
    await expect(safeFetchHtml(at("/loop"), opts())).rejects.toThrow(/redirects/);
  });
  it("refuses non-HTML, oversized and slow pages", async () => {
    await expect(safeFetchHtml(at("/pdf"), opts())).rejects.toThrow(/not a web page/);
    await expect(safeFetchHtml(at("/big"), { ...opts(), maxBytes: 1000 })).rejects.toThrow(/too large/);
    await expect(safeFetchHtml(at("/slow"), { ...opts(), timeoutMs: 300 })).rejects.toThrow(/too long/);
  });
  it("the default DNS guard refuses hosts that resolve to private addresses", async () => {
    await expect(safeFetchHtml(`http://localtest.me:${port}/job`, { ports: [port] })).rejects.toThrow();
  });
});
