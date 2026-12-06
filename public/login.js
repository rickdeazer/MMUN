    const cockName = document.getElementById("usernameL")
    const cockSeed = document.getElementById("passwordL")
    const submitBtn = document.getElementById("SUBMIT-BTN");
    const loadA = document.getElementById("loadA");
    const mainForm = document.getElementById("SIGNUP-FORM");
    const header = document.getElementById("HEADER");
    const errorText = document.getElementById("ERROR-TEXT");
    const loadB = document.getElementById("loadB");
    const signupPage = document.getElementById("SIGNUP-PAGE");
    let cockNate = localStorage.getItem("cockNate");
    let tokenSaved = "";
      cockSeed.addEventListener('keydown',(event)=>{
      if(event.key == "Enter"){
        submitActions();
      }
    })
    let cockSed = localStorage.getItem("UnsafecockSeed");
    let takeBack = JSON.parse(localStorage.getItem("AuthWalkRoad")) || null;
    function appendTakeBack(parent){
      if(takeBack){
        let takeBackEl = document.createElement("input");
        takeBackEl.name = "takeBack";
        takeBackEl.type = "hidden"
        takeBackEl.value = takeBack;
        parent.appendChild(takeBackEl);
      } else {
        return;
      }
    }
    const msg = errorText.innerText?.trim();
    if(msg !== 'Expired login token' && msg !== "Your Account has been created"){
      cockNate = null;
    }
    const lastAutoLoginAt = Number(sessionStorage.getItem("autoLoginLastTs") || 0);
    const recentlyAttemptedAutoLogin = Date.now() - lastAutoLoginAt < 15000;
    if(cockNate && !recentlyAttemptedAutoLogin){
    if(cockSed){
    sessionStorage.setItem("autoLoginLastTs", String(Date.now()));
    let form = document.createElement("form");
    errorText.style.color = "yellow";
    errorText.innerText = "Veryfying..."
    setTimeout(() => {
      errorText.innerText = "Logging in..."
      errorText.style.color = "green";
    }, 2000);
    form.method = "POST";
    form.action = "/login";
    
    let input = document.createElement("input");
    input.type = "hidden";
    input.name = "usernameL";
    input.value = cockNate;

    let input2 = document.createElement("input");
    input2.type = "hidden";
    input2.name = "passwordL"
    input2.value = cockSed;

    let input3 = document.createElement("input");
    input3.type = "hidden";
    input3.name = "fcm_token";
    input3.value = tokenSaved;
    appendTakeBack(form);
    form.appendChild(input);
    form.appendChild(input2);
    form.appendChild(input3);
    document.body.appendChild(form);
    form.submit();
     setTimeout(() => {
      loadB.classList.remove("unload");
      setTimeout(() => {
        loadA.classList.remove("unload");
      }, 3000);
      }, 500);
        }};
    signupPage.addEventListener('scroll',()=>{
      if (signupPage.scrollTop > 300){
        header.style.animation = "none";
        header.style.backgroundColor = "black";
      } else {
        header.style.animation = "rotas 30s ease-in-out";
        header.style.backgroundColor = "linear-gradient(60deg,rgba(2, 80, 2, 0.033),black,rgba(0, 0, 0, 0.947))";
      }
    })


      function submitActions(){
      sessionStorage.removeItem("autoLoginLastTs");
      let form = document.getElementById("SIGNUP-FORM");
      appendTakeBack(form);
      form.submit();
      localStorage.setItem("UnsafecockSeed",cockSeed.value)
      localStorage.setItem("cockNate",cockName.value);
      const mainUser = document.getElementById("usernameL").value;
      localStorage.setItem("mainUser", JSON.stringify(mainUser));
      setTimeout(() => {
      loadB.classList.remove("unload");
      setTimeout(() => {
        loadA.classList.remove("unload");
      }, 3000);
      }, 500);
      let blocked = document.getElementById("blocked");
    }

    submitBtn.addEventListener("click", (event) => {
      submitActions();
    });



    fetch("/sysInfo")
      .then((type) => type.json())
      .then((data) => {
        if (data[0].appState) {
          return;
        } else {
          blocked.style.display = "flex";
        }
      });

      if ("serviceWorker" in navigator) {
  navigator.serviceWorker.getRegistrations()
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



      let deferredPrompt = null;
const PLAY_STORE_URL = "https://play.google.com/store/apps/details?id=com.moispace.mmun";

const installBtn = document.getElementById("installBtn");
const stateEl = document.getElementById("pwastate");
const pwaModal = document.getElementById("pwaInstallModal");
const closePwaModalBtn = document.getElementById("closePwaModalBtn");
const pwaActionPrimaryBtn = document.getElementById("pwaActionPrimaryBtn");
const iosNonSafariNotice = document.getElementById("iosNonSafariNotice");
const iosInstallSteps = document.getElementById("iosInstallSteps");
const pwaModalTitle = document.getElementById("pwaModalTitle");
const pwaModalSubtitle = document.getElementById("pwaModalSubtitle");
const pwaOsBadge = document.getElementById("pwaOsBadge");
const installStageText = document.getElementById("installStageText");
const installProgressPercent = document.getElementById("installProgressPercent");
const installProgressBarFill = document.getElementById("installProgressBarFill");

function isInstalled() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.navigator.standalone === true
  );
}

