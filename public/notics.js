/* ============================================================
   notics.js  –  PRODUCTION VERSION
   ============================================================ */

"use strict";

/* ── Shared helpers ─────────────────────────────────────── */

async function _post(url, body = {}) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${url} → ${res.status}`);
  return res.json();
}

async function _del(url) {
  const res = await fetch(url, { method: "DELETE" });
  if (!res.ok) throw new Error(`DELETE ${url} → ${res.status}`);
  return res.json();
}

async function _apiJson(url, options = {}) {
  const { method = "GET", body, isFormData = false } = options;
  const fetchOpts = { method, credentials: "same-origin" };
  if (isFormData && body) {
    fetchOpts.body = body;
  } else if (body !== undefined) {
    fetchOpts.headers = { "Content-Type": "application/json" };
    fetchOpts.body = JSON.stringify(body);
  }
  const res = await fetch(url, fetchOpts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const errMsg = data?.error || data?.message || `${method} ${url} → ${res.status}`;
    const err = new Error(errMsg);
    err.status = res.status;
    throw err;
  }
  return data;
}

const _isObjectId = (id) => /^[a-fA-F0-9]{24}$/.test(String(id || ""));

function _makeModal(id, innerHTML) {
  let m = document.getElementById(id);
  if (!m) {
    m = document.createElement("div");
    m.id = id;
    m.style.cssText =
      "display:none; position:fixed; inset:0; z-index:10000;" +
      "align-items:center; justify-content:center;" +
      "background:rgba(8,2,12,0.94);";
    m.innerHTML = innerHTML;
    document.body.appendChild(m);
  }
  return m;
}

function _showModal(id) {
  const m = document.getElementById(id);
  if (m) m.style.display = "flex";
}

function _hideModal(id) {
  const m = document.getElementById(id);
  if (m) m.style.display = "none";
}

/* ── Notics (system / social notifications) ─────────────── */

const Notics = (() => {
  function _getCurrentUser() {
    const nameEl = document.querySelector("#HEADER-USERNAME h3");
    return (nameEl?.textContent || "Comrade").trim() || "Comrade";
  }

  function _keys() {
    const suffix = _getCurrentUser().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
    return {
      items: `mmun_notics_items_${suffix}`,
      settings: `mmun_notics_settings_${suffix}`,
    };
  }

  function _esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _toast(msg, type = "info") {
    const existing = document.getElementById("arenas-floating-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "arenas-floating-toast";
    el.textContent = msg;
    el.style.cssText =
      "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10050;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:10px;color:#fff;" +
      "font-weight:600;font-size:14px;pointer-events:none;" +
      `background:${type === "error" ? "#dc2626" : type === "success" ? "#059669" : "#1d4ed8"};` +
      "box-shadow:0 4px 16px rgba(0,0,0,0.35);";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  function _partyArenaBannerSvg() {
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 280">
        <defs>
          <linearGradient id="partyBg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#1e1b4b"/>
            <stop offset="55%" stop-color="#7c2d12"/>
            <stop offset="100%" stop-color="#065f46"/>
          </linearGradient>
        </defs>
        <rect width="800" height="280" fill="url(#partyBg)"/>
        <circle cx="690" cy="65" r="85" fill="#f59e0b" fill-opacity="0.22"/>
        <circle cx="110" cy="230" r="95" fill="#10b981" fill-opacity="0.2"/>
        <text x="36" y="74" fill="#fde68a" font-family="system-ui, sans-serif" font-size="16" font-weight="800">CAMPUS ARENA · FRIDAY 8:00 PM</text>
        <text x="36" y="132" fill="#ffffff" font-family="Georgia, serif" font-size="38" font-weight="700">Neon Rooftop Birthday Bash</text>
        <text x="36" y="176" fill="#e2e8f0" font-family="system-ui, sans-serif" font-size="20">Student Pavillion Rooftop · Live DJ, Cake &amp; Photo Booth</text>
        <rect x="36" y="206" width="220" height="40" rx="10" fill="#10b981"/>
        <text x="58" y="232" fill="#ffffff" font-family="system-ui, sans-serif" font-size="16" font-weight="700">74 Comrades Going</text>
      </svg>
    `.trim();
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  const DEFAULT_SETTINGS = {
    master: true,
    posts: true,
    messages: true,
    arenas: true,
    nounces: true,
    notics: true,
    style: "banner-sound",
    preview: true,
    quiet: false,
  };

  const SEED_NOTICS = [
    {
      id: "nt-arena-birthday",
      group: "activity",
      channel: "arenas",
      kindLabel: "New Arena",
      kindMod: "is-arena",
      actor: "Birthday_Parties",
      headline: "dropped a brand-new Arena!",
      body: "🎉 Neon Rooftop Birthday Bash is live for Friday 8:00 PM at Student Pavilion — pull up with your squad!",
      timeLabel: "4 mins ago",
      avatar: "/mediafiles/boynguitar.png",
      mediaImage: _partyArenaBannerSvg(),
      unread: true,
      joined: false,
      liked: false,
      buttons: [
        { action: "visit-arena", label: "Visit", style: "is-primary" },
        { action: "join-arena", label: "Join", style: "is-success" },
        { action: "like-arena", label: "Like", style: "" },
      ],
      detail: {
        title: "Neon Rooftop Birthday Bash",
        meta: "Hosted by Birthday_Parties · Friday 8:00 PM · Student Pavilion",
        notes: "Music, free birthday cupcakes, and glow sticks for the first 50 arrivals. Tap Join to reserve your spot.",
      },
    },
    {
      id: "nt-admin-nounce",
      group: "activity",
      channel: "nounces",
      kindLabel: "EXAM: Official Dispatch",
      kindMod: "is-admin",
      actor: "MMUN_Admin",
      headline: "EXAM: 📋 Clearance & Smart Card dates locked",
      body: "📣 Heads up! Semester Exam Clearance & Smart Card collection dates just went live — tap to read now.",
      timeLabel: "18 mins ago",
      avatar: "/mediafiles/MMUNlogo_production.png",
      mediaImage: "",
      unread: true,
      saved: false,
      kept: false,
      buttons: [
        { action: "view-nounce", label: "Click to View", style: "is-primary" },
        { action: "save-nounce", label: "Save", style: "" },
        { action: "keep-nounce", label: "Keep", style: "" },
      ],
    },
    {
      id: "nt-like-post",
      group: "social",
      channel: "posts",
      kindLabel: "Post Love",
      kindMod: "",
      actor: "RickDeazer",
      headline: "and 14 others liked your post!",
      body: "🔥 Your post 'Late night Systems revision notes before CAT II' is catching fire on the timeline.",
      timeLabel: "42 mins ago",
      avatar: "/mediafiles/boynguitar.png",
      mediaImage: "/mediafiles/chalk-4829602_1280.jpg",
      unread: true,
      likedBack: false,
      buttons: [
        { action: "view-post", label: "View Post", style: "is-primary" },
        { action: "like-back", label: "Send Fire 🔥", style: "" },
      ],
      detail: {
        title: "Your Post: Late night Systems revision notes before CAT II",
        meta: "15 likes · 6 replies · Shared 4 times",
        notes: "Top reaction from @RickDeazer: 'These Banker's algorithm steps literally saved my prep!'",
      },
    },
    {
      id: "nt-new-disciple",
      group: "social",
      channel: "notics",
      kindLabel: "New Disciple",
      kindMod: "",
      actor: "Sarah_K",
      headline: "is now your disciple!",
      body: "✨ Sarah_K just started following your arenas, posts, and campus drops on MMUN.",
      timeLabel: "1 hr ago",
      avatar: "/mediafiles/profileOfagirl.jpg",
      mediaImage: "",
      unread: true,
      followingBack: false,
      buttons: [
        { action: "follow-back", label: "Follow Back", style: "is-primary" },
        { action: "view-profile", label: "View Profile", style: "" },
      ],
      detail: {
        title: "@Sarah_K · Year 2 Applied Computer Science",
        meta: "128 Disciples · 42 Posts · Active in 3 Arenas",
        notes: "Follow back to keep tabs on their study notes and campus hangouts.",
      },
    },
  ];

  const state = {
    activeSection: "all", // "all" | "unread" | "social" | "activity" | "settings"
    items: [],
    hasServerItems: false,
    settings: { ...DEFAULT_SETTINGS },
    detailId: null,
    expandedIds: new Map(),
    autoCollapseTimer: null,
    initialized: false,
    isLoading: false,
    socketConnected: false,
  };

  function _readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function _writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore storage quota errors
    }
  }

  function _loadLocalCache() {
    const keys = _keys();
    const storedSettings = _readJson(keys.settings, null);
    state.settings = storedSettings ? { ...DEFAULT_SETTINGS, ...storedSettings } : { ...DEFAULT_SETTINGS };

    const storedItems = _readJson(keys.items, null);
    if (Array.isArray(storedItems)) {
      state.items = storedItems.filter((x) => _isObjectId(x?.id));
    } else {
      state.items = [];
    }
  }

  function _saveItems() {
    _writeJson(_keys().items, state.items);
  }

  function _saveSettingsLocal() {
    _writeJson(_keys().settings, state.settings);
  }

  async function refreshFromServer(silent = true) {
    if (state.isLoading) return;
    state.isLoading = true;
    try {
      const data = await _apiJson("/api/notics?limit=60");
      if (data?.settings) {
        state.settings = { ...DEFAULT_SETTINGS, ...data.settings };
        _saveSettingsLocal();
      }
      if (Array.isArray(data?.items)) {
        state.hasServerItems = true;
        state.items = data.items;
        _saveItems();
      }
      _syncNavAndViews();
    } catch (err) {
      if (!silent) _toast(err.message || "Could not refresh notifications", "error");
    } finally {
      state.isLoading = false;
    }
  }

  function _showPopBanner(sample) {
    const s = state.settings;
    if (!s.master || s.style === "in-app-only") return;
    const bodyText = s.preview ? sample.body : "New alert waiting inside MMUN Notics.";

    if (typeof window.sendAndroidNotification === "function") {
      window.sendAndroidNotification(sample.title, bodyText);
    }

    const existing = document.getElementById("noticLivePopPreview");
    if (existing) existing.remove();

    const banner = document.createElement("div");
    banner.id = "noticLivePopPreview";
    banner.className = "notic-pop-banner";
    banner.innerHTML = `
      <img src="${_esc(sample.avatar || "/mediafiles/MMUNlogo_production.png")}" alt="Alert">
      <div style="min-width:0;flex:1;">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;">
          <strong style="font-size:0.86rem;color:#ffffff;">${_esc(sample.title)}</strong>
          <span style="font-size:0.7rem;color:#94a3b8;">MMUN · now</span>
        </div>
        <div style="font-size:0.8rem;color:#cbd5e1;margin-top:3px;line-height:1.35;">${_esc(bodyText)}</div>
      </div>
    `;
    document.body.appendChild(banner);
    requestAnimationFrame(() => banner.classList.add("is-shown"));
    setTimeout(() => {
      banner.classList.remove("is-shown");
      setTimeout(() => banner.remove(), 300);
    }, 3600);
  }

  function _wireSocket() {
    if (state.socketConnected || typeof window.io !== "function") return;
    try {
      const socket = window.io();
      state.socketConnected = true;
      const uname = _getCurrentUser();
      if (uname && uname !== "Comrade") {
        socket.emit("register", uname);
      }

      socket.on("new_notic", (incoming) => {
        if (!incoming || !incoming.id) return;
        const already = state.items.some((x) => x.id === incoming.id);
        if (!already) {
          if (!state.hasServerItems) {
            state.items = state.items.filter((x) => _isObjectId(x.id));
            state.hasServerItems = true;
          }
          state.items.unshift(incoming);
          _saveItems();
          _syncUnreadCount();
          if (state.activeSection !== "settings") {
            _renderFeed();
          }
          const chEnabled = state.settings[incoming.channel] !== false;
          if (state.settings.master && chEnabled && state.settings.style !== "in-app-only") {
            _showPopBanner({
              title: `${incoming.actor} · ${incoming.kindLabel || "Alert"}`,
              body: incoming.body || incoming.headline,
              avatar: incoming.avatar,
            });
          }
        }
      });

      socket.on("new_nounce", () => {
        if (window.Nounces && typeof window.Nounces.refreshState === "function") {
          window.Nounces.refreshState(true);
        }
      });
    } catch {
      // ignore socket setup errors
    }
  }

  function _syncUnreadCount() {
    const unread = state.items.filter((i) => i.unread).length;
    const badge = document.getElementById("noticsUnreadCount");
    if (badge) {
      badge.textContent = String(unread);
      badge.classList.toggle("is-zero", unread === 0);
    }
  }

  function _syncNavAndViews() {
    if (state.activeSection !== "all" && state.activeSection !== "unread") {
      state.activeSection = "all";
    }

    document.querySelectorAll("[data-notics-section]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.noticsSection === state.activeSection);
    });

    const feedView = document.getElementById("noticsFeedView");
    const settingsView = document.getElementById("noticsSettingsView");
    if (feedView) feedView.classList.add("is-visible");
    if (settingsView) settingsView.classList.remove("is-visible");

    _syncUnreadCount();
    _renderFeed();
  }

  function _renderInlineDetail() {
    const el = document.getElementById("noticsInlineDetail");
    if (!el) return;

    const item = state.detailId ? state.items.find((x) => x.id === state.detailId) : null;
    if (!item || !item.detail) {
      el.classList.add("hidden");
      el.innerHTML = "";
      return;
    }

    const actorAttr = item.actor ? ` data-profile-user="${_esc(item.actor)}"` : "";
    const actorLinkCls = item.actor ? " mmun-profile-link" : "";

    el.classList.remove("hidden");
    el.innerHTML = `
      <div class="notic-inline-detail-top">
        <div class="notic-author-row">
          <img class="notic-avatar${actorLinkCls}"${actorAttr} src="${_esc(item.avatar)}" alt="${_esc(item.actor)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
          <div>
            <strong class="${actorLinkCls.trim()}"${actorAttr} style="color:var(--n-ink);font-size:0.95rem;">${_esc(item.detail.title)}</strong>
            <div class="notic-time-text">${_esc(item.detail.meta)}</div>
          </div>
        </div>
        <button type="button" class="nounce-inline-close" data-close-notic-detail aria-label="Close detail">✕</button>
      </div>
      <div class="notic-card-body">${_esc(item.detail.notes)}</div>
    `;
  }

  function _renderButtonMarkup(item, btnDef) {
    if (item.requestStatus && (btnDef.action === "accept-request" || btnDef.action === "decline-request")) {
      return "";
    }

    let label = btnDef.label;
    let cls = btnDef.style || "";

    if (btnDef.action === "join-arena") {
      label = item.joined ? "Joined ✓" : "Join";
      cls = item.joined ? "is-success" : "is-primary";
    } else if (btnDef.action === "like-arena") {
      label = item.liked ? "Liked ♥" : "Like";
      cls = item.liked ? "is-danger" : "";
    } else if (btnDef.action === "like-back") {
      label = item.likedBack ? "Fire Sent 🔥" : "Send Fire 🔥";
      cls = item.likedBack ? "is-danger" : "";
    } else if (btnDef.action === "follow-back") {
      label = item.followingBack ? "Following ✓" : "Follow Back";
      cls = item.followingBack ? "is-success" : "is-primary";
    } else if (btnDef.action === "say-thanks") {
      label = item.thanked ? "Thanked ✓" : "Say Thanks";
      cls = item.thanked ? "is-success" : "";
    } else if (btnDef.action === "save-nounce") {
      label = item.saved ? "Saved ✓" : "Save";
      cls = item.saved ? "is-primary" : "";
    } else if (btnDef.action === "keep-nounce") {
      label = item.kept ? "Kept ✓" : "Keep";
      cls = item.kept ? "is-success" : "";
    } else if (btnDef.action === "mute-milestone") {
      label = item.muted ? "Muted" : "Mute Milestones";
      cls = "is-muted";
    }

    return `<button type="button" class="notic-action-btn ${cls}" data-notic-action="${_esc(btnDef.action)}" data-notic-id="${_esc(item.id)}">${_esc(label)}</button>`;
  }

  function _collapseNoticCard(cardEl) {
    if (!cardEl) return;
    const id = cardEl.dataset.noticId;
    if (id) state.expandedIds.delete(id);
    cardEl.classList.remove("is-expanded");
    const btn = cardEl.querySelector("[data-toggle-notic-expand]");
    if (btn) {
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-label", "Expand details");
    }
  }

  function _toggleNoticExpand(id, cardEl) {
    if (!id || !cardEl) return;
    const isOpen = !state.expandedIds.has(id);
    if (isOpen) {
      state.expandedIds.set(id, Date.now());
      cardEl.classList.add("is-expanded");
    } else {
      state.expandedIds.delete(id);
      cardEl.classList.remove("is-expanded");
    }
    const btn = cardEl.querySelector("[data-toggle-notic-expand]");
    if (btn) {
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      btn.setAttribute("aria-label", isOpen ? "Collapse details" : "Expand details");
    }
  }

  let _autoCollapseObserver = null;
  function _checkScrolledOutNotics() {
    const scroller = document.getElementById("BODIES");
    const cards = document.querySelectorAll("#noticsFeedList .notic-card.is-expanded");
    if (!cards.length) return;
    const bounds = scroller ? scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const now = Date.now();
    cards.forEach((card) => {
      const id = card.dataset.noticId;
      const openedAt = id ? Number(state.expandedIds.get(id) || 0) : 0;
      if (now - openedAt < 250) return;
      const r = card.getBoundingClientRect();
      if (r.bottom <= bounds.top + 8 || r.top >= bounds.bottom - 8) {
        _collapseNoticCard(card);
      }
    });
  }

  function _setupAutoCollapse() {
    const scroller = document.getElementById("BODIES");
    if (scroller && !scroller.dataset.noticsCollapseWired) {
      let rafPending = false;
      scroller.addEventListener("scroll", () => {
        if (rafPending) return;
        rafPending = true;
        requestAnimationFrame(() => {
          rafPending = false;
          _checkScrolledOutNotics();
        });
      }, { passive: true });
      scroller.dataset.noticsCollapseWired = "true";
    }

    if (_autoCollapseObserver) {
      _autoCollapseObserver.disconnect();
    }
    if (typeof IntersectionObserver !== "function") return;
    _autoCollapseObserver = new IntersectionObserver(
      (entries) => {
        const now = Date.now();
        entries.forEach((entry) => {
          const card = entry.target;
          if (!card.classList.contains("is-expanded")) return;
          const id = card.dataset.noticId;
          const openedAt = id ? Number(state.expandedIds.get(id) || 0) : 0;
          if (!entry.isIntersecting && now - openedAt > 250) {
            _collapseNoticCard(card);
          }
        });
      },
      { root: scroller || null, threshold: 0.04 }
    );

    document.querySelectorAll("#noticsFeedList .notic-card").forEach((card) => {
      _autoCollapseObserver.observe(card);
    });
  }

  function _renderFeed() {
    const listEl = document.getElementById("noticsFeedList");
    if (!listEl) return;

    _renderInlineDetail();

    let pool = state.items;
    if (state.activeSection === "unread") {
      pool = state.items.filter((i) => i.unread);
    }

    if (!pool.length) {
      listEl.innerHTML = `
        <div class="nounce-empty-state">
          <div style="font-weight:700;color:var(--n-ink);">All caught up!</div>
          <div style="font-size:0.86rem;">No notifications in this section right now.</div>
        </div>`;
      return;
    }

    listEl.innerHTML = pool
      .map((item) => {
        const isExpanded = state.expandedIds.has(item.id);
        const actorName = String(item.actor || "").trim();
        const profileAttr = actorName ? ` data-profile-user="${_esc(actorName)}"` : "";
        const profileCls = actorName ? " mmun-profile-link" : "";

        const footerBtns = item.requestStatus
          ? `<span class="nounce-footer-status">${item.requestStatus === "accepted" ? `Connected with ${_esc(item.actor)} ✓` : "Request dismissed"}</span>`
          : (item.buttons || []).map((b) => _renderButtonMarkup(item, b)).join("");

        return `
          <article class="notic-card ${item.unread ? "is-unread" : ""} ${isExpanded ? "is-expanded" : ""}" data-notic-id="${_esc(item.id)}">
            <div class="notic-card-header">
              <div class="notic-author-row">
                <div class="notic-avatar-wrap">
                  <img class="notic-avatar${profileCls}"${profileAttr} src="${_esc(item.avatar)}" alt="${_esc(item.actor)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
                  ${item.unread ? `<span class="notic-unread-dot" aria-label="Unread"></span>` : ""}
                </div>
                <div class="notic-meta-col">
                  <div class="notic-title-line">
                    <strong class="${profileCls.trim()}"${profileAttr}>${_esc(item.actor)}</strong>
                    <span class="notic-action-text">${_esc(item.headline)}</span>
                  </div>
                </div>
              </div>
              <div class="notic-top-right">
                <span class="notic-time-compact">${_esc(item.timeLabel)}</span>
                <button
                  type="button"
                  class="notic-expand-btn"
                  data-toggle-notic-expand="${_esc(item.id)}"
                  aria-expanded="${isExpanded ? "true" : "false"}"
                  aria-label="${isExpanded ? "Collapse details" : "Expand details"}"
                  title="${isExpanded ? "Hide details" : "Show more"}"
                ><span class="notic-expand-chevron" aria-hidden="true">▾</span></button>
              </div>
            </div>

            <div class="notic-card-extra">
              <div class="notic-extra-meta">
                <span class="notic-kind-label ${_esc(item.kindMod || "")}">${_esc(item.kindLabel)}</span>
                <button
                  type="button"
                  class="notic-read-toggle"
                  data-toggle-notic-read="${_esc(item.id)}"
                  title="${item.unread ? "Mark as read" : "Mark as unread"}"
                  aria-label="${item.unread ? "Mark as read" : "Mark as unread"}"
                >${item.unread ? "Mark read" : "Read ✓"}</button>
              </div>

              ${item.body ? `<div class="notic-card-body">${_esc(item.body)}</div>` : ""}

              ${
                item.mediaImage
                  ? `<div class="notic-media-preview"><img src="${_esc(item.mediaImage)}" alt="${_esc(item.actor)} preview" loading="lazy"></div>`
                  : ""
              }

              ${footerBtns ? `<div class="notic-card-footer">${footerBtns}</div>` : ""}
            </div>
          </article>`;
      })
      .join("");

    _setupAutoCollapse();
  }

  /* ── Settings & Phone Pop Notification Preview ── */
  function _syncSettingsForm() {
    const s = state.settings;
    const setCheck = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };

    setCheck("noticSetMaster", s.master);
    setCheck("noticSetPosts", s.posts);
    setCheck("noticSetMessages", s.messages);
    setCheck("noticSetArenas", s.arenas);
    setCheck("noticSetNounces", s.nounces);
    setCheck("noticSetNotics", s.notics);
    setCheck("noticSetPreview", s.preview);
    setCheck("noticSetQuiet", s.quiet);

    const styleEl = document.getElementById("noticSetStyle");
    if (styleEl) styleEl.value = s.style || "banner-sound";

    const themeEl = document.getElementById("noticSetTheme");
    if (themeEl) {
      const root = document.documentElement;
      const activeTheme =
        ["simple-light", "simple-dark", "colorful-light", "colorful-dark"].find((m) =>
          root.classList.contains(m)
        ) || "colorful-light";
      themeEl.value = activeTheme;
    }

    ["noticSetPosts", "noticSetMessages", "noticSetArenas", "noticSetNounces", "noticSetNotics"].forEach((id) => {
      const input = document.getElementById(id);
      const row = input?.closest(".notics-setting-row");
      if (input) input.disabled = !s.master;
      if (row) row.classList.toggle("is-disabled", !s.master);
    });

    _refreshDevicePushUI();
  }

  async function _refreshDevicePushUI() {
    const badge = document.getElementById("noticDevicePushBadge");
    const hint = document.getElementById("noticDevicePushHint");
    const btn = document.getElementById("noticEnableWebPushBtn");
    if (!badge || !hint || !btn) return;

    const api = window.MMUNWebPush;
    if (!api || typeof api.getEnvironment !== "function") {
      badge.textContent = "Standard";
      badge.className = "notics-device-badge is-muted";
      btn.style.display = "none";
      return;
    }

    const env = api.getEnvironment();
    if (env.isAndroidWebView) {
      badge.textContent = "Android App Active";
      badge.className = "notics-device-badge is-active";
      hint.textContent = "Native MMUN Android push delivery is active on this phone.";
      btn.style.display = "none";
      return;
    }

    btn.style.display = "";
    if (env.needsHomeScreenForIOS) {
      badge.textContent = "Add to Home Screen";
      badge.className = "notics-device-badge is-warn";
      hint.textContent =
        "In Safari, tap Share → Add to Home Screen, then launch MMUN from your Home Screen icon to enable iPhone lock-screen alerts.";
      btn.textContent = "How to Enable";
      return;
    }

    if (!env.supported) {
      badge.textContent = "Unsupported Browser";
      badge.className = "notics-device-badge is-muted";
      hint.textContent = "Use Safari (Home Screen app on iPhone), Chrome, or Edge to receive Web Push alerts.";
      btn.disabled = true;
      btn.textContent = "Unavailable";
      return;
    }

    btn.disabled = false;
    if (env.permission === "denied") {
      badge.textContent = "Blocked";
      badge.className = "notics-device-badge is-warn";
      hint.textContent = "Notifications are blocked in your device or browser settings. Allow notifications for MMUN and tap Refresh.";
      btn.textContent = "Check Permission";
      return;
    }

    if (env.permission === "granted") {
      const cfg = await api.fetchConfig().catch(() => ({ configured: false }));
      if (cfg && cfg.configured) {
        badge.textContent = env.isIOS ? "iPhone Push Active" : "Push Active";
        badge.className = "notics-device-badge is-active";
        hint.textContent = env.savedToken
          ? "Device linked. Alerts arrive on your Lock Screen even when MMUN is closed or after restart."
          : "Permission granted. Tap Sync Device to link this device token.";
        btn.textContent = env.savedToken ? "Sync Device" : "Link Device";
      } else {
        badge.textContent = "Permission Granted";
        badge.className = "notics-device-badge is-warn";
        hint.textContent = "Browser permission is allowed; waiting on server Web Push VAPID keys.";
        btn.textContent = "Retry Link";
      }
      return;
    }

    badge.textContent = "Off on This Device";
    badge.className = "notics-device-badge is-muted";
    hint.textContent = env.isIOS
      ? "Tap Enable Notifications once to get iPhone Lock Screen alerts even when MMUN is closed."
      : "Tap Enable Notifications to receive real-time push alerts on this device.";
    btn.textContent = "Enable Notifications";
  }

  async function _persistSettingsToServer(statusEl) {
    _saveSettingsLocal();
    try {
      const res = await _apiJson("/api/notics/settings", {
        method: "PUT",
        body: state.settings,
      });
      if (res?.settings) {
        state.settings = { ...DEFAULT_SETTINGS, ...res.settings };
        _saveSettingsLocal();
      }
      if (statusEl) statusEl.textContent = "Synced to your MMUN account";
    } catch {
      if (statusEl) statusEl.textContent = "Saved locally";
    }
  }

  async function triggerPopPreview() {
    const s = state.settings;
    if (!s.master || s.style === "in-app-only") {
      _toast("Phone pop alerts are turned off. Enable Master switch & Pop Banner to preview.", "info");
      return;
    }

    try {
      const res = await _apiJson("/api/notics/test-push", { method: "POST", body: {} });
      if (res && res.sent === false) {
        _toast(res.reason || "Check notification channel settings.", "error");
        return;
      }
      if (res?.preview) {
        _showPopBanner(res.preview);
        if (res.fcmDelivered) {
          _toast("Live phone push sent + preview banner shown!", "success");
        }
        return;
      }
    } catch {
      // fallback to local preview
    }

    const enabledChannels = [
      s.nounces && { title: "CAT: 🚨 COM 312 Room Locked", body: "Science Complex Hall B · Bring Student ID!", avatar: "/mediafiles/MMUNlogo_production.png" },
      s.nounces && { title: "Assignment_Classrep: 📚 Lab 4 Due 5 PM", body: "Push final work before the portal closes!", avatar: "/mediafiles/MMUNlogo_production.png" },
      s.arenas && { title: "Birthday_Parties · New Arena 🎉", body: "Neon Rooftop Birthday Bash drops Friday 8:00 PM!", avatar: "/mediafiles/boynguitar.png" },
      s.posts && { title: "RickDeazer & 14 others 🔥", body: "Liked your Systems revision post!", avatar: "/mediafiles/boynguitar.png" },
      s.notics && { title: "New Disciple ✨", body: "Sarah_K just started following you on MMUN!", avatar: "/mediafiles/profileOfagirl.jpg" },
    ].filter(Boolean);

    if (!enabledChannels.length) {
      _toast("Enable at least one alert channel (Posts, Messages, Arenas, Nounces, Notics).", "error");
      return;
    }

    const sample = enabledChannels[Math.floor(Math.random() * enabledChannels.length)];
    _showPopBanner(sample);
  }

  /* ── Notification Actions ── */
  async function _handleAction(btn) {
    const action = btn.dataset.noticAction;
    const id = btn.dataset.noticId;
    const item = state.items.find((x) => x.id === id);
    if (!item) return;

    item.unread = false;

    if (action === "view-nounce") {
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      _saveItems();
      _syncUnreadCount();
      if (typeof window.showTab === "function") {
        window.showTab("Announcements");
      }
      _toast("Opened Nounces Announcements!", "info");
      return;
    }

    if (action === "view-timetable") {
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      _saveItems();
      _syncUnreadCount();
      if (typeof window.showTab === "function") {
        window.showTab("Announcements");
      }
      if (window.Nounces && typeof window.Nounces.switchSection === "function") {
        window.Nounces.switchSection("timetables");
      }
      return;
    }

    if (action === "open-chat") {
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      _saveItems();
      const targetUser = item.targetId ? `?user=${encodeURIComponent(item.targetId)}` : "";
      window.location.href = `/chats${targetUser}`;
      return;
    }

    if (action === "open-tmt" || action === "visit") {
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      _saveItems();
      _syncUnreadCount();
      const rawUrl = String(item.targetUrl || "").trim();
      const safePath =
        rawUrl.startsWith("/") && !rawUrl.startsWith("//")
          ? rawUrl
          : action === "open-tmt"
            ? item.targetId
              ? `/tmt/${encodeURIComponent(item.targetId)}`
              : "/tmt"
            : "/jobs";
      window.location.href = safePath;
      return;
    }

    if (action === "visit-arena" && _isObjectId(item.targetId)) {
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      viewArena(btn, item.targetId);
      return;
    }

    if (action === "view-profile" && _isObjectId(id) && !item.detail) {
      _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
        method: "POST",
        body: { action },
      }).catch(() => {});
      window.location.href = `/modern/${encodeURIComponent(item.actor)}`;
      return;
    }

    if (action === "visit-arena" || action === "view-post" || action === "view-profile" || action === "view-comment") {
      state.detailId = state.detailId === item.id ? null : item.id;
      if (_isObjectId(id)) {
        _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        }).catch(() => {});
      }
      _saveItems();
      _syncUnreadCount();
      _renderFeed();
      return;
    }

    if (_isObjectId(id)) {
      try {
        const res = await _apiJson(`/api/notics/${encodeURIComponent(id)}/action`, {
          method: "POST",
          body: { action },
        });
        if (res?.item) {
          const idx = state.items.findIndex((x) => x.id === id);
          if (idx >= 0) state.items[idx] = res.item;
        }
        _saveItems();
        _syncUnreadCount();
        _renderFeed();
        if (res?.message) _toast(res.message, "success");
        return;
      } catch (err) {
        _toast(err.message || "Could not update notification", "error");
        return;
      }
    }

    // Fallback optimistic interaction for local starter seed cards
    if (action === "join-arena") {
      item.joined = !item.joined;
      _toast(item.joined ? `Joined ${item.actor}'s Arena!` : "Left Arena.", item.joined ? "success" : "info");
    } else if (action === "like-arena") {
      item.liked = !item.liked;
      _toast(item.liked ? "Liked Arena ♥" : "Unliked Arena.", "info");
    } else if (action === "like-back") {
      item.likedBack = !item.likedBack;
      _toast(item.likedBack ? "Sent fire reaction back 🔥" : "Removed reaction.", "success");
    } else if (action === "follow-back") {
      item.followingBack = !item.followingBack;
      _toast(item.followingBack ? `You are now following @${item.actor}!` : `Unfollowed @${item.actor}.`, "success");
    } else if (action === "accept-request") {
      item.requestStatus = "accepted";
      _toast(`Connected with ${item.actor}!`, "success");
    } else if (action === "decline-request") {
      item.requestStatus = "declined";
      _toast("Circle request dismissed.", "info");
    } else if (action === "say-thanks") {
      item.thanked = !item.thanked;
      _toast(item.thanked ? `Sent appreciation to ${item.actor}!` : "Reaction removed.", "success");
    } else if (action === "save-nounce") {
      item.saved = !item.saved;
      _toast(item.saved ? "Saved Announcement to Nounces." : "Removed from Saved.", "success");
    } else if (action === "keep-nounce") {
      item.kept = !item.kept;
      _toast(item.kept ? "Kept Announcement for quick access." : "Removed from Kept.", "success");
    } else if (action === "mark-one-read") {
      _toast("Alert marked as read.", "info");
    } else if (action === "mute-milestone") {
      item.muted = !item.muted;
      _toast(item.muted ? "Milestone alerts muted." : "Milestone alerts unmuted.", "info");
    }

    _saveItems();
    _syncUnreadCount();
    _renderFeed();
  }

  function viewArena(btn, arenaId) {
    if (typeof window.showTab === "function") {
      window.showTab("Arenas-BODY");
    }
    if (arenaId && /^[a-f\d]{24}$/i.test(arenaId) && typeof Arenas !== "undefined") {
      Arenas.viewArena(btn, arenaId);
    }
  }

  function viewEvent(btn, arenaId) {
    viewArena(btn, arenaId);
  }

  function _wireEvents() {
    const root = document.getElementById("Notics-BODY");
    if (!root || root.dataset.wired) return;
    root.dataset.wired = "true";

    root.addEventListener("click", async (e) => {
      const navBtn = e.target.closest("[data-notics-section]");
      if (navBtn) {
        state.activeSection = navBtn.dataset.noticsSection === "unread" ? "unread" : "all";
        _syncNavAndViews();
        return;
      }

      if (e.target.closest("#noticsMarkReadBtn")) {
        state.items.forEach((i) => {
          i.unread = false;
        });
        _saveItems();
        _syncUnreadCount();
        _renderFeed();
        _apiJson("/api/notics/read-all", { method: "POST", body: {} }).catch(() => {});
        _toast("All notifications marked as read.", "success");
        return;
      }

      if (e.target.closest("[data-close-notic-detail]")) {
        state.detailId = null;
        _renderInlineDetail();
        return;
      }

      if (e.target.closest("#noticsTestPopBtn")) {
        triggerPopPreview();
        return;
      }

      if (e.target.closest("#noticEnableWebPushBtn")) {
        const pushBtn = document.getElementById("noticEnableWebPushBtn");
        if (!window.MMUNWebPush) {
          _toast("Push module unavailable on this page.", "error");
          return;
        }
        if (pushBtn) pushBtn.disabled = true;
        try {
          const result = await window.MMUNWebPush.enablePush();
          if (result.ok) {
            _toast("Device push alerts enabled and linked!", "success");
          } else {
            _toast(result.message || "Could not enable device notifications.", result.code === "ios-requires-homescreen" ? "info" : "error");
          }
        } catch (err) {
          _toast(err.message || "Could not enable push notifications.", "error");
        } finally {
          if (pushBtn) pushBtn.disabled = false;
          _refreshDevicePushUI();
        }
        return;
      }

      if (e.target.closest("#noticsResetSettingsBtn")) {
        state.settings = { ...DEFAULT_SETTINGS };
        _syncSettingsForm();
        await _persistSettingsToServer(document.getElementById("noticsSettingsStatus"));
        _toast("Notification settings reset to defaults.", "info");
        return;
      }

      const expandBtn = e.target.closest("[data-toggle-notic-expand]");
      if (expandBtn) {
        const cardEl = expandBtn.closest(".notic-card");
        _toggleNoticExpand(expandBtn.dataset.toggleNoticExpand, cardEl);
        return;
      }

      const readToggleBtn = e.target.closest("[data-toggle-notic-read]");
      if (readToggleBtn) {
        const targetId = readToggleBtn.dataset.toggleNoticRead;
        const item = state.items.find((x) => x.id === targetId);
        if (item) {
          item.unread = !item.unread;
          _saveItems();
          _syncUnreadCount();
          _renderFeed();
          if (_isObjectId(targetId)) {
            _apiJson(`/api/notics/${encodeURIComponent(targetId)}/read`, {
              method: "PATCH",
              body: { unread: item.unread },
            }).catch(() => {});
          }
        }
        return;
      }

      const actionBtn = e.target.closest("[data-notic-action]");
      if (actionBtn) {
        _handleAction(actionBtn);
        return;
      }

      const headerClick = e.target.closest(".notic-card-header");
      if (headerClick && !e.target.closest("[data-profile-user]") && !e.target.closest("button")) {
        const cardEl = headerClick.closest(".notic-card");
        const id = cardEl?.dataset?.noticId;
        if (id) _toggleNoticExpand(id, cardEl);
      }
    });

    const toggleMap = {
      noticSetMaster: "master",
      noticSetPosts: "posts",
      noticSetMessages: "messages",
      noticSetArenas: "arenas",
      noticSetNounces: "nounces",
      noticSetNotics: "notics",
      noticSetPreview: "preview",
      noticSetQuiet: "quiet",
    };

    Object.entries(toggleMap).forEach(([elId, prop]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.addEventListener("change", () => {
        state.settings[prop] = Boolean(el.checked);
        _syncSettingsForm();
        const statusEl = document.getElementById("noticsSettingsStatus");
        _persistSettingsToServer(statusEl);
        _toast(
          `${prop === "master" ? "Phone Pop Alerts" : prop.charAt(0).toUpperCase() + prop.slice(1)} ${el.checked ? "enabled" : "turned off"}.`,
          "success"
        );
      });
    });

    const styleEl = document.getElementById("noticSetStyle");
    if (styleEl) {
      styleEl.addEventListener("change", () => {
        state.settings.style = styleEl.value;
        const statusEl = document.getElementById("noticsSettingsStatus");
        _persistSettingsToServer(statusEl);
      });
    }
    const masterEl = document.getElementById("noticSetMaster");
    if (masterEl) {
      masterEl.addEventListener("click", () => {
        if (masterEl.checked && window.MMUNWebPush) {
          const env = window.MMUNWebPush.getEnvironment();
          if (env.supported && !env.needsHomeScreenForIOS && env.permission === "default") {
            window.MMUNWebPush.enablePush()
              .then(() => _refreshDevicePushUI())
              .catch(() => {});
          }
        }
      });
    }

    window.addEventListener("mmun:webpush-updated", _refreshDevicePushUI);
  }

  function onTabActivated() {
    if (!state.initialized) {
      init();
    } else {
      _syncNavAndViews();
      refreshFromServer(true);
    }
  }

  function init() {
    _loadLocalCache();
    _wireEvents();
    _wireSocket();
    state.initialized = true;
    _syncNavAndViews();
    refreshFromServer(true);
  }

  return {
    init,
    onTabActivated,
    refreshFromServer,
    triggerPopPreview,
    viewArena,
    viewEvent,
  };
})();


