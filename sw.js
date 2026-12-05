/*
 * Islamic Calendar PWA - Service Worker
 * নতুন আপডেট প্রকাশ করলে শুধু CACHE_VERSION পরিবর্তন করলেই পুরোনো cache মুছে নতুন cache তৈরি হবে।
 */
const CACHE_VERSION = "bd-islamic-calendar-v1.0.1";
const APP_CACHE = `${CACHE_VERSION}-app`;
const RUNTIME_CACHE = `${CACHE_VERSION}-runtime`;

const APP_SHELL = [
  "./",
  "./Rmd.html",
  "./manifest.json",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(
      cacheNames
        .filter(name =>
          name.startsWith("bd-islamic-calendar-") &&
          name !== APP_CACHE &&
          name !== RUNTIME_CACHE
        )
        .map(name => caches.delete(name))
    );
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);

  // Only handle same-origin GET requests. Weather/API calls remain live.
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  // HTML pages: network-first so published updates are fetched when online.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response && response.ok) {
          const cache = await caches.open(APP_CACHE);
          await cache.put(request, response.clone());
        }
        return response;
      } catch (error) {
        return (
          await caches.match(request) ||
          await caches.match("./Rmd.html") ||
          await caches.match("./")
        );
      }
    })());
    return;
  }

  // Static assets: cache-first for quick loading, update cache from network.
  event.respondWith((async () => {
    const cached = await caches.match(request);

    const refresh = fetch(request).then(async response => {
      if (response && response.ok && response.type === "basic") {
        const cache = await caches.open(RUNTIME_CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    });

    if (cached) {
      event.waitUntil(refresh.catch(() => {}));
      return cached;
    }

    try {
      return await refresh;
    } catch (error) {
      return new Response("Offline", {
        status: 503,
        statusText: "Offline",
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }
  })());
});

// Optional: page can ask the waiting worker to activate immediately.
self.addEventListener("message", event => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});
