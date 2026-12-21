(function () {
  const THEME_KEY = "mmun_topics_theme";
  const SAVED_KEY = "mmun_saved_topics";
  const THEME_META = {
    light: { label: "Light", color: "#faf7f2" },
    dark: { label: "Dark", color: "#080711" },
    "colorful-dark": { label: "Colorful Dark", color: "#0d0520" },
    "colorful-light": { label: "Colorful Light", color: "#fff8fc" },
  };
  const VALID_THEMES = Object.keys(THEME_META);

  const themeTrigger = document.getElementById("btThemeTrigger");
  const themeMenu = document.getElementById("btThemeMenu");
  const themeLabel = document.getElementById("btThemeLabel");

  function applyTheme(name, persist = true) {
    const next = VALID_THEMES.includes(name) ? name : "dark";
    document.documentElement.setAttribute("data-bt-theme", next);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", THEME_META[next].color);
    if (themeLabel) themeLabel.textContent = THEME_META[next].label;
    document.querySelectorAll("[data-set-bt-theme]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.setBtTheme === next);
    });
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {}
    }
  }

  let initialTheme = "dark";
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (VALID_THEMES.includes(saved)) initialTheme = saved;
  } catch {}
  applyTheme(initialTheme, false);

  function closeThemeMenu() {
    if (!themeMenu) return;
    themeMenu.classList.add("hidden");
    themeTrigger?.setAttribute("aria-expanded", "false");
  }

  themeTrigger?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!themeMenu) return;
    const willOpen = themeMenu.classList.contains("hidden");
    themeMenu.classList.toggle("hidden", !willOpen);
    themeTrigger.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });

  themeMenu?.addEventListener("click", (e) => {
    const opt = e.target.closest("[data-set-bt-theme]");
    if (!opt) return;
    applyTheme(opt.dataset.setBtTheme, true);
    closeThemeMenu();
  });

  document.addEventListener("click", (e) => {
    if (themeMenu && !themeMenu.classList.contains("hidden")) {
      if (!themeMenu.contains(e.target) && !themeTrigger?.contains(e.target)) {
        closeThemeMenu();
      }
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeThemeMenu();
  });

  /* ─── Search, Clear, Fixed Trigger & Saved Filter ─── */
  const fixedSearchBtn = document.getElementById("btFixedSearchBtn");
  const searchInput = document.getElementById("btSearchInput");
  const searchClearBtn = document.getElementById("btSearchClearBtn");
  const savedFilterBtn = document.getElementById("btSavedFilterBtn");
  const grid = document.getElementById("btTopicsGrid");
  const filterEmpty = document.getElementById("btFilterEmpty");
  const countNote = document.getElementById("btVisibleCount");
  let savedOnly = false;

  function readSavedIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return Array.isArray(raw) ? raw.map(String) : [];
    } catch {
      return [];
    }
  }

  function applyFilters() {
    if (!grid) return;
    const q = String(searchInput?.value || "").trim().toLowerCase();
    searchClearBtn?.classList.toggle("hidden", !q);
    const savedSet = savedOnly ? new Set(readSavedIds()) : null;
    const cards = Array.from(grid.querySelectorAll("[data-topic-search]"));
    let shown = 0;

    cards.forEach((card) => {
      const hay = card.getAttribute("data-topic-search") || "";
      const id = String(card.getAttribute("data-topic-id") || "");
      const visible = (!q || hay.includes(q)) && (!savedSet || savedSet.has(id));
      card.classList.toggle("hidden", !visible);
      if (visible) shown += 1;
    });

    if (countNote) {
      countNote.textContent = `${shown} ${shown === 1 ? "story" : "stories"}`;
    }

    if (filterEmpty) {
      filterEmpty.classList.toggle("hidden", shown > 0);
      if (shown === 0 && savedOnly) {
        filterEmpty.innerHTML =
          "No saved topics yet. Tap <strong>Save</strong> inside any topic to bookmark it here.";
      } else if (shown === 0) {
        filterEmpty.innerHTML =
          "No matching topics on this page. Press <strong>Go</strong> to search every published topic.";
      }
    }
  }

  fixedSearchBtn?.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => {
      searchInput.focus();
      searchInput.select();
    }, 180);
  });

  searchInput?.addEventListener("input", applyFilters);

  searchClearBtn?.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.value = "";
    applyFilters();
    searchInput.focus();
  });

  savedFilterBtn?.addEventListener("click", () => {
    savedOnly = !savedOnly;
    savedFilterBtn.classList.toggle("is-active", savedOnly);
    savedFilterBtn.setAttribute("aria-pressed", savedOnly ? "true" : "false");
    applyFilters();
  });
})();
