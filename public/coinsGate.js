(function initMMUNCoinsGate() {
  if (window.MMUNCoinsGate) return;

  function ensureStyles() {
    if (document.getElementById("mmun-coins-gate-style")) return;
    const style = document.createElement("style");
    style.id = "mmun-coins-gate-style";
    style.textContent = `
      .mmun-cg-backdrop {
        position: fixed;
        inset: 0;
        z-index: 99990;
        background: rgba(15, 23, 42, 0.56);
        backdrop-filter: blur(6px);
        -webkit-backdrop-filter: blur(6px);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 18px;
        opacity: 0;
        transition: opacity 0.2s ease;
      }
      .mmun-cg-backdrop.is-open { opacity: 1; }
      .mmun-cg-sheet {
        width: min(360px, 100%);
        border-radius: 24px;
        background: #ffffff;
        color: #0f172a;
        padding: 22px 20px 18px;
        box-shadow: 0 24px 60px rgba(15, 23, 42, 0.32);
        transform: translateY(12px) scale(0.97);
        transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
        font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        text-align: center;
      }
      .mmun-cg-backdrop.is-open .mmun-cg-sheet {
        transform: translateY(0) scale(1);
      }
      .mmun-cg-icon {
        width: 52px;
        height: 52px;
        margin: 0 auto 12px;
        display: grid;
        place-items: center;
        border-radius: 18px;
        background: linear-gradient(145deg, #fef3c7, #fde68a);
        color: #92400e;
        font-size: 24px;
        font-weight: 800;
      }
      .mmun-cg-title {
        margin: 0;
        font-size: 18px;
        font-weight: 800;
        letter-spacing: -0.02em;
      }
      .mmun-cg-desc {
        margin: 8px 0 14px;
        font-size: 13.5px;
        line-height: 1.45;
        color: #475569;
      }
      .mmun-cg-meta {
        display: flex;
        justify-content: center;
        gap: 10px;
        margin-bottom: 16px;
        font-size: 12px;
        font-weight: 700;
      }
      .mmun-cg-chip {
        padding: 5px 11px;
        border-radius: 999px;
        background: #f1f5f9;
        color: #0f172a;
      }
      .mmun-cg-chip--accent {
        background: #fef3c7;
        color: #92400e;
      }
      .mmun-cg-actions {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }
      .mmun-cg-btn {
        width: 100%;
        border: none;
        border-radius: 14px;
        padding: 12px 16px;
        font-family: inherit;
        font-size: 14px;
        font-weight: 800;
        cursor: pointer;
        text-decoration: none;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .mmun-cg-btn--primary {
        background: linear-gradient(135deg, #0f172a, #1d4ed8);
        color: #ffffff;
      }
      .mmun-cg-btn--ghost {
        background: transparent;
        color: #64748b;
        font-weight: 700;
        padding: 9px 12px;
      }
    `;
    document.head.appendChild(style);
  }

  function openSheet({ title, desc, chips = [], primaryLabel, onPrimary, cancelLabel = "Not now" }) {
    ensureStyles();
    return new Promise((resolve) => {
      const existing = document.querySelector(".mmun-cg-backdrop");
      if (existing) existing.remove();

      const backdrop = document.createElement("div");
      backdrop.className = "mmun-cg-backdrop";
      backdrop.setAttribute("role", "dialog");
      backdrop.setAttribute("aria-modal", "true");

      const sheet = document.createElement("div");
      sheet.className = "mmun-cg-sheet";

      const icon = document.createElement("div");
      icon.className = "mmun-cg-icon";
      icon.textContent = "₵";

      const heading = document.createElement("h3");
      heading.className = "mmun-cg-title";
      heading.textContent = title;

      const text = document.createElement("p");
      text.className = "mmun-cg-desc";
      text.textContent = desc;

      const meta = document.createElement("div");
      meta.className = "mmun-cg-meta";
      chips.forEach((chip) => {
        const span = document.createElement("span");
        span.className = `mmun-cg-chip${chip.accent ? " mmun-cg-chip--accent" : ""}`;
        span.textContent = chip.text;
        meta.appendChild(span);
      });

      const actions = document.createElement("div");
      actions.className = "mmun-cg-actions";

      const primary = document.createElement("button");
      primary.type = "button";
      primary.className = "mmun-cg-btn mmun-cg-btn--primary";
      primary.textContent = primaryLabel;

      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "mmun-cg-btn mmun-cg-btn--ghost";
      cancel.textContent = cancelLabel;

      const close = (val) => {
        backdrop.classList.remove("is-open");
        setTimeout(() => backdrop.remove(), 190);
        resolve(val);
      };

      primary.addEventListener("click", () => {
        if (typeof onPrimary === "function") onPrimary();
        close(true);
      });
      cancel.addEventListener("click", () => close(false));
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) close(false);
      });

      actions.appendChild(primary);
      actions.appendChild(cancel);
      sheet.appendChild(icon);
      sheet.appendChild(heading);
      sheet.appendChild(text);
      if (chips.length) sheet.appendChild(meta);
      sheet.appendChild(actions);
      backdrop.appendChild(sheet);
      document.body.appendChild(backdrop);
      requestAnimationFrame(() => backdrop.classList.add("is-open"));
    });
  }

  window.MMUNCoinsGate = {
    showInsufficientCoins({ cost = 1, action = "send_interest", wallet = null, message = "" } = {}) {
      const balance = Number(wallet?.coins ?? 0);
      const isDm = action === "dm_unlock";
      return openSheet({
        title: isDm ? "Message first" : "Send it now",
        desc:
          message ||
          (isDm
            ? `Unlock this chat for ${cost} coin${cost === 1 ? "" : "s"} and say hi right away.`
            : "You're out of free interests. Grab coins and don't lose the moment."),
        chips: [
          { text: `${cost} coin${cost === 1 ? "" : "s"}`, accent: true },
          { text: `You have ${balance}` },
        ],
        primaryLabel: "Get Coins",
        onPrimary: () => {
          (window.top || window).location.href = "/coins";
        },
      });
    },
    confirmUnlockDm({ targetUser = "", cost = 3, usesFreeCredit = false, wallet = null } = {}) {
      const balance = Number(wallet?.coins ?? 0);
      if (usesFreeCredit) {
        return openSheet({
          title: `Message ${targetUser} first?`,
          desc: "Use your free first-chat unlock to say hi right now — no waiting needed.",
          chips: [{ text: "Free unlock", accent: true }],
          primaryLabel: "Say Hi Now",
          cancelLabel: "Maybe later",
        });
      }
      if (balance < cost) {
        return this.showInsufficientCoins({
          cost,
          action: "dm_unlock",
          wallet,
          message: `Skip waiting and message ${targetUser} first for ${cost} coin${cost === 1 ? "" : "s"}.`,
        }).then(() => false);
      }
      return openSheet({
        title: `Message ${targetUser} first?`,
        desc: `Unlock this chat for ${cost} coin${cost === 1 ? "" : "s"} and start talking right away.`,
        chips: [
          { text: `${cost} coin${cost === 1 ? "" : "s"}`, accent: true },
          { text: `You have ${balance}` },
        ],
        primaryLabel: `Unlock · ${cost} coin${cost === 1 ? "" : "s"}`,
        cancelLabel: "Not now",
      });
    },
  };
})();
