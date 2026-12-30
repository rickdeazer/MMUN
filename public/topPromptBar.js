(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.AndroidInterface) return;

  try {
    if (window.top !== window.self) return;
  } catch {
    return;
  }

  window.__mmunTopPromptBarActive = true;

  var BAR_ID = "mmunTopPromptBar";
  var STYLE_ID = "mmunTopPromptBarStyle";
  var DISMISS_KEY = "mmun_top_prompt_dismiss_until_v1";
  var DISMISS_TTL_MS = 7 * 24 * 60 * 60 * 1000;
  var deferredPrompt = null;
  var appInstalledFired = false;
  var installHint = "";
  var notifHint = "";
  var notifBusy = false;

  function isSnoozed() {
    try {
      var until = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return until > Date.now();
    } catch {
      return false;
    }
  }

  function snoozeBar() {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now() + DISMISS_TTL_MS));
    } catch {
      // ignore
    }
    var existing = document.getElementById(BAR_ID);
    if (existing) existing.remove();
    setBarHeightVar(null);
  }

  function isIOS() {
    var ua = navigator.userAgent || "";
    return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    if (appInstalledFired) return true;
    try {
      if (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) return true;
    } catch {
      // ignore
    }
    return window.navigator.standalone === true;
  }

  function isNotifSupported() {
    return typeof Notification !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
  }

  function getNotifPermission() {
    if (typeof Notification === "undefined") return "unsupported";
    return Notification.permission || "default";
  }

  function isPublicAuthPage() {
    var p = String(window.location.pathname || "").toLowerCase();
    return p === "/login" || p === "/signup" || p === "/logout" || p === "/privacypolicy" || p === "/about";
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    var style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent =
      "#" + BAR_ID + "{" +
      "position:fixed;top:0;left:0;right:0;width:100%;max-width:100vw;z-index:2147482500;" +
      "box-sizing:border-box;display:flex;flex-direction:column;" +
      "background:#0f172a;color:#f8fafc;" +
      "font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;" +
      "border-bottom:1px solid rgba(148,163,184,0.22);" +
      "box-shadow:0 2px 10px rgba(2,6,23,0.28);" +
      "}" +
      "#" + BAR_ID + " *,#" + BAR_ID + " *::before,#" + BAR_ID + " *::after{box-sizing:border-box;}" +
      "#" + BAR_ID + " .mtpb-line{" +
      "display:flex;align-items:center;justify-content:center;gap:8px;flex-wrap:wrap;" +
      "min-height:28px;padding:4px 12px;font-size:11.5px;line-height:1.25;" +
      "color:#e2e8f0;text-align:center;" +
      "}" +
      "#" + BAR_ID + " .mtpb-line + .mtpb-line{" +
      "border-top:1px solid rgba(148,163,184,0.16);" +
      "}" +
      "#" + BAR_ID + " .mtpb-line--install{" +
      "background:linear-gradient(90deg,rgba(15,23,42,1) 0%,rgba(16,185,129,0.14) 50%,rgba(15,23,42,1) 100%);" +
      "}" +
      "#" + BAR_ID + " .mtpb-line--notif{" +
      "background:linear-gradient(90deg,rgba(15,23,42,1) 0%,rgba(59,130,246,0.16) 50%,rgba(15,23,42,1) 100%);" +
      "}" +
      "@media (min-width:760px){" +
      "#" + BAR_ID + "{flex-direction:row;}" +
      "#" + BAR_ID + " .mtpb-line{flex:1 1 0;min-height:30px;padding:4px 14px;}" +
      "#" + BAR_ID + " .mtpb-line + .mtpb-line{border-top:none;border-left:1px solid rgba(148,163,184,0.2);}" +
      "}" +
      "#" + BAR_ID + " .mtpb-text{font-weight:500;letter-spacing:0.01em;}" +
      "#" + BAR_ID + " .mtpb-hint{font-size:11px;color:#cbd5e1;}" +
      "#" + BAR_ID + " .mtpb-btn{" +
      "appearance:none;border:none;border-radius:6px;padding:3px 10px;min-height:22px;" +
      "font-size:11px;font-weight:700;line-height:1.2;cursor:pointer;white-space:nowrap;" +
      "transition:opacity 0.15s ease,transform 0.12s ease;" +
      "}" +
      "#" + BAR_ID + " .mtpb-btn:active{transform:scale(0.97);}" +
      "#" + BAR_ID + " .mtpb-btn:disabled{opacity:0.65;cursor:wait;}" +
      "#" + BAR_ID + " .mtpb-btn--install{background:#10b981;color:#052e16;}" +
      "#" + BAR_ID + " .mtpb-btn--notif{background:#38bdf8;color:#082f49;}" +
      "#" + BAR_ID + " .mtpb-dismiss{" +
      "position:absolute;top:50%;right:6px;transform:translateY(-50%);" +
      "appearance:none;border:none;background:transparent;color:#94a3b8;" +
      "font-size:14px;line-height:1;width:22px;height:22px;border-radius:4px;" +
      "cursor:pointer;display:flex;align-items:center;justify-content:center;padding:0;" +
      "}" +
      "#" + BAR_ID + " .mtpb-dismiss:hover{color:#f8fafc;background:rgba(148,163,184,0.18);}" +
      "#" + BAR_ID + " .mtpb-line:last-of-type{padding-right:32px;}" +
      "@media (max-width:480px){" +
      "#" + BAR_ID + " .mtpb-line{font-size:11px;padding:4px 28px 4px 8px;gap:6px;}" +
      "}";
    (document.head || document.documentElement).appendChild(style);
  }

  function loadWebPushClient() {
    return new Promise(function (resolve) {
      if (window.MMUNWebPush && typeof window.MMUNWebPush.syncIfGranted === "function") {
        resolve(window.MMUNWebPush);
        return;
      }
      var existing = document.querySelector('script[src*="/dist/webPushClient.js"]');
      if (existing) {
        var checks = 0;
        var timer = setInterval(function () {
          checks += 1;
          if (window.MMUNWebPush || checks > 40) {
            clearInterval(timer);
            resolve(window.MMUNWebPush || null);
          }
        }, 100);
        return;
      }
      var script = document.createElement("script");
      script.src = "/dist/webPushClient.js?v=20261229a";
      script.async = true;
      script.onload = function () {
        resolve(window.MMUNWebPush || null);
      };
      script.onerror = function () {
        resolve(null);
      };
      document.head.appendChild(script);
    });
  }

  function setBarHeightVar(bar) {
    try {
      var h = bar && bar.isConnected ? Math.ceil(bar.getBoundingClientRect().height) : 0;
      document.documentElement.style.setProperty("--mmun-top-bar-h", h + "px");
    } catch {
      // ignore
    }
  }

  async function handleInstallClick() {
    installHint = "";
    if (deferredPrompt) {
      var promptEvent = deferredPrompt;
      deferredPrompt = null;
      try {
        promptEvent.prompt();
        var choice = await promptEvent.userChoice;
        if (choice && choice.outcome === "accepted") {
          appInstalledFired = true;
          render();
          return;
        }
      } catch {
        // fall through to manual hint
      }
    }

    var loginInstallBtn = document.getElementById("installBtn");
    if (window.location.pathname === "/login" && loginInstallBtn && loginInstallBtn.offsetParent !== null) {
      loginInstallBtn.click();
      return;
    }

    if (isIOS()) {
      installHint = "Tap Safari Share → Add to Home Screen.";
    } else {
      installHint = "Open browser menu → Install app / Add to Home Screen.";
    }
    render();
  }

  async function handleEnableNotifClick() {
    if (notifBusy) return;
    notifHint = "";

    if (isIOS() && !isStandalone()) {
      notifHint = "Install MMUN to your Home Screen first to enable notifications.";
      render();
      return;
    }

    var perm = getNotifPermission();
    if (perm === "denied") {
      notifHint = "Blocked in browser settings — allow notifications for this site.";
      render();
      return;
    }

    notifBusy = true;
    render();

    try {
      if (window.MMUNWebPush && typeof window.MMUNWebPush.enablePush === "function" && !isPublicAuthPage()) {
        var res = await window.MMUNWebPush.enablePush();
        if (res && !res.ok && res.message && getNotifPermission() !== "granted") {
          notifHint = res.message;
        }
      } else {
        var nextPerm = perm === "default" ? await Notification.requestPermission() : perm;
        if (nextPerm === "granted" && !isPublicAuthPage()) {
          var wp = await loadWebPushClient();
          if (wp && typeof wp.syncIfGranted === "function") {
            await wp.syncIfGranted();
          }
        } else if (nextPerm === "denied") {
          notifHint = "Blocked in browser settings — allow notifications for this site.";
        }
      }
    } catch {
      notifHint = "Could not enable notifications right now.";
    } finally {
      notifBusy = false;
      window.dispatchEvent(new CustomEvent("mmun:webpush-updated"));
      render();
    }
  }

  function buildLine(kind, text, buttonLabel, onClick, hint) {
    var row = document.createElement("div");
    row.className = "mtpb-line mtpb-line--" + kind;

    var span = document.createElement("span");
    span.className = "mtpb-text";
    span.textContent = text;
    row.appendChild(span);

    if (buttonLabel) {
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "mtpb-btn mtpb-btn--" + kind;
      btn.textContent = buttonLabel;
      btn.disabled = kind === "notif" && notifBusy;
      btn.addEventListener("click", onClick);
      row.appendChild(btn);
    }

    if (hint) {
      var hintEl = document.createElement("span");
      hintEl.className = "mtpb-hint";
      hintEl.textContent = hint;
      row.appendChild(hintEl);
    }

    return row;
  }

  function render() {
    if (!document.body) return;

    var showInstall = !isStandalone();
    var notifSupported = isNotifSupported();
    var notifPerm = getNotifPermission();
    var showNotif = notifSupported && notifPerm !== "granted";

    var existing = document.getElementById(BAR_ID);
    if ((!showInstall && !showNotif) || isSnoozed()) {
      if (existing) existing.remove();
      setBarHeightVar(null);
      return;
    }

    injectStyles();

    var bar = existing || document.createElement("div");
    bar.id = BAR_ID;
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "App install and notification status");
    bar.textContent = "";

    if (showInstall) {
      bar.appendChild(
        buildLine(
          "install",
          "Install the MMUN application for faster access.",
          "Install",
          handleInstallClick,
          installHint
        )
      );
    }

    if (showNotif) {
      if (notifPerm === "denied") {
        bar.appendChild(
          buildLine(
            "notif",
            "Notifications are blocked — enable them in your browser site settings.",
            "",
            null,
            ""
          )
        );
      } else {
        bar.appendChild(
          buildLine(
            "notif",
            "Enable notifications to stay updated.",
            notifBusy ? "Enabling..." : "Enable",
            handleEnableNotifClick,
            notifHint
          )
        );
      }
    }

    var dismissBtn = document.createElement("button");
    dismissBtn.type = "button";
    dismissBtn.className = "mtpb-dismiss";
    dismissBtn.setAttribute("aria-label", "Dismiss banner for 7 days");
    dismissBtn.textContent = "×";
    dismissBtn.addEventListener("click", snoozeBar);
    bar.appendChild(dismissBtn);

    if (!existing) {
      document.body.insertBefore(bar, document.body.firstChild);
    }
    setBarHeightVar(bar);
  }

  window.addEventListener("beforeinstallprompt", function (e) {
    e.preventDefault();
    deferredPrompt = e;
    installHint = "";
    render();
  });

  window.addEventListener("appinstalled", function () {
    appInstalledFired = true;
    deferredPrompt = null;
    installHint = "";
    render();
  });

  window.addEventListener("mmun:webpush-updated", render);
  window.addEventListener("resize", function () {
    setBarHeightVar(document.getElementById(BAR_ID));
  });
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) render();
  });

  try {
    var mq = window.matchMedia && window.matchMedia("(display-mode: standalone)");
    if (mq) {
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", render);
      } else if (typeof mq.addListener === "function") {
        mq.addListener(render);
      }
    }
  } catch {
    // ignore
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", render);
  } else {
    render();
  }
})();