/* ── Arenas ─────────────────────────────────────────────── */

const Arenas = (() => {
  const MAX_IMAGES = 6;
  const ARENA_PAGE_SIZE = 10;

  let activeFilter = "all"; // "all" | "saved" | "attending"
  let searchQuery = "";
  let searchTimer = null;
  let arenasList = [];
  let seenArenaIds = [];
  let seenArenaSet = new Set();
  let arenasHasMore = false;
  let isLoadingMoreArenas = false;
  let selectedFiles = []; // [{ file, objectUrl }]
  let hasSpecialGuests = false;
  let isSubmitting = false;

  function _esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _toast(msg, type = "info") {
    const existing = document.getElementById("arenas-floating-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "arenas-floating-toast";
    el.textContent = msg;
    el.style.cssText =
      "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10050;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:10px;color:#fff;" +
      "font-weight:600;font-size:14px;pointer-events:none;" +
      `background:${type === "error" ? "#dc2626" : type === "success" ? "#10b981" : "#2563eb"};` +
      "box-shadow:0 8px 24px rgba(0,0,0,0.4);";
    document.body.appendChild(el);
    setTimeout(() => {
      if (el.parentNode) el.remove();
    }, 3800);
  }

  async function _compressImageIfNeeded(file) {
    const MAX_RAW_BYTES = 1.5 * 1024 * 1024;
    if (!file || file.size <= MAX_RAW_BYTES || file.type === "image/gif") {
      return file;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return file;
      ctx.drawImage(bitmap, 0, 0, width, height);
      if (typeof bitmap.close === "function") bitmap.close();

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.84)
      );
      if (!blob || blob.size >= file.size) return file;
      const baseName = (file.name || "image").replace(/\.[^.]+$/, "");
      return new File([blob], `${baseName}.jpg`, { type: "image/jpeg" });
    } catch {
      return file;
    }
  }

  function _formatDate(val) {
    if (!val) return "TBD";
    const d = new Date(val);
    if (Number.isNaN(d.getTime())) return String(val);
    return d.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function _formatTimeRange(from, to) {
    const f = String(from || "").trim();
    const t = String(to || "").trim();
    if (f && t) return `${f} - ${t}`;
    return f || t || "TBD";
  }

  function _syncFilterButtons() {
    const savedBtn = document.getElementById("savedArenasBtn");
    const attendingBtn = document.getElementById("attendingArenasBtn");

    if (savedBtn) {
      const active = activeFilter === "saved";
      savedBtn.classList.toggle("active", active);
      savedBtn.style.background = "";
      savedBtn.style.color = "";
      savedBtn.style.borderColor = "";
    }

    if (attendingBtn) {
      const active = activeFilter === "attending";
      attendingBtn.classList.toggle("active", active);
      attendingBtn.style.background = "";
      attendingBtn.style.color = "";
      attendingBtn.style.borderColor = "";
    }
  }

  function _applyCardActionStyles(cardEl, arena) {
    const joinBtn = cardEl.querySelector(".arena-join-btn");
    const likeBtn = cardEl.querySelector(".arena-like-btn");
    const joinedEl = cardEl.querySelector(".JoinedCount");
    const likesEl = cardEl.querySelector(".LikesCount");

    if (joinedEl) joinedEl.textContent = `Joined: ${Number(arena.joinedCount || 0)}`;
    if (likesEl) likesEl.textContent = `Likes: ${Number(arena.likesCount || 0)}`;

    if (joinBtn) {
      joinBtn.textContent = arena.hasJoined ? "Joined" : "Join";
      joinBtn.classList.toggle("active-joined", Boolean(arena.hasJoined));
      joinBtn.style.backgroundColor = arena.hasJoined ? "#059669" : "#2563eb";
      joinBtn.style.border = arena.hasJoined
        ? "1px solid rgba(167, 243, 208, 0.55)"
        : "1px solid rgba(191, 219, 254, 0.45)";
      joinBtn.style.color = "#ffffff";
    }

    if (likeBtn) {
      likeBtn.textContent = arena.hasLiked ? "Liked" : "Like";
      likeBtn.classList.toggle("active-liked", Boolean(arena.hasLiked));
      likeBtn.style.backgroundColor = arena.hasLiked ? "#dc2626" : "#2563eb";
      likeBtn.style.border = arena.hasLiked
        ? "1px solid rgba(254, 202, 202, 0.55)"
        : "1px solid rgba(191, 219, 254, 0.45)";
      likeBtn.style.color = "#ffffff";
    }
  }

  function _createArenaCard(arena) {
    const card = document.createElement("div");
    card.className = "dataBlock";
    card.dataset.arenaId = arena._id;

    const hostPic = arena.hostPic || "/mediafiles/defaultProfile.png";
    const images = Array.isArray(arena.images) && arena.images.length
      ? arena.images
      : arena.image
        ? [arena.image]
        : [];

    const extraMeta = [];
    if (arena.targetAudience) {
      extraMeta.push(
        `<h2 class="arenaLabel">Target</h2><h4 class="arenaDetail">${_esc(arena.targetAudience)}</h4>`
      );
    }
    if (arena.minAttendance) {
      extraMeta.push(
        `<h2 class="arenaLabel">Min Cap</h2><h4 class="arenaDetail">${_esc(arena.minAttendance)}</h4>`
      );
    }
    if (arena.joinBefore) {
      extraMeta.push(
        `<h2 class="arenaLabel">Join By</h2><h4 class="arenaDetail">${_esc(arena.joinBefore)}</h4>`
      );
    }
    if (arena.hasSpecialGuests && Array.isArray(arena.specialGuests) && arena.specialGuests.length) {
      extraMeta.push(
        `<h2 class="arenaLabel">Guests</h2><h4 class="arenaDetail">${_esc(arena.specialGuests.join(", "))}</h4>`
      );
    }

    const slidesHtml = images.length
      ? images
          .map(
            (url, idx) =>
              `<div class="block22 arena-slide" data-image-url="${_esc(url)}" title="View image ${idx + 1}" ` +
              `style="background: #0f172a url('${_esc(url)}') center center / cover no-repeat; cursor: pointer;"></div>`
          )
          .join("")
      : `<div class="block22 arena-slide-empty" ` +
        `style="background: linear-gradient(135deg, #065f46, #1d4ed8); display: flex; flex-direction: column; ` +
        `align-items: center; justify-content: center; padding: 16px; text-align: center; color: #ffffff;">` +
        `<div style="font-family: Lora, serif; font-size: 1.1rem; font-weight: 700; margin-bottom: 6px;">${_esc(arena.title)}</div>` +
        `<div style="font-size: 0.85rem; opacity: 0.9;">${_esc(arena.venue || "Venue TBD")} • ${_esc(_formatDate(arena.date))}</div>` +
        `</div>`;

    const hostName = String(arena.host || "").trim();
    const hostAttr = hostName ? ` data-profile-user="${_esc(hostName)}"` : "";
    const hostCls = hostName ? " mmun-profile-link" : "";

    card.innerHTML = `
      <div class="block1">
        <img class="userPic${hostCls}"${hostAttr} src="${_esc(hostPic)}" alt="${_esc(arena.host)}" loading="lazy"
             style="object-fit: cover; flex-shrink: 0;"
             onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
        <h3 class="arenaTitle">${_esc(arena.title)}</h3>
      </div>
      <div class="block2">
        <div class="block21">
          <h2 class="arenaLabel">Host</h2>
          <h4 class="arenaDetail${hostCls}"${hostAttr}>${_esc(hostName || "MMUN Host")}</h4>
          <h2 class="arenaLabel">Date</h2>
          <h4 class="arenaDetail">${_esc(_formatDate(arena.date))}</h4>
          <h2 class="arenaLabel">Time</h2>
          <h4 class="arenaDetail">${_esc(_formatTimeRange(arena.timeFrom, arena.timeTo))}</h4>
          <h2 class="arenaLabel">Venue</h2>
          <h4 class="arenaDetail">${_esc(arena.venue || "TBD")}</h4>
          ${extraMeta.join("")}
        </div>
        ${slidesHtml}
      </div>
      <div class="block3">
        <div class="block31">
          <h4 class="arena-description">${_esc(arena.desc || arena.description || "No description provided.")}</h4>
        </div>
        <div class="block32">
          <div class="block321">
            <h4 class="JoinedCount">Joined: ${Number(arena.joinedCount || 0)}</h4>
            <h4 class="LikesCount">Likes: ${Number(arena.likesCount || 0)}</h4>
          </div>
          <div class="block322">
            <button type="button" class="arena-join-btn">${arena.hasJoined ? "Joined" : "Join"}</button>
            <button type="button" class="arena-like-btn">${arena.hasLiked ? "Liked" : "Like"}</button>
          </div>
        </div>
      </div>
    `;

    _applyCardActionStyles(card, arena);
    return card;
  }

  function _renderFeed(items) {
    const feed = document.getElementById("arenasFeed");
    if (!feed) return;

    feed.innerHTML = "";

    if (!items || !items.length) {
      let emptyMsg = "No arenas posted yet. Tap Create to host the first one!";
      if (searchQuery) {
        emptyMsg = `No arenas matched "${searchQuery}".`;
      } else if (activeFilter === "saved") {
        emptyMsg = "You haven't liked any arenas yet.";
      } else if (activeFilter === "attending") {
        emptyMsg = "You haven't joined any arenas yet.";
      }

      const emptyEl = document.createElement("div");
      emptyEl.className = "arenas-empty-state";
      emptyEl.style.cssText =
        "grid-column:1 / -1;padding: 40px 20px; text-align: center; color: var(--text-accent); " +
        "font-family: Lora, serif; font-weight: 600; width: 100%;";
      emptyEl.textContent = emptyMsg;
      feed.appendChild(emptyEl);
      return;
    }

    const frag = document.createDocumentFragment();
    items.forEach((arena) => {
      frag.appendChild(_createArenaCard(arena));
    });
    feed.appendChild(frag);
  }

  function _syncArenaBottomLoader(feed, show) {
    if (!feed) return;
    let loader = document.getElementById("arenasBottomLoader");
    if (show) {
      if (!loader) {
        loader = document.createElement("div");
        loader.id = "arenasBottomLoader";
        loader.className = "loads arenas-loader-wrap";
        loader.style.cssText = "grid-column:1 / -1;width:100%;height:56px;margin:12px 0;display:flex;justify-content:center;align-items:center;";
        loader.innerHTML = `<div class="loadB"></div>`;
      }
      loader.style.display = "flex";
      feed.appendChild(loader);
    } else if (loader && loader.parentNode) {
      loader.remove();
    }
  }

  function _appendArenaCards(feed, items) {
    const loader = document.getElementById("arenasBottomLoader");
    const frag = document.createDocumentFragment();
    items.forEach((arena) => {
      frag.appendChild(_createArenaCard(arena));
    });
    if (loader && loader.parentNode === feed) {
      feed.insertBefore(frag, loader);
    } else {
      feed.appendChild(frag);
    }
  }

  async function loadArenas() {
    const feed = document.getElementById("arenasFeed");
    if (!feed) return;

    arenasList = [];
    seenArenaIds = [];
    seenArenaSet.clear();
    arenasHasMore = false;
    isLoadingMoreArenas = true;

    feed.innerHTML =
      `<div class="loads arenas-loader-wrap" style="grid-column:1 / -1;width:100%;padding:36px 16px;display:flex;justify-content:center;align-items:center;">` +
      `<div class="loadB"></div></div>`;

    try {
      const params = new URLSearchParams();
      params.set("filter", activeFilter);
      params.set("limit", String(ARENA_PAGE_SIZE));
      if (searchQuery) params.set("q", searchQuery);

      const res = await fetch(`/arenas?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load arenas.");
      const payload = await res.json();
      const items = Array.isArray(payload) ? payload : payload.arenas || [];
      arenasHasMore = Boolean(payload?.hasMore);

      for (const item of items) {
        const idStr = String(item._id || "");
        if (idStr && !seenArenaSet.has(idStr)) {
          seenArenaSet.add(idStr);
          seenArenaIds.push(idStr);
          arenasList.push(item);
        }
      }
      _renderFeed(arenasList);
    } catch (err) {
      console.error("Load Arenas Error:", err);
      feed.innerHTML =
        `<div style="padding:36px 16px;text-align:center;color:#dc2626;font-weight:600;width:100%;">` +
        `Could not load arenas right now. Please try again.</div>`;
    } finally {
      isLoadingMoreArenas = false;
    }
  }

  async function loadMoreArenas() {
    if (!arenasHasMore || isLoadingMoreArenas) return;
    const feed = document.getElementById("arenasFeed");
    if (!feed) return;

    isLoadingMoreArenas = true;
    _syncArenaBottomLoader(feed, true);

    try {
      const params = new URLSearchParams();
      params.set("filter", activeFilter);
      params.set("limit", String(ARENA_PAGE_SIZE));
      if (searchQuery) params.set("q", searchQuery);
      if (seenArenaIds.length) {
        params.set("seen", seenArenaIds.slice(-300).join(","));
      }

      const res = await fetch(`/arenas?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to load more arenas.");
      const payload = await res.json();
      const items = Array.isArray(payload) ? payload : payload.arenas || [];
      arenasHasMore = Boolean(payload?.hasMore);

      const fresh = [];
      for (const item of items) {
        const idStr = String(item._id || "");
        if (idStr && !seenArenaSet.has(idStr)) {
          seenArenaSet.add(idStr);
          seenArenaIds.push(idStr);
          arenasList.push(item);
          fresh.push(item);
        }
      }

      if (fresh.length) {
        _appendArenaCards(feed, fresh);
      } else {
        arenasHasMore = false;
      }
    } catch (err) {
      console.error("Load More Arenas Error:", err);
    } finally {
      isLoadingMoreArenas = false;
      _syncArenaBottomLoader(feed, false);
    }
  }

  function _openImageLightbox(url) {
    if (!url) return;
    const html = `
      <div style="position:relative;max-width:92vw;max-height:88vh;display:flex;align-items:center;justify-content:center;">
        <button type="button" id="closeArenaLightboxBtn"
                style="position:absolute;top:-14px;right:-14px;width:32px;height:32px;border-radius:50%;
                       background:#dc2626;color:#fff;border:2px solid #fff;font-weight:bold;cursor:pointer;">✕</button>
        <img id="arenaLightboxImg" alt="Arena image"
             style="max-width:90vw;max-height:84vh;border-radius:12px;object-fit:contain;box-shadow:0 16px 48px rgba(0,0,0,0.6);">
      </div>`;
    const modal = _makeModal("arena-image-lightbox", html);
    const img = modal.querySelector("#arenaLightboxImg");
    if (img) img.src = url;
    const closeBtn = modal.querySelector("#closeArenaLightboxBtn");
    if (closeBtn) closeBtn.onclick = () => _hideModal("arena-image-lightbox");
    modal.onclick = (e) => {
      if (e.target === modal) _hideModal("arena-image-lightbox");
    };
    _showModal("arena-image-lightbox");
  }

  async function _toggleCardJoin(arenaId, cardEl, btn) {
    const arena = arenasList.find((a) => a._id === arenaId);
    if (!arena || btn.disabled) return;

    const currentlyJoined = Boolean(arena.hasJoined);
    btn.disabled = true;

    try {
      const data = currentlyJoined
        ? await _del(`/arenas/${arenaId}/join`)
        : await _post(`/arenas/${arenaId}/join`);

      arena.hasJoined = Boolean(data.joined);
      arena.joinedCount = Number(data.joinedCount ?? arena.joinedCount ?? 0);
      arena.attendees = arena.joinedCount;

      if (activeFilter === "attending" && !arena.hasJoined) {
        arenasList = arenasList.filter((a) => a._id !== arenaId);
        _renderFeed(arenasList);
      } else {
        _applyCardActionStyles(cardEl, arena);
      }
      _toast(arena.hasJoined ? "Joined arena!" : "Left arena.", "info");
    } catch (err) {
      console.error("Toggle Join Error:", err);
      _toast("Could not update attendance.", "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function _toggleCardLike(arenaId, cardEl, btn) {
    const arena = arenasList.find((a) => a._id === arenaId);
    if (!arena || btn.disabled) return;

    const currentlyLiked = Boolean(arena.hasLiked);
    btn.disabled = true;

    try {
      const data = currentlyLiked
        ? await _del(`/arenas/${arenaId}/inspire`)
        : await _post(`/arenas/${arenaId}/inspire`);

      arena.hasLiked = Boolean(data.liked);
      arena.likesCount = Number(data.likesCount ?? arena.likesCount ?? 0);
      arena.inspired = arena.likesCount;
      arena.userInspired = arena.hasLiked;

      if (activeFilter === "saved" && !arena.hasLiked) {
        arenasList = arenasList.filter((a) => a._id !== arenaId);
        _renderFeed(arenasList);
      } else {
        _applyCardActionStyles(cardEl, arena);
      }
    } catch (err) {
      console.error("Toggle Like Error:", err);
      _toast("Could not update like.", "error");
    } finally {
      btn.disabled = false;
    }
  }

  function _renderImagePreviews() {
    const container = document.getElementById("addedAssetsBlock");
    const counterEl = document.querySelector("#createCentralBlock .newItemsAdded");

    if (counterEl) {
      counterEl.textContent = `${selectedFiles.length}/${MAX_IMAGES} IMAGES ADDED`;
    }
    if (!container) return;

    container.innerHTML = "";
    if (!selectedFiles.length) {
      container.style.display = "none";
      return;
    }

    container.style.display = "flex";
    selectedFiles.forEach((entry, idx) => {
      const block = document.createElement("div");
      block.className = "arenaAddedImageBlocks";
      block.style.position = "relative";
      block.style.overflow = "hidden";

      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "cancelAddedImage";
      removeBtn.textContent = "X";
      removeBtn.style.cssText =
        "position:absolute;top:6px;left:6px;z-index:2;margin:0;cursor:pointer;border:none;line-height:20px;";
      removeBtn.addEventListener("click", () => {
        const removed = selectedFiles.splice(idx, 1)[0];
        if (removed?.objectUrl) URL.revokeObjectURL(removed.objectUrl);
        _renderImagePreviews();
      });

      const img = document.createElement("img");
      img.className = "previewAddedImage";
      img.src = entry.objectUrl;
      img.alt = `Arena image ${idx + 1}`;
      img.style.cssText = "width:100%;height:100%;object-fit:cover;display:block;";

      block.appendChild(removeBtn);
      block.appendChild(img);
      container.appendChild(block);
    });
  }

  function _setSpecialGuests(enabled) {
    hasSpecialGuests = Boolean(enabled);
    const wrap = document.querySelector(".specialGuests");
    const yesBtn = document.querySelector("#bottomBay5 .dotyes");
    const noBtn = document.querySelector("#bottomBay5 .dotno");

    if (wrap) {
      wrap.classList.toggle("hidden", !hasSpecialGuests);
      wrap.style.display = hasSpecialGuests ? "block" : "none";
    }
    if (yesBtn) {
      yesBtn.style.opacity = hasSpecialGuests ? "1" : "0.6";
      yesBtn.style.boxShadow = hasSpecialGuests ? "inset 0 0 0 2px #ffffff" : "none";
    }
    if (noBtn) {
      noBtn.style.opacity = !hasSpecialGuests ? "1" : "0.6";
      noBtn.style.boxShadow = !hasSpecialGuests ? "inset 0 0 0 2px #ffffff" : "none";
    }
  }

  function _resetCreateForm() {
    const ids = [
      "arenaTitle",
      "CDate",
      "CVenue",
      "CSpan",
      "TO",
      "CTarget",
      "CMinAttendance",
      "CJBefore",
      "CEDetail",
      "specialGs",
    ];
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });

    selectedFiles.forEach((entry) => {
      if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
    });
    selectedFiles = [];

    const fileInput = document.getElementById("arenaImagesInput");
    if (fileInput) fileInput.value = "";

    _renderImagePreviews();
    _setSpecialGuests(false);
    if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(document.querySelector(".createArena"), true);
    }
  }

  async function submitCreateArena() {
    if (isSubmitting) return;

    const titleEl = document.getElementById("arenaTitle");
    const descEl = document.getElementById("CEDetail");
    const postBtn = document.getElementById("postArenabtn");

    const title = titleEl ? titleEl.value.trim() : "";
    const desc = descEl ? descEl.value.trim() : "";

    if (!title) {
      _toast("Please enter an arena title.", "error");
      if (titleEl) titleEl.focus();
      return;
    }
    if (!desc) {
      _toast("Please describe the event in detail.", "error");
      if (descEl) descEl.focus();
      return;
    }

    const fd = new FormData();
    fd.append("title", title);
    fd.append("desc", desc);
    fd.append("date", document.getElementById("CDate")?.value || "");
    fd.append("venue", (document.getElementById("CVenue")?.value || "").trim());
    fd.append("timeFrom", document.getElementById("CSpan")?.value || "");
    fd.append("timeTo", document.getElementById("TO")?.value || "");
    fd.append("targetAudience", (document.getElementById("CTarget")?.value || "").trim());
    fd.append("minAttendance", (document.getElementById("CMinAttendance")?.value || "").trim());
    fd.append("joinBefore", (document.getElementById("CJBefore")?.value || "").trim());
    fd.append("hasSpecialGuests", String(hasSpecialGuests));
    fd.append(
      "specialGuests",
      hasSpecialGuests ? (document.getElementById("specialGs")?.value || "").trim() : ""
    );

    isSubmitting = true;
    const prevLabel = postBtn ? postBtn.textContent : "POST";
    if (postBtn) {
      postBtn.disabled = true;
      postBtn.textContent = "POSTING…";
    }

    try {
      const preparedFiles = await Promise.all(
        selectedFiles.map((entry) => _compressImageIfNeeded(entry.file))
      );
      preparedFiles.forEach((file) => {
        fd.append("images", file);
      });

      const result = await window.uploadWithProgress({
        url: "/arenas",
        method: "POST",
        body: fd,
        label: "Uploading to MMUN...",
        liveNoticeType: "arena",
      });

      const payload = result.data;
      if (!payload || typeof payload !== "object") {
        throw new Error("Unexpected server response while posting arena. Please try again.");
      }

      const createdArena = payload.data || payload;
      if (!createdArena || !createdArena._id) {
        throw new Error("Arena was not saved. Please try again.");
      }

      _resetCreateForm();

      const major2 = document.getElementById("arenaMajor2");
      if (major2) major2.classList.remove("createMode");

      activeFilter = "all";
      searchQuery = "";
      const searchInput = document.getElementById("searchArena");
      if (searchInput) searchInput.value = "";
      _syncFilterButtons();

      arenasList = [createdArena, ...arenasList.filter((a) => a._id !== createdArena._id)];
      _renderFeed(arenasList);

      _toast("Arena posted successfully!", "success");
    } catch (err) {
      console.error("Post Arena Error:", err);
      const errMsg =
        err.status === 413
          ? "Images are too large to upload together. Try fewer or smaller images."
          : err.message || "Could not post arena.";
      _toast(errMsg, "error");
    } finally {
      isSubmitting = false;
      if (postBtn) {
        postBtn.disabled = false;
        postBtn.textContent = prevLabel;
      }
    }
  }

  /* ── Compatibility modal helpers (called by Notics notifications) ── */

  async function viewArena(btn, arenaId) {
    try {
      const res = await fetch(`/arenas/${arenaId}`);
      if (!res.ok) throw new Error("Failed to fetch arena details.");
      const arena = await res.json();

      const html = `
        <div class="arena-modal">
          <div class="modal-content" style="max-width:480px;">
            <div class="modal-header">
              <div class="modal-title">${_esc(arena.title)}</div>
              <button type="button" class="close-btn" onclick="Arenas.closeArenaModal()">✕</button>
            </div>
            <div class="modal-body">
              <p>${_esc(arena.desc || arena.description || "")}</p>
              <p><strong>Host:</strong> <span${arena.host ? ` class="mmun-profile-link" data-profile-user="${_esc(arena.host)}"` : ""}>${_esc(arena.host || "MMUN Host")}</span></p>
              <p><strong>Date:</strong> ${_esc(_formatDate(arena.date))} • ${_esc(_formatTimeRange(arena.timeFrom, arena.timeTo))}</p>
              <p><strong>Venue:</strong> ${_esc(arena.venue || "TBD")}</p>
              <p><strong>Attendees:</strong> <span class="attendee-count">${Number(arena.joinedCount ?? arena.attendees ?? 0)}</span></p>
              <p><strong>Likes:</strong> <span class="inspire-count">${Number(arena.likesCount ?? arena.inspired ?? 0)}</span></p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-cancel" onclick="Arenas.closeArenaModal()">Close</button>
              <button type="button" class="btn-action" onclick="Arenas.joinArena(this, '${_esc(arena._id)}')">
                ${arena.hasJoined ? "Joined" : "Join Arena"}
              </button>
              <button type="button" class="btn-action${arena.hasLiked ? " inspired" : ""}"
                      onclick="Arenas.toggleInspire(this, '${_esc(arena._id)}')">
                ${arena.hasLiked ? "Liked" : "Like"}
              </button>
            </div>
          </div>
        </div>`;

      const modal = _makeModal("arena-view-modal", html);
      modal.innerHTML = html;
      _showModal("arena-view-modal");
    } catch (err) {
      _toast(err.message || "Could not fetch arena.", "error");
    }
  }

  function closeArenaModal() {
    _hideModal("arena-view-modal");
  }

  async function joinArena(btn, arenaId) {
    const isJoined = btn.textContent.trim().toLowerCase() === "joined";
    btn.disabled = true;
    try {
      const data = isJoined
        ? await _del(`/arenas/${arenaId}/join`)
        : await _post(`/arenas/${arenaId}/join`);
      const countEl = document.querySelector(".arena-modal .attendee-count");
      if (countEl && data.joinedCount !== undefined) countEl.textContent = data.joinedCount;
      btn.textContent = data.joined ? "Joined" : "Join Arena";

      const local = arenasList.find((a) => a._id === arenaId);
      if (local) {
        local.hasJoined = Boolean(data.joined);
        local.joinedCount = Number(data.joinedCount ?? local.joinedCount);
        const cardEl = document.querySelector(`.dataBlock[data-arena-id="${arenaId}"]`);
        if (cardEl) _applyCardActionStyles(cardEl, local);
      }
    } catch {
      _toast("Could not update arena attendance.", "error");
    } finally {
      btn.disabled = false;
    }
  }

  async function toggleInspire(btn, arenaId) {
    const isInspired = btn.classList.contains("inspired");
    btn.disabled = true;
    try {
      const data = isInspired
        ? await _del(`/arenas/${arenaId}/inspire`)
        : await _post(`/arenas/${arenaId}/inspire`);
      btn.classList.toggle("inspired", Boolean(data.liked));
      btn.textContent = data.liked ? "Liked" : "Like";
      const countEl = document.querySelector(".arena-modal .inspire-count");
      if (countEl && data.likesCount !== undefined) countEl.textContent = data.likesCount;

      const local = arenasList.find((a) => a._id === arenaId);
      if (local) {
        local.hasLiked = Boolean(data.liked);
        local.likesCount = Number(data.likesCount ?? local.likesCount);
        const cardEl = document.querySelector(`.dataBlock[data-arena-id="${arenaId}"]`);
        if (cardEl) _applyCardActionStyles(cardEl, local);
      }
    } catch {
      _toast("Failed to update like.", "error");
    } finally {
      btn.disabled = false;
    }
  }

  function init() {
    const feed = document.getElementById("arenasFeed");
    if (feed && !feed.dataset.wired) {
      feed.addEventListener("click", (e) => {
        const joinBtn = e.target.closest(".arena-join-btn");
        if (joinBtn) {
          const card = joinBtn.closest(".dataBlock");
          if (card?.dataset.arenaId) _toggleCardJoin(card.dataset.arenaId, card, joinBtn);
          return;
        }
        const likeBtn = e.target.closest(".arena-like-btn");
        if (likeBtn) {
          const card = likeBtn.closest(".dataBlock");
          if (card?.dataset.arenaId) _toggleCardLike(card.dataset.arenaId, card, likeBtn);
          return;
        }
        const slide = e.target.closest(".arena-slide");
        if (slide?.dataset.imageUrl) {
          _openImageLightbox(slide.dataset.imageUrl);
        }
      });
      feed.dataset.wired = "true";
    }

    const arenaScrollEl = document.getElementById("arenaMajor2");
    if (arenaScrollEl && !arenaScrollEl.dataset.scrollWired) {
      arenaScrollEl.addEventListener("scroll", () => {
        if (
          arenaScrollEl.scrollTop + arenaScrollEl.clientHeight >=
          arenaScrollEl.scrollHeight - 600
        ) {
          loadMoreArenas();
        }
      });
      arenaScrollEl.dataset.scrollWired = "true";
    }

    const savedBtn = document.getElementById("savedArenasBtn");
    if (savedBtn && !savedBtn.dataset.wired) {
      savedBtn.addEventListener("click", () => {
        activeFilter = activeFilter === "saved" ? "all" : "saved";
        _syncFilterButtons();
        loadArenas();
      });
      savedBtn.dataset.wired = "true";
    }

    const attendingBtn = document.getElementById("attendingArenasBtn");
    if (attendingBtn && !attendingBtn.dataset.wired) {
      attendingBtn.addEventListener("click", () => {
        activeFilter = activeFilter === "attending" ? "all" : "attending";
        _syncFilterButtons();
        loadArenas();
      });
      attendingBtn.dataset.wired = "true";
    }

    const searchInput = document.getElementById("searchArena");
    if (searchInput && !searchInput.dataset.wired) {
      searchInput.addEventListener("input", () => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          searchQuery = searchInput.value.trim();
          loadArenas();
        }, 300);
      });
      if (window.MMUNSearchSuggest) {
        window.MMUNSearchSuggest.attach({
          input: searchInput,
          getSuggestions: () => {
            const suggestions = [];
            arenasList.forEach((a) => {
              if (a.title) suggestions.push({ label: a.title, value: a.title, meta: a.venue || "Arena", icon: "celebration" });
              if (a.venue) suggestions.push({ label: a.venue, value: a.venue, meta: "Venue", icon: "location_on" });
              if (a.host) suggestions.push({ label: a.host, value: a.host, meta: "Host", icon: "person" });
            });
            return suggestions;
          },
          onSelect: (item) => {
            clearTimeout(searchTimer);
            searchQuery = item.value.trim();
            loadArenas();
          },
        });
      }
      searchInput.dataset.wired = "true";
    }

    const addImagesBtn = document.querySelector("#createCentralBlock .addNewItemBtn");
    const fileInput = document.getElementById("arenaImagesInput");
    if (addImagesBtn && fileInput && !addImagesBtn.dataset.wired) {
      addImagesBtn.addEventListener("click", () => fileInput.click());
      addImagesBtn.dataset.wired = "true";
    }
    if (fileInput && !fileInput.dataset.wired) {
      fileInput.addEventListener("change", () => {
        const picked = Array.from(fileInput.files || []).filter((f) =>
          f.type.startsWith("image/")
        );
        if (!picked.length) {
          fileInput.value = "";
          return;
        }
        const remaining = MAX_IMAGES - selectedFiles.length;
        if (remaining <= 0) {
          _toast(`Maximum of ${MAX_IMAGES} images allowed.`, "error");
          fileInput.value = "";
          return;
        }
        if (picked.length > remaining) {
          _toast(`Only ${remaining} more image(s) added (max ${MAX_IMAGES}).`, "info");
        }
        picked.slice(0, remaining).forEach((file) => {
          selectedFiles.push({
            file,
            objectUrl: URL.createObjectURL(file),
          });
        });
        fileInput.value = "";
        _renderImagePreviews();
      });
      fileInput.dataset.wired = "true";
    }

    const yesBtn = document.querySelector("#bottomBay5 .dotyes");
    const noBtn = document.querySelector("#bottomBay5 .dotno");
    if (yesBtn && !yesBtn.dataset.wired) {
      yesBtn.addEventListener("click", () => _setSpecialGuests(true));
      yesBtn.dataset.wired = "true";
    }
    if (noBtn && !noBtn.dataset.wired) {
      noBtn.addEventListener("click", () => _setSpecialGuests(false));
      noBtn.dataset.wired = "true";
    }

    const postBtn = document.getElementById("postArenabtn");
    if (postBtn && !postBtn.dataset.wired) {
      postBtn.addEventListener("click", submitCreateArena);
      postBtn.dataset.wired = "true";
    }

    _setSpecialGuests(false);
    _renderImagePreviews();
    _syncFilterButtons();
    loadArenas();
  }

  return {
    loadArenas,
    submitCreateArena,
    viewArena,
    closeArenaModal,
    joinArena,
    toggleInspire,
    init,
  };
})();

