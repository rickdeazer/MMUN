(function initMMUNCoinsPage() {
  const initData = window.__MMUN_COINS_INIT || {};
  const shell = document.querySelector(".coins-shell");
  if (!shell) return;

  const balanceEl = document.getElementById("coinsBalanceCount");
  const interestCostEl = document.getElementById("coinsInterestCost");
  const dmCostEl = document.getElementById("coinsDmCost");
  const dailyPerkEl = document.getElementById("coinsDailyPerkText");
  const welcomePerkEl = document.getElementById("coinsWelcomePerkText");
  const dmPerkEl = document.getElementById("coinsDmPerkText");
  const pausedNoticeEl = document.getElementById("coinsPausedNotice");
  const buyTriggers = Array.from(document.querySelectorAll(".coins-buy-trigger[data-package-id]"));
  const refreshBtn = document.getElementById("coinsRefreshBtn");
  const verifyLink = document.getElementById("coinsVerifyLink");
  const banner = document.getElementById("coinsBanner");
  const txListEl = document.getElementById("coinsTxList");

  const PENDING_REF_KEY = "mmun_coin_pending_ref_v1";
  let currency = initData.wallet?.currency || "KES";
  let checkoutEnabled = Boolean(initData.checkoutEnabled);
  let dailyLimit = Number(initData.wallet?.dailyFreeInterests ?? 1);
  let isProcessing = false;

  function showBanner(message, tone = "ok") {
    if (!banner) return;
    banner.className = `banner banner--${tone === "ok" ? "ok" : "warn"}`;
    const span = banner.querySelector("span") || document.createElement("span");
    span.textContent = String(message || "");
    if (!span.parentNode) banner.prepend(span);
  }

  function hideBanner() {
    if (banner) banner.classList.add("hidden");
  }

  banner?.querySelector(".banner-close")?.addEventListener("click", hideBanner);

  function setTriggerState(disabled) {
    buyTriggers.forEach((btn) => {
      btn.disabled = disabled || !checkoutEnabled;
    });
  }

  function restoreTriggerLabel(btn, prevText) {
    const label = btn?.querySelector("[data-price-label]");
    if (label && prevText) label.textContent = prevText;
  }

  function setPerkText(el, boldText, suffixText, metaText) {
    if (!el) return;
    el.textContent = "";
    const strong = document.createElement("strong");
    strong.textContent = boldText;
    el.appendChild(strong);
    if (suffixText) {
      el.appendChild(document.createTextNode(` ${suffixText}`));
    }
    if (metaText) {
      el.appendChild(document.createTextNode(" "));
      const em = document.createElement("em");
      em.className = "perk-meta";
      em.textContent = metaText;
      el.appendChild(em);
    }
  }

  function renderWallet(wallet) {
    if (!wallet) return;
    currency = wallet.currency || currency;
    if (wallet.dailyFreeInterests != null) dailyLimit = Math.max(0, Number(wallet.dailyFreeInterests));
    const dailyLeft = Math.max(0, Number(wallet.dailyFreeInterestRemaining ?? 0));
    const welcomeLeft = Math.max(0, Number(wallet.freeInterestCredits ?? 0));
    const dmFreeLeft = Math.max(0, Number(wallet.freeNewContactCredits ?? 0));
    const interestCost = Math.max(1, Number(wallet.interestCostCoins || 1));
    const dmCost = Math.max(1, Number(wallet.dmUnlockCostCoins || 3));

    if (balanceEl) balanceEl.textContent = String(wallet.coins ?? 0);
    if (interestCostEl) {
      interestCostEl.textContent = `${interestCost} ${interestCost === 1 ? "coin" : "coins"}`;
    }
    if (dmCostEl) {
      dmCostEl.textContent = `${dmCost} ${dmCost === 1 ? "coin" : "coins"}`;
    }

    setPerkText(
      dailyPerkEl,
      `${dailyLimit} ${dailyLimit === 1 ? "interest" : "interests"} per day`,
      "",
      dailyLeft < dailyLimit ? `(${dailyLeft} left today)` : "",
    );
    setPerkText(
      welcomePerkEl,
      `${welcomeLeft} welcome ${welcomeLeft === 1 ? "interest" : "interests"}`,
      "on signup",
      "",
    );
    setPerkText(
      dmPerkEl,
      `${dmFreeLeft} free direct ${dmFreeLeft === 1 ? "message" : "messages"}`,
      "",
      "",
    );
  }

  function renderTransactions(rows) {
    if (!txListEl) return;
    const hasPending = Array.isArray(rows) && rows.some((t) => t.status === "pending");
    if (verifyLink) verifyLink.classList.toggle("hidden", !hasPending);

    txListEl.textContent = "";
    if (!Array.isArray(rows) || rows.length === 0) {
      const empty = document.createElement("div");
      empty.className = "empty-state";
      empty.textContent = "No purchases yet — your free perks are ready to use.";
      txListEl.appendChild(empty);
      return;
    }

    rows.forEach((tx) => {
      const row = document.createElement("div");
      row.className = "tx-row";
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
      meta.className = "tx-meta";
      const titleEl = document.createElement("span");
      titleEl.className = "tx-title";
      titleEl.textContent = title;
      const subEl = document.createElement("span");
      subEl.className = "tx-sub";
      const badge = document.createElement("span");
      badge.className = `tx-status tx-status--${statusClass}`;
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
      delta.className = `tx-delta ${deltaCls}`;
      delta.textContent = `${isCredit ? "+" : ""}${tx.coinsDelta}`;

      row.appendChild(meta);
      row.appendChild(delta);
      txListEl.appendChild(row);
    });
  }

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
        if (pausedNoticeEl) pausedNoticeEl.classList.toggle("hidden", checkoutEnabled);
        setTriggerState(isProcessing);
      }
      if (data.wallet) renderWallet(data.wallet);
      if (Array.isArray(data.transactions)) renderTransactions(data.transactions);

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

  async function startCheckout(btn) {
    const packageId = btn?.dataset.packageId || "";
    if (!packageId || !checkoutEnabled || isProcessing) return;

    const labelEl = btn.querySelector("[data-price-label]");
    const prevText = labelEl?.textContent || "";
    isProcessing = true;
    setTriggerState(true);
    if (labelEl) labelEl.textContent = "Opening…";

    const reset = () => {
      isProcessing = false;
      restoreTriggerLabel(btn, prevText);
      setTriggerState(false);
    };

    try {
      const resp = await fetch("/api/coins/checkout/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ packageId }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok || (!data.accessCode && !data.authorizationUrl)) {
        showBanner(data.message || "Couldn't open checkout right now. Try again soon.", "warn");
        reset();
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
          if (data.authorizationUrl && /^https:\/\//i.test(data.authorizationUrl)) {
            window.location.href = data.authorizationUrl;
            return;
          }
          showBanner("Couldn't open checkout right now. Disable blockers and try again.", "warn");
          reset();
          return;
        }

        const popup = new PaystackPop();
        popup.resumeTransaction(data.accessCode, {
          onLoad: () => {
            if (labelEl) labelEl.textContent = "Waiting…";
          },
          onSuccess: (transaction) => {
            const verifiedRef = String(transaction?.reference || txRef || "").trim();
            if (labelEl) labelEl.textContent = "Adding…";
            syncWallet({ notify: true, verifyRef: verifiedRef }).finally(reset);
          },
          onCancel: () => {
            reset();
            if (txRef) syncWallet({ notify: false, verifyRef: txRef });
          },
          onError: () => {
            showBanner("Couldn't finish checkout. Please try again.", "warn");
            reset();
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
      reset();
    } catch {
      showBanner("Check your connection and try again.", "warn");
      reset();
    }
  }

  buyTriggers.forEach((btn) => {
    btn.addEventListener("click", () => startCheckout(btn));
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
