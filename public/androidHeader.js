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