/* ── Nounces (announcements, subscriptions, timetables) ──── */

const Nounces = (() => {
  /* ── Current logged-in user identity from header DOM ── */
  function _getCurrentUser() {
    const nameEl = document.querySelector("#HEADER-USERNAME h3");
    const picEl = document.getElementById("HEADER-PROFILEPIC");
    const username = (nameEl?.textContent || "Comrade").trim() || "Comrade";

    let avatar = "/mediafiles/defaultProfile.png";
    const bg = picEl?.style?.backgroundImage || picEl?.style?.background || "";
    const match = bg.match(/url\(['"]?([^'")]+)['"]?\)/i);
    if (match && match[1]) avatar = match[1];

    return { username, avatar };
  }

  function _storageSuffix() {
    return _getCurrentUser().username.toLowerCase().replace(/[^a-z0-9_-]/g, "_");
  }

  function _keys() {
    const s = _storageSuffix();
    return {
      announcer: `mmun_nounce_announcer_${s}`,
      subs: `mmun_nounce_subs_${s}`,
      items: `mmun_nounce_items_${s}`,
      saved: `mmun_nounce_saved_${s}`,
      kept: `mmun_nounce_kept_${s}`,
    };
  }

  /* ── Inline SVG Timetable Illustrations (offline-safe data URIs) ── */
  function _buildTimetableSvg(heading, subtitle, rows, accentHex) {
    const rowSvg = rows
      .map((r, idx) => {
        const y = 132 + idx * 54;
        return `
          <rect x="28" y="${y}" width="744" height="44" rx="8" fill="${idx % 2 === 0 ? "#18252f" : "#121b22"}" stroke="rgba(148,163,184,0.22)" />
          <text x="44" y="${y + 27}" fill="${accentHex}" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="700">${r.day}</text>
          <text x="148" y="${y + 27}" fill="#e2e8f0" font-family="system-ui, -apple-system, sans-serif" font-size="14" font-weight="600">${r.unit}</text>
          <text x="468" y="${y + 27}" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="13">${r.time}</text>
          <text x="635" y="${y + 27}" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="13" font-weight="600">${r.hall}</text>
        `;
      })
      .join("");

    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440">
        <rect width="800" height="440" fill="#0b1116" />
        <rect x="16" y="16" width="768" height="408" rx="14" fill="#0f172a" stroke="${accentHex}" stroke-width="2" />
        <rect x="16" y="16" width="768" height="82" rx="14" fill="${accentHex}" fill-opacity="0.16" />
        <text x="34" y="52" fill="#f8fafc" font-family="Georgia, serif" font-size="22" font-weight="700">${heading}</text>
        <text x="34" y="78" fill="#cbd5e1" font-family="system-ui, -apple-system, sans-serif" font-size="13">${subtitle}</text>
        <text x="44" y="118" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700">DAY</text>
        <text x="148" y="118" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700">COURSE / SESSION</text>
        <text x="468" y="118" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700">TIME</text>
        <text x="635" y="118" fill="#94a3b8" font-family="system-ui, -apple-system, sans-serif" font-size="11" font-weight="700">VENUE</text>
        ${rowSvg}
      </svg>
    `.trim();

    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  /* ── Static Directory & Seed Data ── */
  const STATIC_ANNOUNCERS = [
    {
      announcerId: "ANN-1042",
      username: "RickDeazer",
      role: "BSc Computer Science Year 3 Rep",
      dept: "School of Information Sciences",
      avatar: "/mediafiles/boynguitar.png",
      subscribers: 248,
    },
    {
      announcerId: "ANN-2089",
      username: "BAIH",
      role: "Academic Affairs Coordinator",
      dept: "MMUN Academic Guild",
      avatar: "/mediafiles/africanGirl.jpg",
      subscribers: 412,
    },
    {
      announcerId: "ANN-3115",
      username: "DeanCS",
      role: "Chair of Computing Department",
      dept: "Department of Computer Science",
      avatar: "/mediafiles/MMUNlogo_production.png",
      subscribers: 865,
    },
    {
      announcerId: "ANN-4077",
      username: "DrKamau",
      role: "Senior Lecturer — Systems & Networks",
      dept: "School of Computing",
      avatar: "/mediafiles/darkgirl.jpg",
      subscribers: 319,
    },
    {
      announcerId: "ANN-5018",
      username: "ExamOffice",
      role: "University Examinations Secretariat",
      dept: "Academic Registrar Office",
      avatar: "/mediafiles/profileOfagirl.jpg",
      subscribers: 1240,
    },
    {
      announcerId: "ANN-5510",
      username: "HostelUnion",
      role: "Student Welfare & Accommodation",
      dept: "MMUN Students Council",
      avatar: "/mediafiles/defaultProfile.png",
      subscribers: 690,
    },
  ];

  const SEED_TIMETABLE_CS = _buildTimetableSvg(
    "BSc Computer Science — Week 8 Master Schedule",
    "Effective Monday to Friday · Semester II · Issued by ANN-3115",
    [
      { day: "MON", unit: "COM 312 · Operating Systems", time: "08:00 - 10:00", hall: "LH 3" },
      { day: "TUE", unit: "COM 314 · Distributed Computing", time: "10:30 - 12:30", hall: "Lab 2" },
      { day: "WED", unit: "COM 318 · Compiler Design", time: "14:00 - 16:00", hall: "SCI-204" },
      { day: "THU", unit: "COM 320 · Software Engineering", time: "09:00 - 11:00", hall: "LH 1" },
      { day: "FRI", unit: "COM 322 · Machine Learning Seminar", time: "11:00 - 13:00", hall: "Auditorium" },
    ],
    "#10b981"
  );

  const SEED_TIMETABLE_EXAMS = _buildTimetableSvg(
    "CAT II Block Timetable — Faculty of Science",
    "Assessment Window: Next Week · Carry Student ID & Clearance Card",
    [
      { day: "MON", unit: "MAT 210 · Linear Algebra II", time: "08:30 - 10:00", hall: "Hall B" },
      { day: "TUE", unit: "COM 312 · Operating Systems CAT", time: "11:00 - 12:30", hall: "Sci-B" },
      { day: "WED", unit: "STA 205 · Probability Models", time: "14:00 - 15:30", hall: "MPH 1" },
      { day: "THU", unit: "COM 314 · Distributed Systems CAT", time: "09:00 - 10:30", hall: "Lab 1" },
      { day: "FRI", unit: "IRD 301 · Research Methods", time: "13:30 - 15:00", hall: "LH 4" },
    ],
    "#3b82f6"
  );

  const SEED_ITEMS = [
    {
      id: "nounce-seed-1",
      type: "class",
      title: "COM 312 — Operating Systems Makeup Lecture",
      body: "We will cover Deadlock Avoidance, Banker's Algorithm worked examples, and Memory Paging before next week's CAT. Please review slides 4–7 beforehand.",
      authorUsername: "DrKamau",
      authorAvatar: "/mediafiles/darkgirl.jpg",
      announcerId: "ANN-4077",
      createdLabel: "35 mins ago",
      createdAt: Date.now() - 35 * 60 * 1000,
      meta: {
        date: "2026-12-07",
        from: "10:00",
        to: "12:00",
        venue: "Lecture Hall 3",
        lecturer: "Dr. Kamau",
        cohort: "BSc CS Year 3",
      },
      image: "/mediafiles/chalk-4829602_1280.jpg",
    },
    {
      id: "nounce-seed-2",
      type: "cat",
      title: "COM 312 & COM 314 Combined CAT II Seating & Rules",
      body: "Bring your physical Student ID, non-programmable calculator, and blue/black pen. Doors seal 10 minutes before start time; bags stay at the front aisle.",
      authorUsername: "ExamOffice",
      authorAvatar: "/mediafiles/profileOfagirl.jpg",
      announcerId: "ANN-5018",
      createdLabel: "2 hrs ago",
      createdAt: Date.now() - 2 * 3600 * 1000,
      meta: {
        date: "2026-12-09",
        time: "11:00",
        venue: "Science Complex Hall B",
        duration: "1 hr 30 mins",
      },
      image: "",
    },
    {
      id: "nounce-seed-3",
      type: "reminder",
      title: "Portal Unit Registration & Fee Clearance Lockout",
      body: "All continuing students must confirm registered units on the student portal before Friday 5:00 PM so your exam cards generate without manual overrides.",
      authorUsername: "BAIH",
      authorAvatar: "/mediafiles/africanGirl.jpg",
      announcerId: "ANN-2089",
      createdLabel: "4 hrs ago",
      createdAt: Date.now() - 4 * 3600 * 1000,
      meta: {
        deadline: "2026-12-11T17:00",
        priority: "Urgent",
        target: "All Continuing Students",
      },
      image: "",
    },
    {
      id: "nounce-seed-4",
      type: "class",
      title: "COM 318 — Lab Demo & Group Project Check-in",
      body: "Groups 1 to 8 will demonstrate their lexical analyzer prototype during the practical session. Ensure one team member pushes the latest commit.",
      authorUsername: "RickDeazer",
      authorAvatar: "/mediafiles/boynguitar.png",
      announcerId: "ANN-1042",
      createdLabel: "Yesterday",
      createdAt: Date.now() - 22 * 3600 * 1000,
      meta: {
        date: "2026-12-08",
        from: "14:00",
        to: "16:00",
        venue: "Computing Lab 2",
        lecturer: "Mr. Ochieng",
        cohort: "CS Year 3 Groups 1–8",
      },
      image: "",
    },
    {
      id: "nounce-seed-5",
      type: "reminder",
      title: "Hostel Wing B Water Maintenance Notice",
      body: "Scheduled tank cleaning will run between 9:00 AM and 1:00 PM tomorrow. Residents are advised to store adequate water tonight.",
      authorUsername: "HostelUnion",
      authorAvatar: "/mediafiles/defaultProfile.png",
      announcerId: "ANN-5510",
      createdLabel: "Yesterday",
      createdAt: Date.now() - 28 * 3600 * 1000,
      meta: {
        deadline: "2026-12-06T13:00",
        priority: "Important",
        target: "Wing B Residents",
      },
      image: "",
    },
    {
      id: "nounce-tt-1",
      type: "timetable",
      title: "BSc Computer Science — Week 8 Lecture Timetable",
      body: "",
      authorUsername: "DeanCS",
      authorAvatar: "/mediafiles/MMUNlogo_production.png",
      announcerId: "ANN-3115",
      createdLabel: "Updated today",
      createdAt: Date.now() - 6 * 3600 * 1000,
      meta: {},
      image: SEED_TIMETABLE_CS,
    },
    {
      id: "nounce-tt-2",
      type: "timetable",
      title: "Faculty of Science — CAT II Exam Schedule",
      body: "",
      authorUsername: "ExamOffice",
      authorAvatar: "/mediafiles/profileOfagirl.jpg",
      announcerId: "ANN-5018",
      createdLabel: "Updated 1d ago",
      createdAt: Date.now() - 25 * 3600 * 1000,
      meta: {},
      image: SEED_TIMETABLE_EXAMS,
    },
  ];

  /* ── Local State ── */
  const state = {
    activeSection: "announcements", // "announcements" | "saved" | "timetables" | "kept"
    activeMode: null, // null | "onboarding" | "composer" | "subscribe"
    searchQuery: "",
    categoryFilter: "all", // "all" | "class" | "cat" | "exam" | "assignment" | "reminder"
    announcerProfile: null,
    subscriptions: [],
    announcersDirectory: [],
    items: [],
    hasServerItems: false,
    savedIds: new Set(),
    keptIds: new Set(),
    expandedDetailIds: new Set(),
    draftImageDataUrl: "",
    selectedFile: null,
    composerPriority: "Normal",
    moreDetailsOpen: false,
    imagePanelOpen: false,
    zoomedTimetableId: null,
    isPublishing: false,
    initialized: false,
  };

  /* ── Utilities ── */
  function _esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function _writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (err) {
      console.warn("Nounces storage write failed:", err);
    }
  }

  function showToast(message, type = "info") {
    const existing = document.getElementById("arenas-floating-toast");
    if (existing) existing.remove();
    const el = document.createElement("div");
    el.id = "arenas-floating-toast";
    el.textContent = message;
    el.style.cssText =
      "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:10050;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:10px;color:#fff;" +
      "font-weight:600;font-size:14px;pointer-events:none;" +
      `background:${type === "error" ? "#dc2626" : type === "success" ? "#059669" : "#1d4ed8"};` +
      "box-shadow:0 4px 16px rgba(0,0,0,0.35);";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  function _formatDateShort(dateStr) {
    if (!dateStr) return "TBD";
    const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  }

  function _formatTime12(timeStr) {
    if (!timeStr) return "";
    const parts = String(timeStr).split(":");
    if (parts.length < 2) return timeStr;
    const h = Number(parts[0]);
    const m = parts[1];
    if (Number.isNaN(h)) return timeStr;
    const suffix = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 === 0 ? 12 : h % 12;
    return `${h12}:${m} ${suffix}`;
  }

  function _formatDeadline(dtStr) {
    if (!dtStr) return "Open Notice";
    const d = new Date(dtStr);
    if (Number.isNaN(d.getTime())) return dtStr;
    return d.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  }

  /* ── Load & Save Persistence ── */
  function _loadState() {
    const keys = _keys();
    state.announcerProfile = _readJson(keys.announcer, null);

    const savedSubs = _readJson(keys.subs, null);
    state.subscriptions = Array.isArray(savedSubs) ? savedSubs : ["ANN-1042", "ANN-2089"];

    const savedSet = _readJson(keys.saved, null);
    state.savedIds = new Set(Array.isArray(savedSet) ? savedSet : ["nounce-seed-2"]);

    const keptSet = _readJson(keys.kept, null);
    state.keptIds = new Set(Array.isArray(keptSet) ? keptSet : ["nounce-seed-1", "nounce-seed-3"]);

    const customItems = _readJson(keys.items, []);
    const customList = Array.isArray(customItems) ? customItems : [];
    const customIds = new Set(customList.map((x) => x.id));
    const mergedSeeds = SEED_ITEMS.filter((x) => !customIds.has(x.id));
    state.items = [...customList, ...mergedSeeds].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function _saveCustomItems() {
    const keys = _keys();
    const seedIds = new Set(SEED_ITEMS.map((x) => x.id));
    const customOnly = state.items.filter((x) => !seedIds.has(x.id));
    _writeJson(keys.items, customOnly);
  }

  function _saveFlags() {
    const keys = _keys();
    _writeJson(keys.saved, Array.from(state.savedIds));
    _writeJson(keys.kept, Array.from(state.keptIds));
  }

  function _saveSubs() {
    _writeJson(_keys().subs, state.subscriptions);
  }

  function _saveAnnouncerProfile(profile) {
    state.announcerProfile = profile;
    _writeJson(_keys().announcer, profile);
  }

  async function refreshState(silent = true) {
    try {
      const data = await _apiJson("/api/nounces/state");
      if (data?.announcerProfile !== undefined) {
        _saveAnnouncerProfile(data.announcerProfile);
      }
      if (Array.isArray(data?.subscriptions)) {
        state.subscriptions = data.subscriptions;
        _saveSubs();
      }
      if (Array.isArray(data?.announcers)) {
        state.announcersDirectory = data.announcers;
      }
      if (Array.isArray(data?.items)) {
        if (data.items.length > 0) {
          state.hasServerItems = true;
          const seenIds = new Set();
          state.items = data.items.filter((item) => {
            if (!item || !item.id || seenIds.has(item.id)) return false;
            seenIds.add(item.id);
            return true;
          });
          state.savedIds = new Set(data.savedIds || []);
          state.keptIds = new Set(data.keptIds || []);
          _saveFlags();
        } else if (!state.hasServerItems && !state.items.length) {
          state.items = [...SEED_ITEMS];
        }
      }
      _syncToolbarAndViews();
    } catch (err) {
      if (!silent) showToast(err.message || "Could not load Nounces", "error");
    }
  }

  function _getAllAnnouncers() {
    const map = new Map();
    for (const a of state.announcersDirectory) {
      map.set(a.announcerId, a);
    }
    if (state.announcerProfile && !map.has(state.announcerProfile.announcerId)) {
      const me = _getCurrentUser();
      map.set(state.announcerProfile.announcerId, {
        announcerId: state.announcerProfile.announcerId,
        username: me.username,
        role: state.announcerProfile.role || "MMUN Announcer",
        dept: state.announcerProfile.dept || "Campus Channel",
        avatar: me.avatar,
        subscribers: 0,
        isSelf: true,
      });
    }
    if (map.size === 0) {
      for (const s of STATIC_ANNOUNCERS) {
        map.set(s.announcerId, s);
      }
    }
    return Array.from(map.values());
  }

  /* ── View Switching (All Inline, Zero Popups) ── */
  function _syncToolbarAndViews() {
    const announceBtn = document.getElementById("nounceAnnounceBtn");
    const filterStrip = document.getElementById("nounceFilterStrip");
    const catRow = document.getElementById("nounceCategoryChips");

    document.querySelectorAll("[data-nounce-section]").forEach((btn) => {
      const sec = btn.dataset.nounceSection;
      btn.classList.toggle("is-active", !state.activeMode && sec === state.activeSection);
    });

    if (announceBtn) {
      const isModeOpen = Boolean(state.activeMode);
      announceBtn.classList.toggle("is-open", isModeOpen);
      announceBtn.innerHTML = isModeOpen
        ? `<span aria-hidden="true">✕</span><span>Close</span>`
        : `<span class="nounce-plus-mark" aria-hidden="true">+</span><span>Announce</span>`;
    }

    if (filterStrip) {
      filterStrip.classList.toggle("is-hidden", Boolean(state.activeMode));
    }

    if (catRow) {
      catRow.classList.toggle("is-hidden", state.activeSection === "timetables");
    }

    const viewMap = {
      feed: document.getElementById("nounceFeedView"),
      timetables: document.getElementById("nounceTimetablesView"),
      onboarding: document.getElementById("nounceOnboardingView"),
      composer: document.getElementById("nounceComposerView"),
      subscribe: document.getElementById("nounceSubscribeView"),
    };

    Object.values(viewMap).forEach((el) => {
      if (el) el.classList.remove("is-visible");
    });

    if (state.activeMode === "onboarding" && viewMap.onboarding) {
      viewMap.onboarding.classList.add("is-visible");
      _renderAnnouncerDirectory("announcerDirResults", document.getElementById("announcerDirSearchInput")?.value || "");
      return;
    }

    if (state.activeMode === "composer" && viewMap.composer) {
      _syncComposerHeader();
      _applyComposerType(document.getElementById("nounceTypeSelect")?.value || "class");
      viewMap.composer.classList.add("is-visible");
      return;
    }

    if (state.activeMode === "subscribe" && viewMap.subscribe) {
      viewMap.subscribe.classList.add("is-visible");
      _renderAnnouncerDirectory("announcerDirResults2", document.getElementById("announcerDirSearchInput2")?.value || "");
      return;
    }

    if (state.activeSection === "timetables" && viewMap.timetables) {
      viewMap.timetables.classList.add("is-visible");
      _renderTimetables();
    } else if (viewMap.feed) {
      viewMap.feed.classList.add("is-visible");
      _renderFeed();
    }
  }

  function switchSection(sectionName) {
    state.activeMode = null;
    state.activeSection = sectionName;
    if (sectionName !== "timetables") state.zoomedTimetableId = null;
    _syncToolbarAndViews();
  }

  function handleAnnounceButtonClick() {
    if (state.activeMode) {
      state.activeMode = null;
      _syncToolbarAndViews();
      return;
    }

    if (state.announcerProfile && state.announcerProfile.announcerId) {
      state.activeMode = "composer";
    } else {
      state.activeMode = "onboarding";
      const formEl = document.querySelector("#nounceOnboardingView .nounce-become-form");
      const issuedEl = document.getElementById("newAnnouncerIssuedCard");
      if (formEl) formEl.classList.remove("hidden");
      if (issuedEl) issuedEl.classList.add("hidden");
    }
    _syncToolbarAndViews();
  }

  /* ── Become an Announcer ── */
  async function activateAnnouncer() {
    const btn = document.getElementById("activateAnnouncerBtn");
    const roleInput = document.getElementById("announcerRoleInput");
    const deptInput = document.getElementById("announcerDeptInput");
    const role = (roleInput?.value || "").trim() || "Class / Community Announcer";
    const dept = (deptInput?.value || "").trim() || "MMUN Campus Channel";

    if (btn) btn.disabled = true;
    try {
      const res = await _apiJson("/api/nounces/announcer", {
        method: "POST",
        body: { role, dept },
      });
      const profile = res?.announcerProfile;
      if (!profile?.announcerId) throw new Error("Announcer ID missing from server");
      _saveAnnouncerProfile(profile);

      const formEl = document.querySelector("#nounceOnboardingView .nounce-become-form");
      const issuedEl = document.getElementById("newAnnouncerIssuedCard");
      const idTextEl = document.getElementById("issuedAnnouncerIdText");

      if (formEl) formEl.classList.add("hidden");
      if (idTextEl) idTextEl.textContent = profile.announcerId;
      if (issuedEl) issuedEl.classList.remove("hidden");

      showToast(`Announcer ID ${profile.announcerId} activated and saved!`, "success");
      refreshState(true);
    } catch (err) {
      showToast(err.message || "Could not activate Announcer ID", "error");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function _copyText(text) {
    if (!text) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showToast(`Copied ${text}`, "success");
    } catch {
      showToast(`Your ID: ${text}`, "info");
    }
  }

  function _syncComposerHeader() {
    const idEl = document.getElementById("composerAnnouncerId");
    const roleEl = document.getElementById("composerAnnouncerRole");
    if (idEl) idEl.textContent = state.announcerProfile?.announcerId || "ANN-0000";
    if (roleEl) roleEl.textContent = state.announcerProfile?.role || "MMUN Announcer";
  }

  /* ── Announcer Directory & Subscriptions ── */
  let dirSearchTimer = null;
  function _scheduleRemoteAnnouncerSearch(targetId, query) {
    if (dirSearchTimer) clearTimeout(dirSearchTimer);
    dirSearchTimer = setTimeout(async () => {
      try {
        const q = encodeURIComponent(String(query || "").trim());
        const data = await _apiJson(`/api/nounces/announcers?q=${q}`);
        if (Array.isArray(data?.announcers)) {
          state.announcersDirectory = data.announcers;
          _renderAnnouncerDirectory(targetId, query);
        }
      } catch {
        // retain local list
      }
    }, 220);
  }

  function _renderAnnouncerDirectory(targetId, query) {
    const container = document.getElementById(targetId);
    if (!container) return;

    const q = (query || "").trim().toLowerCase().replace(/^@/, "");
    const all = _getAllAnnouncers();
    const filtered = !q
      ? all
      : all.filter(
          (a) =>
            a.username.toLowerCase().includes(q) ||
            a.announcerId.toLowerCase().includes(q) ||
            a.role.toLowerCase().includes(q) ||
            a.dept.toLowerCase().includes(q)
        );

    if (!filtered.length) {
      container.innerHTML = `
        <div class="nounce-empty-state" style="padding:20px;">
          <div>No announcer matched "<strong>${_esc(query)}</strong>".</div>
          <small>Try a username like @RickDeazer or an ID like ANN-1042.</small>
        </div>`;
      return;
    }

    container.innerHTML = filtered
      .map((a) => {
        const isSub = state.subscriptions.includes(a.announcerId) || a.subscribed;
        const uname = String(a.username || "").trim();
        const uAttr = uname ? ` data-profile-user="${_esc(uname)}"` : "";
        const uCls = uname ? " mmun-profile-link" : "";
        return `
          <div class="nounce-dir-row">
            <div class="nounce-dir-left">
              <img class="nounce-avatar${uCls}"${uAttr} src="${_esc(a.avatar)}" alt="${_esc(a.username)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
              <div style="min-width:0;">
                <div class="nounce-dir-name"><span class="${uCls.trim()}"${uAttr}>@${_esc(a.username)}</span> · <code class="nounce-id-code" style="font-size:0.75rem;">${_esc(a.announcerId)}</code></div>
                <div class="nounce-dir-meta">${_esc(a.role)} · ${_esc(a.dept)}</div>
              </div>
            </div>
            ${
              a.isSelf
                ? `<span class="nounce-footer-status">You</span>`
                : `<button type="button" class="nounce-sub-mini-btn ${isSub ? "is-subscribed" : ""}" data-toggle-sub="${_esc(a.announcerId)}" data-sub-name="${_esc(a.username)}">
                    ${isSub ? "Subscribed ✓" : "Subscribe"}
                  </button>`
            }
          </div>`;
      })
      .join("");
  }

  async function toggleSubscription(announcerId, displayName) {
    if (!announcerId) return;
    const idx = state.subscriptions.indexOf(announcerId);
    const wasSubscribed = idx >= 0;

    if (wasSubscribed) {
      state.subscriptions.splice(idx, 1);
    } else {
      state.subscriptions.push(announcerId);
    }
    _saveSubs();

    const rerender = () => {
      if (state.activeMode === "onboarding") {
        _renderAnnouncerDirectory("announcerDirResults", document.getElementById("announcerDirSearchInput")?.value || "");
      } else if (state.activeMode === "subscribe") {
        _renderAnnouncerDirectory("announcerDirResults2", document.getElementById("announcerDirSearchInput2")?.value || "");
      } else if (!state.activeMode) {
        _renderFeed();
      }
    };
    rerender();

    try {
      if (wasSubscribed) {
        await _apiJson(`/api/nounces/subscribe/${encodeURIComponent(announcerId)}`, {
          method: "DELETE",
        });
        showToast(`Unsubscribed from ${displayName || announcerId}.`, "info");
      } else {
        await _apiJson("/api/nounces/subscribe", {
          method: "POST",
          body: { announcerId },
        });
        showToast(`Subscribed to ${displayName || announcerId}!`, "success");
      }
    } catch (err) {
      if (err.status === 404) {
        showToast(wasSubscribed ? `Unsubscribed from ${displayName || announcerId}.` : `Subscribed to ${displayName || announcerId}!`, wasSubscribed ? "info" : "success");
        return;
      }
      // revert on real API error
      if (wasSubscribed) state.subscriptions.push(announcerId);
      else state.subscriptions = state.subscriptions.filter((id) => id !== announcerId);
      _saveSubs();
      rerender();
      showToast(err.message || "Subscription update failed", "error");
    }
  }

  /* ── Dynamic Adaptive Composer ── */
  const TYPE_CONFIG = {
    class: {
      titlePlaceholder: "Title (optional) — e.g. COM 312...",
      imageLabel: "Image (optional)",
      imageHint: "Optional attachment",
      publishLabel: "Post",
    },
    cat: {
      titlePlaceholder: "Title (optional) — e.g. CAT II...",
      imageLabel: "Image (optional)",
      imageHint: "Optional attachment",
      publishLabel: "Post CAT",
    },
    exam: {
      titlePlaceholder: "Title (optional) — e.g. Final Exam...",
      imageLabel: "Image (optional)",
      imageHint: "Optional attachment",
      publishLabel: "Post EXAM",
    },
    assignment: {
      titlePlaceholder: "Title (optional) — e.g. Lab 4...",
      imageLabel: "Image (optional)",
      imageHint: "Optional attachment",
      publishLabel: "Post",
    },
    reminder: {
      titlePlaceholder: "Title (optional)...",
      imageLabel: "Image (optional)",
      imageHint: "Optional attachment",
      publishLabel: "Post",
    },
    timetable: {
      titlePlaceholder: "Timetable title (optional)...",
      imageLabel: "Timetable Image *",
      imageHint: "Required image",
      publishLabel: "Post Timetable",
    },
  };

  function _syncPriorityButtons(priorityVal = state.composerPriority) {
    const clean = ["Normal", "Important", "Urgent"].includes(priorityVal) ? priorityVal : "Normal";
    state.composerPriority = clean;
    const hiddenInput = document.getElementById("nouncePriorityInput");
    if (hiddenInput) hiddenInput.value = clean;
    document.querySelectorAll("#nouncePriorityGroup .nounce-priority-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.priorityVal === clean);
    });
  }

  function _syncComposerExtrasVisibility(type = document.getElementById("nounceTypeSelect")?.value || "class") {
    const isTimetable = type === "timetable";
    const toolsRow = document.querySelector("#nounceDynamicFields .nounce-composer-tools");
    const morePanel = document.getElementById("nounceMoreDetailsPanel");
    const moreBtn = document.getElementById("nounceMoreDetailsBtn");
    const moreLabel = document.getElementById("nounceMoreDetailsLabel");
    const uploadSec = document.getElementById("nounceUploadSection");
    const imgBtn = document.getElementById("nounceQuickImageBtn");
    const hasImage = Boolean(state.selectedFile || state.draftImageDataUrl);

    if (toolsRow) toolsRow.classList.toggle("hidden", isTimetable);

    if (morePanel) {
      morePanel.classList.toggle("hidden", isTimetable || !state.moreDetailsOpen);
    }
    if (moreBtn) {
      moreBtn.classList.toggle("is-open", !isTimetable && state.moreDetailsOpen);
      moreBtn.setAttribute("aria-expanded", !isTimetable && state.moreDetailsOpen ? "true" : "false");
    }
    if (moreLabel) {
      moreLabel.textContent = state.moreDetailsOpen ? "Hide details" : "+ More details";
    }

    const showUpload = isTimetable || state.imagePanelOpen || hasImage;
    if (uploadSec) uploadSec.classList.toggle("hidden", !showUpload);
    if (imgBtn) {
      imgBtn.classList.toggle("is-open", !isTimetable && showUpload);
      imgBtn.setAttribute("aria-expanded", !isTimetable && showUpload ? "true" : "false");
    }

    if (!isTimetable && state.moreDetailsOpen && window.SmartDateTime) {
      if (typeof window.SmartDateTime.applyDefaults === "function") {
        window.SmartDateTime.applyDefaults(morePanel);
      }
      if (typeof window.SmartDateTime.syncAll === "function") {
        window.SmartDateTime.syncAll(morePanel);
      }
    }
  }

  function _applyComposerType(type) {
    const cfg = TYPE_CONFIG[type] || TYPE_CONFIG.class;
    const dynamicWrap = document.getElementById("nounceDynamicFields");
    const titleInputEl = document.getElementById("nounceTitleInput");
    const imgLabelEl = document.getElementById("nounceImageLabel");
    const uploadHintEl = document.getElementById("nounceUploadHint");
    const publishBtn = document.getElementById("nouncePublishBtn");
    const feedbackEl = document.getElementById("nounceComposerFeedback");

    if (dynamicWrap) dynamicWrap.dataset.postType = type;
    if (titleInputEl) titleInputEl.placeholder = cfg.titlePlaceholder;
    if (imgLabelEl) imgLabelEl.textContent = cfg.imageLabel;
    if (uploadHintEl) uploadHintEl.textContent = cfg.imageHint;
    if (publishBtn) publishBtn.textContent = cfg.publishLabel;
    if (feedbackEl) feedbackEl.classList.add("hidden");

    document.querySelectorAll("#nounceDynamicFields .nounce-type-section").forEach((sec) => {
      const types = (sec.dataset.forTypes || "").split(/\s+/).filter(Boolean);
      sec.classList.toggle("hidden", !types.includes(type));
    });

    _syncPriorityButtons(state.composerPriority);
    _syncComposerExtrasVisibility(type);

    if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(document.getElementById("nounceDynamicFields"));
    }
  }

  function _showComposerError(msg) {
    const el = document.getElementById("nounceComposerFeedback");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
  }

  function _clearComposerImage() {
    state.draftImageDataUrl = "";
    state.selectedFile = null;
    const fileInput = document.getElementById("nounceImageInput");
    const emptyEl = document.getElementById("nounceUploadEmpty");
    const previewWrap = document.getElementById("nounceUploadPreviewWrap");
    const previewImg = document.getElementById("nounceUploadPreviewImg");
    if (fileInput) fileInput.value = "";
    if (previewImg) previewImg.src = "";
    if (previewWrap) previewWrap.classList.add("hidden");
    if (emptyEl) emptyEl.classList.remove("hidden");
  }

  function _handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      _showComposerError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    state.selectedFile = file;
    state.imagePanelOpen = true;
    _syncComposerExtrasVisibility();

    const reader = new FileReader();
    reader.onload = (ev) => {
      const rawUrl = ev.target?.result || "";
      const img = new Image();
      img.onload = () => {
        const maxDim = 1100;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.84);

        state.draftImageDataUrl = compressed;
        const emptyEl = document.getElementById("nounceUploadEmpty");
        const previewWrap = document.getElementById("nounceUploadPreviewWrap");
        const previewImg = document.getElementById("nounceUploadPreviewImg");
        if (previewImg) previewImg.src = compressed;
        if (emptyEl) emptyEl.classList.add("hidden");
        if (previewWrap) previewWrap.classList.remove("hidden");
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  function _resetComposerForm() {
    const form = document.getElementById("nounceComposerForm");
    if (form) form.reset();
    state.composerPriority = "Normal";
    state.moreDetailsOpen = false;
    state.imagePanelOpen = false;
    _clearComposerImage();
    const feedbackEl = document.getElementById("nounceComposerFeedback");
    if (feedbackEl) feedbackEl.classList.add("hidden");
    _applyComposerType("class");
    if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(document.getElementById("nounceDynamicFields"), true);
    }
  }

  async function publishAnnouncement() {
    if (state.isPublishing) return;
    const type = document.getElementById("nounceTypeSelect")?.value || "class";
    const title = (document.getElementById("nounceTitleInput")?.value || "").trim();
    const body = (document.getElementById("nounceBodyInput")?.value || "").trim();
    const priority = state.composerPriority || document.getElementById("nouncePriorityInput")?.value || "Normal";
    const hasImage = Boolean(state.selectedFile || state.draftImageDataUrl);

    let meta = { priority };

    if (type === "timetable") {
      if (!hasImage) {
        _showComposerError("Please upload the timetable image.");
        return;
      }
    } else {
      if (!body && !title && !hasImage) {
        _showComposerError("Please write a description or title to post.");
        return;
      }

      if (state.moreDetailsOpen) {
        if (type === "class") {
          const date = document.getElementById("nounceClassDate")?.value || "";
          const venue = (document.getElementById("nounceClassVenue")?.value || "").trim();
          const from = document.getElementById("nounceClassFrom")?.value || "";
          const to = document.getElementById("nounceClassTo")?.value || "";
          const lecturer = (document.getElementById("nounceClassLecturer")?.value || "").trim();
          const cohort = (document.getElementById("nounceClassCohort")?.value || "").trim();
          meta = { priority, date, venue, from, to, lecturer, cohort };
        } else if (type === "cat" || type === "exam") {
          const date = document.getElementById("nounceCatDate")?.value || "";
          const time = document.getElementById("nounceCatTime")?.value || "";
          const venue = (document.getElementById("nounceCatVenue")?.value || "").trim();
          const duration = (document.getElementById("nounceCatDuration")?.value || "").trim();
          meta = { priority, date, time, venue, duration };
        } else if (type === "reminder" || type === "assignment") {
          const deadline = document.getElementById("nounceRemDeadline")?.value || "";
          const target = (document.getElementById("nounceRemTarget")?.value || "").trim();
          meta = { priority, deadline, target };
        }
      }
    }

    const publishBtn = document.getElementById("nouncePublishBtn");
    state.isPublishing = true;
    if (publishBtn) publishBtn.disabled = true;

    try {
      const fd = new FormData();
      fd.append("type", type);
      fd.append("title", title);
      fd.append("body", type === "timetable" ? "" : body);
      fd.append("meta", JSON.stringify(meta));
      if (state.selectedFile) {
        fd.append("image", state.selectedFile);
      } else if (state.draftImageDataUrl) {
        fd.append("image", state.draftImageDataUrl);
      }

      let res;
      if (typeof window.uploadWithProgress === "function") {
        const uploaded = await window.uploadWithProgress({
          url: "/api/nounces",
          method: "POST",
          body: fd,
          label: "Uploading to MMUN...",
          liveNoticeType: type === "timetable" ? "timetable" : "nounce",
        });
        res = uploaded?.data;
      } else {
        res = await _apiJson("/api/nounces", {
          method: "POST",
          body: fd,
          isFormData: true,
        });
      }

      const createdItem = res?.item;
      if (!state.hasServerItems) {
        state.items = state.items.filter((x) => _isObjectId(x.id));
        state.hasServerItems = true;
      }
      if (createdItem) {
        state.items = [createdItem, ...state.items.filter((x) => x.id !== createdItem.id)];
      }

      _resetComposerForm();
      state.activeMode = null;

      const notifiedCount = res?.notified?.created || 0;
      const notifyHint = notifiedCount > 0 ? ` · Alerted ${notifiedCount} subscribers!` : "";

      if (type === "timetable") {
        state.activeSection = "timetables";
        state.zoomedTimetableId = createdItem?.id || null;
        showToast(`Timetable published${notifyHint}`, "success");
      } else {
        state.activeSection = "announcements";
        state.categoryFilter = "all";
        document.querySelectorAll("#nounceCategoryChips .nounce-cat-btn").forEach((b) => {
          b.classList.toggle("is-active", b.dataset.cat === "all");
        });
        showToast(`Announcement published${notifyHint}`, "success");
      }

      _syncToolbarAndViews();
    } catch (err) {
      _showComposerError(err.message || "Failed to publish announcement.");
    } finally {
      state.isPublishing = false;
      if (publishBtn) publishBtn.disabled = false;
    }
  }

  /* ── Rendering Cards & Timetables ── */
  function _buildFactRail(item) {
    const facts = [];
    const priority = String(item.meta?.priority || "").trim();
    const hasHighPriority = priority === "Urgent" || priority === "Important";

    if (item.type === "class") {
      if (item.meta?.date) facts.push({ label: "DATE", val: _formatDateShort(item.meta.date) });
      const span = [
        item.meta?.from ? _formatTime12(item.meta.from) : "",
        item.meta?.to ? _formatTime12(item.meta.to) : "",
      ]
        .filter(Boolean)
        .join(" – ");
      if (span) facts.push({ label: "TIME", val: span });
      if (item.meta?.venue) facts.push({ label: "VENUE", val: item.meta.venue });
      if (item.meta?.lecturer) facts.push({ label: "BY", val: item.meta.lecturer });
      if (item.meta?.cohort) facts.push({ label: "GROUP", val: item.meta.cohort });
    } else if (item.type === "cat" || item.type === "exam") {
      if (item.meta?.date) facts.push({ label: "DATE", val: _formatDateShort(item.meta.date) });
      if (item.meta?.time) facts.push({ label: "STARTS", val: _formatTime12(item.meta.time) });
      if (item.meta?.venue) facts.push({ label: "ROOM", val: item.meta.venue });
      if (item.meta?.duration) facts.push({ label: "DURATION", val: item.meta.duration });
    } else {
      if (item.meta?.deadline) facts.push({ label: "DEADLINE", val: _formatDeadline(item.meta.deadline) });
      if (item.meta?.target) facts.push({ label: "FOR", val: item.meta.target });
    }

    if (hasHighPriority && (facts.length > 0 || priority === "Urgent" || priority === "Important")) {
      facts.unshift({ label: "PRIORITY", val: priority });
    }

    if (!facts.length) return "";

    return facts
      .map(
        (f) => `
        <div class="nounce-fact-item">
          <span class="nounce-fact-label">${_esc(f.label)}</span>
          <span class="nounce-fact-val">${_esc(f.val)}</span>
        </div>`
      )
      .join("");
  }

  function _typeLabel(type) {
    if (type === "cat") return "CAT Notice";
    if (type === "exam") return "EXAM Notice";
    if (type === "assignment") return "Assignment";
    if (type === "reminder") return "Reminder";
    if (type === "timetable") return "Timetable";
    return "Class";
  }

  function _renderFeed() {
    const bannerEl = document.getElementById("nounceFeedBanner");
    const listEl = document.getElementById("nouncesFeedList");
    if (!listEl) return;

    const nonTimetables = state.items.filter((item) => item.type !== "timetable");
    let basePool = nonTimetables;

    if (state.activeSection === "saved") {
      basePool = nonTimetables.filter((i) => state.savedIds.has(i.id));
    } else if (state.activeSection === "kept") {
      basePool = nonTimetables.filter((i) => state.keptIds.has(i.id));
    }

    const q = state.searchQuery.trim().toLowerCase();
    if (q) {
      basePool = basePool.filter((i) => {
        const hay = `${i.title} ${i.body} ${i.authorUsername} ${JSON.stringify(i.meta || {})}`.toLowerCase();
        return hay.includes(q);
      });
    }

    const catCounts = {
      all: basePool.length,
      class: 0,
      cat: 0,
      exam: 0,
      assignment: 0,
      reminder: 0,
    };
    for (const item of basePool) {
      if (Object.prototype.hasOwnProperty.call(catCounts, item.type)) {
        catCounts[item.type] += 1;
      }
    }
    document.querySelectorAll("#nounceCategoryChips [data-cat-count]").forEach((el) => {
      const key = el.dataset.catCount;
      const n = catCounts[key] || 0;
      el.textContent = n > 0 ? String(n) : "";
      el.classList.toggle("is-zero", n === 0);
    });

    const pool =
      state.categoryFilter === "all"
        ? basePool
        : basePool.filter((i) => i.type === state.categoryFilter);

    if (bannerEl) {
      bannerEl.classList.add("hidden");
      bannerEl.innerHTML = "";
    }

    if (!pool.length) {
      const emptyCopy =
        state.activeSection === "saved"
          ? "You have not saved any announcements yet."
          : state.activeSection === "kept"
          ? "You have not kept any announcements yet."
          : "No announcements matched your filter.";
      listEl.innerHTML = `
        <div class="nounce-empty-state">
          <div style="font-weight:700;color:var(--n-ink);">Nothing here yet</div>
          <div style="font-size:0.84rem;max-width:340px;">${_esc(emptyCopy)}</div>
        </div>`;
      return;
    }

    const myId = state.announcerProfile?.announcerId;

    listEl.innerHTML = pool
      .map((item) => {
        const isSaved = state.savedIds.has(item.id);
        const isKept = state.keptIds.has(item.id);
        const isSub = state.subscriptions.includes(item.announcerId);
        const isSelf = item.isMine || (myId && item.announcerId === myId);
        const typeMod =
          item.type === "cat" || item.type === "exam"
            ? "is-cat"
            : item.type === "reminder" || item.type === "assignment"
            ? "is-reminder"
            : "";

        const factsHtml = _buildFactRail(item);
        const hasFacts = Boolean(factsHtml);
        const isDetailsOpen = hasFacts && state.expandedDetailIds.has(item.id);
        const authorName = String(item.authorUsername || "").trim();
        const authorAttr = authorName ? ` data-profile-user="${_esc(authorName)}"` : "";
        const authorCls = authorName ? " mmun-profile-link" : "";
        const priority = String(item.meta?.priority || "").trim();
        const priorityTagHtml =
          priority === "Urgent"
            ? `<span class="nounce-priority-tag is-urgent">Urgent</span>`
            : priority === "Important"
            ? `<span class="nounce-priority-tag is-important">Important</span>`
            : "";

        const detailsBtnHtml = hasFacts
          ? `<button type="button" class="nounce-details-expand-btn" data-toggle-nounce-details="${_esc(item.id)}" aria-expanded="${isDetailsOpen ? "true" : "false"}">
               <span>${isDetailsOpen ? "Hide" : "Details"}</span>
               <span class="nounce-expand-chevron" aria-hidden="true">▾</span>
             </button>`
          : "";

        const subBtnHtml =
          !isSelf && !isSub
            ? `<button type="button" class="nounce-sub-mini-btn" data-toggle-sub="${_esc(item.announcerId)}" data-sub-name="${_esc(item.authorUsername)}">Subscribe</button>`
            : "";

        const titleText = String(item.title || "").trim();
        const bodyText = String(item.body || "").trim();

        return `
          <article class="nounce-card ${isDetailsOpen ? "is-details-open" : ""}" data-nounce-id="${_esc(item.id)}">
            <header class="nounce-card-head">
              <div class="nounce-author-wrap">
                <img class="nounce-avatar${authorCls}"${authorAttr} src="${_esc(item.authorAvatar)}" alt="${_esc(item.authorUsername)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
                <div class="nounce-author-info">
                  <div class="nounce-author-line">
                    <span class="nounce-author-name${authorCls}"${authorAttr}>${_esc(item.authorUsername)}</span>
                    ${priorityTagHtml}
                  </div>
                  <div class="nounce-meta-line">
                    <span class="nounce-type-text ${typeMod}">${_esc(_typeLabel(item.type))}</span>
                    <span> · ${_esc(item.createdLabel || "Recently")}</span>
                  </div>
                </div>
              </div>
              <div class="nounce-head-actions">
                ${detailsBtnHtml}
                ${subBtnHtml}
              </div>
            </header>

            <div class="nounce-card-split">
              ${hasFacts ? `<aside class="nounce-fact-rail">${factsHtml}</aside>` : ""}
              <div class="nounce-card-main">
                ${titleText ? `<h4 class="nounce-card-title">${_esc(titleText)}</h4>` : ""}
                ${bodyText ? `<p class="nounce-card-body">${_esc(bodyText)}</p>` : ""}
                ${
                  item.image
                    ? `<img class="nounce-card-poster" src="${_esc(item.image)}" alt="${_esc(titleText || "Announcement image")}" loading="lazy">`
                    : ""
                }
              </div>
            </div>

            <footer class="nounce-card-footer">
              <div class="nounce-footer-actions">
                <button type="button" class="nounce-action-btn ${isSaved ? "is-saved" : ""}" data-toggle-save="${_esc(item.id)}">
                  ${isSaved ? "Saved ✓" : "Save"}
                </button>
                <button type="button" class="nounce-action-btn ${isKept ? "is-kept" : ""}" data-toggle-keep="${_esc(item.id)}">
                  ${isKept ? "Kept ✓" : "Keep"}
                </button>
                ${
                  item.isMine && _isObjectId(item.id)
                    ? `<button type="button" class="nounce-action-btn" data-delete-nounce="${_esc(item.id)}" title="Delete notice">Delete</button>`
                    : ""
                }
              </div>
            </footer>
          </article>`;
      })
      .join("");
  }

  function _renderTimetables() {
    const headerEl = document.getElementById("nounceTimetablesHeader");
    const zoomEl = document.getElementById("nounceTimetableZoomStage");
    const listEl = document.getElementById("nouncesTimetablesList");
    if (!zoomEl || !listEl) return;

    const q = state.searchQuery.trim().toLowerCase();
    const seenTtIds = new Set();
    const timetables = state.items.filter((item) => {
      if (item.type !== "timetable") return false;
      if (!item.id || seenTtIds.has(item.id)) return false;
      seenTtIds.add(item.id);
      if (!q) return true;
      return `${item.title} ${item.authorUsername}`.toLowerCase().includes(q);
    });

    if (headerEl) {
      headerEl.classList.add("hidden");
      headerEl.innerHTML = "";
    }

    const zoomedItem = state.zoomedTimetableId
      ? timetables.find((t) => t.id === state.zoomedTimetableId)
      : null;

    if (zoomedItem) {
      const zAuthor = String(zoomedItem.authorUsername || "").trim();
      const zAttr = zAuthor ? ` data-profile-user="${_esc(zAuthor)}"` : "";
      const zCls = zAuthor ? " mmun-profile-link" : "";
      zoomEl.classList.remove("hidden");
      zoomEl.innerHTML = `
        <div class="nounce-zoom-bar">
          <div>
            <strong style="font-size:0.95rem;color:var(--n-ink);">${_esc(zoomedItem.title)}</strong>
            <div style="font-size:0.76rem;color:var(--n-muted);"><span class="${zCls.trim()}"${zAttr}>${_esc(zoomedItem.authorUsername)}</span> · ${_esc(zoomedItem.createdLabel)}</div>
          </div>
          <button type="button" class="nounce-inline-close" data-close-tt-zoom aria-label="Close expanded timetable">✕</button>
        </div>
        <img class="nounce-zoom-img" src="${_esc(zoomedItem.image)}" alt="${_esc(zoomedItem.title)}">
      `;
    } else {
      zoomEl.classList.add("hidden");
      zoomEl.innerHTML = "";
    }

    if (!timetables.length) {
      listEl.innerHTML = `
        <div class="nounce-empty-state">
          <div style="font-weight:700;color:var(--n-ink);">No timetables found</div>
          <div style="font-size:0.86rem;">Use <strong>+ Announce</strong> and select <strong>Timetable</strong> to upload a schedule image.</div>
        </div>`;
      return;
    }

    const listTimetables = zoomedItem
      ? timetables.filter((t) => t.id !== zoomedItem.id)
      : timetables;

    if (!listTimetables.length) {
      listEl.innerHTML = "";
      return;
    }

    listEl.innerHTML = listTimetables
      .map(
        (t) => {
          const tAuthor = String(t.authorUsername || "").trim();
          const tAttr = tAuthor ? ` data-profile-user="${_esc(tAuthor)}"` : "";
          const tCls = tAuthor ? " mmun-profile-link" : "";
          return `
        <article class="nounce-timetable-card" data-tt-id="${_esc(t.id)}">
          <div class="nounce-timetable-media" data-zoom-tt="${_esc(t.id)}" title="Expand timetable">
            <img src="${_esc(t.image)}" alt="${_esc(t.title)}" loading="lazy">
          </div>
          <div class="nounce-timetable-info">
            <div style="min-width:0;">
              <h4 class="nounce-timetable-title">${_esc(t.title)}</h4>
              <div class="nounce-meta-line"><span class="${tCls.trim()}"${tAttr}>${_esc(t.authorUsername)}</span> · ${_esc(t.createdLabel)}</div>
            </div>
            <button type="button" class="nounce-ghost-btn" data-zoom-tt="${_esc(t.id)}">
              Expand
            </button>
          </div>
        </article>`;
        }
      )
      .join("");
  }

  async function _toggleSaved(id) {
    if (!id) return;
    const wasSaved = state.savedIds.has(id);
    if (wasSaved) state.savedIds.delete(id);
    else state.savedIds.add(id);
    _saveFlags();
    _renderFeed();

    if (_isObjectId(id)) {
      try {
        await _apiJson(`/api/nounces/${encodeURIComponent(id)}/save`, {
          method: wasSaved ? "DELETE" : "POST",
        });
      } catch (err) {
        if (wasSaved) state.savedIds.add(id);
        else state.savedIds.delete(id);
        _saveFlags();
        _renderFeed();
        showToast(err.message || "Could not update Saved state", "error");
        return;
      }
    }
    showToast(wasSaved ? "Removed from Saved." : "Saved to your bookmarks.", wasSaved ? "info" : "success");
  }

  async function _toggleKept(id) {
    if (!id) return;
    const wasKept = state.keptIds.has(id);
    if (wasKept) state.keptIds.delete(id);
    else state.keptIds.add(id);
    _saveFlags();
    _renderFeed();

    if (_isObjectId(id)) {
      try {
        await _apiJson(`/api/nounces/${encodeURIComponent(id)}/keep`, {
          method: wasKept ? "DELETE" : "POST",
        });
      } catch (err) {
        if (wasKept) state.keptIds.add(id);
        else state.keptIds.delete(id);
        _saveFlags();
        _renderFeed();
        showToast(err.message || "Could not update Kept state", "error");
        return;
      }
    }
    showToast(wasKept ? "Removed from Kept." : "Kept for quick reference.", wasKept ? "info" : "success");
  }

  async function _deleteNounce(id) {
    if (!_isObjectId(id)) return;
    try {
      await _apiJson(`/api/nounces/${encodeURIComponent(id)}`, { method: "DELETE" });
      state.items = state.items.filter((x) => x.id !== id);
      state.savedIds.delete(id);
      state.keptIds.delete(id);
      _saveFlags();
      _renderFeed();
      showToast("Announcement deleted.", "info");
    } catch (err) {
      showToast(err.message || "Could not delete notice", "error");
    }
  }

  /* ── Lifecycle & Event Wiring ── */
  function _wireEvents() {
    const root = document.getElementById("Announcements");
    if (!root || root.dataset.wired) return;
    root.dataset.wired = "true";

    root.addEventListener("click", (e) => {
      const navBtn = e.target.closest("[data-nounce-section]");
      if (navBtn) {
        switchSection(navBtn.dataset.nounceSection);
        return;
      }

      if (e.target.closest("#nounceAnnounceBtn")) {
        handleAnnounceButtonClick();
        return;
      }

      if (e.target.closest("[data-close-nounce-mode]")) {
        state.activeMode = null;
        _syncToolbarAndViews();
        return;
      }

      const catBtn = e.target.closest("[data-cat]");
      if (catBtn) {
        state.categoryFilter = catBtn.dataset.cat;
        document.querySelectorAll("#nounceCategoryChips .nounce-cat-btn").forEach((b) => {
          b.classList.toggle("is-active", b === catBtn);
        });
        _renderFeed();
        return;
      }

      if (e.target.closest("#nounceSearchToggleBtn")) {
        const wrap = document.getElementById("nounceSearchWrap");
        const toggleBtn = document.getElementById("nounceSearchToggleBtn");
        const searchEl = document.getElementById("nounceSearchInput");
        const clearEl = document.getElementById("nounceClearSearch");
        if (wrap && searchEl) {
          const isOpen = wrap.classList.contains("is-expanded");
          if (isOpen && !searchEl.value.trim()) {
            wrap.classList.remove("is-expanded");
            if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
            if (clearEl) clearEl.classList.add("hidden");
          } else {
            wrap.classList.add("is-expanded");
            if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
            if (clearEl) clearEl.classList.remove("hidden");
            setTimeout(() => searchEl.focus(), 40);
          }
        }
        return;
      }

      if (e.target.closest("#nounceClearSearch")) {
        const wrap = document.getElementById("nounceSearchWrap");
        const toggleBtn = document.getElementById("nounceSearchToggleBtn");
        const searchEl = document.getElementById("nounceSearchInput");
        const clearEl = document.getElementById("nounceClearSearch");
        if (searchEl) searchEl.value = "";
        state.searchQuery = "";
        if (wrap) wrap.classList.remove("is-expanded");
        if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
        if (clearEl) clearEl.classList.add("hidden");
        _syncToolbarAndViews();
        return;
      }

      if (e.target.closest("#activateAnnouncerBtn")) {
        activateAnnouncer();
        return;
      }

      if (e.target.closest("#copyIssuedIdBtn")) {
        _copyText(document.getElementById("issuedAnnouncerIdText")?.textContent || "");
        return;
      }

      if (e.target.closest("#copyComposerIdBtn")) {
        _copyText(document.getElementById("composerAnnouncerId")?.textContent || "");
        return;
      }

      if (e.target.closest("#proceedToAnnounceBtn")) {
        state.activeMode = "composer";
        _syncToolbarAndViews();
        return;
      }

      if (e.target.closest("#openSubDirectoryFromComposer")) {
        state.activeMode = "subscribe";
        _syncToolbarAndViews();
        return;
      }

      if (e.target.closest("#backFromSubDirectory")) {
        state.activeMode = state.announcerProfile ? "composer" : "onboarding";
        _syncToolbarAndViews();
        return;
      }

      if (e.target.closest("#nounceRemoveImageBtn")) {
        e.stopPropagation();
        _clearComposerImage();
        _syncComposerExtrasVisibility();
        return;
      }

      if (e.target.closest("#nounceMoreDetailsBtn")) {
        state.moreDetailsOpen = !state.moreDetailsOpen;
        _syncComposerExtrasVisibility();
        return;
      }

      if (e.target.closest("#nounceQuickImageBtn")) {
        state.imagePanelOpen = !state.imagePanelOpen;
        _syncComposerExtrasVisibility();
        if (state.imagePanelOpen && !state.selectedFile && !state.draftImageDataUrl) {
          const fileInput = document.getElementById("nounceImageInput");
          if (fileInput) fileInput.click();
        }
        return;
      }

      const prioBtn = e.target.closest("#nouncePriorityGroup [data-priority-val]");
      if (prioBtn) {
        _syncPriorityButtons(prioBtn.dataset.priorityVal);
        return;
      }

      if (e.target.closest("#nounceUploadZone")) {
        const fileInput = document.getElementById("nounceImageInput");
        if (fileInput && e.target !== fileInput) fileInput.click();
        return;
      }

      const posterImg = e.target.closest(".nounce-card-poster");
      if (posterImg) {
        const expanded = posterImg.dataset.expanded === "true";
        posterImg.dataset.expanded = expanded ? "false" : "true";
        posterImg.classList.toggle("is-poster-expanded", !expanded);
        return;
      }

      if (e.target.closest("#nouncePublishBtn")) {
        publishAnnouncement();
        return;
      }

      const detailsBtn = e.target.closest("[data-toggle-nounce-details]");
      if (detailsBtn) {
        const id = detailsBtn.dataset.toggleNounceDetails;
        const card = detailsBtn.closest(".nounce-card");
        if (id && card) {
          const willOpen = !state.expandedDetailIds.has(id);
          if (willOpen) state.expandedDetailIds.add(id);
          else state.expandedDetailIds.delete(id);
          card.classList.toggle("is-details-open", willOpen);
          detailsBtn.setAttribute("aria-expanded", willOpen ? "true" : "false");
          const lbl = detailsBtn.querySelector("span:first-child");
          if (lbl) lbl.textContent = willOpen ? "Hide" : "Details";
        }
        return;
      }

      const subBtn = e.target.closest("[data-toggle-sub]");
      if (subBtn) {
        toggleSubscription(subBtn.dataset.toggleSub, subBtn.dataset.subName);
        return;
      }

      const saveBtn = e.target.closest("[data-toggle-save]");
      if (saveBtn) {
        _toggleSaved(saveBtn.dataset.toggleSave);
        return;
      }

      const keepBtn = e.target.closest("[data-toggle-keep]");
      if (keepBtn) {
        _toggleKept(keepBtn.dataset.toggleKeep);
        return;
      }

      const delBtn = e.target.closest("[data-delete-nounce]");
      if (delBtn) {
        _deleteNounce(delBtn.dataset.deleteNounce);
        return;
      }

      const zoomBtn = e.target.closest("[data-zoom-tt]");
      if (zoomBtn) {
        const ttId = zoomBtn.dataset.zoomTt;
        state.zoomedTimetableId = state.zoomedTimetableId === ttId ? null : ttId;
        _renderTimetables();
        return;
      }

      if (e.target.closest("[data-close-tt-zoom]")) {
        state.zoomedTimetableId = null;
        _renderTimetables();
      }
    });

    const searchWrap = document.getElementById("nounceSearchWrap");
    const searchToggle = document.getElementById("nounceSearchToggleBtn");
    const searchInput = document.getElementById("nounceSearchInput");
    const clearBtn = document.getElementById("nounceClearSearch");
    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.searchQuery = searchInput.value;
        if (searchWrap) searchWrap.classList.add("is-expanded");
        if (clearBtn) clearBtn.classList.remove("hidden");
        if (state.activeSection === "timetables") {
          _renderTimetables();
        } else {
          _renderFeed();
        }
      });
      searchInput.addEventListener("keydown", (ev) => {
        if (ev.key === "Escape") {
          searchInput.value = "";
          state.searchQuery = "";
          if (searchWrap) searchWrap.classList.remove("is-expanded");
          if (searchToggle) searchToggle.setAttribute("aria-expanded", "false");
          if (clearBtn) clearBtn.classList.add("hidden");
          searchInput.blur();
          _syncToolbarAndViews();
        }
      });
      searchInput.addEventListener("blur", () => {
        setTimeout(() => {
          if (!searchInput.value.trim() && document.activeElement !== searchInput) {
            if (searchWrap) searchWrap.classList.remove("is-expanded");
            if (searchToggle) searchToggle.setAttribute("aria-expanded", "false");
            if (clearBtn) clearBtn.classList.add("hidden");
          }
        }, 160);
      });
      if (window.MMUNSearchSuggest) {
        window.MMUNSearchSuggest.attach({
          input: searchInput,
          getSuggestions: () => {
            const list = [];
            state.items.forEach((i) => {
              if (i.title) list.push({ label: i.title, value: i.title, meta: _typeLabel(i.type), icon: "campaign" });
              if (i.meta?.venue) list.push({ label: i.meta.venue, value: i.meta.venue, meta: "Venue", icon: "location_on" });
              if (i.authorUsername) list.push({ label: i.authorUsername, value: i.authorUsername, meta: "Announcer", icon: "person" });
            });
            ["CAT", "EXAM", "Lecture Hall", "Timetable"].forEach((kw) => {
              list.push({ label: kw, value: kw, meta: "Filter", icon: "tag" });
            });
            return list;
          },
          onSelect: (item) => {
            state.searchQuery = item.value;
            if (searchWrap) searchWrap.classList.add("is-expanded");
            if (clearBtn) clearBtn.classList.remove("hidden");
            if (state.activeSection === "timetables") _renderTimetables();
            else _renderFeed();
          },
        });
      }
    }

    const dirInput1 = document.getElementById("announcerDirSearchInput");
    if (dirInput1) {
      dirInput1.addEventListener("input", () => {
        _renderAnnouncerDirectory("announcerDirResults", dirInput1.value);
        _scheduleRemoteAnnouncerSearch("announcerDirResults", dirInput1.value);
      });
      if (window.MMUNSearchSuggest) {
        window.MMUNSearchSuggest.attach({
          input: dirInput1,
          getSuggestions: () =>
            _getAllAnnouncers().map((a) => ({
              label: `@${a.username} · ${a.announcerId}`,
              value: a.announcerId,
              meta: a.role,
              icon: "verified",
            })),
          onSelect: (item) => _renderAnnouncerDirectory("announcerDirResults", item.value),
        });
      }
    }

    const dirInput2 = document.getElementById("announcerDirSearchInput2");
    if (dirInput2) {
      dirInput2.addEventListener("input", () => {
        _renderAnnouncerDirectory("announcerDirResults2", dirInput2.value);
        _scheduleRemoteAnnouncerSearch("announcerDirResults2", dirInput2.value);
      });
      if (window.MMUNSearchSuggest) {
        window.MMUNSearchSuggest.attach({
          input: dirInput2,
          getSuggestions: () =>
            _getAllAnnouncers().map((a) => ({
              label: `@${a.username} · ${a.announcerId}`,
              value: a.announcerId,
              meta: a.role,
              icon: "verified",
            })),
          onSelect: (item) => _renderAnnouncerDirectory("announcerDirResults2", item.value),
        });
      }
    }

    const typeSelect = document.getElementById("nounceTypeSelect");
    if (typeSelect) {
      typeSelect.addEventListener("change", () => {
        _applyComposerType(typeSelect.value);
      });
    }

    const imageInput = document.getElementById("nounceImageInput");
    if (imageInput) {
      imageInput.addEventListener("change", () => {
        const file = imageInput.files?.[0];
        if (file) _handleImageFile(file);
      });
    }
  }

  function onTabActivated() {
    if (!state.initialized) {
      init();
    } else {
      _syncToolbarAndViews();
      refreshState(true);
    }
  }

  function init() {
    _loadState();
    _wireEvents();
    state.initialized = true;
    _syncToolbarAndViews();
    refreshState(true);
  }

  return {
    init,
    onTabActivated,
    refreshState,
    switchSection,
    handleAnnounceButtonClick,
    activateAnnouncer,
    toggleSubscription,
    publishAnnouncement,
    showToast,
  };
})();

window.Notics = Notics;
window.Arenas = Arenas;
window.Nounces = Nounces;

/* ── Bootstrap ──────────────────────────────────────────── */

function _bootstrapNoticsPage() {
  try {
    Arenas.init();
  } catch (err) {
    console.warn("Arenas init warning:", err);
  }
  try {
    Notics.init();
  } catch (err) {
    console.warn("Notics init warning:", err);
  }
  try {
    Nounces.init();
  } catch (err) {
    console.warn("Nounces init warning:", err);
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", _bootstrapNoticsPage);
} else {
  _bootstrapNoticsPage();
}