function isAndroidWebView() {
  return Boolean(window.AndroidInterface);
}

function detectEnvironment() {
  const ua = navigator.userAgent || "";
  const platformHint =
    (navigator.userAgentData && navigator.userAgentData.platform) ||
    navigator.platform ||
    "";
  const lowerUa = ua.toLowerCase();
  const lowerPlatform = String(platformHint).toLowerCase();

  let os = "desktop";
  let osLabel = "Desktop PC";

  if (/android/i.test(ua)) {
    os = "android";
    osLabel = "Android";
  } else if (/ipad/i.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) {
    os = "ios";
    osLabel = "iPadOS";
  } else if (/iphone|ipod/i.test(ua)) {
    os = "ios";
    osLabel = "iPhone (iOS)";
  } else if (/mac/i.test(lowerPlatform) || /macintosh|mac os x/i.test(lowerUa)) {
    os = "macos";
    osLabel = "macOS";
  } else if (/win/i.test(lowerPlatform) || /windows/i.test(lowerUa)) {
    os = "windows";
    osLabel = "Windows PC";
  } else if (/cros/i.test(lowerUa)) {
    os = "chromeos";
    osLabel = "ChromeOS";
  } else if (/linux/i.test(lowerPlatform) || /linux/i.test(lowerUa)) {
    os = "linux";
    osLabel = "Linux PC";
  }

  let browser = "unknown";
  let browserLabel = "Browser";
  if (/instagram|fbav|fban|whatsapp|tiktok|line\//i.test(lowerUa)) {
    browser = "inapp";
    browserLabel = "In-App Browser";
  } else if (/edg|edgios|edga/i.test(lowerUa)) {
    browser = "edge";
    browserLabel = "Microsoft Edge";
  } else if (/opr|opera|opios/i.test(lowerUa)) {
    browser = "opera";
    browserLabel = "Opera";
  } else if (/firefox|fxios/i.test(lowerUa)) {
    browser = "firefox";
    browserLabel = "Firefox";
  } else if (/chrome|crios/i.test(lowerUa)) {
    browser = "chrome";
    browserLabel = "Chrome";
  } else if (/safari/i.test(lowerUa)) {
    browser = "safari";
    browserLabel = "Safari";
  }

  const inIframe = window.self !== window.top;
  return { os, osLabel, browser, browserLabel, inIframe };
}

function setInstallProgress(percent, text) {
  if (installProgressBarFill) {
    installProgressBarFill.style.width = `${Math.max(0, Math.min(100, percent))}%`;
  }
  if (installProgressPercent) {
    installProgressPercent.textContent = `${Math.max(0, Math.min(100, percent))}%`;
  }
  if (installStageText && text) {
    installStageText.textContent = text;
  }
}

