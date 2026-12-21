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
  const DEFAULT_AVATAR = "/Assets/media/chalk-4829602_1280.jpg";

  const toastEl = document.getElementById("trToast");

  function showToast(msg, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => toastEl.classList.add("hidden"), 2800);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeParseCount(el) {
    const raw = Number.parseInt(String(el?.textContent || "0").trim(), 10);
    return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  }

  function syncButtonHeart(btn, liked) {
    if (!btn) return;
    if (typeof window.mmunSyncHeart === "function") {
      window.mmunSyncHeart(btn, liked);
      return;
    }
    const u = btn.querySelector(".mmun-heart-img--unliked");
    const l = btn.querySelector(".mmun-heart-img--liked");
    if (u) u.classList.toggle("hidden", !!liked);
    if (l) l.classList.toggle("hidden", !liked);
  }

  function triggerHeartPop(btn) {
    if (!btn) return;
    btn.classList.remove("is-popping");
    void btn.offsetWidth;
    btn.classList.add("is-popping");
    clearTimeout(btn._popTimer);
    btn._popTimer = setTimeout(() => btn.classList.remove("is-popping"), 320);
  }

  function formatRelativeTime(iso) {
    if (!iso) return "";
    const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (diffSec < 60) return "just now";
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    const diffDay = Math.floor(diffHr / 24);
    if (diffDay < 30) return `${diffDay}d ago`;
    const diffMo = Math.floor(diffDay / 30);
    if (diffMo < 12) return `${diffMo}mo ago`;
    return `${Math.floor(diffMo / 12)}y ago`;
  }

  function readSavedIds() {
    try {
      const raw = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]");
      return Array.isArray(raw) ? raw.map(String) : [];
    } catch {
      return [];
    }
  }

  function writeSavedIds(ids) {
    try {
      localStorage.setItem(SAVED_KEY, JSON.stringify([...new Set(ids.map(String))].slice(0, 120)));
    } catch {}
  }

  async function copyTextSafely(text) {
    try {
      if (window.MMUNAndroid && typeof window.MMUNAndroid.copyToClipboard === "function") {
        window.MMUNAndroid.copyToClipboard(text);
        return true;
      }
    } catch {}
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  /* ─── 4-Mode Theme Switcher (Shared by Directory & Detail) ─── */
  function applyTheme(themeName, persist = true) {
    const next = VALID_THEMES.includes(themeName) ? themeName : "dark";
    document.documentElement.setAttribute("data-tr-theme", next);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) metaTheme.setAttribute("content", THEME_META[next].color);

    const lbl = document.getElementById("trThemeLabel");
    if (lbl) lbl.textContent = THEME_META[next].label;

    document.querySelectorAll("[data-set-tr-theme]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.setTrTheme === next);
    });

    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {}
    }
  }

  const themeTrigger = document.getElementById("trThemeTrigger");
  const themeMenu = document.getElementById("trThemeMenu");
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
    const opt = e.target.closest("[data-set-tr-theme]");
    if (!opt) return;
    applyTheme(opt.dataset.setTrTheme, true);
    closeThemeMenu();
  });

  document.addEventListener("click", (e) => {
    if (themeMenu && !themeMenu.classList.contains("hidden")) {
      if (!themeMenu.contains(e.target) && !themeTrigger?.contains(e.target)) {
        closeThemeMenu();
      }
    }
  });

  /* ─── Directory: Always-Visible Search Bar, Fixed Button & Saved Filter ─── */
  const fixedSearchBtn = document.getElementById("trFixedSearchBtn");
  const searchInput = document.getElementById("trSearchInput");
  const searchClearBtn = document.getElementById("trSearchClearBtn");
  const savedFilterBtn = document.getElementById("trSavedFilterBtn");
  const feedList = document.getElementById("trTopicsFeedList");
  const filterEmpty = document.getElementById("trFilterEmpty");
  let savedOnly = false;

  function applyDirectoryFilters() {
    if (!feedList) return;
    const q = String(searchInput?.value || "").trim().toLowerCase();
    searchClearBtn?.classList.toggle("hidden", !q);
    const savedSet = savedOnly ? new Set(readSavedIds()) : null;
    const cards = Array.from(feedList.querySelectorAll("[data-topic-search]"));
    let shown = 0;
    cards.forEach((card) => {
      const hay = card.getAttribute("data-topic-search") || "";
      const id = String(card.getAttribute("data-topic-id") || "");
      const matchQuery = !q || hay.includes(q);
      const matchSaved = !savedSet || savedSet.has(id);
      const match = matchQuery && matchSaved;
      card.classList.toggle("hidden", !match);
      if (match) shown += 1;
    });
    if (filterEmpty) {
      filterEmpty.classList.toggle("hidden", shown > 0);
      if (shown === 0 && savedOnly) {
        filterEmpty.innerHTML =
          "No saved topics yet. Tap <strong>Save</strong> inside any topic to bookmark it here.";
      } else if (shown === 0) {
        filterEmpty.innerHTML =
          "No matching topics on this page. Press <strong>Search</strong> to query all published topics.";
      }
    }
  }

  fixedSearchBtn?.addEventListener("click", () => {
    if (searchInput) {
      searchInput.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => {
        searchInput.focus();
        searchInput.select();
      }, 180);
    }
  });

  searchInput?.addEventListener("input", applyDirectoryFilters);

  searchClearBtn?.addEventListener("click", () => {
    if (!searchInput) return;
    searchInput.value = "";
    applyDirectoryFilters();
    searchInput.focus();
  });

  savedFilterBtn?.addEventListener("click", () => {
    savedOnly = !savedOnly;
    savedFilterBtn.classList.toggle("is-active", savedOnly);
    savedFilterBtn.setAttribute("aria-pressed", savedOnly ? "true" : "false");
    applyDirectoryFilters();
  });

  /* ─── Topic Detail Page Logic ─── */
  const root = document.getElementById("topicReaderApp");
  if (!root) {
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeThemeMenu();
    });
    return;
  }

  const topicId = root.dataset.topicId || "";
  const topicUrl = (root.dataset.topicUrl || window.location.href).split("#")[0];
  const topicTitle = root.dataset.topicTitle || "Campus Topic";
  const viewerUsername = (root.dataset.viewer || "").trim();
  const defaultAvatar = (root.dataset.defaultAvatar || DEFAULT_AVATAR).trim() || DEFAULT_AVATAR;

  const progressFill = document.getElementById("trReadingProgressFill");
  const bookmarkBtn = document.getElementById("topicBookmarkBtn");
  const bookmarkLabel = document.getElementById("topicBookmarkLabel");
  const tocBtn = document.getElementById("trTocBtn");
  const tocDrawer = document.getElementById("trTocDrawer");
  const tocCloseBtn = document.getElementById("trTocCloseBtn");
  const heroContribCountEl = document.getElementById("heroContribCount");

  const modalBackdrop = document.getElementById("contribModalBackdrop");
  const modalTitleEl = document.getElementById("contribModalTitle");
  const modalContextEl = document.getElementById("contribContextNote");
  const contribForm = document.getElementById("contribForm");
  const contribSectionIdInput = document.getElementById("contribSectionIdInput");
  const contribSectionNumInput = document.getElementById("contribSectionNumInput");
  const contribParentIdInput = document.getElementById("contribParentIdInput");
  const contribBodyInput = document.getElementById("contribBodyInput");
  const contribImageInput = document.getElementById("contribImageInput");
  const contribPreview = document.getElementById("contribImagePreview");
  const contribSubmitBtn = document.getElementById("contribSubmitBtn");

  // Sequence map for instant optimistic likes (prevents stale responses from overwriting rapid toggles)
  const likeSeq = new Map();
  // Active abort controllers per section drawer fetch
  const sectionFetchControllers = new Map();

  function setTotalAdditionsCount(n) {
    if (heroContribCountEl) heroContribCountEl.textContent = String(Math.max(0, Number(n) || 0));
  }

  function applySectionCount(sectionId, count) {
    const cleanId = String(sectionId || "").trim();
    if (!cleanId) return;
    const cnt = Math.max(0, Number(count) || 0);
    const el = document.querySelector(`[data-section-count="${CSS.escape(cleanId)}"]`);
    if (el) el.textContent = String(cnt);
    const pill = document.querySelector(`[data-section-pill="${CSS.escape(cleanId)}"]`);
    pill?.classList.toggle("has-contribs", cnt > 0);
  }

  function applySectionCountsMap(countsMap = {}) {
    if (!countsMap || typeof countsMap !== "object") return;
    document.querySelectorAll("[data-section-count]").forEach((el) => {
      const sid = el.dataset.sectionCount;
      if (!sid) return;
      const cnt = Number(countsMap[sid] || 0);
      applySectionCount(sid, cnt);
    });
  }

  /* ─── Optimistic Like Helper (toggles UI + count BEFORE backend responds!) ─── */
  async function runOptimisticLike({ key, btn, countEl, endpoint, requireLogin = false, loginMessage }) {
    if (!btn || !endpoint) return;
    if (requireLogin && !viewerUsername) {
      showToast(loginMessage || "Please log in to like this.", true);
      return;
    }

    const seq = (likeSeq.get(key) || 0) + 1;
    likeSeq.set(key, seq);

    const wasLiked = btn.classList.contains("is-liked");
    const prevCount = safeParseCount(countEl);
    const nextLiked = !wasLiked;
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1));

    // Toggle immediately BEFORE the backend responds
    btn.classList.toggle("is-liked", nextLiked);
    btn.setAttribute("aria-pressed", nextLiked ? "true" : "false");
    syncButtonHeart(btn, nextLiked);
    if (countEl) countEl.textContent = String(nextCount);
    triggerHeartPop(btn);

    try {
      const res = await fetch(endpoint, {
        method: "POST",
        credentials: "same-origin",
        headers: { Accept: "application/json" },
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data?.success) {
        const errMsg =
          data?.error ||
          (res.status === 401 ? loginMessage || "Please log in to like this." : "Could not update like.");
        throw new Error(errMsg);
      }
      // Only reconcile if no newer click occurred on this button
      if (likeSeq.get(key) === seq) {
        btn.classList.toggle("is-liked", Boolean(data.liked));
        btn.setAttribute("aria-pressed", data.liked ? "true" : "false");
        syncButtonHeart(btn, Boolean(data.liked));
        if (countEl && typeof data.likesCount === "number") {
          countEl.textContent = String(Math.max(0, data.likesCount));
        }
      }
    } catch (err) {
      // Revert only if no newer optimistic click superseded this one
      if (likeSeq.get(key) === seq) {
        btn.classList.toggle("is-liked", wasLiked);
        btn.setAttribute("aria-pressed", wasLiked ? "true" : "false");
        syncButtonHeart(btn, wasLiked);
        if (countEl) countEl.textContent = String(prevCount);
      }
      showToast(err?.message || "Could not update like.", true);
    }
  }

  /* ─── Reading Progress Bar ─── */
  function updateReadingProgress() {
    if (!progressFill) return;
    const docEl = document.documentElement;
    const scrollable = Math.max(1, docEl.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100));
    progressFill.style.width = `${pct.toFixed(1)}%`;
  }
  window.addEventListener("scroll", updateReadingProgress, { passive: true });
  window.addEventListener("resize", updateReadingProgress, { passive: true });
  updateReadingProgress();

  /* ─── Bookmark / Save Topic (localStorage) ─── */
  function syncBookmarkUi() {
    if (!bookmarkBtn || !topicId) return;
    const saved = readSavedIds().includes(String(topicId));
    bookmarkBtn.classList.toggle("is-saved", saved);
    bookmarkBtn.setAttribute("aria-pressed", saved ? "true" : "false");
    if (bookmarkLabel) bookmarkLabel.textContent = saved ? "Saved" : "Save";
  }
  syncBookmarkUi();

  bookmarkBtn?.addEventListener("click", () => {
    if (!topicId) return;
    const current = readSavedIds();
    const id = String(topicId);
    const exists = current.includes(id);
    const next = exists ? current.filter((x) => x !== id) : [id, ...current];
    writeSavedIds(next);
    syncBookmarkUi();
    showToast(exists ? "Removed from Saved topics" : "Saved to your Topics library!");
  });

  /* ─── Floating Table of Contents Drawer ─── */
  function closeToc() {
    tocDrawer?.classList.add("hidden");
    tocBtn?.setAttribute("aria-expanded", "false");
  }

  tocBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!tocDrawer) return;
    const willOpen = tocDrawer.classList.contains("hidden");
    tocDrawer.classList.toggle("hidden", !willOpen);
    tocBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
  });

  tocCloseBtn?.addEventListener("click", closeToc);

  /* ─── Inline Line Highlight & Copy Link ─── */
  function clearAllLineHighlights() {
    document.querySelectorAll(".tr-line-row.is-highlighted").forEach((el) => {
      el.classList.remove("is-highlighted");
    });
    document.querySelectorAll(".tr-line-actions:not(.hidden)").forEach((el) => {
      el.classList.add("hidden");
    });
  }

  function highlightLine(lineNum, { scroll = false, showActions = true, updateHash = false } = {}) {
    const cleanNum = String(lineNum || "").trim();
    if (!cleanNum) return;
    const row = document.getElementById(`line-${cleanNum}`);
    if (!row) return;

    clearAllLineHighlights();
    void row.offsetWidth;
    row.classList.add("is-highlighted");

    if (showActions) {
      const actions = row.querySelector(`[data-line-actions="${CSS.escape(cleanNum)}"]`);
      actions?.classList.remove("hidden");
    }

    if (updateHash && window.history && typeof window.history.replaceState === "function") {
      try {
        window.history.replaceState(null, "", `#line-${encodeURIComponent(cleanNum)}`);
      } catch {}
    }

    if (scroll) {
      row.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }

  /* ─── Recursive 3-Level Addition Discussion Renderer ─── */
  function renderAdditionNodeHtml(node, sectionId, sectionNumber, depth = 0) {
    const safeDepth = Math.min(2, Math.max(0, Number(depth) || 0));
    const id = String(node._id || "");
    const avatarSrc = node.authorAvatar || defaultAvatar;
    const replies = Array.isArray(node.replies) ? node.replies : [];
    const totalChildCount = replies.length;
    const isLiked = Boolean(node.isLiked);
    const likesCount = Math.max(0, Number(node.likesCount) || 0);
    const canDel = Boolean(node.canDelete);
    const replyLabel = `Reply`;
    const collapseLabel = `Hide ${totalChildCount} ${totalChildCount === 1 ? "reply" : "replies"}`;

    return `
      <div class="tr-thread-node tr-depth-${safeDepth}" data-addition-node="${escapeHtml(id)}" data-section-id="${escapeHtml(sectionId)}">
        <article class="tr-contrib-card" data-addition-id="${escapeHtml(id)}">
          <div class="tr-contrib-head">
            <div class="tr-contrib-author">
              <a class="tr-contrib-author" href="/modern/${encodeURIComponent(node.authorUsername || "")}">
                <img
                  src="${escapeHtml(avatarSrc)}"
                  alt="${escapeHtml(node.authorUsername || "User")}"
                  referrerpolicy="no-referrer"
                  onerror="this.onerror=null;this.src='${escapeHtml(defaultAvatar)}';"
                />
                <span>@${escapeHtml(node.authorUsername || "student")}</span>
              </a>
              ${node.createdAt ? `<span class="tr-contrib-time">${escapeHtml(formatRelativeTime(node.createdAt))}</span>` : ""}
            </div>
            ${canDel ? `<button type="button" class="tr-add-action-btn is-danger" data-del-addition="${escapeHtml(id)}" data-section-id="${escapeHtml(sectionId)}" data-section-number="${escapeHtml(sectionNumber)}">Delete</button>` : ""}
          </div>

          <p class="tr-contrib-body">${escapeHtml(node.body)}</p>
          ${node.imageUrl ? `<img class="tr-contrib-img" src="${escapeHtml(node.imageUrl)}" alt="Attached addition image" loading="lazy" referrerpolicy="no-referrer" />` : ""}

          <div class="tr-add-actions">
            <button
              type="button"
              class="tr-add-action-btn ${isLiked ? "is-liked" : ""}"
              data-like-addition="${escapeHtml(id)}"
              aria-pressed="${isLiked ? "true" : "false"}"
              title="Like this addition"
            >
              <span class="mmun-heart-stack mmun-heart-stack--sm" aria-hidden="true">
                <img class="mmun-heart-img mmun-heart-img--unliked${isLiked ? " hidden" : ""}" src="/Assets/MMUN-white-heart-svg.svg" alt="" />
                <img class="mmun-heart-img mmun-heart-img--liked${isLiked ? "" : " hidden"}" src="/Assets/MMUN-red-heart-svg.svg" alt="" />
              </span>
              <span class="tr-tabular" data-addition-like-count="${escapeHtml(id)}">${likesCount}</span>
            </button>

            <button
              type="button"
              class="tr-add-action-btn"
              data-reply-addition="${escapeHtml(id)}"
              data-reply-author="${escapeHtml(node.authorUsername || "student")}"
              data-section-id="${escapeHtml(sectionId)}"
              data-section-number="${escapeHtml(sectionNumber)}"
              title="Reply to @${escapeHtml(node.authorUsername || "student")}"
            >
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/reply.svg)" data-icon="reply" aria-hidden="true"></span>
              <span>${replyLabel}</span>
            </button>

            ${
              totalChildCount > 0
                ? `<button
                    type="button"
                    class="tr-add-action-btn is-collapse"
                    data-toggle-replies="${escapeHtml(id)}"
                    data-reply-count="${totalChildCount}"
                    aria-expanded="true"
                  >
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/keyboard_arrow_up.svg)" data-icon="unfold_less" aria-hidden="true"></span>
                    <span>${collapseLabel}</span>
                  </button>`
                : ""
            }
          </div>
        </article>

        ${
          totalChildCount > 0
            ? `<div class="tr-thread-children" data-replies-of="${escapeHtml(id)}">
                ${replies.map((child) => renderAdditionNodeHtml(child, sectionId, sectionNumber, safeDepth + 1)).join("")}
              </div>`
            : ""
        }
      </div>
    `;
  }

  /* ─── Live Non-Spinning Section Additions Fetch (with AbortController timeout) ─── */
  async function fetchSectionAdditions(sectionId, sectionNumber, { forceOpen = true } = {}) {
    const cleanId = String(sectionId || "").trim();
    if (!cleanId || !topicId) return;

    const drawer = document.querySelector(`[data-section-drawer="${CSS.escape(cleanId)}"]`);
    const pill = document.querySelector(`[data-section-pill="${CSS.escape(cleanId)}"]`);
    const btn = document.querySelector(`[data-toggle-section-additions="${CSS.escape(cleanId)}"]`);
    if (!drawer) return;

    const resolvedSecNum =
      String(sectionNumber || btn?.dataset.sectionNumber || "").trim() ||
      document.querySelector(`[data-section-id="${CSS.escape(cleanId)}"]`)?.getAttribute("data-section-number") ||
      "1";
    const secStr = resolvedSecNum.padStart(2, "0");

    // Abort any stale in-flight request for this exact section
    const prevCtrl = sectionFetchControllers.get(cleanId);
    if (prevCtrl) {
      try {
        prevCtrl.abort();
      } catch {}
    }
    const controller = new AbortController();
    sectionFetchControllers.set(cleanId, controller);
    const timeoutId = setTimeout(() => controller.abort(), 12000);

    pill?.classList.add("is-loading");
    if (forceOpen) {
      drawer.classList.remove("hidden");
      pill?.classList.add("is-open");
      btn?.setAttribute("aria-expanded", "true");
    }
    drawer.innerHTML = `<div class="tr-author-meta" style="padding:4px 2px;">Loading additions for section ${escapeHtml(secStr)}...</div>`;

    try {
      const res = await fetch(
        `/api/topics/${encodeURIComponent(topicId)}/additions?sectionId=${encodeURIComponent(cleanId)}`,
        {
          credentials: "same-origin",
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        },
      );
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Could not load additions.");
      }

      if (data.sectionCounts) applySectionCountsMap(data.sectionCounts);
      if (typeof data.totalCount === "number") setTotalAdditionsCount(data.totalCount);

      const items = Array.isArray(data.additions) ? data.additions : [];
      const headerHtml = `
        <div class="tr-sec-drawer-head">
          <div class="tr-sec-drawer-title">
            <span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;--mmun-icon:url(/Assets/navbutton-svgs/forum.svg)" data-icon="forum" aria-hidden="true"></span>
            <span>Section ${escapeHtml(secStr)} · ${items.length} thread${items.length === 1 ? "" : "s"}</span>
          </div>
          <div class="tr-sec-drawer-actions">
            <button type="button" class="tr-sec-mini-btn" data-refresh-section="${escapeHtml(cleanId)}" data-section-number="${escapeHtml(resolvedSecNum)}" title="Refresh additions">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/refresh.svg)" data-icon="refresh" aria-hidden="true"></span>
              <span>Refresh</span>
            </button>
            <button type="button" class="tr-sec-mini-btn is-primary" data-open-add data-section-id="${escapeHtml(cleanId)}" data-section-number="${escapeHtml(resolvedSecNum)}" data-parent-id="">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/add.svg)" data-icon="add" aria-hidden="true"></span>
              <span>Add</span>
            </button>
          </div>
        </div>
      `;

      const listHtml = items.length
        ? items.map((node) => renderAdditionNodeHtml(node, cleanId, resolvedSecNum, 0)).join("")
        : `<div class="tr-author-meta" style="padding:6px 2px;">No additions on section ${escapeHtml(secStr)} yet. Tap <strong>+</strong> to start the discussion!</div>`;

      drawer.innerHTML = headerHtml + listHtml;
    } catch (err) {
      if (err?.name === "AbortError" && sectionFetchControllers.get(cleanId) !== controller) {
        return;
      }
      const msg =
        err?.name === "AbortError"
          ? "Request timed out. Tap Refresh to try again."
          : err?.message || "Could not load additions.";
      drawer.innerHTML = `
        <div class="tr-sec-drawer-head">
          <span class="tr-author-meta" style="color:var(--tr-danger);">${escapeHtml(msg)}</span>
          <button type="button" class="tr-sec-mini-btn" data-refresh-section="${escapeHtml(cleanId)}" data-section-number="${escapeHtml(resolvedSecNum)}">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/refresh.svg)" data-icon="refresh" aria-hidden="true"></span>
            <span>Retry</span>
          </button>
        </div>
      `;
    } finally {
      clearTimeout(timeoutId);
      if (sectionFetchControllers.get(cleanId) === controller) {
        sectionFetchControllers.delete(cleanId);
        pill?.classList.remove("is-loading");
      }
    }
  }

  /* ─── Targeted Add / Reply Modal ─── */
  function openAddModal({ sectionId = "", sectionNumber = "", parentAdditionId = "", replyAuthor = "" } = {}) {
    if (!viewerUsername) {
      showToast("Please log in to add or reply.", true);
      setTimeout(() => {
        window.location.href = "/login";
      }, 900);
      return;
    }
    if (!modalBackdrop) return;
    if (contribSectionIdInput) contribSectionIdInput.value = String(sectionId || "");
    if (contribSectionNumInput) contribSectionNumInput.value = String(sectionNumber || "");
    if (contribParentIdInput) contribParentIdInput.value = String(parentAdditionId || "");

    const secStr = sectionNumber ? String(sectionNumber).padStart(2, "0") : "";
    if (parentAdditionId) {
      if (modalTitleEl) modalTitleEl.textContent = `Reply to @${replyAuthor || "member"}`;
      if (modalContextEl) {
        modalContextEl.textContent = secStr
          ? `Replying in Section ${secStr} discussion thread`
          : "Replying to this addition";
      }
      if (contribSubmitBtn) contribSubmitBtn.textContent = "Post Reply";
    } else {
      if (modalTitleEl) {
        modalTitleEl.textContent = secStr ? `Add to Section ${secStr}` : "Add to Section";
      }
      if (modalContextEl) {
        modalContextEl.textContent = secStr
          ? `Your addition will attach directly to Section ${secStr}.`
          : "";
      }
      if (contribSubmitBtn) contribSubmitBtn.textContent = "Post Addition";
    }

    modalBackdrop.classList.remove("hidden");
    setTimeout(() => contribBodyInput?.focus(), 40);
  }

  function closeContribModal() {
    modalBackdrop?.classList.add("hidden");
  }

  /* ─── Global Delegated Clicks on Topic Reader ─── */
  document.addEventListener("click", async (e) => {
    if (tocDrawer && !tocDrawer.classList.contains("hidden")) {
      if (!tocDrawer.contains(e.target) && !tocBtn?.contains(e.target)) {
        closeToc();
      }
    }

    // Whole-topic Like button (optimistic!)
    const topicLikeTarget = e.target.closest("#topicLikeBtn");
    if (topicLikeTarget) {
      const cntEl = topicLikeTarget.querySelector(".tr-like-count");
      await runOptimisticLike({
        key: `topic:${topicId}`,
        btn: topicLikeTarget,
        countEl: cntEl,
        endpoint: `/api/topics/${encodeURIComponent(topicId)}/like`,
        requireLogin: true,
        loginMessage: "Log in to appreciate this topic.",
      });
      return;
    }

    // Per-section Like button (GUEST-CAPABLE & optimistic!)
    const secLikeBtn = e.target.closest("[data-like-section]");
    if (secLikeBtn) {
      const secId = secLikeBtn.dataset.likeSection;
      const cntEl = secLikeBtn.querySelector(`[data-section-like-count="${CSS.escape(secId)}"]`);
      await runOptimisticLike({
        key: `section:${secId}`,
        btn: secLikeBtn,
        countEl: cntEl,
        endpoint: `/api/topics/${encodeURIComponent(topicId)}/sections/${encodeURIComponent(secId)}/like`,
        requireLogin: false,
      });
      return;
    }

    // Per-addition Like button (logged-in & optimistic!)
    const addLikeBtn = e.target.closest("[data-like-addition]");
    if (addLikeBtn) {
      const addId = addLikeBtn.dataset.likeAddition;
      const cntEl = addLikeBtn.querySelector(`[data-addition-like-count="${CSS.escape(addId)}"]`);
      await runOptimisticLike({
        key: `addition:${addId}`,
        btn: addLikeBtn,
        countEl: cntEl,
        endpoint: `/api/topics/${encodeURIComponent(topicId)}/additions/${encodeURIComponent(addId)}/like`,
        requireLogin: true,
        loginMessage: "Log in to like additions.",
      });
      return;
    }

    // Toggle collapse/expand on nested reply chains
    const toggleRepliesBtn = e.target.closest("[data-toggle-replies]");
    if (toggleRepliesBtn) {
      const parentId = toggleRepliesBtn.dataset.toggleReplies;
      const count = Number(toggleRepliesBtn.dataset.replyCount || 0);
      const wrap = document.querySelector(`[data-replies-of="${CSS.escape(parentId)}"]`);
      if (!wrap) return;
      const willHide = !wrap.classList.contains("hidden");
      wrap.classList.toggle("hidden", willHide);
      toggleRepliesBtn.setAttribute("aria-expanded", willHide ? "false" : "true");
      const icon = toggleRepliesBtn.querySelector(".material-symbols-outlined");
      const label = toggleRepliesBtn.querySelector("span:last-child");
      if (icon) {
        const nextIcon = willHide ? "unfold_more" : "unfold_less";
        if (typeof window.mmunSetIcon === "function") {
          window.mmunSetIcon(icon, nextIcon);
        } else {
          icon.setAttribute("data-icon", nextIcon);
          icon.style.setProperty("--mmun-icon", `url(/Assets/navbutton-svgs/${nextIcon}.svg)`);
        }
      }
      if (label) {
        label.textContent = willHide
          ? `Show ${count} ${count === 1 ? "reply" : "replies"}`
          : `Hide ${count} ${count === 1 ? "reply" : "replies"}`;
      }
      return;
    }

    // Open Add modal for a section (+)
    const openAddBtn = e.target.closest("[data-open-add]");
    if (openAddBtn) {
      openAddModal({
        sectionId: openAddBtn.dataset.sectionId || "",
        sectionNumber: openAddBtn.dataset.sectionNumber || "",
        parentAdditionId: openAddBtn.dataset.parentId || "",
      });
      return;
    }

    // Open Reply modal for a specific addition
    const replyBtn = e.target.closest("[data-reply-addition]");
    if (replyBtn) {
      openAddModal({
        sectionId: replyBtn.dataset.sectionId || "",
        sectionNumber: replyBtn.dataset.sectionNumber || "",
        parentAdditionId: replyBtn.dataset.replyAddition || "",
        replyAuthor: replyBtn.dataset.replyAuthor || "",
      });
      return;
    }

    const closeBtn = e.target.closest("[data-close-contrib]");
    if (closeBtn) {
      closeContribModal();
      return;
    }

    // Toggle section additions drawer (chevron button)
    const toggleSecBtn = e.target.closest("[data-toggle-section-additions]");
    if (toggleSecBtn) {
      const secId = toggleSecBtn.dataset.toggleSectionAdditions;
      const secNum = toggleSecBtn.dataset.sectionNumber || "";
      const drawer = document.querySelector(`[data-section-drawer="${CSS.escape(secId)}"]`);
      const pill = document.querySelector(`[data-section-pill="${CSS.escape(secId)}"]`);
      const isOpen = drawer && !drawer.classList.contains("hidden");
      if (isOpen) {
        drawer.classList.add("hidden");
        pill?.classList.remove("is-open");
        pill?.classList.remove("is-loading");
        toggleSecBtn.setAttribute("aria-expanded", "false");
        const prevCtrl = sectionFetchControllers.get(secId);
        if (prevCtrl) {
          try {
            prevCtrl.abort();
          } catch {}
          sectionFetchControllers.delete(secId);
        }
      } else {
        await fetchSectionAdditions(secId, secNum, { forceOpen: true });
      }
      return;
    }

    // Refresh section drawer
    const refreshSecBtn = e.target.closest("[data-refresh-section]");
    if (refreshSecBtn) {
      await fetchSectionAdditions(
        refreshSecBtn.dataset.refreshSection,
        refreshSecBtn.dataset.sectionNumber || "",
        { forceOpen: true },
      );
      return;
    }

    // Delete single addition (two-tap confirm)
    const delAddBtn = e.target.closest("[data-del-addition]");
    if (delAddBtn) {
      const addId = delAddBtn.dataset.delAddition;
      const secId = delAddBtn.dataset.sectionId || "";
      const secNum = delAddBtn.dataset.sectionNumber || "";
      if (!addId) return;
      if (delAddBtn.dataset.armed !== "1") {
        delAddBtn.dataset.armed = "1";
        delAddBtn.classList.add("is-armed");
        delAddBtn.textContent = "Confirm?";
        setTimeout(() => {
          if (delAddBtn.isConnected) {
            delAddBtn.dataset.armed = "";
            delAddBtn.classList.remove("is-armed");
            delAddBtn.textContent = "Delete";
          }
        }, 3000);
        return;
      }
      try {
        const res = await fetch(
          `/api/topics/${encodeURIComponent(topicId)}/additions/${encodeURIComponent(addId)}`,
          { method: "DELETE", credentials: "same-origin", headers: { Accept: "application/json" } },
        );
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Could not delete addition.");
        setTotalAdditionsCount(data.totalCount);
        if (secId) applySectionCount(secId, data.sectionCount);
        showToast("Addition deleted");
        if (secId) {
          await fetchSectionAdditions(secId, secNum, { forceOpen: true });
        }
      } catch (err) {
        showToast(err?.message || "Delete failed", true);
      }
      return;
    }

    // TOC jump
    const tocJump = e.target.closest("[data-toc-jump]");
    if (tocJump) {
      closeToc();
      highlightLine(tocJump.dataset.tocJump, { scroll: true, showActions: true, updateHash: true });
      return;
    }

    // Inline section number click → highlight & Copy link popover
    const refBtn = e.target.closest("[data-line-ref]");
    if (refBtn) {
      const lineNum = refBtn.dataset.lineRef;
      const row = document.getElementById(`line-${lineNum}`);
      const alreadyActive = row?.classList.contains("is-highlighted");
      if (alreadyActive) {
        clearAllLineHighlights();
        if (window.history?.replaceState) {
          try {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          } catch {}
        }
      } else {
        highlightLine(lineNum, { scroll: false, showActions: true, updateHash: true });
      }
      return;
    }

    const copyBtn = e.target.closest("[data-copy-line]");
    if (copyBtn) {
      const lineNum = copyBtn.dataset.copyLine;
      const sectionLink = `${topicUrl}#line-${encodeURIComponent(lineNum)}`;
      const copied = await copyTextSafely(sectionLink);
      showToast(copied ? `Section ${String(lineNum).padStart(2, "0")} link copied!` : sectionLink);
      return;
    }

    const dismissBtn = e.target.closest("[data-dismiss-line]");
    if (dismissBtn) {
      clearAllLineHighlights();
      return;
    }

    // Share topic (top bar + bottom action bar)
    const shareTarget = e.target.closest("#topicShareBtn, [data-share-topic]");
    if (shareTarget) {
      if (window.MMUNAndroid && typeof window.MMUNAndroid.shareContent === "function") {
        try {
          window.MMUNAndroid.shareContent(topicTitle, topicUrl);
          return;
        } catch {}
      }
      if (navigator.share) {
        try {
          await navigator.share({ title: topicTitle, text: topicTitle, url: topicUrl });
          return;
        } catch (err) {
          if (err?.name === "AbortError") return;
        }
      }
      const ok = await copyTextSafely(topicUrl);
      showToast(ok ? "Topic link copied to clipboard" : topicUrl);
      return;
    }

    // Owner delete topic (all 3 buttons: draft banner, hero bar, bottom action bar)
    const delTopicBtn = e.target.closest("[data-delete-topic-btn]");
    if (delTopicBtn) {
      if (delTopicBtn.dataset.armed !== "1") {
        delTopicBtn.dataset.armed = "1";
        delTopicBtn.classList.add("is-armed");
        const labelSpan = delTopicBtn.querySelector("span:last-child");
        const originalText = labelSpan ? labelSpan.textContent : delTopicBtn.textContent;
        delTopicBtn.dataset.origLabel = originalText || "";
        if (labelSpan && labelSpan.className !== "material-symbols-outlined") {
          labelSpan.textContent = "Confirm?";
        } else if (!delTopicBtn.querySelector(".material-symbols-outlined")) {
          delTopicBtn.textContent = "Confirm?";
        } else {
          delTopicBtn.setAttribute("title", "Tap again to permanently delete");
        }
        setTimeout(() => {
          if (delTopicBtn.isConnected) {
            delTopicBtn.dataset.armed = "";
            delTopicBtn.classList.remove("is-armed");
            const restore = delTopicBtn.dataset.origLabel || "Delete";
            if (labelSpan && labelSpan.className !== "material-symbols-outlined") {
              labelSpan.textContent = restore;
            } else if (!delTopicBtn.querySelector(".material-symbols-outlined")) {
              delTopicBtn.textContent = restore;
            } else {
              delTopicBtn.setAttribute("title", "Delete topic");
            }
          }
        }, 3200);
        return;
      }
      try {
        const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}`, {
          method: "DELETE",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Delete failed");
        showToast("Topic deleted");
        setTimeout(() => {
          window.location.href = "/userProfile";
        }, 650);
      } catch (err) {
        showToast(err?.message || "Could not delete topic", true);
      }
    }
  });

  modalBackdrop?.addEventListener("click", (e) => {
    if (e.target === modalBackdrop) closeContribModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeThemeMenu();
      closeToc();
      closeContribModal();
    }
  });

  // Scroll to & highlight referenced section when opening a link with #line-N
  function handleHashHighlight() {
    const match = String(window.location.hash || "").match(/^#line-(\d+)$/);
    if (match) {
      setTimeout(() => {
        highlightLine(match[1], { scroll: true, showActions: true, updateHash: false });
      }, 120);
    }
  }
  handleHashHighlight();
  window.addEventListener("hashchange", handleHashHighlight);

  // Preview image attachment
  contribImageInput?.addEventListener("change", () => {
    const file = contribImageInput.files?.[0];
    if (!file) {
      contribPreview?.classList.add("hidden");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (contribPreview) {
        contribPreview.src = String(reader.result || "");
        contribPreview.classList.remove("hidden");
      }
    };
    reader.readAsDataURL(file);
  });

  // Submit targeted addition / reply using shared uploadWithProgress controller
  contribForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const body = String(contribBodyInput?.value || "").trim();
    if (!body) {
      showToast("Write your addition or reply first.", true);
      return;
    }
    const chosenSectionId = String(contribSectionIdInput?.value || "").trim();
    const chosenSectionNum = String(contribSectionNumInput?.value || "").trim();
    const chosenParentId = String(contribParentIdInput?.value || "").trim();

    const fd = new FormData();
    fd.append("body", body);
    if (chosenSectionId) fd.append("sectionId", chosenSectionId);
    if (chosenSectionNum) fd.append("sectionNumber", chosenSectionNum);
    if (chosenParentId) fd.append("parentAdditionId", chosenParentId);
    if (contribImageInput?.files?.[0]) fd.append("image", contribImageInput.files[0]);

    const prevBtnText = contribSubmitBtn?.textContent || "Post Addition";
    if (contribSubmitBtn) {
      contribSubmitBtn.disabled = true;
      contribSubmitBtn.textContent = "Posting...";
    }

    try {
      const endpoint = `/api/topics/${encodeURIComponent(topicId)}/additions`;
      let data = null;
      if (typeof window.uploadWithProgress === "function") {
        const result = await window.uploadWithProgress({
          url: endpoint,
          method: "POST",
          body: fd,
          label: chosenParentId ? "Posting reply..." : "Posting addition...",
          processingLabel: "Saving...",
        });
        data = result?.data;
        if (!result?.ok || !data?.success) {
          throw new Error(data?.error || "Could not post addition.");
        }
      } else {
        const res = await fetch(endpoint, {
          method: "POST",
          credentials: "same-origin",
          headers: { Accept: "application/json" },
          body: fd,
        });
        try {
          data = await res.json();
        } catch {
          data = null;
        }
        if (!res.ok || !data?.success) {
          throw new Error(data?.error || "Could not post addition.");
        }
      }

      const targetSecId = data?.addition?.sectionId || chosenSectionId;
      const targetSecNum = String(data?.addition?.sectionNumber || chosenSectionNum || "1");
      if (typeof data?.totalCount === "number") setTotalAdditionsCount(data.totalCount);
      if (targetSecId && typeof data?.sectionCount === "number") {
        applySectionCount(targetSecId, data.sectionCount);
      }

      contribForm.reset();
      contribPreview?.classList.add("hidden");
      closeContribModal();
      showToast(chosenParentId ? "Reply posted!" : "Addition posted!");

      if (targetSecId) {
        await fetchSectionAdditions(targetSecId, targetSecNum, { forceOpen: true });
      }
    } catch (err) {
      showToast(err?.message || "Failed to submit.", true);
    } finally {
      if (contribSubmitBtn) {
        contribSubmitBtn.disabled = false;
        contribSubmitBtn.textContent = prevBtnText;
      }
    }
  });
})();
