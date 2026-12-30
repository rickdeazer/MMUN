(function initMMUNWebPushModule() {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;

  const FIREBASE_SDK_VERSION = "10.14.1";
  const TOKEN_STORAGE_KEY = "mmun_web_fcm_token";
  const VAPID_STORAGE_KEY = "mmun_web_fcm_vapid_v1";
  const DISMISS_STORAGE_KEY = "mmun_webpush_banner_dismissed_at";
  const DISMISS_TTL_MS = 3 * 24 * 60 * 60 * 1000;

  let configPromise = null;
  let messagingPromise = null;
  let foregroundWired = false;
  let activeMessaging = null;

  function isAndroidWebView() {
    return Boolean(window.AndroidInterface);
  }

  function isStandalone() {
    return Boolean(
      (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) ||
      window.navigator.standalone === true
    );
  }

  function isIOS() {
    const ua = navigator.userAgent || "";
    return (
      /iPad|iPhone|iPod/i.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  function isMacSafari() {
    const ua = navigator.userAgent || "";
    return (
      /Macintosh|Mac OS X/i.test(ua) &&
      !isIOS() &&
      /Safari/i.test(ua) &&
      !/Chrome|Chromium|Edg|OPR|Firefox/i.test(ua)
    );
  }

  function getEnvironment() {
    const androidWV = isAndroidWebView();
    const ios = isIOS();
    const standalone = isStandalone();
    const hasAPIs =
      typeof Notification !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window;

    return {
      isAndroidWebView: androidWV,
      isIOS: ios,
      isMacSafari: isMacSafari(),
      isStandalone: standalone,
      supported: !androidWV && hasAPIs,
      needsHomeScreenForIOS: ios && !standalone,
      permission: typeof Notification !== "undefined" ? Notification.permission : "unsupported",
      savedToken: getSavedToken(),
    };
  }

  function getSavedToken() {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }

  function setSavedToken(token) {
    try {
      if (token) {
        localStorage.setItem(TOKEN_STORAGE_KEY, token);
      } else {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  function getSavedVapidKey() {
    try {
      return localStorage.getItem(VAPID_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  }

  function setSavedVapidKey(vapidKey) {
    try {
      if (vapidKey) {
        localStorage.setItem(VAPID_STORAGE_KEY, vapidKey);
      } else {
        localStorage.removeItem(VAPID_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }

  async function fetchConfig() {
    if (!configPromise) {
      configPromise = fetch("/api/push/config", {
        credentials: "same-origin",
        cache: "no-store",
      })
        .then((res) => (res.ok ? res.json() : { configured: false }))
        .catch(() => ({ configured: false }));
    }
    return configPromise;
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const existing = Array.from(document.scripts).find((s) => s.src === src);
      if (existing) {
        if (existing.dataset.loaded === "true") return resolve();
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error(`Failed to load ${src}`)), { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.onload = () => {
        script.dataset.loaded = "true";
        resolve();
      };
      script.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(script);
    });
  }

  async function ensureServiceWorkerRegistration() {
    if (!("serviceWorker" in navigator)) {
      throw new Error("Service Workers are not supported on this device.");
    }
    const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    try {
      await navigator.serviceWorker.ready;
    } catch {
      // fallback to returned registration
    }
    return registration;
  }

  function showForegroundToast(title, body, targetUrl) {
    const existing = document.getElementById("mmunWebPushToast");
    if (existing) existing.remove();

    const toast = document.createElement("button");
    toast.type = "button";
    toast.id = "mmunWebPushToast";
    toast.style.cssText =
      "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483100;" +
      "width:min(92vw,410px);text-align:left;padding:12px 14px;border-radius:14px;" +
      "background:#0f172a;color:#f8fafc;border:1px solid #10b981;" +
      "box-shadow:0 14px 36px rgba(0,0,0,0.55);display:flex;align-items:flex-start;gap:10px;cursor:pointer;";

    const icon = document.createElement("img");
    icon.src = "/icons/mmun-192.png";
    icon.alt = "MMUN";
    icon.style.cssText = "width:36px;height:36px;border-radius:10px;background:#fff;object-fit:cover;flex-shrink:0;";

    const textWrap = document.createElement("div");
    textWrap.style.cssText = "min-width:0;flex:1;";

    const titleEl = document.createElement("div");
    titleEl.textContent = title || "MMUN";
    titleEl.style.cssText = "font-size:13px;font-weight:700;color:#ffffff;line-height:1.25;";

    const bodyEl = document.createElement("div");
    bodyEl.textContent = body || "New alert waiting inside MMUN.";
    bodyEl.style.cssText = "font-size:12px;color:#cbd5e1;margin-top:3px;line-height:1.35;";

    textWrap.appendChild(titleEl);
    textWrap.appendChild(bodyEl);
    toast.appendChild(icon);
    toast.appendChild(textWrap);

    toast.addEventListener("click", () => {
      toast.remove();
      if (targetUrl) {
        window.location.href = targetUrl;
      }
    });

    document.body.appendChild(toast);
    setTimeout(() => {
      if (toast.parentNode) toast.remove();
    }, 4500);
  }

  async function ensureFirebaseMessaging() {
    if (messagingPromise) return messagingPromise;

    messagingPromise = (async () => {
      const cfg = await fetchConfig();
      if (!cfg || !cfg.configured || !cfg.firebaseConfig || !cfg.vapidKey) {
        return { configured: false };
      }

      const registration = await ensureServiceWorkerRegistration();

      await loadScriptOnce(
        `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-app-compat.js`
      );
      await loadScriptOnce(
        `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}/firebase-messaging-compat.js`
      );

      if (!window.firebase || typeof window.firebase.messaging !== "function") {
        throw new Error("Firebase Messaging SDK failed to initialize.");
      }

      const app = window.firebase.apps && window.firebase.apps.length
        ? window.firebase.app()
        : window.firebase.initializeApp(cfg.firebaseConfig);

      const messaging = window.firebase.messaging(app);
      activeMessaging = messaging;

      if (!foregroundWired) {
        foregroundWired = true;
        messaging.onMessage((payload) => {
          const data = payload?.data || {};
          const notif = payload?.notification || {};
          const title = data.title || notif.title || "MMUN";
          const body = data.message || data.body || notif.body || "";
          const url = data.targetUrl || data.url || payload?.fcmOptions?.link || "/notics";
          if (!title && !body) return;
          showForegroundToast(title, body, url);
        });
      }

      return {
        configured: true,
        messaging,
        vapidKey: cfg.vapidKey,
        registration,
      };
    })().catch((err) => {
      messagingPromise = null;
      throw err;
    });

    return messagingPromise;
  }

  async function registerTokenWithServer(token) {
    if (!token) return false;
    const env = getEnvironment();
    const previousToken = getSavedToken();
    const res = await fetch("/fcmTokenUpdater", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        token,
        previousToken: previousToken && previousToken !== token ? previousToken : "",
        platform: env.isIOS ? "ios-pwa" : "web",
        standalone: env.isStandalone,
      }),
    });
    if (!res.ok) {
      throw new Error("Could not save notification token to server.");
    }
    setSavedToken(token);
    return true;
  }

  async function fetchAndSyncToken() {
    const ctx = await ensureFirebaseMessaging();
    if (!ctx.configured) {
      return {
        ok: false,
        code: "server-unconfigured",
        message: "Notifications allowed here, waiting for server Firebase Web Push keys.",
      };
    }

    const savedVapid = getSavedVapidKey();
    if (savedVapid && ctx.vapidKey && savedVapid !== ctx.vapidKey) {
      try {
        await ctx.messaging.deleteToken();
      } catch {
        // ignore delete failure before re-subscribing with new key
      }
    }

    const token = await ctx.messaging.getToken({
      vapidKey: ctx.vapidKey,
      serviceWorkerRegistration: ctx.registration,
    });

    if (!token) {
      return {
        ok: false,
        code: "no-token",
        message: "Could not obtain a push token on this device.",
      };
    }

    await registerTokenWithServer(token);
    setSavedVapidKey(ctx.vapidKey);
    return { ok: true, token };
  }

  async function enablePush() {
    const env = getEnvironment();
    if (env.isAndroidWebView) {
      return { ok: true, mode: "android-webview" };
    }

    if (env.needsHomeScreenForIOS) {
      return {
        ok: false,
        code: "ios-requires-homescreen",
        message: "On iPhone/iPad, tap Safari Share → Add to Home Screen, then open MMUN from your Home Screen icon to enable push alerts.",
      };
    }

    if (!env.supported) {
      return {
        ok: false,
        code: "unsupported",
        message: "This browser does not support Web Push notifications.",
      };
    }

    // Must be called directly inside a user tap/click handler on iOS 16.4+ & Safari
    let permission = Notification.permission;
    if (permission === "default") {
      permission = await Notification.requestPermission();
    }

    if (permission === "denied") {
      return {
        ok: false,
        code: "denied",
        message: "Notifications are blocked in your browser/device settings.",
      };
    }

    if (permission !== "granted") {
      return {
        ok: false,
        code: "dismissed",
        message: "Notification permission was not granted.",
      };
    }

    const result = await fetchAndSyncToken();
    dismissBanner();
    return result;
  }

  async function disablePush() {
    const saved = getSavedToken();
    try {
      if (activeMessaging && typeof activeMessaging.deleteToken === "function") {
        await activeMessaging.deleteToken();
      }
    } catch {
      // ignore local deleteToken failure
    }

    if (saved) {
      await fetch("/api/push/unsubscribe", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: saved }),
      }).catch(() => {});
    }

    setSavedToken("");
    setSavedVapidKey("");
    return { ok: true };
  }

  async function syncIfGranted() {
    const env = getEnvironment();
    if (env.isAndroidWebView || !env.supported || env.permission !== "granted") {
      return { ok: false, skipped: true };
    }
    try {
      return await fetchAndSyncToken();
    } catch (err) {
      console.warn("[MMUN WebPush] Token sync warning:", err && err.message ? err.message : err);
      return { ok: false };
    }
  }

  function dismissBanner() {
    try {
      localStorage.setItem(DISMISS_STORAGE_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    const bar = document.getElementById("mmunWebPushBanner");
    if (bar) bar.remove();
  }

  async function maybeShowOptInBanner() {
    if (window.__mmunTopPromptBarActive || document.getElementById("mmunTopPromptBar")) return;
    const env = getEnvironment();
    if (env.isAndroidWebView || !env.supported) return;
    if (env.needsHomeScreenForIOS) return;
    if (env.permission !== "default") return;
    if (window.location.pathname === "/login" || window.location.pathname === "/signup") return;

    try {
      const dismissedAt = Number(localStorage.getItem(DISMISS_STORAGE_KEY) || 0);
      if (dismissedAt && Date.now() - dismissedAt < DISMISS_TTL_MS) return;
    } catch {
      // ignore
    }

    const cfg = await fetchConfig();
    if (!cfg || !cfg.configured) return;
    if (document.getElementById("mmunWebPushBanner")) return;

    const bar = document.createElement("div");
    bar.id = "mmunWebPushBanner";
    bar.style.cssText =
      "position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:2147482900;" +
      "width:min(94vw,430px);background:rgba(15,23,42,0.96);color:#f8fafc;" +
      "border:1px solid rgba(16,185,129,0.55);border-radius:14px;padding:10px 12px;" +
      "box-shadow:0 14px 32px rgba(0,0,0,0.48);display:flex;align-items:center;gap:10px;" +
      "backdrop-filter:blur(8px);";

    const img = document.createElement("img");
    img.src = "/icons/mmun-192.png";
    img.alt = "MMUN";
    img.style.cssText = "width:34px;height:34px;border-radius:9px;background:#fff;object-fit:cover;flex-shrink:0;";

    const copy = document.createElement("div");
    copy.style.cssText = "flex:1;min-width:0;";
    copy.innerHTML =
      '<div style="font-size:12.5px;font-weight:700;color:#fff;line-height:1.25;">Get MMUN push alerts</div>' +
      '<div style="font-size:11px;color:#cbd5e1;line-height:1.25;margin-top:2px;">CATs, chats &amp; arenas even when closed</div>';

    const enableBtn = document.createElement("button");
    enableBtn.type = "button";
    enableBtn.textContent = "Enable";
    enableBtn.style.cssText =
      "min-height:34px;padding:0 12px;border-radius:9px;border:none;background:#10b981;" +
      "color:#fff;font-size:12px;font-weight:700;cursor:pointer;flex-shrink:0;";

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.textContent = "✕";
    closeBtn.setAttribute("aria-label", "Dismiss notifications prompt");
    closeBtn.style.cssText =
      "width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,0.18);" +
      "background:transparent;color:#cbd5e1;font-size:12px;cursor:pointer;flex-shrink:0;";

    enableBtn.addEventListener("click", async () => {
      enableBtn.disabled = true;
      enableBtn.textContent = "...";
      try {
        const res = await enablePush();
        if (res.ok) {
          showForegroundToast("Notifications Active", "MMUN alerts are enabled on this device.", "/notics");
        } else if (res.message) {
          showForegroundToast("Notifications", res.message, "/notics");
        }
      } catch (err) {
        showForegroundToast("Notifications", err.message || "Could not enable notifications.", "/notics");
      } finally {
        if (bar.parentNode) bar.remove();
        window.dispatchEvent(new CustomEvent("mmun:webpush-updated"));
      }
    });

    closeBtn.addEventListener("click", dismissBanner);

    bar.appendChild(img);
    bar.appendChild(copy);
    bar.appendChild(enableBtn);
    bar.appendChild(closeBtn);
    document.body.appendChild(bar);
  }

  window.MMUNWebPush = {
    getEnvironment,
    fetchConfig,
    enablePush,
    disablePush,
    syncIfGranted,
    dismissBanner,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      syncIfGranted();
      maybeShowOptInBanner();
    });
  } else {
    syncIfGranted();
    maybeShowOptInBanner();
  }
})();