function openPwaModal() {
  if (pwaModal) pwaModal.classList.add("open");
}

function closePwaModal() {
  if (pwaModal) pwaModal.classList.remove("open");
}

function renderStepItems(steps) {
  if (!iosInstallSteps) return;
  iosInstallSteps.innerHTML = "";
  steps.forEach((htmlText, idx) => {
    const li = document.createElement("li");
    const badge = document.createElement("span");
    badge.className = "pwa-step-num";
    badge.textContent = String(idx + 1);
    const body = document.createElement("span");
    body.innerHTML = htmlText;
    li.appendChild(badge);
    li.appendChild(body);
    iosInstallSteps.appendChild(li);
  });
  iosInstallSteps.classList.toggle("reset-hidden", steps.length === 0);
}

function updateInstallButtonUI() {
  if (!installBtn) return;

  if (isInstalled() || isAndroidWebView()) {
    installBtn.style.display = "none";
    if (stateEl && isInstalled()) stateEl.textContent = "installed";
    return;
  }

  const env = detectEnvironment();
  installBtn.style.display = "inline-block";
  installBtn.disabled = false;

  if (env.os === "android") {
    installBtn.textContent = "Get MMUN App";
  } else if (env.os === "ios") {
    installBtn.textContent = env.osLabel === "iPadOS" ? "Install MMUN (iPad)" : "Install MMUN (iPhone)";
  } else if (env.os === "macos") {
    installBtn.textContent = env.browser === "safari" ? "Add MMUN to Dock" : "Install MMUN (Mac)";
  } else if (env.os === "windows") {
    installBtn.textContent = "Install MMUN (Windows)";
  } else if (env.os === "linux") {
    installBtn.textContent = "Install MMUN (Linux)";
  } else {
    installBtn.textContent = "Install MMUN App";
  }
}

async function verifyWebAppPackage(env) {
  setInstallProgress(25, "Reading manifest.json specs...");
  try {
    const manifestRes = await fetch("/manifest.json", { cache: "no-cache" });
    if (!manifestRes.ok) throw new Error("Manifest unavailable");
    const manifest = await manifestRes.json();

    if (!manifest || manifest.display !== "standalone" || !Array.isArray(manifest.icons)) {
      throw new Error("Invalid manifest configuration");
    }

    setInstallProgress(45, "Verifying official white-backed icons...");
    const iconChecks = await Promise.all([
      fetch("/icons/mmun-180.png", { cache: "no-cache" }),
      fetch("/icons/mmun-192.png", { cache: "no-cache" }),
      fetch("/icons/mmun-512.png", { cache: "no-cache" }),
    ]);

    if (iconChecks.some((r) => !r.ok)) {
      throw new Error("App icons failed to load");
    }

    if (env.os === "ios") {
      setInstallProgress(
        65,
        env.browser === "safari"
          ? "Package ready — tap Safari Share → Add to Home Screen"
          : "Package ready — open this page in Safari to finish"
      );
    } else if (env.os === "macos" && env.browser === "safari") {
      setInstallProgress(65, "Package ready — click File → Add to Dock in Safari");
    } else if (env.browser === "firefox") {
      setInstallProgress(65, "Manifest ready — open in Chrome, Edge, or Safari to install");
    } else {
      setInstallProgress(65, "Package ready — click Install in your browser address bar");
    }
    return true;
  } catch (err) {
    console.error("Manifest verification failed:", err);
    setInstallProgress(15, "Could not verify manifest.json — check your connection.");
    return false;
  }
}

if (!isInstalled() && localStorage.getItem("pwaInstalled")) {
  localStorage.removeItem("pwaInstalled");
}

updateInstallButtonUI();

