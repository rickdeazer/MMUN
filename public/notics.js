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
    const rootEl = document.querySelector("[data-current-user]");
    return (nameEl?.textContent || rootEl?.dataset?.currentUser || "Comrade").trim() || "Comrade";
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

  const CHANNEL_KEYS = ["posts", "messages", "arenas", "nounces", "notics"];

  const PREF_DEFS = [
    { key: "master", label: "Allow Device Push Notifications", scope: "device" },
    { key: "posts", label: "Posts Alerts", scope: "both" },
    { key: "messages", label: "Messages Alerts", scope: "both" },
    { key: "arenas", label: "Arenas Alerts", scope: "both" },
    { key: "nounces", label: "Nounces Alerts", scope: "both" },
    { key: "notics", label: "Notics & Disciples", scope: "both" },
    { key: "style", label: "Device Alert Style", scope: "device" },
    { key: "preview", label: "Show Preview Text on Device", scope: "device" },
    { key: "quiet", label: "Quiet Hours (10 PM - 6:30 AM)", scope: "device" },
    { key: "mutedMilestones", label: "Mute Milestone Alerts", scope: "app" },
  ];

  const DEFAULT_SETTINGS = {
    master: true,
    posts: true,
    messages: true,
    arenas: true,
    nounces: true,
    notics: true,
    appChannels: {
      posts: true,
      messages: true,
      arenas: true,
      nounces: true,
      notics: true,
    },
    deviceChannels: {
      posts: true,
      messages: true,
      arenas: true,
      nounces: true,
      notics: true,
    },
    style: "banner-sound",
    preview: true,
    quiet: false,
    mutedMilestones: false,
  };

  function _normalizeSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const appChannels = { ...DEFAULT_SETTINGS.appChannels };
    const deviceChannels = { ...DEFAULT_SETTINGS.deviceChannels };

    for (const ch of CHANNEL_KEYS) {
      if (src.appChannels && typeof src.appChannels[ch] === "boolean") {
        appChannels[ch] = src.appChannels[ch];
      }
      if (src.deviceChannels && typeof src.deviceChannels[ch] === "boolean") {
        deviceChannels[ch] = src.deviceChannels[ch];
      } else if (typeof src[ch] === "boolean") {
        deviceChannels[ch] = src[ch];
      }
    }

    if (Array.isArray(src.preferences)) {
      for (const entry of src.preferences) {
        if (!entry || !entry.key) continue;
        if (CHANNEL_KEYS.includes(entry.key)) {
          if (typeof entry.appEnabled === "boolean") appChannels[entry.key] = entry.appEnabled;
          if (typeof entry.deviceEnabled === "boolean") deviceChannels[entry.key] = entry.deviceEnabled;
        }
      }
    }

    return {
      master: src.master !== undefined ? Boolean(src.master) : DEFAULT_SETTINGS.master,
      posts: deviceChannels.posts,
      messages: deviceChannels.messages,
      arenas: deviceChannels.arenas,
      nounces: deviceChannels.nounces,
      notics: deviceChannels.notics,
      appChannels,
      deviceChannels,
      style: ["banner-sound", "banner-silent", "in-app-only"].includes(src.style)
        ? src.style
        : DEFAULT_SETTINGS.style,
      preview: src.preview !== undefined ? Boolean(src.preview) : DEFAULT_SETTINGS.preview,
      quiet: src.quiet !== undefined ? Boolean(src.quiet) : DEFAULT_SETTINGS.quiet,
      mutedMilestones: Boolean(src.mutedMilestones),
    };
  }

  function _buildPreferencesArray(s) {
    return PREF_DEFS.map((def) => {
      if (def.key === "style") {
        const active = s.style !== "in-app-only";
        return {
          key: def.key,
          label: def.label,
          scope: def.scope,
          appEnabled: true,
          deviceEnabled: active,
          enabled: active,
          value: s.style || "banner-sound",
        };
      }
      if (CHANNEL_KEYS.includes(def.key)) {
        const appOn = s.appChannels?.[def.key] !== false;
        const devOn = s.deviceChannels?.[def.key] !== false;
        return {
          key: def.key,
          label: def.label,
          scope: def.scope,
          appEnabled: appOn,
          deviceEnabled: devOn,
          enabled: appOn || devOn,
          value: { app: appOn, device: devOn },
        };
      }
      const val = Boolean(s[def.key]);
      return {
        key: def.key,
        label: def.label,
        scope: def.scope,
        appEnabled: def.scope === "app" ? val : true,
        deviceEnabled: def.scope === "device" ? val : false,
        enabled: val,
        value: val,
      };
    });
  }

  function _serviceIcon(item) {
    const ch = String(item?.channel || "").toLowerCase();
    const tt = String(item?.targetType || "").toLowerCase();
    const kl = String(item?.kindLabel || "").toLowerCase();
    if (tt === "tmt" || kl.includes("tmt")) return "directions_walk";
    if (tt === "jobs" || kl.includes("job") || kl.includes("mabs")) return "business_center";
    if (ch === "arenas" || tt === "arena") return "celebration";
    if (ch === "nounces" || tt === "nounce") return "campaign";
    if (ch === "messages") return "chat_bubble";
    if (ch === "posts") return "favorite";
    if (kl.includes("disciple")) return "person_add";
    return "notifications_active";
  }

  const state = {
    activeSection: "today", // "today" | "unread" | "read" | "settings"
    items: [],
    hasServerItems: false,
    settings: _normalizeSettings(DEFAULT_SETTINGS),
    detailId: null,
    expandedIds: new Map(),
    viewedUnreadIds: new Set(),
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

  function _isNoticsBodyActive() {
    const body = document.getElementById("Notics-BODY");
    return Boolean(body && body.classList.contains("active"));
  }

  function _loadLocalCache() {
    const keys = _keys();
    const storedSettings = _readJson(keys.settings, null);
    state.settings = _normalizeSettings(storedSettings);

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

  function flushViewedUnread(useKeepalive = false) {
    const ids = Array.from(state.viewedUnreadIds).filter(_isObjectId);
    if (!ids.length) return;
    state.viewedUnreadIds.clear();

    const idSet = new Set(ids);
    let changed = false;
    state.items.forEach((item) => {
      if (idSet.has(item.id) && item.unread) {
        item.unread = false;
        changed = true;
      }
    });
    if (changed) {
      _saveItems();
      _syncUnreadCount();
    }

    if (useKeepalive) {
      try {
        fetch("/api/notics/mark-viewed", {
          method: "POST",
          credentials: "same-origin",
          keepalive: true,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids }),
        }).catch(() => {});
      } catch {
        // ignore keepalive failure on unload
      }
      return;
    }

    _apiJson("/api/notics/mark-viewed", {
      method: "POST",
      body: { ids },
    }).catch(() => {});
  }

  async function refreshFromServer(silent = true) {
    if (state.isLoading) return;
    state.isLoading = true;
    if (!state.hasServerItems && !state.items.length && state.activeSection !== "settings") {
      _renderFeed();
    }
    try {
      const data = await _apiJson("/api/notics?limit=80");
      if (data?.settings) {
        state.settings = _normalizeSettings(data.settings);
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
      if (state.activeSection !== "settings") {
        _renderFeed();
      }
    }
  }

  function _showPopBanner(sample) {
    const s = state.settings;
    if (!s.master || s.style === "in-app-only") return;
    const bodyText = sample.body || "";

    if (typeof window.sendAndroidNotification === "function") {
      window.sendAndroidNotification(sample.title, bodyText);
    }

    const existing = document.getElementById("noticLivePopPreview");
    if (existing) existing.remove();

    const banner = document.createElement("div");
    banner.id = "noticLivePopPreview";
    banner.className = "notic-pop-banner";
    banner.innerHTML = `
      <img src="${_esc(sample.avatar || "/Assets/media/MMUNlogo_production.png")}" alt="Alert">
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
      window.__mmunSharedSocket = socket;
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
          const chKey = incoming.channel || "notics";
          const deviceChEnabled = state.settings.deviceChannels?.[chKey] !== false;
          if (state.settings.master && deviceChEnabled && state.settings.style !== "in-app-only") {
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

  function _getDateGroupInfo(createdAtVal) {
    const ts = Number(createdAtVal) || Date.now();
    const d = new Date(ts);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const itemDayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((todayStart - itemDayStart) / 86400000);

    if (diffDays <= 0) {
      return { key: "today", label: "Today" };
    }
    if (diffDays === 1) {
      return { key: "day_1", label: "Yesterday · 1 day ago" };
    }
    if (diffDays === 2) {
      return { key: "day_2", label: "2 days ago" };
    }
    if (diffDays === 3) {
      return { key: "day_3", label: "3 days ago" };
    }
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return {
      key: `date_${y}-${m}-${day}`,
      label: d.toLocaleDateString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        year: "numeric",
      }),
    };
  }

  function _syncUnreadCount() {
    const unread = state.items.filter((i) => i.unread).length;
    const badge = document.getElementById("noticsUnreadCount");
    if (badge) {
      badge.textContent = String(unread);
      badge.classList.toggle("is-zero", unread === 0);
    }
    const todayCount = state.items.filter((i) => _getDateGroupInfo(i.createdAt).key === "today").length;
    const todayBadge = document.getElementById("noticsTodayBadge");
    if (todayBadge) {
      todayBadge.textContent = String(todayCount);
      todayBadge.classList.toggle("is-zero", todayCount === 0);
    }
  }

  function _syncNavAndViews() {
    if (!["today", "unread", "read", "settings"].includes(state.activeSection)) {
      state.activeSection = "today";
    }

    document.querySelectorAll("[data-notics-section]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.noticsSection === state.activeSection);
    });

    const feedView = document.getElementById("noticsFeedView");
    const settingsView = document.getElementById("noticsSettingsView");
    const showSettings = state.activeSection === "settings";
    if (feedView) feedView.classList.toggle("is-visible", !showSettings);
    if (settingsView) settingsView.classList.toggle("is-visible", showSettings);

    _syncUnreadCount();
    if (showSettings) {
      _syncSettingsForm();
    } else {
      _renderFeed();
    }
    if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel();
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
          <img class="notic-avatar${actorLinkCls}"${actorAttr} src="${_esc(item.avatar)}" alt="${_esc(item.actor)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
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

    if (btnDef.action === "keep-nounce") {
      return "";
    }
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
      const isUnifiedSaved = Boolean(item.saved || item.kept);
      label = isUnifiedSaved ? "Saved ✓" : "Save";
      cls = isUnifiedSaved ? "is-primary" : "";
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
      btn.setAttribute("title", "Show more");
      const lbl = btn.querySelector(".notic-expand-label");
      if (lbl) lbl.textContent = "More";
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
      btn.setAttribute("title", isOpen ? "Hide details" : "Show more");
      const lbl = btn.querySelector(".notic-expand-label");
      if (lbl) lbl.textContent = isOpen ? "Less" : "More";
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

  function _renderNoticCardMarkup(item) {
    const isExpanded = state.expandedIds.has(item.id);
    const actorName = String(item.actor || "").trim();
    const profileAttr = actorName ? ` data-profile-user="${_esc(actorName)}"` : "";
    const profileCls = actorName ? " mmun-profile-link" : "";
    const previewSnippet = String(item.body || item.detail?.notes || "").trim();

    const footerBtns = item.requestStatus
      ? `<span class="nounce-footer-status">${item.requestStatus === "accepted" ? `Connected with ${_esc(item.actor)} ✓` : "Request dismissed"}</span>`
      : (item.buttons || []).map((b) => _renderButtonMarkup(item, b)).join("");

    return `
      <article class="notic-card ${item.unread ? "is-unread" : ""} ${isExpanded ? "is-expanded" : ""}" data-notic-id="${_esc(item.id)}">
        <div class="notic-card-header">
          <div class="notic-author-row">
            <div class="notic-avatar-wrap">
              <img class="notic-avatar${profileCls}"${profileAttr} src="${_esc(item.avatar)}" alt="${_esc(item.actor)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
              <span class="notic-service-emblem" aria-hidden="true">
                <span class="material-symbols-outlined">${_esc(_serviceIcon(item))}</span>
              </span>
            </div>
            <div class="notic-meta-col">
              <div class="notic-title-line">
                <strong class="${profileCls.trim()}"${profileAttr}>${_esc(item.actor)}</strong>
                <span class="notic-action-text">${_esc(item.headline)}</span>
                <span class="notic-time-compact">· ${_esc(item.timeLabel)}</span>
              </div>
              ${previewSnippet ? `<div class="notic-preview-snippet">${_esc(previewSnippet)}</div>` : ""}
            </div>
          </div>
          <div class="notic-top-right">
            ${
              item.mediaImage
                ? `<span class="notic-thumb-hint" title="Tap to view image">
                     <img class="notic-collapsed-thumb" src="${_esc(item.mediaImage)}" alt="" loading="lazy">
                     <span class="notic-thumb-badge" aria-hidden="true">
                       <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                         <rect x="3" y="5" width="18" height="14" rx="2"></rect>
                         <circle cx="8.5" cy="10" r="1.5"></circle>
                         <polyline points="21 15 16 10 5 19"></polyline>
                       </svg>
                     </span>
                   </span>`
                : ""
            }
            <button
              type="button"
              class="notic-expand-btn"
              data-toggle-notic-expand="${_esc(item.id)}"
              aria-expanded="${isExpanded ? "true" : "false"}"
              aria-label="${isExpanded ? "Collapse details" : item.mediaImage ? "Expand details and photo" : "Expand details"}"
              title="${isExpanded ? "Collapse" : "Expand"}"
            >
              <svg class="notic-expand-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="6 9 12 15 18 9"></polyline>
              </svg>
            </button>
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
            >${item.unread ? "Mark read" : "Mark unread"}</button>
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
  }

  function _renderFeed() {
    const listEl = document.getElementById("noticsFeedList");
    if (!listEl) return;

    _renderInlineDetail();

    if (state.isLoading && !state.hasServerItems && !state.items.length) {
      listEl.innerHTML = `<div class="loads"><div class="loadB"></div></div>`;
      return;
    }

    const sec = state.activeSection;
    const sorted = [...state.items].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
    const pool =
      sec === "today"
        ? sorted.filter((i) => _getDateGroupInfo(i.createdAt).key === "today")
        : sec === "read"
        ? sorted.filter((i) => !i.unread)
        : sorted.filter((i) => i.unread);

    if (!pool.length) {
      if (sec === "today") {
        listEl.innerHTML = `
          <div class="nounce-empty-state">
            <div style="font-weight:700;color:var(--n-ink);font-size:0.98rem;">No notifications today yet</div>
            <div style="font-size:0.84rem;">You can inspect older alerts under Unread or Read.</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
              <button type="button" class="notics-empty-read-cta" data-notics-section="unread">View Unread</button>
              <button type="button" class="notics-empty-read-cta" data-notics-section="read">View Read</button>
            </div>
          </div>`;
      } else if (sec === "read") {
        listEl.innerHTML = `
          <div class="nounce-empty-state">
            <div style="font-weight:700;color:var(--n-ink);font-size:0.98rem;">No old notifications yet</div>
            <div style="font-size:0.84rem;">Notifications you have seen will appear here automatically.</div>
          </div>`;
      } else {
        listEl.innerHTML = `
          <div class="nounce-empty-state">
            <div style="font-weight:700;color:var(--n-ink);font-size:0.98rem;">No unread notifications</div>
            <div style="font-size:0.84rem;">Check Today or Read to browse recent alerts.</div>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:6px;">
              <button type="button" class="notics-empty-read-cta" data-notics-section="today">View Today</button>
              <button type="button" class="notics-empty-read-cta" data-notics-section="read">View Read</button>
            </div>
          </div>`;
      }
      return;
    }

    // Track shown unread notifications when user is actually viewing Today or Unread
    if ((sec === "today" || sec === "unread") && _isNoticsBodyActive()) {
      pool.forEach((item) => {
        if (item.unread && _isObjectId(item.id)) state.viewedUnreadIds.add(item.id);
      });
    }

    if (sec === "today") {
      listEl.innerHTML = pool.map(_renderNoticCardMarkup).join("");
    } else {
      const groups = [];
      const groupMap = new Map();
      for (const item of pool) {
        const info = _getDateGroupInfo(item.createdAt);
        let grp = groupMap.get(info.key);
        if (!grp) {
          grp = { label: info.label, items: [] };
          groupMap.set(info.key, grp);
          groups.push(grp);
        }
        grp.items.push(item);
      }
      listEl.innerHTML = groups
        .map(
          (grp) =>
            `<div class="notics-date-group-header"><span>${_esc(grp.label)}</span></div>` +
            grp.items.map(_renderNoticCardMarkup).join("")
        )
        .join("");
    }

    _setupAutoCollapse();
  }

  /* ── Settings & Phone Pop Notification Preview ── */
  function _syncSettingsForm() {
    const s = _normalizeSettings(state.settings);
    state.settings = s;
    const setCheck = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };

    setCheck("noticSetMaster", s.master);
    setCheck("noticAppPosts", s.appChannels.posts);
    setCheck("noticAppMessages", s.appChannels.messages);
    setCheck("noticAppArenas", s.appChannels.arenas);
    setCheck("noticAppNounces", s.appChannels.nounces);
    setCheck("noticAppNotics", s.appChannels.notics);

    setCheck("noticSetPosts", s.deviceChannels.posts);
    setCheck("noticSetMessages", s.deviceChannels.messages);
    setCheck("noticSetArenas", s.deviceChannels.arenas);
    setCheck("noticSetNounces", s.deviceChannels.nounces);
    setCheck("noticSetNotics", s.deviceChannels.notics);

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
      if (input) input.disabled = !s.master;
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
    const payload = {
      ...state.settings,
      preferences: _buildPreferencesArray(state.settings),
    };
    try {
      const res = await _apiJson("/api/notics/settings", {
        method: "PUT",
        body: payload,
      });
      if (res?.settings) {
        state.settings = _normalizeSettings(res.settings);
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

    _showPopBanner({
      title: "MMUN Alert Preview",
      body: "Device & lock-screen push alerts are active for your enabled channels.",
      avatar: "/Assets/media/MMUNlogo_production.png",
    });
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
      if (item.targetId && window.Nounces && typeof window.Nounces.openPostComments === "function") {
        window.Nounces.openPostComments(item.targetId);
      } else if (window.Nounces && typeof window.Nounces.switchSection === "function") {
        window.Nounces.switchSection("announcements");
      }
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
    } else if (action === "save-nounce" || action === "keep-nounce") {
      const nextSaved = !(item.saved || item.kept);
      item.saved = nextSaved;
      item.kept = false;
      _toast(nextSaved ? "Saved Announcement to Nounces." : "Removed from Saved.", "success");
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
    const root = document.getElementById("mainSection") || document.getElementById("Notics-BODY");
    if (!root || root.dataset.noticsWired) return;
    root.dataset.noticsWired = "true";

    root.addEventListener("click", async (e) => {
      const navBtn = e.target.closest("[data-notics-section]");
      if (navBtn) {
        const nextSec = ["today", "unread", "read", "settings"].includes(navBtn.dataset.noticsSection)
          ? navBtn.dataset.noticsSection
          : "today";
        if ((state.activeSection === "unread" || state.activeSection === "today") && nextSec !== state.activeSection) {
          flushViewedUnread(false);
        }
        state.activeSection = nextSec;
        _syncNavAndViews();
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
        state.settings = _normalizeSettings(DEFAULT_SETTINGS);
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
          if (item.unread) {
            state.viewedUnreadIds.delete(targetId);
          } else {
            state.viewedUnreadIds.delete(targetId);
          }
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

    const appToggleMap = {
      noticAppPosts: "posts",
      noticAppMessages: "messages",
      noticAppArenas: "arenas",
      noticAppNounces: "nounces",
      noticAppNotics: "notics",
    };

    Object.entries(appToggleMap).forEach(([elId, chKey]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.addEventListener("change", () => {
        state.settings.appChannels = state.settings.appChannels || {};
        state.settings.appChannels[chKey] = Boolean(el.checked);
        _syncSettingsForm();
        const statusEl = document.getElementById("noticsSettingsStatus");
        _persistSettingsToServer(statusEl);
        _toast(
          `In-app ${chKey} alerts ${el.checked ? "enabled" : "turned off"}.`,
          "success"
        );
      });
    });

    const deviceChannelMap = {
      noticSetPosts: "posts",
      noticSetMessages: "messages",
      noticSetArenas: "arenas",
      noticSetNounces: "nounces",
      noticSetNotics: "notics",
    };

    Object.entries(deviceChannelMap).forEach(([elId, chKey]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.addEventListener("change", () => {
        state.settings.deviceChannels = state.settings.deviceChannels || {};
        state.settings.deviceChannels[chKey] = Boolean(el.checked);
        state.settings[chKey] = Boolean(el.checked);
        _syncSettingsForm();
        const statusEl = document.getElementById("noticsSettingsStatus");
        _persistSettingsToServer(statusEl);
        _toast(
          `Device ${chKey} push ${el.checked ? "enabled" : "turned off"}.`,
          "success"
        );
      });
    });

    const prefToggleMap = {
      noticSetMaster: "master",
      noticSetPreview: "preview",
      noticSetQuiet: "quiet",
    };

    Object.entries(prefToggleMap).forEach(([elId, prop]) => {
      const el = document.getElementById(elId);
      if (!el) return;
      el.addEventListener("change", () => {
        state.settings[prop] = Boolean(el.checked);
        _syncSettingsForm();
        const statusEl = document.getElementById("noticsSettingsStatus");
        _persistSettingsToServer(statusEl);
        _toast(
          `${prop === "master" ? "Device Push" : prop === "preview" ? "Preview Text" : "Quiet Hours"} ${el.checked ? "enabled" : "turned off"}.`,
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
    window.addEventListener("pagehide", () => {
      if (_isNoticsBodyActive()) {
        flushViewedUnread(true);
      }
    });
  }

  function onTabActivated() {
    if (!state.initialized) {
      init();
    } else {
      _syncNavAndViews();
      refreshFromServer(true);
    }
  }

  function onTabDeactivated() {
    flushViewedUnread(false);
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
    onTabDeactivated,
    flushViewedUnread,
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

  let activeFilter = "all"; // "all" | "saved" | "attending" | "hosting"
  let hostingViewMode = "table"; // "table" | "cards"
  let pendingSharedArenaId = "";
  try {
    const q = new URLSearchParams(window.location.search);
    const aid = String(q.get("arena") || "").trim();
    if (/^[a-fA-F0-9]{24}$/.test(aid)) pendingSharedArenaId = aid;
  } catch {}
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
  let editingArenaId = null;
  let openMenuArenaId = null;
  let manageState = null; // { arenaId, mode: "announce"|"roster"|"cancel", loading, roster, message, reason, error }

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
    const hostingBtn = document.getElementById("hostingArenasBtn");

    [
      [savedBtn, "saved"],
      [attendingBtn, "attending"],
      [hostingBtn, "hosting"],
    ].forEach(([btn, mode]) => {
      if (!btn) return;
      btn.classList.toggle("active", activeFilter === mode);
      btn.style.background = "";
      btn.style.color = "";
      btn.style.borderColor = "";
    });
    if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel();
  }

  function _formatOrganizerBadge(arena) {
    const t = String(arena.organizerType || "user").trim().toLowerCase();
    const customName = String(arena.organizerName || "").trim();
    if (t === "admin") {
      return { cls: "is-admin", label: customName || "Official" };
    }
    if (t === "club") {
      return { cls: "is-club", label: customName ? `Club · ${customName}` : "Club / Society" };
    }
    if (t === "team") {
      return { cls: "is-team", label: customName ? `Team · ${customName}` : "Sports Team" };
    }
    if (customName) {
      return { cls: "", label: customName };
    }
    return null;
  }

  function _getArenaStatusBadge(arena) {
    if (arena.status === "cancelled") {
      return { cls: "is-cancelled", label: "Cancelled" };
    }
    if (!arena.date) return null;
    const d = new Date(arena.date);
    if (Number.isNaN(d.getTime())) return null;
    const now = new Date();
    const sameDay =
      d.getFullYear() === now.getFullYear() &&
      d.getMonth() === now.getMonth() &&
      d.getDate() === now.getDate();
    if (sameDay) return { cls: "is-today", label: "Happening Today" };
    const diffHours = (d.getTime() - now.getTime()) / (1000 * 60 * 60);
    if (diffHours > 0 && diffHours <= 48) {
      return { cls: "is-soon", label: "Starting Soon" };
    }
    return null;
  }

  function _applyCardActionStyles(cardEl, arena) {
    const joinBtn = cardEl.querySelector(".arena-join-btn");
    const likeBtn = cardEl.querySelector(".arena-like-btn");
    const joinedEl = cardEl.querySelector(".JoinedCount");
    const likesEl = cardEl.querySelector(".LikesCount");

    if (joinedEl) joinedEl.textContent = `Going: ${Number(arena.joinedCount || 0)}`;
    if (likesEl) likesEl.textContent = `Hype: ${Number(arena.likesCount || 0)}`;

    const isCancelled = arena.status === "cancelled";

    if (joinBtn) {
      joinBtn.style.backgroundColor = "";
      joinBtn.style.border = "";
      joinBtn.style.color = "";
      joinBtn.style.opacity = "";

      const mode = String(arena.joinMode || "free").toLowerCase();
      const fee = String(arena.joinFee || "").trim();
      const requested = Boolean(arena.hasRequested);

      if (isCancelled && !arena.hasJoined) {
        joinBtn.disabled = true;
        joinBtn.classList.remove("active-joined", "active-requested");
        joinBtn.innerHTML = `<span class="material-symbols-outlined arena-btn-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/schedule.svg)" data-icon="event_busy"></span><span>Cancelled</span>`;
      } else if (arena.hasJoined) {
        joinBtn.disabled = false;
        joinBtn.classList.add("active-joined");
        joinBtn.classList.remove("active-requested");
        joinBtn.innerHTML = `<span class="material-symbols-outlined arena-btn-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/check_circle.svg)" data-icon="check_circle"></span><span>I'm Going</span>`;
      } else if (mode === "request") {
        joinBtn.disabled = false;
        joinBtn.classList.remove("active-joined");
        joinBtn.classList.toggle("active-requested", requested);
        joinBtn.innerHTML = requested
          ? `<span class="material-symbols-outlined arena-btn-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/schedule.svg)" data-icon="hourglass_top"></span><span>Requested ✓</span>`
          : `<span class="material-symbols-outlined arena-btn-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/person.svg)" data-icon="person_add"></span><span>Request to join</span>`;
      } else {
        joinBtn.disabled = false;
        joinBtn.classList.remove("active-joined", "active-requested");
        const labelText = mode === "amount" && fee ? `Join for ${fee}` : "Join for free";
        joinBtn.innerHTML = `<span class="material-symbols-outlined arena-btn-icon mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/celebration.svg)" data-icon="celebration"></span><span>${_esc(labelText)}</span>`;
      }
    }

    if (likeBtn) {
      likeBtn.style.backgroundColor = "";
      likeBtn.style.border = "";
      likeBtn.style.color = "";
      const liked = Boolean(arena.hasLiked);
      likeBtn.classList.toggle("active-liked", liked);
      likeBtn.innerHTML = liked
        ? `<span class="mmun-heart-stack mmun-heart-stack--sm" aria-hidden="true"><img class="mmun-heart-img mmun-heart-img--unliked hidden" src="/Assets/MMUN-white-heart-svg.svg" alt="" /><img class="mmun-heart-img mmun-heart-img--liked" src="/Assets/MMUN-red-heart-svg.svg" alt="" /></span><span>Hyped!</span>`
        : `<span class="mmun-heart-stack mmun-heart-stack--sm" aria-hidden="true"><img class="mmun-heart-img mmun-heart-img--unliked" src="/Assets/MMUN-white-heart-svg.svg" alt="" /><img class="mmun-heart-img mmun-heart-img--liked hidden" src="/Assets/MMUN-red-heart-svg.svg" alt="" /></span><span>Love It</span>`;
    }
  }

  function _createArenaCard(arena) {
    const card = document.createElement("div");
    card.className = "dataBlock";
    if (pendingSharedArenaId && arena._id === pendingSharedArenaId) {
      card.classList.add("is-shared-focus");
    }
    card.dataset.arenaId = arena._id;

    const hostPic = arena.hostPic || "/Assets/media/defaultProfile.png";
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

    const totalSlides = images.length;
    const slidesHtml = totalSlides
      ? `<div class="arena-gallery-stage" data-total-slides="${totalSlides}">
           ${totalSlides > 1 ? `<div class="arena-gallery-counter" aria-live="polite">1 / ${totalSlides}</div>` : ""}
           ${totalSlides > 1 ? `<button type="button" class="arena-slide-nav prev" data-slide-dir="-1" aria-label="Previous photo">‹</button>` : ""}
           <div class="arena-slides-track">
             ${images
               .map(
                 (url, idx) =>
                   `<div class="block22 arena-slide" data-image-url="${_esc(url)}" data-slide-index="${idx}" title="Tap to inspect photo ${idx + 1}">
                      <img class="arena-slide-img" src="${_esc(url)}" alt="${_esc(arena.title)} — photo ${idx + 1}" loading="lazy" referrerpolicy="no-referrer" />
                      <div class="arena-slide-scrim">
                        <span>${_esc(arena.venue || "Campus Arena")}</span>
                        <span>${totalSlides > 1 ? `${idx + 1}/${totalSlides}` : "Tap photo"}</span>
                      </div>
                    </div>`
               )
               .join("")}
           </div>
           ${totalSlides > 1 ? `<button type="button" class="arena-slide-nav next" data-slide-dir="1" aria-label="Next photo">›</button>` : ""}
         </div>`
      : `<div class="arena-gallery-stage">
           <div class="arena-poster-fallback">
             <span class="arena-poster-kicker">MMUN ARENA INVITATION</span>
             <h4 class="arena-poster-title">${_esc(arena.title)}</h4>
             <span class="arena-poster-meta">${_esc(arena.venue || "Venue TBD")} · ${_esc(_formatDate(arena.date))}</span>
           </div>
         </div>`;

    const hostName = String(arena.host || "").trim();
    const hostAttr = hostName ? ` data-profile-user="${_esc(hostName)}"` : "";
    const hostCls = hostName ? " mmun-profile-link" : "";

    const orgBadge = _formatOrganizerBadge(arena);
    const statusBadge = _getArenaStatusBadge(arena);
    const badgesHtml =
      orgBadge || statusBadge
        ? `<div class="arena-badges-row">` +
          (orgBadge ? `<span class="arena-org-badge ${orgBadge.cls}">${_esc(orgBadge.label)}</span>` : "") +
          (statusBadge ? `<span class="arena-status-badge ${statusBadge.cls}">${_esc(statusBadge.label)}</span>` : "") +
          `</div>`
        : "";

    const isCancelled = arena.status === "cancelled";
    const isMenuOpen = openMenuArenaId === arena._id;
    const hostControlsHtml = arena.isHost
      ? `<div class="arena-more-wrap">
           <button type="button" class="arena-more-btn" data-arena-more="${_esc(arena._id)}" aria-label="Manage arena" aria-expanded="${isMenuOpen ? "true" : "false"}" title="Event options">•••</button>
           <div class="arena-more-menu ${isMenuOpen ? "" : "hidden"}" role="menu">
             <button type="button" class="arena-more-item" role="menuitem" data-arena-action="edit">Edit Event</button>
             <button type="button" class="arena-more-item" role="menuitem" data-arena-action="copy-link">Copy Event Link</button>
             <button type="button" class="arena-more-item" role="menuitem" data-arena-action="announce">Send Update</button>
             <button type="button" class="arena-more-item" role="menuitem" data-arena-action="roster">View Roster</button>
             <button type="button" class="arena-more-item" role="menuitem" data-arena-action="toggle-cancel">${isCancelled ? "Reopen Event" : "Cancel Event"}</button>
             <button type="button" class="arena-more-item is-danger" role="menuitem" data-arena-action="delete">Delete Event</button>
           </div>
         </div>`
      : "";

    const updates = Array.isArray(arena.updates) ? arena.updates : [];
    const latestUpdate = updates.length ? updates[updates.length - 1] : null;
    const updateStripHtml = isCancelled
      ? `<div class="arena-updates-strip is-cancelled"><strong>Cancelled:</strong> ${_esc(arena.cancelledReason || latestUpdate?.message || "This event was cancelled by the host.")}</div>`
      : latestUpdate
      ? `<div class="arena-updates-strip"><strong>Host Update:</strong> ${_esc(latestUpdate.message)}</div>`
      : "";

    card.innerHTML = `
      <div class="block1">
        <img class="userPic${hostCls}"${hostAttr} src="${_esc(hostPic)}" alt="${_esc(arena.host)}" loading="lazy"
             onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
        <div class="arena-title-wrap">
          <h3 class="arenaTitle">${_esc(arena.title)}</h3>
          ${badgesHtml}
        </div>
        <div class="arena-header-controls">
          <button type="button" class="arena-share-icon-btn" data-arena-share="${_esc(arena._id)}" title="Share invitation link" aria-label="Share event">
            <span class="material-symbols-outlined mmun-svg-icon" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/share.svg)" data-icon="share"></span>
          </button>
          ${hostControlsHtml}
        </div>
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
          ${updateStripHtml}
          <h4 class="arena-description">${_esc(arena.desc || arena.description || "No description provided.")}</h4>
        </div>
        <div class="block32">
          <div class="block321">
            <h4 class="JoinedCount">Going: ${Number(arena.joinedCount || 0)}</h4>
            <h4 class="LikesCount">Hype: ${Number(arena.likesCount || 0)}</h4>
          </div>
          <div class="block322">
            <button type="button" class="arena-like-btn"></button>
            <button type="button" class="arena-join-btn"></button>
          </div>
        </div>
      </div>
    `;

    _applyCardActionStyles(card, arena);
    return card;
  }

  function _shareArena(arenaId, triggerEl) {
    const arena = arenasList.find((a) => a._id === arenaId);
    if (!arena) return;
    if (window.MMUNShare && typeof window.MMUNShare.shareItem === "function") {
      window.MMUNShare.shareItem({
        type: "arena",
        id: arena._id,
        title: arena.title,
        date: arena.date,
        triggerEl,
      });
    } else {
      const path = `/modern/arena/${arena._id}/${arena.date ? String(arena.date).slice(0, 10) : "upcoming"}`;
      navigator.clipboard?.writeText(`${window.location.origin}${path}`).catch(() => {});
      _toast(`Link copied: ${path}`, "success");
    }
  }

  function _renderHostingTable(items, feed) {
    const totalEvents = items.length;
    const totalJoined = items.reduce((sum, a) => sum + Number(a.joinedCount || 0), 0);
    const totalLikes = items.reduce((sum, a) => sum + Number(a.likesCount || 0), 0);

    const shell = document.createElement("div");
    shell.className = "arena-hosting-shell";

    const rowsHtml = items
      .map((arena) => {
        const cover = (Array.isArray(arena.images) && arena.images[0]) || arena.image || "";
        const statusBadge = _getArenaStatusBadge(arena);
        const statusLabel = statusBadge
          ? statusBadge.label
          : "Active";
        const statusCls = statusBadge ? statusBadge.cls : "";
        const isCancelled = arena.status === "cancelled";
        const likes = Number(arena.likesCount || 0);
        const joined = Number(arena.joinedCount || 0);

        return `
          <tr data-hosting-arena-id="${_esc(arena._id)}">
            <td>
              <div class="arena-table-event-cell">
                ${
                  cover
                    ? `<img class="arena-table-thumb" src="${_esc(cover)}" alt="${_esc(arena.title)}" referrerpolicy="no-referrer" />`
                    : `<div class="arena-table-thumb-placeholder">${_esc((arena.title || "A").charAt(0).toUpperCase())}</div>`
                }
                <div style="min-width:0;">
                  <span class="arena-table-event-title">${_esc(arena.title)}</span>
                  <span class="arena-table-event-sub">${_esc(arena.venue || "Venue TBD")}</span>
                </div>
              </div>
            </td>
            <td style="font-family:'JetBrains Mono',monospace;font-variant-numeric:tabular-nums;white-space:nowrap;">
              <div>${_esc(_formatDate(arena.date))}</div>
              <div style="font-size:0.7rem;color:var(--arena-card-muted);">${_esc(_formatTimeRange(arena.timeFrom, arena.timeTo))}</div>
            </td>
            <td>
              <span class="arena-table-status ${statusCls}">
                <span class="arena-table-status-dot"></span>
                <span>${_esc(statusLabel)}</span>
              </span>
            </td>
            <td class="arena-td-num">${likes}</td>
            <td class="arena-td-num">
              <button type="button" class="arena-tbl-btn" data-host-table-action="roster" data-arena-id="${_esc(arena._id)}" title="View attendees roster">${joined} going</button>
            </td>
            <td>
              <div class="arena-table-actions">
                <button type="button" class="arena-tbl-btn is-edit" data-host-table-action="edit" data-arena-id="${_esc(arena._id)}">Edit</button>
                <button type="button" class="arena-tbl-btn" data-host-table-action="share" data-arena-id="${_esc(arena._id)}">Share</button>
                <button type="button" class="arena-tbl-btn" data-host-table-action="announce" data-arena-id="${_esc(arena._id)}">Update</button>
                <button type="button" class="arena-tbl-btn" data-host-table-action="toggle-cancel" data-arena-id="${_esc(arena._id)}">${isCancelled ? "Reopen" : "Cancel"}</button>
                <button type="button" class="arena-tbl-btn is-danger" data-host-table-action="delete" data-arena-id="${_esc(arena._id)}">Delete</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join("");

    shell.innerHTML = `
      <div class="arena-hosting-head">
        <div class="arena-hosting-title-block">
          <h3>My Hosted Arenas</h3>
          <p>Manage events, inspect attendee counts, edit details, or share invites</p>
        </div>
        <div class="arena-hosting-metrics">
          <div class="arena-host-stat">
            <span class="arena-host-stat-label">Hosted</span>
            <span class="arena-host-stat-val">${totalEvents}</span>
          </div>
          <div class="arena-host-stat">
            <span class="arena-host-stat-label">Likes</span>
            <span class="arena-host-stat-val">${totalLikes}</span>
          </div>
          <div class="arena-host-stat">
            <span class="arena-host-stat-label">Joined</span>
            <span class="arena-host-stat-val">${totalJoined}</span>
          </div>
        </div>
        <div class="arena-hosting-tools">
          <button type="button" id="toggleHostingViewBtn" class="arena-view-switch-btn">Card View</button>
          <button type="button" id="hostingQuickCreateBtn" class="major1btns" style="background:linear-gradient(135deg,#059669,#2563eb);color:#fff;border-color:transparent;">+ New Arena</button>
        </div>
      </div>
      <div class="arena-table-scroll">
        <table class="arena-hosting-table">
          <thead>
            <tr>
              <th>Arena Event</th>
              <th>Schedule</th>
              <th>Status</th>
              <th class="arena-th-num">Likes</th>
              <th class="arena-th-num">Joined</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `;

    feed.appendChild(shell);
  }

  function _renderManageDrawer() {
    const drawer = document.getElementById("arenaManageDrawer");
    if (!drawer) return;

    if (!manageState || !manageState.arenaId) {
      drawer.classList.add("hidden");
      drawer.innerHTML = "";
      return;
    }

    const arena = arenasList.find((a) => a._id === manageState.arenaId);
    const title = arena?.title || "Arena Event";
    drawer.classList.remove("hidden");

    if (manageState.mode === "announce") {
      drawer.innerHTML = `
        <div class="arena-manage-head">
          <h4>Send Live Update — ${_esc(title)}</h4>
          <button type="button" class="nounce-inline-close" data-close-arena-manage aria-label="Close">✕</button>
        </div>
        <form id="arenaUpdateBlastForm" class="arena-manage-form">
          <textarea id="arenaUpdateBlastInput" maxlength="500" placeholder="Notify joined attendees (e.g. Room moved to Hall B, bring student ID)..." required>${_esc(manageState.message || "")}</textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="nounce-ghost-btn" data-close-arena-manage>Cancel</button>
            <button type="submit" class="nounce-primary-btn" ${manageState.loading ? "disabled" : ""}>${manageState.loading ? "Sending..." : "Notify Attendees"}</button>
          </div>
        </form>
      `;
    } else if (manageState.mode === "cancel") {
      drawer.innerHTML = `
        <div class="arena-manage-head">
          <h4>Cancel Event — ${_esc(title)}</h4>
          <button type="button" class="nounce-inline-close" data-close-arena-manage aria-label="Close">✕</button>
        </div>
        <form id="arenaCancelForm" class="arena-manage-form">
          <textarea id="arenaCancelReasonInput" maxlength="240" placeholder="Optional reason shared with joined attendees...">${_esc(manageState.reason || "")}</textarea>
          <div style="display:flex;justify-content:flex-end;gap:8px;">
            <button type="button" class="nounce-ghost-btn" data-close-arena-manage>Back</button>
            <button type="submit" class="nounce-primary-btn" style="background:#dc2626;" ${manageState.loading ? "disabled" : ""}>${manageState.loading ? "Cancelling..." : "Confirm Cancel"}</button>
          </div>
        </form>
      `;
    } else if (manageState.mode === "roster") {
      const roster = Array.isArray(manageState.roster) ? manageState.roster : [];
      const pending = Array.isArray(manageState.pendingRequests) ? manageState.pendingRequests : [];

      const pendingHtml = pending.length
        ? `<div style="font-size:0.74rem;font-weight:800;letter-spacing:0.04em;text-transform:uppercase;color:#ea580c;margin-top:2px;">Join Requests (${pending.length})</div>
           <div class="arena-roster-reqs">
             ${pending
               .map(
                 (u) => `
                 <div class="arena-roster-req-card">
                   <div style="display:flex;align-items:center;gap:8px;min-width:0;" class="mmun-profile-link" data-profile-user="${_esc(u.username)}">
                     <img src="${_esc(u.avatar || "/Assets/media/defaultProfile.png")}" alt="${_esc(u.username)}" style="width:32px;height:32px;border-radius:50%;object-fit:cover;flex-shrink:0;" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
                     <div style="min-width:0;">
                       <div style="font-size:0.8rem;font-weight:700;color:var(--arena-card-ink);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_esc(u.username)}</div>
                       ${u.course || u.institution ? `<div style="font-size:0.68rem;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_esc([u.course, u.institution].filter(Boolean).join(" · "))}</div>` : ""}
                     </div>
                   </div>
                   <div class="arena-roster-req-actions">
                     <button type="button" class="arena-req-decision-btn is-approve" data-arena-req-decision="approve" data-arena-id="${_esc(manageState.arenaId)}" data-req-user="${_esc(u.username)}">Approve</button>
                     <button type="button" class="arena-req-decision-btn is-decline" data-arena-req-decision="decline" data-arena-id="${_esc(manageState.arenaId)}" data-req-user="${_esc(u.username)}">Decline</button>
                   </div>
                 </div>`
               )
               .join("")}
           </div>`
        : "";

      const bodyHtml = manageState.loading
        ? `<div class="loads" style="min-height:60px;"><div class="loadB"></div></div>`
        : manageState.error
        ? `<div style="color:#ef4444;font-size:0.84rem;font-weight:600;">${_esc(manageState.error)}</div>`
        : `
          ${pendingHtml}
          ${
            !roster.length
              ? `<div style="font-size:0.84rem;opacity:0.8;">No confirmed attendees yet.</div>`
              : `<div class="arena-roster-list">
                  ${roster
                    .map(
                      (u) => `
                      <div class="arena-roster-chip mmun-profile-link" data-profile-user="${_esc(u.username)}">
                        <img src="${_esc(u.avatar || "/Assets/media/defaultProfile.png")}" alt="${_esc(u.username)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
                        <div style="min-width:0;display:flex;flex-direction:column;">
                          <span>${_esc(u.username)}</span>
                          ${u.course || u.institution ? `<small style="font-size:0.67rem;opacity:0.75;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${_esc([u.course, u.institution].filter(Boolean).join(" · "))}</small>` : ""}
                        </div>
                      </div>`
                    )
                    .join("")}
                </div>`
          }`;

      drawer.innerHTML = `
        <div class="arena-manage-head">
          <h4>Joined Attendees (${roster.length})${pending.length ? ` · ${pending.length} Pending` : ""} — ${_esc(title)}</h4>
          <button type="button" class="nounce-inline-close" data-close-arena-manage aria-label="Close">✕</button>
        </div>
        ${bodyHtml}
      `;
    }
  }

  function _renderFeed(items) {
    const feed = document.getElementById("arenasFeed");
    if (!feed) return;

    feed.innerHTML = "";

    if (!items || !items.length) {
      let emptyMsg = "No arenas posted yet. Tap + Create to host the first one!";
      if (searchQuery) {
        emptyMsg = `No arenas matched "${searchQuery}".`;
      } else if (activeFilter === "saved") {
        emptyMsg = "You haven't liked any arenas yet.";
      } else if (activeFilter === "attending") {
        emptyMsg = "You haven't joined any arenas yet.";
      } else if (activeFilter === "hosting") {
        emptyMsg = "You haven't hosted any arenas yet. Tap + Create to start one!";
      }

      const emptyEl = document.createElement("div");
      emptyEl.className = "arenas-empty-state";
      emptyEl.style.cssText =
        "grid-column:1 / -1;padding: 40px 20px; text-align: center; color: var(--arena-card-muted, var(--text-accent)); " +
        "font-family: Lora, serif; font-weight: 600; width: 100%;";
      emptyEl.textContent = emptyMsg;
      feed.appendChild(emptyEl);
      return;
    }

    if (activeFilter === "hosting" && hostingViewMode === "table") {
      _renderHostingTable(items, feed);
      return;
    }

    if (activeFilter === "hosting") {
      const switchBar = document.createElement("div");
      switchBar.style.cssText = "grid-column:1/-1;display:flex;justify-content:flex-end;align-items:center;gap:8px;";
      switchBar.innerHTML = `<button type="button" id="toggleHostingViewBtn" class="arena-view-switch-btn">Table View</button>`;
      feed.appendChild(switchBar);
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
    if (activeFilter === "hosting" && hostingViewMode === "table") {
      _renderFeed(arenasList);
      return;
    }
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

      if (pendingSharedArenaId) {
        const targetId = pendingSharedArenaId;
        if (!seenArenaSet.has(targetId)) {
          try {
            const detailRes = await fetch(`/arenas/${encodeURIComponent(targetId)}`);
            if (detailRes.ok) {
              const targetArena = await detailRes.json();
              if (targetArena && targetArena._id) {
                seenArenaSet.add(String(targetArena._id));
                seenArenaIds.unshift(String(targetArena._id));
                arenasList.unshift(targetArena);
              }
            }
          } catch {}
        }
      }

      _renderFeed(arenasList);

      if (pendingSharedArenaId) {
        const focusId = pendingSharedArenaId;
        pendingSharedArenaId = "";
        requestAnimationFrame(() => {
          const cardEl = document.querySelector(`.dataBlock[data-arena-id="${focusId}"]`);
          if (cardEl) {
            cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
          }
        });
      }
    } catch (err) {
      console.error("Load Arenas Error:", err);
      feed.innerHTML =
        `<div style="grid-column:1/-1;padding:36px 16px;text-align:center;color:#dc2626;font-weight:600;width:100%;">` +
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

  function _openImageLightbox(url, imagesList = [], startIndex = 0) {
    if (!url && (!imagesList || !imagesList.length)) return;
    const gallery = imagesList && imagesList.length ? imagesList : [url];
    let currentIdx = Math.max(0, Math.min(startIndex, gallery.length - 1));

    const html = `
      <div style="position:relative;max-width:92vw;max-height:88vh;display:flex;align-items:center;justify-content:center;gap:10px;">
        <button type="button" id="closeArenaLightboxBtn"
                style="position:absolute;top:-14px;right:-14px;z-index:3;width:32px;height:32px;border-radius:50%;
                       background:#dc2626;color:#fff;border:2px solid #fff;font-weight:bold;cursor:pointer;">✕</button>
        ${gallery.length > 1 ? `<button type="button" id="prevArenaLightboxBtn" style="width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,0.35);background:rgba(15,23,42,0.75);color:#fff;font-size:1.1rem;font-weight:800;cursor:pointer;">‹</button>` : ""}
        <div style="position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;">
          <img id="arenaLightboxImg" alt="Arena image"
               style="max-width:86vw;max-height:80vh;border-radius:14px;object-fit:contain;box-shadow:0 16px 48px rgba(0,0,0,0.6);">
          ${gallery.length > 1 ? `<span id="arenaLightboxCounter" style="font-family:'JetBrains Mono',monospace;font-size:0.78rem;color:#f8fafc;background:rgba(15,23,42,0.72);padding:3px 10px;border-radius:9px;"></span>` : ""}
        </div>
        ${gallery.length > 1 ? `<button type="button" id="nextArenaLightboxBtn" style="width:36px;height:36px;border-radius:50%;border:1px solid rgba(255,255,255,0.35);background:rgba(15,23,42,0.75);color:#fff;font-size:1.1rem;font-weight:800;cursor:pointer;">›</button>` : ""}
      </div>`;
    const modal = _makeModal("arena-image-lightbox", html);
    modal.innerHTML = html;
    const img = modal.querySelector("#arenaLightboxImg");
    const counter = modal.querySelector("#arenaLightboxCounter");

    const syncSlide = () => {
      if (img) img.src = gallery[currentIdx];
      if (counter) counter.textContent = `${currentIdx + 1} / ${gallery.length}`;
    };
    syncSlide();

    const prevBtn = modal.querySelector("#prevArenaLightboxBtn");
    const nextBtn = modal.querySelector("#nextArenaLightboxBtn");
    if (prevBtn) {
      prevBtn.onclick = (ev) => {
        ev.stopPropagation();
        currentIdx = (currentIdx - 1 + gallery.length) % gallery.length;
        syncSlide();
      };
    }
    if (nextBtn) {
      nextBtn.onclick = (ev) => {
        ev.stopPropagation();
        currentIdx = (currentIdx + 1) % gallery.length;
        syncSlide();
      };
    }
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

    const currentlyActive = Boolean(arena.hasJoined || arena.hasRequested);
    const wasRequested = Boolean(arena.hasRequested);
    btn.disabled = true;

    try {
      const data = currentlyActive
        ? await _del(`/arenas/${arenaId}/join`)
        : await _post(`/arenas/${arenaId}/join`);

      arena.hasJoined = Boolean(data.joined);
      arena.hasRequested = Boolean(data.requested);
      arena.joinedCount = Number(data.joinedCount ?? arena.joinedCount ?? 0);
      arena.requestsCount = Number(data.requestsCount ?? arena.requestsCount ?? 0);
      arena.attendees = arena.joinedCount;

      if (activeFilter === "attending" && !arena.hasJoined) {
        arenasList = arenasList.filter((a) => a._id !== arenaId);
        _renderFeed(arenasList);
      } else {
        _applyCardActionStyles(cardEl, arena);
      }

      if (arena.hasRequested) {
        _toast("Join request sent to host!", "success");
      } else if (arena.hasJoined) {
        _toast("Joined arena!", "success");
      } else if (wasRequested) {
        _toast("Join request withdrawn.", "info");
      } else {
        _toast("Left arena.", "info");
      }
    } catch (err) {
      console.error("Toggle Join Error:", err);
      _toast(err?.message || "Could not update attendance.", "error");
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

  function _syncJoinModeInput() {
    const modeEl = document.getElementById("CJoinMode");
    const feeWrap = document.getElementById("CJoinFeeWrap");
    if (!modeEl || !feeWrap) return;
    const isAmount = modeEl.value === "amount";
    feeWrap.classList.toggle("hidden", !isAmount);
  }

  function _resetCreateForm() {
    editingArenaId = null;
    const headerTitle = document.getElementById("createBlocks11");
    const postBtn = document.getElementById("postArenabtn");
    if (headerTitle) headerTitle.textContent = "HOST AN ARENA EVENT";
    if (postBtn) postBtn.textContent = "POST";

    const orgTypeEl = document.getElementById("COrganizerType");
    if (orgTypeEl) orgTypeEl.value = "user";
    const joinModeEl = document.getElementById("CJoinMode");
    if (joinModeEl) joinModeEl.value = "free";
    _syncJoinModeInput();

    const ids = [
      "arenaTitle",
      "COrganizerName",
      "CDate",
      "CVenue",
      "CSpan",
      "TO",
      "CTarget",
      "CMinAttendance",
      "CJBefore",
      "CJoinFee",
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

  function _toIsoDateInput(dateVal) {
    if (!dateVal) return "";
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return "";
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function openCreateForm(editArenaObj = null) {
    manageState = null;
    _renderManageDrawer();

    if (editArenaObj && editArenaObj._id) {
      editingArenaId = editArenaObj._id;
      const headerTitle = document.getElementById("createBlocks11");
      const postBtn = document.getElementById("postArenabtn");
      if (headerTitle) headerTitle.textContent = "EDIT ARENA EVENT";
      if (postBtn) postBtn.textContent = "SAVE CHANGES";

      const setVal = (id, v) => {
        const el = document.getElementById(id);
        if (el) el.value = v ?? "";
      };

      setVal("arenaTitle", editArenaObj.title || "");
      setVal("COrganizerType", editArenaObj.organizerType || "user");
      setVal("COrganizerName", editArenaObj.organizerName || "");
      setVal("CDate", _toIsoDateInput(editArenaObj.date));
      setVal("CVenue", editArenaObj.venue || "");
      setVal("CSpan", editArenaObj.timeFrom || "");
      setVal("TO", editArenaObj.timeTo || "");
      setVal("CTarget", editArenaObj.targetAudience || "");
      setVal("CMinAttendance", editArenaObj.minAttendance || "");
      setVal("CJBefore", editArenaObj.joinBefore || "");
      setVal("CJoinMode", editArenaObj.joinMode || "free");
      setVal("CJoinFee", editArenaObj.joinFee || "");
      _syncJoinModeInput();
      setVal("CEDetail", editArenaObj.desc || editArenaObj.description || "");
      setVal("specialGs", Array.isArray(editArenaObj.specialGuests) ? editArenaObj.specialGuests.join(", ") : "");
      _setSpecialGuests(Boolean(editArenaObj.hasSpecialGuests || (editArenaObj.specialGuests || []).length));
    } else {
      _resetCreateForm();
    }

    if (typeof window.setArenaCreateMode === "function") {
      window.setArenaCreateMode(true);
    } else {
      const container = document.querySelector("#Arenas-BODY .arenas-container");
      const major2 = document.getElementById("arenaMajor2");
      if (container) container.classList.add("createMode");
      if (major2) major2.classList.add("createMode");
    }

    const major2 = document.getElementById("arenaMajor2");
    if (major2) major2.scrollTop = 0;
  }

  function closeCreateForm(shouldReset = true) {
    if (typeof window.setArenaCreateMode === "function") {
      window.setArenaCreateMode(false);
    } else {
      const container = document.querySelector("#Arenas-BODY .arenas-container");
      const major2 = document.getElementById("arenaMajor2");
      if (container) container.classList.remove("createMode");
      if (major2) major2.classList.remove("createMode");
    }
    if (shouldReset) {
      _resetCreateForm();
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

    const organizerType = document.getElementById("COrganizerType")?.value || "user";
    const organizerName = (document.getElementById("COrganizerName")?.value || "").trim();
    const dateVal = document.getElementById("CDate")?.value || "";
    const venueVal = (document.getElementById("CVenue")?.value || "").trim();
    const timeFromVal = document.getElementById("CSpan")?.value || "";
    const timeToVal = document.getElementById("TO")?.value || "";
    const targetVal = (document.getElementById("CTarget")?.value || "").trim();
    const minVal = (document.getElementById("CMinAttendance")?.value || "").trim();
    const joinBeforeVal = (document.getElementById("CJBefore")?.value || "").trim();
    const joinModeVal = document.getElementById("CJoinMode")?.value || "free";
    const joinFeeVal = joinModeVal === "amount" ? (document.getElementById("CJoinFee")?.value || "").trim() : "";
    if (joinModeVal === "amount" && !joinFeeVal) {
      _toast("Please enter the join amount (e.g. 100).", "error");
      document.getElementById("CJoinFee")?.focus();
      return;
    }
    const guestsVal = hasSpecialGuests ? (document.getElementById("specialGs")?.value || "").trim() : "";

    isSubmitting = true;
    const prevLabel = postBtn ? postBtn.textContent : "POST";
    if (postBtn) {
      postBtn.disabled = true;
      postBtn.textContent = editingArenaId ? "SAVING…" : "POSTING…";
    }

    try {
      if (editingArenaId) {
        const res = await _apiJson(`/arenas/${encodeURIComponent(editingArenaId)}`, {
          method: "PATCH",
          body: {
            title,
            desc,
            date: dateVal,
            venue: venueVal,
            timeFrom: timeFromVal,
            timeTo: timeToVal,
            targetAudience: targetVal,
            minAttendance: minVal,
            joinBefore: joinBeforeVal,
            joinMode: joinModeVal,
            joinFee: joinFeeVal,
            organizerType,
            organizerName,
          },
        });
        const updatedArena = res?.arena || res;
        if (updatedArena && updatedArena._id) {
          arenasList = arenasList.map((a) => (a._id === updatedArena._id ? updatedArena : a));
          _renderFeed(arenasList);
        }
        closeCreateForm(true);
        _toast("Arena updated & attendees notified!", "success");
        return;
      }

      const fd = new FormData();
      fd.append("title", title);
      fd.append("desc", desc);
      fd.append("date", dateVal);
      fd.append("venue", venueVal);
      fd.append("timeFrom", timeFromVal);
      fd.append("timeTo", timeToVal);
      fd.append("targetAudience", targetVal);
      fd.append("minAttendance", minVal);
      fd.append("joinBefore", joinBeforeVal);
      fd.append("joinMode", joinModeVal);
      fd.append("joinFee", joinFeeVal);
      fd.append("organizerType", organizerType);
      fd.append("organizerName", organizerName);
      fd.append("hasSpecialGuests", String(hasSpecialGuests));
      fd.append("specialGuests", guestsVal);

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

      closeCreateForm(true);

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
        postBtn.textContent = editingArenaId ? "SAVE CHANGES" : prevLabel === "POSTING…" ? "POST" : prevLabel;
      }
    }
  }

  async function _openRosterDrawer(arenaId) {
    manageState = { arenaId, mode: "roster", loading: true, roster: [], pendingRequests: [], error: "" };
    _renderManageDrawer();
    try {
      const data = await _apiJson(`/arenas/${encodeURIComponent(arenaId)}/attendees`);
      if (manageState && manageState.arenaId === arenaId && manageState.mode === "roster") {
        manageState.loading = false;
        manageState.roster = Array.isArray(data?.roster) ? data.roster : [];
        manageState.pendingRequests = Array.isArray(data?.pendingRequests) ? data.pendingRequests : [];
        _renderManageDrawer();
      }
    } catch (err) {
      if (manageState && manageState.arenaId === arenaId && manageState.mode === "roster") {
        manageState.loading = false;
        manageState.error = err.message || "Could not load attendees.";
        _renderManageDrawer();
      }
    }
  }

  async function _copyArenaLink(arena) {
    const dateSlug = arena?.date ? String(arena.date).slice(0, 10) : "upcoming";
    const fullUrl = `${window.location.origin}/modern/arena/${arena._id}/${dateSlug}`;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(fullUrl);
      } else {
        const ta = document.createElement("textarea");
        ta.value = fullUrl;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      _toast("Event link copied!", "success");
    } catch {
      _toast(`Link ready: /modern/arena/${arena._id}/${dateSlug}`, "info");
    }
  }

  async function _handleHostAction(action, arenaId, triggerEl = null) {
    const arena = arenasList.find((a) => a._id === arenaId);
    if (!arena) return;

    if (action === "share") {
      _shareArena(arenaId, triggerEl);
      return;
    }

    if (action === "copy-link") {
      _copyArenaLink(arena);
      return;
    }

    if (action === "edit") {
      openCreateForm(arena);
      return;
    }

    if (action === "announce") {
      manageState = { arenaId, mode: "announce", loading: false, message: "" };
      _renderManageDrawer();
      document.getElementById("arenaUpdateBlastInput")?.focus();
      return;
    }

    if (action === "roster") {
      _openRosterDrawer(arenaId);
      return;
    }

    if (action === "toggle-cancel") {
      if (arena.status === "cancelled") {
        try {
          const res = await _apiJson(`/arenas/${encodeURIComponent(arenaId)}`, {
            method: "PATCH",
            body: { status: "active" },
          });
          if (res?.arena) {
            arenasList = arenasList.map((a) => (a._id === res.arena._id ? res.arena : a));
            _renderFeed(arenasList);
          }
          _toast("Event reopened & attendees notified.", "success");
        } catch (err) {
          _toast(err.message || "Could not reopen event.", "error");
        }
      } else {
        manageState = { arenaId, mode: "cancel", loading: false, reason: "" };
        _renderManageDrawer();
        document.getElementById("arenaCancelReasonInput")?.focus();
      }
      return;
    }

    if (action === "delete") {
      _openDeleteConfirmPopover(arena, triggerEl);
    }
  }

  function _closeDeleteConfirmPopover() {
    const existing = document.getElementById("arenaDeleteConfirmPopover");
    if (existing) existing.remove();
  }

  async function _executeArenaDelete(arenaId) {
    await _apiJson(`/arenas/${encodeURIComponent(arenaId)}`, { method: "DELETE" });
    _closeDeleteConfirmPopover();
    openMenuArenaId = null;
    if (manageState?.arenaId === arenaId) {
      manageState = null;
      _renderManageDrawer();
    }
    arenasList = arenasList.filter((a) => a._id !== arenaId);
    _renderFeed(arenasList);
    _toast("Arena deleted.", "info");
  }

  function _openDeleteConfirmPopover(arena, triggerEl) {
    _closeDeleteConfirmPopover();
    if (!arena || !arena._id) return;

    const pop = document.createElement("div");
    pop.id = "arenaDeleteConfirmPopover";
    pop.className = "arena-delete-popover";
    pop.setAttribute("role", "alertdialog");
    pop.setAttribute("aria-label", "Confirm arena deletion");

    pop.innerHTML = `
      <p class="arena-delete-popover-title">Delete "${_esc(arena.title || "this arena")}"?</p>
      <p class="arena-delete-popover-sub">This removes it permanently for attendees.</p>
      <div class="arena-delete-popover-actions">
        <button type="button" class="arena-del-pop-btn" data-pop-cancel>Cancel</button>
        <button type="button" class="arena-del-pop-btn is-confirm" data-pop-confirm>Delete</button>
      </div>
    `;
    document.body.appendChild(pop);

    const rect = triggerEl && typeof triggerEl.getBoundingClientRect === "function"
      ? triggerEl.getBoundingClientRect()
      : { top: window.innerHeight / 2, bottom: window.innerHeight / 2, left: window.innerWidth / 2, right: window.innerWidth / 2 };

    const popRect = pop.getBoundingClientRect();
    const popW = popRect.width || 256;
    const popH = popRect.height || 108;

    let left = Math.min(Math.max(12, rect.right - popW), window.innerWidth - popW - 12);
    let top = rect.bottom + 8;
    if (top + popH > window.innerHeight - 12) {
      top = Math.max(12, rect.top - popH - 8);
    }
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;

    const cancelBtn = pop.querySelector("[data-pop-cancel]");
    const confirmBtn = pop.querySelector("[data-pop-confirm]");
    cancelBtn?.addEventListener("click", (ev) => {
      ev.stopPropagation();
      _closeDeleteConfirmPopover();
    });
    confirmBtn?.addEventListener("click", async (ev) => {
      ev.stopPropagation();
      confirmBtn.disabled = true;
      confirmBtn.textContent = "Deleting…";
      try {
        await _executeArenaDelete(arena._id);
      } catch (err) {
        _toast(err.message || "Could not delete arena.", "error");
        confirmBtn.disabled = false;
        confirmBtn.textContent = "Delete";
      }
    });

    requestAnimationFrame(() => {
      const onOutside = (ev) => {
        if (!pop.isConnected) {
          document.removeEventListener("pointerdown", onOutside, true);
          return;
        }
        if (pop.contains(ev.target)) return;
        _closeDeleteConfirmPopover();
        document.removeEventListener("pointerdown", onOutside, true);
      };
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          _closeDeleteConfirmPopover();
          document.removeEventListener("keydown", onEsc, true);
        }
      };
      document.addEventListener("pointerdown", onOutside, true);
      document.addEventListener("keydown", onEsc, true);
    });
  }

  /* ── Compatibility modal helpers (called by Notics notifications) ── */

  async function viewArena(btn, arenaId) {
    try {
      const res = await fetch(`/arenas/${arenaId}`);
      if (!res.ok) throw new Error("Failed to fetch arena details.");
      const arena = await res.json();
      const orgBadge = _formatOrganizerBadge(arena);
      const updates = Array.isArray(arena.updates) ? arena.updates : [];
      const latestUpdate = updates.length ? updates[updates.length - 1] : null;

      const html = `
        <div class="arena-modal">
          <div class="modal-content" style="max-width:480px;">
            <div class="modal-header">
              <div class="modal-title">${_esc(arena.title)}</div>
              <button type="button" class="close-btn" onclick="Arenas.closeArenaModal()">✕</button>
            </div>
            <div class="modal-body">
              ${arena.status === "cancelled" ? `<p style="color:#ef4444;font-weight:700;">Cancelled${arena.cancelledReason ? `: ${_esc(arena.cancelledReason)}` : ""}</p>` : ""}
              ${latestUpdate && arena.status !== "cancelled" ? `<p style="background:rgba(16,185,129,0.14);padding:7px 9px;border-radius:8px;font-size:0.86rem;"><strong>Latest Update:</strong> ${_esc(latestUpdate.message)}</p>` : ""}
              <p>${_esc(arena.desc || arena.description || "")}</p>
              <p><strong>Host:</strong> <span${arena.host ? ` class="mmun-profile-link" data-profile-user="${_esc(arena.host)}"` : ""}>${_esc(arena.host || "MMUN Host")}</span>${orgBadge ? ` (${_esc(orgBadge.label)})` : ""}</p>
              <p><strong>Date:</strong> ${_esc(_formatDate(arena.date))} • ${_esc(_formatTimeRange(arena.timeFrom, arena.timeTo))}</p>
              <p><strong>Venue:</strong> ${_esc(arena.venue || "TBD")}</p>
              <p><strong>Attendees:</strong> <span class="attendee-count">${Number(arena.joinedCount ?? arena.attendees ?? 0)}</span></p>
              <p><strong>Likes:</strong> <span class="inspire-count">${Number(arena.likesCount ?? arena.inspired ?? 0)}</span></p>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn-cancel" onclick="Arenas.closeArenaModal()">Close</button>
              <button type="button" class="btn-action" ${arena.status === "cancelled" && !arena.hasJoined ? "disabled" : ""} onclick="Arenas.joinArena(this, '${_esc(arena._id)}')">
                ${arena.status === "cancelled" && !arena.hasJoined ? "Cancelled" : arena.hasJoined ? "Joined" : "Join Arena"}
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

  function _syncMoreMenus() {
    document.querySelectorAll("#arenasFeed .dataBlock").forEach((card) => {
      const isOpen = card.dataset.arenaId === openMenuArenaId;
      const btn = card.querySelector("[data-arena-more]");
      const menu = card.querySelector(".arena-more-menu");
      if (btn) btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
      if (menu) menu.classList.toggle("hidden", !isOpen);
    });
  }

  function init() {
    const feed = document.getElementById("arenasFeed");
    if (feed && !feed.dataset.wired) {
      feed.addEventListener("click", (e) => {
        const toggleViewBtn = e.target.closest("#toggleHostingViewBtn");
        if (toggleViewBtn) {
          hostingViewMode = hostingViewMode === "table" ? "cards" : "table";
          _renderFeed(arenasList);
          return;
        }
        const quickCreateBtn = e.target.closest("#hostingQuickCreateBtn");
        if (quickCreateBtn) {
          openCreateForm();
          return;
        }

        const tableActionBtn = e.target.closest("[data-host-table-action]");
        if (tableActionBtn) {
          const action = tableActionBtn.dataset.hostTableAction;
          const aid = tableActionBtn.dataset.arenaId;
          if (action && aid) {
            _handleHostAction(action, aid, tableActionBtn);
          }
          return;
        }

        const cardShareBtn = e.target.closest("[data-arena-share]");
        if (cardShareBtn) {
          e.stopPropagation();
          const aid = cardShareBtn.dataset.arenaShare;
          if (aid) _shareArena(aid, cardShareBtn);
          return;
        }

        const slideNavBtn = e.target.closest(".arena-slide-nav");
        if (slideNavBtn) {
          e.stopPropagation();
          const stage = slideNavBtn.closest(".arena-gallery-stage");
          const track = stage?.querySelector(".arena-slides-track");
          if (track) {
            const dir = Number(slideNavBtn.dataset.slideDir || 1);
            const width = track.clientWidth || 1;
            const currentIdx = Math.round(track.scrollLeft / width);
            const total = Number(stage.dataset.totalSlides || 1);
            const nextIdx = (currentIdx + dir + total) % total;
            track.scrollTo({ left: nextIdx * width, behavior: "smooth" });
            const counter = stage.querySelector(".arena-gallery-counter");
            if (counter) counter.textContent = `${nextIdx + 1} / ${total}`;
          }
          return;
        }

        const moreBtn = e.target.closest("[data-arena-more]");
        if (moreBtn) {
          e.stopPropagation();
          const targetId = moreBtn.dataset.arenaMore || "";
          openMenuArenaId = openMenuArenaId === targetId ? null : targetId;
          _syncMoreMenus();
          return;
        }
        const hostBtn = e.target.closest("[data-arena-action]");
        if (hostBtn) {
          e.stopPropagation();
          const action = hostBtn.dataset.arenaAction;
          const card = hostBtn.closest(".dataBlock");
          openMenuArenaId = null;
          _syncMoreMenus();
          if (card?.dataset.arenaId) _handleHostAction(action, card.dataset.arenaId, hostBtn);
          return;
        }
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
          const card = slide.closest(".dataBlock");
          const arena = arenasList.find((a) => a._id === card?.dataset.arenaId);
          const gallery = Array.isArray(arena?.images) && arena.images.length ? arena.images : [slide.dataset.imageUrl];
          const idx = Number(slide.dataset.slideIndex || 0);
          _openImageLightbox(slide.dataset.imageUrl, gallery, idx);
        }
      });

      feed.addEventListener("scroll", (e) => {
        const track = e.target;
        if (!track || !track.classList || !track.classList.contains("arena-slides-track")) return;
        const stage = track.closest(".arena-gallery-stage");
        const counter = stage?.querySelector(".arena-gallery-counter");
        if (counter && track.clientWidth > 0) {
          const total = Number(stage.dataset.totalSlides || 1);
          const idx = Math.max(0, Math.min(total - 1, Math.round(track.scrollLeft / track.clientWidth)));
          counter.textContent = `${idx + 1} / ${total}`;
        }
      }, true);

      feed.dataset.wired = "true";
    }

    if (!document.body.dataset.arenaMenuOutsideWired) {
      document.addEventListener("click", (e) => {
        if (!openMenuArenaId) return;
        if (!e.target.closest(".arena-more-wrap")) {
          openMenuArenaId = null;
          _syncMoreMenus();
        }
      });
      document.body.dataset.arenaMenuOutsideWired = "true";
    }

    const manageDrawer = document.getElementById("arenaManageDrawer");
    if (manageDrawer && !manageDrawer.dataset.wired) {
      manageDrawer.addEventListener("click", async (e) => {
        if (e.target.closest("[data-close-arena-manage]")) {
          manageState = null;
          _renderManageDrawer();
          return;
        }
        const decBtn = e.target.closest("[data-arena-req-decision]");
        if (decBtn) {
          const decision = decBtn.dataset.arenaReqDecision;
          const aid = decBtn.dataset.arenaId;
          const targetUser = decBtn.dataset.reqUser;
          if (!aid || !targetUser || !decision || decBtn.disabled) return;
          decBtn.disabled = true;
          try {
            const res = await _apiJson(
              `/arenas/${encodeURIComponent(aid)}/requests/${encodeURIComponent(targetUser)}`,
              { method: "POST", body: { decision } }
            );
            const targetArena = arenasList.find((a) => a._id === aid);
            if (targetArena && res?.joinedCount !== undefined) {
              targetArena.joinedCount = Number(res.joinedCount);
              targetArena.attendees = targetArena.joinedCount;
              targetArena.requestsCount = Number(res.requestsCount ?? targetArena.requestsCount ?? 0);
              const cardEl = document.querySelector(`.dataBlock[data-arena-id="${aid}"]`);
              if (cardEl) _applyCardActionStyles(cardEl, targetArena);
            }
            if (manageState && manageState.arenaId === aid && manageState.mode === "roster") {
              await _openRosterDrawer(aid);
            }
            _toast(
              decision === "approve"
                ? `Approved @${targetUser} — notification sent!`
                : `Declined @${targetUser}'s request.`,
              decision === "approve" ? "success" : "info"
            );
          } catch (err) {
            _toast(err.message || "Could not process request.", "error");
            decBtn.disabled = false;
          }
        }
      });
      manageDrawer.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!manageState || !manageState.arenaId || manageState.loading) return;
        const arenaId = manageState.arenaId;

        if (e.target.id === "arenaUpdateBlastForm") {
          const msg = (document.getElementById("arenaUpdateBlastInput")?.value || "").trim();
          if (!msg) return;
          manageState.loading = true;
          manageState.message = msg;
          _renderManageDrawer();
          try {
            const res = await _apiJson(`/arenas/${encodeURIComponent(arenaId)}/announce`, {
              method: "POST",
              body: { message: msg },
            });
            if (res?.arena) {
              arenasList = arenasList.map((a) => (a._id === res.arena._id ? res.arena : a));
              _renderFeed(arenasList);
            }
            manageState = null;
            _renderManageDrawer();
            _toast("Update sent to joined attendees!", "success");
          } catch (err) {
            manageState.loading = false;
            _renderManageDrawer();
            _toast(err.message || "Could not send update.", "error");
          }
          return;
        }

        if (e.target.id === "arenaCancelForm") {
          const reason = (document.getElementById("arenaCancelReasonInput")?.value || "").trim();
          manageState.loading = true;
          manageState.reason = reason;
          _renderManageDrawer();
          try {
            const res = await _apiJson(`/arenas/${encodeURIComponent(arenaId)}`, {
              method: "PATCH",
              body: { status: "cancelled", cancelledReason: reason },
            });
            if (res?.arena) {
              arenasList = arenasList.map((a) => (a._id === res.arena._id ? res.arena : a));
              _renderFeed(arenasList);
            }
            manageState = null;
            _renderManageDrawer();
            _toast("Event cancelled & attendees notified.", "info");
          } catch (err) {
            manageState.loading = false;
            _renderManageDrawer();
            _toast(err.message || "Could not cancel event.", "error");
          }
        }
      });
      manageDrawer.dataset.wired = "true";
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
        closeCreateForm(false);
        activeFilter = activeFilter === "saved" ? "all" : "saved";
        _syncFilterButtons();
        loadArenas();
      });
      savedBtn.dataset.wired = "true";
    }

    const attendingBtn = document.getElementById("attendingArenasBtn");
    if (attendingBtn && !attendingBtn.dataset.wired) {
      attendingBtn.addEventListener("click", () => {
        closeCreateForm(false);
        activeFilter = activeFilter === "attending" ? "all" : "attending";
        _syncFilterButtons();
        loadArenas();
      });
      attendingBtn.dataset.wired = "true";
    }

    const hostingBtn = document.getElementById("hostingArenasBtn");
    if (hostingBtn && !hostingBtn.dataset.wired) {
      hostingBtn.addEventListener("click", () => {
        closeCreateForm(false);
        activeFilter = activeFilter === "hosting" ? "all" : "hosting";
        _syncFilterButtons();
        loadArenas();
      });
      hostingBtn.dataset.wired = "true";
    }

    const searchShell = document.getElementById("arenaSearchShell");
    const searchToggleBtn = document.getElementById("arenaSearchToggleBtn");
    const clearArenaBtn = document.getElementById("clearArenaSearchBtn");
    const searchInput = document.getElementById("searchArena");

    const syncSearchShellState = (open) => {
      if (!searchShell) return;
      searchShell.classList.toggle("is-open", open);
      if (searchToggleBtn) {
        searchToggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
      }
      if (clearArenaBtn && searchInput) {
        clearArenaBtn.classList.toggle("hidden", !searchInput.value.trim());
      }
    };

    if (searchToggleBtn && searchInput && !searchToggleBtn.dataset.wired) {
      searchToggleBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const isOpen = searchShell?.classList.contains("is-open");
        if (!isOpen) {
          syncSearchShellState(true);
          searchShell?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
          requestAnimationFrame(() => {
            searchInput.focus();
            setTimeout(() => searchInput.focus(), 140);
          });
        } else if (!searchInput.value.trim()) {
          syncSearchShellState(false);
        } else {
          searchInput.focus();
        }
      });
      searchToggleBtn.dataset.wired = "true";
    }

    if (clearArenaBtn && searchInput && !clearArenaBtn.dataset.wired) {
      clearArenaBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        clearTimeout(searchTimer);
        searchInput.value = "";
        searchQuery = "";
        syncSearchShellState(false);
        loadArenas();
      });
      clearArenaBtn.dataset.wired = "true";
    }

    if (searchInput && !searchInput.dataset.wired) {
      searchInput.addEventListener("input", () => {
        if (clearArenaBtn) {
          clearArenaBtn.classList.toggle("hidden", !searchInput.value.trim());
        }
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => {
          searchQuery = searchInput.value.trim();
          loadArenas();
        }, 300);
      });
      searchInput.addEventListener("blur", () => {
        setTimeout(() => {
          if (!searchInput.value.trim() && document.activeElement !== searchInput) {
            const menu = document.getElementById("mmunUniversalSuggestMenu");
            if (!menu || menu.style.display !== "block") {
              syncSearchShellState(false);
            }
          }
        }, 160);
      });
      if (window.MMUNSearchSuggest) {
        window.MMUNSearchSuggest.attach({
          input: searchInput,
          anchor: searchShell || searchInput,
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
            syncSearchShellState(true);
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

    const joinModeSelect = document.getElementById("CJoinMode");
    if (joinModeSelect && !joinModeSelect.dataset.wired) {
      joinModeSelect.addEventListener("change", _syncJoinModeInput);
      joinModeSelect.dataset.wired = "true";
    }
    _syncJoinModeInput();

    _setSpecialGuests(false);
    _renderImagePreviews();
    _syncFilterButtons();
    loadArenas();
  }

  return {
    loadArenas,
    openCreateForm,
    closeCreateForm,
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
    const rootEl = document.querySelector("[data-current-user]");
    const picEl = document.getElementById("HEADER-PROFILEPIC");
    const username = (nameEl?.textContent || rootEl?.dataset?.currentUser || "Comrade").trim() || "Comrade";

    let avatar = "/Assets/media/defaultProfile.png";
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
    isLoading: false,
    savedIds: new Set(),
    keptIds: new Set(),
    expandedDetailIds: new Set(),
    expandedBodyIds: new Set(),
    openCommentIds: new Set(),
    commentsById: {},
    pendingCommentDeleteId: null,
    draftImageDataUrl: "",
    selectedFile: null,
    composerPriority: "Normal",
    moreDetailsOpen: true,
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

  function _localDateISO(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function _relativeDateLabel(d) {
    if (!d || Number.isNaN(d.getTime())) return "";
    const now = new Date();
    const todayMid = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const targetMid = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((targetMid - todayMid) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Tomorrow";
    if (diffDays === -1) return "Yesterday";
    if (diffDays > 1 && diffDays <= 6) return `In ${diffDays} days`;
    if (diffDays < -1 && diffDays >= -6) return `${Math.abs(diffDays)} days ago`;
    const opts = { weekday: "short", month: "short", day: "numeric" };
    if (d.getFullYear() !== now.getFullYear()) opts.year = "numeric";
    return d.toLocaleDateString(undefined, opts);
  }

  function _formatDateShort(dateStr) {
    if (!dateStr) return "TBD";
    const d = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
    if (Number.isNaN(d.getTime())) return dateStr;
    return _relativeDateLabel(d);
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
    const dayLabel = _relativeDateLabel(d);
    const timeLabel = d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    return `${dayLabel}, ${timeLabel}`;
  }

  /* ── Load & Save Persistence ── */
  function _loadState() {
    const keys = _keys();
    state.announcerProfile = _readJson(keys.announcer, null);

    const savedSubs = _readJson(keys.subs, null);
    state.subscriptions = Array.isArray(savedSubs) ? savedSubs : [];

    const savedSet = _readJson(keys.saved, null);
    state.savedIds = new Set(Array.isArray(savedSet) ? savedSet : []);

    const keptSet = _readJson(keys.kept, null);
    state.keptIds = new Set(Array.isArray(keptSet) ? keptSet : []);

    const customItems = _readJson(keys.items, []);
    const customList = Array.isArray(customItems) ? customItems.filter((x) => _isObjectId(x?.id)) : [];
    state.items = customList.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function _saveCustomItems() {
    const keys = _keys();
    const persistable = state.items.filter((x) => _isObjectId(x?.id));
    _writeJson(keys.items, persistable);
  }

  function _isSavedOrKept(id) {
    return state.savedIds.has(id) || state.keptIds.has(id);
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
    if (state.isLoading) return;
    state.isLoading = true;
    if (!state.hasServerItems && !state.items.length) {
      _syncToolbarAndViews();
    }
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
        state.hasServerItems = true;
        const seenIds = new Set();
        state.items = data.items.filter((item) => {
          if (!item || !item.id || seenIds.has(item.id)) return false;
          seenIds.add(item.id);
          return true;
        });
        _saveCustomItems();
        state.savedIds = new Set(data.savedIds || []);
        state.keptIds = new Set(data.keptIds || []);
        _saveFlags();
      }
    } catch (err) {
      if (!silent) showToast(err.message || "Could not load Nounces", "error");
    } finally {
      state.isLoading = false;
      _syncToolbarAndViews();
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
      announceBtn.setAttribute("title", isModeOpen ? "Close" : "Announce or Subscribe");
      announceBtn.setAttribute("aria-label", isModeOpen ? "Close" : "Announce or Subscribe");
      announceBtn.innerHTML = isModeOpen
        ? `<span aria-hidden="true">✕</span>`
        : `<span class="nounce-plus-mark" aria-hidden="true">+</span>`;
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
      if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel("Announcer");
      return;
    }

    if (state.activeMode === "composer" && viewMap.composer) {
      _syncComposerHeader();
      _applyComposerType(document.getElementById("nounceTypeSelect")?.value || "class");
      _updateComposerPreview();
      viewMap.composer.classList.add("is-visible");
      if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel("Post Notice");
      return;
    }

    if (state.activeMode === "subscribe" && viewMap.subscribe) {
      viewMap.subscribe.classList.add("is-visible");
      _renderAnnouncerDirectory("announcerDirResults2", document.getElementById("announcerDirSearchInput2")?.value || "");
      if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel("Subscribe");
      return;
    }

    if (state.activeSection === "timetables" && viewMap.timetables) {
      viewMap.timetables.classList.add("is-visible");
      _renderTimetables();
    } else if (viewMap.feed) {
      viewMap.feed.classList.add("is-visible");
      _renderFeed();
    }
    if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel();
  }

  function switchSection(sectionName) {
    state.activeMode = null;
    state.activeSection = sectionName === "kept" ? "saved" : sectionName;
    if (state.activeSection !== "timetables") state.zoomedTimetableId = null;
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
    const postingAsEl = document.getElementById("composerPostingAs");
    if (idEl) idEl.textContent = state.announcerProfile?.announcerId || "ANN-0000";
    if (roleEl) roleEl.textContent = state.announcerProfile?.role || "MMUN Announcer";
    if (postingAsEl) {
      const role = String(state.announcerProfile?.role || "").trim();
      postingAsEl.textContent = role
        ? `Posting as ${role} · Alerts subscribers`
        : "Reaches your subscribers instantly";
    }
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
              <img class="nounce-avatar${uCls}"${uAttr} src="${_esc(a.avatar)}" alt="${_esc(a.username)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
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
      titlePlaceholder: "e.g. COM 312 moved to LH 4",
      imageLabel: "Image attachment (optional)",
      imageHint: "PNG, JPG, or WEBP · slides or room notice",
      publishLabel: "Post Class",
    },
    cat: {
      titlePlaceholder: "e.g. CAT II — Bring student ID",
      imageLabel: "Image attachment (optional)",
      imageHint: "PNG, JPG, or WEBP · seating chart or memo",
      publishLabel: "Post CAT",
    },
    exam: {
      titlePlaceholder: "e.g. Final Exam venue & instructions",
      imageLabel: "Image attachment (optional)",
      imageHint: "PNG, JPG, or WEBP · exam schedule or notice",
      publishLabel: "Post Exam",
    },
    assignment: {
      titlePlaceholder: "e.g. Lab 4 submission extended",
      imageLabel: "Image attachment (optional)",
      imageHint: "PNG, JPG, or WEBP · brief or rubric photo",
      publishLabel: "Post Assignment",
    },
    reminder: {
      titlePlaceholder: "e.g. Register for project groups",
      imageLabel: "Image attachment (optional)",
      imageHint: "PNG, JPG, or WEBP · optional flyer",
      publishLabel: "Post Reminder",
    },
    timetable: {
      titlePlaceholder: "e.g. Week 8 Updated Timetable",
      imageLabel: "Timetable image (required)",
      imageHint: "PNG, JPG, or WEBP · clear readable photo",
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
    _updateComposerPreview();
  }

  function _syncQuickDateChips() {
    const type = document.getElementById("nounceTypeSelect")?.value || "class";
    let activeDate = "";
    if (type === "class") activeDate = document.getElementById("nounceClassDate")?.value || "";
    else if (type === "cat" || type === "exam") activeDate = document.getElementById("nounceCatDate")?.value || "";
    else if (type === "assignment" || type === "reminder") {
      const dl = document.getElementById("nounceRemDeadline")?.value || "";
      activeDate = dl ? dl.split("T")[0] : "";
    }
    document.querySelectorAll(".nounce-quick-date-chip[data-quick-date]").forEach((chip) => {
      const iso = _quickDateToISO(chip.dataset.quickDate);
      chip.classList.toggle("is-active", Boolean(activeDate && iso === activeDate));
    });
  }

  function _quickDateToISO(key) {
    const now = new Date();
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (key === "next-mon") {
      const dow = d.getDay();
      const add = dow === 0 ? 1 : 8 - dow;
      d.setDate(d.getDate() + add);
    } else {
      d.setDate(d.getDate() + (Number(key) || 0));
    }
    return _localDateISO(d);
  }

  function _applyQuickDate(key) {
    const iso = _quickDateToISO(key);
    const type = document.getElementById("nounceTypeSelect")?.value || "class";
    const panel = document.getElementById("nounceMoreDetailsPanel");
    if (type === "class") {
      const el = document.getElementById("nounceClassDate");
      if (el) {
        el.value = iso;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (type === "cat" || type === "exam") {
      const el = document.getElementById("nounceCatDate");
      if (el) {
        el.value = iso;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    } else if (type === "assignment" || type === "reminder") {
      const el = document.getElementById("nounceRemDeadline");
      if (el) {
        const timePart = el.value && el.value.includes("T") ? el.value.split("T")[1].slice(0, 5) : "23:59";
        el.value = `${iso}T${timePart}`;
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
    if (panel && window.SmartDateTime && typeof window.SmartDateTime.syncAll === "function") {
      window.SmartDateTime.syncAll(panel);
    }
    _syncQuickDateChips();
    _updateComposerPreview();
  }

  function _updateComposerPreview() {
    const preview = document.getElementById("nounceLivePreview");
    if (!preview) return;

    const type = document.getElementById("nounceTypeSelect")?.value || "class";
    const title = (document.getElementById("nounceTitleInput")?.value || "").trim();
    const body = (document.getElementById("nounceBodyInput")?.value || "").trim();
    const priority = state.composerPriority || "Normal";
    const hasImage = Boolean(state.selectedFile || state.draftImageDataUrl);

    preview.dataset.type = type;

    const countEl = document.getElementById("nounceTitleCount");
    if (countEl) {
      const len = (document.getElementById("nounceTitleInput")?.value || "").length;
      countEl.textContent = `${len}/120`;
      countEl.classList.toggle("is-near-limit", len >= 100);
    }

    const typeEl = document.getElementById("nouncePrevType");
    if (typeEl) {
      const typeNames = { class: "Class", cat: "CAT Notice", exam: "Exam Notice", assignment: "Assignment", reminder: "Reminder", timetable: "Timetable" };
      typeEl.textContent = typeNames[type] || "Notice";
      typeEl.classList.toggle("is-cat", type === "cat" || type === "exam");
      typeEl.classList.toggle("is-reminder", type === "assignment" || type === "reminder");
      typeEl.classList.toggle("is-event", type === "class" || type === "timetable");
    }

    const prevRole = document.getElementById("nouncePrevRole");
    if (prevRole) {
      prevRole.textContent = String(state.announcerProfile?.role || "").trim() || "Announcer";
    }

    const prioEl = document.getElementById("nouncePrevPrio");
    if (prioEl) {
      const showPrio = priority === "Important" || priority === "Urgent";
      prioEl.classList.toggle("hidden", !showPrio);
      prioEl.classList.toggle("is-urgent", priority === "Urgent");
      prioEl.classList.toggle("is-important", priority === "Important");
      prioEl.textContent = showPrio ? priority : "";
    }

    const schedEl = document.getElementById("nouncePrevSched");
    if (schedEl) {
      let whenLine = "";
      let whereLine = "";
      if (type === "class") {
        const d = document.getElementById("nounceClassDate")?.value || "";
        const f = document.getElementById("nounceClassFrom")?.value || "";
        const t = document.getElementById("nounceClassTo")?.value || "";
        const span = [f ? _formatTime12(f) : "", t ? _formatTime12(t) : ""].filter(Boolean).join("–");
        whenLine = [d ? _formatDateShort(d) : "", span].filter(Boolean).join(" · ");
        whereLine = (document.getElementById("nounceClassVenue")?.value || "").trim();
      } else if (type === "cat" || type === "exam") {
        const d = document.getElementById("nounceCatDate")?.value || "";
        const t = document.getElementById("nounceCatTime")?.value || "";
        whenLine = [d ? _formatDateShort(d) : "", t ? _formatTime12(t) : ""].filter(Boolean).join(" · ");
        whereLine = (document.getElementById("nounceCatVenue")?.value || "").trim();
      } else if (type === "assignment" || type === "reminder") {
        const dl = document.getElementById("nounceRemDeadline")?.value || "";
        if (dl) whenLine = _formatDeadline(dl);
        whereLine = (document.getElementById("nounceRemTarget")?.value || "").trim();
      }
      const parts = [whenLine, whereLine].filter(Boolean);
      schedEl.classList.toggle("hidden", !parts.length);
      schedEl.innerHTML = parts
        .map((p, i) => `<span class="${i === 0 ? "nounce-sched-primary" : "nounce-sched-venue"}">${_esc(p)}</span>`)
        .join(`<span class="nounce-sched-dot" aria-hidden="true">·</span>`);
    }

    const prevTitle = document.getElementById("nouncePrevTitle");
    if (prevTitle) {
      prevTitle.textContent = title || (type === "timetable" ? "Updated Timetable" : "Your headline will appear here");
      prevTitle.classList.toggle("is-placeholder", !title);
    }

    const prevBody = document.getElementById("nouncePrevBody");
    if (prevBody) {
      if (type === "timetable") {
        prevBody.textContent = hasImage ? "Timetable image attached and ready for students to zoom." : "Attach a clear photo of the timetable above.";
        prevBody.classList.toggle("is-placeholder", !hasImage);
      } else {
        const fallback = hasImage ? "Image attached — tap to view in feed." : "Start typing to see how students will read this notice.";
        prevBody.textContent = body || fallback;
        prevBody.classList.toggle("is-placeholder", !body && !hasImage);
      }
    }

    const readyHint = document.getElementById("nounceComposerReadyHint");
    if (readyHint) {
      const isReady = type === "timetable" ? hasImage : Boolean(title || body || hasImage);
      readyHint.classList.toggle("is-ready", isReady);
      readyHint.textContent = isReady
        ? "Ready to post · Reaches subscribers"
        : type === "timetable"
          ? "Upload a timetable image"
          : "Add a headline, message, or image";
    }

    _syncQuickDateChips();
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
      moreLabel.textContent = state.moreDetailsOpen ? "Schedule & venue" : "Add schedule & venue";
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
    const cleanType = TYPE_CONFIG[type] ? type : "class";
    const cfg = TYPE_CONFIG[cleanType];
    const typeSelectEl = document.getElementById("nounceTypeSelect");
    const dynamicWrap = document.getElementById("nounceDynamicFields");
    const titleInputEl = document.getElementById("nounceTitleInput");
    const imgLabelEl = document.getElementById("nounceImageLabel");
    const uploadHintEl = document.getElementById("nounceUploadHint");
    const publishBtn = document.getElementById("nouncePublishBtn");
    const feedbackEl = document.getElementById("nounceComposerFeedback");

    if (typeSelectEl && typeSelectEl.value !== cleanType) typeSelectEl.value = cleanType;
    document.querySelectorAll("#nounceTypeTabs .nounce-type-tab").forEach((tab) => {
      const isActive = tab.dataset.typeVal === cleanType;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", isActive ? "true" : "false");
    });

    if (dynamicWrap) dynamicWrap.dataset.postType = cleanType;
    if (titleInputEl) titleInputEl.placeholder = cfg.titlePlaceholder;
    if (imgLabelEl) imgLabelEl.textContent = cfg.imageLabel;
    if (uploadHintEl) uploadHintEl.textContent = cfg.imageHint;
    if (publishBtn) publishBtn.textContent = cfg.publishLabel;
    if (feedbackEl) feedbackEl.classList.add("hidden");

    document.querySelectorAll("#nounceDynamicFields .nounce-type-section").forEach((sec) => {
      const types = (sec.dataset.forTypes || "").split(/\s+/).filter(Boolean);
      sec.classList.toggle("hidden", !types.includes(cleanType));
    });

    _syncComposerExtrasVisibility(cleanType);

    if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(document.getElementById("nounceDynamicFields"));
    }

    _syncPriorityButtons(state.composerPriority);
    _updateComposerPreview();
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
    _updateComposerPreview();
  }

  function _handleImageFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      _showComposerError("Please select a valid image file (PNG, JPG, or WEBP).");
      return;
    }

    state.selectedFile = file;
    state.imagePanelOpen = true;
    _syncComposerExtrasVisibility();
    _updateComposerPreview();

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
        _updateComposerPreview();
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  }

  function _resetComposerForm() {
    const form = document.getElementById("nounceComposerForm");
    if (form) form.reset();
    state.composerPriority = "Normal";
    state.moreDetailsOpen = true;
    state.imagePanelOpen = false;
    _clearComposerImage();
    const feedbackEl = document.getElementById("nounceComposerFeedback");
    if (feedbackEl) feedbackEl.classList.add("hidden");
    _applyComposerType("class");
    if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(document.getElementById("nounceDynamicFields"), true);
    }
    _updateComposerPreview();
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
        _showComposerError("Please add a headline, message, or image to post.");
        return;
      }

      const rawMeta = { priority };
      if (type === "class") {
        rawMeta.date = document.getElementById("nounceClassDate")?.value || "";
        rawMeta.venue = (document.getElementById("nounceClassVenue")?.value || "").trim();
        rawMeta.from = document.getElementById("nounceClassFrom")?.value || "";
        rawMeta.to = document.getElementById("nounceClassTo")?.value || "";
        rawMeta.lecturer = (document.getElementById("nounceClassLecturer")?.value || "").trim();
        rawMeta.cohort = (document.getElementById("nounceClassCohort")?.value || "").trim();
      } else if (type === "cat" || type === "exam") {
        rawMeta.date = document.getElementById("nounceCatDate")?.value || "";
        rawMeta.time = document.getElementById("nounceCatTime")?.value || "";
        rawMeta.venue = (document.getElementById("nounceCatVenue")?.value || "").trim();
        rawMeta.duration = (document.getElementById("nounceCatDuration")?.value || "").trim();
      } else if (type === "reminder" || type === "assignment") {
        rawMeta.deadline = document.getElementById("nounceRemDeadline")?.value || "";
        rawMeta.target = (document.getElementById("nounceRemTarget")?.value || "").trim();
      }
      meta = {};
      Object.entries(rawMeta).forEach(([k, v]) => {
        if (v) meta[k] = v;
      });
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

  function _nounceIcon(name, extraCls = "") {
    const cls = extraCls ? `material-symbols-outlined nounce-btn-icon mmun-svg-icon ${extraCls}` : "material-symbols-outlined nounce-btn-icon mmun-svg-icon";
    return `<span class="${cls}" aria-hidden="true" style="--mmun-icon:url(/Assets/navbutton-svgs/${name}.svg)" data-icon="${name}"></span>`;
  }

  function _svgCommentIcon() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5 9 9 0 0 1-4-.9L3 21l1.9-5.5a9 9 0 0 1-.9-4A8.5 8.5 0 0 1 12.5 3H13a8.5 8.5 0 0 1 8 8v.5Z"/></svg>`;
  }

  function _svgBookmarkIcon() {
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v17l-6-4-6 4V4Z"/></svg>`;
  }

  function _getAnnouncerRole(item) {
    if (item?.authorRole) return String(item.authorRole).trim();
    const list = _getAllAnnouncers();
    const match = list.find(
      (a) =>
        (item?.announcerId && a.announcerId === item.announcerId) ||
        (item?.authorUsername && a.username === item.authorUsername)
    );
    return String(match?.role || "").trim();
  }

  /* ── Rendering Cards & Timetables ── */
  function _buildHeaderSchedule(item) {
    let dateTimeParts = [];
    let venue = "";
    const extra = [];

    if (item.type === "class") {
      if (item.meta?.date) dateTimeParts.push(_formatDateShort(item.meta.date));
      const span = [
        item.meta?.from ? _formatTime12(item.meta.from) : "",
        item.meta?.to ? _formatTime12(item.meta.to) : "",
      ]
        .filter(Boolean)
        .join("–");
      if (span) dateTimeParts.push(span);
      if (item.meta?.venue) venue = String(item.meta.venue).trim();
      if (item.meta?.lecturer) extra.push({ label: "Lecturer", val: item.meta.lecturer });
      if (item.meta?.cohort) extra.push({ label: "Group", val: item.meta.cohort });
    } else if (item.type === "cat" || item.type === "exam") {
      if (item.meta?.date) dateTimeParts.push(_formatDateShort(item.meta.date));
      if (item.meta?.time) dateTimeParts.push(_formatTime12(item.meta.time));
      if (item.meta?.venue) venue = String(item.meta.venue).trim();
      if (item.meta?.duration) extra.push({ label: "Duration", val: item.meta.duration });
    } else {
      if (item.meta?.deadline) dateTimeParts.push(_formatDeadline(item.meta.deadline));
      if (item.meta?.target) extra.push({ label: "For", val: item.meta.target });
    }

    const line1 = dateTimeParts.filter(Boolean).join(" · ");
    const parts = [line1, venue].filter(Boolean);
    const html = parts.length
      ? `<div class="nounce-post-schedule">
           ${parts
             .map((p, i) => `<span class="${i === 0 ? "nounce-sched-primary" : "nounce-sched-venue"}">${_esc(p)}</span>`)
             .join(`<span class="nounce-sched-dot" aria-hidden="true">·</span>`)}
         </div>`
      : "";

    return { html, extra };
  }

  function _renderMoreDetails(extraFacts) {
    if (!extraFacts.length) return "";
    return `<div class="nounce-more-details">${extraFacts
      .map(
        (f) => `
        <div class="nounce-more-detail-row">
          <span class="nounce-more-detail-label">${_esc(f.label)}</span>
          <span class="nounce-more-detail-val">${_esc(f.val)}</span>
        </div>`
      )
      .join("")}</div>`;
  }

  function _typeLabel(type) {
    if (type === "cat") return "CAT Notice";
    if (type === "exam") return "Exam Notice";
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

    if (state.activeSection === "saved" || state.activeSection === "kept") {
      basePool = state.items.filter((i) => _isSavedOrKept(i.id));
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
      if (state.isLoading && !state.hasServerItems) {
        listEl.innerHTML = `<div class="loads"><div class="loadB"></div></div>`;
        return;
      }
      const emptyCopy =
        state.activeSection === "saved"
          ? "You have not saved any announcements or timetables yet."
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
        const isSaved = _isSavedOrKept(item.id);
        const isSub = state.subscriptions.includes(item.announcerId);
        const isSelf = item.isMine || (myId && item.announcerId === myId);
        const typeMod =
          item.type === "cat" || item.type === "exam"
            ? "is-cat"
            : item.type === "reminder" || item.type === "assignment"
            ? "is-reminder"
            : "is-event";

        const { html: headerScheduleHtml, extra: extraFacts } = _buildHeaderSchedule(item);
        const moreDetailsHtml = _renderMoreDetails(extraFacts);
        const authorName = String(item.authorUsername || "").trim();
        const authorAttr = authorName ? ` data-profile-user="${_esc(authorName)}"` : "";
        const authorCls = authorName ? " mmun-profile-link" : "";
        const authorRole = _getAnnouncerRole(item);
        const priority = String(item.meta?.priority || "").trim();
        const priorityTagHtml =
          priority === "Urgent"
            ? `<span class="nounce-priority-chip is-urgent">Urgent</span>`
            : priority === "Important"
            ? `<span class="nounce-priority-chip is-important">Important</span>`
            : "";

        const subBtnHtml =
          !isSelf && !isSub
            ? `<button type="button" class="nounce-sub-inline-btn" data-toggle-sub="${_esc(item.announcerId)}" data-sub-name="${_esc(item.authorUsername)}">Subscribe</button>`
            : "";

        const roleParts = [];
        if (authorRole) roleParts.push(`<span>${_esc(authorRole)}</span>`);
        if (subBtnHtml) roleParts.push(subBtnHtml);
        const roleLineHtml = roleParts.length
          ? `<span class="nounce-author-role">${roleParts.join(`<span class="nounce-role-sep" aria-hidden="true">·</span>`)}</span>`
          : "";

        const titleText = String(item.title || "").trim();
        const bodyText = String(item.body || "").trim();
        const isLongBody = bodyText.length > 210;
        const isBodyExpanded = state.expandedBodyIds.has(item.id);
        const displayBody =
          isLongBody && !isBodyExpanded
            ? `${bodyText.slice(0, 200).replace(/\s+\S*$/, "").trimEnd()}…`
            : bodyText;
        const bodyHtml = bodyText
          ? `<p class="nounce-card-body">${_esc(displayBody)}${
              isLongBody
                ? ` <button type="button" class="nounce-read-more-btn" data-toggle-body-expand="${_esc(item.id)}">${isBodyExpanded ? "Show less" : "Read more"}</button>`
                : ""
            }</p>`
          : "";

        const isCommentsOpen = state.openCommentIds.has(item.id);
        const commentCount = Number(
          state.commentsById[item.id]?.totalCount ?? item.commentsCount ?? 0
        );
        const cardTypeCls =
          item.type === "cat" || item.type === "exam"
            ? "is-type-cat"
            : item.type === "reminder" || item.type === "assignment"
            ? "is-type-reminder"
            : "";

        return `
          <article class="nounce-card ${cardTypeCls}" data-nounce-id="${_esc(item.id)}">
            <header class="nounce-card-head">
              <img class="nounce-avatar${authorCls}"${authorAttr} src="${_esc(item.authorAvatar)}" alt="${_esc(item.authorUsername)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
              <div class="nounce-author-info">
                <span class="nounce-author-name${authorCls}"${authorAttr}>${_esc(item.authorUsername)} <span class="nounce-verified" aria-label="Verified announcer">✓</span></span>
                ${roleLineHtml}
              </div>
              <span class="nounce-category-tag ${typeMod}">${_esc(_typeLabel(item.type))}</span>
              ${priorityTagHtml}
              <time class="nounce-head-time">${_esc(item.createdLabel || "Recently")}</time>
            </header>

            ${headerScheduleHtml}

            <div class="nounce-card-main">
              ${titleText ? `<h3 class="nounce-card-title">${_esc(titleText)}</h3>` : ""}
              ${bodyHtml}
              ${
                item.image
                  ? `<img class="nounce-card-poster" src="${_esc(item.image)}" alt="${_esc(titleText || "Announcement image")}" loading="lazy">`
                  : ""
              }
            </div>

            <footer class="nounce-card-footer">
              <div class="nounce-footer-left">
                ${
                  item.type === "timetable"
                    ? `<button type="button" class="nounce-eng-btn" data-open-saved-tt="${_esc(item.id)}" aria-label="Open timetable" title="Open timetable">${_nounceIcon("schedule")}<span>Open timetable</span></button>`
                    : `<button type="button" class="nounce-eng-btn ${isCommentsOpen ? "is-comments-open" : ""}" data-toggle-nounce-comments="${_esc(item.id)}" aria-expanded="${isCommentsOpen ? "true" : "false"}" aria-label="Comments (${commentCount})" title="Comments">
                         ${_svgCommentIcon()}
                         <span class="nounce-eng-count">${commentCount}</span>
                       </button>
                       <button type="button" class="nounce-eng-btn ${isSaved ? "is-saved" : ""}" data-toggle-save="${_esc(item.id)}" aria-pressed="${isSaved ? "true" : "false"}" aria-label="${isSaved ? "Saved" : "Save announcement"}" title="${isSaved ? "Saved" : "Save"}">
                         ${_svgBookmarkIcon()}
                       </button>`
                }
              </div>
              <div class="nounce-footer-actions">
                <div class="nounce-more-wrap">
                  <button type="button" class="nounce-more-btn" data-toggle-nounce-more="${_esc(item.id)}" aria-expanded="false" aria-haspopup="menu" aria-label="More options" title="More options">···</button>
                  <div class="nounce-more-menu hidden" role="menu" data-nounce-more-menu="${_esc(item.id)}">
                    ${moreDetailsHtml}
                    ${moreDetailsHtml ? `<div class="nounce-more-divider" aria-hidden="true"></div>` : ""}
                    <button type="button" class="nounce-more-item ${isSaved ? "is-saved" : ""}" role="menuitem" data-toggle-save="${_esc(item.id)}" aria-pressed="${isSaved ? "true" : "false"}">
                      ${_nounceIcon("bookmark")}
                      <span>${isSaved ? "Saved" : "Save"}</span>
                    </button>
                    ${
                      item.isMine && _isObjectId(item.id)
                        ? `<button type="button" class="nounce-more-item nounce-more-delete" role="menuitem" data-delete-nounce="${_esc(item.id)}" aria-label="Delete notice">
                             ${_nounceIcon("delete")}
                             <span>Delete</span>
                           </button>`
                        : ""
                    }
                  </div>
                </div>
              </div>
            </footer>
            <section class="nounce-comments-drawer ${isCommentsOpen ? "" : "hidden"}" data-comments-drawer="${_esc(item.id)}">
              ${isCommentsOpen ? _buildCommentsDrawerInner(item.id) : ""}
            </section>
          </article>`;
      })
      .join("");
  }

  function _renderSingleCommentNode(announcementItem, c, isReply = false) {
    const canDelete = Boolean(c.isMine || announcementItem?.isMine);
    const isConfirmDel = state.pendingCommentDeleteId === c.id;
    const authorCls = c.authorUsername ? " mmun-profile-link" : "";
    const authorAttr = c.authorUsername ? ` data-profile-user="${_esc(c.authorUsername)}"` : "";
    const replyMention =
      isReply && c.replyToUsername
        ? `<span class="mmun-profile-link" data-profile-user="${_esc(c.replyToUsername)}" style="color:var(--n-accent);font-weight:700;cursor:pointer;">@${_esc(c.replyToUsername)}</span> `
        : "";

    return `
      <div class="nounce-comment-row" data-comment-id="${_esc(c.id)}">
        <img class="nounce-comment-avatar${authorCls}"${authorAttr} src="${_esc(c.authorAvatar || "/Assets/media/defaultProfile.png")}" alt="${_esc(c.authorUsername)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';">
        <div class="nounce-comment-bubble">
          <div class="nounce-comment-meta">
            <span class="nounce-comment-author${authorCls}"${authorAttr}>${_esc(c.authorUsername)}</span>
            <span class="nounce-comment-time">${_esc(c.createdLabel || "Now")}</span>
          </div>
          <div class="nounce-comment-text">${replyMention}${_esc(c.body)}</div>
          <div class="nounce-comment-actions">
            <button type="button" class="nounce-comment-mini-btn nounce-comment-like-btn ${c.hasLiked ? "is-liked" : ""}" data-like-comment="${_esc(c.id)}" data-nounce-ref="${_esc(announcementItem?.id || "")}">
              ${_nounceIcon("favorite", "nounce-comment-icon")}
              <span>${Number(c.likesCount || 0)}</span>
            </button>
            <button type="button" class="nounce-comment-mini-btn" data-reply-comment="${_esc(c.id)}" data-reply-user="${_esc(c.authorUsername)}" data-nounce-ref="${_esc(announcementItem?.id || "")}">
              ${_nounceIcon("reply", "nounce-comment-icon")}
              <span>Reply</span>
            </button>
            ${
              canDelete
                ? `<button type="button" class="nounce-comment-mini-btn nounce-comment-del-btn" data-delete-comment="${_esc(c.id)}" data-nounce-ref="${_esc(announcementItem?.id || "")}">${_nounceIcon("delete", "nounce-comment-icon")}<span>${isConfirmDel ? "Confirm?" : "Delete"}</span></button>`
                : ""
            }
          </div>
        </div>
      </div>`;
  }

  function _buildCommentsDrawerInner(announcementId) {
    const cState = state.commentsById[announcementId] || {
      loaded: false,
      loading: false,
      submitting: false,
      error: "",
      comments: [],
      replyTo: null,
    };
    const item = state.items.find((x) => x.id === announcementId);

    const listHtml = cState.loading
      ? `<div class="loads" style="min-height:46px;"><div class="loadB"></div></div>`
      : cState.error
      ? `<div class="nounce-comments-empty" style="color:#ef4444;">${_esc(cState.error)}</div>`
      : !Array.isArray(cState.comments) || !cState.comments.length
      ? `<div class="nounce-comments-empty">No comments yet. Start the conversation!</div>`
      : `<div class="nounce-comments-list">
          ${cState.comments
            .map((root) => {
              const replies = Array.isArray(root.replies) ? root.replies : [];
              const repliesHtml = replies.length
                ? `<div class="nounce-comment-replies">${replies
                    .map((r) => _renderSingleCommentNode(item, r, true))
                    .join("")}</div>`
                : "";
              return `<div class="nounce-comment-item">${_renderSingleCommentNode(item, root, false)}${repliesHtml}</div>`;
            })
            .join("")}
        </div>`;

    const replyingBar = cState.replyTo
      ? `<div class="nounce-comment-replying-bar">
           <span>Replying to @${_esc(cState.replyTo.username)}</span>
           <button type="button" data-cancel-reply="${_esc(announcementId)}" aria-label="Cancel reply">✕</button>
         </div>`
      : "";

    return `
      ${listHtml}
      ${replyingBar}
      <form class="nounce-comment-form" data-comment-form="${_esc(announcementId)}">
        <input type="text" class="nounce-comment-input" maxlength="1000" placeholder="${cState.replyTo ? `Reply to @${_esc(cState.replyTo.username)}...` : "Write a comment..."}" autocomplete="off">
        <button type="submit" class="nounce-comment-submit" ${cState.submitting ? "disabled" : ""}>${cState.submitting ? "..." : "Post"}</button>
      </form>
    `;
  }

  function _refreshCommentsDrawerUI(announcementId) {
    const card = document.querySelector(`.nounce-card[data-nounce-id="${announcementId}"]`);
    if (!card) return;
    const isOpen = state.openCommentIds.has(announcementId);
    const btn = card.querySelector(`[data-toggle-nounce-comments="${announcementId}"]`);
    const drawer = card.querySelector(`[data-comments-drawer="${announcementId}"]`);
    const countSpan = btn?.querySelector(".nounce-comment-count");
    const item = state.items.find((x) => x.id === announcementId);
    const count = Number(state.commentsById[announcementId]?.totalCount ?? item?.commentsCount ?? 0);

    if (item) item.commentsCount = count;
    if (countSpan) countSpan.textContent = String(count);
    if (btn) {
      btn.classList.toggle("is-comments-open", isOpen);
      btn.setAttribute("aria-expanded", isOpen ? "true" : "false");
    }
    if (drawer) {
      drawer.classList.toggle("hidden", !isOpen);
      drawer.innerHTML = isOpen ? _buildCommentsDrawerInner(announcementId) : "";
    }
  }

  async function _loadCommentsForNounce(announcementId, force = false) {
    if (!_isObjectId(announcementId)) {
      state.commentsById[announcementId] = {
        loaded: true,
        loading: false,
        comments: [],
        totalCount: 0,
        error: "Comments require a published server post.",
      };
      _refreshCommentsDrawerUI(announcementId);
      return;
    }

    const prev = state.commentsById[announcementId] || {};
    if (prev.loading || (prev.loaded && !force)) return;

    state.commentsById[announcementId] = {
      ...prev,
      loading: true,
      error: "",
      comments: prev.comments || [],
    };
    _refreshCommentsDrawerUI(announcementId);

    try {
      const data = await _apiJson(`/api/nounces/${encodeURIComponent(announcementId)}/comments`);
      state.commentsById[announcementId] = {
        loaded: true,
        loading: false,
        submitting: false,
        error: "",
        comments: Array.isArray(data?.comments) ? data.comments : [],
        totalCount: Number(data?.totalCount ?? 0),
        replyTo: prev.replyTo || null,
      };
    } catch (err) {
      state.commentsById[announcementId] = {
        ...prev,
        loaded: false,
        loading: false,
        submitting: false,
        error: err.message || "Could not load comments.",
        comments: prev.comments || [],
      };
    }
    _refreshCommentsDrawerUI(announcementId);
  }

  async function _submitComment(announcementId, inputEl) {
    const body = (inputEl?.value || "").trim();
    if (!body) return;
    if (!_isObjectId(announcementId)) {
      showToast("Comments are available on live posts only.", "error");
      return;
    }

    const cState = state.commentsById[announcementId] || {
      loaded: true,
      loading: false,
      comments: [],
      replyTo: null,
    };
    if (cState.submitting) return;
    const parentId = cState.replyTo?.id || null;

    cState.submitting = true;
    state.commentsById[announcementId] = cState;
    _refreshCommentsDrawerUI(announcementId);

    try {
      const data = await _apiJson(`/api/nounces/${encodeURIComponent(announcementId)}/comments`, {
        method: "POST",
        body: { body, parentId },
      });
      cState.submitting = false;
      cState.replyTo = null;
      if (data?.totalCount !== undefined) {
        cState.totalCount = Number(data.totalCount);
      }
      await _loadCommentsForNounce(announcementId, true);
    } catch (err) {
      cState.submitting = false;
      showToast(err.message || "Could not post comment.", "error");
      _refreshCommentsDrawerUI(announcementId);
    }
  }

  async function _toggleCommentLike(announcementId, commentId) {
    if (!_isObjectId(commentId)) return;
    const cState = state.commentsById[announcementId];
    if (!cState) return;

    const findAndUpdate = (list, updater) => {
      for (const c of list || []) {
        if (c.id === commentId) {
          updater(c);
          return true;
        }
        if (c.replies?.length && findAndUpdate(c.replies, updater)) return true;
      }
      return false;
    };

    try {
      const res = await _apiJson(`/api/nounces/comments/${encodeURIComponent(commentId)}/like`, {
        method: "POST",
      });
      findAndUpdate(cState.comments, (c) => {
        c.hasLiked = Boolean(res.hasLiked);
        c.likesCount = Number(res.likesCount ?? c.likesCount ?? 0);
      });
      _refreshCommentsDrawerUI(announcementId);
    } catch (err) {
      showToast(err.message || "Could not update like.", "error");
    }
  }

  async function _deleteComment(announcementId, commentId) {
    if (!_isObjectId(commentId)) return;
    if (state.pendingCommentDeleteId !== commentId) {
      state.pendingCommentDeleteId = commentId;
      _refreshCommentsDrawerUI(announcementId);
      setTimeout(() => {
        if (state.pendingCommentDeleteId === commentId) {
          state.pendingCommentDeleteId = null;
          _refreshCommentsDrawerUI(announcementId);
        }
      }, 4000);
      return;
    }

    state.pendingCommentDeleteId = null;
    try {
      const res = await _apiJson(`/api/nounces/comments/${encodeURIComponent(commentId)}`, {
        method: "DELETE",
      });
      if (state.commentsById[announcementId] && res?.totalCount !== undefined) {
        state.commentsById[announcementId].totalCount = Number(res.totalCount);
      }
      await _loadCommentsForNounce(announcementId, true);
    } catch (err) {
      showToast(err.message || "Could not delete comment.", "error");
    }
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
      const zSaved = state.savedIds.has(zoomedItem.id);
      zoomEl.classList.remove("hidden");
      zoomEl.innerHTML = `
        <div class="nounce-zoom-bar">
          <div>
            <strong style="font-size:0.95rem;color:var(--n-ink);">${_esc(zoomedItem.title)}</strong>
            <div style="font-size:0.76rem;color:var(--n-muted);"><span class="${zCls.trim()}"${zAttr}>${_esc(zoomedItem.authorUsername)}</span> · ${_esc(zoomedItem.createdLabel)}</div>
          </div>
          <div class="nounce-tt-actions">
            <button type="button" class="nounce-action-btn ${zSaved ? "is-saved" : ""}" data-toggle-save="${_esc(zoomedItem.id)}" aria-pressed="${zSaved ? "true" : "false"}">
              ${_nounceIcon("bookmark")}
              <span>${zSaved ? "Saved" : "Save"}</span>
            </button>
            <button type="button" class="nounce-inline-close" data-close-tt-zoom aria-label="Close expanded timetable">✕</button>
          </div>
        </div>
        <img class="nounce-zoom-img" src="${_esc(zoomedItem.image)}" alt="${_esc(zoomedItem.title)}">
      `;
    } else {
      zoomEl.classList.add("hidden");
      zoomEl.innerHTML = "";
    }

    if (!timetables.length) {
      if (state.isLoading && !state.hasServerItems) {
        listEl.innerHTML = `<div class="loads"><div class="loadB"></div></div>`;
        return;
      }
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
          const tSaved = _isSavedOrKept(t.id);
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
            <div class="nounce-tt-actions">
              <button type="button" class="nounce-action-btn ${tSaved ? "is-saved" : ""}" data-toggle-save="${_esc(t.id)}" aria-pressed="${tSaved ? "true" : "false"}">
                ${_nounceIcon("bookmark")}
                <span>${tSaved ? "Saved" : "Save"}</span>
              </button>
              <button type="button" class="nounce-ghost-btn" data-zoom-tt="${_esc(t.id)}">
                ${_nounceIcon("visibility")}
                <span>Expand</span>
              </button>
            </div>
          </div>
        </article>`;
        }
      )
      .join("");
  }

  async function _toggleSaved(id) {
    if (!id) return;
    const prevSaved = state.savedIds.has(id);
    const prevKept = state.keptIds.has(id);
    const wasSaved = prevSaved || prevKept;
    if (wasSaved) {
      state.savedIds.delete(id);
      state.keptIds.delete(id);
    } else {
      state.savedIds.add(id);
    }
    _saveFlags();
    _renderFeed();
    if (state.activeSection === "timetables") _renderTimetables();

    if (_isObjectId(id)) {
      try {
        if (wasSaved) {
          const ops = [];
          if (prevSaved) {
            ops.push(_apiJson(`/api/nounces/${encodeURIComponent(id)}/save`, { method: "DELETE" }));
          }
          if (prevKept) {
            ops.push(_apiJson(`/api/nounces/${encodeURIComponent(id)}/keep`, { method: "DELETE" }));
          }
          await Promise.all(ops);
        } else {
          await _apiJson(`/api/nounces/${encodeURIComponent(id)}/save`, { method: "POST" });
        }
      } catch (err) {
        if (prevSaved) state.savedIds.add(id);
        else state.savedIds.delete(id);
        if (prevKept) state.keptIds.add(id);
        else state.keptIds.delete(id);
        _saveFlags();
        _renderFeed();
        if (state.activeSection === "timetables") _renderTimetables();
        showToast(err.message || "Could not update Saved state", "error");
        return;
      }
    }
    showToast(wasSaved ? "Removed from Saved." : "Saved to your bookmarks.", wasSaved ? "info" : "success");
  }

  async function _toggleKept(id) {
    return _toggleSaved(id);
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
    const root = document.getElementById("mainSection") || document.getElementById("Announcements");
    if (!root || root.dataset.nouncesWired) return;
    root.dataset.nouncesWired = "true";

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
        if (typeof window.syncNavDropLabel === "function") window.syncNavDropLabel();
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

      const typeTabBtn = e.target.closest("#nounceTypeTabs [data-type-val]");
      if (typeTabBtn) {
        _applyComposerType(typeTabBtn.dataset.typeVal);
        return;
      }

      const quickDateChip = e.target.closest(".nounce-quick-date-chip[data-quick-date]");
      if (quickDateChip) {
        _applyQuickDate(quickDateChip.dataset.quickDate);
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

      const bodyExpandBtn = e.target.closest("[data-toggle-body-expand]");
      if (bodyExpandBtn) {
        const id = bodyExpandBtn.dataset.toggleBodyExpand;
        if (id) {
          if (state.expandedBodyIds.has(id)) state.expandedBodyIds.delete(id);
          else state.expandedBodyIds.add(id);
          _renderFeed();
        }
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

      const moreBtn = e.target.closest("[data-toggle-nounce-more]");
      if (moreBtn) {
        const id = moreBtn.dataset.toggleNounceMore;
        const menu = moreBtn.closest(".nounce-more-wrap")?.querySelector(".nounce-more-menu");
        const willOpen = menu ? menu.classList.contains("hidden") : false;
        document.querySelectorAll(".nounce-more-menu:not(.hidden)").forEach((m) => m.classList.add("hidden"));
        document.querySelectorAll("[data-toggle-nounce-more][aria-expanded='true']").forEach((b) => {
          b.setAttribute("aria-expanded", "false");
          b.classList.remove("is-open");
        });
        if (menu && willOpen) {
          menu.classList.remove("hidden");
          moreBtn.setAttribute("aria-expanded", "true");
          moreBtn.classList.add("is-open");
        }
        return;
      }

      if (!e.target.closest(".nounce-more-wrap")) {
        document.querySelectorAll(".nounce-more-menu:not(.hidden)").forEach((m) => m.classList.add("hidden"));
        document.querySelectorAll("[data-toggle-nounce-more][aria-expanded='true']").forEach((b) => {
          b.setAttribute("aria-expanded", "false");
          b.classList.remove("is-open");
        });
      }

      const subBtn = e.target.closest("[data-toggle-sub]");
      if (subBtn) {
        toggleSubscription(subBtn.dataset.toggleSub, subBtn.dataset.subName);
        return;
      }

      const saveBtn = e.target.closest("[data-toggle-save]");
      if (saveBtn) {
        document.querySelectorAll(".nounce-more-menu:not(.hidden)").forEach((m) => m.classList.add("hidden"));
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
        document.querySelectorAll(".nounce-more-menu:not(.hidden)").forEach((m) => m.classList.add("hidden"));
        _deleteNounce(delBtn.dataset.deleteNounce);
        return;
      }

      const commentsToggleBtn = e.target.closest("[data-toggle-nounce-comments]");
      if (commentsToggleBtn) {
        const id = commentsToggleBtn.dataset.toggleNounceComments;
        if (id) {
          const willOpen = !state.openCommentIds.has(id);
          if (willOpen) {
            state.openCommentIds.add(id);
            _refreshCommentsDrawerUI(id);
            _loadCommentsForNounce(id, false);
          } else {
            state.openCommentIds.delete(id);
            _refreshCommentsDrawerUI(id);
          }
        }
        return;
      }

      const likeCommentBtn = e.target.closest("[data-like-comment]");
      if (likeCommentBtn) {
        _toggleCommentLike(likeCommentBtn.dataset.nounceRef, likeCommentBtn.dataset.likeComment);
        return;
      }

      const replyCommentBtn = e.target.closest("[data-reply-comment]");
      if (replyCommentBtn) {
        const announcementId = replyCommentBtn.dataset.nounceRef;
        const cState = state.commentsById[announcementId];
        if (cState) {
          cState.replyTo = {
            id: replyCommentBtn.dataset.replyComment,
            username: replyCommentBtn.dataset.replyUser || "Student",
          };
          _refreshCommentsDrawerUI(announcementId);
          document.querySelector(`.nounce-comment-form[data-comment-form="${announcementId}"] .nounce-comment-input`)?.focus();
        }
        return;
      }

      const cancelReplyBtn = e.target.closest("[data-cancel-reply]");
      if (cancelReplyBtn) {
        const announcementId = cancelReplyBtn.dataset.cancelReply;
        if (state.commentsById[announcementId]) {
          state.commentsById[announcementId].replyTo = null;
          _refreshCommentsDrawerUI(announcementId);
        }
        return;
      }

      const delCommentBtn = e.target.closest("[data-delete-comment]");
      if (delCommentBtn) {
        _deleteComment(delCommentBtn.dataset.nounceRef, delCommentBtn.dataset.deleteComment);
        return;
      }

      const zoomBtn = e.target.closest("[data-zoom-tt]");
      if (zoomBtn) {
        const ttId = zoomBtn.dataset.zoomTt;
        state.zoomedTimetableId = state.zoomedTimetableId === ttId ? null : ttId;
        _renderTimetables();
        return;
      }

      const openSavedTtBtn = e.target.closest("[data-open-saved-tt]");
      if (openSavedTtBtn) {
        const ttId = openSavedTtBtn.dataset.openSavedTt;
        state.activeSection = "timetables";
        state.zoomedTimetableId = ttId || null;
        _syncToolbarAndViews();
        return;
      }

      if (e.target.closest("[data-close-tt-zoom]")) {
        state.zoomedTimetableId = null;
        _renderTimetables();
      }
    });

    root.addEventListener("submit", (e) => {
      const commentForm = e.target.closest(".nounce-comment-form[data-comment-form]");
      if (commentForm) {
        e.preventDefault();
        const id = commentForm.dataset.commentForm;
        const inputEl = commentForm.querySelector(".nounce-comment-input");
        if (id && inputEl) {
          _submitComment(id, inputEl);
        }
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

    const composerForm = document.getElementById("nounceComposerForm");
    if (composerForm) {
      composerForm.addEventListener("input", _updateComposerPreview);
      composerForm.addEventListener("change", _updateComposerPreview);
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

  async function openPostComments(announcementId) {
    if (!announcementId) return;
    if (!state.initialized) init();
    state.activeMode = null;
    state.activeSection = "announcements";
    state.categoryFilter = "all";
    state.searchQuery = "";
    _syncToolbarAndViews();

    if (!state.hasServerItems || !state.items.some((x) => x.id === announcementId)) {
      await refreshState(true);
    }

    state.openCommentIds.add(announcementId);
    _refreshCommentsDrawerUI(announcementId);
    await _loadCommentsForNounce(announcementId, true);

    requestAnimationFrame(() => {
      const card = document.querySelector(`.nounce-card[data-nounce-id="${announcementId}"]`);
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
      }
    });
  }

  return {
    init,
    onTabActivated,
    refreshState,
    switchSection,
    openPostComments,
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