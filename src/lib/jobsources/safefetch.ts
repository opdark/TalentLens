import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { LookupFunction } from "node:net";
import zlib from "node:zlib";
import { USER_AGENT } from "./http";
import { checkUrl, isBlockedIp, UrlRefused as FetchRefused } from "./ssrf";

export { checkUrl, isBlockedIp, UrlRefused as FetchRefused } from "./ssrf";

export type SafeFetchOpts = { timeoutMs?: number; maxBytes?: number; maxRedirects?: number; /** Tests only. */ lookup?: LookupFunction; /** Tests only. */ ports?: number[] };

/**
 * DNS lookup that refuses private, loopback, link-local and metadata addresses. It runs at
 * connect time, so a host can't pass a check and then resolve somewhere else (DNS rebinding).
 */
const guardedLookup: LookupFunction = (hostname, options, cb) => {
  dnsLookup(hostname, { ...options, all: true, verbatim: true }, (err, addrs) => {
    if (err) return cb(err, "", 0);
    const list = (Array.isArray(addrs) ? addrs : [addrs]) as LookupAddress[];
    const bad = list.find((a) => isBlockedIp(a.address));
    if (!list.length || bad) return cb(new FetchRefused("That address is not allowed"), "", 0);
    if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, list);
    cb(null, list[0].address, list[0].family);
  });
};

function once(
  url: URL,
  o: Required<Omit<SafeFetchOpts, "maxRedirects" | "ports">>,
  deadline: number,
): Promise<{ status: number; location: string | null; type: string; body: Buffer }> {
  return new Promise((resolve, reject) => {
    const lib = url.protocol === "https:" ? https : http;
    const req = lib.request(
      url,
      {
        method: "GET",
        lookup: o.lookup,
        headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xhtml+xml", "Accept-Encoding": "gzip, deflate, br", "Accept-Language": "en" },
        timeout: Math.max(1, deadline - Date.now()),
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = String(res.headers["content-type"] ?? "").toLowerCase();
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location ? String(res.headers.location) : null, type, body: Buffer.alloc(0) });
        }
        if (status >= 200 && status < 300 && !/^(text\/html|application\/xhtml\+xml)/.test(type)) {
          res.destroy();
          return reject(new FetchRefused("That link is not a web page"));
        }
        const enc = String(res.headers["content-encoding"] ?? "").toLowerCase();
        const stream =
          enc === "gzip" ? res.pipe(zlib.createGunzip()) : enc === "br" ? res.pipe(zlib.createBrotliDecompress()) : enc === "deflate" ? res.pipe(zlib.createInflate()) : res;
        const chunks: Buffer[] = [];
        let size = 0;
        stream.on("data", (c: Buffer) => {
          size += c.length;
          if (size > o.maxBytes) {
            req.destroy();
            stream.destroy();
            reject(new FetchRefused("That page is too large"));
          } else chunks.push(c);
        });
        stream.on("end", () => resolve({ status, location: null, type, body: Buffer.concat(chunks) }));
        stream.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new FetchRefused("That page took too long to answer")));
    req.on("error", reject);
    req.end();
  });
}

/**
 * Fetches a public web page for the "paste a job link" flow with SSRF protection:
 * http(s) only, standard ports, no private/loopback/link-local/metadata hosts (checked on every
 * hop and at connect time), at most 3 redirects followed by hand, an overall timeout, a size cap,
 * and HTML responses only.
 */
export async function safeFetchHtml(raw: string, opts: SafeFetchOpts = {}): Promise<{ url: string; html: string }> {
  const o = { timeoutMs: opts.timeoutMs ?? 8000, maxBytes: opts.maxBytes ?? 1_500_000, lookup: opts.lookup ?? guardedLookup };
  const maxRedirects = opts.maxRedirects ?? 3;
  const ports = opts.ports ?? [80, 443];
  const deadline = Date.now() + o.timeoutMs;
  let url = checkUrl(raw, ports);
  for (let hop = 0; ; hop++) {
    if (Date.now() >= deadline) throw new FetchRefused("That page took too long to answer");
    const res = await once(url, o, deadline);
    if (res.status >= 300 && res.status < 400) {
      if (!res.location || hop >= maxRedirects) throw new FetchRefused("That link redirects too many times");
      url = checkUrl(new URL(res.location, url).toString(), ports);
      continue;
    }
    if (res.status < 200 || res.status >= 300) throw new FetchRefused(`That page answered ${res.status}`);
    const charset = /charset=([\w-]+)/.exec(res.type)?.[1]?.toLowerCase();
    let html: string;
    try {
      html = new TextDecoder(charset && charset !== "utf8" ? charset : "utf-8").decode(res.body);
    } catch {
      html = res.body.toString("utf8");
    }
    return { url: url.toString(), html };
  }
}
