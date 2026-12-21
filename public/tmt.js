(function () {
  "use strict";

  const THEME_STORAGE_KEY = "mmun_theme_mode";

  const WALK_ROLES = [
    { value: "Only take me", label: "Only take me" },
    { value: "Take me and sit with me", label: "Take me and sit with me" },
    { value: "Other", label: "Other" },
  ];

  const SIT_ROLES = [
    { value: "Just sit together", label: "Just sit together" },
    { value: "Study together", label: "Study together" },
    { value: "Chat & chill", label: "Chat & chill" },
    { value: "Lunch / snacks", label: "Lunch / snacks" },
    { value: "Other", label: "Other" },
  ];

  const state = {
    activeMode: "tmt",
    composerMode: "tmt",
    viewMode: "feed", // "feed" | "history" | "profile"
    returnViewMode: "feed",
    destFilter: "all",
    historyFilter: "all",
    profileActivityFilter: "all",
    searchQuery: "",
    selectedDest: "",
    selectedPostImage: "",
    expandedReqPostId: null,
    pendingAcceptKey: null, // `${postId}:${reqId}`
    expandedDetailIds: new Set(),
    deepLinkPostId: "",
    pendingOneClick: null,
    pendingOpenCompose: false,
    pendingHistoryView: false,
    pendingProfileUser: "",
    submitting: false,
    historyLoading: false,
    historyItems: [],
    historyRateKey: null,
    historyRateStars: 5,
    profileLoading: false,
    profileData: null,
    profileStars: 5,
    profileSelectedPostId: "",
    user: {
      username: "",
      profileLink: "/Assets/media/defaultProfile.png",
      hasUploadedImages: false,
      uploadedImages: [],
    },
    posts: [],
  };

  const els = {
    pageRoot: document.getElementById("TMT-PAGE"),
    tabTmtBtn: document.getElementById("tabTmtBtn"),
    tabTytBtn: document.getElementById("tabTytBtn"),
    tabSitBtn: document.getElementById("tabSitBtn"),
    addTmtBtn: document.getElementById("addTmtBtn"),
    heroTitle: document.getElementById("tmtHeroTitle"),
    heroDesc: document.getElementById("tmtHeroDesc"),
    searchInput: document.getElementById("TMT-SEARCH"),
    clearSearchBtn: document.getElementById("clearTmtSearch"),
    templateBtns: document.querySelectorAll("[data-quick-template]"),
    historyBtn: document.getElementById("tmtHistoryBtn"),
    destFilterSelect: document.getElementById("tmtDestFilterSelect"),
    composerPanel: document.getElementById("tmtComposerPanel"),
    closeComposerBtn: document.getElementById("closeComposerBtn"),
    composerModeBtns: document.querySelectorAll("[data-composer-mode]"),
    step1: document.getElementById("tmtStep1"),
    step1Kicker: document.getElementById("tmtStep1Kicker"),
    step1Prompt: document.getElementById("tmtStep1Prompt"),
    destBtns: document.querySelectorAll("#tmtDestGrid .tmt-dest-btn"),
    otherDestWrap: document.getElementById("tmtOtherDestWrap"),
    otherDestLabel: document.getElementById("tmtOtherDestLabel"),
    otherDestInput: document.getElementById("tmtOtherDestInput"),
    timeLabel: document.getElementById("tmtTimeLabel"),
    timeInput: document.getElementById("tmtTimeInput"),
    step1Choice: document.getElementById("tmtStep1Choice"),
    step1NudgeText: document.getElementById("tmtStep1NudgeText"),
    addDetailsBtn: document.getElementById("tmtAddDetailsBtn"),
    postNowBtn: document.getElementById("tmtPostNowBtn"),
    step2: document.getElementById("tmtStep2"),
    step2Kicker: document.getElementById("tmtStep2Kicker"),
    roleQuestion: document.getElementById("tmtRoleQuestion"),
    roleSelect: document.getElementById("tmtRoleSelect"),
    customRoleWrap: document.getElementById("tmtCustomRoleWrap"),
    customRoleInput: document.getElementById("tmtCustomRoleInput"),
    spotLabel: document.getElementById("tmtSpotLabel"),
    spotInput: document.getElementById("tmtSpotInput"),
    imageChooserGroup: document.getElementById("tmtImageChooserGroup"),
    imageChoices: document.getElementById("tmtImageChoices"),
    backToStep1Btn: document.getElementById("tmtBackToStep1Btn"),
    publishStep2Btn: document.getElementById("tmtPublishStep2Btn"),
    composerError: document.getElementById("tmtComposerError"),
    feed: document.getElementById("tmt-feed"),
    historySection: document.getElementById("tmtHistorySection"),
    profileSection: document.getElementById("tmtUserProfileSection"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
  };

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeImgUrl(raw, fallback = "/Assets/media/defaultProfile.png") {
    const val = String(raw || "").trim();
    if (!val) return fallback;
    if (val.startsWith("/") && !val.startsWith("//")) return val;
    try {
      const u = new URL(val);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {}
    return fallback;
  }

  function safeInternalPath(raw, fallback = "/tmt") {
    const val = String(raw || "").trim();
    if (val.startsWith("/") && !val.startsWith("//")) return val;
    return fallback;
  }

  function showToast(msg) {
    document.querySelectorAll(".tmt-toast").forEach((t) => t.remove());
    const toast = document.createElement("div");
    toast.className = "tmt-toast";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3200);
  }

  function formatTime12(timeStr) {
    const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return timeStr || "";
    const hh24 = Number(m[1]);
    const mm = m[2];
    const suffix = hh24 >= 12 ? "PM" : "AM";
    const hh12 = hh24 % 12 || 12;
    return `${hh12}:${mm} ${suffix}`;
  }

  function formatRemaining(ms, mode = "tmt") {
    const diff = ms - Date.now();
    if (diff <= 0) return "Expired";
    const mins = Math.ceil(diff / 60000);
    const prefix = mode === "sit" ? "Left: " : "In ";
    if (mins < 60) return `${prefix}${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `${prefix}${hrs}h ${rem}m` : `${prefix}${hrs}h`;
  }

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function getUpcomingSlot(minutesAhead = 30) {
    const now = new Date();
    const target = new Date(now.getTime() + minutesAhead * 60000);
    const rem = target.getMinutes() % 15;
    if (rem !== 0) {
      target.setMinutes(target.getMinutes() + (15 - rem), 0, 0);
    } else {
      target.setSeconds(0, 0);
    }
    const timeStr = `${pad2(target.getHours())}:${pad2(target.getMinutes())}`;
    return {
      meetupTime: timeStr,
      meetupAt: target.toISOString(),
    };
  }

  function resolveMeetupIsoFromTimeInput(timeStr) {
    const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
    const now = new Date();
    const target = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hh,
      mm,
      0,
      0
    );
    if (target.getTime() <= now.getTime() - 60000) {
      target.setDate(target.getDate() + 1);
    }
    return target.toISOString();
  }

  function applyTheme(themeName) {
    const isLight =
      themeName === "simple-light" ||
      themeName === "purple-light" ||
      themeName === "colorful-light" ||
      themeName === "light-mode";
    const applied = isLight ? "simple-light" : "tmt-dark";
    document.documentElement.className = applied;
    localStorage.setItem(
      THEME_STORAGE_KEY,
      isLight ? "simple-light" : "simple-dark"
    );
    if (els.themeToggleBtn) {
      els.themeToggleBtn.textContent = isLight ? "🌙" : "☀️";
    }
    if (typeof window.setAndroidHeaderColor === "function") {
      window.setAndroidHeaderColor(isLight ? "#ffffff" : "#0b0d12");
    }
  }

  function initTheme() {
    const saved = localStorage.getItem(THEME_STORAGE_KEY) || "simple-dark";
    applyTheme(saved);
    els.themeToggleBtn?.addEventListener("click", () => {
      const currentlyLight =
        document.documentElement.classList.contains("simple-light");
      applyTheme(currentlyLight ? "tmt-dark" : "simple-light");
    });
  }

  function renderViewVisibility() {
    const isFeed = state.viewMode === "feed";
    const isHistory = state.viewMode === "history";
    const isProfile = state.viewMode === "profile";

    els.feed?.classList.toggle("hidden", !isFeed);
    els.historySection?.classList.toggle("hidden", !isHistory);
    els.profileSection?.classList.toggle("hidden", !isProfile);

    if (els.historyBtn) {
      els.historyBtn.classList.toggle("is-active", isHistory);
      els.historyBtn.setAttribute("aria-pressed", isHistory ? "true" : "false");
    }
  }

  function syncModeTabs() {
    if (els.tabTmtBtn) {
      const active = state.activeMode === "tmt";
      els.tabTmtBtn.classList.toggle("is-active", active);
      els.tabTmtBtn.setAttribute("aria-selected", active ? "true" : "false");
    }
    if (els.tabTytBtn) {
      const active = state.activeMode === "tyt";
      els.tabTytBtn.classList.toggle("is-active", active);
      els.tabTytBtn.setAttribute("aria-selected", active ? "true" : "false");
    }
    if (els.tabSitBtn) {
      const active = state.activeMode === "sit";
      els.tabSitBtn.classList.toggle("is-active", active);
      els.tabSitBtn.setAttribute("aria-selected", active ? "true" : "false");
    }

    const isSit = state.activeMode === "sit";
    els.templateBtns.forEach((btn) => {
      const grp = btn.dataset.templateGroup || "walk";
      const show = isSit ? grp === "sit" : grp === "walk";
      btn.classList.toggle("hidden", !show);
    });

    if (els.addTmtBtn) {
      const ctaTitle = isSit ? "Ask Company" : "New Trip";
      els.addTmtBtn.title = ctaTitle;
      els.addTmtBtn.setAttribute("aria-label", ctaTitle);
    }

    if (els.heroTitle && els.heroDesc) {
      if (state.activeMode === "sit") {
        els.heroTitle.textContent = "Sit With Me · Campus Company";
        els.heroDesc.textContent =
          "Share where you're sitting (Library, Student Centre, Gazebo…). When you accept someone, send your exact spot details privately.";
      } else if (state.activeMode === "tyt") {
        els.heroTitle.textContent = "Take You To · Offer a Walk";
        els.heroDesc.textContent =
          "Browse comrades heading out soon or offer to walk someone safely to Dinner, Class, CATs, or Mabs.";
      } else {
        els.heroTitle.textContent = "Take Me To · Campus Walks";
        els.heroDesc.textContent =
          "Find someone walking to Dinner, Class, CATs, or Mabs right now—or launch a 1-tap request in 30 mins.";
      }
    }
  }

  function populateRoleOptions(mode) {
    if (!els.roleSelect) return;
    const list = mode === "sit" ? SIT_ROLES : WALK_ROLES;
    els.roleSelect.innerHTML = list
      .map(
        (opt) =>
          `<option value="${esc(opt.value)}">${esc(opt.label)}</option>`
      )
      .join("");
  }

  function syncComposerModeUI() {
    const isSit = state.composerMode === "sit";
    els.composerModeBtns.forEach((btn) => {
      btn.classList.toggle(
        "is-active",
        btn.dataset.composerMode === state.composerMode
      );
    });

    els.destBtns.forEach((btn) => {
      const grp = btn.dataset.destGroup || "walk";
      const visible =
        grp === "both" || (isSit ? grp === "sit" : grp === "walk");
      btn.classList.toggle("hidden", !visible);
      if (!visible && btn.dataset.dest === state.selectedDest) {
        state.selectedDest = "";
        btn.classList.remove("is-active");
        els.step1Choice?.classList.add("hidden");
      }
    });

    if (els.step1Kicker) {
      els.step1Kicker.textContent = isSit
        ? "Step 1 of 2 · Location & Until Time"
        : "Step 1 of 2 · Destination & Time";
    }
    if (els.step1Prompt) {
      els.step1Prompt.textContent = isSit
        ? "Where are you sitting right now?"
        : state.composerMode === "tyt"
          ? "Where can you take someone?"
          : "Where do you want to be taken to?";
    }
    if (els.otherDestLabel) {
      els.otherDestLabel.textContent = isSit
        ? "Specify Where You Are"
        : "Custom Place";
    }
    if (els.timeLabel) {
      els.timeLabel.textContent = isSit ? "Sitting Until" : "Meetup Time";
    }
    if (els.step1NudgeText) {
      els.step1NudgeText.textContent = isSit
        ? "Ready to ask for company—you'll give exact seat details once you accept someone."
        : "Ready to publish, or add meetup spot & preferences.";
    }
    if (els.step2Kicker) {
      els.step2Kicker.textContent = isSit
        ? "Step 2 of 2 · Company Preferences"
        : "Step 2 of 2 · Meetup Preferences";
    }
    if (els.spotLabel) {
      els.spotLabel.textContent = isSit
        ? "General Area (public — keep exact seat private until accept)"
        : "Meetup Spot (optional)";
    }
    if (els.spotInput) {
      els.spotInput.placeholder = isSit
        ? "e.g. 2nd floor quiet wing"
        : "e.g. Hostel K gate";
    }
    if (els.publishStep2Btn) {
      els.publishStep2Btn.textContent = isSit
        ? "Ask for Company"
        : "Publish Trip";
    }

    populateRoleOptions(state.composerMode);
    updateStep2Question();
  }

  function updateStep2Question() {
    if (!els.roleQuestion) return;
    const dest =
      state.selectedDest === "Other"
        ? (els.otherDestInput?.value || "").trim() || "there"
        : state.selectedDest || "there";

    if (state.composerMode === "sit") {
      els.roleQuestion.textContent = `What kind of company at ${dest}?`;
      return;
    }

    const isAcademic = dest === "Class" || dest === "CAT" || dest === "EXAM";
    if (state.composerMode === "tyt") {
      els.roleQuestion.textContent = isAcademic
        ? `Sit with them in ${dest}, or just accompany?`
        : "What can you offer?";
    } else {
      els.roleQuestion.textContent = isAcademic
        ? `Sit with you in ${dest}, or just accompany?`
        : "What should the person do?";
    }
  }

  function setComposerError(msg) {
    if (!els.composerError) return;
    if (!msg) {
      els.composerError.textContent = "";
      els.composerError.classList.add("hidden");
    } else {
      els.composerError.textContent = msg;
      els.composerError.classList.remove("hidden");
    }
  }

  function renderImageChooser() {
    if (!els.imageChooserGroup || !els.imageChoices) return;
    const images = state.user.uploadedImages || [];
    if (!state.user.hasUploadedImages || images.length === 0) {
      els.imageChooserGroup.classList.add("hidden");
      els.imageChoices.innerHTML = "";
      state.selectedPostImage = state.user.profileLink;
      return;
    }

    if (
      !state.selectedPostImage ||
      !images.includes(state.selectedPostImage)
    ) {
      state.selectedPostImage = images[0];
    }

    els.imageChooserGroup.classList.remove("hidden");
    els.imageChoices.innerHTML = images
      .map(
        (url) => `
        <button
          type="button"
          class="tmt-img-choice ${url === state.selectedPostImage ? "is-active" : ""}"
          data-img-url="${esc(url)}"
          aria-label="Choose photo"
        >
          <img src="${esc(safeImgUrl(url))}" alt="Post option" />
        </button>`
      )
      .join("");
  }

  function resetComposer(defaultMode) {
    state.composerMode = defaultMode || state.activeMode || "tmt";
    state.selectedDest = "";
    setComposerError("");
    els.destBtns.forEach((b) => b.classList.remove("is-active"));
    els.otherDestWrap?.classList.add("hidden");
    if (els.otherDestInput) els.otherDestInput.value = "";
    els.step1Choice?.classList.add("hidden");
    els.step1?.classList.remove("hidden");
    els.step2?.classList.add("hidden");
    els.customRoleWrap?.classList.add("hidden");
    if (els.customRoleInput) els.customRoleInput.value = "";
    if (els.spotInput) els.spotInput.value = "";

    const slot = getUpcomingSlot(state.composerMode === "sit" ? 120 : 30);
    if (els.timeInput) {
      els.timeInput.value = slot.meetupTime;
      if (typeof els.timeInput._sdtSync === "function") {
        els.timeInput._sdtSync();
      }
    }

    syncComposerModeUI();
    renderImageChooser();
  }

  function openComposer(modeOverride) {
    resetComposer(modeOverride || state.activeMode);
    els.composerPanel?.classList.remove("hidden");
    if (window.SmartDateTime && els.composerPanel) {
      window.SmartDateTime.syncAll(els.composerPanel);
    }
    els.composerPanel?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function closeComposer() {
    els.composerPanel?.classList.add("hidden");
    setComposerError("");
  }

  function upsertPost(post) {
    if (!post || !post.id) return;
    const idx = state.posts.findIndex((p) => p.id === post.id);
    if (idx >= 0) {
      state.posts[idx] = post;
    } else {
      state.posts.unshift(post);
    }
    state.posts.sort((a, b) => (a.meetupAtMs || 0) - (b.meetupAtMs || 0));
  }

  function pruneExpiredClientPosts() {
    const now = Date.now();
    const before = state.posts.length;
    state.posts = state.posts.filter((p) => (p.meetupAtMs || 0) > now);
    return before !== state.posts.length;
  }

  async function submitTmtPost(payload) {
    if (state.submitting) return null;
    state.submitting = true;
    try {
      const res = await fetch("/api/tmt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not post right now");
      }
      upsertPost(data.post);
      if (data.post?.mode) {
        state.activeMode = data.post.mode;
        syncModeTabs();
      }
      state.viewMode = "feed";
      renderViewVisibility();
      renderFeed();
      return data.post;
    } finally {
      state.submitting = false;
    }
  }

  async function publishFromComposer(includeDetails) {
    setComposerError("");
    const isSit = state.composerMode === "sit";
    if (!state.selectedDest) {
      setComposerError(
        isSit ? "Pick where you are sitting first." : "Pick where to go first."
      );
      return;
    }
    const customDestination =
      state.selectedDest === "Other"
        ? (els.otherDestInput?.value || "").trim()
        : "";
    if (state.selectedDest === "Other" && !customDestination) {
      setComposerError(
        isSit ? "Type where you are sitting." : "Type the destination."
      );
      els.otherDestInput?.focus();
      return;
    }

    const meetupTime = (els.timeInput?.value || "").trim();
    const meetupAt = resolveMeetupIsoFromTimeInput(meetupTime);
    if (!meetupTime || !meetupAt) {
      setComposerError("Choose a valid time.");
      return;
    }

    const defaultRole = isSit ? "Just sit together" : "Only take me";
    const roleOption = includeDetails
      ? els.roleSelect?.value || defaultRole
      : defaultRole;
    const customRole =
      includeDetails && roleOption === "Other"
        ? (els.customRoleInput?.value || "").trim()
        : "";
    const meetupSpot = includeDetails
      ? (els.spotInput?.value || "").trim()
      : "";
    const postImage = state.user.hasUploadedImages
      ? state.selectedPostImage || state.user.uploadedImages[0]
      : state.user.profileLink;

    const btn = includeDetails ? els.publishStep2Btn : els.postNowBtn;
    const origText = btn ? btn.textContent : "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Posting...";
    }

    try {
      const created = await submitTmtPost({
        mode: state.composerMode,
        destination: state.selectedDest,
        customDestination,
        meetupTime,
        meetupAt,
        roleOption,
        customRole,
        meetupSpot,
        postImage,
      });
      closeComposer();
      if (created) {
        showToast(
          created.mode === "sit"
            ? `SIT posted · open for company until ${formatTime12(created.meetupTime)}`
            : `Posted · active until ${formatTime12(created.meetupTime)}`
        );
      }
    } catch (err) {
      setComposerError(err.message || "Could not publish post");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = origText;
      }
    }
  }

  async function handleOneClickTemplate(destName, triggerBtn, forcedMode) {
    const mode = forcedMode || state.activeMode || "tmt";
    const slot = getUpcomingSlot(mode === "sit" ? 120 : 30);
    const prevText = triggerBtn ? triggerBtn.textContent : "";
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = `${destName}…`;
    }

    try {
      const created = await submitTmtPost({
        mode,
        destination: destName,
        meetupTime: slot.meetupTime,
        meetupAt: slot.meetupAt,
        roleOption: mode === "sit" ? "Just sit together" : "Only take me",
        postImage:
          state.user.hasUploadedImages && state.user.uploadedImages[0]
            ? state.user.uploadedImages[0]
            : state.user.profileLink,
      });
      if (created) {
        showToast(
          `${created.mode.toUpperCase()} posted · ${destName} ${
            created.mode === "sit" ? "until" : "at"
          } ${formatTime12(created.meetupTime)}`
        );
      }
    } catch (err) {
      showToast(err.message || "Could not post template");
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = prevText;
      }
    }
  }

  async function sendRequest(postId, message) {
    try {
      const res = await fetch(`/api/tmt/${encodeURIComponent(postId)}/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: message || "" }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not send request");
      }
      state.expandedReqPostId = null;
      upsertPost(data.post);
      renderFeed();
      showToast(
        data.post.mode === "sit"
          ? `Request sent to @${data.post.owner} — wait for exact spot details!`
          : `Wait till ${formatTime12(data.post.meetupTime)} for @${data.post.owner} to react`
      );
    } catch (err) {
      showToast(err.message || "Request failed");
      await loadState();
    }
  }

  async function respondToRequest(postId, reqId, status, exactDetails = "") {
    try {
      const res = await fetch(
        `/api/tmt/${encodeURIComponent(postId)}/requests/${encodeURIComponent(reqId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, exactDetails }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not update request");
      }
      state.pendingAcceptKey = null;
      upsertPost(data.post);
      renderFeed();
      showToast(
        status === "accepted"
          ? exactDetails
            ? "Accepted & exact details sent!"
            : "Request accepted"
          : "Request declined"
      );
    } catch (err) {
      showToast(err.message || "Action failed");
    }
  }

  async function cancelPost(postId) {
    try {
      const res = await fetch(`/api/tmt/${encodeURIComponent(postId)}/cancel`, {
        method: "PATCH",
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not cancel post");
      }
      state.posts = state.posts.filter((p) => p.id !== postId);
      renderFeed();
      showToast("Post closed");
    } catch (err) {
      showToast(err.message || "Could not cancel post");
    }
  }

  function renderModeChip(mode) {
    if (mode === "sit") return `<span class="tmt-mode-chip is-sit">SIT</span>`;
    if (mode === "tyt") return `<span class="tmt-mode-chip is-tyt">TYT</span>`;
    return `<span class="tmt-mode-chip">TMT</span>`;
  }

  function renderRatingBadge(avg, count) {
    if (!count) return "";
    return `<span class="tmt-user-trust-mini" title="${esc(`${avg}/5 from ${count} rating(s)`)}">★ ${esc(avg)} (${esc(count)})</span>`;
  }

  function renderCard(p) {
    const destTitle =
      p.destination === "Other" && p.customDestination
        ? p.customDestination
        : p.destination;
    const roleLabel =
      p.roleOption === "Other" && p.customRole ? p.customRole : p.roleOption;
    const modeTag =
      p.mode === "sit"
        ? "SIT · Sit With Me"
        : p.mode === "tyt"
          ? "TYT · Offering Walk"
          : "TMT · Needs Company";
    const timeLabel = formatTime12(p.meetupTime);
    const countdown = formatRemaining(p.meetupAtMs, p.mode);
    const isExpanded = state.expandedDetailIds.has(p.id);
    const ownerAvatar = safeImgUrl(
      p.ownerAvatar,
      "/Assets/media/defaultProfile.png"
    );
    const safeBgAvatar = ownerAvatar.replace(/["'()\\]/g, "");
    const customPhoto =
      p.postImage && p.postImage !== p.ownerAvatar
        ? safeImgUrl(p.postImage, "")
        : "";

    let primaryControl = "";
    let extraInteractive = "";

    if (p.isMine) {
      const reqItems =
        p.requests && p.requests.length
          ? p.requests
              .map((r) => {
                const pairKey = `${p.id}:${r.id}`;
                const isAcceptOpen = state.pendingAcceptKey === pairKey;
                const reqAvatar = safeImgUrl(
                  r.requesterAvatar,
                  "/Assets/media/defaultProfile.png"
                );
                return `
              <div class="tmt-owner-req-item">
                <div class="tmt-req-person">
                  <img
                    class="tmt-req-mini-avatar tmt-user-trigger"
                    data-tmt-user="${esc(r.requester)}"
                    src="${esc(reqAvatar)}"
                    alt="@${esc(r.requester)}"
                    onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';"
                  />
                  <div style="min-width:0;flex:1;">
                    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
                      <strong class="tmt-user-trigger" data-tmt-user="${esc(r.requester)}">@${esc(r.requester)}</strong>
                      ${renderRatingBadge(r.requesterAvgRating, r.requesterRatingCount)}
                    </div>
                    ${r.message ? `<div style="opacity:.86;">${esc(r.message)}</div>` : ""}
                    ${r.status === "accepted" && r.exactDetails ? `<div style="color:#6ee7b7;font-size:0.75rem;margin-top:2px;">Exact details sent: ${esc(r.exactDetails)}</div>` : ""}
                  </div>
                </div>
                <div class="tmt-actions-inline">
                  ${
                    r.status === "pending"
                      ? `<button type="button" class="tmt-mini-btn is-accept" data-open-accept-form="${esc(pairKey)}">Accept</button>
                         <button type="button" class="tmt-mini-btn" data-decline-req="${esc(pairKey)}">Decline</button>`
                      : `<span style="font-weight:700;text-transform:capitalize;color:${r.status === "accepted" ? "#6ee7b7" : "#cbd5e1"};">${esc(r.status)}</span>`
                  }
                </div>
                ${
                  isAcceptOpen && r.status === "pending"
                    ? `<div class="tmt-exact-form">
                        <label class="tmt-exact-label" for="exactInput-${esc(r.id)}">
                          ${p.mode === "sit" ? `Exact spot/seat details for @${esc(r.requester)} (required):` : `Exact meetup details for @${esc(r.requester)} (optional):`}
                        </label>
                        <input
                          id="exactInput-${esc(r.id)}"
                          type="text"
                          class="tmt-input"
                          style="min-height:36px;font-size:0.8rem;"
                          data-exact-input="${esc(pairKey)}"
                          placeholder="${p.mode === "sit" ? "e.g. 2nd floor quiet wing, window table #4" : "e.g. Gate B wearing blue hoodie"}"
                          maxlength="300"
                        />
                        <div class="tmt-actions-inline">
                          <button type="button" class="tmt-mini-btn is-accept" style="flex:1;" data-confirm-accept="${esc(pairKey)}">Confirm &amp; Send Details</button>
                          <button type="button" class="tmt-mini-btn" data-cancel-accept-form>Cancel</button>
                        </div>
                      </div>`
                    : ""
                }
              </div>`;
              })
              .join("")
          : `<div style="font-size:0.78rem;color:#cbd5e1;">No requests yet.</div>`;

      primaryControl = `<button type="button" class="tmt-ghost-btn" style="flex:1;" data-cancel-post="${esc(p.id)}">${p.mode === "sit" ? "Close Sit" : "Cancel Trip"}</button>`;
      extraInteractive = `<div class="tmt-owner-reqs">${reqItems}</div>`;
    } else if (p.myRequest) {
      if (p.myRequest.status === "accepted") {
        primaryControl = `<a class="tmt-primary-btn" style="flex:1;" href="/chats?user=${encodeURIComponent(p.owner)}">Message @${esc(p.owner)}</a>`;
        extraInteractive = `
          <div class="tmt-wait-note is-accepted">
            Accepted · ${p.mode === "sit" ? "Sit with" : "Meet"} <span class="tmt-user-trigger" style="text-decoration:underline;" data-tmt-user="${esc(p.owner)}">@${esc(p.owner)}</span> (${p.mode === "sit" ? `until ${esc(timeLabel)}` : `at ${esc(timeLabel)}`})
          </div>
          ${
            p.myRequest.exactDetails
              ? `<div class="tmt-exact-callout"><strong>Exact details from @${esc(p.owner)}:</strong> ${esc(p.myRequest.exactDetails)}</div>`
              : ""
          }`;
      } else if (p.myRequest.status === "declined") {
        primaryControl = `<span class="tmt-wait-note is-declined" style="flex:1;">Declined</span>`;
      } else {
        primaryControl = `<span class="tmt-wait-note" style="flex:1;">Requested · Wait for @${esc(p.owner)}</span>`;
      }
    } else if (state.expandedReqPostId === p.id) {
      extraInteractive = `
        <input
          type="text"
          class="tmt-input"
          style="min-height:38px;font-size:0.82rem;"
          data-req-msg-input="${esc(p.id)}"
          placeholder="${p.mode === "sit" ? "Introduce yourself (e.g. Heading over from hostel?)" : "Optional note (e.g. Meet at gate?)"}"
          maxlength="400"
        />
        <div class="tmt-actions-inline">
          <button type="button" class="tmt-primary-btn" style="min-height:38px;flex:1;" data-submit-req="${esc(p.id)}">Send Request</button>
          <button type="button" class="tmt-ghost-btn" style="min-height:38px;" data-just-req="${esc(p.id)}">Quick Send</button>
          <button type="button" class="tmt-ghost-btn" style="min-height:38px;" data-close-req="${esc(p.id)}">✕</button>
        </div>`;
    } else {
      const ctaLabel =
        p.mode === "sit"
          ? "Ask to Sit"
          : p.mode === "tyt"
            ? "Join Walk"
            : "Take Me";
      primaryControl = `<button type="button" class="tmt-primary-btn" style="flex:1;" data-open-req="${esc(p.id)}">${ctaLabel}</button>`;
    }

    return `
      <article class="tmt-card has-avatar-bg ${isExpanded ? "is-expanded" : ""}" data-post-id="${esc(p.id)}" style="--tmt-card-bg-img: url('${esc(safeBgAvatar)}');">
        <div class="tmt-card-body">
          <div class="tmt-user-row">
            <div class="tmt-user-id">
              <img
                class="tmt-card-avatar-chip tmt-user-trigger"
                data-tmt-user="${esc(p.owner)}"
                src="${esc(ownerAvatar)}"
                alt="@${esc(p.owner)}"
                onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';"
              />
              <span class="tmt-username tmt-user-trigger" data-tmt-user="${esc(p.owner)}">@${esc(p.owner)}</span>
              ${renderRatingBadge(p.ownerAvgRating, p.ownerRatingCount)}
            </div>
            <span class="tmt-countdown" data-mode="${esc(p.mode)}" data-meetup-ms="${Number(p.meetupAtMs || 0)}">${esc(countdown)}</span>
          </div>

          <div class="tmt-card-header-line">
            <h3 class="tmt-card-dest">${esc(destTitle)}</h3>
            <span class="tmt-card-time">${p.mode === "sit" ? `Until ${esc(timeLabel)}` : esc(timeLabel)}</span>
          </div>

          <p class="tmt-card-short-plan">${esc(roleLabel)}${p.meetupSpot ? ` · ${esc(p.meetupSpot)}` : ""}</p>

          <div class="tmt-card-extra">
            ${customPhoto ? `<img class="tmt-card-photo" src="${esc(customPhoto)}" alt="${esc(destTitle)}" loading="lazy" />` : ""}
            <div class="tmt-details-line">
              <div><strong>Mode:</strong> ${esc(modeTag)}</div>
              <div><strong>Plan:</strong> ${esc(roleLabel)}</div>
              ${p.meetupSpot ? `<div><strong>${p.mode === "sit" ? "General Area" : "Meetup Spot"}:</strong> ${esc(p.meetupSpot)}</div>` : ""}
              ${p.acceptedCount ? `<div><strong>Joined:</strong> ${esc(p.acceptedCount)} companion(s)</div>` : ""}
            </div>
          </div>

          <div class="tmt-req-box">
            ${extraInteractive}
            <div class="tmt-card-footer-row">
              ${primaryControl}
              <button type="button" class="tmt-ghost-btn" data-toggle-tmt-details="${esc(p.id)}" aria-expanded="${isExpanded}">
                <span>${isExpanded ? "Collapse" : "Details"}</span>
              </button>
            </div>
          </div>
        </div>
      </article>`;
  }

  function getFilteredPosts() {
    pruneExpiredClientPosts();
    const q = state.searchQuery.trim().toLowerCase();
    return state.posts.filter((p) => {
      if (p.mode !== state.activeMode) return false;
      if (state.destFilter !== "all" && p.destination !== state.destFilter)
        return false;
      if (q) {
        const hay =
          `${p.destination} ${p.customDestination} ${p.meetupSpot} ${p.roleOption} ${p.customRole} ${p.owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFeed() {
    if (!els.feed) return;
    const list = getFilteredPosts();
    if (!list.length) {
      const label =
        state.activeMode === "sit"
          ? "SIT spots"
          : state.activeMode === "tyt"
            ? "TYT walks"
            : "TMT trips";
      els.feed.innerHTML = `
        <div class="tmt-empty">
          <strong>No active ${esc(label)} right now.</strong>
          <div style="margin-top:6px;font-size:0.84rem;">Tap an Instant Post above or press ${state.activeMode === "sit" ? "+ Ask Company" : "+ New Trip"}.</div>
        </div>`;
      return;
    }
    els.feed.innerHTML = list.map(renderCard).join("");
  }

  /* ====================== OLD POSTS / HISTORY ====================== */
  async function loadHistory(openView = true) {
    if (openView) {
      state.viewMode = "history";
      renderViewVisibility();
    }
    state.historyLoading = true;
    renderHistory();

    try {
      const res = await fetch("/api/tmt/history");
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not load past posts");
      }
      state.historyItems = Array.isArray(data.history) ? data.history : [];
    } catch (err) {
      showToast(err.message || "Could not load history");
    } finally {
      state.historyLoading = false;
      renderHistory();
    }
  }

  function renderHistory() {
    if (!els.historySection) return;
    if (state.viewMode !== "history") return;

    const filterBtns = [
      { key: "all", label: "All Past" },
      { key: "tmt", label: "TMT" },
      { key: "tyt", label: "TYT" },
      { key: "sit", label: "SIT" },
      { key: "joined", label: "Someone Joined" },
    ]
      .map(
        (f) =>
          `<button type="button" class="tmt-filter-pill ${state.historyFilter === f.key ? "is-active" : ""}" data-history-filter="${esc(f.key)}">${esc(f.label)}</button>`
      )
      .join("");

    const filtered = state.historyItems.filter((item) => {
      if (state.historyFilter === "joined") return item.joinedCount > 0;
      if (
        state.historyFilter === "tmt" ||
        state.historyFilter === "tyt" ||
        state.historyFilter === "sit"
      ) {
        return item.mode === state.historyFilter;
      }
      return true;
    });

    let bodyHtml = "";
    if (state.historyLoading) {
      bodyHtml = `<div class="tmt-empty">Loading your past trips &amp; sits…</div>`;
    } else if (!filtered.length) {
      bodyHtml = `
        <div class="tmt-empty">
          <strong>No past posts match this filter yet.</strong>
          <div style="margin-top:6px;font-size:0.84rem;">Expired, closed, and joined trips or sits will appear here with who joined.</div>
        </div>`;
    } else {
      bodyHtml = `<div class="tmt-history-list">${filtered
        .map((item) => {
          const destTitle =
            item.destination === "Other" && item.customDestination
              ? item.customDestination
              : item.destination;
          const timeLabel = formatTime12(item.meetupTime);
          const statusCls =
            item.statusLabel === "Completed"
              ? "is-completed"
              : item.statusLabel === "Cancelled"
                ? "is-cancelled"
                : "";

          let peopleSection = "";
          if (item.isMine) {
            const reqRows =
              item.requests && item.requests.length
                ? item.requests
                    .map((r) => {
                      const pairKey = `${item.id}:${r.requester}`;
                      const isRatingOpen = state.historyRateKey === pairKey;
                      const rAvatar = safeImgUrl(
                        r.requesterAvatar,
                        "/Assets/media/defaultProfile.png"
                      );
                      const ratedBadge = r.myRatingForUser
                        ? `<span class="tmt-stars-display" title="Your rating">${"★".repeat(r.myRatingForUser.stars)}</span>`
                        : r.status === "accepted"
                          ? `<button type="button" class="tmt-mini-btn is-accept" data-open-history-rate="${esc(pairKey)}">Rate @${esc(r.requester)}</button>`
                          : `<span style="font-size:0.75rem;text-transform:capitalize;color:var(--t-muted);">${esc(r.status)}</span>`;

                      return `
                        <div class="tmt-companion-chip">
                          <div class="tmt-companion-id">
                            <img class="tmt-req-mini-avatar tmt-user-trigger" data-tmt-user="${esc(r.requester)}" src="${esc(rAvatar)}" alt="@${esc(r.requester)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';" />
                            <div>
                              <strong class="tmt-user-trigger" data-tmt-user="${esc(r.requester)}">@${esc(r.requester)}</strong>
                              <div style="font-size:0.74rem;color:var(--t-muted);">${r.status === "accepted" ? "Joined" : esc(r.status)}${r.exactDetails ? ` · Spot: ${esc(r.exactDetails)}` : ""}</div>
                            </div>
                          </div>
                          ${ratedBadge}
                          ${
                            isRatingOpen
                              ? renderInlineHistoryRateForm(
                                  item.id,
                                  r.requester
                                )
                              : ""
                          }
                        </div>`;
                    })
                    .join("")
                : `<div style="font-size:0.8rem;color:var(--t-muted);">No one requested this ${item.mode === "sit" ? "sit" : "trip"}.</div>`;

            peopleSection = `
              <div style="font-size:0.78rem;font-weight:700;color:var(--t-muted);">
                ${item.joinedCount > 0 ? `${item.joinedCount} companion(s) joined:` : "Outcome:"}
              </div>
              ${reqRows}`;
          } else {
            const pairKey = `${item.id}:${item.owner}`;
            const isRatingOpen = state.historyRateKey === pairKey;
            const hostAvatar = safeImgUrl(
              item.ownerAvatar,
              "/Assets/media/defaultProfile.png"
            );
            const myStatus = item.myRequest?.status || "pending";
            const canRateHost = myStatus === "accepted";

            peopleSection = `
              <div class="tmt-companion-chip">
                <div class="tmt-companion-id">
                  <img class="tmt-req-mini-avatar tmt-user-trigger" data-tmt-user="${esc(item.owner)}" src="${esc(hostAvatar)}" alt="@${esc(item.owner)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';" />
                  <div>
                    <span>Hosted by <strong class="tmt-user-trigger" data-tmt-user="${esc(item.owner)}">@${esc(item.owner)}</strong></span>
                    <div style="font-size:0.74rem;color:var(--t-muted);">Your request: ${esc(myStatus)}${item.myRequest?.exactDetails ? ` · Spot: ${esc(item.myRequest.exactDetails)}` : ""}</div>
                  </div>
                </div>
                ${
                  item.myRatingForOwner
                    ? `<span class="tmt-stars-display">${"★".repeat(item.myRatingForOwner.stars)}</span>`
                    : canRateHost
                      ? `<button type="button" class="tmt-mini-btn is-accept" data-open-history-rate="${esc(pairKey)}">Rate @${esc(item.owner)}</button>`
                      : ""
                }
                ${
                  isRatingOpen
                    ? renderInlineHistoryRateForm(item.id, item.owner)
                    : ""
                }
              </div>`;
          }

          return `
            <article class="tmt-history-card">
              <div class="tmt-history-top">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  ${renderModeChip(item.mode)}
                  <strong style="font-family:'Stack Sans Notch','Work Sans',sans-serif;color:var(--t-ink);font-size:1rem;">${esc(destTitle)}</strong>
                </div>
                <span class="tmt-status-tag ${statusCls}">${esc(item.statusLabel)}</span>
              </div>
              <div style="font-size:0.8rem;color:var(--t-muted);">
                ${esc(item.dateLabel)} · ${item.mode === "sit" ? `Until ${esc(timeLabel)}` : esc(timeLabel)}${item.meetupSpot ? ` · ${esc(item.meetupSpot)}` : ""} · ${item.isMine ? "Posted by you" : "You applied"}
              </div>
              ${peopleSection}
            </article>`;
        })
        .join("")}</div>`;
    }

    els.historySection.innerHTML = `
      <div class="tmt-panel-head">
        <div>
          <h2 class="tmt-panel-title">Old Posts &amp; Companions</h2>
          <p class="tmt-panel-sub">See past TMTs, TYTs &amp; SITs, who joined you, and rate companions.</p>
        </div>
        <button type="button" class="tmt-ghost-btn" data-back-to-feed>← Back to Live</button>
      </div>
      <div class="tmt-pill-row">${filterBtns}</div>
      ${bodyHtml}
    `;
  }

  function renderInlineHistoryRateForm(postId, targetUser) {
    const stars = [1, 2, 3, 4, 5]
      .map(
        (n) =>
          `<button type="button" class="tmt-star-btn ${state.historyRateStars >= n ? "is-on" : ""}" data-history-star="${n}">★</button>`
      )
      .join("");
    return `
      <div class="tmt-exact-form" style="margin-top:6px;">
        <div class="tmt-exact-label">Rate your experience with @${esc(targetUser)}</div>
        <div class="tmt-star-picker">${stars}</div>
        <input type="text" class="tmt-input" data-history-rate-comment="${esc(postId)}" placeholder="Short review (punctual, friendly, safe)..." maxlength="320" style="min-height:36px;font-size:0.8rem;" />
        <div class="tmt-actions-inline">
          <button type="button" class="tmt-mini-btn is-accept" data-submit-history-rate="${esc(postId)}" data-rate-target="${esc(targetUser)}">Submit Rating</button>
          <button type="button" class="tmt-mini-btn" data-cancel-history-rate>Cancel</button>
        </div>
      </div>`;
  }

  /* ====================== IN-PAGE TRUST PROFILE ====================== */
  async function openUserTrustProfile(username) {
    const clean = String(username || "").replace(/^@/, "").trim();
    if (!clean) return;

    if (state.viewMode !== "profile") {
      state.returnViewMode = state.viewMode;
    }
    state.viewMode = "profile";
    state.profileLoading = true;
    state.profileActivityFilter = "all";
    state.profileStars = 5;
    state.profileSelectedPostId = "";
    renderViewVisibility();
    renderUserTrustProfile();
    els.profileSection?.scrollIntoView({ behavior: "smooth", block: "start" });

    try {
      const res = await fetch(
        `/api/tmt/users/${encodeURIComponent(clean)}`
      );
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      if (!res.ok || !data.success || !data.profile) {
        throw new Error(data.error || "Could not load user profile");
      }
      state.profileData = data.profile;
      if (data.profile.ratablePosts && data.profile.ratablePosts.length) {
        state.profileSelectedPostId = data.profile.ratablePosts[0].postId;
        if (data.profile.ratablePosts[0].existingStars) {
          state.profileStars = data.profile.ratablePosts[0].existingStars;
        }
      }
    } catch (err) {
      showToast(err.message || "Could not load trust profile");
      state.profileData = null;
    } finally {
      state.profileLoading = false;
      renderUserTrustProfile();
    }
  }

  function renderUserTrustProfile() {
    if (!els.profileSection || state.viewMode !== "profile") return;

    if (state.profileLoading) {
      els.profileSection.innerHTML = `
        <div class="tmt-panel-head">
          <div><h2 class="tmt-panel-title">Loading Trust Profile…</h2></div>
          <button type="button" class="tmt-ghost-btn" data-close-trust-profile>← Back</button>
        </div>
        <div class="tmt-empty">Fetching TMTs, TYTs, SITs, and companion ratings…</div>`;
      return;
    }

    const p = state.profileData;
    if (!p) {
      els.profileSection.innerHTML = `
        <div class="tmt-panel-head">
          <div><h2 class="tmt-panel-title">Profile unavailable</h2></div>
          <button type="button" class="tmt-ghost-btn" data-close-trust-profile>← Back</button>
        </div>`;
      return;
    }

    const avatar = safeImgUrl(p.avatar, "/Assets/media/defaultProfile.png");
    const blogHref = p.isSelf
      ? "/userProfile"
      : safeInternalPath(p.blogUrl, `/modern/${encodeURIComponent(p.username)}`);
    const bioBits = [
      p.course ? p.course : "",
      p.year ? `Year ${p.year}` : "",
      p.slogan ? `"${p.slogan}"` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    const stats = p.stats || {};
    const avgLabel = stats.ratingCount
      ? `★ ${stats.avgRating} (${stats.ratingCount})`
      : "No ratings yet";

    // Rate section (only when viewer & profile user shared an accepted meetup)
    let rateSectionHtml = "";
    if (!p.isSelf && Array.isArray(p.ratablePosts) && p.ratablePosts.length) {
      const selectedPost =
        p.ratablePosts.find((x) => x.postId === state.profileSelectedPostId) ||
        p.ratablePosts[0];
      const postOptions = p.ratablePosts
        .map(
          (rp) =>
            `<option value="${esc(rp.postId)}" ${rp.postId === selectedPost.postId ? "selected" : ""}>${esc(rp.mode.toUpperCase())} · ${esc(rp.destination)} (${esc(rp.dateLabel || formatTime12(rp.meetupTime))})</option>`
        )
        .join("");
      const starsRow = [1, 2, 3, 4, 5]
        .map(
          (n) =>
            `<button type="button" class="tmt-star-btn ${state.profileStars >= n ? "is-on" : ""}" data-profile-star="${n}">★</button>`
        )
        .join("");

      rateSectionHtml = `
        <div class="tmt-rate-box">
          <div style="font-weight:700;font-size:0.88rem;color:var(--t-ink);">
            Leave Trust Rating for @${esc(p.username)}
          </div>
          <select id="tmtProfileRatePostSelect" class="tmt-select" style="min-height:38px;font-size:0.82rem;">
            ${postOptions}
          </select>
          <div class="tmt-star-picker">${starsRow}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input
              type="text"
              id="tmtProfileRateComment"
              class="tmt-input"
              style="flex:1 1 200px;min-height:38px;font-size:0.83rem;"
              placeholder="How was your trip or sit with @${esc(p.username)}?"
              value="${esc(selectedPost.existingComment || "")}"
              maxlength="320"
            />
            <button type="button" class="tmt-primary-btn" style="min-height:38px;" data-submit-profile-rating="${esc(p.username)}">
              ${selectedPost.existingStars ? "Update Rating" : "Save Rating"}
            </button>
          </div>
        </div>`;
    }

    // Companion ratings list
    const ratingsHtml =
      p.ratings && p.ratings.length
        ? `<div class="tmt-ratings-list">${p.ratings
            .map((r) => {
              const rAvatar = safeImgUrl(
                r.raterAvatar,
                "/Assets/media/defaultProfile.png"
              );
              return `
                <article class="tmt-rating-card">
                  <div class="tmt-history-top">
                    <div class="tmt-companion-id">
                      <img class="tmt-req-mini-avatar tmt-user-trigger" data-tmt-user="${esc(r.rater)}" src="${esc(rAvatar)}" alt="@${esc(r.rater)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';" />
                      <strong class="tmt-user-trigger" data-tmt-user="${esc(r.rater)}">@${esc(r.rater)}</strong>
                      ${renderModeChip(r.mode)}
                    </div>
                    <span class="tmt-stars-display" aria-label="${esc(r.stars)} out of 5 stars">${"★".repeat(r.stars)}${"☆".repeat(Math.max(0, 5 - r.stars))}</span>
                  </div>
                  ${r.comment ? `<div style="font-family:'Lora',serif;font-size:0.87rem;color:var(--t-ink);">"${esc(r.comment)}"</div>` : ""}
                  <div style="font-size:0.74rem;color:var(--t-muted);">${esc(r.timeLabel)}</div>
                </article>`;
            })
            .join("")}</div>`
        : `<div class="tmt-history-card" style="color:var(--t-muted);font-size:0.85rem;">No companion ratings yet. Accepted trips &amp; sits can be rated here after connecting.</div>`;

    // All TMTs, TYTs & SITs by user
    const actFilters = [
      { key: "all", label: `All (${stats.total || 0})` },
      { key: "tmt", label: `TMT (${stats.tmt || 0})` },
      { key: "tyt", label: `TYT (${stats.tyt || 0})` },
      { key: "sit", label: `SIT (${stats.sit || 0})` },
    ]
      .map(
        (f) =>
          `<button type="button" class="tmt-filter-pill ${state.profileActivityFilter === f.key ? "is-active" : ""}" data-profile-act-filter="${esc(f.key)}">${esc(f.label)}</button>`
      )
      .join("");

    const filteredActs = (p.activities || []).filter((a) =>
      state.profileActivityFilter === "all"
        ? true
        : a.mode === state.profileActivityFilter
    );

    const activitiesHtml = filteredActs.length
      ? `<div class="tmt-activity-list">${filteredActs
          .map(
            (a) => `
            <article class="tmt-history-card">
              <div class="tmt-history-top">
                <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
                  ${renderModeChip(a.mode)}
                  <strong style="color:var(--t-ink);">${esc(a.destination)}</strong>
                </div>
                <span class="tmt-status-tag ${a.statusLabel === "Completed" || a.statusLabel === "Joined" || a.isLive ? "is-completed" : a.statusLabel === "Cancelled" ? "is-cancelled" : ""}">${esc(a.statusLabel)}</span>
              </div>
              <div style="font-size:0.8rem;color:var(--t-muted);">
                ${esc(a.roleOption)}${a.meetupSpot ? ` · ${esc(a.meetupSpot)}` : ""}
              </div>
              <div style="font-size:0.76rem;color:var(--t-muted);display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;">
                <span>${esc(a.dateLabel)} · ${esc(formatTime12(a.meetupTime))}</span>
                <span>${a.joinedCount > 0 ? `${esc(a.joinedCount)} joined` : `${esc(a.requestsCount)} request(s)`}</span>
              </div>
            </article>`
          )
          .join("")}</div>`
      : `<div class="tmt-history-card" style="color:var(--t-muted);font-size:0.85rem;">No ${state.profileActivityFilter === "all" ? "" : `${esc(state.profileActivityFilter.toUpperCase())} `}posts found for @${esc(p.username)}.</div>`;

    els.profileSection.innerHTML = `
      <div class="tmt-panel-head">
        <div>
          <h2 class="tmt-panel-title">Companion Trust &amp; Activity</h2>
          <p class="tmt-panel-sub">Review past TMTs, TYTs, SITs, and peer ratings before accepting.</p>
        </div>
        <button type="button" class="tmt-ghost-btn" data-close-trust-profile>← Back</button>
      </div>

      <div class="tmt-trust-hero">
        <div class="tmt-trust-identity">
          <img class="tmt-trust-avatar" src="${esc(avatar)}" alt="@${esc(p.username)}" onerror="this.onerror=null;this.src='/Assets/media/defaultProfile.png';" />
          <div style="min-width:0;">
            <h3 class="tmt-trust-name">@${esc(p.username)}</h3>
            ${bioBits ? `<p class="tmt-trust-bio">${esc(bioBits)}</p>` : ""}
            ${p.aboutMe ? `<p class="tmt-trust-bio">${esc(p.aboutMe)}</p>` : ""}
          </div>
        </div>
        <a class="tmt-primary-btn" href="${esc(blogHref)}">Visit ${esc(p.username)}'s Blog</a>
      </div>

      <div class="tmt-trust-stats">
        <div class="tmt-stat-box">
          <div class="tmt-stat-val">${esc(avgLabel)}</div>
          <div class="tmt-stat-lbl">Companion Rating</div>
        </div>
        <div class="tmt-stat-box">
          <div class="tmt-stat-val">${esc(stats.total || 0)}</div>
          <div class="tmt-stat-lbl">Total Posts</div>
        </div>
        <div class="tmt-stat-box">
          <div class="tmt-stat-val">${esc(stats.completedWithCompany || 0)}</div>
          <div class="tmt-stat-lbl">With Company</div>
        </div>
        <div class="tmt-stat-box">
          <div class="tmt-stat-val">${esc(`${stats.tmt || 0} / ${stats.tyt || 0} / ${stats.sit || 0}`)}</div>
          <div class="tmt-stat-lbl">TMT / TYT / SIT</div>
        </div>
      </div>

      ${rateSectionHtml}

      <div class="tmt-subsec-title">Ratings from Companions (${esc(stats.ratingCount || 0)})</div>
      ${ratingsHtml}

      <div class="tmt-subsec-title">All TMTs, TYTs &amp; SITs for @${esc(p.username)}</div>
      <div class="tmt-pill-row">${actFilters}</div>
      ${activitiesHtml}
    `;
  }

  async function submitRating(postId, targetUser, stars, comment, fromView) {
    try {
      const res = await fetch(`/api/tmt/${encodeURIComponent(postId)}/rate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetUser, stars, comment }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not submit rating");
      }
      showToast(`Rated @${targetUser} ${stars}/5 ★`);
      state.historyRateKey = null;
      if (fromView === "profile") {
        await openUserTrustProfile(targetUser);
      } else {
        await loadHistory(false);
      }
    } catch (err) {
      showToast(err.message || "Rating failed");
    }
  }

  function parseInitialRouteHints() {
    const cleanPath = String(window.location.pathname || "")
      .toLowerCase()
      .replace(/\/+$/, "");

    if (cleanPath === "/tmt/tmt") {
      state.activeMode = "tmt";
    } else if (cleanPath === "/tmt/tyt") {
      state.activeMode = "tyt";
    } else if (cleanPath === "/tmt/sit") {
      state.activeMode = "sit";
    } else if (cleanPath === "/tmt/history") {
      state.pendingHistoryView = true;
    }

    const pathMatch = String(window.location.pathname || "").match(
      /^\/tmt\/([a-fA-F0-9]{24})\/?$/
    );
    if (pathMatch) state.deepLinkPostId = pathMatch[1];

    try {
      const url = new URL(window.location.href);
      const post = url.searchParams.get("post") || "";
      if (/^[a-fA-F0-9]{24}$/.test(post.trim())) {
        state.deepLinkPostId = post.trim();
      }
      const mode = String(url.searchParams.get("mode") || "").trim().toLowerCase();
      if (mode === "tmt" || mode === "tyt" || mode === "sit") {
        state.activeMode = mode;
      }
      if (url.searchParams.get("view") === "history") {
        state.pendingHistoryView = true;
      }
      const oneClick = String(url.searchParams.get("oneClick") || "").trim();
      if (oneClick) {
        state.pendingOneClick = {
          dest: oneClick,
          mode: mode === "tyt" || mode === "sit" ? mode : "tmt",
        };
      }
      if (url.searchParams.get("openCompose") === "1") {
        state.pendingOpenCompose = true;
      }
      const profile = String(url.searchParams.get("profile") || "").trim();
      if (profile) {
        state.pendingProfileUser = profile;
      }
      if (oneClick || url.searchParams.get("openCompose") === "1") {
        url.searchParams.delete("oneClick");
        url.searchParams.delete("openCompose");
        const cleanSearch = url.searchParams.toString();
        window.history.replaceState(
          null,
          "",
          `${url.pathname}${cleanSearch ? `?${cleanSearch}` : ""}`
        );
      }
    } catch {
      // ignore invalid URL
    }
  }

  function focusDeepLinkedPost() {
    const targetId = state.deepLinkPostId;
    if (!targetId) return;
    state.deepLinkPostId = "";

    const found = state.posts.find((p) => p.id === targetId);
    if (!found) {
      showToast("This post has expired or closed. Check Old Posts to view history.");
      return;
    }

    if (found.mode && found.mode !== state.activeMode) {
      state.activeMode = found.mode;
      syncModeTabs();
    }
    state.viewMode = "feed";
    renderViewVisibility();
    state.expandedDetailIds.add(targetId);
    renderFeed();

    requestAnimationFrame(() => {
      const card = els.feed?.querySelector(
        `[data-post-id="${CSS.escape(targetId)}"]`
      );
      if (card) {
        card.scrollIntoView({ behavior: "smooth", block: "center" });
        card.style.outline = "2px solid #8b5cf6";
        card.style.outlineOffset = "3px";
        setTimeout(() => {
          card.style.outline = "";
          card.style.outlineOffset = "";
        }, 3200);
      }
    });
  }

  async function loadState() {
    try {
      const res = await fetch("/api/tmt/state");
      if (res.status === 401) {
        window.location.href = "/login";
        return;
      }
      const data = await res.json();
      if (!data.success) return;
      if (data.user) state.user = data.user;
      state.posts = Array.isArray(data.posts) ? data.posts : [];
      renderImageChooser();
      renderFeed();
      focusDeepLinkedPost();

      if (state.pendingOneClick) {
        const oc = state.pendingOneClick;
        state.pendingOneClick = null;
        await handleOneClickTemplate(oc.dest, null, oc.mode);
      } else if (state.pendingHistoryView) {
        state.pendingHistoryView = false;
        await loadHistory(true);
      } else if (state.pendingProfileUser) {
        const uname = state.pendingProfileUser;
        state.pendingProfileUser = "";
        await openUserTrustProfile(uname);
      } else if (state.pendingOpenCompose) {
        state.pendingOpenCompose = false;
        openComposer(state.activeMode);
      }
    } catch (err) {
      console.error("[tmt] load error:", err);
    }
  }

  function wireSuggestions() {
    if (!window.MMUNSearchSuggest || !els.searchInput) return;
    const baseKeywords = [
      "Dinner",
      "Lunch",
      "Breakfast",
      "Mabs",
      "Class",
      "CAT",
      "EXAM",
      "Library",
      "Student Centre",
      "Cafeteria",
      "Gazebo",
    ];
    window.MMUNSearchSuggest.attach({
      input: els.searchInput,
      anchor: els.searchInput.closest(".tmt-search-wrap") || els.searchInput,
      getSuggestions: (q) => {
        const term = String(q || "").trim().toLowerCase();
        const items = [];
        const seen = new Set();

        state.posts
          .filter(
            (p) =>
              (p.meetupAtMs || 0) > Date.now() && p.mode === state.activeMode
          )
          .forEach((p) => {
            const dest =
              p.destination === "Other" && p.customDestination
                ? p.customDestination
                : p.destination;
            const key = `${dest}|${p.owner}`;
            if (seen.has(key)) return;
            const hay = `${dest} ${p.meetupSpot} ${p.owner}`.toLowerCase();
            if (!term || hay.includes(term)) {
              seen.add(key);
              items.push({
                label: dest,
                sublabel: `@${p.owner} · ${formatTime12(p.meetupTime)}`,
                badge: p.mode.toUpperCase(),
                value: dest,
              });
            }
          });

        baseKeywords.forEach((kw) => {
          if (!term || kw.toLowerCase().includes(term)) {
            items.push({
              label: kw,
              sublabel: "Quick place",
              badge: "Preset",
              value: kw,
            });
          }
        });

        return items.slice(0, 7);
      },
      onSelect: (item) => {
        state.searchQuery = item.value;
        els.searchInput.value = item.value;
        els.clearSearchBtn?.classList.remove("hidden");
        renderFeed();
      },
    });
  }

  function switchFeedTab(nextMode) {
    state.activeMode = nextMode;
    state.viewMode = "feed";
    syncModeTabs();
    renderViewVisibility();
    renderFeed();
  }

  function wireEvents() {
    els.tabTmtBtn?.addEventListener("click", () => switchFeedTab("tmt"));
    els.tabTytBtn?.addEventListener("click", () => switchFeedTab("tyt"));
    els.tabSitBtn?.addEventListener("click", () => switchFeedTab("sit"));

    els.historyBtn?.addEventListener("click", () => {
      if (state.viewMode === "history") {
        state.viewMode = "feed";
        renderViewVisibility();
        renderFeed();
      } else {
        loadHistory(true);
      }
    });

    els.addTmtBtn?.addEventListener("click", () => {
      if (els.composerPanel?.classList.contains("hidden")) {
        openComposer(state.activeMode);
      } else {
        closeComposer();
      }
    });

    els.closeComposerBtn?.addEventListener("click", closeComposer);

    els.composerModeBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = btn.dataset.composerMode;
        state.composerMode =
          m === "tyt" ? "tyt" : m === "sit" ? "sit" : "tmt";
        syncComposerModeUI();
        const slot = getUpcomingSlot(state.composerMode === "sit" ? 120 : 30);
        if (els.timeInput) {
          els.timeInput.value = slot.meetupTime;
          if (typeof els.timeInput._sdtSync === "function") {
            els.timeInput._sdtSync();
          }
        }
      });
    });

    els.destBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.dest || "";
        state.selectedDest = chosen;
        els.destBtns.forEach((b) =>
          b.classList.toggle("is-active", b === btn)
        );
        if (chosen === "Other") {
          els.otherDestWrap?.classList.remove("hidden");
          els.otherDestInput?.focus();
        } else {
          els.otherDestWrap?.classList.add("hidden");
        }
        els.step1Choice?.classList.remove("hidden");
        setComposerError("");
        updateStep2Question();
      });
    });

    els.otherDestInput?.addEventListener("input", updateStep2Question);

    els.addDetailsBtn?.addEventListener("click", () => {
      setComposerError("");
      if (!state.selectedDest) {
        setComposerError(
          state.composerMode === "sit"
            ? "Pick where you are sitting first."
            : "Pick where to go first."
        );
        return;
      }
      if (
        state.selectedDest === "Other" &&
        !(els.otherDestInput?.value || "").trim()
      ) {
        setComposerError("Type the place.");
        els.otherDestInput?.focus();
        return;
      }
      updateStep2Question();
      renderImageChooser();
      els.step1?.classList.add("hidden");
      els.step2?.classList.remove("hidden");
    });

    els.backToStep1Btn?.addEventListener("click", () => {
      els.step2?.classList.add("hidden");
      els.step1?.classList.remove("hidden");
      setComposerError("");
    });

    els.roleSelect?.addEventListener("change", () => {
      if (els.roleSelect.value === "Other") {
        els.customRoleWrap?.classList.remove("hidden");
        els.customRoleInput?.focus();
      } else {
        els.customRoleWrap?.classList.add("hidden");
      }
    });

    els.imageChoices?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-img-url]");
      if (!btn) return;
      state.selectedPostImage = btn.dataset.imgUrl || "";
      renderImageChooser();
    });

    els.postNowBtn?.addEventListener("click", () => publishFromComposer(false));
    els.publishStep2Btn?.addEventListener("click", () =>
      publishFromComposer(true)
    );

    els.templateBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const dest = btn.dataset.quickTemplate;
        if (dest) handleOneClickTemplate(dest, btn);
      });
    });

    els.destFilterSelect?.addEventListener("change", (e) => {
      state.destFilter = e.target.value || "all";
      renderFeed();
    });

    els.searchInput?.addEventListener("input", () => {
      state.searchQuery = els.searchInput.value;
      els.clearSearchBtn?.classList.toggle("hidden", !state.searchQuery);
      renderFeed();
    });

    els.clearSearchBtn?.addEventListener("click", () => {
      state.searchQuery = "";
      if (els.searchInput) els.searchInput.value = "";
      els.clearSearchBtn?.classList.add("hidden");
      renderFeed();
    });

    // Global in-page trigger whenever any profile pic or username on tmt page is clicked
    (els.pageRoot || document).addEventListener("click", (e) => {
      const userTrigger = e.target.closest("[data-tmt-user]");
      if (userTrigger) {
        e.preventDefault();
        e.stopPropagation();
        const uname = userTrigger.dataset.tmtUser;
        if (uname) openUserTrustProfile(uname);
      }
    });

    // Feed card interactions
    els.feed?.addEventListener("click", (e) => {
      if (e.target.closest("[data-tmt-user]")) return;

      const toggleDet = e.target.closest("[data-toggle-tmt-details]");
      if (toggleDet) {
        const pid = toggleDet.dataset.toggleTmtDetails;
        if (state.expandedDetailIds.has(pid))
          state.expandedDetailIds.delete(pid);
        else state.expandedDetailIds.add(pid);
        renderFeed();
        return;
      }

      const openBtn = e.target.closest("[data-open-req]");
      if (openBtn) {
        state.expandedReqPostId = openBtn.dataset.openReq;
        renderFeed();
        const input = els.feed.querySelector(
          `[data-req-msg-input="${CSS.escape(state.expandedReqPostId)}"]`
        );
        input?.focus();
        return;
      }

      const closeBtn = e.target.closest("[data-close-req]");
      if (closeBtn) {
        state.expandedReqPostId = null;
        renderFeed();
        return;
      }

      const justBtn = e.target.closest("[data-just-req]");
      if (justBtn) {
        sendRequest(justBtn.dataset.justReq, "");
        return;
      }

      const submitBtn = e.target.closest("[data-submit-req]");
      if (submitBtn) {
        const pid = submitBtn.dataset.submitReq;
        const input = els.feed.querySelector(
          `[data-req-msg-input="${CSS.escape(pid)}"]`
        );
        sendRequest(pid, input ? input.value : "");
        return;
      }

      const openAcceptBtn = e.target.closest("[data-open-accept-form]");
      if (openAcceptBtn) {
        const pairKey = openAcceptBtn.dataset.openAcceptForm;
        state.pendingAcceptKey = pairKey;
        renderFeed();
        const exactInput = els.feed.querySelector(
          `[data-exact-input="${CSS.escape(pairKey)}"]`
        );
        exactInput?.focus();
        return;
      }

      if (e.target.closest("[data-cancel-accept-form]")) {
        state.pendingAcceptKey = null;
        renderFeed();
        return;
      }

      const confirmAcceptBtn = e.target.closest("[data-confirm-accept]");
      if (confirmAcceptBtn) {
        const pairKey = confirmAcceptBtn.dataset.confirmAccept || "";
        const [postId, reqId] = pairKey.split(":");
        const exactInput = els.feed.querySelector(
          `[data-exact-input="${CSS.escape(pairKey)}"]`
        );
        const exactVal = exactInput ? exactInput.value.trim() : "";
        const postObj = state.posts.find((x) => x.id === postId);
        if (postObj?.mode === "sit" && !exactVal) {
          showToast("Enter exact seat/spot details so they can find you!");
          exactInput?.focus();
          return;
        }
        respondToRequest(postId, reqId, "accepted", exactVal);
        return;
      }

      const declineBtn = e.target.closest("[data-decline-req]");
      if (declineBtn) {
        const [postId, reqId] = (declineBtn.dataset.declineReq || "").split(":");
        if (postId && reqId) {
          respondToRequest(postId, reqId, "declined", "");
        }
        return;
      }

      const cancelBtn = e.target.closest("[data-cancel-post]");
      if (cancelBtn) {
        cancelPost(cancelBtn.dataset.cancelPost);
      }
    });

    // History view interactions
    els.historySection?.addEventListener("click", (e) => {
      if (e.target.closest("[data-tmt-user]")) return;

      if (e.target.closest("[data-back-to-feed]")) {
        state.viewMode = "feed";
        renderViewVisibility();
        renderFeed();
        return;
      }

      const filterBtn = e.target.closest("[data-history-filter]");
      if (filterBtn) {
        state.historyFilter = filterBtn.dataset.historyFilter || "all";
        renderHistory();
        return;
      }

      const openRate = e.target.closest("[data-open-history-rate]");
      if (openRate) {
        state.historyRateKey = openRate.dataset.openHistoryRate;
        state.historyRateStars = 5;
        renderHistory();
        return;
      }

      if (e.target.closest("[data-cancel-history-rate]")) {
        state.historyRateKey = null;
        renderHistory();
        return;
      }

      const starBtn = e.target.closest("[data-history-star]");
      if (starBtn) {
        state.historyRateStars = Number(starBtn.dataset.historyStar || 5);
        renderHistory();
        return;
      }

      const submitRate = e.target.closest("[data-submit-history-rate]");
      if (submitRate) {
        const postId = submitRate.dataset.submitHistoryRate;
        const targetUser = submitRate.dataset.rateTarget;
        const cmtEl = els.historySection.querySelector(
          `[data-history-rate-comment="${CSS.escape(postId)}"]`
        );
        submitRating(
          postId,
          targetUser,
          state.historyRateStars,
          cmtEl ? cmtEl.value.trim() : "",
          "history"
        );
      }
    });

    // In-page User Trust Profile interactions
    els.profileSection?.addEventListener("click", (e) => {
      if (e.target.closest("[data-tmt-user]")) return;

      if (e.target.closest("[data-close-trust-profile]")) {
        state.viewMode =
          state.returnViewMode === "history" ? "history" : "feed";
        renderViewVisibility();
        if (state.viewMode === "history") renderHistory();
        else renderFeed();
        return;
      }

      const actFilterBtn = e.target.closest("[data-profile-act-filter]");
      if (actFilterBtn) {
        state.profileActivityFilter =
          actFilterBtn.dataset.profileActFilter || "all";
        renderUserTrustProfile();
        return;
      }

      const starBtn = e.target.closest("[data-profile-star]");
      if (starBtn) {
        state.profileStars = Number(starBtn.dataset.profileStar || 5);
        renderUserTrustProfile();
        return;
      }

      const submitBtn = e.target.closest("[data-submit-profile-rating]");
      if (submitBtn) {
        const targetUser = submitBtn.dataset.submitProfileRating;
        const sel = document.getElementById("tmtProfileRatePostSelect");
        const cmt = document.getElementById("tmtProfileRateComment");
        const postId = sel ? sel.value : state.profileSelectedPostId;
        if (!postId) return;
        submitRating(
          postId,
          targetUser,
          state.profileStars,
          cmt ? cmt.value.trim() : "",
          "profile"
        );
      }
    });

    els.profileSection?.addEventListener("change", (e) => {
      if (e.target && e.target.id === "tmtProfileRatePostSelect") {
        state.profileSelectedPostId = e.target.value;
        const match = state.profileData?.ratablePosts?.find(
          (x) => x.postId === state.profileSelectedPostId
        );
        if (match) {
          state.profileStars = match.existingStars || 5;
        }
        renderUserTrustProfile();
      }
    });
  }

  function startExpiryWatcher() {
    setInterval(() => {
      const changed = pruneExpiredClientPosts();
      if (changed && state.viewMode === "feed") {
        renderFeed();
        return;
      }
      document
        .querySelectorAll(".tmt-countdown[data-meetup-ms]")
        .forEach((el) => {
          const ms = Number(el.dataset.meetupMs || 0);
          const mode = el.dataset.mode || "tmt";
          if (ms > 0) {
            el.textContent = formatRemaining(ms, mode);
          }
        });
    }, 15000);
  }

  function init() {
    parseInitialRouteHints();
    initTheme();
    syncModeTabs();
    renderViewVisibility();
    wireEvents();
    wireSuggestions();
    loadState();
    startExpiryWatcher();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
