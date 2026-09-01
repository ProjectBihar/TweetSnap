/* TweetSnap minimal service worker.
 * Goals (kept deliberately small):
 *  1. Satisfy PWA installability on browsers that still require a SW.
 *  2. Offline: top-level navigations fall back to the cached app shell.
 *
 * Deliberately NOT intercepted (they pass through untouched, exactly as if
 * no service worker existed):
 *  - /api/* (dynamic serverless endpoints)
 *  - fonts, images, stylesheets, media — the PDF/PNG export pipelines
 *    re-fetch these inside hidden print/capture documents; keeping the SW
 *    out of that path is what makes exports deterministic.
 * Only /_next/static/* is served cache-first: those URLs are content-hashed
 * (immutable), so a cached hit is always correct.
 */
const CACHE = "tweetsnap-v2";
const SHELL = ["/"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Immutable, content-hashed build assets → cache-first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
    return;
  }

  // Top-level navigations → network-first with offline shell fallback.
  // Everything else (fonts, images, /api/, …) is NOT intercepted.
  if (request.mode !== "navigate") return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match("/").then((shell) => shell || Response.error()))
  );
});
