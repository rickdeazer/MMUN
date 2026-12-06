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
      .mmun-suggest-menu {
        position: fixed;
        z-index: 10025;
        border-radius: 14px;
        border: 1px solid rgba(168, 85, 247, 0.35);
        background: rgba(16, 14, 24, 0.96);
        backdrop-filter: blur(14px);
        -webkit-backdrop-filter: blur(14px);
        color: #f8fafc;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.48);
        padding: 6px;
        display: none;
        max-height: 280px;
        overflow-y: auto;
      }
      .mmun-suggest-menu.is-light {
        background: rgba(255, 255, 255, 0.98);
        color: #0f172a;
        border-color: rgba(107, 58, 155, 0.25);
        box-shadow: 0 16px 36px rgba(15, 23, 42, 0.14);
      }
      .mmun-suggest-head {
        font-size: 0.68rem;
        font-weight: 700;
        letter-spacing: 0.04em;
        text-transform: uppercase;
        opacity: 0.6;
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
        background: rgba(168, 85, 247, 0.2);
      }
      .mmun-suggest-menu.is-light .mmun-suggest-item:hover,
      .mmun-suggest-menu.is-light .mmun-suggest-item.is-active {
        background: rgba(107, 58, 155, 0.1);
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
        background: rgba(34, 197, 94, 0.24);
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

  function isLightModeActive() {
    const html = document.documentElement;
    return (
      html.classList.contains("simple-light") ||
      html.classList.contains("purple-light") ||
      html.classList.contains("colorful-light") ||
      html.classList.contains("light-mode")
    );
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

  function ensureMenuEl() {
    injectStyles();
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
      if (activeInstance === instance) activeInstance = null;
      selectedIndex = -1;
    }

    function positionMenu(menu) {
      const target = opts.anchor || input.closest(".jobs-search-field, .nounce-search-wrap, .nounce-sub-search-box, #bottomSubdiv, .tmt-search-wrap") || input;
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

      menu.classList.toggle("is-light", isLightModeActive());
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

  window.MMUNSearchSuggest = { attach };
})();
