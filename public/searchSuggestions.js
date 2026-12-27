/**
 * MMUNSearchSuggest — Lightweight universal quick-suggestions popover for all MMUN search bars.
 * Renders cleanly into document.body using fixed coordinates so sticky/overflow headers never clip it.
 */
(function () {
  "use strict";

  const STYLE_ID = "mmun-search-suggest-styles";
  let activeInstance = null;

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .mmun-suggest-backdrop {
        position: fixed;
        inset: 0;
        z-index: 10020;
        background: transparent;
        display: none;
      }
      .mmun-suggest-menu {
        position: fixed;
        z-index: 10025;
        border-radius: 14px;
        border: 1px solid var(--mmun-sg-border, rgba(168, 85, 247, 0.35));
        background: var(--mmun-sg-bg, rgba(18, 13, 30, 0.96));
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: var(--mmun-sg-ink, #f8fafc);
        box-shadow: var(--mmun-sg-shadow, 0 18px 42px rgba(0, 0, 0, 0.48));
        padding: 6px;
        display: none;
        max-height: 280px;
        overflow-y: auto;
      }
      .mmun-suggest-menu.theme-colorful-dark {
        --mmun-sg-bg: rgba(24, 12, 39, 0.97);
        --mmun-sg-ink: #f8fafc;
        --mmun-sg-border: rgba(16, 185, 129, 0.38);
        --mmun-sg-hover: rgba(16, 185, 129, 0.18);
        --mmun-sg-mark: rgba(16, 185, 129, 0.28);
        --mmun-sg-shadow: 0 18px 42px rgba(6, 2, 16, 0.58);
      }
      .mmun-suggest-menu.theme-colorful-light,
      .mmun-suggest-menu.is-light {
        --mmun-sg-bg: rgba(246, 253, 248, 0.98);
        --mmun-sg-ink: #0f2419;
        --mmun-sg-border: rgba(16, 185, 129, 0.32);
        --mmun-sg-hover: rgba(16, 185, 129, 0.13);
        --mmun-sg-mark: rgba(16, 185, 129, 0.24);
        --mmun-sg-shadow: 0 16px 36px rgba(15, 23, 42, 0.14);
      }
      .mmun-suggest-menu.theme-simple-dark {
        --mmun-sg-bg: #141418;
        --mmun-sg-ink: #f4f4f5;
        --mmun-sg-border: rgba(255, 255, 255, 0.18);
        --mmun-sg-hover: rgba(255, 255, 255, 0.1);
        --mmun-sg-mark: rgba(255, 255, 255, 0.2);
        --mmun-sg-shadow: 0 18px 42px rgba(0, 0, 0, 0.65);
      }
      .mmun-suggest-menu.theme-simple-light {
        --mmun-sg-bg: #ffffff;
        --mmun-sg-ink: #09090b;
        --mmun-sg-border: rgba(15, 23, 42, 0.18);
        --mmun-sg-hover: rgba(15, 23, 42, 0.08);
        --mmun-sg-mark: rgba(37, 99, 235, 0.16);
        --mmun-sg-shadow: 0 16px 36px rgba(15, 23, 42, 0.14);
      }
      .mmun-suggest-menu.theme-tmt-dark {
        --mmun-sg-bg: rgba(17, 21, 31, 0.97);
        --mmun-sg-ink: #f8fafc;
        --mmun-sg-border: rgba(249, 115, 22, 0.36);
        --mmun-sg-hover: rgba(249, 115, 22, 0.18);
        --mmun-sg-mark: rgba(249, 115, 22, 0.26);
        --mmun-sg-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
      }
      .mmun-suggest-head {
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        opacity: 0.62;
        padding: 4px 10px 6px;
      }
      .mmun-suggest-item {
        width: 100%;
        border: 0;
        background: transparent;
        color: inherit;
        font-family: inherit;
        text-align: left;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        min-height: 38px;
        padding: 6px 10px;
        border-radius: 9px;
        cursor: pointer;
        transition: background-color 0.14s ease;
      }
      .mmun-suggest-item:hover,
      .mmun-suggest-item.is-active {
        background: var(--mmun-sg-hover, rgba(168, 85, 247, 0.2));
      }
      .mmun-suggest-left {
        display: flex;
        align-items: center;
        gap: 8px;
        min-width: 0;
        flex: 1 1 auto;
      }
      .mmun-suggest-icon {
        font-size: 16px !important;
        opacity: 0.72;
        flex-shrink: 0;
      }
      .mmun-suggest-label {
        font-size: 0.85rem;
        font-weight: 600;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mmun-suggest-label mark {
        background: var(--mmun-sg-mark, rgba(34, 197, 94, 0.24));
        color: inherit;
        border-radius: 3px;
        padding: 0 2px;
      }
      .mmun-suggest-meta {
        font-size: 0.72rem;
        opacity: 0.64;
        white-space: nowrap;
        flex-shrink: 0;
      }
    `;
    document.head.appendChild(style);
  }

  function resolveActiveThemeClass() {
    const html = document.documentElement;
    if (html.classList.contains("simple-light")) return "theme-simple-light";
    if (html.classList.contains("simple-dark")) return "theme-simple-dark";
    if (
      html.classList.contains("colorful-light") ||
      html.classList.contains("purple-light") ||
      html.classList.contains("light-mode")
    ) {
      return "theme-colorful-light";
    }
    if (html.classList.contains("tmt-dark")) return "theme-tmt-dark";
    return "theme-colorful-dark";
  }

  function applyThemeToMenu(menu) {
    if (!menu) return;
    const themeCls = resolveActiveThemeClass();
    menu.classList.remove(
      "is-light",
      "theme-simple-light",
      "theme-simple-dark",
      "theme-colorful-light",
      "theme-colorful-dark",
      "theme-tmt-dark"
    );
    menu.classList.add(themeCls);
    if (themeCls === "theme-simple-light" || themeCls === "theme-colorful-light") {
      menu.classList.add("is-light");
    }
  }

  function escapeHtml(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function highlightMatch(text, query) {
    const clean = String(text || "");
    const q = String(query || "").trim();
    if (!q) return escapeHtml(clean);
    const idx = clean.toLowerCase().indexOf(q.toLowerCase());
    if (idx < 0) return escapeHtml(clean);
    const before = escapeHtml(clean.slice(0, idx));
    const hit = escapeHtml(clean.slice(idx, idx + q.length));
    const after = escapeHtml(clean.slice(idx + q.length));
    return `${before}<mark>${hit}</mark>${after}`;
  }

  function normalizeItems(rawList) {
    if (!Array.isArray(rawList)) return [];
    const seen = new Set();
    const out = [];
    for (const entry of rawList) {
      if (!entry) continue;
      const obj =
        typeof entry === "string"
          ? { label: entry, value: entry, meta: "" }
          : {
              label: String(entry.label || entry.value || "").trim(),
              value: String(entry.value ?? entry.label ?? "").trim(),
              meta: String(entry.meta || "").trim(),
              icon: String(entry.icon || "north_west"),
            };
      if (!obj.label) continue;
      const key = `${obj.value.toLowerCase()}::${obj.meta.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(obj);
    }
    return out;
  }

  function ensureBackdropEl() {
    injectStyles();
    let el = document.getElementById("mmunUniversalSuggestBackdrop");
    if (!el) {
      el = document.createElement("div");
      el.id = "mmunUniversalSuggestBackdrop";
      el.className = "mmun-suggest-backdrop";
      el.setAttribute("aria-hidden", "true");
      el.addEventListener("pointerdown", (e) => {
        if (!activeInstance) return;
        const inp = activeInstance.input;
        if (inp) {
          const r = inp.getBoundingClientRect();
          if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) {
            return;
          }
        }
        e.preventDefault();
        const inst = activeInstance;
        inst.closeMenu();
        if (inp && document.activeElement === inp) {
          inp.blur();
        }
      });
      document.body.appendChild(el);
    }
    return el;
  }

  function ensureMenuEl() {
    injectStyles();
    ensureBackdropEl();
    let el = document.getElementById("mmunUniversalSuggestMenu");
    if (!el) {
      el = document.createElement("div");
      el.id = "mmunUniversalSuggestMenu";
      el.className = "mmun-suggest-menu";
      el.setAttribute("role", "listbox");
      document.body.appendChild(el);
    }
    return el;
  }

  if (typeof MutationObserver !== "undefined" && !document.documentElement.dataset.mmunSuggestThemeObserved) {
    document.documentElement.dataset.mmunSuggestThemeObserved = "1";
    const obs = new MutationObserver(() => {
      const menu = document.getElementById("mmunUniversalSuggestMenu");
      if (menu && menu.style.display === "block") {
        applyThemeToMenu(menu);
      }
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  }

  /**
   * Attach live quick-suggestions to any search <input>.
   * @param {Object} opts
   * @param {HTMLInputElement} opts.input
   * @param {HTMLInputElement|HTMLElement} [opts.anchor]
   * @param {(query: string) => Array<string|{label:string,value?:string,meta?:string,icon?:string}> | Promise<Array>} opts.getSuggestions
   * @param {(item: {label:string,value:string,meta:string}) => void} [opts.onSelect]
   * @param {number} [opts.maxItems=6]
   * @param {boolean} [opts.showOnFocus=true]
   */
  function attach(opts) {
    const input = opts?.input;
    if (!input || input.dataset.mmunSuggestAttached === "1") return;
    input.dataset.mmunSuggestAttached = "1";
    input.setAttribute("autocomplete", "off");

    const maxItems = Number(opts.maxItems || 6);
    const showOnFocus = opts.showOnFocus !== false;
    let items = [];
    let selectedIndex = -1;
    let reqSeq = 0;

    function closeMenu() {
      const menu = document.getElementById("mmunUniversalSuggestMenu");
      if (menu) {
        menu.style.display = "none";
        menu.innerHTML = "";
      }
      const backdrop = document.getElementById("mmunUniversalSuggestBackdrop");
      if (backdrop) backdrop.style.display = "none";
      if (activeInstance === instance) activeInstance = null;
      selectedIndex = -1;
    }

    function positionMenu(menu) {
      const target = opts.anchor || input.closest(".arena-search-shell, .jobs-search-field, .nounce-search-wrap, .nounce-sub-search-box, #bottomSubdiv, .tmt-search-wrap") || input;
      const rect = target.getBoundingClientRect();
      const width = Math.max(220, Math.min(window.innerWidth - 20, rect.width));
      const left = Math.max(10, Math.min(rect.left, window.innerWidth - width - 10));
      const top = Math.min(window.innerHeight - 90, rect.bottom + 6);
      menu.style.width = `${width}px`;
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    }

    function renderMenu(list, query) {
      items = list.slice(0, maxItems);
      selectedIndex = -1;
      const menu = ensureMenuEl();
      if (!items.length) {
        if (activeInstance === instance) closeMenu();
        return;
      }

      applyThemeToMenu(menu);
      positionMenu(menu);

      const headerLabel = query.trim() ? "Quick matches" : "Quick suggestions";
      menu.innerHTML = `
        <div class="mmun-suggest-head">${headerLabel}</div>
        ${items
          .map(
            (item, idx) => `
          <button type="button" class="mmun-suggest-item" data-suggest-idx="${idx}" role="option">
            <span class="mmun-suggest-left">
              <span class="material-symbols-outlined mmun-suggest-icon" aria-hidden="true">${escapeHtml(item.icon || "search")}</span>
              <span class="mmun-suggest-label">${highlightMatch(item.label, query)}</span>
            </span>
            ${item.meta ? `<span class="mmun-suggest-meta">${escapeHtml(item.meta)}</span>` : ""}
          </button>`
          )
          .join("")}
      `;

      menu.querySelectorAll(".mmun-suggest-item").forEach((btn) => {
        btn.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          const idx = Number(btn.dataset.suggestIdx);
          if (Number.isFinite(idx) && items[idx]) {
            pickItem(items[idx]);
          }
        });
      });

      const backdrop = ensureBackdropEl();
      backdrop.style.display = "block";
      menu.style.display = "block";
      activeInstance = instance;
    }

    function pickItem(item) {
      input.value = item.value;
      closeMenu();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
      if (typeof opts.onSelect === "function") {
        opts.onSelect(item);
      }
    }

    async function updateSuggestions() {
      const q = input.value || "";
      const mySeq = ++reqSeq;
      try {
        const raw = await opts.getSuggestions(q);
        if (mySeq !== reqSeq) return;
        if (document.activeElement !== input) return;
        const normalized = normalizeItems(raw);
        const qLower = q.trim().toLowerCase();
        const filtered = qLower
          ? normalized.filter(
              (x) =>
                x.label.toLowerCase().includes(qLower) ||
                x.value.toLowerCase().includes(qLower) ||
                x.meta.toLowerCase().includes(qLower)
            )
          : normalized;
        renderMenu(filtered.length ? filtered : normalized.slice(0, 4), q);
      } catch {
        // fail quietly
      }
    }

    const instance = { input, closeMenu, positionMenu };

    input.addEventListener("focus", () => {
      if (showOnFocus || input.value.trim()) {
        updateSuggestions();
      }
    });

    input.addEventListener("input", () => {
      updateSuggestions();
    });

    input.addEventListener("keydown", (e) => {
      const menu = document.getElementById("mmunUniversalSuggestMenu");
      if (!menu || menu.style.display !== "block" || !items.length) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        selectedIndex = (selectedIndex + 1) % items.length;
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        selectedIndex = (selectedIndex - 1 + items.length) % items.length;
      } else if (e.key === "Enter" && selectedIndex >= 0 && items[selectedIndex]) {
        e.preventDefault();
        e.stopPropagation();
        pickItem(items[selectedIndex]);
        return;
      } else if (e.key === "Escape") {
        closeMenu();
        return;
      } else {
        return;
      }

      menu.querySelectorAll(".mmun-suggest-item").forEach((el, idx) => {
        el.classList.toggle("is-active", idx === selectedIndex);
      });
    });

    input.addEventListener("blur", () => {
      setTimeout(() => {
        if (document.activeElement !== input && activeInstance === instance) {
          closeMenu();
        }
      }, 120);
    });

    return instance;
  }

  window.addEventListener("scroll", () => {
    if (!activeInstance) return;
    const menu = document.getElementById("mmunUniversalSuggestMenu");
    if (menu && menu.style.display === "block") {
      activeInstance.positionMenu(menu);
    }
  }, true);

  window.addEventListener("resize", () => {
    if (!activeInstance) return;
    const menu = document.getElementById("mmunUniversalSuggestMenu");
    if (menu && menu.style.display === "block") {
      activeInstance.positionMenu(menu);
    }
  });

  document.addEventListener("pointerdown", (e) => {
    if (!activeInstance) return;
    const menu = document.getElementById("mmunUniversalSuggestMenu");
    const target = e.target;
    if (menu && menu.contains(target)) return;
    if (activeInstance.input && activeInstance.input.contains(target)) return;
    activeInstance.closeMenu();
  }, true);

  window.MMUNSearchSuggest = { attach };
})();
