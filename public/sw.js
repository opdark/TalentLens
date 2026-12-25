/* TalentLens service worker: network-first for pages, cache-first for static assets.
   Never caches /api, /interview, /admin, /employer, /auth or any non-GET request. */
const VERSION = "tl-v1";
const SHELL = ["/offline", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];
const NEVER = [/^\/api\//, /^\/interview(\/|$)/, /^\/admin(\/|$)/, /^\/employer(\/|$)/, /^\/auth\//, /^\/sign-(in|out|up)/, /^\/practice(\/|$)/, /^\/r\//];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (NEVER.some((re) => re.test(url.pathname))) return;

  // Static build assets and icons: cache-first (they are content-hashed).
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSION).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  // Pages: network-first; fall back to a cached copy of public pages, then /offline.
  if (req.mode === "navigate") {
    const publicPage = url.pathname === "/" || /^\/(jobs\/[^/]+|for-employers|pricing|demo|offline)$/.test(url.pathname);
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && publicPage && !url.search) {
            const copy = res.clone();
            caches.open(VERSION).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/offline"))),
    );
  }
});
