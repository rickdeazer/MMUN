/**
 * Safe cross-platform wrapper around window.AndroidInterface.
 * Every call guards method existence and catches exceptions so iOS,
 * Windows shortcut/PWA apps, and desktop/mobile browsers never crash.
 */
(function initMMUNAndroidBridge() {
    if (typeof window === "undefined") return;

    const getBridge = () => {
        try {
            return window.AndroidInterface || null;
        } catch {
            return null;
        }
    };

    const callBridge = (method, ...args) => {
        const bridge = getBridge();
        if (!bridge || typeof bridge[method] !== "function") return false;
        try {
            bridge[method](...args);
            return true;
        } catch {
            return false;
        }
    };

    const api = {
        isAndroidApp() {
            return Boolean(getBridge());
        },
        updateHeaderColor(hexColor, timing = 800) {
            if (typeof hexColor !== "string") return false;
            if (!/^#([0-9A-F]{6}|[0-9A-F]{8})$/i.test(hexColor)) return false;
            if (typeof timing === "number" && Number.isFinite(timing)) {
                return callBridge("updateHeaderColor", hexColor, Math.max(0, Math.round(timing)));
            }
            return callBridge("updateHeaderColor", hexColor);
        },
        updateBorderRadius(rounded, durationMs = 300) {
            const ms = Number.isFinite(Number(durationMs)) ? Math.max(0, Math.round(Number(durationMs))) : 300;
            return callBridge("updateBorderRadius", Boolean(rounded), ms);
        },
        setBorderRadius(dp, durationMs = 300) {
            const radius = Number.isFinite(Number(dp)) ? Math.max(0, Number(dp)) : 0;
            const ms = Number.isFinite(Number(durationMs)) ? Math.max(0, Math.round(Number(durationMs))) : 300;
            return callBridge("setBorderRadius", radius, ms);
        },
        setSwipeRefreshEnabled(enabled) {
            return callBridge("setSwipeRefreshEnabled", Boolean(enabled));
        },
        shareContent(subject, textOrUrl) {
            const title = String(subject || "MMUN");
            const payload = String(textOrUrl || "");
            if (callBridge("shareContent", title, payload)) return true;
            if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
                try {
                    const isUrl = /^https?:\/\//i.test(payload);
                    navigator.share(isUrl ? { title, url: payload } : { title, text: payload }).catch(() => {});
                    return true;
                } catch {}
            }
            return api.copyToClipboard(payload || title);
        },
        copyToClipboard(text) {
            const value = String(text || "");
            if (!value) return false;
            if (callBridge("copyToClipboard", value)) return true;
            if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
                try {
                    navigator.clipboard.writeText(value).catch(() => {});
                    return true;
                } catch {}
            }
            try {
                if (typeof document !== "undefined" && document.body) {
                    const ta = document.createElement("textarea");
                    ta.value = value;
                    ta.setAttribute("readonly", "");
                    ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
                    document.body.appendChild(ta);
                    ta.select();
                    const ok = document.execCommand("copy");
                    ta.remove();
                    return ok;
                }
            } catch {}
            return false;
        },
        showLocalNotification(title, message, targetUrl = "") {
            const t = String(title || "MMUN");
            const m = String(message || "");
            const u = String(targetUrl || "").trim();
            const bridge = getBridge();
            if (!bridge || typeof bridge.showLocalNotification !== "function") return false;
            try {
                if (u) {
                    bridge.showLocalNotification(t, m, u);
                } else {
                    bridge.showLocalNotification(t, m);
                }
                return true;
            } catch {
                try {
                    bridge.showLocalNotification(t, m);
                    return true;
                } catch {
                    return false;
                }
            }
        },
        requestFcmToken() {
            return callBridge("requestFcmToken");
        },
        downloadFile(url, fileName, mimeType) {
            return callBridge("downloadFile", String(url || ""), String(fileName || ""), String(mimeType || ""));
        },
    };

    window.MMUNAndroid = api;

    // Fallback global FCM token callback on authenticated pages that don't define their own
    if (typeof window.onFcmTokenReceived !== "function") {
        window.onFcmTokenReceived = async function (fcmToken) {
            const token = typeof fcmToken === "string" ? fcmToken.trim() : "";
            if (!token || token === "null" || token === "undefined") return;
            try {
                await fetch("/fcmTokenUpdater", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ token, platform: "android-app" }),
                });
            } catch {}
        };
    }

    // Request token safely once per page load when running inside Android app
    const skipPaths = ["/login", "/signup", "/about", "/privacypolicy", "/contacts", "/offline", "/adminlogin"];
    const p = String(window.location.pathname || "").toLowerCase();
    if (!skipPaths.some((s) => p === s || p.startsWith(`${s}/`))) {
        if (api.isAndroidApp() && !window.__mmunFcmRequested) {
            window.__mmunFcmRequested = true;
            api.requestFcmToken();
        }
    }
})();

/**
 * -----------Updates the Android App's header and status bar color------------.
 * @param {string} hexColor - The color in hex format (e.g., "#3302FFEA")
 * @param {number} [timing] - Optional transition duration in milliseconds (default: 800)
 */
function setAndroidHeaderColor(hexColor, timing = 800) {
    if (window.MMUNAndroid && typeof window.MMUNAndroid.updateHeaderColor === "function") {
        window.MMUNAndroid.updateHeaderColor(hexColor, timing);
        return;
    }
    if (typeof hexColor !== "string") return;
    if (!/^#([0-9A-F]{6}|[0-9A-F]{8})$/i.test(hexColor)) return;
    if (window.AndroidInterface && typeof window.AndroidInterface.updateHeaderColor === "function") {
        try {
            window.AndroidInterface.updateHeaderColor(hexColor, timing);
        } catch {}
    }
}


(function cleanupLegacyServiceWorkers() {
    if ("serviceWorker" in navigator) {
        navigator.serviceWorker
            .getRegistrations()
            .then((regs) =>
                Promise.all(
                    regs
                        .filter((r) => {
                            const url =
                                r.active?.scriptURL ||
                                r.waiting?.scriptURL ||
                                r.installing?.scriptURL ||
                                "";
                            return !url.endsWith("/firebase-messaging-sw.js");
                        })
                        .map((r) => r.unregister())
                )
            )
            .catch(() => {});
    }
    if ("caches" in window) {
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k.startsWith("mmun-ejs-html"))
                        .map((k) => caches.delete(k))
                )
            )
            .catch(() => {});
    }
})();

(function initMMUNProfileOpener() {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    let overlayEl = null;
    let overlayOpen = false;

    function getSelfUsername() {
        const headerName = document.querySelector("#HEADER-USERNAME h3");
        const dataRoot = document.querySelector("[data-current-user]");
        return String(headerName?.textContent || dataRoot?.dataset?.currentUser || "").trim();
    }

    function ensureOverlay() {
        if (overlayEl && document.body.contains(overlayEl)) return overlayEl;
        overlayEl = document.getElementById("mmunForeignOverlay");
        if (!overlayEl) {
            overlayEl = document.createElement("div");
            overlayEl.id = "mmunForeignOverlay";
            overlayEl.style.cssText =
                "display:none;position:fixed;inset:0;width:100%;height:100dvh;z-index:2147483000;background:transparent;";
            document.body.appendChild(overlayEl);
        }
        return overlayEl;
    }

    function hideOverlay() {
        if (!overlayEl) return;
        overlayEl.style.display = "none";
        overlayEl.innerHTML = "";
        overlayOpen = false;
    }

    if (typeof window.closeForeignUserOverlay !== "function") {
        window.closeForeignUserOverlay = function () {
            if (!overlayOpen) return;
            hideOverlay();
            if (history.state && history.state.mmunForeignOverlay) {
                history.back();
            }
        };

        window.addEventListener("popstate", () => {
            if (overlayOpen && !(history.state && history.state.mmunForeignOverlay)) {
                hideOverlay();
            }
        });
    }

    window.openMMUNProfile = function (username) {
        const clean = String(username || "").replace(/^@/, "").trim();
        if (!clean) return;

        const self = getSelfUsername();
        if (self && clean.toLowerCase() === self.toLowerCase()) {
            window.location.href = "/userProfile";
            return;
        }

        if (typeof window.userOpener === "function") {
            window.userOpener(clean);
            return;
        }

        const overlay = ensureOverlay();
        overlay.innerHTML =
            '<iframe name="mmunForeignFrame" style="width:100%;height:100%;border:none;display:block;background:transparent;"></iframe>';
        overlay.style.display = "block";
        overlayOpen = true;

        const form = document.createElement("form");
        form.method = "POST";
        form.action = "/user";
        form.target = "mmunForeignFrame";
        form.style.display = "none";

        const input = document.createElement("input");
        input.type = "hidden";
        input.name = "username";
        input.value = clean;
        form.appendChild(input);

        document.body.appendChild(form);
        form.submit();
        form.remove();

        if (!(history.state && history.state.mmunForeignOverlay)) {
            history.pushState({ mmunForeignOverlay: true, username: clean }, "");
        }
    };

    document.addEventListener("click", (e) => {
        const trigger = e.target.closest("[data-profile-user]");
        if (!trigger) return;
        e.stopPropagation();
        const uname = trigger.dataset.profileUser;
        if (uname) window.openMMUNProfile(uname);
    });
})();