window.addEventListener("beforeinstallprompt", (e) => {
  const env = detectEnvironment();
  if (env.os === "android" || isAndroidWebView() || isInstalled()) return;
  e.preventDefault();
  deferredPrompt = e;
  updateInstallButtonUI();
});

if (closePwaModalBtn) {
  closePwaModalBtn.addEventListener("click", closePwaModal);
}
if (pwaModal) {
  pwaModal.addEventListener("click", (e) => {
    if (e.target === pwaModal) closePwaModal();
  });
}

if (installBtn) {
  installBtn.addEventListener("click", async () => {
    const env = detectEnvironment();

    // Android browsers go straight to Google Play Store
    if (env.os === "android") {
      window.location.href = PLAY_STORE_URL;
      return;
    }

    if (pwaOsBadge) {
      pwaOsBadge.textContent = `${env.osLabel} · ${env.browserLabel}`;
    }

    // Chromium desktop / Mac Chrome/Edge native 1-click prompt when available
    if (deferredPrompt) {
      if (pwaModalTitle) pwaModalTitle.textContent = `Install MMUN on ${env.osLabel}`;
      if (pwaModalSubtitle) pwaModalSubtitle.textContent = "Runs in its own standalone desktop window";
      if (iosNonSafariNotice) iosNonSafariNotice.classList.add("reset-hidden");
      renderStepItems([]);
      if (pwaActionPrimaryBtn) pwaActionPrimaryBtn.classList.add("reset-hidden");
      openPwaModal();
      setInstallProgress(35, `Opening ${env.browserLabel} installer...`);

      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === "accepted") {
          setInstallProgress(85, "Installing MMUN app window...");
        } else {
          setInstallProgress(0, "Install cancelled. Tap Install MMUN anytime.");
        }
      } catch (err) {
        console.error("Native prompt error:", err);
        setInstallProgress(0, "Install prompt unavailable right now.");
      }
      deferredPrompt = null;
      return;
    }

    // Guided smart fallback by OS & Browser
    let noticeHtml = "";
    let steps = [];

    if (env.os === "ios") {
      if (pwaModalTitle) pwaModalTitle.textContent = `Install MMUN on ${env.osLabel}`;
      if (pwaModalSubtitle) pwaModalSubtitle.textContent = "Standalone app with real Lock Screen push alerts";
      if (env.browser !== "safari") {
        noticeHtml =
          "You are using a non-Safari or in-app browser. Open this link in <strong>Safari</strong> so iOS installs MMUN cleanly without browser bars.";
      }
      steps = [
        "Tap Safari's <span class=\"pwa-share-chip\">Share ↑</span> button on the toolbar.",
        "Scroll down and select <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.",
        "Open MMUN from your <strong>Home Screen icon</strong> and tap <strong>Enable Notifications</strong> to receive alerts even when closed.",
      ];
    } else if (env.os === "macos" && env.browser === "safari") {
      if (pwaModalTitle) pwaModalTitle.textContent = "Add MMUN to Your Mac Dock";
      if (pwaModalSubtitle) pwaModalSubtitle.textContent = "macOS Safari standalone Dock app";
      steps = [
        "In Safari's top menu bar, click <strong>File → Add to Dock…</strong> (or tap the <span class=\"pwa-share-chip\">Share</span> button → <strong>Add to Dock</strong>).",
        "Confirm the name <strong>MMUN</strong> and white-backed logo icon.",
        "Click <strong>Add</strong> — MMUN opens like a native Mac app right from your Dock.",
      ];
    } else if (env.browser === "firefox") {
      if (pwaModalTitle) pwaModalTitle.textContent = `Install MMUN on ${env.osLabel}`;
      if (pwaModalSubtitle) pwaModalSubtitle.textContent = "Switch browser for standalone desktop install";
      noticeHtml =
        "Firefox desktop does not support standalone web app installation yet. Open this URL in <strong>Chrome</strong> or <strong>Edge</strong>" +
        (env.os === "macos" ? " (or <strong>Safari → Add to Dock</strong>)" : "") +
        " to install MMUN as a desktop app.";
      steps = [
        "Click <strong>Copy App Link</strong> below.",
        "Paste it into <strong>Chrome</strong> or <strong>Microsoft Edge</strong>.",
        "Click the install icon in the address bar to add MMUN to your desktop.",
      ];
    } else {
      // Windows / macOS / Linux / ChromeOS Chromium when beforeinstallprompt hasn't fired (e.g. iframe preview or dismissed)
      if (pwaModalTitle) pwaModalTitle.textContent = `Install MMUN on ${env.osLabel}`;
      if (pwaModalSubtitle) pwaModalSubtitle.textContent = "Standalone desktop window (no browser tabs or URL bar)";
      if (env.inIframe) {
        noticeHtml =
          "You are viewing inside an embedded preview frame, where browsers hide the 1-click install prompt. Open MMUN directly in a full browser tab to install.";
      }
      steps = [
        "Look at the right side of your <strong>address bar</strong> for the <span class=\"pwa-share-chip\">Install ⊕</span> icon.",
        `Or open <strong>${env.browserLabel} menu</strong> (<code>⋮</code> / <code>⋯</code>) → <strong>Apps / Cast, save, and share → Install MMUN</strong>.`,
        "Confirm <strong>Install</strong> to pin MMUN with its white-backed official logo.",
      ];
    }

    if (iosNonSafariNotice) {
      iosNonSafariNotice.innerHTML = noticeHtml;
      iosNonSafariNotice.classList.toggle("reset-hidden", !noticeHtml);
    }
    renderStepItems(steps);

    if (pwaActionPrimaryBtn) {
      if (env.os === "ios" && env.browser === "safari" && typeof navigator.share === "function") {
        pwaActionPrimaryBtn.textContent = "Open iOS Share Sheet";
        pwaActionPrimaryBtn.classList.remove("reset-hidden");
        pwaActionPrimaryBtn.onclick = async () => {
          try {
            await navigator.share({
              title: "MMUN",
              text: "Install MMUN standalone app",
              url: window.location.origin + "/",
            });
          } catch (_) {}
        };
      } else {
        pwaActionPrimaryBtn.textContent = env.os === "ios" ? "Copy Link for Safari" : "Copy App Link";
        pwaActionPrimaryBtn.classList.remove("reset-hidden");
        pwaActionPrimaryBtn.onclick = async () => {
          try {
            await navigator.clipboard.writeText(window.location.origin + "/login");
            pwaActionPrimaryBtn.textContent = "Copied! Ready to Paste";
          } catch (_) {
            pwaActionPrimaryBtn.textContent = "Copy URL from Address Bar";
          }
        };
      }
    }

    openPwaModal();
    await verifyWebAppPackage(env);
  });
}

