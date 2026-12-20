/* eslint-disable no-undef */
/* ============================================================================
   firebase-messaging-sw.js — MMUN Root Push Service Worker (iOS 16.4+ & Web)
   Handles FCM Web Push messages (wrapping Apple APNs endpoints & Chromium/Edge)
   even when the PWA is closed or right after a device restart.
   ============================================================================ */

try {
  importScripts("/api/push/sw-config.js");
} catch (err) {
  self.__MMUN_FIREBASE_PUBLIC = { configured: false, firebaseConfig: {} };
}

importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

const REELS_MEDIA_CACHE = "mmun-reels-media-v2";
const MAX_REELS_CACHE_ITEMS = 72;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("mmun-reels-media-") && k !== REELS_MEDIA_CACHE)
            .map((k) => caches.delete(k)),
        ),
      ),
    ]),
  );
});

function isCacheableReelsAsset(request) {
  if (!request || request.method !== "GET") return false;
  if (request.headers && request.headers.has("range")) return false;
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return false;
  }
  const sameOrigin = url.origin === self.location.origin;
  const r2Origin = typeof self.__MMUN_R2_ORIGIN === "string" ? self.__MMUN_R2_ORIGIN.trim() : "";
  const isR2Origin =
    (r2Origin && url.origin === r2Origin) || url.hostname.endsWith(".r2.dev");
  const isImageKit = url.hostname === "ik.imagekit.io" || url.hostname.endsWith(".imagekit.io");
  if (!sameOrigin && !isR2Origin && !isImageKit) return false;

  const p = url.pathname.toLowerCase();
  if (p === "/api/reels/poster" || p.startsWith("/mediafiles/reels/posters/")) return true;
  // Cache immutable video segments only; never cache mutable .m3u8 playlists in SW
  if (p.endsWith(".ts") || p.endsWith(".m4s")) return true;
  return false;
}

async function trimReelsCache(cache) {
  try {
    const keys = await cache.keys();
    if (keys.length > MAX_REELS_CACHE_ITEMS) {
      const excess = keys.length - MAX_REELS_CACHE_ITEMS;
      for (let i = 0; i < excess; i += 1) {
        await cache.delete(keys[i]);
      }
    }
  } catch {
    // non-fatal
  }
}

self.addEventListener("fetch", (event) => {
  if (!isCacheableReelsAsset(event.request)) return;

  event.respondWith(
    (async () => {
      try {
        const cache = await caches.open(REELS_MEDIA_CACHE);
        const cached = await cache.match(event.request);
        if (cached) {
          return cached;
        }
        const netRes = await fetch(event.request);
        if (
          netRes &&
          netRes.status === 200 &&
          !netRes.headers.has("content-range") &&
          (netRes.type === "basic" || netRes.type === "cors")
        ) {
          cache
            .put(event.request, netRes.clone())
            .then(() => trimReelsCache(cache))
            .catch(() => {});
        }
        return netRes;
      } catch {
        return fetch(event.request);
      }
    })(),
  );
});

function resolveTargetUrl(rawUrl) {
  const fallback = "/notics";
  if (!rawUrl || typeof rawUrl !== "string") return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed, self.location.origin);
    if (parsed.origin === self.location.origin) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
    return parsed.href;
  } catch {
    return trimmed.startsWith("/") ? trimmed : fallback;
  }
}

function buildNotificationDisplay(payload) {
  const data = (payload && payload.data) || {};
  const notif = (payload && payload.notification) || {};

  const title =
    String(data.title || notif.title || "MMUN").trim() || "MMUN";
  const body =
    String(
      data.message ||
        data.body ||
        notif.body ||
        "You have a new update waiting on MMUN."
    ).trim() || "You have a new update waiting on MMUN.";

  const targetUrl = resolveTargetUrl(
    data.targetUrl ||
      (payload && payload.fcmOptions && payload.fcmOptions.link) ||
      data.url
  );
  const declineUrl = data.declineUrl ? resolveTargetUrl(data.declineUrl) : "";
  const messageUrl = data.messageUrl ? resolveTargetUrl(data.messageUrl) : "";

  const imageUrl = String(data.imageUrl || notif.image || "").trim();
  const isCall = String(data.type || "").toLowerCase() === "call";
  const isHigh = String(data.priority || "").toLowerCase() === "true" || isCall;

  const options = {
    body,
    icon: "/icons/mmun-192.png",
    badge: "/icons/mmun-192.png",
    tag: isCall ? "mmun-call-alert" : `mmun-${data.type || "msg"}-${Date.now()}`,
    renotify: true,
    requireInteraction: isCall || isHigh,
    data: {
      url: targetUrl,
      declineUrl,
      messageUrl,
      type: String(data.type || "msg"),
    },
  };

  if (isCall) {
    options.vibrate = [400, 200, 400, 200, 400];
    options.actions = [
      { action: "accept", title: "Accept" },
      { action: "decline", title: "Decline" },
    ];
  }

  if (imageUrl && /^https?:\/\//i.test(imageUrl)) {
    options.image = imageUrl;
  }

  return { title, options };
}

let firebaseMessagingInitialized = false;
try {
  const pub = self.__MMUN_FIREBASE_PUBLIC || {};
  const cfg = pub.firebaseConfig || {};
  if (
    cfg.apiKey &&
    cfg.projectId &&
    cfg.messagingSenderId &&
    cfg.appId &&
    typeof firebase !== "undefined"
  ) {
    if (!firebase.apps || !firebase.apps.length) {
      firebase.initializeApp(cfg);
    }
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      const { title, options } = buildNotificationDisplay(payload);
      // Apple iOS Web Push rule: EVERY push must display a visible notification.
      return self.registration.showNotification(title, options);
    });
    firebaseMessagingInitialized = true;
  }
} catch (err) {
  console.warn("[MMUN SW] Firebase messaging init fallback:", err && err.message);
}

if (!firebaseMessagingInitialized) {
  self.addEventListener("push", (event) => {
    let payload = {};
    try {
      payload = event.data ? event.data.json() : {};
    } catch {
      const text = event.data ? event.data.text() : "";
      payload = { data: { title: "MMUN", message: text } };
    }
    const { title, options } = buildNotificationDisplay(payload);
    event.waitUntil(self.registration.showNotification(title, options));
  });
}

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const notifData = (event.notification && event.notification.data) || {};

  if (event.action === "decline" && notifData.declineUrl) {
    const declineEndpoint = new URL(resolveTargetUrl(notifData.declineUrl), self.location.origin).href;
    event.waitUntil(
      fetch(declineEndpoint, {
        method: "POST",
        headers: { Accept: "application/json" },
        credentials: "include",
      }).catch(() => undefined)
    );
    return;
  }

  const targetUrl = resolveTargetUrl(notifData.url);
  const fullTargetUrl = new URL(targetUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url && client.url.startsWith(self.location.origin)) {
            if ("focus" in client) {
              return client.focus().then((focused) => {
                if (focused && "navigate" in focused && focused.url !== fullTargetUrl) {
                  return focused.navigate(fullTargetUrl).catch(() => focused);
                }
                return focused;
              });
            }
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(fullTargetUrl);
        }
        return undefined;
      })
  );
});
