(() => {
  const bootstrapEl = document.getElementById("group-bootstrap");
  if (!bootstrapEl) return;

  let bootstrap = {};
  try {
    bootstrap = JSON.parse(bootstrapEl.textContent || "{}");
  } catch (err) {
    console.error("Failed to parse group bootstrap:", err);
    return;
  }

  const groupId = bootstrap.group?._id || "";
  const currentUserId = bootstrap.currentUserId || "";
  const currentUsername = bootstrap.currentUsername || "";
  const currentUserAvatar =
    bootstrap.currentUserAvatar || "/Assets/media/defaultProfile.png";
  const WALLPAPERS = Array.isArray(bootstrap.wallpapers) ? bootstrap.wallpapers : [];
  const THEME_PRESETS = Array.isArray(bootstrap.themePresets)
    ? bootstrap.themePresets
    : [];

  if (!groupId || !currentUsername) return;

  const LOCAL_THEME_KEY = `mmun-group-ui:${groupId}`;
  const QUICK_EMOJIS = ["👍", "❤️", "😂", "🔥", "😮", "👏"];
  const COMPOSER_EMOJIS = [
    "😀", "😂", "🥹", "😍", "🤩", "😎", "🥳", "🤔",
    "🙌", "👏", "🔥", "💯", "❤️", "💙", "✨", "🎉",
    "👍", "👎", "🙏", "💪", "👀", "💀", "😭", "🤝",
  ];

  const ICE_CONFIG = {
    iceServers: [
      { urls: "stun:stun.relay.metered.ca:80" },
      {
        urls: "turn:global.relay.metered.ca:80",
        username: "ed8ade22a5f3311aa8b5224c",
        credential: "ryeeze5nrrlbGFt0",
      },
      {
        urls: "turn:global.relay.metered.ca:80?transport=tcp",
        username: "ed8ade22a5f3311aa8b5224c",
        credential: "ryeeze5nrrlbGFt0",
      },
      {
        urls: "turn:global.relay.metered.ca:443",
        username: "ed8ade22a5f3311aa8b5224c",
        credential: "ryeeze5nrrlbGFt0",
      },
      {
        urls: "turns:global.relay.metered.ca:443?transport=tcp",
        username: "ed8ade22a5f3311aa8b5224c",
        credential: "ryeeze5nrrlbGFt0",
      },
    ],
  };

  const state = {
    group: bootstrap.group,
    messages: [],
    onlineUsers: [],
    typingUsers: new Set(),
    replyTo: null,
    editingMessage: null,
    pendingImageFile: null,
    activeMenuMessageId: null,
    searchMatches: [],
    searchIndex: -1,
    activeTheme: { ...(bootstrap.group?.uiTheme || {}) },
    pendingDangerAction: null,
    banTargetMember: null,
    activeCallState: null,
  };

  const els = {
    backBtn: document.getElementById("CHAT-BACK-BTN"),
    identityBtn: document.getElementById("CHAT-VIEW-IDENTITY"),
    headerAvatar: document.getElementById("CHAT-VIEW-PROFILEPIC"),
    headerName: document.getElementById("gc-header-name"),
    headerSub: document.getElementById("gc-header-sub"),
    voiceCallBtn: document.getElementById("VOICE-CALL"),
    videoCallBtn: document.getElementById("VIDEO-CALL"),
    hubToggleBtn: document.getElementById("gc-hub-toggle-btn"),

    searchToggleBtn: document.getElementById("gc-search-toggle-btn"),
    hubSearchBtn: document.getElementById("gc-hub-search-btn"),
    quickModeBtn: document.getElementById("gc-quick-mode-btn"),
    themeShortcutBtn: document.getElementById("gc-theme-shortcut-btn"),
    fileIcon: document.getElementById("FILE-ICON"),
    mediaPopup: document.getElementById("mediaPopup"),
    picBtn: document.getElementById("PIC-BTN"),

    searchStrip: document.getElementById("gc-search-strip"),
    searchInput: document.getElementById("gc-search-input"),
    searchCount: document.getElementById("gc-search-count"),
    searchPrev: document.getElementById("gc-search-prev"),
    searchNext: document.getElementById("gc-search-next"),
    searchClose: document.getElementById("gc-search-close"),

    callBanner: document.getElementById("gc-call-banner"),
    callBannerText: document.getElementById("gc-call-banner-text"),
    callBannerJoin: document.getElementById("gc-call-banner-join"),

    pinnedStrip: document.getElementById("gc-pinned-strip"),
    pinnedJumpBtn: document.getElementById("gc-pinned-jump-btn"),
    pinnedPreview: document.getElementById("gc-pinned-preview"),
    unpinBtn: document.getElementById("gc-unpin-btn"),

    messagesScroll: document.getElementById("CHAT-SCROLL-REGION"),
    messagesList: document.getElementById("chatBody"),
    emptyState: document.getElementById("gc-empty-state"),
    scrollBottomBtn: document.getElementById("gc-scroll-bottom-btn"),
    typingBar: document.getElementById("gc-typing-bar"),

    emojiPopover: document.getElementById("gc-emoji-popover"),
    emojiToggleBtn: document.getElementById("gc-emoji-toggle-btn"),
    imageFileInput: document.getElementById("gc-image-file-input"),
    composerContext: document.getElementById("REPLY-PREVIEW-BAR"),
    composerThumb: document.getElementById("gc-composer-thumb"),
    composerContextTitle: document.getElementById("gc-composer-context-title"),
    composerContextText: document.getElementById("gc-composer-context-text"),
    composerContextClose: document.getElementById("gc-composer-context-close"),
    readonlyNotice: document.getElementById("gc-readonly-notice"),
    composerRow: document.getElementById("MESSAGE-DIV"),
    messageInput: document.getElementById("MESSAGE-INPUT"),
    sendBtn: document.getElementById("SEND-BTN"),

    hubDrawer: document.getElementById("gc-hub-drawer"),
    hubCloseBtn: document.getElementById("gc-hub-close-btn"),
    hubTabs: document.querySelectorAll("[data-hub-tab]"),
    hubPanels: {
      members: document.getElementById("hub-tab-members"),
      theme: document.getElementById("hub-tab-theme"),
      media: document.getElementById("hub-tab-media"),
      settings: document.getElementById("hub-tab-settings"),
    },

    toggleAddMemberBtn: document.getElementById("gc-toggle-add-member-btn"),
    copyInviteBtn: document.getElementById("gc-copy-invite-btn"),
    postGroupStatusBtn: document.getElementById("gc-post-group-status-btn"),
    addMemberBox: document.getElementById("gc-add-member-box"),
    addMemberSearch: document.getElementById("gc-add-member-search"),
    addMemberResults: document.getElementById("gc-add-member-results"),
    membersHeading: document.getElementById("gc-members-heading"),
    membersList: document.getElementById("gc-members-list"),
    bannedCard: document.getElementById("gc-banned-card"),
    bannedList: document.getElementById("gc-banned-list"),

    modeSwitch: document.getElementById("gc-mode-switch"),
    themePresetsEl: document.getElementById("gc-theme-presets"),
    wallpaperGrid: document.getElementById("gc-wallpaper-grid"),
    wallpaperOpacity: document.getElementById("gc-wallpaper-opacity"),
    uploadWallpaperBtn: document.getElementById("gc-upload-wallpaper-btn"),
    wallpaperFileInput: document.getElementById("gc-wallpaper-file-input"),
    bubbleStylesWrap: document.getElementById("gc-bubble-styles"),
    accentPicker: document.getElementById("gc-accent-picker"),
    saveThemeGroupBtn: document.getElementById("gc-save-theme-group-btn"),
    saveThemeLocalBtn: document.getElementById("gc-save-theme-local-btn"),

    mediaGrid: document.getElementById("gc-media-grid"),
    mediaEmpty: document.getElementById("gc-media-empty"),

    editName: document.getElementById("gc-edit-name"),
    editDesc: document.getElementById("gc-edit-desc"),
    editIconFile: document.getElementById("gc-edit-icon-file"),
    saveInfoBtn: document.getElementById("gc-save-info-btn"),
    adminPermsCard: document.getElementById("gc-admin-perms-card"),
    permOnlyAdminsMsg: document.getElementById("gc-perm-only-admins-msg"),
    permOnlyAdminsInfo: document.getElementById("gc-perm-only-admins-info"),
    permAllowInvites: document.getElementById("gc-perm-allow-invites"),
    leaveGroupBtn: document.getElementById("gc-leave-group-btn"),
    deleteGroupBtn: document.getElementById("gc-delete-group-btn"),
    dangerConfirm: document.getElementById("gc-danger-confirm"),
    dangerConfirmText: document.getElementById("gc-danger-confirm-text"),
    dangerConfirmYes: document.getElementById("gc-danger-confirm-yes"),
    dangerConfirmNo: document.getElementById("gc-danger-confirm-no"),

    actionPopover: document.getElementById("gc-action-popover"),
    imageModal: document.getElementById("gc-image-modal"),
    imageModalPreview: document.getElementById("gc-image-modal-preview"),
    imageCancelBtn: document.getElementById("gc-image-cancel-btn"),
    imageSendBtn: document.getElementById("gc-image-send-btn"),

    banModal: document.getElementById("gc-ban-modal"),
    banTargetName: document.getElementById("gc-ban-target-name"),
    banReasonInput: document.getElementById("gc-ban-reason-input"),
    banCancelBtn: document.getElementById("gc-ban-cancel-btn"),
    banConfirmBtn: document.getElementById("gc-ban-confirm-btn"),

    lightbox: document.getElementById("gc-lightbox"),
    lightboxImg: document.getElementById("gc-lightbox-img"),

    callOverlay: document.getElementById("gc-call-overlay"),
    callStatus: document.getElementById("gc-call-status"),
    callGrid: document.getElementById("gc-call-grid"),
    callMinimizeBtn: document.getElementById("gc-call-minimize-btn"),
    callMicBtn: document.getElementById("gc-call-mic-btn"),
    callCamBtn: document.getElementById("gc-call-cam-btn"),
    callEndBtn: document.getElementById("gc-call-end-btn"),

    toast: document.getElementById("gc-toast"),
  };

  /* ── Utilities ─────────────────────────────────────────────── */
  function escapeHtml(raw) {
    return String(raw || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw, fallback = "") {
    const val = String(raw || "").trim();
    if (!val) return fallback;
    if (
      val.startsWith("/Assets/") ||
      val.startsWith("/mediafiles/") ||
      val.startsWith("/uploads/")
    ) {
      return val;
    }
    if (/^https?:\/\/[^\s<>"']+$/i.test(val)) return val;
    return fallback;
  }

  function openProfile(username) {
    const clean = String(username || "").trim();
    if (!clean) return;
    if (clean.toLowerCase() === currentUsername.toLowerCase()) {
      window.location.href = "/userProfile";
      return;
    }
    if (typeof window.openMMUNProfile === "function") {
      window.openMMUNProfile(clean);
      return;
    }
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/user";
    form.style.display = "none";
    const inp = document.createElement("input");
    inp.type = "hidden";
    inp.name = "username";
    inp.value = clean;
    form.appendChild(inp);
    document.body.appendChild(form);
    form.submit();
  }

  let toastTimer = null;
  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = String(message || "");
    els.toast.classList.remove("gc-hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.classList.add("gc-hidden");
    }, 2800);
  }

  function formatDateHeading(dateInput) {
    const d = new Date(dateInput);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const diffDays = Math.round((today - target) / 86400000);
    if (diffDays === 0) return "Today";
    if (diffDays === 1) return "Yesterday";
    return d.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  function formatClockTime(dateInput) {
    return new Date(dateInput).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getRoleForUser(username) {
    const found = (state.group?.members || []).find((m) => m.username === username);
    return found?.role || "member";
  }

  /* ── Theme, Light/Dark & Wallpaper Controls ────────────────── */
  function loadInitialTheme() {
    try {
      const savedLocal = localStorage.getItem(LOCAL_THEME_KEY);
      if (savedLocal) {
        state.activeTheme = { ...state.group.uiTheme, ...JSON.parse(savedLocal) };
        return;
      }
    } catch {
      // ignore storage failure
    }
    state.activeTheme = { ...(state.group.uiTheme || {}) };
  }

  function applyUiTheme(themeObj, saveLocalPreview = false) {
    const t = themeObj || {};
    const mode = t.mode === "light" ? "light" : "dark";
    const preset = t.preset || "midnight-aurora";
    const bubbleStyle = t.bubbleStyle || "asymmetric";
    const wallpaper = t.wallpaper || "/Assets/media/berries-8577873_1920.jpg";
    const brightness = Number.isFinite(Number(t.wallpaperOpacity))
      ? Math.min(0.85, Math.max(0.05, Number(t.wallpaperOpacity)))
      : 0.35;
    const accent = /^#[0-9a-fA-F]{6}$/.test(String(t.accentColor || ""))
      ? t.accentColor
      : "#00bfff";

    // Higher brightness slider = LESS dark tint over wallpaper
    const dimAmount =
      mode === "light"
        ? Math.max(0.08, Math.min(0.68, 0.72 - brightness * 0.75))
        : Math.max(0.12, Math.min(0.8, 0.85 - brightness * 0.78));

    document.body.className = `${mode === "light" ? "light-mode" : "dark-mode"} theme-${preset} bubble-${bubbleStyle}`;
    document.documentElement.style.setProperty("--gc-accent", accent);
    document.documentElement.style.setProperty("--gc-wallpaper-dim", dimAmount.toFixed(2));

    if (els.messagesScroll) {
      if (wallpaper === "none") {
        els.messagesScroll.classList.add("is-no-wallpaper");
        els.messagesScroll.style.backgroundImage = "none";
        document.documentElement.style.setProperty("--gc-wallpaper-url", "none");
      } else {
        const validBg = safeUrl(wallpaper, "/Assets/media/berries-8577873_1920.jpg");
        els.messagesScroll.classList.remove("is-no-wallpaper");
        els.messagesScroll.style.backgroundImage = `url("${validBg}")`;
        document.documentElement.style.setProperty("--gc-wallpaper-url", `url("${validBg}")`);
      }
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute("content", mode === "light" ? "#f8fafc" : "#070e0e");
    }
    if (typeof window.setAndroidHeaderColor === "function") {
      window.setAndroidHeaderColor(mode === "light" ? "#FFFFFF" : "#1A0516");
    }
    if (els.quickModeBtn) {
      els.quickModeBtn.innerHTML = `<span class="material-symbols-outlined">${mode === "light" ? "dark_mode" : "light_mode"}</span>`;
    }

    state.activeTheme = {
      mode,
      preset,
      wallpaper,
      wallpaperOpacity: brightness,
      bubbleStyle,
      accentColor: accent,
    };

    if (saveLocalPreview) {
      try {
        localStorage.setItem(LOCAL_THEME_KEY, JSON.stringify(state.activeTheme));
      } catch {
        // ignore
      }
    }
    syncThemeStudioControls();
  }

  function syncThemeStudioControls() {
    const t = state.activeTheme;
    if (els.wallpaperOpacity) {
      els.wallpaperOpacity.value = String(t.wallpaperOpacity ?? 0.35);
    }
    if (els.accentPicker && t.accentColor) {
      els.accentPicker.value = t.accentColor;
    }
    els.modeSwitch?.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.themeMode === (t.mode || "dark"));
    });
    els.themePresetsEl?.querySelectorAll(".gc-preset-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.presetId === t.preset);
    });
    els.wallpaperGrid?.querySelectorAll(".gc-wallpaper-tile").forEach((tile) => {
      tile.classList.toggle("is-active", tile.dataset.wallpaperUrl === t.wallpaper);
    });
    els.bubbleStylesWrap?.querySelectorAll("[data-bubble-style]").forEach((btn) => {
      const active = btn.dataset.bubbleStyle === t.bubbleStyle;
      btn.className = active ? "gc-btn-primary" : "gc-btn-secondary";
    });
  }

  function buildThemeStudioControls() {
    els.modeSwitch?.querySelectorAll("[data-theme-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const nextMode = btn.dataset.themeMode === "light" ? "light" : "dark";
        applyUiTheme({ ...state.activeTheme, mode: nextMode }, true);
        showToast(nextMode === "light" ? "Switched to Light Mode" : "Switched to Dark Mode");
      });
    });

    if (els.themePresetsEl) {
      els.themePresetsEl.innerHTML = "";
      THEME_PRESETS.forEach((p) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gc-preset-btn";
        btn.dataset.presetId = p.id;
        btn.innerHTML = `<span class="gc-preset-swatch" style="background:${escapeHtml(p.accent)}"></span><span>${escapeHtml(p.label)}</span>`;
        btn.addEventListener("click", () => {
          applyUiTheme(
            {
              ...state.activeTheme,
              preset: p.id,
              accentColor: p.accent,
            },
            true,
          );
        });
        els.themePresetsEl.appendChild(btn);
      });
    }

    if (els.wallpaperGrid) {
      els.wallpaperGrid.innerHTML = "";
      WALLPAPERS.forEach((wp) => {
        const tile = document.createElement("button");
        tile.type = "button";
        tile.className = "gc-wallpaper-tile";
        tile.dataset.wallpaperUrl = wp.url;
        if (wp.url !== "none") {
          const img = document.createElement("img");
          img.src = safeUrl(wp.url);
          img.alt = wp.label;
          img.loading = "lazy";
          tile.appendChild(img);
        }
        const label = document.createElement("span");
        label.textContent = wp.label;
        tile.appendChild(label);
        tile.addEventListener("click", () => {
          applyUiTheme({ ...state.activeTheme, wallpaper: wp.url }, true);
          showToast(`Wallpaper: ${wp.label}`);
        });
        els.wallpaperGrid.appendChild(tile);
      });
    }

    els.wallpaperOpacity?.addEventListener("input", () => {
      applyUiTheme(
        {
          ...state.activeTheme,
          wallpaperOpacity: Number(els.wallpaperOpacity.value),
        },
        true,
      );
    });

    els.accentPicker?.addEventListener("input", () => {
      applyUiTheme({ ...state.activeTheme, accentColor: els.accentPicker.value }, true);
    });

    els.bubbleStylesWrap?.querySelectorAll("[data-bubble-style]").forEach((btn) => {
      btn.addEventListener("click", () => {
        applyUiTheme(
          {
            ...state.activeTheme,
            bubbleStyle: btn.dataset.bubbleStyle,
          },
          true,
        );
      });
    });

    els.saveThemeLocalBtn?.addEventListener("click", () => {
      try {
        localStorage.setItem(LOCAL_THEME_KEY, JSON.stringify(state.activeTheme));
        showToast("Theme saved for your device");
      } catch {
        showToast("Could not save theme locally");
      }
    });

    els.saveThemeGroupBtn?.addEventListener("click", async () => {
      await persistThemeToServer();
    });

    els.uploadWallpaperBtn?.addEventListener("click", () => {
      els.wallpaperFileInput?.click();
    });

    els.wallpaperFileInput?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;
      const canSaveGlobal = !state.group?.settings?.onlyAdminsCanEditInfo || state.group?.isAdmin;
      if (canSaveGlobal) {
        await persistThemeToServer(file);
        return;
      }
      // Fallback for non-admins: upload via /upload-image and save for device only
      try {
        const fd = new FormData();
        fd.append("image", file);
        const res = await fetch("/upload-image", { method: "POST", body: fd });
        const data = await res.json();
        if (res.ok && data.success && data.url) {
          applyUiTheme({ ...state.activeTheme, wallpaper: data.url }, true);
          showToast("Custom wallpaper applied on your device");
        } else {
          showToast(data.message || "Could not upload wallpaper");
        }
      } catch {
        showToast("Wallpaper upload failed");
      }
    });

    syncThemeStudioControls();
  }

  async function persistThemeToServer(wallpaperFile = null) {
    try {
      let res;
      if (wallpaperFile) {
        const fd = new FormData();
        fd.append("wallpaperFile", wallpaperFile);
        fd.append("mode", state.activeTheme.mode || "dark");
        fd.append("preset", state.activeTheme.preset || "midnight-aurora");
        fd.append("wallpaperOpacity", String(state.activeTheme.wallpaperOpacity ?? 0.35));
        fd.append("bubbleStyle", state.activeTheme.bubbleStyle || "asymmetric");
        fd.append("accentColor", state.activeTheme.accentColor || "#00bfff");
        res = await fetch(`/api/groups/${groupId}/theme`, {
          method: "PATCH",
          body: fd,
        });
      } else {
        res = await fetch(`/api/groups/${groupId}/theme`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(state.activeTheme),
        });
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Only admins can push group-wide themes right now");
        return;
      }
      try {
        localStorage.removeItem(LOCAL_THEME_KEY);
      } catch {
        // ignore
      }
      applyUiTheme(data.uiTheme);
      showToast("Group chat theme updated for everyone");
    } catch {
      showToast("Failed to update group theme");
    }
  }

  /* ── Header, Composer Permissions & Contact-Card Hub ────────── */
  function renderGroupChrome() {
    const g = state.group;
    if (!g) return;

    if (els.headerName) els.headerName.textContent = g.name || "Group";
    if (els.headerAvatar) {
      const iconUrl = safeUrl(g.icon, "/Assets/groupChats.jpg");
      if (window.MMUNChatCache) {
        window.MMUNChatCache.hydrateImageEl(els.headerAvatar, iconUrl, "/Assets/groupChats.jpg");
      } else {
        els.headerAvatar.src = iconUrl;
      }
      const hasStatus = Boolean(g.hasActiveStatus);
      els.headerAvatar.classList.toggle("has-active-status", hasStatus);
      els.headerAvatar.classList.toggle("has-unviewed-status", hasStatus && Boolean(g.hasUnviewedStatus));
      els.headerAvatar.classList.toggle("has-viewed-status", hasStatus && !g.hasUnviewedStatus);
      els.headerAvatar.title = hasStatus
        ? g.hasUnviewedStatus
          ? "View new group status"
          : "View group status"
        : "Group info & members";
    }
    document.title = `${g.name || "Group"} — MMUN Group`;

    const onlineCount = state.onlineUsers.length;
    const totalCount = Array.isArray(g.members) ? g.members.length : 0;
    if (els.headerSub) {
      els.headerSub.innerHTML =
        onlineCount > 0
          ? `<span class="online-dot"></span>${onlineCount} online • ${totalCount} ${totalCount === 1 ? "member" : "members"}`
          : `${totalCount} ${totalCount === 1 ? "member" : "members"}`;
    }

    if (g.pinnedMessage && g.pinnedMessage.id) {
      els.pinnedStrip?.classList.remove("gc-hidden");
      if (els.pinnedPreview) els.pinnedPreview.textContent = g.pinnedMessage.preview || "Pinned message";
      els.unpinBtn?.classList.toggle("gc-hidden", !g.isAdmin);
    } else {
      els.pinnedStrip?.classList.add("gc-hidden");
    }

    const canSend = !g.settings?.onlyAdminsCanMessage || g.isAdmin;
    els.readonlyNotice?.classList.toggle("gc-hidden", canSend);
    els.composerRow?.classList.toggle("gc-hidden", !canSend);

    const canInvite = g.settings?.allowMemberInvites || g.isAdmin;
    els.toggleAddMemberBtn?.classList.toggle("gc-hidden", !canInvite);
    els.postGroupStatusBtn?.classList.toggle("gc-hidden", !g.isAdmin);

    const canSaveGlobalTheme = !g.settings?.onlyAdminsCanEditInfo || g.isAdmin;
    els.saveThemeGroupBtn?.classList.toggle("gc-hidden", !canSaveGlobalTheme);

    els.adminPermsCard?.classList.toggle("gc-hidden", !g.isAdmin);
    els.deleteGroupBtn?.classList.toggle("gc-hidden", !g.isOwner);

    const canEditInfo = !g.settings?.onlyAdminsCanEditInfo || g.isAdmin;
    if (els.editName) els.editName.disabled = !canEditInfo;
    if (els.editDesc) els.editDesc.disabled = !canEditInfo;
    if (els.editIconFile) els.editIconFile.disabled = !canEditInfo;
    els.saveInfoBtn?.classList.toggle("gc-hidden", !canEditInfo);

    if (els.editName && document.activeElement !== els.editName) els.editName.value = g.name || "";
    if (els.editDesc && document.activeElement !== els.editDesc) els.editDesc.value = g.description || "";
    if (els.permOnlyAdminsMsg) els.permOnlyAdminsMsg.checked = Boolean(g.settings?.onlyAdminsCanMessage);
    if (els.permOnlyAdminsInfo) els.permOnlyAdminsInfo.checked = Boolean(g.settings?.onlyAdminsCanEditInfo);
    if (els.permAllowInvites) els.permAllowInvites.checked = Boolean(g.settings?.allowMemberInvites);

    renderMembersSection();
    renderMediaGallery();
  }

  function renderMembersSection() {
    const g = state.group;
    if (!g || !els.membersList) return;
    const onlineSet = new Set(state.onlineUsers.map((u) => u.username));
    const members = Array.isArray(g.members) ? g.members : [];
    if (els.membersHeading) els.membersHeading.textContent = `Members (${members.length})`;
    els.membersList.innerHTML = "";

    members.forEach((m) => {
      const card = document.createElement("div");
      card.className = "CONTACTS";

      const isSelf = m._id === currentUserId || m.username === currentUsername;
      const canModerateTarget =
        g.isAdmin &&
        !isSelf &&
        m.role !== "owner" &&
        (g.isOwner || m.role === "member");

      const avatarSrc = safeUrl(m.profileLink, "/Assets/media/defaultProfile.png");
      const statusText = m.slogan || (onlineSet.has(m.username) ? "Online now" : "Campus Member");
      const roleBadge =
        m.role === "owner"
          ? '<span class="CONTACTS-NOTE is-owner">Owner</span>'
          : m.role === "admin"
            ? '<span class="CONTACTS-NOTE">Admin</span>'
            : '<span class="CONTACTS-NOTE">Member</span>';
      const hasMemberStatus = Boolean(m.hasActiveStatus);
      const memberRingCls = hasMemberStatus
        ? m.hasUnviewedStatus
          ? " has-active-status has-unviewed-status"
          : " has-active-status has-viewed-status"
        : "";
      const isMutual = !isSelf && Boolean(m.isInterested);
      const msgChip = isMutual
        ? '<span class="gc-member-msg-chip"><span class="material-symbols-outlined mmun-svg-icon" style="font-size:11px;--mmun-icon:url(/Assets/navbutton-svgs/chat_bubble.svg)" data-icon="chat" aria-hidden="true"></span>Message</span>'
        : "";

      card.innerHTML = `
        <div class="CONTACTS-AVATAR-WRAP">
          <img class="CONTACTS-PROFILEPIC${memberRingCls}" src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(m.username)}" />
          ${onlineSet.has(m.username) ? '<span class="gc-online-dot"></span>' : ""}
        </div>
        <div class="CONTACTS-INFO">
          <div class="CONTACTS-TEXTS">
            <h3 class="CONTACTS-USERNAME">${escapeHtml(m.username)}${isSelf ? " (You)" : ""}${msgChip}</h3>
            <span class="CONTACTS-SLOGAN">${escapeHtml(statusText)}</span>
          </div>
          ${roleBadge}
        </div>
      `;

      const memberAvatarEl = card.querySelector(".CONTACTS-PROFILEPIC");
      if (memberAvatarEl && window.MMUNChatCache) {
        window.MMUNChatCache.hydrateImageEl(memberAvatarEl, avatarSrc, "/Assets/media/defaultProfile.png");
      }

      const actionBtn = document.createElement("button");
      actionBtn.type = "button";
      actionBtn.className = "chat-icon-btn gc-mini-btn";
      actionBtn.setAttribute("aria-label", `Options for ${m.username}`);
      actionBtn.innerHTML = '<span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/more_horiz.svg)" data-icon="more_horiz" aria-hidden="true"></span>';
      actionBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        openMemberActionPopover(m, canModerateTarget, actionBtn);
      });
      card.appendChild(actionBtn);

      // Smart interest-based routing: interested → DM chat, otherwise → profile
      card.title = isSelf
        ? "Open your profile"
        : isMutual
          ? `Message ${m.username}`
          : `View ${m.username}'s profile`;
      card.addEventListener("click", () => {
        if (isSelf) {
          openProfile(m.username);
          return;
        }
        if (m.isInterested) {
          window.location.href = `/chats?user=${encodeURIComponent(m.username)}`;
          return;
        }
        openProfile(m.username);
      });
      els.membersList.appendChild(card);
    });

    const banned = Array.isArray(g.bannedMembers) ? g.bannedMembers : [];
    if (g.isAdmin && banned.length > 0 && els.bannedCard && els.bannedList) {
      els.bannedCard.classList.remove("gc-hidden");
      els.bannedList.innerHTML = "";
      banned.forEach((b) => {
        const bCard = document.createElement("div");
        bCard.className = "CONTACTS";
        bCard.innerHTML = `
          <div class="CONTACTS-INFO">
            <div class="CONTACTS-TEXTS">
              <h3 class="CONTACTS-USERNAME mmun-profile-link" data-profile-user="${escapeHtml(b.username)}" style="cursor:pointer;">${escapeHtml(b.username)}</h3>
              <span class="CONTACTS-SLOGAN">${escapeHtml(b.reason || `Banned by ${b.bannedBy || "Admin"}`)}</span>
            </div>
          </div>
        `;
        const unbanBtn = document.createElement("button");
        unbanBtn.type = "button";
        unbanBtn.className = "gc-btn-secondary";
        unbanBtn.textContent = "Unban";
        unbanBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await postModeration(`/api/groups/${groupId}/members/${b.userId}/unban`, {
            readd: false,
          });
        });
        bCard.appendChild(unbanBtn);
        els.bannedList.appendChild(bCard);
      });
    } else {
      els.bannedCard?.classList.add("gc-hidden");
    }
  }

  function renderMediaGallery() {
    if (!els.mediaGrid || !els.mediaEmpty) return;
    const photos = state.messages.filter(
      (m) => m.type === "image" && !m.deletedForEveryone && safeUrl(m.text),
    );
    els.mediaGrid.innerHTML = "";
    els.mediaEmpty.classList.toggle("gc-hidden", photos.length > 0);
    photos
      .slice()
      .reverse()
      .forEach((m) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "gc-media-item";
        const img = document.createElement("img");
        const mediaUrl = safeUrl(m.text);
        img.src = window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(mediaUrl) : mediaUrl;
        img.alt = `Shared by ${m.username}`;
        img.loading = "lazy";
        if (window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(img, mediaUrl);
        btn.appendChild(img);
        btn.addEventListener("click", () => openLightbox(window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(mediaUrl) : mediaUrl));
        els.mediaGrid.appendChild(btn);
      });
  }

  async function refreshGroupDetails() {
    try {
      const res = await fetch(`/api/groups/${groupId}/details`);
      const data = await res.json();
      if (res.status === 403 || res.status === 404) {
        window.location.href = "/chats?tab=communities";
        return;
      }
      if (data.success && data.group) {
        state.group = data.group;
        let hasLocal = false;
        try {
          hasLocal = Boolean(localStorage.getItem(LOCAL_THEME_KEY));
        } catch {
          hasLocal = false;
        }
        if (!hasLocal && data.group.uiTheme) {
          applyUiTheme(data.group.uiTheme);
        }
        renderGroupChrome();
      }
    } catch {
      // ignore transient errors
    }
  }

  async function postModeration(url, body = {}) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || data.error || data.success === false) {
        showToast(data.error || "Action could not be completed");
        return false;
      }
      showToast(data.message || "Updated");
      await refreshGroupDetails();
      return true;
    } catch {
      showToast("Network error performing action");
      return false;
    }
  }

  /* ── Messages Rendering ─────────────────────────────────────── */
  function renderMessagesList(scrollBottom = false) {
    if (!els.messagesList) return;
    const msgs = state.messages;
    els.messagesList.innerHTML = "";
    if (els.emptyState) els.messagesList.appendChild(els.emptyState);

    if (!msgs.length) {
      els.emptyState?.classList.remove("gc-hidden");
      return;
    }
    els.emptyState?.classList.add("gc-hidden");

    let lastDateLabel = "";
    let prevSender = null;
    let prevTimeMs = 0;

    msgs.forEach((msg) => {
      const dateLabel = formatDateHeading(msg.time);
      if (dateLabel !== lastDateLabel) {
        const sep = document.createElement("div");
        sep.className = "gc-date-sep";
        sep.textContent = dateLabel;
        els.messagesList.appendChild(sep);
        lastDateLabel = dateLabel;
        prevSender = null;
      }

      if (msg.type === "system") {
        const sysEl = document.createElement("div");
        sysEl.className = "gc-system-msg";
        sysEl.dataset.messageId = msg._id;
        sysEl.textContent = msg.text;
        els.messagesList.appendChild(sysEl);
        prevSender = null;
        return;
      }

      const timeMs = new Date(msg.time).getTime();
      const isGrouped =
        prevSender === msg.username && timeMs - prevTimeMs < 5 * 60 * 1000;
      prevSender = msg.username;
      prevTimeMs = timeMs;

      const isSent = msg.username === currentUsername;
      const row = document.createElement("div");
      row.className = `gc-msg-row ${isSent ? "is-sent" : "is-received"} ${isGrouped ? "is-grouped" : ""}`;
      row.dataset.messageId = msg._id;

      if (!isSent) {
        if (!isGrouped) {
          const av = document.createElement("img");
          av.className = "gc-msg-avatar";
          const senderAvUrl = safeUrl(msg.senderAvatar, "/Assets/media/defaultProfile.png");
          av.src = window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(senderAvUrl) : senderAvUrl;
          av.alt = msg.username;
          if (window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(av, senderAvUrl, "/Assets/media/defaultProfile.png");
          av.addEventListener("click", () => openProfile(msg.username));
          row.appendChild(av);
        } else {
          const spacer = document.createElement("div");
          spacer.className = "gc-msg-avatar-spacer";
          row.appendChild(spacer);
        }
      }

      const col = document.createElement("div");
      col.className = "gc-msg-col";

      const bubbleWrap = document.createElement("div");
      bubbleWrap.className = "gc-bubble-wrap";

      const bubble = document.createElement("div");
      bubble.className = `${isSent ? "SENDER-TEXT" : "RECEPIENT-TEXT"} gc-bubble`;

      if (!isSent && !isGrouped) {
        const senderRow = document.createElement("div");
        senderRow.className = "gc-sender-row";
        const nameBtn = document.createElement("button");
        nameBtn.type = "button";
        nameBtn.className = "gc-sender-name";
        nameBtn.textContent = msg.username;
        nameBtn.addEventListener("click", () => openProfile(msg.username));
        senderRow.appendChild(nameBtn);

        const role = getRoleForUser(msg.username);
        if (role === "owner" || role === "admin") {
          const roleTag = document.createElement("span");
          roleTag.className = "gc-sender-role";
          roleTag.textContent = role;
          senderRow.appendChild(roleTag);
        }
        bubble.appendChild(senderRow);
      }

      if (msg.replyTo && msg.replyToUsername && !msg.deletedForEveryone) {
        const quoteBtn = document.createElement("button");
        quoteBtn.type = "button";
        quoteBtn.className = "gc-quote-block";
        quoteBtn.innerHTML = `<div class="gc-quote-author">${escapeHtml(msg.replyToUsername)}</div>`;
        const isQuotedImg =
          msg.replyToType === "image" ||
          /^https?:\/\/.*\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(
            String(msg.replyToPreview || ""),
          );
        if (isQuotedImg && safeUrl(msg.replyToPreview)) {
          const thumb = document.createElement("img");
          thumb.className = "gc-quote-thumb";
          thumb.src = safeUrl(msg.replyToPreview);
          thumb.alt = "Quoted photo";
          quoteBtn.appendChild(thumb);
        } else {
          const qText = document.createElement("div");
          qText.className = "gc-quote-text";
          qText.textContent = msg.replyToPreview || "Message";
          quoteBtn.appendChild(qText);
        }
        quoteBtn.addEventListener("click", () => jumpToMessage(msg.replyTo));
        bubble.appendChild(quoteBtn);
      }

      if (msg.deletedForEveryone) {
        const delDiv = document.createElement("div");
        delDiv.className = "gc-msg-deleted";
        delDiv.textContent = "This message was deleted";
        bubble.appendChild(delDiv);
      } else if (msg.type === "image" && safeUrl(msg.text)) {
        const img = document.createElement("img");
        const imgUrl = safeUrl(msg.text);
        img.className = "gc-msg-image";
        img.src = window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(imgUrl) : imgUrl;
        img.alt = `Photo from ${msg.username}`;
        img.loading = "lazy";
        if (window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(img, imgUrl);
        img.addEventListener("click", () => openLightbox(window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(imgUrl) : imgUrl));
        bubble.appendChild(img);
      } else {
        const textDiv = document.createElement("div");
        textDiv.className = "gc-msg-text";
        textDiv.innerHTML = linkifySafeText(msg.text || "");
        bubble.appendChild(textDiv);
      }

      const footer = document.createElement("div");
      footer.className = "gc-msg-footer";
      if (msg.edited && !msg.deletedForEveryone) {
        const editedSpan = document.createElement("span");
        editedSpan.className = "gc-edited-tag";
        editedSpan.textContent = "edited";
        footer.appendChild(editedSpan);
      }
      const timeSpan = document.createElement("span");
      timeSpan.className = "TIME";
      timeSpan.textContent = formatClockTime(msg.time);
      footer.appendChild(timeSpan);

      if (isSent && !msg.deletedForEveryone) {
        const readersCount = Array.isArray(msg.readBy)
          ? msg.readBy.filter((u) => u !== currentUsername).length
          : 0;
        const readIcon = document.createElement("span");
        readIcon.className = "material-symbols-outlined gc-read-icon";
        readIcon.textContent = readersCount > 0 ? "done_all" : "done";
        readIcon.title =
          readersCount > 0 ? `Seen by ${readersCount}` : "Delivered to group";
        footer.appendChild(readIcon);
      }
      bubble.appendChild(footer);

      bubbleWrap.appendChild(bubble);

      if (!msg.deletedForEveryone) {
        const moreBtn = document.createElement("button");
        moreBtn.type = "button";
        moreBtn.className = "gc-msg-more-btn";
        moreBtn.setAttribute("aria-label", "Message options");
        moreBtn.innerHTML = '<span class="material-symbols-outlined mmun-svg-icon" style="font-size:18px;--mmun-icon:url(/Assets/navbutton-svgs/more_horiz.svg)" data-icon="more_horiz" aria-hidden="true"></span>';
        moreBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          openMessageActionPopover(msg, moreBtn);
        });
        bubbleWrap.appendChild(moreBtn);
      }

      col.appendChild(bubbleWrap);

      if (Array.isArray(msg.reactions) && msg.reactions.length > 0 && !msg.deletedForEveryone) {
        const reactBar = document.createElement("div");
        reactBar.className = "gc-reactions-bar";
        msg.reactions.forEach((r) => {
          if (!r?.emoji || !Array.isArray(r.users) || r.users.length === 0) return;
          const rBtn = document.createElement("button");
          rBtn.type = "button";
          rBtn.className = `gc-reaction-btn ${r.users.includes(currentUsername) ? "is-mine" : ""}`;
          rBtn.title = r.users.join(", ");
          rBtn.textContent = `${r.emoji} ${r.users.length}`;
          rBtn.addEventListener("click", () => {
            socket.emit("group:react-message", {
              groupId,
              messageId: msg._id,
              emoji: r.emoji,
            });
          });
          reactBar.appendChild(rBtn);
        });
        col.appendChild(reactBar);
      }

      row.appendChild(col);
      attachSwipeToReply(row, bubble, msg);
      els.messagesList.appendChild(row);
    });

    if (scrollBottom) scrollToBottom(false);
    markVisibleMessagesRead();
  }

  function linkifySafeText(raw) {
    const escaped = escapeHtml(raw);
    return escaped.replace(/(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+)/gi, (match) => {
      const full = match.startsWith("www.") ? `https://${match}` : match;
      return `<a href="${escapeHtml(full)}" target="_blank" rel="noopener noreferrer">${match}</a>`;
    });
  }

  function attachSwipeToReply(row, bubble, msg) {
    if (msg.deletedForEveryone || msg.type === "system") return;
    let startX = 0;
    let swiping = false;
    row.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches.length !== 1) return;
        startX = e.touches[0].clientX;
        swiping = true;
      },
      { passive: true },
    );
    row.addEventListener(
      "touchmove",
      (e) => {
        if (!swiping || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - startX;
        if (dx > 8) bubble.style.transform = `translateX(${Math.min(dx, 74)}px)`;
      },
      { passive: true },
    );
    row.addEventListener("touchend", (e) => {
      if (!swiping) return;
      swiping = false;
      const dx = (e.changedTouches?.[0]?.clientX || startX) - startX;
      bubble.style.transform = "";
      if (dx > 55) setReplyTarget(msg);
    });
  }

  function jumpToMessage(messageId) {
    const target = els.messagesList?.querySelector(`[data-message-id="${messageId}"]`);
    if (!target) {
      showToast("Original message is outside loaded history");
      return;
    }
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("is-highlighted");
    setTimeout(() => target.classList.remove("is-highlighted"), 1800);
  }

  function scrollToBottom(smooth = true) {
    if (!els.messagesScroll) return;
    els.messagesScroll.scrollTo({
      top: els.messagesScroll.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
  }

  function isNearBottom() {
    if (!els.messagesScroll) return true;
    const dist =
      els.messagesScroll.scrollHeight -
      els.messagesScroll.scrollTop -
      els.messagesScroll.clientHeight;
    return dist < 140;
  }

  function markVisibleMessagesRead(markAll = false) {
    if (document.visibilityState !== "visible") return;
    if (markAll) {
      socket.emit("group:mark-read", { groupId, markAll: true });
      return;
    }
    const unreadIds = state.messages
      .filter(
        (m) =>
          m._id &&
          m.username !== currentUsername &&
          !m.deletedForEveryone &&
          (!Array.isArray(m.readBy) || !m.readBy.includes(currentUsername)),
      )
      .map((m) => m._id)
      .slice(-60);
    if (unreadIds.length > 0) {
      socket.emit("group:mark-read", { groupId, messageIds: unreadIds });
    }
  }

  /* ── Popovers ────────────────────────────────────────────────── */
  function positionPopover(anchorEl) {
    const rect = anchorEl.getBoundingClientRect();
    const pop = els.actionPopover;
    if (!pop) return;
    pop.classList.remove("gc-hidden");
    const popW = pop.offsetWidth || 220;
    const popH = pop.offsetHeight || 220;
    const left = Math.min(Math.max(12, rect.left - popW + 32), window.innerWidth - popW - 12);
    const top =
      rect.bottom + popH + 12 < window.innerHeight
        ? rect.bottom + 6
        : Math.max(12, rect.top - popH - 6);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }

  function closeActionPopover() {
    els.actionPopover?.classList.add("gc-hidden");
    state.activeMenuMessageId = null;
  }

  function openMessageActionPopover(msg, anchorEl) {
    const pop = els.actionPopover;
    if (!pop) return;
    pop.innerHTML = "";
    state.activeMenuMessageId = msg._id;

    const reactRow = document.createElement("div");
    reactRow.className = "gc-quick-reacts";
    QUICK_EMOJIS.forEach((em) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gc-quick-react-btn";
      btn.textContent = em;
      btn.addEventListener("click", () => {
        socket.emit("group:react-message", { groupId, messageId: msg._id, emoji: em });
        closeActionPopover();
      });
      reactRow.appendChild(btn);
    });
    pop.appendChild(reactRow);

    const addOption = (icon, label, onClick, isDanger = false) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `gc-menu-item ${isDanger ? "is-danger" : ""}`;
      btn.innerHTML = `<span class="material-symbols-outlined">${icon}</span><span>${escapeHtml(label)}</span>`;
      btn.addEventListener("click", () => {
        closeActionPopover();
        onClick();
      });
      pop.appendChild(btn);
    };

    addOption("reply", "Reply", () => setReplyTarget(msg));

    if (msg.type === "text" && msg.text) {
      addOption("content_copy", "Copy Text", async () => {
        try {
          await navigator.clipboard.writeText(msg.text);
          showToast("Copied to clipboard");
        } catch {
          showToast("Copy unavailable");
        }
      });
    }

    if (msg.username === currentUsername && msg.type === "text") {
      addOption("edit", "Edit Message", () => setEditTarget(msg));
    }

    if (state.group?.isAdmin) {
      const isCurrentlyPinned = state.group.pinnedMessage?.id === msg._id;
      addOption(
        "push_pin",
        isCurrentlyPinned ? "Unpin Message" : "Pin Message",
        async () => {
          await postModeration(`/api/groups/${groupId}/pin`, {
            messageId: isCurrentlyPinned ? null : msg._id,
          });
        },
      );
    }

    if (msg.username === currentUsername || state.group?.isAdmin) {
      addOption(
        "delete",
        "Delete for Everyone",
        () => {
          socket.emit("group:delete-message", { groupId, messageId: msg._id }, (ack) => {
            if (ack && !ack.ok) showToast(ack.error || "Could not delete");
          });
        },
        true,
      );
    }

    positionPopover(anchorEl);
  }

  function openMemberActionPopover(member, canModerate, anchorEl) {
    const pop = els.actionPopover;
    if (!pop) return;
    pop.innerHTML = "";

    const addOption = (icon, label, onClick, isDanger = false) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `gc-menu-item ${isDanger ? "is-danger" : ""}`;
      btn.innerHTML = `<span class="material-symbols-outlined">${icon}</span><span>${escapeHtml(label)}</span>`;
      btn.addEventListener("click", () => {
        closeActionPopover();
        onClick();
      });
      pop.appendChild(btn);
    };

    addOption("person", `View ${member.username}'s Profile`, () => {
      openProfile(member.username);
    });

    if (member.username !== currentUsername) {
      addOption("chat", `Direct Message ${member.username}`, () => {
        window.location.href = `/chats?user=${encodeURIComponent(member.username)}`;
      });
    }

    if (canModerate) {
      const roleActionLabel =
        member.role === "admin" ? "Dismiss Admin Role" : "Make Group Admin";
      if (state.group.isOwner || member.role !== "admin") {
        addOption("admin_panel_settings", roleActionLabel, async () => {
          await postModeration(`/api/groups/${groupId}/members/${member._id}/role`);
        });
      }

      addOption(
        "person_remove",
        `Remove ${member.username}`,
        async () => {
          await postModeration(`/api/groups/${groupId}/members/${member._id}/remove`);
        },
        true,
      );

      addOption(
        "block",
        `Ban ${member.username}`,
        () => {
          state.banTargetMember = member;
          if (els.banTargetName) els.banTargetName.textContent = member.username;
          if (els.banReasonInput) els.banReasonInput.value = "";
          els.banModal?.classList.remove("gc-hidden");
        },
        true,
      );
    }

    positionPopover(anchorEl);
  }

  /* ── Composer ────────────────────────────────────────────────── */
  function setReplyTarget(msg) {
    state.editingMessage = null;
    state.replyTo = msg;
    if (els.composerContextTitle) els.composerContextTitle.textContent = `Replying to ${msg.username}`;
    if (msg.type === "image" && safeUrl(msg.text)) {
      if (els.composerThumb) els.composerThumb.src = safeUrl(msg.text);
      els.composerThumb?.classList.remove("gc-hidden");
      if (els.composerContextText) els.composerContextText.textContent = "Photo";
    } else {
      els.composerThumb?.classList.add("gc-hidden");
      if (els.composerContextText) els.composerContextText.textContent = String(msg.text || "").slice(0, 120);
    }
    els.composerContext?.classList.remove("gc-hidden");
    els.messageInput?.focus();
  }

  function setEditTarget(msg) {
    state.replyTo = null;
    state.editingMessage = msg;
    els.composerThumb?.classList.add("gc-hidden");
    if (els.composerContextTitle) els.composerContextTitle.textContent = "Editing message";
    if (els.composerContextText) els.composerContextText.textContent = String(msg.text || "").slice(0, 120);
    els.composerContext?.classList.remove("gc-hidden");
    if (els.messageInput) {
      els.messageInput.value = msg.text || "";
      autoSizeTextarea();
      els.messageInput.focus();
    }
  }

  function clearComposerContext() {
    state.replyTo = null;
    state.editingMessage = null;
    els.composerContext?.classList.add("gc-hidden");
    els.composerThumb?.classList.add("gc-hidden");
  }

  function autoSizeTextarea() {
    if (!els.messageInput) return;
    els.messageInput.style.height = "auto";
    els.messageInput.style.height = `${Math.min(els.messageInput.scrollHeight, 112)}px`;
  }

  let typingStopTimer = null;
  let isCurrentlyTyping = false;
  function emitTypingPulse() {
    if (!isCurrentlyTyping) {
      isCurrentlyTyping = true;
      socket.emit("group:typing", { groupId, isTyping: true });
    }
    clearTimeout(typingStopTimer);
    typingStopTimer = setTimeout(() => {
      isCurrentlyTyping = false;
      socket.emit("group:typing", { groupId, isTyping: false });
    }, 1800);
  }

  function sendComposerMessage() {
    if (!els.messageInput) return;
    const text = els.messageInput.value.trim();
    if (!text) return;

    if (state.editingMessage) {
      const msgId = state.editingMessage._id;
      socket.emit("group:edit-message", { groupId, messageId: msgId, text }, (ack) => {
        if (ack && !ack.ok) showToast(ack.error || "Failed to edit message");
      });
      els.messageInput.value = "";
      autoSizeTextarea();
      clearComposerContext();
      return;
    }

    socket.emit(
      "group-message",
      {
        groupId,
        text,
        type: "text",
        replyTo: state.replyTo?._id || null,
      },
      (ack) => {
        if (ack && !ack.ok) {
          showToast(ack.error || "Could not send message");
        }
      },
    );

    els.messageInput.value = "";
    autoSizeTextarea();
    clearComposerContext();
    if (isCurrentlyTyping) {
      isCurrentlyTyping = false;
      clearTimeout(typingStopTimer);
      socket.emit("group:typing", { groupId, isTyping: false });
    }
  }

  /* ── Message Search ──────────────────────────────────────────── */
  function updateMessageSearch() {
    if (!els.searchInput || !els.messagesList || !els.searchCount) return;
    const query = els.searchInput.value.trim().toLowerCase();
    els.messagesList
      .querySelectorAll(".is-highlighted")
      .forEach((el) => el.classList.remove("is-highlighted"));
    if (!query) {
      state.searchMatches = [];
      state.searchIndex = -1;
      els.searchCount.textContent = "0 / 0";
      return;
    }
    state.searchMatches = state.messages
      .filter(
        (m) =>
          m.type === "text" &&
          !m.deletedForEveryone &&
          (String(m.text || "").toLowerCase().includes(query) ||
            String(m.username || "").toLowerCase().includes(query)),
      )
      .map((m) => m._id);

    if (state.searchMatches.length === 0) {
      state.searchIndex = -1;
      els.searchCount.textContent = "0 / 0";
      return;
    }
    state.searchIndex = state.searchMatches.length - 1;
    focusSearchMatch();
  }

  function focusSearchMatch() {
    if (!state.searchMatches.length || state.searchIndex < 0) return;
    const id = state.searchMatches[state.searchIndex];
    if (els.searchCount) {
      els.searchCount.textContent = `${state.searchIndex + 1} / ${state.searchMatches.length}`;
    }
    jumpToMessage(id);
  }

  /* ── Multi-Participant WebRTC Group Calls ────────────────────── */
  const callSession = {
    active: false,
    minimized: false,
    callType: "voice",
    localStream: null,
    micMuted: false,
    camOff: false,
    peers: new Map(),
    timerInterval: null,
    startedAt: 0,
  };

  async function acquireCallMedia(callType) {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast("Voice & video calls require HTTPS or a supported browser");
      return null;
    }
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: callType === "video" ? { facingMode: "user" } : false,
      });
    } catch {
      if (callType === "video") {
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: false,
          });
          showToast("Camera unavailable — joined with microphone");
          return audioOnly;
        } catch {
          showToast("Microphone permission denied");
          return null;
        }
      }
      showToast("Microphone permission denied");
      return null;
    }
  }

  function createOrGetPeerConnection(remoteSocketId, remoteMeta = {}) {
    let peerEntry = callSession.peers.get(remoteSocketId);
    if (peerEntry?.pc) return peerEntry;

    const pc = new RTCPeerConnection(ICE_CONFIG);
    peerEntry = {
      socketId: remoteSocketId,
      username: remoteMeta.username || "Member",
      avatar: remoteMeta.avatar || "/Assets/media/defaultProfile.png",
      micMuted: Boolean(remoteMeta.micMuted),
      camOff: Boolean(remoteMeta.camOff),
      stream: new MediaStream(),
      pc,
      candidateQueue: [],
    };

    if (callSession.localStream) {
      callSession.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, callSession.localStream);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        socket.emit("group-call:signal", {
          groupId,
          targetSocketId: remoteSocketId,
          candidate: e.candidate,
        });
      }
    };

    pc.ontrack = (e) => {
      if (e.streams && e.streams[0]) {
        peerEntry.stream = e.streams[0];
      } else if (e.track) {
        peerEntry.stream.addTrack(e.track);
      }
      renderCallGrid();
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") pc.restartIce?.();
    };

    callSession.peers.set(remoteSocketId, peerEntry);
    renderCallGrid();
    return peerEntry;
  }

  async function startOrJoinGroupCall(mode, isJoin = false) {
    if (callSession.active) {
      callSession.minimized = false;
      els.callOverlay?.classList.remove("is-minimized");
      return;
    }

    const stream = await acquireCallMedia(mode);
    if (!stream) return;

    callSession.active = true;
    callSession.minimized = false;
    callSession.callType = mode;
    callSession.localStream = stream;
    callSession.micMuted = false;
    callSession.camOff = stream.getVideoTracks().length === 0;
    callSession.startedAt = Date.now();

    els.callOverlay?.classList.remove("gc-hidden", "is-minimized");
    updateCallControlButtons();
    renderCallGrid();
    startCallTimer();

    const eventName = isJoin ? "group-call:join" : "group-call:start";
    socket.emit(eventName, { groupId, callType: mode }, (ack) => {
      if (ack && !ack.ok) {
        showToast(ack.error || "Could not connect to group call");
        leaveGroupCall();
      }
    });
  }

  function leaveGroupCall() {
    if (callSession.active) {
      socket.emit("group-call:leave", { groupId });
    }
    callSession.active = false;
    callSession.minimized = false;
    clearInterval(callSession.timerInterval);
    callSession.timerInterval = null;

    if (callSession.localStream) {
      callSession.localStream.getTracks().forEach((t) => t.stop());
      callSession.localStream = null;
    }
    callSession.peers.forEach((p) => {
      try { p.pc.close(); } catch {}
    });
    callSession.peers.clear();
    els.callOverlay?.classList.add("gc-hidden");
    if (els.callGrid) els.callGrid.innerHTML = "";
  }

  function startCallTimer() {
    clearInterval(callSession.timerInterval);
    const update = () => {
      const secs = Math.max(0, Math.floor((Date.now() - callSession.startedAt) / 1000));
      const mm = String(Math.floor(secs / 60)).padStart(2, "0");
      const ss = String(secs % 60).padStart(2, "0");
      const count = callSession.peers.size + 1;
      if (els.callStatus) {
        els.callStatus.textContent = `${callSession.callType === "video" ? "Video" : "Voice"} • ${count} in call • ${mm}:${ss}`;
      }
    };
    update();
    callSession.timerInterval = setInterval(update, 1000);
  }

  function updateCallControlButtons() {
    if (els.callMicBtn) {
      els.callMicBtn.classList.toggle("is-off", callSession.micMuted);
      els.callMicBtn.innerHTML = `<span class="material-symbols-outlined">${callSession.micMuted ? "mic_off" : "mic"}</span>`;
    }
    if (els.callCamBtn) {
      els.callCamBtn.classList.toggle("is-off", callSession.camOff);
      els.callCamBtn.innerHTML = `<span class="material-symbols-outlined">${callSession.camOff ? "videocam_off" : "videocam"}</span>`;
    }
  }

  function renderCallGrid() {
    if (!callSession.active || !els.callGrid) return;
    els.callGrid.innerHTML = "";

    const buildTile = ({ name, avatar, stream, isSelf, micMuted, camOff }) => {
      const tile = document.createElement("div");
      tile.className = "gc-call-tile";
      const hasVideo =
        stream &&
        stream.getVideoTracks().some((t) => t.readyState === "live" && t.enabled) &&
        !camOff;

      if (hasVideo) {
        const video = document.createElement("video");
        video.autoplay = true;
        video.playsInline = true;
        video.muted = Boolean(isSelf);
        video.srcObject = stream;
        tile.appendChild(video);
      } else {
        const img = document.createElement("img");
        img.className = "gc-call-tile-avatar";
        img.src = safeUrl(avatar, "/Assets/media/defaultProfile.png");
        img.alt = name;
        tile.appendChild(img);

        if (!isSelf && stream) {
          const audio = document.createElement("audio");
          audio.autoplay = true;
          audio.srcObject = stream;
          tile.appendChild(audio);
        }
      }

      const label = document.createElement("div");
      label.className = "gc-call-tile-label";
      label.innerHTML = `${escapeHtml(isSelf ? `${name} (You)` : name)}${micMuted ? ' <span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;color:#fb7185;--mmun-icon:url(/Assets/navbutton-svgs/mic.svg)" data-icon="mic_off" aria-hidden="true"></span>' : ""}`;
      tile.appendChild(label);
      return tile;
    };

    els.callGrid.appendChild(
      buildTile({
        name: currentUsername,
        avatar: currentUserAvatar,
        stream: callSession.localStream,
        isSelf: true,
        micMuted: callSession.micMuted,
        camOff: callSession.camOff,
      }),
    );

    callSession.peers.forEach((p) => {
      els.callGrid.appendChild(
        buildTile({
          name: p.username,
          avatar: p.avatar,
          stream: p.stream,
          isSelf: false,
          micMuted: p.micMuted,
          camOff: p.camOff,
        }),
      );
    });
  }

  function renderCallBanner(callState) {
    state.activeCallState = callState;
    if (!callState?.active || callSession.active) {
      els.callBanner?.classList.add("gc-hidden");
      return;
    }
    const count = Array.isArray(callState.participants) ? callState.participants.length : 1;
    if (els.callBannerText) {
      els.callBannerText.textContent = `${callState.startedBy || "Member"} started a ${callState.callType === "video" ? "video" : "voice"} call (${count} live)`;
    }
    if (els.callBannerJoin) {
      els.callBannerJoin.textContent =
        callState.callType === "video" ? "Join Video" : "Join Voice";
    }
    els.callBanner?.classList.remove("gc-hidden");
  }

  /* ── Socket.IO Real-Time Wiring + MRU Cache ───────────────── */
  const socket = io();
  window.__mmunSharedSocket = socket;
  socket.emit("join-room", groupId);

  function persistGroupCache() {
    if (!window.MMUNChatCache || !currentUsername) return;
    window.MMUNChatCache.saveThread(currentUsername, "group", groupId, {
      meta: {
        groupId,
        name: state.group?.name || "",
        icon: state.group?.icon || "",
      },
      messages: state.messages,
    });
  }

  (async () => {
    let cached = null;
    if (window.MMUNChatCache && currentUsername) {
      try {
        cached = await window.MMUNChatCache.getThread(currentUsername, "group", groupId);
      } catch {}
    }
    if (cached && Array.isArray(cached.messages) && cached.messages.length > 0) {
      state.messages = cached.messages;
      renderMessagesList(true);
      renderMediaGallery();
      markVisibleMessagesRead(true);
      window.MMUNChatCache?.touchThread(currentUsername, "group", groupId);
      // Zero full refetch: only pull strictly newer messages since cached latestMsgId
      if (cached.latestMsgId) {
        socket.emit("get-group-messages", { groupId, afterId: cached.latestMsgId });
      }
      return;
    }
    socket.emit("get-group-messages", { groupId, limit: 120 });
  })();

  socket.on("group-messages", (messages) => {
    state.messages = Array.isArray(messages) ? messages : [];
    renderMessagesList(true);
    renderMediaGallery();
    persistGroupCache();
    markVisibleMessagesRead(true);
  });

  socket.on("group-messages-delta", ({ groupId: gId, messages } = {}) => {
    if (gId !== groupId || !Array.isArray(messages) || !messages.length) return;
    let added = 0;
    const existingIds = new Set(state.messages.map((m) => String(m._id || "")));
    messages.forEach((m) => {
      const id = String(m?._id || "");
      if (!id || !existingIds.has(id)) {
        state.messages.push(m);
        if (id) existingIds.add(id);
        added += 1;
      }
    });
    if (added > 0) {
      renderMessagesList(isNearBottom());
      renderMediaGallery();
      window.MMUNChatCache?.appendMessages(currentUsername, "group", groupId, messages);
      markVisibleMessagesRead(true);
    }
  });

  socket.on("group-message", (msg) => {
    if (!msg || msg.groupId !== groupId) return;
    if (state.messages.some((m) => m._id === msg._id)) return;
    const shouldStickBottom = isNearBottom() || msg.username === currentUsername;
    state.messages.push(msg);
    renderMessagesList(shouldStickBottom);
    if (msg.type === "image") renderMediaGallery();
    window.MMUNChatCache?.upsertMessage(currentUsername, "group", groupId, msg);
    if (msg.username !== currentUsername) markVisibleMessagesRead(false);
  });

  socket.on("group:message-edited", ({ groupId: gId, messageId, text, editedAt }) => {
    if (gId !== groupId) return;
    const msg = state.messages.find((m) => m._id === messageId);
    if (!msg) return;
    msg.text = text;
    msg.edited = true;
    msg.editedAt = editedAt;
    renderMessagesList(false);
    window.MMUNChatCache?.patchMessage(currentUsername, "group", groupId, messageId, (m) => ({
      ...m,
      text,
      edited: true,
      editedAt,
    }));
  });

  socket.on("group:message-deleted", ({ groupId: gId, messageId }) => {
    if (gId !== groupId) return;
    const msg = state.messages.find((m) => m._id === messageId);
    if (!msg) return;
    msg.deletedForEveryone = true;
    msg.text = "[Message deleted]";
    msg.reactions = [];
    renderMessagesList(false);
    renderMediaGallery();
    window.MMUNChatCache?.patchMessage(currentUsername, "group", groupId, messageId, (m) => ({
      ...m,
      deletedForEveryone: true,
      text: "[Message deleted]",
      reactions: [],
    }));
  });

  socket.on("group:message-reacted", ({ groupId: gId, messageId, reactions }) => {
    if (gId !== groupId) return;
    const msg = state.messages.find((m) => m._id === messageId);
    if (!msg) return;
    msg.reactions = Array.isArray(reactions) ? reactions : [];
    renderMessagesList(false);
    window.MMUNChatCache?.patchMessage(currentUsername, "group", groupId, messageId, (m) => ({
      ...m,
      reactions: msg.reactions,
    }));
  });

  socket.on("group:messages-read", ({ groupId: gId, username, messageIds, markAll }) => {
    if (gId !== groupId) return;
    const idSet = Array.isArray(messageIds) ? new Set(messageIds) : null;
    let updated = false;
    state.messages.forEach((m) => {
      if (markAll || (idSet && idSet.has(m._id))) {
        m.readBy = Array.isArray(m.readBy) ? m.readBy : [];
        if (!m.readBy.includes(username)) {
          m.readBy.push(username);
          updated = true;
        }
      }
    });
    if (updated) {
      renderMessagesList(false);
      persistGroupCache();
    }
  });

  socket.on("group:status-updated", ({ groupId: gId } = {}) => {
    if (gId && String(gId) !== String(groupId)) return;
    refreshGroupDetails();
    gcStatusLoaded = false;
  });

  socket.on("group:typing", ({ groupId: gId, username, isTyping }) => {
    if (gId !== groupId || !username || username === currentUsername || !els.typingBar) return;
    if (isTyping) state.typingUsers.add(username);
    else state.typingUsers.delete(username);

    const typers = Array.from(state.typingUsers);
    if (typers.length === 0) {
      els.typingBar.classList.add("gc-hidden");
      els.typingBar.textContent = "";
    } else {
      els.typingBar.classList.remove("gc-hidden");
      els.typingBar.textContent =
        typers.length === 1
          ? `${typers[0]} is typing...`
          : `${typers.slice(0, 2).join(", ")} are typing...`;
    }
  });

  socket.on("group:presence", ({ groupId: gId, online }) => {
    if (gId !== groupId) return;
    state.onlineUsers = Array.isArray(online) ? online : [];
    renderGroupChrome();
  });

  socket.on("group:updated", async ({ groupId: gId, uiTheme }) => {
    if (gId !== groupId) return;
    if (uiTheme) {
      let hasLocal = false;
      try {
        hasLocal = Boolean(localStorage.getItem(LOCAL_THEME_KEY));
      } catch {
        hasLocal = false;
      }
      if (!hasLocal) applyUiTheme(uiTheme);
    }
    await refreshGroupDetails();
  });

  socket.on("group:member-removed", ({ groupId: gId, userId, username, reason }) => {
    if (gId !== groupId) return;
    if (userId === currentUserId || username === currentUsername) {
      leaveGroupCall();
      showToast(
        reason === "banned"
          ? "You have been banned from this group"
          : "You were removed from this group",
      );
      setTimeout(() => {
        window.location.href = "/chats?tab=communities";
      }, 1100);
    } else {
      refreshGroupDetails();
    }
  });

  socket.on("group:deleted", ({ groupId: gId }) => {
    if (gId !== groupId) return;
    leaveGroupCall();
    showToast("This group was deleted by the owner");
    setTimeout(() => {
      window.location.href = "/chats?tab=communities";
    }, 1000);
  });

  socket.on("group-call:state", (callState) => {
    if (!callState || callState.groupId !== groupId) return;
    renderCallBanner(callState);
  });

  socket.on("group-call:existing-peers", async ({ groupId: gId, peers }) => {
    if (gId !== groupId || !callSession.active || !Array.isArray(peers)) return;
    for (const peer of peers) {
      const entry = createOrGetPeerConnection(peer.socketId, peer);
      try {
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        socket.emit("group-call:signal", {
          groupId,
          targetSocketId: peer.socketId,
          offer,
        });
      } catch (err) {
        console.warn("Failed creating offer for peer:", err);
      }
    }
  });

  socket.on("group-call:peer-joined", ({ groupId: gId, peer }) => {
    if (gId !== groupId || !callSession.active || !peer?.socketId) return;
    createOrGetPeerConnection(peer.socketId, peer);
  });

  socket.on(
    "group-call:signal",
    async ({ groupId: gId, fromSocketId, fromUsername, fromAvatar, offer, answer, candidate }) => {
      if (gId !== groupId || !callSession.active || !fromSocketId) return;
      const entry = createOrGetPeerConnection(fromSocketId, {
        username: fromUsername,
        avatar: fromAvatar,
      });

      try {
        if (offer) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(offer));
          while (entry.candidateQueue.length) {
            const c = entry.candidateQueue.shift();
            await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
          const ans = await entry.pc.createAnswer();
          await entry.pc.setLocalDescription(ans);
          socket.emit("group-call:signal", {
            groupId,
            targetSocketId: fromSocketId,
            answer: ans,
          });
        } else if (answer) {
          await entry.pc.setRemoteDescription(new RTCSessionDescription(answer));
          while (entry.candidateQueue.length) {
            const c = entry.candidateQueue.shift();
            await entry.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {});
          }
        } else if (candidate) {
          if (entry.pc.remoteDescription) {
            await entry.pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(() => {});
          } else {
            entry.candidateQueue.push(candidate);
          }
        }
      } catch (err) {
        console.warn("WebRTC signal error:", err);
      }
    },
  );

  socket.on("group-call:media-state", ({ groupId: gId, socketId, micMuted, camOff }) => {
    if (gId !== groupId || !callSession.active) return;
    const entry = callSession.peers.get(socketId);
    if (!entry) return;
    entry.micMuted = Boolean(micMuted);
    entry.camOff = Boolean(camOff);
    renderCallGrid();
  });

  socket.on("group-call:peer-left", ({ groupId: gId, socketId }) => {
    if (gId !== groupId) return;
    const entry = callSession.peers.get(socketId);
    if (entry) {
      try { entry.pc.close(); } catch {}
      callSession.peers.delete(socketId);
      renderCallGrid();
    }
  });

  socket.on("group-call:ended", ({ groupId: gId }) => {
    if (gId !== groupId) return;
    renderCallBanner({ groupId, active: false });
  });

  /* ── UI Event Bindings ───────────────────────────────────────── */
  function openHubDrawer(tabName = "members") {
    els.hubDrawer?.classList.remove("gc-hidden");
    switchHubTab(tabName);
  }

  function switchHubTab(tabName) {
    els.hubTabs.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.hubTab === tabName);
    });
    Object.entries(els.hubPanels).forEach(([key, panel]) => {
      panel?.classList.toggle("gc-hidden", key !== tabName);
    });
  }

  els.backBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    window.location.href = "/chats?tab=communities";
  });

  /* ── Group Statuses (Admin Composer + Viewer) ───────────────── */
  let gcGroupStories = [];
  let gcStatusIdx = 0;
  let gcStatusLoaded = false;
  let gcStatusTheme = "midnight-cyan";
  let gcStatusFile = null;
  let gcDeleteArmed = false;

  const statusModal = document.getElementById("gc-status-modal");
  const statusTextInput = document.getElementById("gc-status-text-input");
  const statusMediaInput = document.getElementById("gc-status-media-input");
  const statusMediaPreview = document.getElementById("gc-status-media-preview");
  const statusError = document.getElementById("gc-status-error");
  const statusCancelBtn = document.getElementById("gc-status-cancel-btn");
  const statusSubmitBtn = document.getElementById("gc-status-submit-btn");
  const statusViewerModal = document.getElementById("gc-status-viewer-modal");

  function formatGcRel(dateLike) {
    const ts = new Date(dateLike).getTime();
    if (Number.isNaN(ts)) return "Just now";
    const diff = Math.max(0, Date.now() - ts);
    const d = Math.floor(diff / 86400000);
    const h = Math.floor(diff / 3600000);
    const m = Math.floor(diff / 60000);
    if (d > 0) return d === 1 ? "Yesterday" : `${d}d ago`;
    if (h > 0) return `${h}h ago`;
    if (m > 0) return `${m}m ago`;
    return "Just now";
  }

  function openGroupStatusComposer() {
    gcStatusFile = null;
    if (statusTextInput) statusTextInput.value = "";
    if (statusMediaInput) statusMediaInput.value = "";
    if (statusMediaPreview) {
      statusMediaPreview.src = "";
      statusMediaPreview.classList.add("gc-hidden");
    }
    if (statusError) {
      statusError.textContent = "";
      statusError.classList.add("gc-hidden");
    }
    statusViewerModal?.classList.add("gc-hidden");
    statusModal?.classList.remove("gc-hidden");
    statusTextInput?.focus();
  }

  async function fetchGroupStories(force = false) {
    if (gcStatusLoaded && !force) return gcGroupStories;
    try {
      const res = await fetch("/api/statuses", { credentials: "include" });
      if (!res.ok) return gcGroupStories;
      const data = await res.json().catch(() => ({}));
      const matched = (Array.isArray(data.groupStatuses) ? data.groupStatuses : []).find(
        (gs) => String(gs.groupId || "") === String(groupId),
      );
      gcGroupStories = matched && Array.isArray(matched.stories) ? matched.stories : [];
      gcStatusLoaded = true;
      if (state.group) {
        state.group.hasActiveStatus = gcGroupStories.length > 0;
        state.group.hasUnviewedStatus = gcGroupStories.some((s) => !s.viewedByMe);
        renderGroupChrome();
      }
    } catch {}
    return gcGroupStories;
  }

  function renderGroupStatusViewer() {
    const story = gcGroupStories[gcStatusIdx];
    if (!story) {
      statusViewerModal?.classList.add("gc-hidden");
      return;
    }
    gcDeleteArmed = false;
    const barsEl = document.getElementById("gc-sv-bars");
    if (barsEl) {
      barsEl.innerHTML = gcGroupStories
        .map((_, i) => `<div class="gc-sv-bar ${i < gcStatusIdx ? "is-done" : i === gcStatusIdx ? "is-active" : ""}"></div>`)
        .join("");
    }
    const avEl = document.getElementById("gc-sv-avatar");
    if (avEl) avEl.src = safeUrl(state.group?.icon, "/Assets/groupChats.jpg");
    const titleEl = document.getElementById("gc-sv-title");
    if (titleEl) titleEl.textContent = state.group?.name || "Group";
    const timeEl = document.getElementById("gc-sv-time");
    if (timeEl) {
      timeEl.textContent = `${formatGcRel(story.createdAt)}${story.postedBy ? ` • by @${story.postedBy}` : ""}`;
    }
    const imgEl = document.getElementById("gc-sv-img");
    if (imgEl) {
      if (story.mediaUrl) {
        if (window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(imgEl, story.mediaUrl);
        else imgEl.src = story.mediaUrl;
        imgEl.classList.remove("gc-hidden");
      } else {
        imgEl.src = "";
        imgEl.classList.add("gc-hidden");
      }
    }
    const txtEl = document.getElementById("gc-sv-text");
    if (txtEl) {
      txtEl.textContent = String(story.text || "").trim();
      txtEl.classList.toggle("gc-hidden", !txtEl.textContent);
    }
    const delBtn = document.getElementById("gc-sv-delete-btn");
    delBtn?.classList.toggle("gc-hidden", !Boolean(story.canDelete || state.group?.isAdmin));
    const addBtn = document.getElementById("gc-sv-add-btn");
    addBtn?.classList.toggle("gc-hidden", !Boolean(state.group?.isAdmin));
    const viewsEl = document.getElementById("gc-sv-views");
    if (viewsEl) {
      const views = Number(story.viewCount || 0);
      viewsEl.textContent = state.group?.isAdmin ? `${views} view${views === 1 ? "" : "s"}` : "Group Status";
    }
    statusViewerModal?.classList.remove("gc-hidden");

    if (!story.isMine && !story.viewedByMe && story.id) {
      story.viewedByMe = true;
      if (state.group) {
        state.group.hasUnviewedStatus = gcGroupStories.some((s) => !s.viewedByMe);
        renderGroupChrome();
      }
      fetch(`/api/statuses/${encodeURIComponent(story.id)}/view`, {
        method: "POST",
        credentials: "include",
      }).catch(() => {});
    }
  }

  async function openGroupStatusViewer() {
    const stories = await fetchGroupStories(true);
    if (!stories.length) {
      openHubDrawer("members");
      return;
    }
    const firstUnviewed = stories.findIndex((s) => !s.viewedByMe);
    gcStatusIdx = firstUnviewed >= 0 ? firstUnviewed : 0;
    renderGroupStatusViewer();
  }

  els.postGroupStatusBtn?.addEventListener("click", openGroupStatusComposer);
  document.getElementById("gc-sv-add-btn")?.addEventListener("click", openGroupStatusComposer);
  document.getElementById("gc-sv-close-btn")?.addEventListener("click", () => statusViewerModal?.classList.add("gc-hidden"));
  statusViewerModal?.addEventListener("click", (e) => {
    if (e.target === statusViewerModal) statusViewerModal.classList.add("gc-hidden");
  });
  document.getElementById("gc-sv-prev")?.addEventListener("click", () => {
    if (gcStatusIdx > 0) {
      gcStatusIdx -= 1;
      renderGroupStatusViewer();
    } else {
      statusViewerModal?.classList.add("gc-hidden");
    }
  });
  document.getElementById("gc-sv-next")?.addEventListener("click", () => {
    if (gcStatusIdx < gcGroupStories.length - 1) {
      gcStatusIdx += 1;
      renderGroupStatusViewer();
    } else {
      statusViewerModal?.classList.add("gc-hidden");
    }
  });
  document.getElementById("gc-sv-delete-btn")?.addEventListener("click", async () => {
    const story = gcGroupStories[gcStatusIdx];
    if (!story) return;
    if (!gcDeleteArmed) {
      gcDeleteArmed = true;
      showToast("Tap delete again to remove status");
      return;
    }
    try {
      const res = await fetch(`/api/statuses/${encodeURIComponent(story.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || "Could not delete");
      gcGroupStories = gcGroupStories.filter((s) => s.id !== story.id);
      if (state.group) {
        state.group.hasActiveStatus = gcGroupStories.length > 0;
        state.group.hasUnviewedStatus = gcGroupStories.some((s) => !s.viewedByMe);
        renderGroupChrome();
      }
      if (!gcGroupStories.length) {
        statusViewerModal?.classList.add("gc-hidden");
      } else {
        gcStatusIdx = Math.min(gcStatusIdx, gcGroupStories.length - 1);
        renderGroupStatusViewer();
      }
      showToast("Group status deleted");
    } catch (err) {
      showToast(err.message || "Could not delete status");
    }
  });

  document.querySelectorAll("#gc-status-swatches .gc-status-swatch").forEach((sw) => {
    sw.addEventListener("click", () => {
      gcStatusTheme = sw.dataset.theme || "midnight-cyan";
      document.querySelectorAll("#gc-status-swatches .gc-status-swatch").forEach((b) => b.classList.toggle("active", b === sw));
    });
  });
  statusMediaInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    gcStatusFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      if (statusMediaPreview) {
        statusMediaPreview.src = reader.result;
        statusMediaPreview.classList.remove("gc-hidden");
      }
    };
    reader.readAsDataURL(file);
  });
  statusCancelBtn?.addEventListener("click", () => statusModal?.classList.add("gc-hidden"));
  statusModal?.addEventListener("click", (e) => {
    if (e.target === statusModal) statusModal.classList.add("gc-hidden");
  });
  statusSubmitBtn?.addEventListener("click", async () => {
    const text = String(statusTextInput?.value || "").trim();
    if (!text && !gcStatusFile) {
      if (statusError) {
        statusError.textContent = "Write a status message or attach a photo.";
        statusError.classList.remove("gc-hidden");
      }
      return;
    }
    statusSubmitBtn.disabled = true;
    statusSubmitBtn.textContent = "Posting...";
    try {
      const fd = new FormData();
      fd.append("groupId", groupId);
      fd.append("text", text);
      fd.append("bgTheme", gcStatusTheme);
      if (gcStatusFile) fd.append("media", gcStatusFile);
      const res = await fetch("/api/statuses", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) throw new Error(json.message || "Could not post status");
      statusModal?.classList.add("gc-hidden");
      gcStatusLoaded = false;
      await fetchGroupStories(true);
      showToast("Group status published!");
    } catch (err) {
      if (statusError) {
        statusError.textContent = err.message || "Failed to publish status";
        statusError.classList.remove("gc-hidden");
      }
    } finally {
      statusSubmitBtn.disabled = false;
      statusSubmitBtn.textContent = "Post Status";
    }
  });

  els.headerAvatar?.addEventListener("click", (e) => {
    if (state.group?.hasActiveStatus) {
      e.stopPropagation();
      openGroupStatusViewer();
    }
  });

  els.identityBtn?.addEventListener("click", () => openHubDrawer("members"));
  els.hubToggleBtn?.addEventListener("click", () => {
    if (els.hubDrawer?.classList.contains("gc-hidden")) openHubDrawer("members");
    else els.hubDrawer?.classList.add("gc-hidden");
  });
  els.hubCloseBtn?.addEventListener("click", () => els.hubDrawer?.classList.add("gc-hidden"));

  els.hubTabs.forEach((tab) => {
    tab.addEventListener("click", () => switchHubTab(tab.dataset.hubTab));
  });

  els.quickModeBtn?.addEventListener("click", () => {
    const nextMode = state.activeTheme.mode === "light" ? "dark" : "light";
    applyUiTheme({ ...state.activeTheme, mode: nextMode }, true);
    showToast(nextMode === "light" ? "Light Mode active" : "Dark Mode active");
  });

  function toggleSearchBar() {
    els.mediaPopup?.classList.remove("active");
    const hidden = els.searchStrip?.classList.toggle("gc-hidden");
    if (!hidden) {
      els.searchInput?.focus();
    } else {
      if (els.searchInput) els.searchInput.value = "";
      updateMessageSearch();
    }
  }

  els.searchToggleBtn?.addEventListener("click", toggleSearchBar);
  els.hubSearchBtn?.addEventListener("click", () => {
    if (window.innerWidth < 1024) els.hubDrawer?.classList.add("gc-hidden");
    els.searchStrip?.classList.remove("gc-hidden");
    els.searchInput?.focus();
  });
  els.themeShortcutBtn?.addEventListener("click", () => {
    els.mediaPopup?.classList.remove("active");
    openHubDrawer("theme");
  });

  els.fileIcon?.addEventListener("click", (e) => {
    e.stopPropagation();
    els.emojiPopover?.classList.add("gc-hidden");
    els.mediaPopup?.classList.toggle("active");
  });

  els.picBtn?.addEventListener("click", () => {
    els.mediaPopup?.classList.remove("active");
    els.imageFileInput?.click();
  });

  els.searchClose?.addEventListener("click", () => {
    els.searchStrip?.classList.add("gc-hidden");
    if (els.searchInput) els.searchInput.value = "";
    updateMessageSearch();
  });
  els.searchInput?.addEventListener("input", updateMessageSearch);
  els.searchPrev?.addEventListener("click", () => {
    if (!state.searchMatches.length) return;
    state.searchIndex =
      (state.searchIndex - 1 + state.searchMatches.length) % state.searchMatches.length;
    focusSearchMatch();
  });
  els.searchNext?.addEventListener("click", () => {
    if (!state.searchMatches.length) return;
    state.searchIndex = (state.searchIndex + 1) % state.searchMatches.length;
    focusSearchMatch();
  });

  els.pinnedJumpBtn?.addEventListener("click", () => {
    if (state.group?.pinnedMessage?.id) jumpToMessage(state.group.pinnedMessage.id);
  });
  els.unpinBtn?.addEventListener("click", async () => {
    await postModeration(`/api/groups/${groupId}/pin`, { messageId: null });
  });

  els.messagesScroll?.addEventListener("scroll", () => {
    els.scrollBottomBtn?.classList.toggle("gc-hidden", isNearBottom());
  });
  els.scrollBottomBtn?.addEventListener("click", () => scrollToBottom(true));
  document.addEventListener("visibilitychange", markVisibleMessagesRead);

  if (els.emojiPopover) {
    COMPOSER_EMOJIS.forEach((em) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gc-emoji-btn";
      btn.textContent = em;
      btn.addEventListener("click", () => {
        if (els.messageInput) {
          els.messageInput.value += em;
          els.messageInput.focus();
          autoSizeTextarea();
        }
      });
      els.emojiPopover.appendChild(btn);
    });
  }

  els.emojiToggleBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    els.mediaPopup?.classList.remove("active");
    els.emojiPopover?.classList.toggle("gc-hidden");
  });

  els.composerContextClose?.addEventListener("click", clearComposerContext);
  els.messageInput?.addEventListener("input", () => {
    autoSizeTextarea();
    emitTypingPulse();
  });
  els.messageInput?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendComposerMessage();
    }
  });
  els.sendBtn?.addEventListener("click", sendComposerMessage);

  els.imageFileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    state.pendingImageFile = file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (els.imageModalPreview) els.imageModalPreview.src = ev.target?.result || "";
      els.imageModal?.classList.remove("gc-hidden");
    };
    reader.readAsDataURL(file);
  });

  els.imageCancelBtn?.addEventListener("click", () => {
    state.pendingImageFile = null;
    els.imageModal?.classList.add("gc-hidden");
  });

  els.imageSendBtn?.addEventListener("click", async () => {
    if (!state.pendingImageFile) return;
    const file = state.pendingImageFile;
    els.imageSendBtn.disabled = true;
    els.imageSendBtn.textContent = "Sending...";
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await fetch("/upload-image", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok || !data.success || !data.url) {
        showToast(data.message || "Failed to upload photo");
      } else {
        socket.emit("group-message", {
          groupId,
          text: data.url,
          type: "image",
          replyTo: state.replyTo?._id || null,
        });
        clearComposerContext();
      }
    } catch {
      showToast("Image upload failed");
    } finally {
      state.pendingImageFile = null;
      els.imageSendBtn.disabled = false;
      els.imageSendBtn.textContent = "Send Photo";
      els.imageModal?.classList.add("gc-hidden");
    }
  });

  // Add members & invite link (uses exact .CONTACTS cards)
  let userSearchTimer = null;
  async function loadSearchableUsers(query = "") {
    if (!els.addMemberResults) return;
    try {
      const res = await fetch(
        `/api/groups/${groupId}/searchable-users?q=${encodeURIComponent(query)}`,
      );
      const data = await res.json();
      els.addMemberResults.innerHTML = "";
      const list = Array.isArray(data.users) ? data.users : [];
      if (!list.length) {
        els.addMemberResults.innerHTML =
          '<p class="gc-member-sub">No matching users available to add.</p>';
        return;
      }
      list.forEach((u) => {
        const card = document.createElement("div");
        card.className = "CONTACTS";
        card.innerHTML = `
          <div class="CONTACTS-AVATAR-WRAP">
            <img class="CONTACTS-PROFILEPIC" src="${escapeHtml(safeUrl(u.profileLink, "/Assets/media/defaultProfile.png"))}" alt="${escapeHtml(u.username)}" />
          </div>
          <div class="CONTACTS-INFO">
            <div class="CONTACTS-TEXTS">
              <h3 class="CONTACTS-USERNAME">${escapeHtml(u.username)}</h3>
              <span class="CONTACTS-SLOGAN">${escapeHtml(u.slogan || "Campus Member")}</span>
            </div>
          </div>
        `;
        const addBtn = document.createElement("button");
        addBtn.type = "button";
        addBtn.className = "gc-btn-primary";
        addBtn.textContent = "Add";
        addBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const ok = await postModeration(`/api/groups/join/${groupId}`, {
            username: u.username,
          });
          if (ok) card.remove();
        });
        card.appendChild(addBtn);
        card.addEventListener("click", () => openProfile(u.username));
        els.addMemberResults.appendChild(card);
      });
    } catch {
      // ignore
    }
  }

  els.toggleAddMemberBtn?.addEventListener("click", () => {
    const hidden = els.addMemberBox?.classList.toggle("gc-hidden");
    if (!hidden) {
      els.addMemberSearch?.focus();
      loadSearchableUsers(els.addMemberSearch?.value.trim() || "");
    }
  });

  els.addMemberSearch?.addEventListener("input", () => {
    clearTimeout(userSearchTimer);
    userSearchTimer = setTimeout(() => {
      loadSearchableUsers(els.addMemberSearch?.value.trim() || "");
    }, 250);
  });

  els.copyInviteBtn?.addEventListener("click", async () => {
    const groupTitle = state.group?.name || "Group";
    if (window.MMUNShare) {
      await window.MMUNShare.shareItem({
        type: "group",
        id: groupId,
        title: groupTitle,
        text: `Join "${groupTitle}" on MMUN Groups`,
        triggerEl: els.copyInviteBtn,
        onDone: (res) => {
          showToast(
            res?.method === "copied"
              ? "Catchy group link copied"
              : "Group invite ready",
          );
        },
      });
      return;
    }
    const slug = encodeURIComponent(groupTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "group");
    const link = `${window.location.origin}/modern/group/${groupId}/${slug}`;
    try {
      await navigator.clipboard.writeText(link);
      showToast("Catchy group link copied");
    } catch {
      showToast(link);
    }
  });

  els.banCancelBtn?.addEventListener("click", () => {
    state.banTargetMember = null;
    els.banModal?.classList.add("gc-hidden");
  });

  els.banConfirmBtn?.addEventListener("click", async () => {
    if (!state.banTargetMember) return;
    const memberId = state.banTargetMember._id;
    const reason = els.banReasonInput?.value.trim() || "";
    els.banModal?.classList.add("gc-hidden");
    state.banTargetMember = null;
    await postModeration(`/api/groups/${groupId}/members/${memberId}/ban`, { reason });
  });

  els.saveInfoBtn?.addEventListener("click", async () => {
    const fd = new FormData();
    fd.append("name", els.editName?.value.trim() || "");
    fd.append("description", els.editDesc?.value.trim() || "");
    if (els.editIconFile?.files?.[0]) {
      fd.append("icon", els.editIconFile.files[0]);
    }
    try {
      const res = await fetch(`/api/groups/${groupId}/info`, {
        method: "PATCH",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not update group info");
        return;
      }
      if (els.editIconFile) els.editIconFile.value = "";
      showToast("Group info saved");
      await refreshGroupDetails();
    } catch {
      showToast("Failed to save group info");
    }
  });

  async function saveAdminSettings() {
    try {
      const res = await fetch(`/api/groups/${groupId}/settings`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          onlyAdminsCanMessage: Boolean(els.permOnlyAdminsMsg?.checked),
          onlyAdminsCanEditInfo: Boolean(els.permOnlyAdminsInfo?.checked),
          allowMemberInvites: Boolean(els.permAllowInvites?.checked),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not update permissions");
        return;
      }
      showToast("Permissions updated");
      await refreshGroupDetails();
    } catch {
      showToast("Failed to save permissions");
    }
  }

  els.permOnlyAdminsMsg?.addEventListener("change", saveAdminSettings);
  els.permOnlyAdminsInfo?.addEventListener("change", saveAdminSettings);
  els.permAllowInvites?.addEventListener("change", saveAdminSettings);

  els.leaveGroupBtn?.addEventListener("click", () => {
    state.pendingDangerAction = "leave";
    if (els.dangerConfirmText) {
      els.dangerConfirmText.textContent = "Leave this group chat? You will need an invite to rejoin.";
    }
    els.dangerConfirm?.classList.remove("gc-hidden");
  });

  els.deleteGroupBtn?.addEventListener("click", () => {
    state.pendingDangerAction = "delete";
    if (els.dangerConfirmText) {
      els.dangerConfirmText.textContent = "Permanently delete this group and all its messages for everyone?";
    }
    els.dangerConfirm?.classList.remove("gc-hidden");
  });

  els.dangerConfirmNo?.addEventListener("click", () => {
    state.pendingDangerAction = null;
    els.dangerConfirm?.classList.add("gc-hidden");
  });

  els.dangerConfirmYes?.addEventListener("click", async () => {
    const action = state.pendingDangerAction;
    els.dangerConfirm?.classList.add("gc-hidden");
    state.pendingDangerAction = null;
    if (action === "leave") {
      const res = await fetch(`/api/groups/${groupId}/leave`, { method: "POST" });
      const data = await res.json();
      if (!res.ok || data.error) {
        showToast(data.error || "Could not leave group");
        return;
      }
      window.location.href = "/chats?tab=communities";
    } else if (action === "delete") {
      const res = await fetch(`/api/groups/${groupId}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.error || "Could not delete group");
        return;
      }
      window.location.href = "/chats?tab=communities";
    }
  });

  function openLightbox(url) {
    if (!url || !els.lightboxImg) return;
    els.lightboxImg.src = url;
    els.lightbox?.classList.remove("gc-hidden");
  }
  els.lightbox?.addEventListener("click", () => {
    els.lightbox?.classList.add("gc-hidden");
  });

  els.voiceCallBtn?.addEventListener("click", () => startOrJoinGroupCall("voice", false));
  els.videoCallBtn?.addEventListener("click", () => startOrJoinGroupCall("video", false));
  els.callBannerJoin?.addEventListener("click", () => {
    const mode = state.activeCallState?.callType === "video" ? "video" : "voice";
    startOrJoinGroupCall(mode, true);
  });
  els.callMinimizeBtn?.addEventListener("click", () => {
    callSession.minimized = !callSession.minimized;
    els.callOverlay?.classList.toggle("is-minimized", callSession.minimized);
  });
  els.callMicBtn?.addEventListener("click", () => {
    callSession.micMuted = !callSession.micMuted;
    callSession.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !callSession.micMuted;
    });
    socket.emit("group-call:media-state", {
      groupId,
      micMuted: callSession.micMuted,
      camOff: callSession.camOff,
    });
    updateCallControlButtons();
    renderCallGrid();
  });
  els.callCamBtn?.addEventListener("click", async () => {
    if (callSession.localStream?.getVideoTracks().length === 0) {
      try {
        const camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
        const track = camStream.getVideoTracks()[0];
        if (track && callSession.localStream) {
          callSession.localStream.addTrack(track);
          callSession.peers.forEach((p) => {
            p.pc.addTrack(track, callSession.localStream);
            p.pc.createOffer().then((offer) =>
              p.pc.setLocalDescription(offer).then(() =>
                socket.emit("group-call:signal", { groupId, targetSocketId: p.socketId, offer }),
              ),
            ).catch(() => {});
          });
          callSession.camOff = false;
        }
      } catch {
        showToast("Camera unavailable");
      }
    } else {
      callSession.camOff = !callSession.camOff;
      callSession.localStream?.getVideoTracks().forEach((t) => {
        t.enabled = !callSession.camOff;
      });
    }
    socket.emit("group-call:media-state", {
      groupId,
      micMuted: callSession.micMuted,
      camOff: callSession.camOff,
    });
    updateCallControlButtons();
    renderCallGrid();
  });
  els.callEndBtn?.addEventListener("click", leaveGroupCall);

  document.addEventListener("click", (e) => {
    if (
      els.actionPopover &&
      !els.actionPopover.classList.contains("gc-hidden") &&
      !els.actionPopover.contains(e.target)
    ) {
      closeActionPopover();
    }
    if (
      els.emojiPopover &&
      !els.emojiPopover.classList.contains("gc-hidden") &&
      !els.emojiPopover.contains(e.target) &&
      e.target !== els.emojiToggleBtn
    ) {
      els.emojiPopover.classList.add("gc-hidden");
    }
    if (
      els.mediaPopup &&
      els.mediaPopup.classList.contains("active") &&
      !els.mediaPopup.contains(e.target) &&
      e.target !== els.fileIcon
    ) {
      els.mediaPopup.classList.remove("active");
    }
  });

  loadInitialTheme();
  applyUiTheme(state.activeTheme);
  buildThemeStudioControls();
  renderGroupChrome();

  const urlParams = new URLSearchParams(window.location.search);
  const autoCallMode = urlParams.get("joinCall");
  if (autoCallMode === "voice" || autoCallMode === "video") {
    window.history.replaceState({}, "", window.location.pathname);
    setTimeout(() => startOrJoinGroupCall(autoCallMode, true), 450);
  }
})();
