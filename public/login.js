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

      if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/service-worker.js', { scope: '/' })
    .then(reg => console.log('SW registered', reg))
    .catch(err => console.error('SW register failed', err));
} else {
  const stateEl = document.getElementById('pwastate');
  if (stateEl) stateEl.textContent = 'no service worker support';
}



      let deferredPrompt = null;
let installTimer = null;

const installBtn = document.getElementById("installBtn");
const stateEl = document.getElementById("pwastate");

const INSTALL_DELAY = 1; 
const DISMISS_COOLDOWN =1 * 1000; 

function isInstalled() {
  return window.matchMedia("(display-mode: standalone)").matches ||
         window.navigator.standalone === true;
}

function isIOS() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

function canShowInstall() {
  const lastDismiss = localStorage.getItem("pwaDismissTime");
  if (!lastDismiss) return true;

  return Date.now() - Number(lastDismiss) > DISMISS_COOLDOWN;
}

function setInstalledState() {
  localStorage.setItem("pwaInstalled", "true");
}

function clearInstalledState() {
  localStorage.removeItem("pwaInstalled");
}

function checkUninstall() {
  if (!isInstalled() && localStorage.getItem("pwaInstalled")) {
    console.log("User likely uninstalled PWA");

    clearInstalledState();
    localStorage.removeItem("pwaDismissTime");
  }
}

if (installBtn) installBtn.style.display = "block";

if (stateEl && isInstalled()) {
  stateEl.textContent = "installed";
}

checkUninstall();

window.addEventListener("beforeinstallprompt", (e) => {

  if (!installBtn) return;
  if (isInstalled()) return;
  if (!canShowInstall()) return;

  e.preventDefault();
  deferredPrompt = e;

  localStorage.removeItem("pwaDismissTime");

  if (installTimer) clearTimeout(installTimer);

  installTimer = setTimeout(() => {
    if (deferredPrompt) {
      installBtn.style.display = "inline-block";
      installBtn.disabled = false;
    }
  }, INSTALL_DELAY);
});

if (installBtn) {

  installBtn.addEventListener("click", async () => {
    window.location.href="https://play.google.com/store/apps/details?id=com.moispace.mmun"
    // if (isIOS() && !deferredPrompt) {
    //   alert("Install: Tap Share → Add to Home Screen");
    //   return;
    // }

    // if (!deferredPrompt) {
    //   alert("Wait for your browser to ask for installation request.");
    //   return;
    // }

    // deferredPrompt.prompt();

    // const choice = await deferredPrompt.userChoice;

    // if (choice.outcome === "accepted") {
    //   console.log("Install accepted");
    // } else {
    //   console.log("Install dismissed");

    //   localStorage.setItem("pwaDismissTime", Date.now());
    // }

    // installBtn.style.display = "none";
    // deferredPrompt = null;
  });
}

window.addEventListener("appinstalled", () => {

  console.log("PWA Installed Successfully");

  setInstalledState();

  if (installBtn) installBtn.style.display = "block";
  if (stateEl) stateEl.textContent = "installed";

  localStorage.removeItem("pwaDismissTime");
});

window.addEventListener("DOMContentLoaded", () => {

  if (isInstalled()) {
    console.log("Running as installed PWA");

    if (stateEl) stateEl.textContent = "installed";
  }
});


//ANDROID FCM TOKEN RECEIVER SECTION 
window.onFcmTokenReceived = function(token) {
    installBtn.style.display = "none";
    tokenSaved = token;
    let input4 = document.createElement("input"); 
    input4.type = "hidden";
    input4.name = "fcm_token";
    input4.value = tokenSaved;
    mainForm.appendChild(input4);
};
if (window.AndroidInterface && window.AndroidInterface.requestFcmToken) {
    window.AndroidInterface.requestFcmToken();
} else {
    // If you see this alert, it means you are in a normal web browser (like Chrome), 
    // or the Android bridge hasn't finished loading yet.
    console.log("Android app bridge not detected. User is on a web browser.");
};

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