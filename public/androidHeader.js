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

(function initUnifiedHeaderNav() {
    if (typeof window === "undefined" || typeof document === "undefined") return;

    function injectNavStyles() {
        if (document.getElementById("mmun-header-nav-styles")) return;
        const style = document.createElement("style");
        style.id = "mmun-header-nav-styles";
        style.textContent = `
            @keyframes mmunNavSpin {
                0% { transform: rotate(0deg); }
                100% { transform: rotate(360deg); }
            }
            @keyframes mmunNavPulse {
                0%, 100% { transform: scale(1); opacity: 1; }
                50% { transform: scale(0.84); opacity: 0.72; }
            }
            @keyframes mmunHeaderSweep {
                0% { transform: translateX(-100%); }
                100% { transform: translateX(260%); }
            }
            #HEADER.is-nav-sweeping {
                overflow: visible;
            }
            #HEADER.is-nav-sweeping::after {
                content: "";
                position: absolute;
                left: 0;
                right: 0;
                bottom: 0;
                height: 2.5px;
                pointer-events: none;
                background: linear-gradient(90deg, transparent 0%, #38bdf8 30%, #4ade80 60%, #f472b6 85%, transparent 100%);
                background-size: 45% 100%;
                animation: mmunHeaderSweep 0.9s cubic-bezier(0.4, 0, 0.2, 1) infinite;
                z-index: 9999;
            }
            .HEADER-BTNS {
                position: relative;
                transition: transform 0.2s ease, box-shadow 0.22s ease, opacity 0.2s ease;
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
                opacity: 0.52;
                pointer-events: none;
            }
            .HEADER-BTNS.is-nav-loading {
                overflow: visible !important;
                pointer-events: none;
                transform: scale(0.93);
                box-shadow: 0 0 14px rgba(56, 189, 248, 0.55) !important;
            }
            .HEADER-BTNS.is-nav-loading::before {
                content: "";
                position: absolute;
                inset: -3.5px;
                border-radius: inherit;
                padding: 2px;
                background: conic-gradient(from 0deg, transparent 0deg, #4ade80 110deg, #38bdf8 230deg, transparent 360deg);
                -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
                -webkit-mask-composite: xor;
                mask-composite: exclude;
                animation: mmunNavSpin 0.72s linear infinite;
                pointer-events: none;
            }
            .HEADER-BTNS.is-nav-loading > * {
                animation: mmunNavPulse 0.75s ease-in-out infinite;
            }
        `;
        document.head.appendChild(style);
    }

    function detectCurrentNavPage() {
        const path = String(window.location.pathname || "").toLowerCase();
        if (path === "/" || path.startsWith("/home")) return "home";
        if (path.startsWith("/chats") || path.startsWith("/groupchats")) return "chats";
        if (path.startsWith("/interests") || path.startsWith("/viewinterests")) return "interests";
        if (path.startsWith("/notics") || path.startsWith("/arenas") || path.startsWith("/nounces")) return "notics";
        if (path.startsWith("/jobs") || path.startsWith("/mabs")) return "jobs";
        if (path.startsWith("/tmt")) return "tmt";
        return "";
    }

    function clearNavLoadingState() {
        const bar = document.getElementById("HEADER-BTNS");
        if (bar) bar.classList.remove("is-nav-busy");
        const header = document.getElementById("HEADER");
        if (header) header.classList.remove("is-nav-sweeping");
        document.querySelectorAll(".HEADER-BTNS.is-nav-loading").forEach((b) => {
            b.classList.remove("is-nav-loading");
        });
    }

    function setupHeaderBar() {
        injectNavStyles();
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
            const activeBtn = scroller.querySelector(".HEADER-BTNS.is-current-nav");
            if (activeBtn && scroller.scrollWidth > scroller.clientWidth + 4) {
                requestAnimationFrame(() => {
                    const targetLeft =
                        activeBtn.offsetLeft -
                        scroller.clientWidth / 2 +
                        activeBtn.clientWidth / 2;
                    scroller.scrollTo({
                        left: Math.max(0, targetLeft),
                        behavior: "smooth",
                    });
                });
            }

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

        const targetPath = safeUrl.split("?")[0].split("#")[0].toLowerCase();
        const currentPath = String(window.location.pathname || "").toLowerCase();
        if (targetPath && targetPath === currentPath && !safeUrl.includes("?")) {
            if (btnEl && btnEl.animate) {
                btnEl.animate(
                    [
                        { transform: "translateY(-1px) scale(1)" },
                        { transform: "translateY(-3px) scale(1.08)" },
                        { transform: "translateY(-1px) scale(1)" },
                    ],
                    { duration: 260, easing: "ease-out" }
                );
            }
            return false;
        }

        const bar = document.getElementById("HEADER-BTNS");
        if (bar) {
            if (bar.classList.contains("is-nav-busy")) return false;
            bar.classList.add("is-nav-busy");
        }
        const header = document.getElementById("HEADER");
        if (header) header.classList.add("is-nav-sweeping");
        if (btnEl && btnEl.classList) btnEl.classList.add("is-nav-loading");

        requestAnimationFrame(() => {
            setTimeout(() => {
                window.location.assign(safeUrl);
            }, 65);
        });
        return false;
    };

    window.addEventListener("pageshow", clearNavLoadingState);

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", setupHeaderBar);
    } else {
        setupHeaderBar();
    }
})();