window.addEventListener("appinstalled", () => {
  localStorage.setItem("pwaInstalled", "true");
  setInstallProgress(100, "MMUN installed! Launch it from your apps or Home Screen.");
  deferredPrompt = null;
  updateInstallButtonUI();
});

try {
  const standaloneMq = window.matchMedia("(display-mode: standalone)");
  standaloneMq.addEventListener?.("change", (ev) => {
    if (ev.matches) {
      localStorage.setItem("pwaInstalled", "true");
      setInstallProgress(100, "Running in standalone MMUN app mode.");
      updateInstallButtonUI();
    }
  });
} catch (_) {}

window.addEventListener("DOMContentLoaded", () => {
  updateInstallButtonUI();
});

//ANDROID FCM TOKEN RECEIVER SECTION
window.onFcmTokenReceived = function (token) {
  if (installBtn) installBtn.style.display = "none";
  tokenSaved = token;
  const input4 = document.createElement("input");
  input4.type = "hidden";
  input4.name = "fcm_token";
  input4.value = tokenSaved;
  mainForm.appendChild(input4);
};
if (window.AndroidInterface && window.AndroidInterface.requestFcmToken) {
  window.AndroidInterface.requestFcmToken();
} else {
  console.log("Android app bridge not detected. User is on a web browser.");
}