(function initUnifiedHeaderNav() {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    const LAST_PAGE_KEY = "mmun_nav_state_v1";
    const SESSION_BOOT_KEY = "mmun_session_restored_v1";
    const RENDER_CACHE_KEY = "mmun_render_cache";
    const BLOCKED_LAST_PAGE_PREFIXES = [
        "/login",
        "/signup",
        "/logout",
        "/admin",
        "/call",
        "/user",
        "/modern/",
        "/editprofile",
        "/api/",
        "/feed/",
        "/privacypolicy",
        "/about",
        "/contacts",
    ];

    function isTrackableInternalUrl(rawUrl) {
        const val = String(rawUrl || "").trim();
        if (!val.startsWith("/") || val.startsWith("//")) return false;
        const pathOnly = val.split("?")[0].split("#")[0].toLowerCase().replace(/\/+$/, "") || "/";
        for (const prefix of BLOCKED_LAST_PAGE_PREFIXES) {
            if (pathOnly === prefix || pathOnly.startsWith(prefix)) return false;
        }
        return true;
    }

    function saveLastVisitedPage(customUrl) {
        try {
            const candidate = customUrl
                ? String(customUrl).trim()
                : `${window.location.pathname || "/"}${window.location.search || ""}`;
            if (!isTrackableInternalUrl(candidate)) return;
            localStorage.setItem(
                LAST_PAGE_KEY,
                JSON.stringify({ p: candidate, t: Date.now() })
            );
        } catch {}
    }

    function readLastVisitedPage() {
        try {
            const raw = localStorage.getItem(LAST_PAGE_KEY);
            if (!raw) return "";
            let target = "";
            if (raw.startsWith("{")) {
                const parsed = JSON.parse(raw);
                target = String(parsed?.p || "").trim();
            } else {
                target = raw.trim();
            }
            return isTrackableInternalUrl(target) ? target : "";
        } catch {
            return "";
        }
    }

    window.mmunSaveLastPage = saveLastVisitedPage;

    // Restore last visited page once per fresh browser/app session when launching at default home entry
    try {
        const alreadyBooted = sessionStorage.getItem(SESSION_BOOT_KEY) === "1";
        sessionStorage.setItem(SESSION_BOOT_KEY, "1");
        const cleanPath = String(window.location.pathname || "/")
            .toLowerCase()
            .replace(/\/+$/, "") || "/";
        const isDefaultEntry =
            (cleanPath === "/" || cleanPath === "/home") &&
            !window.location.search &&
            !window.location.hash;

        if (!alreadyBooted && isDefaultEntry) {
            const savedTarget = readLastVisitedPage();
            const savedClean = savedTarget.split("?")[0].toLowerCase().replace(/\/+$/, "") || "/";
            if (savedTarget && savedClean !== "/" && savedClean !== "/home") {
                if (
                    savedClean === "/home/posts" ||
                    savedClean === "/home/reels" ||
                    savedClean === "/home/champions" ||
                    savedClean === "/home/people"
                ) {
                    if (typeof window.history?.replaceState === "function") {
                        window.history.replaceState(null, "", savedTarget);
                    }
                } else {
                    window.location.replace(savedTarget);
                    return;
                }
            }
        } else {
            saveLastVisitedPage();
        }
    } catch {}

    // Encrypted localStorage buffer for Reels watch & like preferences (opaque in DevTools, flushed on page change)
    const MMUNSurfaceCache = (function createSurfaceCache() {
        const watchMap = new Map();
        const likeMap = new Map();
        let cryptoKey = null;
        let keyPromise = null;
        let sealQueue = Promise.resolve();
        let hasDirtyMemory = false;

        function bytesToBase64(bytes) {
            let bin = "";
            for (let i = 0; i < bytes.length; i++) {
                bin += String.fromCharCode(bytes[i]);
            }
            return btoa(bin);
        }

        function base64ToBytes(b64) {
            const bin = atob(String(b64 || ""));
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) {
                out[i] = bin.charCodeAt(i);
            }
            return out;
        }

        function ensureCryptoKey() {
            if (cryptoKey) return Promise.resolve(cryptoKey);
            if (!window.crypto?.subtle) return Promise.resolve(null);
            if (keyPromise) return keyPromise;
            keyPromise = fetch("/api/ui/layout-seed", {
                method: "GET",
                credentials: "same-origin",
                cache: "no-store",
            })
                .then((res) => (res.ok ? res.json() : null))
                .then((data) => {
                    if (!data?.k) return null;
                    const raw = base64ToBytes(data.k);
                    if (raw.length !== 32) return null;
                    return window.crypto.subtle.importKey(
                        "raw",
                        raw,
                        { name: "AES-GCM" },
                        false,
                        ["encrypt"]
                    );
                })
                .then((imported) => {
                    cryptoKey = imported || null;
                    if (!cryptoKey) keyPromise = null;
                    return cryptoKey;
                })
                .catch(() => {
                    keyPromise = null;
                    return null;
                });
            return keyPromise;
        }

        async function writeSealedEnvelope() {
            if (!hasDirtyMemory) return "";
            const w = [];
            for (const [id, entry] of watchMap.entries()) {
                w.push({
                    i: id,
                    s: Math.round((Number(entry.s) || 0) * 10) / 10,
                    c: entry.c ? 1 : 0,
                });
            }
            const l = [];
            for (const [id, val] of likeMap.entries()) {
                l.push({ i: id, v: val ? 1 : 0 });
            }
            if (!w.length && !l.length) {
                try {
                    localStorage.removeItem(RENDER_CACHE_KEY);
                } catch {}
                return "";
            }
            const key = await ensureCryptoKey();
            if (!key || !window.crypto?.subtle) return "";

            const iv = window.crypto.getRandomValues(new Uint8Array(12));
            const plainBytes = new TextEncoder().encode(
                JSON.stringify({ w: w.slice(-45), l: l.slice(-45) })
            );
            const cipherBuf = await window.crypto.subtle.encrypt(
                { name: "AES-GCM", iv },
                key,
                plainBytes
            );
            const cipherBytes = new Uint8Array(cipherBuf);
            const combined = new Uint8Array(iv.length + cipherBytes.length);
            combined.set(iv, 0);
            combined.set(cipherBytes, iv.length);

            const envelope = JSON.stringify({ v: 1, b: bytesToBase64(combined) });
            try {
                localStorage.setItem(RENDER_CACHE_KEY, envelope);
            } catch {}
            return envelope;
        }

        function queueSeal() {
            sealQueue = sealQueue
                .then(() => writeSealedEnvelope())
                .catch(() => "");
            return sealQueue;
        }

        function dispatchEnvelope(envelopeStr) {
            if (!envelopeStr) return false;
            try {
                localStorage.removeItem(RENDER_CACHE_KEY);
            } catch {}
            watchMap.clear();
            likeMap.clear();
            hasDirtyMemory = false;

            if (typeof navigator.sendBeacon === "function") {
                try {
                    const blob = new Blob([envelopeStr], { type: "application/json" });
                    if (navigator.sendBeacon("/api/ui/layout-sync", blob)) {
                        return true;
                    }
                } catch {}
            }
            fetch("/api/ui/layout-sync", {
                method: "POST",
                credentials: "same-origin",
                keepalive: true,
                headers: { "Content-Type": "application/json" },
                body: envelopeStr,
            }).catch(() => {});
            return true;
        }

        function flushPendingSync() {
            try {
                if (typeof window._mmunFlushActiveReelWatch === "function") {
                    window._mmunFlushActiveReelWatch();
                }
            } catch {}
            let stored = "";
            try {
                stored = localStorage.getItem(RENDER_CACHE_KEY) || "";
            } catch {}
            if (stored && stored.startsWith("{")) {
                dispatchEnvelope(stored);
            }
        }

        async function flushForNavigation() {
            try {
                if (typeof window._mmunFlushActiveReelWatch === "function") {
                    window._mmunFlushActiveReelWatch();
                }
            } catch {}
            if (hasDirtyMemory) {
                await Promise.race([
                    queueSeal(),
                    new Promise((resolve) => setTimeout(resolve, 160)),
                ]);
            }
            let stored = "";
            try {
                stored = localStorage.getItem(RENDER_CACHE_KEY) || "";
            } catch {}
            if (stored && stored.startsWith("{")) {
                dispatchEnvelope(stored);
            }
        }

        // Flush any sealed buffer left from an abrupt close once the next page loads
        try {
            const leftover = localStorage.getItem(RENDER_CACHE_KEY) || "";
            if (leftover && leftover.startsWith("{")) {
                dispatchEnvelope(leftover);
            }
        } catch {}

        // Pre-warm key if user already has Reels UI on this page
        if (document.getElementById("reelsSection")) {
            ensureCryptoKey();
        }

        return {
            recordWatch(postId, seconds, completed) {
                const id = String(postId || "").trim();
                if (!/^[a-fA-F0-9]{24}$/.test(id)) return;
                const prev = watchMap.get(id) || { s: 0, c: false };
                const addSec = Math.max(0, Math.min(3600, Number(seconds) || 0));
                watchMap.set(id, {
                    s: Math.min(3600, prev.s + addSec),
                    c: prev.c || Boolean(completed),
                });
                hasDirtyMemory = true;
                queueSeal();
            },
            recordLike(postId, isLiked) {
                const id = String(postId || "").trim();
                if (!/^[a-fA-F0-9]{24}$/.test(id)) return;
                likeMap.set(id, isLiked ? 1 : 0);
                hasDirtyMemory = true;
                queueSeal();
            },
            flushSync: flushPendingSync,
            flushForNavigation,
        };
    })();

    window.MMUNSurfaceCache = MMUNSurfaceCache;

    window.addEventListener("pagehide", () => MMUNSurfaceCache.flushSync());
    document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "hidden") {
            MMUNSurfaceCache.flushSync();
        }
    });
    document.addEventListener(
        "click",
        (e) => {
            const anchor = e.target.closest("a[href]");
            if (!anchor) return;
            const href = anchor.getAttribute("href") || "";
            if (href.startsWith("/") && !href.startsWith("//") && !anchor.hasAttribute("download")) {
                MMUNSurfaceCache.flushSync();
            }
        },
        true
    );

    function injectNavStyles() {
        if (document.getElementById("mmun-header-nav-styles")) return;
        const style = document.createElement("style");
        style.id = "mmun-header-nav-styles";
        style.textContent = `
            @keyframes mmunLockSettle {
                0% { opacity: 0; transform: translate(-50%, -50%) translateY(3px); }
                100% { opacity: 1; transform: translate(-50%, -50%) translateY(0); }
            }
            @keyframes mmunLockSheen {
                0% { transform: translateX(-120%) skewX(-18deg); opacity: 0; }
                30% { opacity: 0.9; }
                70% { opacity: 0.9; }
                100% { transform: translateX(220%) skewX(-18deg); opacity: 0; }
            }
            @keyframes mmunHorizonExpand {
                0% {
                    clip-path: inset(0 calc(100% - var(--mmun-origin-x, 50%)) 0 var(--mmun-origin-x, 50%));
                    opacity: 0.4;
                }
                100% {
                    clip-path: inset(0 0 0 0);
                    opacity: 1;
                }
            }
            @keyframes mmunHorizonRunner {
                0% { transform: translateX(-35%); opacity: 0; }
                18% { opacity: 1; }
                82% { opacity: 1; }
                100% { transform: translateX(135%); opacity: 0; }
            }
            #mmunNavFlightLayer {
                position: fixed;
                inset: 0;
                pointer-events: none;
                z-index: 2147483150;
                overflow: hidden;
            }
            .mmun-nav-lock-frame {
                position: fixed;
                border-radius: 14px;
                border: 1.5px solid var(--mmun-accent, #4ade80);
                background: color-mix(in srgb, var(--mmun-accent, #4ade80) 14%, transparent);
                box-shadow:
                    0 0 0 1px rgba(255, 255, 255, 0.22) inset,
                    0 0 18px color-mix(in srgb, var(--mmun-accent, #4ade80) 45%, transparent);
                transform: translate(-50%, -50%);
                overflow: hidden;
                animation: mmunLockSettle 0.16s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .mmun-nav-lock-frame::after {
                content: "";
                position: absolute;
                top: -20%;
                bottom: -20%;
                left: 0;
                width: 46%;
                background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.65), transparent);
                animation: mmunLockSheen 0.85s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }
            .mmun-nav-lock-frame::before {
                content: "";
                position: absolute;
                left: 50%;
                bottom: 0;
                transform: translateX(-50%);
                width: 56%;
                height: 2.5px;
                border-radius: 999px;
                background: var(--mmun-accent, #4ade80);
                box-shadow: 0 0 8px var(--mmun-accent, #4ade80);
            }
            .mmun-nav-horizon {
                position: fixed;
                left: 0;
                right: 0;
                height: 2px;
                background: transparent;
                overflow: hidden;
            }
            .mmun-nav-horizon-fill {
                position: absolute;
                inset: 0;
                background: linear-gradient(
                    90deg,
                    color-mix(in srgb, var(--mmun-accent, #4ade80) 65%, #38bdf8),
                    var(--mmun-accent, #4ade80),
                    rgba(255, 255, 255, 0.92),
                    var(--mmun-accent, #4ade80)
                );
                box-shadow: 0 0 8px color-mix(in srgb, var(--mmun-accent, #4ade80) 65%, transparent);
                animation: mmunHorizonExpand 0.22s cubic-bezier(0.22, 1, 0.36, 1) forwards;
            }
            .mmun-nav-horizon-runner {
                position: absolute;
                top: 0;
                bottom: 0;
                left: 0;
                width: 28%;
                background: linear-gradient(90deg, transparent, rgba(255, 255, 255, 0.92), transparent);
                animation: mmunHorizonRunner 0.65s cubic-bezier(0.4, 0, 0.2, 1) infinite;
            }
            @media (prefers-reduced-motion: reduce) {
                .mmun-nav-lock-frame,
                .mmun-nav-lock-frame::after,
                .mmun-nav-horizon-fill,
                .mmun-nav-horizon-runner {
                    animation: none !important;
                }
                .mmun-nav-lock-frame::after,
                .mmun-nav-horizon-runner {
                    display: none;
                }
            }
            .HEADER-BTNS {
                position: relative;
                transition: transform 0.18s ease, box-shadow 0.2s ease, opacity 0.2s ease, filter 0.18s ease;
            }
            .HEADER-BTNS.is-current-nav {
                overflow: visible !important;
                transform: translateY(-1px);
            }
            .HEADER-BTNS.is-current-nav::after {
                content: "";
                position: absolute;
                left: 50%;
                bottom: -5px;
                transform: translateX(-50%);
                width: 18px;
                height: 3px;
                border-radius: 999px;
                background: linear-gradient(90deg, #4ade80, #38bdf8);
                box-shadow: 0 0 8px rgba(74, 222, 128, 0.85);
                pointer-events: none;
            }
            #HEADER-BTNS.is-nav-busy .HEADER-BTNS:not(.is-nav-loading) {
                opacity: 0.54;
                pointer-events: none;
            }
            .HEADER-BTNS.is-nav-loading {
                pointer-events: none;
                outline: none !important;
                box-shadow: none !important;
            }
            .HEADER-BTNS.is-label-glow {
                --mmun-accent: #4ade80;
                position: relative !important;
                display: inline-flex !important;
                align-items: center !important;
                justify-content: center !important;
                flex: 0 0 auto !important;
                width: auto !important;
                min-width: 0 !important;
                height: auto !important;
                min-height: 0 !important;
                padding: 0 2px !important;
                gap: 0 !important;
                border-radius: 0 !important;
                border: none !important;
                outline: none !important;
                background: transparent !important;
                box-shadow: none !important;
                overflow: visible !important;
                transform: none !important;
                z-index: 4;
                transition: gap 0.2s cubic-bezier(0.22, 1, 0.36, 1) !important;
            }
            .HEADER-BTNS.is-label-glow.is-label-open {
                gap: 5px !important;
            }
            .HEADER-BTNS.is-label-glow:focus,
            .HEADER-BTNS.is-label-glow:focus-visible,
            .HEADER-BTNS.is-label-glow:active {
                outline: none !important;
                box-shadow: none !important;
            }
            .HEADER-BTNS.is-current-nav.is-label-glow::after {
                opacity: 0 !important;
            }
            .HEADER-BTNS.is-label-glow > *:not(.BADGE) {
                position: relative;
                z-index: 1;
                flex-shrink: 0;
            }
            .mmun-nav-label-chip {
                display: inline-block;
                max-width: 0;
                overflow: hidden;
                white-space: nowrap;
                pointer-events: none;
                user-select: none;
                opacity: 0;
                font-family: "Work Sans", "Segoe UI", sans-serif;
                font-size: 0.72rem;
                font-weight: 600;
                line-height: 1;
                letter-spacing: 0.02em;
                color: #ffffff;
                text-shadow: 0 0 8px color-mix(in srgb, var(--mmun-accent, #4ade80) 75%, transparent);
                transform: translateX(-4px);
                transition:
                    max-width 0.22s cubic-bezier(0.22, 1, 0.36, 1),
                    opacity 0.16s ease,
                    transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
            }
            .HEADER-BTNS.is-label-glow.is-label-open .mmun-nav-label-chip {
                max-width: 88px;
                opacity: 1;
                transform: translateX(0);
            }
            @media (prefers-reduced-motion: reduce) {
                .HEADER-BTNS.is-label-glow,
                .mmun-nav-label-chip {
                    transition: none !important;
                    transform: none !important;
                }
            }
            .HEADER-BTNS.mmun-help-nav-btn {
                width: auto !important;
                min-width: 54px;
                padding: 0 11px !important;
                flex-shrink: 0;
                font-family: "Work Sans", "Segoe UI", sans-serif;
                font-weight: 800;
                font-size: 0.76rem;
                letter-spacing: 0.04em;
            }
            .HEADER-BTNS.mmun-help-nav-btn .mmun-help-letter {
                display: inline-flex;
                align-items: center;
                justify-content: center;
                width: auto;
                height: auto;
                border-radius: 0;
                line-height: 1;
                color: #75FB4C;
                font-weight: 800;
                white-space: nowrap;
            }
            .HEADER-BTNS.mmun-help-nav-btn.is-help-open {
                box-shadow: 0 0 0 2px rgba(74, 222, 128, 0.78), 0 6px 14px rgba(0, 0, 0, 0.28) !important;
                transform: translateY(-1px);
            }
            #mmunHelpPopover {
                --mh-red: #dc2626;
                --mh-green: #16a34a;
                --mh-orange: #ea580c;
                --mh-blue: #2563eb;
                --mh-bg: #ffffff;
                --mh-surface: #f8fafc;
                --mh-surface-hover: #eff6ff;
                --mh-border: rgba(15, 23, 42, 0.12);
                --mh-ink: #0f172a;
                --mh-muted: #475569;
                --mh-accent: #2563eb;
                --mh-accent-ink: #ffffff;
                --mh-pill: rgba(37, 99, 235, 0.1);
                --mh-pill-ink: #1d4ed8;
                --mh-shadow: 0 20px 46px rgba(15, 23, 42, 0.22), 0 6px 16px rgba(15, 23, 42, 0.08);
                position: fixed;
                z-index: 2147482500;
                width: min(404px, calc(100vw - 20px));
                max-height: min(78vh, 580px);
                display: flex;
                flex-direction: column;
                border-radius: 18px;
                border: 1px solid var(--mh-border);
                background: var(--mh-bg);
                color: var(--mh-ink);
                box-shadow: var(--mh-shadow);
                overflow: hidden;
                font-family: "Work Sans", "Segoe UI", sans-serif;
                color-scheme: light;
                animation: mmunHelpPopIn 0.16s cubic-bezier(0.2, 0.8, 0.2, 1);
            }
            #mmunHelpPopover.hidden {
                display: none !important;
            }
            .mmun-help-brand-stripe {
                height: 4px;
                width: 100%;
                flex-shrink: 0;
                background: linear-gradient(
                    90deg,
                    #dc2626 0% 25%,
                    #16a34a 25% 50%,
                    #ea580c 50% 75%,
                    #2563eb 75% 100%
                );
            }
            @keyframes mmunHelpPopIn {
                from { opacity: 0; transform: translateY(-6px) scale(0.97); }
                to { opacity: 1; transform: translateY(0) scale(1); }
            }
            .mmun-help-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 12px 14px 10px;
                background: linear-gradient(135deg, rgba(37, 99, 235, 0.06), rgba(22, 163, 74, 0.06) 55%, rgba(234, 88, 12, 0.06));
                border-bottom: 1px solid var(--mh-border);
            }
            .mmun-help-title-wrap strong {
                display: block;
                font-size: 0.9rem;
                font-weight: 800;
                letter-spacing: 0.015em;
                line-height: 1.25;
                color: #0f172a;
            }
            .mmun-help-title-wrap span {
                display: block;
                font-size: 0.73rem;
                color: var(--mh-muted);
                margin-top: 2px;
            }
            .mmun-help-brand-dots {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                margin-top: 5px;
            }
            .mmun-help-brand-dots i {
                display: inline-block;
                width: 14px;
                height: 4px;
                border-radius: 999px;
            }
            .mmun-help-close {
                width: 30px;
                height: 30px;
                border-radius: 9px;
                border: 1px solid rgba(220, 38, 38, 0.25);
                background: #fef2f2;
                color: #dc2626;
                cursor: pointer;
                font-size: 0.88rem;
                font-weight: 800;
                flex-shrink: 0;
                display: inline-flex;
                align-items: center;
                justify-content: center;
            }
            .mmun-help-close:hover {
                background: #dc2626;
                color: #ffffff;
            }
            .mmun-help-body {
                padding: 11px 12px 13px;
                overflow-y: auto;
                display: flex;
                flex-direction: column;
                gap: 10px;
                background: #ffffff;
            }
            .mmun-help-search-row,
            .mmun-help-feedback-row {
                display: flex;
                align-items: center;
                gap: 6px;
            }
            .mmun-help-input {
                flex: 1 1 auto;
                min-width: 0;
                height: 36px;
                padding: 0 10px;
                border-radius: 10px;
                border: 1.5px solid rgba(15, 23, 42, 0.14);
                background: #ffffff;
                color: #0f172a;
                font-size: 0.82rem;
                outline: none;
            }
            .mmun-help-input::placeholder {
                color: #64748b;
            }
            .mmun-help-input:focus {
                border-color: var(--mh-blue);
                box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.14);
            }
            .mmun-help-btn {
                flex-shrink: 0;
                height: 36px;
                padding: 0 12px;
                border-radius: 10px;
                border: none;
                background: var(--mh-blue);
                color: #ffffff;
                font-size: 0.78rem;
                font-weight: 700;
                cursor: pointer;
                transition: filter 0.14s ease, transform 0.12s ease;
            }
            .mmun-help-btn:hover {
                filter: brightness(1.06);
            }
            .mmun-help-btn:disabled {
                opacity: 0.6;
                cursor: wait;
            }
            #mmunHelpFeedbackBtn {
                background: var(--mh-green);
                color: #ffffff;
            }
            .mmun-help-feedback-box {
                padding: 9px 10px;
                border-radius: 12px;
                background: #fff7ed;
                border: 1px solid rgba(234, 88, 12, 0.26);
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .mmun-help-feedback-label {
                font-size: 0.74rem;
                font-weight: 800;
                color: #c2410c;
            }
            .mmun-help-feedback-status {
                font-size: 0.73rem;
                min-height: 0;
                color: var(--mh-muted);
            }
            .mmun-help-feedback-status.is-ok {
                color: #15803d;
                font-weight: 600;
            }
            .mmun-help-feedback-status.is-err {
                color: #dc2626;
                font-weight: 600;
            }
            .mmun-help-section-label {
                font-size: 0.71rem;
                font-weight: 800;
                text-transform: uppercase;
                letter-spacing: 0.055em;
                color: #1d4ed8;
                margin-top: 2px;
            }
            .mmun-help-results,
            .mmun-help-legend {
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .mmun-help-item {
                width: 100%;
                text-align: left;
                border: 1px solid rgba(15, 23, 42, 0.1);
                border-radius: 12px;
                padding: 8px 10px;
                background: #f8fafc;
                color: var(--mh-ink);
                display: flex;
                align-items: center;
                gap: 10px;
                cursor: pointer;
                transition: background 0.14s ease, border-color 0.14s ease, transform 0.14s ease;
            }
            .mmun-help-item:hover {
                background: #eff6ff;
                border-color: #2563eb;
                transform: translateY(-1px);
            }
            .mmun-help-item:nth-child(4n+1) .mmun-help-item-icon {
                background: #2563eb;
                border-color: #1d4ed8;
                color: #ffffff;
            }
            .mmun-help-item:nth-child(4n+2) .mmun-help-item-icon {
                background: #16a34a;
                border-color: #15803d;
                color: #ffffff;
            }
            .mmun-help-item:nth-child(4n+3) .mmun-help-item-icon {
                background: #ea580c;
                border-color: #c2410c;
                color: #ffffff;
            }
            .mmun-help-item:nth-child(4n+4) .mmun-help-item-icon {
                background: #dc2626;
                border-color: #b91c1c;
                color: #ffffff;
            }
            .mmun-help-item-icon {
                width: 32px;
                height: 32px;
                border-radius: 10px;
                background: #2563eb;
                border: 1px solid #1d4ed8;
                display: inline-flex;
                align-items: center;
                justify-content: center;
                flex-shrink: 0;
                font-size: 0.86rem;
                font-weight: 800;
                color: #ffffff;
            }
            .mmun-help-item-icon img {
                width: 18px;
                height: 18px;
                object-fit: contain;
                filter: brightness(0) invert(1);
            }
            .mmun-help-item-copy {
                flex: 1 1 auto;
                min-width: 0;
            }
            .mmun-help-item-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
            }
            .mmun-help-item-title {
                font-size: 0.81rem;
                font-weight: 800;
                color: #0f172a;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .mmun-help-item-path {
                font-size: 0.68rem;
                font-family: ui-monospace, monospace;
                padding: 1px 6px;
                border-radius: 999px;
                background: rgba(37, 99, 235, 0.1);
                color: #1d4ed8;
                font-weight: 700;
                flex-shrink: 0;
            }
            .mmun-help-item-desc {
                margin: 2px 0 0;
                font-size: 0.73rem;
                color: #475569;
                line-height: 1.32;
            }
            .mmun-help-empty {
                font-size: 0.76rem;
                color: #dc2626;
                background: #fef2f2;
                border: 1px solid rgba(220, 38, 38, 0.2);
                border-radius: 10px;
                padding: 8px 10px;
                text-align: center;
            }
            @media (prefers-reduced-motion: reduce) {
                #mmunHelpPopover { animation: none; }
                .mmun-help-item { transition: none; }
            }
        `;
        document.head.appendChild(style);
    }

    const MMUN_HELP_TOP_BUTTONS = [
        {
            navPage: "home",
            title: "Home",
            url: "/home",
            color: "#1B5A1B",
            icon: "/Assets/home_24GREEN.svg",
            desc: "Campus people, student posts, and top champions.",
        },
        {
            navPage: "reels",
            title: "Reels",
            url: "/home/reels",
            color: "#05070C",
            icon: "/Assets/postsHomePage.svg",
            desc: "Full-screen personalized campus short video feed (FYP).",
        },
        {
            navPage: "chats",
            title: "Chats",
            url: "/chats",
            color: "#651E5E",
            icon: "/Assets/chat_24dpGREEN.svg",
            desc: "Direct messages, group chats, statuses, and calls.",
        },
        {
            navPage: "interests",
            title: "Interests",
            url: "/interests",
            color: "#7D1404",
            icon: "/Assets/heart_smile_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Incoming and sent connection requests.",
        },
        {
            navPage: "notics",
            title: "Notics & Arenas",
            url: "/notics",
            color: "#5B2A90",
            icon: "/Assets/notifications_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Nounces, Arenas events, and campus alerts.",
        },
        {
            navPage: "jobs",
            title: "Jobs & MABS",
            url: "/jobs",
            color: "#6B3A9B",
            icon: "/Assets/business_center_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Student jobs, gigs, and MABS marketplace.",
        },
        {
            navPage: "tmt",
            title: "TMT · TYT · SIT",
            url: "/tmt",
            color: "#FF5722",
            icon: "/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Walk companions, offers, and campus sit-togethers.",
        },
        {
            navPage: "files",
            title: "Files & Notes",
            url: "/files",
            color: "#0F766E",
            icon: "/Assets/folder_notes_24dp_75FB4C.svg",
            desc: "Share and download class notes, PDFs, slides, and handouts.",
        },
    ];

    const MMUN_HELP_INDEX = [
        {
            title: "Home · Campus Reels (Video FYP)",
            url: "/home/reels",
            navPage: "reels",
            color: "#05070C",
            icon: "/Assets/postsHomePage.svg",
            desc: "Watch personalized vertical campus videos, swipe, like, comment, and save.",
            keywords: "reels video fyp for you short clips watch swipe unmute trending explore following",
        },
        {
            title: "Topics & Campus Blogs",
            url: "/modern-topic",
            navPage: "topics",
            color: "#0A0618",
            icon: "/Assets/postsHomePage.svg",
            desc: "Read and publish magazine-style campus topics, switch 4 color modes, like individual sections, and join nested discussions.",
            keywords: "topics blog magazine write publish read stories line numbers discussion dark light theme preview share modern-topic",
        },
        {
            title: "Files & Notes Hub",
            url: "/files",
            navPage: "files",
            color: "#0F766E",
            icon: "/Assets/folder_notes_24dp_75FB4C.svg",
            desc: "Browse, search, share, and download PDFs, Word docs, slides, and past papers.",
            keywords: "files notes pdf doc docx ppt pptx slides handouts past papers download upload study course year revision",
        },
        {
            title: "My Class Notes",
            url: "/files?tab=my_class",
            navPage: "files",
            color: "#0F766E",
            icon: "/Assets/folder_notes_24dp_75FB4C.svg",
            desc: "Notes shared privately for classmates in your exact course and year.",
            keywords: "my class notes course year classmates private restricted computer science unit",
        },
        {
            title: "Lecturer & Official Notes",
            url: "/files?tab=lecturers",
            navPage: "files",
            color: "#0F766E",
            icon: "/Assets/folder_notes_24dp_75FB4C.svg",
            desc: "Course materials uploaded directly by verified lecturers and departments.",
            keywords: "lecturer official department handout lecture slides syllabus notes",
        },
        {
            title: "Saved Notes",
            url: "/files?tab=saved",
            navPage: "files",
            color: "#0F766E",
            icon: "/Assets/folder_notes_24dp_75FB4C.svg",
            desc: "Quickly reopen study files and notes you bookmarked for revision.",
            keywords: "saved notes bookmarks revision files library",
        },
        {
            title: "Arenas (Events & Meetups)",
            url: "/notics/arenas",
            navPage: "notics",
            color: "#5B2A90",
            icon: "/Assets/notifications_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Browse, join, host, or edit campus events and meetups.",
            keywords: "arena arenas event meetup host attendees hosting join create invite club",
        },
        {
            title: "Nounces (Announcements)",
            url: "/notics/nounces",
            navPage: "notics",
            color: "#5B2A90",
            icon: "/Assets/notifications_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Official notices, timetables, comments, and announcer channels.",
            keywords: "nounces announcements notice timetable subscribe comments announcer",
        },
        {
            title: "Notics (App Notifications)",
            url: "/notics/notics",
            navPage: "notics",
            color: "#5B2A90",
            icon: "/Assets/notifications_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "All your app notifications and quiet-hours notification settings.",
            keywords: "notics notifications alerts push quiet hours banner sound settings",
        },
        {
            title: "TMT (Take Me To · Walks)",
            url: "/tmt/tmt",
            navPage: "tmt",
            color: "#FF5722",
            icon: "/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Ask someone to walk with you to Dinner, Class, CAT, or Exam.",
            keywords: "tmt take me to dinner lunch breakfast class cat exam walk trip companion",
        },
        {
            title: "TYT (Take You To · Offer Walk)",
            url: "/jobs/tyt",
            navPage: "tmt",
            color: "#FF5722",
            icon: "/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Offer to escort or accompany a student safely on campus.",
            keywords: "tyt take you to offer walk escort companion apply help someone",
        },
        {
            title: "SIT (Sit Together)",
            url: "/tmt/sit",
            navPage: "tmt",
            color: "#FF5722",
            icon: "/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Share your Library, Student Centre, Gazebo, or Lab spot for company.",
            keywords: "sit company library student centre cafeteria gazebo lab lecture hall alone study spot",
        },
        {
            title: "TMT Old Posts & Trust History",
            url: "/tmt/history",
            navPage: "tmt",
            color: "#FF5722",
            icon: "/Assets/emoji_people_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "View expired trips/sits, who joined, and companion star ratings.",
            keywords: "old posts history past trips ratings trust stars review",
        },
        {
            title: "Jobs Board",
            url: "/jobs/jobs",
            navPage: "jobs",
            color: "#6B3A9B",
            icon: "/Assets/business_center_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Campus gigs, internships, freelance roles, and job posting.",
            keywords: "jobs gigs work internship hire apply career",
        },
        {
            title: "MABS (Campus Marketplace)",
            url: "/jobs/mabs",
            navPage: "jobs",
            color: "#6B3A9B",
            icon: "/Assets/business_center_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Buy, sell, or swap student items and services on campus.",
            keywords: "mabs marketplace shop buy sell books electronics hostel items",
        },
        {
            title: "My Jobs & MABS Workspace",
            url: "/jobs/applications",
            navPage: "jobs",
            color: "#6B3A9B",
            icon: "/Assets/business_center_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Manage your listings, applications, saved jobs, and buyers.",
            keywords: "my workspace applications saved listings applicants seller buyer",
        },
        {
            title: "Messages (Direct Chats)",
            url: "/chats/messages",
            navPage: "chats",
            color: "#651E5E",
            icon: "/Assets/chat_24dpGREEN.svg",
            desc: "Chat one-on-one with your accepted connections.",
            keywords: "messages dm chat inbox contacts voice note image",
        },
        {
            title: "Groups (Group Chats)",
            url: "/chats/groups",
            navPage: "chats",
            color: "#651E5E",
            icon: "/Assets/chat_24dpGREEN.svg",
            desc: "Join or create group chats with custom themes, admins, and calls.",
            keywords: "groups communities group chat themes admins invite ban call",
        },
        {
            title: "Updates (Campus Statuses)",
            url: "/chats/updates",
            navPage: "chats",
            color: "#651E5E",
            icon: "/Assets/chat_24dpGREEN.svg",
            desc: "Post and view 24-hour photo and text status updates.",
            keywords: "updates status stories 24h views",
        },
        {
            title: "Calls (Voice & Video)",
            url: "/chats/calls",
            navPage: "chats",
            color: "#651E5E",
            icon: "/Assets/chat_24dpGREEN.svg",
            desc: "Start audio or video calls and inspect call history.",
            keywords: "calls voice audio video call history missed",
        },
        {
            title: "Home · Posts Feed",
            url: "/home/posts",
            navPage: "home",
            color: "#1B5A1B",
            icon: "/Assets/postsHomePage.svg",
            desc: "View campus photo/video posts, like, comment, and share.",
            keywords: "home posts feed photos videos share like comment create post",
        },
        {
            title: "Home · People Explorer",
            url: "/home/people",
            navPage: "home",
            color: "#1B5A1B",
            icon: "/Assets/home_24GREEN.svg",
            desc: "Discover fellow students by course, year, and interests.",
            keywords: "people explore discover students filter course year search user",
        },
        {
            title: "Home · Champions",
            url: "/home/champions",
            navPage: "home",
            color: "#1B5A1B",
            icon: "/Assets/home_24GREEN.svg",
            desc: "See top trending and most-liked students on campus.",
            keywords: "champions top students leaderboard liked popular",
        },
        {
            title: "Interests (Received & Sent)",
            url: "/interests",
            navPage: "interests",
            color: "#7D1404",
            icon: "/Assets/heart_smile_24dp_75FB4C_FILL0_wght400_GRAD0_opsz24.svg",
            desc: "Accept or decline incoming interests and inspect sent ones.",
            keywords: "interests match crush received sent accept decline profile",
        },
        {
            title: "Institutions & Campuses",
            url: "/institutions",
            navPage: "",
            color: "#1E3A5F",
            icon: "",
            desc: "Explore university pages, student & staff population, galleries, and campus leadership.",
            keywords: "institution campus university college moi uon ku jkuat president population directory",
        },
        {
            title: "My Blog & Profile",
            url: "/userProfile",
            navPage: "",
            color: "#1B5A1B",
            icon: "",
            desc: "Edit your profile bio, photos, course, year, and theme.",
            keywords: "profile blog account edit photos bio course year theme",
        },
    ];

    function escHelp(text) {
        return String(text || "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#39;");
    }

    function detectCurrentNavPage() {
        const path = String(window.location.pathname || "").toLowerCase();
        if (path === "/" || path.startsWith("/home")) return "home";
        if (path.startsWith("/chats") || path.startsWith("/groupchats")) return "chats";
        if (path.startsWith("/interests") || path.startsWith("/viewinterests")) return "interests";
        if (path.startsWith("/notics") || path.startsWith("/arenas") || path.startsWith("/nounces")) return "notics";
        if (path.startsWith("/jobs") || path.startsWith("/mabs")) return "jobs";
        if (path.startsWith("/tmt")) return "tmt";
        if (path.startsWith("/files") || path.startsWith("/modern/file")) return "files";
        if (path.startsWith("/modern-topic")) return "topics";
        return "";
    }

    function normalizeNavAccent(rawColor) {
        const val = String(rawColor || "").trim();
        if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(val)) return val;
        return "#4ade80";
    }

    function clearNavFlightEffect() {
        const existing = document.getElementById("mmunNavFlightLayer");
        if (existing) existing.remove();
    }

    function launchNavFlightEffect(btnEl, headerColor) {
        if (!document.body) return;
        clearNavFlightEffect();
        const accent = normalizeNavAccent(headerColor);
        const layer = document.createElement("div");
        layer.id = "mmunNavFlightLayer";
        layer.setAttribute("aria-hidden", "true");
        layer.style.setProperty("--mmun-accent", accent);

        const header = document.getElementById("HEADER");
        const headerRect = header && header.getBoundingClientRect ? header.getBoundingClientRect() : null;
        const btnRect = btnEl && btnEl.getBoundingClientRect ? btnEl.getBoundingClientRect() : null;

        let originX = "50%";
        if (btnRect && btnRect.width > 0 && btnRect.height > 0) {
            originX = `${Math.round(btnRect.left + btnRect.width / 2)}px`;
        }

        const horizon = document.createElement("div");
        horizon.className = "mmun-nav-horizon";
        horizon.style.top = `${Math.max(0, Math.round(headerRect && headerRect.bottom > 0 ? headerRect.bottom - 2 : 0))}px`;
        horizon.style.setProperty("--mmun-origin-x", originX);

        const fill = document.createElement("div");
        fill.className = "mmun-nav-horizon-fill";
        horizon.appendChild(fill);

        const runner = document.createElement("div");
        runner.className = "mmun-nav-horizon-runner";
        horizon.appendChild(runner);

        layer.appendChild(horizon);
        document.body.appendChild(layer);
    }

    const NAV_DISPLAY_LABELS = {
        home: "Home",
        chats: "Chats",
        interests: "Interests",
        notics: "Notics",
        jobs: "Jobs",
        tmt: "TMT",
        files: "Files",
        topics: "Topics",
        profile: "Profile",
        admin: "Admin",
        institutions: "Campus",
    };

    let navLabelTimer = null;
    let navGoTimer = null;

    function resolveNavBtnLabel(btnEl) {
        if (!btnEl) return "";
        const key = String(btnEl.dataset?.navPage || "").trim().toLowerCase();
        if (key && NAV_DISPLAY_LABELS[key]) return NAV_DISPLAY_LABELS[key];
        const raw = String(
            btnEl.getAttribute("aria-label") ||
            btnEl.getAttribute("title") ||
            ""
        ).trim();
        if (!raw) return "";
        const clean = raw.split(/[&·|—-]/)[0].trim();
        return clean.length > 14 ? clean.slice(0, 14).trim() : clean;
    }

    function clearNavLabelChip() {
        if (navLabelTimer) {
            clearTimeout(navLabelTimer);
            navLabelTimer = null;
        }
        document.querySelectorAll(".mmun-nav-label-chip").forEach((el) => el.remove());
        document.querySelectorAll(".HEADER-BTNS.is-label-glow, .HEADER-BTNS.is-label-open").forEach((b) => {
            b.classList.remove("is-label-glow", "is-label-open");
        });
    }

    function showNavLabelReveal(btnEl, headerColor, autoHideMs) {
        if (!btnEl) return false;
        const label = resolveNavBtnLabel(btnEl);
        if (!label) return false;

        clearNavLabelChip();
        const accent = normalizeNavAccent(headerColor);

        btnEl.style.setProperty("--mmun-accent", accent);
        btnEl.classList.add("is-label-glow");

        const chip = document.createElement("span");
        chip.className = "mmun-nav-label-chip";
        chip.setAttribute("aria-hidden", "true");
        chip.textContent = label;
        btnEl.appendChild(chip);

        void chip.offsetWidth;
        btnEl.classList.add("is-label-open");

        const scroller = btnEl.parentNode;
        if (scroller && scroller.scrollWidth > scroller.clientWidth + 4 && btnEl.scrollIntoView) {
            try {
                btnEl.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
            } catch (_) {
                // ignore scrollIntoView quirks on older WebViews
            }
        }

        if (autoHideMs > 0) {
            navLabelTimer = setTimeout(() => {
                btnEl.classList.remove("is-label-open");
                navLabelTimer = setTimeout(() => {
                    if (chip.parentNode) chip.remove();
                    btnEl.classList.remove("is-label-glow");
                    navLabelTimer = null;
                }, 240);
            }, autoHideMs);
        }
        return true;
    }

    function clearNavLoadingState() {
        if (navGoTimer) {
            clearTimeout(navGoTimer);
            navGoTimer = null;
        }
        const bar = document.getElementById("HEADER-BTNS");
        if (bar) bar.classList.remove("is-nav-busy");
        clearNavLabelChip();
        clearNavFlightEffect();
        document.querySelectorAll(".HEADER-BTNS.is-nav-loading").forEach((b) => {
            b.classList.remove("is-nav-loading");
        });
    }

    let helpPopoverEl = null;
    let helpAnchorBtn = null;

    function navigateHelpTarget(item) {
        const url = String(item?.url || "").trim();
        if (!url.startsWith("/") || url.startsWith("//")) return;
        closeHelpPopover();
        if (url === "/home/reels" && typeof window.openReelsFeed === "function") {
            window.openReelsFeed();
            return;
        }
        saveLastVisitedPage(url);
        if (typeof window.mmunNavGo === "function") {
            const matchedNavBtn = item.navPage
                ? document.querySelector(`#HEADER-BTNS .HEADER-BTNS[data-nav-page="${item.navPage}"]`)
                : null;
            if (matchedNavBtn) {
                window.mmunNavGo(matchedNavBtn, url, item.color);
                return;
            }
            if (item.color) setAndroidHeaderColor(item.color);
            launchNavFlightEffect(null, item.color);
            MMUNSurfaceCache.flushForNavigation().finally(() => {
                window.location.assign(url);
            });
            return;
        }
        MMUNSurfaceCache.flushForNavigation().finally(() => {
            window.location.assign(url);
        });
    }

    function renderHelpItemHtml(item, idx, isLegend) {
        const iconMarkup = item.icon
            ? `<img src="${escHelp(item.icon)}" alt="" />`
            : `<span>${escHelp((item.title || "M")[0].toUpperCase())}</span>`;
        const shortPath = isLegend ? "" : `<span class="mmun-help-item-path">${escHelp(item.url)}</span>`;
        return `
            <button type="button" class="mmun-help-item" data-help-url="${escHelp(item.url)}" data-help-idx="${idx}" data-help-group="${isLegend ? "legend" : "search"}">
                <span class="mmun-help-item-icon">${iconMarkup}</span>
                <span class="mmun-help-item-copy">
                    <span class="mmun-help-item-top">
                        <span class="mmun-help-item-title">${escHelp(item.title)}</span>
                        ${shortPath}
                    </span>
                    <p class="mmun-help-item-desc">${escHelp(item.desc)}</p>
                </span>
            </button>
        `;
    }

    function searchHelpIndex(rawQuery) {
        const q = String(rawQuery || "").trim().toLowerCase();
        if (!q) return [];
        const tokens = q.split(/\s+/).filter(Boolean);
        return MMUN_HELP_INDEX.map((item) => {
            const hay = `${item.title} ${item.url} ${item.desc} ${item.keywords}`.toLowerCase();
            let score = 0;
            if (item.title.toLowerCase().includes(q)) score += 6;
            if (item.url.toLowerCase().includes(q)) score += 5;
            for (const tk of tokens) {
                if (!hay.includes(tk)) return null;
                score += item.title.toLowerCase().startsWith(tk) ? 3 : 1;
            }
            return { item, score };
        })
            .filter(Boolean)
            .sort((a, b) => b.score - a.score)
            .slice(0, 8)
            .map((x) => x.item);
    }

    function updateHelpSearchResults(query) {
        if (!helpPopoverEl) return;
        const wrap = helpPopoverEl.querySelector("#mmunHelpSearchResultsWrap");
        const list = helpPopoverEl.querySelector("#mmunHelpSearchResults");
        if (!wrap || !list) return;
        const q = String(query || "").trim();
        if (!q) {
            wrap.classList.add("hidden");
            list.innerHTML = "";
            return;
        }
        const matches = searchHelpIndex(q);
        wrap.classList.remove("hidden");
        if (!matches.length) {
            list.innerHTML = `<div class="mmun-help-empty">No matching feature found. Try "Files", "Notes", "Arenas", "SIT", "Groups", or "MABS".</div>`;
            return;
        }
        list.innerHTML = matches.map((m) => renderHelpItemHtml(m, MMUN_HELP_INDEX.indexOf(m), false)).join("");
    }

    function positionHelpPopover() {
        if (!helpPopoverEl || helpPopoverEl.classList.contains("hidden")) return;
        const margin = 10;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const popW = Math.min(390, vw - margin * 2);
        const anchorRect = helpAnchorBtn
            ? helpAnchorBtn.getBoundingClientRect()
            : { top: 8, bottom: 56, right: vw - 16, left: vw - 56 };
        let left = anchorRect.right - popW;
        if (left < margin) left = margin;
        if (left + popW > vw - margin) left = vw - popW - margin;
        let top = Math.max(54, anchorRect.bottom + 8);
        if (top > vh - 180) top = margin;
        helpPopoverEl.style.left = `${Math.round(left)}px`;
        helpPopoverEl.style.top = `${Math.round(top)}px`;
    }

    function closeHelpPopover() {
        if (helpPopoverEl) helpPopoverEl.classList.add("hidden");
        document.querySelectorAll("[data-mmun-help-btn].is-help-open").forEach((b) => {
            b.classList.remove("is-help-open");
            b.setAttribute("aria-expanded", "false");
        });
    }

    function ensureHelpPopover() {
        if (helpPopoverEl && document.body.contains(helpPopoverEl)) return helpPopoverEl;
        helpPopoverEl = document.createElement("aside");
        helpPopoverEl.id = "mmunHelpPopover";
        helpPopoverEl.className = "hidden";
        helpPopoverEl.setAttribute("role", "dialog");
        helpPopoverEl.setAttribute("aria-label", "MMUN Help and Quick Navigator");
        helpPopoverEl.innerHTML = `
            <div class="mmun-help-brand-stripe" aria-hidden="true"></div>
            <div class="mmun-help-head">
                <div class="mmun-help-title-wrap">
                    <strong>WELCOME: MMUN EASY HELP PAGE</strong>
                    <span>Find any section, learn top-bar icons, or share feedback</span>
                </div>
                <button type="button" id="mmunHelpCloseBtn" class="mmun-help-close" aria-label="Close help">✕</button>
            </div>
            <div class="mmun-help-body">
                <div class="mmun-help-search-row">
                    <input type="search" id="mmunHelpSearchInput" class="mmun-help-input" placeholder="Search features (e.g. Files, SIT, Arenas, Groups)..." autocomplete="off" />
                    <button type="button" id="mmunHelpSearchBtn" class="mmun-help-btn">Search</button>
                </div>

                <div id="mmunHelpSearchResultsWrap" class="hidden">
                    <div class="mmun-help-section-label">Direct Jump Suggestions</div>
                    <div id="mmunHelpSearchResults" class="mmun-help-results"></div>
                </div>

                <form id="mmunHelpFeedbackForm" class="mmun-help-feedback-box">
                    <label for="mmunHelpFeedbackInput" class="mmun-help-feedback-label">Suggest an idea or report an issue</label>
                    <div class="mmun-help-feedback-row">
                        <input type="text" id="mmunHelpFeedbackInput" class="mmun-help-input" maxlength="800" placeholder="Share a suggestion with MMUN..." autocomplete="off" />
                        <button type="submit" id="mmunHelpFeedbackBtn" class="mmun-help-btn">Send</button>
                    </div>
                    <div id="mmunHelpFeedbackStatus" class="mmun-help-feedback-status" aria-live="polite"></div>
                </form>

                <div>
                    <div class="mmun-help-section-label">Top Bar Buttons</div>
                    <div id="mmunHelpLegend" class="mmun-help-legend">
                        ${MMUN_HELP_TOP_BUTTONS.map((b, i) => renderHelpItemHtml(b, i, true)).join("")}
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(helpPopoverEl);

        const searchInput = helpPopoverEl.querySelector("#mmunHelpSearchInput");
        const searchBtn = helpPopoverEl.querySelector("#mmunHelpSearchBtn");
        const closeBtn = helpPopoverEl.querySelector("#mmunHelpCloseBtn");
        const feedbackForm = helpPopoverEl.querySelector("#mmunHelpFeedbackForm");
        const feedbackInput = helpPopoverEl.querySelector("#mmunHelpFeedbackInput");
        const feedbackBtn = helpPopoverEl.querySelector("#mmunHelpFeedbackBtn");
        const feedbackStatus = helpPopoverEl.querySelector("#mmunHelpFeedbackStatus");

        closeBtn?.addEventListener("click", closeHelpPopover);

        searchInput?.addEventListener("input", (e) => {
            updateHelpSearchResults(e.target.value);
        });
        searchInput?.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
                e.preventDefault();
                updateHelpSearchResults(searchInput.value);
            }
        });
        searchBtn?.addEventListener("click", () => {
            updateHelpSearchResults(searchInput ? searchInput.value : "");
        });

        helpPopoverEl.addEventListener("click", (e) => {
            const row = e.target.closest(".mmun-help-item");
            if (!row) return;
            const grp = row.dataset.helpGroup;
            const idx = Number(row.dataset.helpIdx);
            const item = grp === "legend" ? MMUN_HELP_TOP_BUTTONS[idx] : MMUN_HELP_INDEX[idx];
            if (item) navigateHelpTarget(item);
        });

        feedbackForm?.addEventListener("submit", async (e) => {
            e.preventDefault();
            const text = String(feedbackInput?.value || "").trim();
            if (text.length < 2) {
                if (feedbackStatus) {
                    feedbackStatus.className = "mmun-help-feedback-status is-err";
                    feedbackStatus.textContent = "Please type a short suggestion first.";
                }
                feedbackInput?.focus();
                return;
            }
            if (feedbackBtn) feedbackBtn.disabled = true;
            if (feedbackStatus) {
                feedbackStatus.className = "mmun-help-feedback-status";
                feedbackStatus.textContent = "Sending suggestion...";
            }
            try {
                const res = await fetch("/feedback/suggestion", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    credentials: "same-origin",
                    body: JSON.stringify({
                        page: window.location.pathname || "/help",
                        suggestion: text,
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.success) {
                    throw new Error(data.error || "Could not send suggestion.");
                }
                if (feedbackInput) feedbackInput.value = "";
                if (feedbackStatus) {
                    feedbackStatus.className = "mmun-help-feedback-status is-ok";
                    feedbackStatus.textContent = data.message || "Suggestion saved!";
                }
            } catch (err) {
                if (feedbackStatus) {
                    feedbackStatus.className = "mmun-help-feedback-status is-err";
                    feedbackStatus.textContent = err.message || "Failed to send suggestion.";
                }
            } finally {
                if (feedbackBtn) feedbackBtn.disabled = false;
            }
        });

        return helpPopoverEl;
    }

    window.mmunToggleHelp = function (btnEl) {
        const pop = ensureHelpPopover();
        const isCurrentlyOpen = !pop.classList.contains("hidden");
        if (isCurrentlyOpen) {
            closeHelpPopover();
            return false;
        }
        helpAnchorBtn = btnEl || document.querySelector("[data-mmun-help-btn]");
        if (helpAnchorBtn) {
            helpAnchorBtn.classList.add("is-help-open");
            helpAnchorBtn.setAttribute("aria-expanded", "true");
        }
        pop.classList.remove("hidden");
        positionHelpPopover();
        const searchInput = pop.querySelector("#mmunHelpSearchInput");
        if (searchInput) {
            requestAnimationFrame(() => searchInput.focus());
        }
        return false;
    };

    document.addEventListener("pointerdown", (e) => {
        if (!helpPopoverEl || helpPopoverEl.classList.contains("hidden")) return;
        if (helpPopoverEl.contains(e.target)) return;
        if (e.target.closest("[data-mmun-help-btn]")) return;
        closeHelpPopover();
    });

    document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closeHelpPopover();
    });

    window.addEventListener("resize", positionHelpPopover, { passive: true });

    function ensureHelpHeaderButton() {
        const container =
            document.getElementById("headerBtnsScroll") ||
            document.getElementById("HEADER-BTNS");
        if (!container) return;
        if (container.querySelector("[data-mmun-help-btn]")) return;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "HEADER-BTNS mmun-help-nav-btn";
        btn.setAttribute("data-mmun-help-btn", "1");
        btn.setAttribute("aria-label", "Help and Page Guide");
        btn.setAttribute("aria-expanded", "false");
        btn.title = "Help & Quick Navigator";
        btn.innerHTML = '<span class="mmun-help-letter">HELP</span>';
        btn.addEventListener("click", () => window.mmunToggleHelp(btn));
        container.appendChild(btn);
    }

    function setupHeaderBar() {
        injectNavStyles();
        ensureHelpHeaderButton();
        const currentPage = detectCurrentNavPage();
        if (currentPage) {
            const btns = document.querySelectorAll("#HEADER-BTNS .HEADER-BTNS[data-nav-page]");
            btns.forEach((btn) => {
                const isMatch = btn.dataset.navPage === currentPage;
                btn.classList.toggle("is-current-nav", isMatch);
                if (isMatch) {
                    btn.setAttribute("aria-current", "page");
                } else {
                    btn.removeAttribute("aria-current");
                }
            });
        }

        const scroller =
            document.getElementById("headerBtnsScroll") ||
            document.getElementById("HEADER-BTNS");

        if (scroller) {
            if (!scroller.dataset.mmunWheelBound) {
                scroller.dataset.mmunWheelBound = "1";
                scroller.addEventListener(
                    "wheel",
                    (e) => {
                        if (scroller.scrollWidth <= scroller.clientWidth + 2) return;
                        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                            scroller.scrollLeft += e.deltaY;
                            e.preventDefault();
                        }
                    },
                    { passive: false }
                );
            }
        }
    }

    window.mmunNavGo = function (btnEl, url, headerColor) {
        if (typeof headerColor === "string" && headerColor) {
            setAndroidHeaderColor(headerColor);
        }
        const safeUrl = String(url || "").trim();
        if (!safeUrl.startsWith("/") || safeUrl.startsWith("//")) return false;

        const reducedMotion = Boolean(
            window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches
        );

        const targetPath = safeUrl.split("?")[0].split("#")[0].toLowerCase();
        const currentPath = String(window.location.pathname || "").toLowerCase();
        if (targetPath && targetPath === currentPath && !safeUrl.includes("?")) {
            if (btnEl && btnEl.animate && !reducedMotion) {
                btnEl.animate(
                    [
                        { transform: "translateY(-1px) scale(1)" },
                        { transform: "translateY(-3px) scale(1.08)" },
                        { transform: "translateY(-1px) scale(1)" },
                    ],
                    { duration: 260, easing: "ease-out" }
                );
            }
            showNavLabelReveal(btnEl, headerColor, 950);
            return false;
        }

        saveLastVisitedPage(safeUrl);

        const bar = document.getElementById("HEADER-BTNS");
        if (bar) {
            if (bar.classList.contains("is-nav-busy")) return false;
            bar.classList.add("is-nav-busy");
        }
        if (btnEl && btnEl.classList) btnEl.classList.add("is-nav-loading");

        const shownLabel = showNavLabelReveal(btnEl, headerColor, 0);
        const revealDelayMs = shownLabel ? (reducedMotion ? 90 : 220) : 0;

        navGoTimer = setTimeout(() => {
            navGoTimer = null;
            launchNavFlightEffect(btnEl, headerColor);
            MMUNSurfaceCache.flushForNavigation().finally(() => {
                requestAnimationFrame(() => {
                    setTimeout(() => {
                        window.location.assign(safeUrl);
                    }, 25);
                });
            });
        }, revealDelayMs);
        return false;
    };

    window.addEventListener("pageshow", clearNavLoadingState);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupHeaderBar);
    } else {
        setupHeaderBar();
    }
})();

(function initMMUNQuickReplyListener() {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    if (window.__mmunQuickReplyInitialized) return;
    window.__mmunQuickReplyInitialized = true;

    const SKIP_PATHS = ["/login", "/signup", "/about", "/privacypolicy", "/contacts", "/offline", "/adminlogin"];
    const pathLower = String(window.location.pathname || "").toLowerCase();
    if (SKIP_PATHS.some((p) => pathLower === p || pathLower.startsWith(`${p}/`))) return;

    function getSelfUsername() {
        const headerName = document.querySelector("#HEADER-USERNAME h3");
        const dataRoot = document.querySelector("[data-current-user]");
        const fromDom = String(headerName?.textContent || dataRoot?.dataset?.currentUser || "").trim();
        if (fromDom) return fromDom;
        try {
            const raw = localStorage.getItem("mainUser");
            if (!raw) return "";
            const parsed = JSON.parse(raw);
            return typeof parsed === "string" ? parsed.trim() : "";
        } catch {
            return "";
        }
    }

    const selfUser = getSelfUsername();
    if (!selfUser) return;

    const DURATION_MS = 3000;
    const seenIds = new Set();
    const seenOrder = [];
    let popupEl = null;
    let progressFillEl = null;
    let hideTimer = null;
    let remainingMs = DURATION_MS;
    let timerStartedAt = 0;
    let isPaused = false;
    let ownSocket = null;
    let attachedSockets = new WeakSet();
    let loadingSocketScript = false;

    function rememberId(id) {
        const key = String(id || "").trim();
        if (!key) return false;
        if (seenIds.has(key)) return true;
        seenIds.add(key);
        seenOrder.push(key);
        if (seenOrder.length > 40) {
            const oldest = seenOrder.shift();
            if (oldest) seenIds.delete(oldest);
        }
        return false;
    }

    function sanitizeAvatar(raw) {
        const s = String(raw || "").trim();
        if (!s || s.startsWith("data:") || /^javascript:/i.test(s)) return "";
        return s;
    }

    function injectStylesOnce() {
        if (document.getElementById("mmun-qr-styles")) return;
        const style = document.createElement("style");
        style.id = "mmun-qr-styles";
        style.textContent = [
            ".mmun-qr-popup{position:fixed;top:12px;left:50%;transform:translate(-50%,-18px) scale(.96);opacity:0;z-index:2147483200;width:min(94vw,400px);border-radius:18px;background:rgba(10,16,24,0.92);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(52,211,153,0.45);box-shadow:0 18px 42px rgba(0,0,0,0.58),0 0 0 1px rgba(255,255,255,0.06) inset;color:#f8fafc;font-family:'Work Sans',system-ui,-apple-system,sans-serif;overflow:hidden;touch-action:pan-y;transition:transform .24s cubic-bezier(.22,1,.36,1),opacity .22s ease;box-sizing:border-box;}",
            ".mmun-qr-popup.is-open{transform:translate(-50%,0) scale(1);opacity:1;}",
            ".mmun-qr-popup.is-dragging{transition:none;}",
            ".mmun-qr-body{padding:11px 12px 10px;display:flex;flex-direction:column;gap:8px;}",
            ".mmun-qr-top{display:flex;align-items:center;gap:10px;}",
            ".mmun-qr-avatar-btn{border:none;background:none;padding:0;margin:0;cursor:pointer;flex-shrink:0;display:flex;align-items:center;gap:9px;min-width:0;flex:1;text-align:left;color:inherit;}",
            ".mmun-qr-avatar{width:38px;height:38px;border-radius:50%;object-fit:cover;object-position:center;border:1.5px solid rgba(16,185,129,0.75);background:linear-gradient(135deg,#0f766e,#0e7490);color:#ecfdf5;font-weight:700;font-size:15px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}",
            ".mmun-qr-meta{min-width:0;flex:1;}",
            ".mmun-qr-name-row{display:flex;align-items:center;gap:6px;}",
            ".mmun-qr-name{font-size:13px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
            ".mmun-qr-tag{font-size:10px;font-weight:600;color:#6ee7b7;letter-spacing:.03em;text-transform:uppercase;flex-shrink:0;}",
            ".mmun-qr-text{font-size:12.5px;color:#cbd5e1;margin-top:2px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}",
            ".mmun-qr-close{border:none;background:rgba(255,255,255,0.08);color:#cbd5e1;width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:15px;line-height:1;flex-shrink:0;}",
            ".mmun-qr-form{display:flex;align-items:center;gap:7px;}",
            ".mmun-qr-input{flex:1;min-width:0;height:34px;border-radius:999px;border:1px solid rgba(148,163,184,0.3);background:rgba(255,255,255,0.08);color:#f8fafc;padding:0 13px;font-size:12.5px;outline:none;box-sizing:border-box;}",
            ".mmun-qr-input::placeholder{color:rgba(203,213,225,0.65);}",
            ".mmun-qr-input:focus{border-color:rgba(16,185,129,0.85);background:rgba(15,23,42,0.9);}",
            ".mmun-qr-send{height:34px;padding:0 14px;border-radius:999px;border:none;background:linear-gradient(135deg,#10b981,#06b6d4);color:#041517;font-weight:700;font-size:12px;cursor:pointer;flex-shrink:0;transition:opacity .15s ease;}",
            ".mmun-qr-send:disabled{opacity:0.55;cursor:not-allowed;}",
            ".mmun-qr-status{font-size:11px;color:#6ee7b7;min-height:0;}",
            ".mmun-qr-status.is-err{color:#fca5a5;}",
            ".mmun-qr-track{height:3px;width:100%;background:rgba(255,255,255,0.09);}",
            ".mmun-qr-fill{height:100%;width:100%;transform-origin:left center;background:linear-gradient(90deg,#10b981,#22d3ee);}",
            ".BADGE.mmun-qr-unread-badge{position:absolute;top:2px;right:0;min-width:15px;height:15px;padding:0 4px;border-radius:999px;background:#ef4444;color:#fff;font-size:10px;font-weight:700;line-height:1;display:inline-flex;align-items:center;justify-content:center;pointer-events:none;z-index:5;box-shadow:0 2px 6px rgba(0,0,0,0.45);box-sizing:border-box;}",
            "@keyframes mmunQrBadgePop{0%{transform:scale(1);}40%{transform:scale(1.4);}100%{transform:scale(1);}}",
            ".is-mmun-badge-pop{animation:mmunQrBadgePop .36s cubic-bezier(.22,1,.36,1);}",
            ".mmun-call-popup{position:fixed;top:12px;left:50%;transform:translate(-50%,-18px) scale(.96);opacity:0;z-index:2147483300;width:min(94vw,410px);border-radius:18px;background:rgba(8,14,20,0.96);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border:1.5px solid rgba(16,185,129,0.78);box-shadow:0 20px 48px rgba(0,0,0,0.68),0 0 0 1px rgba(255,255,255,0.06) inset;color:#f8fafc;font-family:'Work Sans',system-ui,-apple-system,sans-serif;overflow:hidden;transition:transform .24s cubic-bezier(.22,1,.36,1),opacity .22s ease;box-sizing:border-box;}",
            ".mmun-call-popup.is-open{transform:translate(-50%,0) scale(1);opacity:1;}",
            ".mmun-call-popup.is-active{border-color:rgba(34,211,238,0.65);}",
            ".mmun-call-body{padding:12px 13px;display:flex;flex-direction:column;gap:10px;}",
            ".mmun-call-top{display:flex;align-items:center;gap:10px;}",
            ".mmun-call-avatar{width:44px;height:44px;border-radius:50%;object-fit:cover;object-position:center;border:2px solid #10b981;background:linear-gradient(135deg,#0f766e,#0e7490);color:#ecfdf5;font-weight:700;font-size:17px;display:flex;align-items:center;justify-content:center;flex-shrink:0;}",
            ".mmun-call-meta{min-width:0;flex:1;}",
            ".mmun-call-name{font-size:14px;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}",
            ".mmun-call-sub{font-size:11.5px;font-weight:600;color:#6ee7b7;margin-top:2px;}",
            ".mmun-call-sub.is-err{color:#fca5a5;}",
            ".mmun-call-actions{display:flex;align-items:center;justify-content:flex-end;gap:7px;flex-shrink:0;}",
            ".mmun-call-btn{width:38px;height:38px;border-radius:50%;border:none;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;color:#fff;transition:transform .12s ease,opacity .15s ease;flex-shrink:0;}",
            ".mmun-call-btn:active{transform:scale(0.92);}",
            ".mmun-call-btn:disabled{opacity:0.5;cursor:not-allowed;}",
            ".mmun-call-btn.is-accept{background:#10b981;}",
            ".mmun-call-btn.is-decline{background:#ef4444;}",
            ".mmun-call-btn.is-util{background:rgba(255,255,255,0.12);color:#e2e8f0;}",
            ".mmun-call-btn.is-util.is-off{background:rgba(239,68,68,0.22);color:#fca5a5;}",
            ".mmun-call-video-stage{position:relative;width:100%;height:190px;border-radius:12px;overflow:hidden;background:#020617;display:none;}",
            ".mmun-call-video-stage.is-visible{display:block;}",
            ".mmun-call-remote-video{width:100%;height:100%;object-fit:cover;background:#020617;}",
            ".mmun-call-local-video{position:absolute;right:8px;bottom:8px;width:82px;height:108px;border-radius:10px;object-fit:cover;border:1.5px solid rgba(255,255,255,0.4);background:#0f172a;transform:scaleX(-1);}",
            ".mmun-call-reply-form{display:none;align-items:center;gap:7px;padding-top:2px;}",
            ".mmun-call-reply-form.is-visible{display:flex;}",
        ].join("\n");
        document.head.appendChild(style);
    }

    function incrementTopUnreadBadge() {
        injectStylesOnce();
        const btn = document.querySelector('#HEADER-BTNS [data-nav-page="chats"], #MESSAGESH-BTN, [data-nav-page="chats"]');
        if (!btn) return;
        let badge = btn.querySelector(".mmun-qr-unread-badge, .BADGE");
        if (!badge) {
            if (window.getComputedStyle(btn).position === "static") {
                btn.style.position = "relative";
            }
            badge = document.createElement("div");
            badge.className = "BADGE mmun-qr-unread-badge";
            badge.textContent = "0";
            btn.appendChild(badge);
        }
        const rawText = String(badge.textContent || "").trim();
        const parsed = parseInt(rawText.replace(/[^\d]/g, ""), 10);
        const nextCount = (Number.isFinite(parsed) && parsed > 0 ? parsed : 0) + 1;
        badge.textContent = nextCount > 99 ? "99+" : String(nextCount);
        badge.style.display = "inline-flex";
        badge.classList.remove("is-mmun-badge-pop");
        void badge.offsetWidth;
        badge.classList.add("is-mmun-badge-pop");
    }

    function clearHideTimer() {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }
    }

    function dismissPopup(direction = "up") {
        clearHideTimer();
        const el = popupEl;
        popupEl = null;
        progressFillEl = null;
        if (!el) return;
        el.classList.remove("is-dragging", "is-open");
        if (direction === "left") {
            el.style.transform = "translate(-155%, 0) scale(0.94)";
        } else if (direction === "right") {
            el.style.transform = "translate(55%, 0) scale(0.94)";
        } else {
            el.style.transform = "translate(-50%, -26px) scale(0.94)";
        }
        el.style.opacity = "0";
        setTimeout(() => {
            if (el.parentNode) el.remove();
        }, 250);
    }

    function startHideTimer(ms) {
        clearHideTimer();
        remainingMs = Math.max(0, ms);
        timerStartedAt = Date.now();
        isPaused = false;
        if (progressFillEl) {
            progressFillEl.style.transition = "none";
            progressFillEl.style.transform = `scaleX(${Math.min(1, remainingMs / DURATION_MS)})`;
            void progressFillEl.offsetWidth;
            progressFillEl.style.transition = `transform ${remainingMs}ms linear`;
            progressFillEl.style.transform = "scaleX(0)";
        }
        hideTimer = setTimeout(() => dismissPopup("up"), remainingMs);
    }

    function pauseHideTimer() {
        if (isPaused || !popupEl) return;
        isPaused = true;
        const elapsed = Date.now() - timerStartedAt;
        remainingMs = Math.max(800, remainingMs - elapsed);
        clearHideTimer();
        if (progressFillEl) {
            const pct = Math.min(1, remainingMs / DURATION_MS);
            progressFillEl.style.transition = "none";
            progressFillEl.style.transform = `scaleX(${pct})`;
        }
    }

    function resumeHideTimer(inputEl) {
        if (!popupEl) return;
        if (inputEl && (document.activeElement === inputEl || inputEl.value.trim().length > 0)) return;
        startHideTimer(Math.max(1200, remainingMs));
    }

    function formatPreview(msg) {
        const type = String(msg?.msgType || msg?.type || "text").toLowerCase();
        const raw = String(msg?.text || "").trim();
        if (type === "image" || raw.startsWith("image-")) return "Sent a photo";
        if (type === "form") return msg?.formTitle ? `Form: ${msg.formTitle}` : (raw || "Sent a quick form");
        return raw || "New message";
    }

    function showQuickReplyPopup(msg) {
        const from = String(msg?.from || "").trim();
        if (!from || from.toLowerCase() === selfUser.toLowerCase()) return;

        // Suppress if user is already viewing this conversation
        const activeChatUser = String(window.__mmunActiveChatUser || "").trim().toLowerCase();
        if (activeChatUser && activeChatUser === from.toLowerCase()) return;

        const msgId = msg?._id || msg?.userid || `${from}:${msg?.time || ""}:${msg?.text || ""}`;
        if (rememberId(msgId)) return;

        incrementTopUnreadBadge();
        injectStylesOnce();
        if (popupEl) {
            clearHideTimer();
            popupEl.remove();
            popupEl = null;
            progressFillEl = null;
        }

        const el = document.createElement("div");
        el.className = "mmun-qr-popup";
        el.setAttribute("role", "status");
        el.setAttribute("aria-live", "polite");

        const body = document.createElement("div");
        body.className = "mmun-qr-body";

        const top = document.createElement("div");
        top.className = "mmun-qr-top";

        const avatarBtn = document.createElement("button");
        avatarBtn.type = "button";
        avatarBtn.className = "mmun-qr-avatar-btn";
        avatarBtn.addEventListener("click", () => {
            window.location.href = `/chats?user=${encodeURIComponent(from)}`;
        });

        const safeAvatar = sanitizeAvatar(msg?.senderAvatar);
        let avatarNode;
        if (safeAvatar) {
            avatarNode = document.createElement("img");
            avatarNode.className = "mmun-qr-avatar";
            avatarNode.src = safeAvatar;
            avatarNode.alt = from;
            avatarNode.onerror = () => {
                const fallback = document.createElement("div");
                fallback.className = "mmun-qr-avatar";
                fallback.textContent = from.charAt(0).toUpperCase() || "?";
                avatarNode.replaceWith(fallback);
            };
        } else {
            avatarNode = document.createElement("div");
            avatarNode.className = "mmun-qr-avatar";
            avatarNode.textContent = from.charAt(0).toUpperCase() || "?";
        }

        const meta = document.createElement("div");
        meta.className = "mmun-qr-meta";
        const nameRow = document.createElement("div");
        nameRow.className = "mmun-qr-name-row";
        const nameEl = document.createElement("span");
        nameEl.className = "mmun-qr-name";
        nameEl.textContent = from;
        const tagEl = document.createElement("span");
        tagEl.className = "mmun-qr-tag";
        tagEl.textContent = "New message";
        nameRow.appendChild(nameEl);
        nameRow.appendChild(tagEl);

        const textEl = document.createElement("div");
        textEl.className = "mmun-qr-text";
        textEl.textContent = formatPreview(msg);

        meta.appendChild(nameRow);
        meta.appendChild(textEl);
        avatarBtn.appendChild(avatarNode);
        avatarBtn.appendChild(meta);

        const closeBtn = document.createElement("button");
        closeBtn.type = "button";
        closeBtn.className = "mmun-qr-close";
        closeBtn.setAttribute("aria-label", "Dismiss message");
        closeBtn.textContent = "×";
        closeBtn.addEventListener("click", () => dismissPopup("up"));

        top.appendChild(avatarBtn);
        top.appendChild(closeBtn);

        const form = document.createElement("form");
        form.className = "mmun-qr-form";
        const input = document.createElement("input");
        input.type = "text";
        input.className = "mmun-qr-input";
        input.maxLength = 2000;
        input.autocomplete = "off";
        input.placeholder = `Reply to ${from}...`;

        const sendBtn = document.createElement("button");
        sendBtn.type = "submit";
        sendBtn.className = "mmun-qr-send";
        sendBtn.textContent = "Send";

        form.appendChild(input);
        form.appendChild(sendBtn);

        const statusLine = document.createElement("div");
        statusLine.className = "mmun-qr-status";

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const replyText = input.value.trim();
            if (!replyText || sendBtn.disabled) return;
            pauseHideTimer();
            sendBtn.disabled = true;
            sendBtn.textContent = "...";
            statusLine.classList.remove("is-err");
            statusLine.textContent = "";
            try {
                const res = await fetch("/api/messages/quick-reply", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        to: from,
                        text: replyText,
                        replyTo: msg?._id
                            ? {
                                  messageId: String(msg._id),
                                  from,
                                  text: formatPreview(msg),
                                  type: msg?.msgType || msg?.type || "text",
                              }
                            : undefined,
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok || !data.success) {
                    throw new Error(data.message || "Could not send reply");
                }
                statusLine.textContent = "Sent";
                input.value = "";
                sendBtn.textContent = "Sent";
                setTimeout(() => dismissPopup("up"), 650);
            } catch (err) {
                sendBtn.disabled = false;
                sendBtn.textContent = "Send";
                statusLine.classList.add("is-err");
                statusLine.textContent = err.message || "Reply failed";
            }
        });

        input.addEventListener("focus", pauseHideTimer);
        input.addEventListener("input", () => {
            if (input.value.trim().length > 0) pauseHideTimer();
        });
        input.addEventListener("blur", () => resumeHideTimer(input));

        el.addEventListener("mouseenter", pauseHideTimer);
        el.addEventListener("mouseleave", () => resumeHideTimer(input));

        // Swipe away (left / right / up)
        let startX = 0;
        let startY = 0;
        let dragging = false;
        let dx = 0;
        let dy = 0;

        el.addEventListener("touchstart", (e) => {
            if (!e.touches || !e.touches.length) return;
            if (e.target === input || e.target === sendBtn || e.target === closeBtn) return;
            startX = e.touches[0].clientX;
            startY = e.touches[0].clientY;
            dx = 0;
            dy = 0;
            dragging = true;
            pauseHideTimer();
            el.classList.add("is-dragging");
        }, { passive: true });

        el.addEventListener("touchmove", (e) => {
            if (!dragging || !e.touches || !e.touches.length) return;
            dx = e.touches[0].clientX - startX;
            dy = e.touches[0].clientY - startY;
            const moveY = Math.min(0, dy);
            const dist = Math.max(Math.abs(dx), Math.abs(moveY));
            el.style.transform = `translate(calc(-50% + ${dx}px), ${moveY}px)`;
            el.style.opacity = String(Math.max(0.2, 1 - dist / 220));
        }, { passive: true });

        el.addEventListener("touchend", () => {
            if (!dragging) return;
            dragging = false;
            el.classList.remove("is-dragging");
            if (Math.abs(dx) > 75) {
                dismissPopup(dx < 0 ? "left" : "right");
            } else if (dy < -42) {
                dismissPopup("up");
            } else {
                el.style.transform = "";
                el.style.opacity = "";
                resumeHideTimer(input);
            }
        });

        const track = document.createElement("div");
        track.className = "mmun-qr-track";
        const fill = document.createElement("div");
        fill.className = "mmun-qr-fill";
        track.appendChild(fill);

        body.appendChild(top);
        body.appendChild(form);
        body.appendChild(statusLine);
        el.appendChild(body);
        el.appendChild(track);
        document.body.appendChild(el);

        popupEl = el;
        progressFillEl = fill;

        requestAnimationFrame(() => {
            if (popupEl === el) {
                el.classList.add("is-open");
                startHideTimer(DURATION_MS);
            }
        });
    }

    const MMUN_CALL_ICE_CONFIG = {
        iceServers: [
            { urls: "stun:stun.relay.metered.ca:80" },
            {
                urls: "turn:global.relay.metered.ca:80",
                username: "ed8ade22a5f3311aa8b5224c",
                credential: "ryeeze5nrrlbGFt0",
            },
            {
                urls: "turn:global.relay.metered.ca:80?transport=tcp",
                username: "ed8ade22a5f3311aa8b5224c",
                credential: "ryeeze5nrrlbGFt0",
            },
            {
                urls: "turn:global.relay.metered.ca:443",
                username: "ed8ade22a5f3311aa8b5224c",
                credential: "ryeeze5nrrlbGFt0",
            },
            {
                urls: "turns:global.relay.metered.ca:443?transport=tcp",
                username: "ed8ade22a5f3311aa8b5224c",
                credential: "ryeeze5nrrlbGFt0",
            },
        ],
    };

    const CALL_ICONS = {
        phone: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.89.33 1.76.62 2.6a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.48-1.19a2 2 0 0 1 2.11-.45c.84.29 1.71.5 2.6.62A2 2 0 0 1 22 16.92z"/></svg>',
        hangup: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.68 13.31a16 16 0 0 0 3.41 2.6l1.27-1.27a2 2 0 0 1 2.11-.45c.84.29 1.71.5 2.6.62a2 2 0 0 1 1.72 2v3a2 2 0 0 1-2.18 2A19.79 19.79 0 0 1 3 5.18 2 2 0 0 1 5 3h3a2 2 0 0 1 2 1.72c.12.89.33 1.76.62 2.6a2 2 0 0 1-.45 2.11z"/><line x1="23" y1="1" x2="1" y2="23"/></svg>',
        msg: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
        mic: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>',
        micOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/><path d="M15 9.34V4a3 3 0 0 0-5.94-.6"/><path d="M17 16.95A7 7 0 0 1 5 12v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>',
        cam: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2" ry="2"/></svg>',
        camOff: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="1" y1="1" x2="23" y2="23"/><path d="M16 16v1a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2m5.66 0H14a2 2 0 0 1 2 2v3.34l1 1L23 7v10"/></svg>',
        expand: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    };

    let callState = null;

    function isDedicatedCallPage() {
        const p = String(window.location.pathname || "").toLowerCase();
        return (
            Boolean(window.__mmunCallsHandledByPage) ||
            p === "/chats" ||
            p.startsWith("/chats/") ||
            p === "/chatspage" ||
            p.startsWith("/chatspage/") ||
            p === "/groupchats" ||
            p.startsWith("/groupchats/")
        );
    }

    function formatCallDuration(sec) {
        const m = Math.floor(sec / 60);
        const s = sec % 60;
        return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }

    function teardownCallPopup(emitLeave = false, reasonText = "") {
        const st = callState;
        if (!st) return;
        callState = null;

        if (st.timerId) {
            clearInterval(st.timerId);
            st.timerId = null;
        }
        if (emitLeave && st.socket && st.room) {
            try {
                st.socket.emit("user-left", { room: st.room });
            } catch {}
        }
        if (st.localStream) {
            st.localStream.getTracks().forEach((t) => {
                try { t.stop(); } catch {}
            });
        }
        if (st.pc) {
            try { st.pc.close(); } catch {}
        }
        if (st.audioEl && st.audioEl.parentNode) {
            try { st.audioEl.srcObject = null; } catch {}
            st.audioEl.remove();
        }
        if (st.el) {
            if (reasonText && st.subEl) {
                st.subEl.textContent = reasonText;
                st.subEl.classList.remove("is-err");
                setTimeout(() => {
                    st.el.classList.remove("is-open");
                    setTimeout(() => st.el.remove(), 240);
                }, 700);
            } else {
                st.el.classList.remove("is-open");
                setTimeout(() => {
                    if (st.el.parentNode) st.el.remove();
                }, 240);
            }
        }
    }

    function showIncomingCallPopup(sock, payload) {
        if (isDedicatedCallPage()) return;
        const from = String(payload?.from || "").trim();
        const incomingRoom = String(payload?.room || "").trim();
        const offer = payload?.offer;
        if (!from || !incomingRoom || !offer) return;
        if (from.toLowerCase() === selfUser.toLowerCase()) return;
        if (payload?.isRenegotiation) return;

        // If already on this call, ignore duplicate offer
        if (callState && callState.room === incomingRoom) {
            if (Array.isArray(payload.candidates)) {
                payload.candidates.forEach((c) => {
                    if (callState.pc && callState.remoteDescSet) {
                        callState.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
                    } else {
                        callState.pendingCandidates.push(c);
                    }
                });
            }
            return;
        }
        // If another call is active, don't clobber it
        if (callState && callState.phase === "active") return;

        teardownCallPopup(false);
        injectStylesOnce();

        const mediaType = payload?.mediaType === "video" ? "video" : "audio";
        const safeAvatar = sanitizeAvatar(payload?.callerAvatar);
        const st = {
            socket: sock,
            room: incomingRoom,
            caller: from,
            mediaType,
            offer,
            phase: "ringing",
            pc: null,
            localStream: null,
            remoteStream: null,
            remoteDescSet: false,
            pendingCandidates: Array.isArray(payload?.candidates) ? [...payload.candidates] : [],
            muted: false,
            camOff: false,
            seconds: 0,
            timerId: null,
            audioEl: null,
            el: null,
            subEl: null,
        };
        callState = st;

        try {
            sock.emit("call-ringing", { room: incomingRoom });
        } catch {}

        const el = document.createElement("div");
        el.className = "mmun-call-popup";
        el.setAttribute("role", "dialog");
        el.setAttribute("aria-label", `Incoming ${mediaType} call from ${from}`);

        const body = document.createElement("div");
        body.className = "mmun-call-body";

        const videoStage = document.createElement("div");
        videoStage.className = "mmun-call-video-stage";
        const remoteVideo = document.createElement("video");
        remoteVideo.className = "mmun-call-remote-video";
        remoteVideo.autoplay = true;
        remoteVideo.playsInline = true;
        const localVideo = document.createElement("video");
        localVideo.className = "mmun-call-local-video";
        localVideo.autoplay = true;
        localVideo.muted = true;
        localVideo.playsInline = true;
        videoStage.appendChild(remoteVideo);
        videoStage.appendChild(localVideo);

        const top = document.createElement("div");
        top.className = "mmun-call-top";

        let avatarNode;
        if (safeAvatar) {
            avatarNode = document.createElement("img");
            avatarNode.className = "mmun-call-avatar";
            avatarNode.src = safeAvatar;
            avatarNode.alt = from;
            avatarNode.onerror = () => {
                const fallback = document.createElement("div");
                fallback.className = "mmun-call-avatar";
                fallback.textContent = from.charAt(0).toUpperCase() || "?";
                avatarNode.replaceWith(fallback);
            };
        } else {
            avatarNode = document.createElement("div");
            avatarNode.className = "mmun-call-avatar";
            avatarNode.textContent = from.charAt(0).toUpperCase() || "?";
        }

        const meta = document.createElement("div");
        meta.className = "mmun-call-meta";
        const nameEl = document.createElement("div");
        nameEl.className = "mmun-call-name";
        nameEl.textContent = from;
        const subEl = document.createElement("div");
        subEl.className = "mmun-call-sub";
        subEl.textContent = `Incoming ${mediaType === "video" ? "video" : "voice"} call`;
        meta.appendChild(nameEl);
        meta.appendChild(subEl);

        const actions = document.createElement("div");
        actions.className = "mmun-call-actions";

        const replyForm = document.createElement("form");
        replyForm.className = "mmun-call-reply-form";
        const replyInput = document.createElement("input");
        replyInput.type = "text";
        replyInput.className = "mmun-qr-input";
        replyInput.maxLength = 500;
        replyInput.placeholder = `Reply & decline ${from}...`;
        const replySendBtn = document.createElement("button");
        replySendBtn.type = "submit";
        replySendBtn.className = "mmun-qr-send";
        replySendBtn.textContent = "Send";
        replyForm.appendChild(replyInput);
        replyForm.appendChild(replySendBtn);

        const declineCurrentCall = () => {
            try { sock.emit("call-declined", { room: incomingRoom }); } catch {}
            fetch(`/call/decline/${encodeURIComponent(incomingRoom)}`, {
                method: "POST",
                credentials: "same-origin",
                headers: { Accept: "application/json" },
            }).catch(() => {});
        };

        const renderActiveControls = () => {
            actions.innerHTML = "";
            const micBtn = document.createElement("button");
            micBtn.type = "button";
            micBtn.className = "mmun-call-btn is-util";
            micBtn.title = "Mute microphone";
            micBtn.innerHTML = CALL_ICONS.mic;
            micBtn.addEventListener("click", () => {
                if (!callState || !callState.localStream) return;
                callState.muted = !callState.muted;
                callState.localStream.getAudioTracks().forEach((t) => { t.enabled = !callState.muted; });
                micBtn.classList.toggle("is-off", callState.muted);
                micBtn.innerHTML = callState.muted ? CALL_ICONS.micOff : CALL_ICONS.mic;
            });
            actions.appendChild(micBtn);

            if (mediaType === "video") {
                const camBtn = document.createElement("button");
                camBtn.type = "button";
                camBtn.className = "mmun-call-btn is-util";
                camBtn.title = "Toggle camera";
                camBtn.innerHTML = CALL_ICONS.cam;
                camBtn.addEventListener("click", () => {
                    if (!callState || !callState.localStream) return;
                    callState.camOff = !callState.camOff;
                    callState.localStream.getVideoTracks().forEach((t) => { t.enabled = !callState.camOff; });
                    camBtn.classList.toggle("is-off", callState.camOff);
                    camBtn.innerHTML = callState.camOff ? CALL_ICONS.camOff : CALL_ICONS.cam;
                });
                actions.appendChild(camBtn);
            }

            const openChatBtn = document.createElement("button");
            openChatBtn.type = "button";
            openChatBtn.className = "mmun-call-btn is-util";
            openChatBtn.title = "Open chat";
            openChatBtn.innerHTML = CALL_ICONS.expand;
            openChatBtn.addEventListener("click", () => {
                window.location.href = `/chats?user=${encodeURIComponent(from)}`;
            });
            actions.appendChild(openChatBtn);

            const hangupBtn = document.createElement("button");
            hangupBtn.type = "button";
            hangupBtn.className = "mmun-call-btn is-decline";
            hangupBtn.title = "End call";
            hangupBtn.innerHTML = CALL_ICONS.hangup;
            hangupBtn.addEventListener("click", () => teardownCallPopup(true, "Call ended"));
            actions.appendChild(hangupBtn);
        };

        const msgBtn = document.createElement("button");
        msgBtn.type = "button";
        msgBtn.className = "mmun-call-btn is-util";
        msgBtn.title = "Decline with quick message";
        msgBtn.innerHTML = CALL_ICONS.msg;
        msgBtn.addEventListener("click", () => {
            replyForm.classList.toggle("is-visible");
            if (replyForm.classList.contains("is-visible")) {
                replyInput.focus();
            }
        });

        const declineBtn = document.createElement("button");
        declineBtn.type = "button";
        declineBtn.className = "mmun-call-btn is-decline";
        declineBtn.title = "Decline call";
        declineBtn.innerHTML = CALL_ICONS.hangup;
        declineBtn.addEventListener("click", () => {
            declineCurrentCall();
            teardownCallPopup(false, "Call declined");
        });

        const acceptBtn = document.createElement("button");
        acceptBtn.type = "button";
        acceptBtn.className = "mmun-call-btn is-accept";
        acceptBtn.title = "Answer call";
        acceptBtn.innerHTML = CALL_ICONS.phone;
        acceptBtn.addEventListener("click", async () => {
            if (!callState || callState.room !== incomingRoom || callState.phase !== "ringing") return;
            callState.phase = "connecting";
            acceptBtn.disabled = true;
            declineBtn.disabled = true;
            msgBtn.disabled = true;
            replyForm.classList.remove("is-visible");
            subEl.classList.remove("is-err");
            subEl.textContent = "Connecting...";

            try {
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    throw new Error("Microphone unavailable on this browser");
                }
                const stream = await navigator.mediaDevices.getUserMedia({
                    audio: true,
                    video: mediaType === "video",
                });
                if (!callState || callState.room !== incomingRoom) {
                    stream.getTracks().forEach((t) => t.stop());
                    return;
                }
                callState.localStream = stream;

                const peer = new RTCPeerConnection(MMUN_CALL_ICE_CONFIG);
                callState.pc = peer;

                const remoteStream = new MediaStream();
                callState.remoteStream = remoteStream;

                if (mediaType === "video") {
                    videoStage.classList.add("is-visible");
                    localVideo.srcObject = stream;
                    remoteVideo.srcObject = remoteStream;
                } else {
                    const audioEl = document.createElement("audio");
                    audioEl.autoplay = true;
                    audioEl.playsInline = true;
                    audioEl.srcObject = remoteStream;
                    document.body.appendChild(audioEl);
                    callState.audioEl = audioEl;
                }

                stream.getTracks().forEach((track) => peer.addTrack(track, stream));

                peer.ontrack = (ev) => {
                    if (ev.streams && ev.streams[0]) {
                        ev.streams[0].getTracks().forEach((t) => remoteStream.addTrack(t));
                    } else if (ev.track) {
                        remoteStream.addTrack(ev.track);
                    }
                    if (mediaType === "video") {
                        remoteVideo.play().catch(() => {});
                    } else if (callState?.audioEl) {
                        callState.audioEl.play().catch(() => {});
                    }
                };

                peer.onicecandidate = (ev) => {
                    if (ev.candidate && callState && callState.room === incomingRoom) {
                        sock.emit("ice-candidate", { room: incomingRoom, candidate: ev.candidate });
                    }
                };

                peer.onconnectionstatechange = () => {
                    if (!callState || callState.room !== incomingRoom) return;
                    const s = peer.connectionState;
                    if (s === "connected") {
                        if (!callState.timerId) {
                            subEl.textContent = formatCallDuration(callState.seconds);
                            callState.timerId = setInterval(() => {
                                if (!callState || callState.room !== incomingRoom) return;
                                callState.seconds += 1;
                                subEl.textContent = formatCallDuration(callState.seconds);
                            }, 1000);
                        }
                    } else if (s === "failed" || s === "disconnected" || s === "closed") {
                        teardownCallPopup(false, "Call ended");
                    }
                };

                await peer.setRemoteDescription(new RTCSessionDescription(offer));
                callState.remoteDescSet = true;
                while (callState.pendingCandidates.length) {
                    const cand = callState.pendingCandidates.shift();
                    peer.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }

                const answer = await peer.createAnswer();
                await peer.setLocalDescription(answer);
                sock.emit("video-answer", { room: incomingRoom, answer, mediaType });

                callState.phase = "active";
                el.classList.add("is-active");
                subEl.textContent = "Connected · 00:00";
                renderActiveControls();
            } catch (err) {
                subEl.classList.add("is-err");
                subEl.textContent = err && err.message ? err.message : "Could not connect call";
                acceptBtn.disabled = false;
                declineBtn.disabled = false;
                msgBtn.disabled = false;
                if (callState && callState.room === incomingRoom) {
                    callState.phase = "ringing";
                }
            }
        });

        replyForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const text = replyInput.value.trim();
            if (!text || replySendBtn.disabled) return;
            replySendBtn.disabled = true;
            declineCurrentCall();
            try {
                await fetch("/api/messages/quick-reply", {
                    method: "POST",
                    credentials: "same-origin",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ to: from, text }),
                });
                teardownCallPopup(false, "Reply sent");
            } catch {
                replySendBtn.disabled = false;
                subEl.classList.add("is-err");
                subEl.textContent = "Could not send reply";
            }
        });

        actions.appendChild(msgBtn);
        actions.appendChild(declineBtn);
        actions.appendChild(acceptBtn);

        top.appendChild(avatarNode);
        top.appendChild(meta);
        top.appendChild(actions);

        body.appendChild(videoStage);
        body.appendChild(top);
        body.appendChild(replyForm);
        el.appendChild(body);
        document.body.appendChild(el);

        st.el = el;
        st.subEl = subEl;
        requestAnimationFrame(() => el.classList.add("is-open"));
    }

    function attachToSocket(sock) {
        if (!sock || attachedSockets.has(sock)) return;
        attachedSockets.add(sock);
        sock.on("message-alert", (payload) => {
            showQuickReplyPopup(payload);
        });
        sock.on("video-offer", (payload) => {
            showIncomingCallPopup(sock, payload);
        });
        sock.on("ice-candidate", ({ candidate, room: candRoom } = {}) => {
            if (!callState || !candidate) return;
            if (candRoom && callState.room !== String(candRoom).trim()) return;
            if (callState.pc && callState.remoteDescSet) {
                callState.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
            } else {
                callState.pendingCandidates.push(candidate);
            }
        });
        sock.on("call-declined", ({ room: r } = {}) => {
            if (callState && (!r || callState.room === String(r).trim())) {
                teardownCallPopup(false, "Call declined");
            }
        });
        sock.on("call-cancelled", ({ room: r } = {}) => {
            if (callState && (!r || callState.room === String(r).trim())) {
                teardownCallPopup(false, "Caller hung up");
            }
        });
        sock.on("call-answered-elsewhere", ({ room: r } = {}) => {
            if (callState && (!r || callState.room === String(r).trim()) && callState.phase === "ringing") {
                teardownCallPopup(false, "Answered on another device");
            }
        });
        sock.on("user-left", ({ room: r } = {}) => {
            if (callState && (!r || callState.room === String(r).trim())) {
                teardownCallPopup(false, "Call ended");
            }
        });
    }

    function connectOwnSocket() {
        if (window.__mmunSharedSocket) {
            attachToSocket(window.__mmunSharedSocket);
            return;
        }
        if (document.visibilityState === "hidden") return;
        if (ownSocket) {
            if (!ownSocket.connected) ownSocket.connect();
            return;
        }
        if (typeof window.io !== "function") {
            if (loadingSocketScript) return;
            loadingSocketScript = true;
            const s = document.createElement("script");
            s.src = "/socket.io/socket.io.js";
            s.async = true;
            s.onload = () => {
                loadingSocketScript = false;
                if (window.__mmunSharedSocket) {
                    attachToSocket(window.__mmunSharedSocket);
                    return;
                }
                if (document.visibilityState === "visible" && typeof window.io === "function") {
                    ownSocket = window.io({
                        transports: ["websocket", "polling"],
                        reconnectionDelay: 5000,
                        reconnectionAttempts: 5,
                    });
                    window.__mmunSharedSocket = ownSocket;
                    ownSocket.on("connect", () => ownSocket.emit("register", selfUser));
                    attachToSocket(ownSocket);
                }
            };
            s.onerror = () => {
                loadingSocketScript = false;
            };
            document.head.appendChild(s);
            return;
        }
        ownSocket = window.io({
            transports: ["websocket", "polling"],
            reconnectionDelay: 5000,
            reconnectionAttempts: 5,
        });
        window.__mmunSharedSocket = ownSocket;
        ownSocket.on("connect", () => ownSocket.emit("register", selfUser));
        attachToSocket(ownSocket);
    }

    function initConnection() {
        if (window.__mmunSharedSocket) {
            attachToSocket(window.__mmunSharedSocket);
            return;
        }
        // Small defer so page-level scripts (chats.js, chatspage.js, notics.js) register their shared socket first
        setTimeout(connectOwnSocket, 600);
    }

    // Disconnect idle lazy socket when tab goes hidden so server stays light
    document.addEventListener("visibilitychange", () => {
        if (!ownSocket) {
            if (document.visibilityState === "visible" && !window.__mmunSharedSocket) {
                connectOwnSocket();
            }
            return;
        }
        if (document.visibilityState === "hidden") {
            if (ownSocket.connected) ownSocket.disconnect();
        } else if (!ownSocket.connected) {
            ownSocket.connect();
        }
    });
    window.addEventListener("pagehide", () => {
        teardownCallPopup(true);
        if (ownSocket && ownSocket.connected) ownSocket.disconnect();
    });

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", initConnection);
    } else {
        initConnection();
    }
})();