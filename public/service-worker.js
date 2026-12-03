const HTML_CACHE = "mmun-ejs-html-v1";

// Strictly EJS-rendered HTML routes only (zero CSS, JS, images, or JSON endpoints)
const CACHEABLE_HTML_PATHS = new Set([
  "/",
  "/home",
  "/chats",
  "/chatspage",
  "/interests",
  "/notics",
  "/jobs",
  "/tmt",
  "/posts",
  "/userProfile",
  "/contacts",
  "/about",
  "/privacyPolicy",
  "/versions/updates",
]);

const AUTH_RESET_PATHS = new Set(["/login", "/signup", "/logout"]);
const PROFILE_MUTATION_PATHS = new Set([
  "/profile/update/text",
  "/upload-image",
  "/editProfile",
]);

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key !== HTML_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

async function clearHtmlCache() {
  try {
    await caches.delete(HTML_CACHE);
  } catch {
    // ignore cache deletion errors
  }
}

async function notifySessionExpired() {
  try {
    const windowClients = await self.clients.matchAll({
      type: "window",
      includeUncontrolled: true,
    });
    for (const client of windowClients) {
      client.postMessage({ type: "MMUN_SESSION_EXPIRED" });
    }
  } catch {
    // ignore postMessage errors
  }
}

function isCacheableHtmlResponse(response) {
  if (!response || response.status !== 200 || response.redirected) return false;
  if (response.headers.get("X-MMUN-Auth") === "unauthenticated") return false;
  const contentType = response.headers.get("content-type") || "";
  return contentType.includes("text/html");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // Wipe cached HTML whenever user logs in, signs up, or logs out
  if (AUTH_RESET_PATHS.has(url.pathname)) {
    event.waitUntil(clearHtmlCache());
    return;
  }

  // Invalidate cached /userProfile HTML when profile is edited
  if (request.method !== "GET") {
    if (PROFILE_MUTATION_PATHS.has(url.pathname)) {
      event.waitUntil(
        caches.open(HTML_CACHE).then((cache) => cache.delete("/userProfile"))
      );
    }
    return;
  }

  // Strictly intercept HTML page navigations (and explicit HTML warm requests) ONLY.
  // All CSS, JS, images, fonts, and API requests pass directly to the network.
  const isWarmHtml = request.headers.get("X-MMUN-Warm-HTML") === "1";
  const isHtmlRequest = request.mode === "navigate" || isWarmHtml;
  if (!isHtmlRequest) return;

  if (/\.[a-z0-9]+$/i.test(url.pathname)) return;
  if (!CACHEABLE_HTML_PATHS.has(url.pathname)) return;

  const cacheKey = url.pathname;

  event.respondWith(
    (async () => {
      const cache = await caches.open(HTML_CACHE);
      const cachedResponse = await cache.match(cacheKey);

      const networkPromise = fetch(request)
        .then(async (networkResponse) => {
          if (networkResponse.headers.get("X-MMUN-Auth") === "unauthenticated") {
            await clearHtmlCache();
            if (cachedResponse) {
              await notifySessionExpired();
            }
            return networkResponse;
          }

          if (isCacheableHtmlResponse(networkResponse)) {
            await cache.put(cacheKey, networkResponse.clone());
          }
          return networkResponse;
        })
        .catch(() => null);

      if (cachedResponse) {
        event.waitUntil(networkPromise);
        return cachedResponse;
      }

      const freshResponse = await networkPromise;
      if (freshResponse) return freshResponse;

      return new Response("Offline — page unavailable right now.", {
        status: 503,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    })()
  );
});
