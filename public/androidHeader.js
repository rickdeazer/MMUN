/**
 * -----------Updates the Android App's header and status bar color------------.
 * @param {string} hexColor - The color in hex format (e.g., "#3302FFEA")
 * @param {number} [timing] - Optional transition duration in milliseconds (default: 800)
 */
function setAndroidHeaderColor(hexColor, timing = 800) {
    if (typeof hexColor !== "string") return;

    const isValidHex = /^#([0-9A-F]{6}|[0-9A-F]{8})$/i.test(hexColor);
    if (!isValidHex) return;

    if (
        window.AndroidInterface &&
        typeof window.AndroidInterface.updateHeaderColor === "function"
    ) {
        try {
            if (typeof timing === "number") {
                window.AndroidInterface.updateHeaderColor(hexColor, timing);
            } else {
                window.AndroidInterface.updateHeaderColor(hexColor);
            }
        } catch (e) {
            console.error(e);
        }
    }
}

(function initHtmlShellCache() {
    if (!("serviceWorker" in navigator)) return;

    const HTML_CACHE = "mmun-ejs-html-v1";
    const CORE_HEADER_PAGES = ["/home", "/chats", "/interests", "/notics", "/jobs"];
    const path = window.location.pathname;
    if (path === "/login" || path === "/signup" || path === "/logout") return;

    navigator.serviceWorker.addEventListener("message", (event) => {
        if (event.data && event.data.type === "MMUN_SESSION_EXPIRED") {
            window.location.replace("/login");
        }
    });

    async function warmMissingHeaderPages() {
        if (!navigator.serviceWorker.controller) return;
        try {
            const cache = await caches.open(HTML_CACHE);
            for (const pagePath of CORE_HEADER_PAGES) {
                const alreadyCached = await cache.match(pagePath);
                if (!alreadyCached) {
                    await fetch(pagePath, {
                        method: "GET",
                        credentials: "same-origin",
                        headers: {
                            "X-MMUN-Warm-HTML": "1",
                            Accept: "text/html",
                        },
                    }).catch(() => {});
                }
            }
        } catch {
            // ignore cache API errors
        }
    }

    function scheduleWarmup() {
        const run = () => {
            if ("requestIdleCallback" in window) {
                window.requestIdleCallback(() => warmMissingHeaderPages(), { timeout: 2500 });
            } else {
                setTimeout(warmMissingHeaderPages, 800);
            }
        };

        if (navigator.serviceWorker.controller) {
            run();
        } else {
            navigator.serviceWorker.addEventListener("controllerchange", run, { once: true });
        }
    }

    window.addEventListener("load", () => {
        navigator.serviceWorker
            .register("/service-worker.js", { scope: "/" })
            .then(() => navigator.serviceWorker.ready)
            .then(scheduleWarmup)
            .catch(() => {});
    });
})();