// PASSWORD RESET MODAL FLOW (Step 1: Username -> Step 2: Phone -> Step 3: Email/Code -> Step 4: New Password)
(function initPasswordReset() {
  const triggerBtn = document.getElementById("forgotPasswordTrigger");
  const modal = document.getElementById("resetPasswordModal");
  const closeBtn = document.getElementById("closeResetModalBtn");
  const statusMsg = document.getElementById("resetStatusMsg");

  const step1 = document.getElementById("resetStep1");
  const step2 = document.getElementById("resetStep2");
  const stepEmail = document.getElementById("resetStepEmail");
  const stepCode = document.getElementById("resetStepCode");
  const stepPassword = document.getElementById("resetStepPassword");

  const usernameEl = document.getElementById("resetUsername");
  const suggestionsBox = document.getElementById("resetUserSuggestions");
  const checkUserBtn = document.getElementById("checkResetUserBtn");
  const phoneEl = document.getElementById("resetPhone");
  const verifyPhoneBtn = document.getElementById("verifyResetPhoneBtn");
  const emailEl = document.getElementById("resetEmail");
  const sendCodeBtn = document.getElementById("sendResetCodeBtn");
  const codeInputEl = document.getElementById("resetCodeInput");
  const verifyCodeBtn = document.getElementById("verifyResetCodeBtn");
  const resendCodeBtn = document.getElementById("resendResetCodeBtn");
  const newPwEl = document.getElementById("resetNewPassword");
  const confirmPwEl = document.getElementById("resetConfirmPassword");
  const confirmBtn = document.getElementById("confirmResetBtn");
  const toggleNewPw = document.getElementById("toggleResetNewPw");
  const toggleConfirmPw = document.getElementById("toggleResetConfirmPw");

  if (!triggerBtn || !modal) return;

  let targetUsername = "";
  let phoneProofToken = "";
  let targetEmail = "";
  let activeResetToken = "";
  let suggestTimer = null;

  function setStatus(text, isSuccess = false) {
    statusMsg.textContent = text || "";
    statusMsg.classList.toggle("success", !!isSuccess);
  }

  function showStep(activeEl) {
    [step1, step2, stepEmail, stepCode, stepPassword].forEach((el) => {
      if (el) el.classList.toggle("reset-hidden", el !== activeEl);
    });
  }

  function renderSuggestions(list) {
    if (!suggestionsBox) return;
    suggestionsBox.innerHTML = "";
    if (!Array.isArray(list) || !list.length) {
      suggestionsBox.classList.add("reset-hidden");
      return;
    }

    list.forEach((name) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "reset-suggestion-btn";
      btn.textContent = name;
      btn.addEventListener("click", () => {
        if (usernameEl) usernameEl.value = name;
        renderSuggestions([]);
        submitStep1Username(name);
      });
      suggestionsBox.appendChild(btn);
    });
    suggestionsBox.classList.remove("reset-hidden");
  }

  function resetFlow() {
    targetUsername = "";
    phoneProofToken = "";
    targetEmail = "";
    activeResetToken = "";
    if (suggestTimer) clearTimeout(suggestTimer);
    if (usernameEl) usernameEl.value = "";
    if (phoneEl) phoneEl.value = "";
    if (emailEl) emailEl.value = "";
    if (codeInputEl) codeInputEl.value = "";
    if (newPwEl) newPwEl.value = "";
    if (confirmPwEl) confirmPwEl.value = "";
    renderSuggestions([]);
    showStep(step1);
    setStatus("Enter your account username to start resetting your password.", true);
  }

  function openModal() {
    resetFlow();
    modal.classList.add("open");
  }

  function closeModal() {
    modal.classList.remove("open");
    resetFlow();
  }

  function togglePwVisibility(input, btn) {
    const show = input.type === "password";
    input.type = show ? "text" : "password";
    btn.textContent = show ? "🔒" : "👁️";
  }

  async function submitStep1Username(explicitUsername) {
    const username = (typeof explicitUsername === "string" ? explicitUsername : usernameEl.value).trim();
    if (!username) {
      setStatus("Please enter your username first.");
      return;
    }

    checkUserBtn.disabled = true;
    checkUserBtn.textContent = "Checking...";
    setStatus("");

    try {
      const res = await fetch("/auth/forgot-password/check-username", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        renderSuggestions(data.suggestions || []);
        setStatus(data.message || "No account matches that username.");
        return;
      }

      renderSuggestions([]);
      targetUsername = data.username || username;
      showStep(step2);
      setStatus(
        data.message ||
          "To confirm this is you, tell us the phone number you entered when creating your account.",
        true
      );
    } catch (err) {
      console.error("Check username error:", err);
      setStatus("Connection error while checking your username. Please try again.");
    } finally {
      checkUserBtn.disabled = false;
      checkUserBtn.textContent = "Next";
    }
  }

  triggerBtn.addEventListener("click", openModal);
  closeBtn.addEventListener("click", closeModal);
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  toggleNewPw?.addEventListener("click", () => togglePwVisibility(newPwEl, toggleNewPw));
  toggleConfirmPw?.addEventListener("click", () => togglePwVisibility(confirmPwEl, toggleConfirmPw));

  // Live closely-matching username suggestions while typing (min 2 chars)
  usernameEl?.addEventListener("input", () => {
    if (suggestTimer) clearTimeout(suggestTimer);
    const val = usernameEl.value.trim();
    if (val.length < 2) {
      renderSuggestions([]);
      return;
    }
    suggestTimer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/auth/forgot-password/suggest-usernames?q=${encodeURIComponent(val)}`
        );
        if (!res.ok) return;
        const data = await res.json();
        if (usernameEl.value.trim() === val) {
          renderSuggestions(data.suggestions || []);
        }
      } catch (_) {}
    }, 240);
  });

  // Step 1: Username
  checkUserBtn.addEventListener("click", () => submitStep1Username());

  // Step 2: Phone number
  verifyPhoneBtn.addEventListener("click", async () => {
    const phone = phoneEl.value.trim();
    if (!phone) {
      setStatus("Please enter the phone number you used when creating your account.");
      return;
    }

    verifyPhoneBtn.disabled = true;
    verifyPhoneBtn.textContent = "Verifying...";
    setStatus("");

    try {
      const res = await fetch("/auth/forgot-password/verify-phone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: targetUsername, phone }),
      });
      const data = await res.json();

      if (data.username) targetUsername = data.username;
      if (data.phoneProofToken) {
        phoneProofToken = data.phoneProofToken;
      }

      if (!res.ok || !data.ok) {
        setStatus(
          data.message ||
            "That phone number does not match this account. Please enter the phone number you used when creating your account."
        );
        if (data.hasEmail && data.phoneProofToken) {
          showStep(stepCode);
        }
        return;
      }

      if (data.hasEmail) {
        showStep(stepCode);
        setStatus(
          data.message || "We sent a 6-digit verification code to your email. Enter it below.",
          true
        );
      } else {
        showStep(stepEmail);
        setStatus(
          data.message ||
            "Your account has no email saved yet. Enter your email address so we can send a code and save it to your account.",
          true
        );
      }
    } catch (err) {
      console.error("Verify phone error:", err);
      setStatus("Connection error while checking your phone number. Please try again.");
    } finally {
      verifyPhoneBtn.disabled = false;
      verifyPhoneBtn.textContent = "Verify";
    }
  });

  // Step 3A: Request code for missing DB email
  sendCodeBtn.addEventListener("click", async () => {
    const email = emailEl.value.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus("Please enter a valid email address (for example, name@example.com).");
      return;
    }

    sendCodeBtn.disabled = true;
    sendCodeBtn.textContent = "Sending...";
    setStatus("");

    try {
      const res = await fetch("/api/send-verification-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: targetUsername,
          email,
          phoneProofToken,
          purpose: "reset",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus(data.message || "Email not sent. Please check the address and try again.");
        return;
      }

      targetEmail = email;
      showStep(stepCode);
      setStatus(
        data.message || `We sent a 6-digit verification code to ${email}. Enter it below.`,
        true
      );
    } catch (err) {
      console.error("Send reset email error:", err);
      setStatus("Email not sent due to a connection error. Please try again.");
    } finally {
      sendCodeBtn.disabled = false;
      sendCodeBtn.textContent = "Send Code";
    }
  });

  // Resend code from Step 3B
  resendCodeBtn.addEventListener("click", async () => {
    resendCodeBtn.disabled = true;
    resendCodeBtn.textContent = "Sending...";
    setStatus("");

    try {
      const res = await fetch("/api/send-verification-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: targetUsername,
          email: targetEmail || undefined,
          phoneProofToken,
          purpose: "reset",
        }),
      });
      const data = await res.json();
      setStatus(
        data.message || (data.ok ? "Email sent! Enter the new 6-digit code." : "Email not sent."),
        !!(res.ok && data.ok)
      );
    } catch (err) {
      console.error("Resend reset code error:", err);
      setStatus("Email not sent due to a connection error. Please try again.");
    } finally {
      resendCodeBtn.disabled = false;
      resendCodeBtn.textContent = "Resend code";
    }
  });

  // Step 3B: Confirm 6-digit code
  verifyCodeBtn.addEventListener("click", async () => {
    const code = codeInputEl.value.trim();
    if (!/^\d{6}$/.test(code)) {
      setStatus("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    verifyCodeBtn.disabled = true;
    verifyCodeBtn.textContent = "Checking...";
    setStatus("");

    try {
      const res = await fetch("/api/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: targetUsername,
          email: targetEmail || undefined,
          code,
          phoneProofToken,
          purpose: "reset",
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.resetToken) {
        setStatus(
          data.message || "That code is invalid or expired. Tap 'Resend code' to get a new one."
        );
        return;
      }

      activeResetToken = data.resetToken;
      targetUsername = data.username || targetUsername;
      showStep(stepPassword);
      setStatus(data.message || "Email confirmed! Now enter a new password for your account.", true);
    } catch (err) {
      console.error("Verify code error:", err);
      setStatus("Connection error while checking your code. Please try again.");
    } finally {
      verifyCodeBtn.disabled = false;
      verifyCodeBtn.textContent = "Confirm";
    }
  });

  // Step 4: Save new password
  confirmBtn.addEventListener("click", async () => {
    const newPassword = newPwEl.value;
    const confirmPassword = confirmPwEl.value;

    if (!newPassword || newPassword.length < 6 || newPassword.length > 12) {
      setStatus("Your new password must be between 6 and 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus("The two passwords do not match. Please type them again.");
      return;
    }

    confirmBtn.disabled = true;
    confirmBtn.textContent = "Saving...";
    setStatus("");

    try {
      const res = await fetch("/auth/forgot-password/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: targetUsername,
          resetToken: activeResetToken,
          newPassword,
          confirmPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setStatus(data.message || "Could not save your new password. Please try again.");
        return;
      }

      localStorage.removeItem("UnsafecockSeed");
      if (cockName && targetUsername) cockName.value = targetUsername;
      if (cockSeed) cockSeed.value = "";
      if (errorText) {
        errorText.style.color = "rgb(0, 255, 47)";
        errorText.textContent =
          data.message || "Your password has been updated! You can now log in with your new password.";
      }
      closeModal();
    } catch (err) {
      console.error("Reset confirm error:", err);
      setStatus("Connection error while saving your password. Please try again.");
    } finally {
      confirmBtn.disabled = false;
      confirmBtn.textContent = "Save";
    }
  });
})();