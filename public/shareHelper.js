(function initMMUNShareHelper() {
  if (window.MMUNShare) return;

  function _slugify(val, maxLen) {
    const limit = typeof maxLen === "number" ? maxLen : 48;
    return String(val || "")
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, limit)
      .replace(/-+$/g, "");
  }

  function _formatArenaDateSlug(dateVal) {
    if (!dateVal) return "upcoming";
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) {
      return _slugify(String(dateVal), 24) || "upcoming";
    }
    const months = [
      "jan", "feb", "mar", "apr", "may", "jun",
      "jul", "aug", "sep", "oct", "nov", "dec",
    ];
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${months[d.getMonth()] || "mon"}-${day}`;
  }

  function _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _buildLocalFallback({ type, id, title, date, text }) {
    const t = String(type || "").trim().toLowerCase();
    const cleanId = encodeURIComponent(String(id || "").trim());
    const origin = window.location.origin || "";
    let path = "";

    if (t === "user") {
      path = `/modern/${cleanId}`;
    } else if (t === "arena") {
      path = `/modern/arena/${cleanId}/${_formatArenaDateSlug(date)}`;
    } else if (t === "post") {
      const slug = _slugify(title || "campus-post", 42) || "campus-post";
      path = `/modern/post/${cleanId}/${slug}`;
    } else if (t === "job") {
      const slug = _slugify(title || "opportunity", 48) || "opportunity";
      path = `/modern/job/${cleanId}/${slug}`;
    } else if (t === "mabs") {
      const slug = _slugify(title || "listing", 48) || "listing";
      path = `/modern/mabs/${cleanId}/${slug}`;
    } else if (t === "group") {
      const slug = _slugify(title || "group", 48) || "group";
      path = `/modern/group/${cleanId}/${slug}`;
    } else if (t === "tmt") {
      const slug = _slugify(title || "trip", 44) || "trip";
      path = `/modern/tmt/${cleanId}/${slug}`;
    } else if (t === "file") {
      const slug = _slugify(title || "study-notes", 56) || "study-notes";
      path = `/modern/file/${cleanId}/${slug}`;
    } else {
      path = "/home";
    }

    return {
      type: t || "post",
      id: String(id || "").trim(),
      path,
      url: `${origin}${path}`,
      title: title || "Check this out on MMUN!",
      text: text || "Tap to open on MMUN",
    };
  }

  function _showToast(msg, tone) {
    const existing = document.getElementById("mmun-share-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "mmun-share-toast";
    el.textContent = msg;
    const bg = tone === "error" ? "#dc2626" : "#059669";
    el.style.cssText =
      "position:fixed;bottom:26px;left:50%;transform:translateX(-50%);z-index:2147483005;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:12px;color:#fff;" +
      "font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-weight:700;font-size:13px;" +
      `pointer-events:none;background:${bg};box-shadow:0 10px 28px rgba(0,0,0,0.45);`;
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 2800);
  }

  async function _copyText(text) {
    if (window.AndroidInterface && typeof window.AndroidInterface.copyToClipboard === "function") {
      try {
        window.AndroidInterface.copyToClipboard(String(text || ""));
        return true;
      } catch {
        // Fallback below
      }
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const copied = document.execCommand("copy");
      ta.remove();
      return copied;
    } catch {
      return false;
    }
  }

  async function getShareLink(params = {}) {
    const { type, id, title = "", date = "", text = "" } = params;
    const fallback = _buildLocalFallback({ type, id, title, date, text });
    if (!id || (!/^[a-fA-F0-9]{24}$/.test(String(id)) && String(type) !== "user")) {
      return fallback;
    }
    try {
      const res = await fetch("/share/link", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, title, date }),
      });
      if (!res.ok) return fallback;
      const data = await res.json();
      if (data && data.success && data.url) {
        return {
          type: data.type || fallback.type,
          id: data.id || fallback.id,
          path: data.path || fallback.path,
          url: data.url,
          title: data.title || fallback.title,
          text: data.text || fallback.text,
        };
      }
      return fallback;
    } catch {
      return fallback;
    }
  }

  async function nativeShare(params = {}, preloadedLink = null) {
    try {
      const linkInfo = preloadedLink || (await getShareLink(params));
      const { url, title, text } = linkInfo;

      if (window.AndroidInterface && typeof window.AndroidInterface.shareContent === "function") {
        try {
          window.AndroidInterface.shareContent(title, url);
          if (typeof params.onDone === "function") params.onDone(linkInfo, "android");
          return linkInfo;
        } catch {
          // Fall through to Web Share / clipboard
        }
      }

      if (navigator.share) {
        try {
          await navigator.share({ title, text, url });
          if (typeof params.onDone === "function") params.onDone(linkInfo, "webshare");
          return linkInfo;
        } catch (err) {
          if (err && err.name === "AbortError") {
            return linkInfo;
          }
        }
      }

      const copied = await _copyText(url);
      _showToast(
        copied ? "System share unavailable — link copied" : url,
        "success",
      );
      if (typeof params.onDone === "function") params.onDone(linkInfo, "clipboard");
      return linkInfo;
    } catch {
      _showToast("Could not open share options right now.", "error");
      return null;
    }
  }

  async function copyLink(params = {}, preloadedLink = null) {
    try {
      const linkInfo = preloadedLink || (await getShareLink(params));
      const copied = await _copyText(linkInfo.url);
      if (copied) {
        _showToast("Link copied to clipboard", "success");
      } else {
        _showToast(linkInfo.url, "success");
      }
      if (typeof params.onDone === "function") params.onDone(linkInfo, "clipboard");
      return linkInfo;
    } catch {
      _showToast("Could not copy link right now.", "error");
      return null;
    }
  }

  function ensureShareSheetStyles() {
    if (document.getElementById("mmun-share-sheet-styles")) return;
    const style = document.createElement("style");
    style.id = "mmun-share-sheet-styles";
    style.textContent = `
      #mmunShareSheetBackdrop {
        position: fixed;
        inset: 0;
        z-index: 2147483002;
        background: rgba(5, 8, 15, 0.72);
        backdrop-filter: blur(6px);
        display: flex;
        align-items: flex-end;
        justify-content: center;
        padding: 0;
        opacity: 0;
        transition: opacity 0.18s ease;
      }
      #mmunShareSheetBackdrop.is-open {
        opacity: 1;
      }
      @media (min-width: 640px) {
        #mmunShareSheetBackdrop {
          align-items: center;
          padding: 20px;
        }
      }
      #mmunShareSheet {
        width: 100%;
        max-width: 480px;
        max-height: 86dvh;
        background: #0f172a;
        color: #f8fafc;
        border-radius: 22px 22px 0 0;
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.65);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        font-family: 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif;
        transform: translateY(18px);
        transition: transform 0.2s cubic-bezier(0.16, 1, 0.3, 1);
      }
      #mmunShareSheetBackdrop.is-open #mmunShareSheet {
        transform: translateY(0);
      }
      @media (min-width: 640px) {
        #mmunShareSheet {
          border-radius: 20px;
          max-height: 78dvh;
        }
      }
      .mmun-share-handle {
        width: 40px;
        height: 4px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.38);
        margin: 10px auto 2px;
        flex-shrink: 0;
      }
      @media (min-width: 640px) {
        .mmun-share-handle { display: none; }
      }
      .mmun-share-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 12px 16px 10px;
      }
      .mmun-share-title {
        font-size: 16px;
        font-weight: 700;
        margin: 0;
        color: #f8fafc;
      }
      .mmun-share-close {
        min-width: 40px;
        min-height: 40px;
        border-radius: 50%;
        border: none;
        background: rgba(255, 255, 255, 0.08);
        color: #e2e8f0;
        font-size: 18px;
        cursor: pointer;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }
      .mmun-share-close:hover { background: rgba(255, 255, 255, 0.16); }
      .mmun-share-search-wrap {
        padding: 0 16px 10px;
      }
      .mmun-share-search {
        width: 100%;
        height: 42px;
        padding: 0 14px;
        border-radius: 12px;
        border: none;
        background: rgba(255, 255, 255, 0.08);
        color: #f8fafc;
        font-size: 14px;
        outline: none;
        box-sizing: border-box;
      }
      .mmun-share-search::placeholder { color: #94a3b8; }
      .mmun-share-search:focus {
        background: rgba(255, 255, 255, 0.12);
        box-shadow: 0 0 0 2px rgba(16, 185, 129, 0.45);
      }
      .mmun-share-users-list {
        flex: 1;
        min-height: 180px;
        max-height: 320px;
        overflow-y: auto;
        padding: 4px 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
      }
      .mmun-share-user-row {
        width: 100%;
        min-height: 54px;
        padding: 8px 10px;
        border: none;
        border-radius: 12px;
        background: transparent;
        color: #f8fafc;
        display: flex;
        align-items: center;
        gap: 12px;
        text-align: left;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .mmun-share-user-row:hover { background: rgba(255, 255, 255, 0.06); }
      .mmun-share-user-row.is-selected { background: rgba(16, 185, 129, 0.16); }
      .mmun-share-avatar {
        width: 40px;
        height: 40px;
        border-radius: 50%;
        object-fit: cover;
        background: #1e293b;
        flex-shrink: 0;
      }
      .mmun-share-user-info {
        flex: 1;
        min-width: 0;
      }
      .mmun-share-user-name {
        display: block;
        font-size: 14px;
        font-weight: 600;
        color: #f8fafc;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mmun-share-user-meta {
        display: block;
        font-size: 12px;
        color: #94a3b8;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }
      .mmun-share-check {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        border: 2px solid rgba(148, 163, 184, 0.45);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        font-size: 14px;
        color: transparent;
        transition: all 0.15s ease;
      }
      .mmun-share-user-row.is-selected .mmun-share-check {
        background: #10b981;
        border-color: #10b981;
        color: #052e16;
        font-weight: 800;
      }
      .mmun-share-empty {
        padding: 28px 16px;
        text-align: center;
        font-size: 13px;
        color: #94a3b8;
      }
      .mmun-share-sendbar {
        padding: 10px 16px;
        background: rgba(15, 23, 42, 0.96);
        display: flex;
        gap: 8px;
        align-items: center;
      }
      .mmun-share-sendbar.hidden { display: none; }
      .mmun-share-note {
        flex: 1;
        height: 40px;
        padding: 0 12px;
        border-radius: 10px;
        border: none;
        background: rgba(255, 255, 255, 0.09);
        color: #f8fafc;
        font-size: 13px;
        outline: none;
      }
      .mmun-share-note::placeholder { color: #94a3b8; }
      .mmun-share-send-btn {
        height: 40px;
        padding: 0 18px;
        border-radius: 10px;
        border: none;
        background: #10b981;
        color: #052e16;
        font-weight: 700;
        font-size: 13.5px;
        cursor: pointer;
        white-space: nowrap;
      }
      .mmun-share-send-btn:disabled {
        opacity: 0.6;
        cursor: wait;
      }
      .mmun-share-footer {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 10px;
        padding: 12px 16px 16px;
        background: rgba(2, 6, 23, 0.52);
      }
      .mmun-share-footer-btn {
        min-height: 44px;
        padding: 0 14px;
        border-radius: 12px;
        border: none;
        background: rgba(255, 255, 255, 0.09);
        color: #f8fafc;
        font-size: 13.5px;
        font-weight: 600;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }
      .mmun-share-footer-btn:hover { background: rgba(255, 255, 255, 0.16); }
    `;
    document.head.appendChild(style);
  }

  let _contactsCache = null; // { users: [], fetchedAt: number }
  let _contactsPromise = null;
  const CONTACTS_TTL_MS = 5 * 60 * 1000;
  const CONTACTS_STALE_MS = 45 * 1000;

  async function _fetchChatContacts(query = "", { background = false } = {}) {
    const cleanQ = String(query || "").trim();
    if (!cleanQ && _contactsPromise) {
      return _contactsPromise;
    }
    const url = cleanQ ? `/share/targets?q=${encodeURIComponent(cleanQ)}` : "/share/targets";
    const opts = {
      credentials: "same-origin",
      ...(background ? { priority: "low" } : {}),
    };

    const run = fetch(url, opts)
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json().catch(() => null);
        const list = Array.isArray(data?.users) ? data.users : [];
        if (!cleanQ && data?.success) {
          _contactsCache = { users: list, fetchedAt: Date.now() };
        }
        return list;
      })
      .catch(() => null)
      .finally(() => {
        if (!cleanQ) _contactsPromise = null;
      });

    if (!cleanQ) {
      _contactsPromise = run;
    }
    return run;
  }

  function prefetchContacts() {
    if (_contactsCache && Date.now() - _contactsCache.fetchedAt < CONTACTS_STALE_MS) {
      return Promise.resolve(_contactsCache.users);
    }
    return _fetchChatContacts("", { background: true });
  }

  function _scheduleSlowBackgroundPrefetch() {
    const path = String(window.location.pathname || "").toLowerCase();
    if (path === "/login" || path === "/signup" || path === "/") return;
    const kickOff = () => {
      // Wait gently so critical first paint, posts, and media load unimpeded
      setTimeout(() => {
        prefetchContacts();
      }, 1600);
    };
    const startIdle = () => {
      if (typeof window.requestIdleCallback === "function") {
        window.requestIdleCallback(() => kickOff(), { timeout: 4500 });
      } else {
        setTimeout(kickOff, 1400);
      }
    };
    if (document.readyState === "complete") {
      startIdle();
    } else {
      window.addEventListener("load", startIdle, { once: true });
    }
  }
  _scheduleSlowBackgroundPrefetch();

  async function shareItem(params = {}) {
    const { triggerEl, onDone } = params;
    if (triggerEl) triggerEl.disabled = true;

    ensureShareSheetStyles();

    const existingBackdrop = document.getElementById("mmunShareSheetBackdrop");
    if (existingBackdrop) existingBackdrop.remove();

    let resolvedLink = _buildLocalFallback(params);
    const linkPromise = getShareLink(params).then((info) => {
      if (info && info.url) resolvedLink = info;
      return resolvedLink;
    });

    const backdrop = document.createElement("div");
    backdrop.id = "mmunShareSheetBackdrop";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "Forward to Chats");

    backdrop.innerHTML = `
      <div id="mmunShareSheet">
        <div class="mmun-share-handle"></div>
        <div class="mmun-share-header">
          <h3 class="mmun-share-title">Forward to chat</h3>
          <button type="button" class="mmun-share-close" aria-label="Close share sheet">✕</button>
        </div>

        <div class="mmun-share-search-wrap">
          <input type="search" class="mmun-share-search" placeholder="Search people you chat with..." autocomplete="off" />
        </div>

        <div class="mmun-share-users-list">
          <div class="mmun-share-empty">Loading chat contacts...</div>
        </div>

        <div class="mmun-share-sendbar hidden">
          <input type="text" class="mmun-share-note" maxlength="220" placeholder="Add a message (optional)..." />
          <button type="button" class="mmun-share-send-btn">Send</button>
        </div>

        <div class="mmun-share-footer">
          <button type="button" class="mmun-share-footer-btn mmun-copy-link-btn">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span class="mmun-copy-label">Copy link</span>
          </button>
          <button type="button" class="mmun-share-footer-btn mmun-os-more-btn">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>
            <span>More</span>
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(backdrop);
    requestAnimationFrame(() => backdrop.classList.add("is-open"));

    const usersListEl = backdrop.querySelector(".mmun-share-users-list");
    const searchInput = backdrop.querySelector(".mmun-share-search");
    const sendBar = backdrop.querySelector(".mmun-share-sendbar");
    const noteInput = backdrop.querySelector(".mmun-share-note");
    const sendBtn = backdrop.querySelector(".mmun-share-send-btn");
    const copyBtn = backdrop.querySelector(".mmun-copy-link-btn");
    const copyLabel = backdrop.querySelector(".mmun-copy-label");
    const moreBtn = backdrop.querySelector(".mmun-os-more-btn");
    const closeBtn = backdrop.querySelector(".mmun-share-close");

    const selectedUsers = new Set();
    let searchTimer = null;
    let isClosed = false;

    const closeSheet = () => {
      if (isClosed) return;
      isClosed = true;
      backdrop.classList.remove("is-open");
      document.removeEventListener("keydown", onEsc);
      setTimeout(() => {
        if (backdrop.parentNode) backdrop.remove();
      }, 180);
      if (triggerEl) triggerEl.disabled = false;
    };

    const onEsc = (ev) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        closeSheet();
      }
    };
    document.addEventListener("keydown", onEsc);

    backdrop.addEventListener("click", (ev) => {
      if (ev.target === backdrop) closeSheet();
    });
    closeBtn?.addEventListener("click", closeSheet);

    const syncSendBar = () => {
      if (selectedUsers.size > 0) {
        sendBar.classList.remove("hidden");
        sendBtn.textContent = `Send (${selectedUsers.size})`;
      } else {
        sendBar.classList.add("hidden");
      }
    };

    const renderUsers = (users, activeQuery = "") => {
      if (!users.length) {
        usersListEl.innerHTML = activeQuery
          ? `<div class="mmun-share-empty">No chat contacts matching "${_escapeHtml(activeQuery)}".</div>`
          : `<div class="mmun-share-empty">No chat contacts yet — connect via Interests to forward in chat.</div>`;
        return;
      }
      usersListEl.innerHTML = users
        .map((u) => {
          const isSelected = selectedUsers.has(u.username);
          const subtitle = [
            u.hasChatted ? "Recent chat" : "Chat contact",
            u.institution || u.slogan || u.course,
          ]
            .filter(Boolean)
            .join(" · ");
          return `
            <button type="button" class="mmun-share-user-row ${isSelected ? "is-selected" : ""}" data-username="${_escapeHtml(u.username)}">
              <img class="mmun-share-avatar" src="${_escapeHtml(u.profileLink || "/Assets/media/defaultProfile.png")}" alt="${_escapeHtml(u.username)}" referrerpolicy="no-referrer" />
              <div class="mmun-share-user-info">
                <span class="mmun-share-user-name">${_escapeHtml(u.username)}</span>
                <span class="mmun-share-user-meta">${_escapeHtml(subtitle)}</span>
              </div>
              <span class="mmun-share-check" aria-hidden="true">✓</span>
            </button>
          `;
        })
        .join("");
    };

    const filterCached = (users, q) => {
      const clean = String(q || "").trim().toLowerCase();
      if (!clean) return users;
      return users.filter((u) =>
        `${u.username || ""} ${u.institution || ""} ${u.course || ""} ${u.slogan || ""}`
          .toLowerCase()
          .includes(clean),
      );
    };

    const loadUsers = async (query = "") => {
      const cleanQ = String(query || "").trim();
      const cacheValid = _contactsCache && Date.now() - _contactsCache.fetchedAt < CONTACTS_TTL_MS;

      if (cacheValid) {
        renderUsers(filterCached(_contactsCache.users, cleanQ), cleanQ);
        // Silently refresh in background if older than stale threshold
        if (!cleanQ && Date.now() - _contactsCache.fetchedAt > CONTACTS_STALE_MS) {
          const fresh = await _fetchChatContacts("", { background: true });
          if (fresh && !isClosed && !(searchInput?.value || "").trim()) {
            renderUsers(fresh, "");
          }
        }
        return;
      }

      const fresh = await _fetchChatContacts(cleanQ, { background: false });
      if (isClosed) return;
      if (Array.isArray(fresh)) {
        renderUsers(fresh, cleanQ);
      } else {
        usersListEl.innerHTML = `<div class="mmun-share-empty">Could not load chat contacts right now.</div>`;
      }
    };

    usersListEl.addEventListener("click", (ev) => {
      const row = ev.target.closest(".mmun-share-user-row");
      if (!row) return;
      const uname = row.dataset.username;
      if (!uname) return;
      if (selectedUsers.has(uname)) {
        selectedUsers.delete(uname);
        row.classList.remove("is-selected");
      } else {
        if (selectedUsers.size >= 10) {
          _showToast("Select up to 10 people at once.", "error");
          return;
        }
        selectedUsers.add(uname);
        row.classList.add("is-selected");
      }
      syncSendBar();
    });

    searchInput?.addEventListener("input", () => {
      const q = searchInput.value.trim();
      if (_contactsCache && Date.now() - _contactsCache.fetchedAt < CONTACTS_TTL_MS) {
        renderUsers(filterCached(_contactsCache.users, q), q);
        return;
      }
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        loadUsers(q);
      }, 180);
    });

    sendBtn?.addEventListener("click", async () => {
      if (!selectedUsers.size) return;
      sendBtn.disabled = true;
      sendBtn.textContent = "Sending...";
      try {
        await linkPromise;
        const res = await fetch("/share/send", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipients: Array.from(selectedUsers),
            type: params.type || resolvedLink.type,
            id: params.id || resolvedLink.id,
            title: params.title || resolvedLink.title,
            text: params.text || resolvedLink.text,
            date: params.date || "",
            note: noteInput?.value.trim() || "",
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Could not send share.");
        }
        const count = data.sentCount || selectedUsers.size;
        _showToast(`Forwarded to ${count} ${count === 1 ? "chat" : "chats"}`, "success");
        closeSheet();
        if (typeof onDone === "function") onDone(resolvedLink, "inapp");
      } catch (err) {
        _showToast(err.message || "Failed to share right now.", "error");
        sendBtn.disabled = false;
        syncSendBar();
      }
    });

    copyBtn?.addEventListener("click", async () => {
      const linkInfo = await linkPromise;
      const copied = await _copyText(linkInfo.url);
      if (copied && copyLabel) {
        copyLabel.textContent = "Copied!";
        setTimeout(() => {
          if (copyLabel) copyLabel.textContent = "Copy link";
        }, 1600);
      }
      _showToast(copied ? "Link copied to clipboard" : linkInfo.url, "success");
      if (typeof onDone === "function") onDone(linkInfo, "clipboard");
    });

    moreBtn?.addEventListener("click", async () => {
      const linkInfo = await linkPromise;
      closeSheet();
      await nativeShare(params, linkInfo);
    });

    loadUsers("");
    return linkPromise;
  }

  window.MMUNShare = {
    getShareLink,
    shareItem,
    copyLink,
    nativeShare,
    prefetchContacts,
    showToast: _showToast,
    formatArenaDateSlug: _formatArenaDateSlug,
  };
})();
