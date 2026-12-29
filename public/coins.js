(function initMMUNCoinsPage() {
  const initData = window.__MMUN_COINS_INIT || {};
  const shell = document.querySelector(".coins-shell");
  if (!shell) return;

  const balanceEl = document.getElementById("coinsBalanceCount");
  const welcomeEl = document.getElementById("coinsWelcomeInterests");
  const dailyEl = document.getElementById("coinsDailyInterest");
  const freeContactsEl = document.getElementById("coinsFreeContacts");
  const packButtons = Array.from(document.querySelectorAll(".coins-pack[data-package-id]"));
  const payBtn = document.getElementById("coinsCheckoutBtn");
  const payLabel = document.getElementById("coinsCheckoutLabel");
  const refreshBtn = document.getElementById("coinsRefreshBtn");
  const verifyLink = document.getElementById("coinsVerifyLink");
  const banner = document.getElementById("coinsBanner");
  const txListEl = document.getElementById("coinsTxList");

  const PENDING_REF_KEY = "mmun_coin_pending_ref_v1";
  let currency = initData.wallet?.currency || "KES";
  let checkoutEnabled = Boolean(initData.checkoutEnabled);
  let dailyLimit = Number(initData.wallet?.dailyFreeInterests ?? 1);
  let selectedPackId =
    document.querySelector(".coins-pack.is-selected")?.dataset.packageId ||
    packButtons[1]?.dataset.packageId ||
    packButtons[0]?.dataset.packageId ||
    "";

  function showBanner(message, tone = "ok") {
    if (!banner) return;
    banner.className = `coins-banner coins-banner--${tone === "ok" ? "ok" : "warn"}`;
    const span = banner.querySelector("span") || document.createElement("span");
    span.textContent = String(message || "");
    if (!span.parentNode) banner.prepend(span);
  }

  function hideBanner() {
    if (banner) banner.classList.add("hidden");
  }

  banner?.querySelector(".coins-banner-close")?.addEventListener("click", hideBanner);

  function renderWallet(wallet) {
    if (!wallet) return;
    currency = wallet.currency || currency;
    if (wallet.dailyFreeInterests != null) dailyLimit = Number(wallet.dailyFreeInterests);
    if (balanceEl) balanceEl.textContent = String(wallet.coins ?? 0);
    if (welcomeEl) welcomeEl.textContent = String(wallet.freeInterestCredits ?? 0);
    if (dailyEl) dailyEl.textContent = `${wallet.dailyFreeInterestRemaining ?? 0}/${dailyLimit}`;
    if (freeContactsEl) freeContactsEl.textContent = String(wallet.freeNewContactCredits ?? 0);
  }

  function renderTransactions(rows) {
    if (!txListEl) return;
    const hasPending = Array.isArray(rows) && rows.some((t) => t.status === "pending");
    if (verifyLink) verifyLink.classList.toggle("hidden", !hasPending);

    if (!Array.isArray(rows) || rows.length === 0) {
      txListEl.innerHTML = `<div class="coins-empty">Nothing here yet — your free perks are ready to use.</div>`;
      return;
    }
    txListEl.innerHTML = "";
    rows.forEach((tx) => {
      const row = document.createElement("div");
      row.className = "coins-tx-row";
      const isCredit = Number(tx.coinsDelta || 0) > 0;
      const title =
        tx.kind === "purchase"
          ? "Coins added"
          : tx.kind === "spend_interest"
            ? tx.targetUser
              ? `Interest · ${tx.targetUser}`
              : "Interest sent"
            : tx.kind === "spend_dm_unlock"
              ? tx.targetUser
                ? `Chat unlock · ${tx.targetUser}`
                : "Chat unlocked"
              : "Bonus coins";
      const statusClass = tx.status === "success" ? "ok" : tx.status === "pending" ? "pending" : "fail";
      const statusLabel =
        tx.status === "success" ? "Done" : tx.status === "pending" ? "Confirming" : "Not completed";
      const dateStr = tx.createdAt
        ? new Date(tx.createdAt).toLocaleDateString("en-KE", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";

      const meta = document.createElement("div");
      meta.className = "coins-tx-meta";
      const titleEl = document.createElement("span");
      titleEl.className = "coins-tx-title";
      titleEl.textContent = title;
      const subEl = document.createElement("span");
      subEl.className = "coins-tx-sub";
      const badge = document.createElement("span");
      badge.className = `coins-status coins-status--${statusClass}`;
      badge.textContent = statusLabel;
      subEl.appendChild(badge);
      if (dateStr) {
        subEl.appendChild(document.createTextNode(` · ${dateStr}`));
      }
      meta.appendChild(titleEl);
      meta.appendChild(subEl);

      const delta = document.createElement("strong");
      const deltaCls =
        statusClass === "fail"
          ? "is-muted"
          : statusClass === "pending"
            ? "is-pending"
            : isCredit
              ? "is-credit"
              : "is-debit";
      delta.className = `coins-tx-delta ${deltaCls}`;
      delta.textContent = `${isCredit ? "+" : ""}${tx.coinsDelta}`;

      row.appendChild(meta);
      row.appendChild(delta);
      txListEl.appendChild(row);
    });
  }

  function updateSelectedPackUI() {
    let activeBtn = null;
    packButtons.forEach((btn) => {
      const isSelected = btn.dataset.packageId === selectedPackId;
      btn.classList.toggle("is-selected", isSelected);
      btn.setAttribute("aria-checked", String(isSelected));
      if (isSelected) activeBtn = btn;
    });
    if (activeBtn && payLabel && checkoutEnabled) {
      payLabel.textContent = `Get ${activeBtn.dataset.coins} coins · ${currency} ${activeBtn.dataset.amountMajor}`;
    }
  }

  packButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      selectedPackId = btn.dataset.packageId || "";
      updateSelectedPackUI();
    });
  });

  async function syncWallet({ notify = false, verifyRef = "" } = {}) {
    refreshBtn?.classList.add("is-spinning");
    try {
      if (verifyRef) {
        const vResp = await fetch("/api/coins/checkout/confirm", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ reference: verifyRef }),
        });
        const vData = await vResp.json().catch(() => ({}));
        if (vData.wallet) renderWallet(vData.wallet);
        if (vData.ok) {
          try { sessionStorage.removeItem(PENDING_REF_KEY); } catch {}
          showBanner(vData.message || "Coins added!", "ok");
        } else if (vData.message && notify) {
          showBanner(vData.message, "warn");
        }
      }

      const resp = await fetch("/api/coins/wallet", {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (!resp.ok) throw new Error("Could not refresh balance");
      const data = await resp.json();
      if (typeof data.checkoutEnabled === "boolean") {
        checkoutEnabled = data.checkoutEnabled;
        if (payBtn) payBtn.disabled = !checkoutEnabled;
        if (!checkoutEnabled && payLabel) payLabel.textContent = "Paused for now";
      }
      if (data.wallet) renderWallet(data.wallet);
      if (Array.isArray(data.transactions)) renderTransactions(data.transactions);
      updateSelectedPackUI();

      if (data.reconciled > 0) {
        showBanner(
          `Added ${data.reconciled} new top-up${data.reconciled === 1 ? "" : "s"} to your balance!`,
          "ok",
        );
      } else if (notify && !verifyRef) {
        showBanner("You're all up to date.", "ok");
      }
    } catch {
      if (notify) showBanner("Couldn't refresh right now. Try again shortly.", "warn");
    } finally {
      refreshBtn?.classList.remove("is-spinning");
    }
  }

  refreshBtn?.addEventListener("click", () => syncWallet({ notify: true }));
  verifyLink?.addEventListener("click", () => {
    let savedRef = "";
    try { savedRef = sessionStorage.getItem(PENDING_REF_KEY) || ""; } catch {}
    syncWallet({ notify: true, verifyRef: savedRef });
  });

  let popupSdkPromise = null;
  function ensurePopupSdkLoaded() {
    if (typeof window.PaystackPop === "function") return Promise.resolve(window.PaystackPop);
    if (popupSdkPromise) return popupSdkPromise;

    popupSdkPromise = new Promise((resolve, reject) => {
      const existing = document.querySelector('script[data-mmun-checkout-sdk="1"]');
      if (existing) {
        existing.addEventListener("load", () => {
          if (typeof window.PaystackPop === "function") resolve(window.PaystackPop);
          else reject(new Error("Checkout script unavailable"));
        }, { once: true });
        existing.addEventListener("error", () => reject(new Error("Failed to load checkout script")), { once: true });
        return;
      }

      const script = document.createElement("script");
      script.src = "https://js.paystack.co/v2/inline.js";
      script.async = true;
      script.setAttribute("data-mmun-checkout-sdk", "1");

      const timer = setTimeout(() => {
        popupSdkPromise = null;
        reject(new Error("Checkout script timed out"));
      }, 10000);

      script.addEventListener("load", () => {
        clearTimeout(timer);
        if (typeof window.PaystackPop === "function") resolve(window.PaystackPop);
        else {
          popupSdkPromise = null;
          reject(new Error("Checkout script unavailable"));
        }
      }, { once: true });

      script.addEventListener("error", () => {
        clearTimeout(timer);
        popupSdkPromise = null;
        script.remove();
        reject(new Error("Failed to load checkout script"));
      }, { once: true });

      document.head.appendChild(script);
    });
    return popupSdkPromise;
  }

  function restorePayButton(prevText) {
    if (payBtn) payBtn.disabled = !checkoutEnabled;
    if (payLabel && checkoutEnabled) {
      if (prevText) payLabel.textContent = prevText;
      updateSelectedPackUI();
    }
  }

  payBtn?.addEventListener("click", async () => {
    if (!selectedPackId || !checkoutEnabled) return;
    payBtn.disabled = true;
    const prevText = payLabel?.textContent || "";
    if (payLabel) payLabel.textContent = "Opening checkout…";

    try {
      const resp = await fetch("/api/coins/checkout/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ packageId: selectedPackId }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || (!data.accessCode && !data.authorizationUrl)) {
        showBanner(data.message || "Couldn't open checkout right now. Try again soon.", "warn");
        restorePayButton(prevText);
        return;
      }

      const txRef = String(data.reference || "").trim();
      try {
        if (txRef) sessionStorage.setItem(PENDING_REF_KEY, txRef);
      } catch {}

      if (data.accessCode) {
        let PaystackPop;
        try {
          PaystackPop = await ensurePopupSdkLoaded();
        } catch {
          // If an ad blocker or offline CDN blocks the popup script, fall back safely to redirect
          if (data.authorizationUrl && /^https:\/\//i.test(data.authorizationUrl)) {
            window.location.href = data.authorizationUrl;
            return;
          }
          showBanner("Couldn't open checkout right now. Disable blockers and try again.", "warn");
          restorePayButton(prevText);
          return;
        }

        const popup = new PaystackPop();
        popup.resumeTransaction(data.accessCode, {
          onLoad: () => {
            if (payLabel) payLabel.textContent = "Waiting for checkout…";
          },
          onSuccess: (transaction) => {
            const verifiedRef = String(transaction?.reference || txRef || "").trim();
            if (payLabel) payLabel.textContent = "Adding coins…";
            syncWallet({ notify: true, verifyRef: verifiedRef }).finally(() => {
              restorePayButton(prevText);
            });
          },
          onCancel: () => {
            restorePayButton(prevText);
            // Quiet check in case a mobile-money payment completed right as the popup closed
            if (txRef) syncWallet({ notify: false, verifyRef: txRef });
          },
          onError: () => {
            showBanner("Couldn't finish checkout. Please try again.", "warn");
            restorePayButton(prevText);
            if (txRef) syncWallet({ notify: false, verifyRef: txRef });
          },
        });
        return;
      }

      if (data.authorizationUrl && /^https:\/\//i.test(data.authorizationUrl)) {
        window.location.href = data.authorizationUrl;
        return;
      }
      showBanner("Couldn't open checkout right now. Try again soon.", "warn");
      restorePayButton(prevText);
    } catch {
      showBanner("Check your connection and try again.", "warn");
      restorePayButton(prevText);
    }
  });

  window.addEventListener("pageshow", (evt) => {
    if (evt.persisted) {
      let savedRef = "";
      try { savedRef = sessionStorage.getItem(PENDING_REF_KEY) || ""; } catch {}
      syncWallet({ notify: false, verifyRef: savedRef });
    }
  });

  if (initData.returnReference) {
    try { sessionStorage.removeItem(PENDING_REF_KEY); } catch {}
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("reference");
      url.searchParams.delete("trxref");
      window.history.replaceState({}, "", url.pathname + url.search);
    } catch {}
  } else {
    let savedRef = "";
    try { savedRef = sessionStorage.getItem(PENDING_REF_KEY) || ""; } catch {}
    if (savedRef) syncWallet({ notify: false, verifyRef: savedRef });
  }
})();
