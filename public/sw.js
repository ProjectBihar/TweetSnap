/* TweetSnap service worker.
 *
 * - The app shell is available offline after the first successful visit.
 * - Content-hashed Next.js assets are cache-first for fast repeat launches.
 * - Fonts and app icons are stale-while-revalidate.
 * - Tweet APIs and remote media always stay on the network so fetched content
 *   and exports cannot be made stale by the worker.
 * - Updates wait until the user accepts the in-app refresh prompt.
 */
const CACHE_PREFIX = "tweetsnap-";
const SHELL_CACHE = `${CACHE_PREFIX}shell-v3`;
const RUNTIME_CACHE = `${CACHE_PREFIX}runtime-v3`;
const MAX_RUNTIME_ENTRIES = 80;

const CORE_ASSETS = [
  "/",
  "/manifest.webmanifest",
  "/tweetsnap-logo.svg",
  "/apple-touch-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/fonts/Chirp-Regular.woff2",
  "/fonts/Chirp-Medium.woff2",
  "/fonts/Chirp-Bold.woff2",
];

const canCache = (response) =>
  response.ok && (response.type === "basic" || response.type === "cors");

async function trimCache(cache, maximum) {
  const keys = await cache.keys();
  const excess = keys.length - maximum;
  if (excess > 0) {
    await Promise.all(keys.slice(0, excess).map((request) => cache.delete(request)));
  }
}

async function putRuntime(request, response) {
  if (!canCache(response)) return;
  const cache = await caches.open(RUNTIME_CACHE);
  await cache.put(request, response);
  await trimCache(cache, MAX_RUNTIME_ENTRIES);
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  await putRuntime(request, response.clone());
  return response;
}

async function staleWhileRevalidate(event) {
  const cached = await caches.match(event.request);
  const network = fetch(event.request)
    .then(async (response) => {
      await putRuntime(event.request, response.clone());
      return response;
    })
    .catch(() => null);

  if (cached) {
    event.waitUntil(network);
    return cached;
  }

  return (await network) || Response.error();
}

async function navigationResponse(request) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);

  try {
    const response = await fetch(request, { signal: controller.signal });
    if (canCache(response)) {
      const cache = await caches.open(SHELL_CACHE);
      await cache.put("/", response.clone());
    }
    return response;
  } catch {
    return (await caches.match("/")) || Response.error();
  } finally {
    clearTimeout(timeout);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.addAll(CORE_ASSETS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key.startsWith(CACHE_PREFIX)
                && key !== SHELL_CACHE
                && key !== RUNTIME_CACHE,
            )
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    void self.skipWaiting();
    return;
  }

  if (event.data?.type !== "CACHE_URLS" || !Array.isArray(event.data.urls)) return;

  const urls = event.data.urls.filter((value) => {
    try {
      const url = new URL(value, self.location.origin);
      return url.origin === self.location.origin
        && (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/"));
    } catch {
      return false;
    }
  });

  event.waitUntil(
    caches
      .open(RUNTIME_CACHE)
      .then((cache) => Promise.allSettled(urls.map((url) => cache.add(url))))
      .then(() => caches.open(RUNTIME_CACHE))
      .then((cache) => trimCache(cache, MAX_RUNTIME_ENTRIES)),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("range")) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(navigationResponse(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  if (
    url.pathname.startsWith("/fonts/")
    || url.pathname.startsWith("/icons/")
    || url.pathname === "/apple-touch-icon.png"
    || url.pathname === "/tweetsnap-logo.svg"
    || url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(staleWhileRevalidate(event));
  }
});
