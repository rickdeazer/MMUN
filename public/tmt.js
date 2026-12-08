(function () {
  "use strict";

  const THEME_STORAGE_KEY = "mmun_theme_mode";

  const state = {
    activeMode: "tmt",
    composerMode: "tmt",
    destFilter: "all",
    searchQuery: "",
    selectedDest: "",
    selectedPostImage: "",
    expandedReqPostId: null,
    expandedDetailIds: new Set(),
    deepLinkPostId: "",
    submitting: false,
    user: {
      username: "",
      profileLink: "/mediafiles/defaultProfile.png",
      hasUploadedImages: false,
      uploadedImages: [],
    },
    posts: [],
  };

  const els = {
    tabTmtBtn: document.getElementById("tabTmtBtn"),
    tabTytBtn: document.getElementById("tabTytBtn"),
    addTmtBtn: document.getElementById("addTmtBtn"),
    heroTitle: document.getElementById("tmtHeroTitle"),
    heroDesc: document.getElementById("tmtHeroDesc"),
    searchInput: document.getElementById("TMT-SEARCH"),
    clearSearchBtn: document.getElementById("clearTmtSearch"),
    templateBtns: document.querySelectorAll("[data-quick-template]"),
    destFilterSelect: document.getElementById("tmtDestFilterSelect"),
    composerPanel: document.getElementById("tmtComposerPanel"),
    closeComposerBtn: document.getElementById("closeComposerBtn"),
    composerModeBtns: document.querySelectorAll("[data-composer-mode]"),
    step1: document.getElementById("tmtStep1"),
    step1Prompt: document.getElementById("tmtStep1Prompt"),
    destBtns: document.querySelectorAll("#tmtDestGrid .tmt-dest-btn"),
    otherDestWrap: document.getElementById("tmtOtherDestWrap"),
    otherDestInput: document.getElementById("tmtOtherDestInput"),
    timeInput: document.getElementById("tmtTimeInput"),
    step1Choice: document.getElementById("tmtStep1Choice"),
    addDetailsBtn: document.getElementById("tmtAddDetailsBtn"),
    postNowBtn: document.getElementById("tmtPostNowBtn"),
    step2: document.getElementById("tmtStep2"),
    roleQuestion: document.getElementById("tmtRoleQuestion"),
    roleSelect: document.getElementById("tmtRoleSelect"),
    customRoleWrap: document.getElementById("tmtCustomRoleWrap"),
    customRoleInput: document.getElementById("tmtCustomRoleInput"),
    spotInput: document.getElementById("tmtSpotInput"),
    imageChooserGroup: document.getElementById("tmtImageChooserGroup"),
    imageChoices: document.getElementById("tmtImageChoices"),
    backToStep1Btn: document.getElementById("tmtBackToStep1Btn"),
    publishStep2Btn: document.getElementById("tmtPublishStep2Btn"),
    composerError: document.getElementById("tmtComposerError"),
    feed: document.getElementById("tmt-feed"),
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

  function safeImgUrl(raw, fallback = "/mediafiles/defaultProfile.png") {
    const val = String(raw || "").trim();
    if (!val) return fallback;
    if (val.startsWith("/") && !val.startsWith("//")) return val;
    try {
      const u = new URL(val);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {}
    return fallback;
  }

  function showToast(msg) {
    document.querySelectorAll(".tmt-toast").forEach((t) => t.remove());
    const toast = document.createElement("div");
    toast.className = "tmt-toast";
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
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

  function formatRemaining(ms) {
    const diff = ms - Date.now();
    if (diff <= 0) return "Expired";
    const mins = Math.ceil(diff / 60000);
    if (mins < 60) return `In ${mins}m`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return rem ? `In ${hrs}h ${rem}m` : `In ${hrs}h`;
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
    localStorage.setItem(THEME_STORAGE_KEY, isLight ? "simple-light" : "simple-dark");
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
      const currentlyLight = document.documentElement.classList.contains("simple-light");
      applyTheme(currentlyLight ? "tmt-dark" : "simple-light");
    });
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
    if (els.heroTitle && els.heroDesc) {
      if (state.activeMode === "tyt") {
        els.heroTitle.textContent = "Take You To · Offer a Walk";
        els.heroDesc.textContent = "Browse comrades heading out soon or offer to walk someone safely to Dinner, Class, CATs, or Mabs.";
      } else {
        els.heroTitle.textContent = "Take Me To · Campus Walks";
        els.heroDesc.textContent = "Find someone walking to Dinner, Class, CATs, or Mabs right now—or launch a 1-tap request in 30 mins.";
      }
    }
  }

  function syncComposerModeUI() {
    els.composerModeBtns.forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.composerMode === state.composerMode);
    });
    if (els.step1Prompt) {
      els.step1Prompt.textContent =
        state.composerMode === "tyt"
          ? "Where can you take someone?"
          : "Where do you want to be taken to?";
    }
    updateStep2Question();
  }

  function updateStep2Question() {
    if (!els.roleQuestion) return;
    const dest =
      state.selectedDest === "Other"
        ? (els.otherDestInput?.value || "").trim() || "there"
        : state.selectedDest || "there";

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

    if (!state.selectedPostImage || !images.includes(state.selectedPostImage)) {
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
    if (els.roleSelect) els.roleSelect.value = "Only take me";
    els.customRoleWrap?.classList.add("hidden");
    if (els.customRoleInput) els.customRoleInput.value = "";
    if (els.spotInput) els.spotInput.value = "";

    const slot = getUpcomingSlot(30);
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
      renderFeed();
      return data.post;
    } finally {
      state.submitting = false;
    }
  }

  async function publishFromComposer(includeDetails) {
    setComposerError("");
    if (!state.selectedDest) {
      setComposerError("Pick where to go first.");
      return;
    }
    const customDestination =
      state.selectedDest === "Other" ? (els.otherDestInput?.value || "").trim() : "";
    if (state.selectedDest === "Other" && !customDestination) {
      setComposerError("Type the destination.");
      els.otherDestInput?.focus();
      return;
    }

    const meetupTime = (els.timeInput?.value || "").trim();
    const meetupAt = resolveMeetupIsoFromTimeInput(meetupTime);
    if (!meetupTime || !meetupAt) {
      setComposerError("Choose a valid meetup time.");
      return;
    }

    const roleOption = includeDetails
      ? els.roleSelect?.value || "Only take me"
      : "Only take me";
    const customRole =
      includeDetails && roleOption === "Other"
        ? (els.customRoleInput?.value || "").trim()
        : "";
    const meetupSpot = includeDetails ? (els.spotInput?.value || "").trim() : "";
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
        showToast(`Posted · active until ${formatTime12(created.meetupTime)}`);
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

  async function handleOneClickTemplate(destName, triggerBtn) {
    const slot = getUpcomingSlot(30);
    const prevText = triggerBtn.textContent;
    triggerBtn.disabled = true;
    triggerBtn.textContent = `${destName}…`;

    try {
      const created = await submitTmtPost({
        mode: state.activeMode,
        destination: destName,
        meetupTime: slot.meetupTime,
        meetupAt: slot.meetupAt,
        roleOption: "Only take me",
        postImage:
          state.user.hasUploadedImages && state.user.uploadedImages[0]
            ? state.user.uploadedImages[0]
            : state.user.profileLink,
      });
      if (created) {
        showToast(
          `${created.mode.toUpperCase()} posted · ${destName} at ${formatTime12(created.meetupTime)}`
        );
      }
    } catch (err) {
      showToast(err.message || "Could not post template");
    } finally {
      triggerBtn.disabled = false;
      triggerBtn.textContent = prevText;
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
      showToast(`Wait till ${formatTime12(data.post.meetupTime)} for @${data.post.owner} to react`);
    } catch (err) {
      showToast(err.message || "Request failed");
      await loadState();
    }
  }

  async function respondToRequest(postId, reqId, status) {
    try {
      const res = await fetch(
        `/api/tmt/${encodeURIComponent(postId)}/requests/${encodeURIComponent(reqId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not update request");
      }
      upsertPost(data.post);
      renderFeed();
      showToast(status === "accepted" ? "Request accepted" : "Request declined");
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

  function renderCard(p) {
    const destTitle =
      p.destination === "Other" && p.customDestination
        ? p.customDestination
        : p.destination;
    const roleLabel =
      p.roleOption === "Other" && p.customRole ? p.customRole : p.roleOption;
    const modeTag = p.mode === "tyt" ? "TYT · Offering Walk" : "TMT · Needs Company";
    const timeLabel = formatTime12(p.meetupTime);
    const countdown = formatRemaining(p.meetupAtMs);
    const isExpanded = state.expandedDetailIds.has(p.id);
    const ownerAvatar = safeImgUrl(p.ownerAvatar, "/mediafiles/defaultProfile.png");
    const safeBgAvatar = ownerAvatar.replace(/["'()\\]/g, "");
    const customPhoto = p.postImage && p.postImage !== p.ownerAvatar ? safeImgUrl(p.postImage, "") : "";

    let primaryControl = "";
    let extraInteractive = "";

    if (p.isMine) {
      const reqItems =
        p.requests && p.requests.length
          ? p.requests
              .map(
                (r) => `
              <div class="tmt-owner-req-item">
                <div style="min-width:0;flex:1;">
                  <strong class="mmun-profile-link" data-profile-user="${esc(r.requester)}">@${esc(r.requester)}</strong>
                  ${r.message ? `<div style="opacity:.82;">${esc(r.message)}</div>` : ""}
                </div>
                <div class="tmt-actions-inline">
                  ${
                    r.status === "pending"
                      ? `<button type="button" class="tmt-mini-btn is-accept" data-resp-status="accepted" data-post-id="${esc(p.id)}" data-req-id="${esc(r.id)}">Accept</button>
                         <button type="button" class="tmt-mini-btn" data-resp-status="declined" data-post-id="${esc(p.id)}" data-req-id="${esc(r.id)}">Decline</button>`
                      : `<span style="font-weight:700;text-transform:capitalize;">${esc(r.status)}</span>`
                  }
                </div>
              </div>`
              )
              .join("")
          : `<div style="font-size:0.78rem;color:#cbd5e1;">No requests yet.</div>`;

      primaryControl = `<button type="button" class="tmt-ghost-btn" style="flex:1;" data-cancel-post="${esc(p.id)}">Cancel Trip</button>`;
      extraInteractive = `<div class="tmt-owner-reqs">${reqItems}</div>`;
    } else if (p.myRequest) {
      if (p.myRequest.status === "accepted") {
        primaryControl = `<a class="tmt-primary-btn" style="flex:1;" href="/chats?user=${encodeURIComponent(p.owner)}">Message @${esc(p.owner)}</a>`;
        extraInteractive = `<div class="tmt-wait-note is-accepted">Accepted · Meet <span class="mmun-profile-link" data-profile-user="${esc(p.owner)}">@${esc(p.owner)}</span> at ${esc(timeLabel)}</div>`;
      } else if (p.myRequest.status === "declined") {
        primaryControl = `<span class="tmt-wait-note is-declined" style="flex:1;">Declined</span>`;
      } else {
        primaryControl = `<span class="tmt-wait-note" style="flex:1;">Requested · Wait till ${esc(timeLabel)}</span>`;
      }
    } else if (state.expandedReqPostId === p.id) {
      extraInteractive = `
        <input
          type="text"
          class="tmt-input"
          style="min-height:38px;font-size:0.82rem;"
          data-req-msg-input="${esc(p.id)}"
          placeholder="Optional note (e.g. Meet at gate?)"
          maxlength="400"
        />
        <div class="tmt-actions-inline">
          <button type="button" class="tmt-primary-btn" style="min-height:38px;flex:1;" data-submit-req="${esc(p.id)}">Send Request</button>
          <button type="button" class="tmt-ghost-btn" style="min-height:38px;" data-just-req="${esc(p.id)}">Quick Send</button>
          <button type="button" class="tmt-ghost-btn" style="min-height:38px;" data-close-req="${esc(p.id)}">✕</button>
        </div>`;
    } else {
      primaryControl = `<button type="button" class="tmt-primary-btn" style="flex:1;" data-open-req="${esc(p.id)}">${p.mode === "tyt" ? "Join Walk" : "Take Me"}</button>`;
    }

    return `
      <article class="tmt-card has-avatar-bg ${isExpanded ? "is-expanded" : ""}" data-post-id="${esc(p.id)}" style="--tmt-card-bg-img: url('${esc(safeBgAvatar)}');">
        <div class="tmt-card-body">
          <div class="tmt-user-row">
            <div class="tmt-user-id">
              <span class="tmt-username mmun-profile-link" data-profile-user="${esc(p.owner)}">@${esc(p.owner)}</span>
            </div>
            <span class="tmt-countdown" data-meetup-ms="${Number(p.meetupAtMs || 0)}">${esc(countdown)}</span>
          </div>

          <div class="tmt-card-header-line">
            <h3 class="tmt-card-dest">${esc(destTitle)}</h3>
            <span class="tmt-card-time">${esc(timeLabel)}</span>
          </div>

          <p class="tmt-card-short-plan">${esc(roleLabel)}${p.meetupSpot ? ` · ${esc(p.meetupSpot)}` : ""}</p>

          <div class="tmt-card-extra">
            ${customPhoto ? `<img class="tmt-card-photo" src="${esc(customPhoto)}" alt="${esc(destTitle)}" loading="lazy" />` : ""}
            <div class="tmt-details-line">
              <div><strong>Mode:</strong> ${esc(modeTag)}</div>
              <div><strong>Plan:</strong> ${esc(roleLabel)}</div>
              ${p.meetupSpot ? `<div><strong>Meetup Spot:</strong> ${esc(p.meetupSpot)}</div>` : ""}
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
      if (state.destFilter !== "all" && p.destination !== state.destFilter) return false;
      if (q) {
        const hay = `${p.destination} ${p.customDestination} ${p.meetupSpot} ${p.roleOption} ${p.customRole} ${p.owner}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFeed() {
    if (!els.feed) return;
    const list = getFilteredPosts();
    if (!list.length) {
      els.feed.innerHTML = `
        <div class="tmt-empty">
          <strong>No active ${state.activeMode === "tyt" ? "TYT" : "TMT"} trips right now.</strong>
          <div style="margin-top:6px;font-size:0.84rem;">Tap an Instant Post destination above or press + New Trip.</div>
        </div>`;
      return;
    }
    els.feed.innerHTML = list.map(renderCard).join("");
  }

  function getInitialDeepLinkPostId() {
    const pathMatch = String(window.location.pathname || "").match(/^\/tmt\/([a-fA-F0-9]{24})\/?$/);
    if (pathMatch) return pathMatch[1];
    try {
      const param = new URLSearchParams(window.location.search).get("post") || "";
      if (/^[a-fA-F0-9]{24}$/.test(param.trim())) return param.trim();
    } catch {
      // ignore invalid URL
    }
    return "";
  }

  function focusDeepLinkedPost() {
    const targetId = state.deepLinkPostId;
    if (!targetId) return;
    state.deepLinkPostId = "";

    const found = state.posts.find((p) => p.id === targetId);
    if (!found) {
      showToast("This trip post has expired or closed.");
      return;
    }

    if (found.mode && found.mode !== state.activeMode) {
      state.activeMode = found.mode;
      syncModeTabs();
    }
    state.expandedDetailIds.add(targetId);
    renderFeed();

    requestAnimationFrame(() => {
      const card = els.feed?.querySelector(`[data-post-id="${CSS.escape(targetId)}"]`);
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
    } catch (err) {
      console.error("[tmt] load error:", err);
    }
  }

  function wireSuggestions() {
    if (!window.MMUNSearchSuggest || !els.searchInput) return;
    const baseKeywords = ["Dinner", "Lunch", "Breakfast", "Mabs", "Class", "CAT", "EXAM"];
    window.MMUNSearchSuggest.attach({
      input: els.searchInput,
      anchor: els.searchInput.closest(".tmt-search-wrap") || els.searchInput,
      getSuggestions: (q) => {
        const term = String(q || "").trim().toLowerCase();
        const items = [];
        const seen = new Set();

        state.posts
          .filter((p) => (p.meetupAtMs || 0) > Date.now() && p.mode === state.activeMode)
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
              sublabel: "Quick destination",
              badge: "Template",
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

  function wireEvents() {
    els.tabTmtBtn?.addEventListener("click", () => {
      state.activeMode = "tmt";
      syncModeTabs();
      renderFeed();
    });

    els.tabTytBtn?.addEventListener("click", () => {
      state.activeMode = "tyt";
      syncModeTabs();
      renderFeed();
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
        state.composerMode = btn.dataset.composerMode === "tyt" ? "tyt" : "tmt";
        syncComposerModeUI();
      });
    });

    els.destBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const chosen = btn.dataset.dest || "";
        state.selectedDest = chosen;
        els.destBtns.forEach((b) => b.classList.toggle("is-active", b === btn));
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
        setComposerError("Pick where to go first.");
        return;
      }
      if (state.selectedDest === "Other" && !(els.otherDestInput?.value || "").trim()) {
        setComposerError("Type the destination.");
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
    els.publishStep2Btn?.addEventListener("click", () => publishFromComposer(true));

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

    els.feed?.addEventListener("click", (e) => {
      const toggleDet = e.target.closest("[data-toggle-tmt-details]");
      if (toggleDet) {
        const pid = toggleDet.dataset.toggleTmtDetails;
        if (state.expandedDetailIds.has(pid)) state.expandedDetailIds.delete(pid);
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
        const input = els.feed.querySelector(`[data-req-msg-input="${CSS.escape(pid)}"]`);
        sendRequest(pid, input ? input.value : "");
        return;
      }

      const respBtn = e.target.closest("[data-resp-status]");
      if (respBtn) {
        respondToRequest(
          respBtn.dataset.postId,
          respBtn.dataset.reqId,
          respBtn.dataset.respStatus
        );
        return;
      }

      const cancelBtn = e.target.closest("[data-cancel-post]");
      if (cancelBtn) {
        cancelPost(cancelBtn.dataset.cancelPost);
      }
    });
  }

  function startExpiryWatcher() {
    setInterval(() => {
      const changed = pruneExpiredClientPosts();
      if (changed) {
        renderFeed();
        return;
      }
      document.querySelectorAll(".tmt-countdown[data-meetup-ms]").forEach((el) => {
        const ms = Number(el.dataset.meetupMs || 0);
        if (ms > 0) {
          el.textContent = formatRemaining(ms);
        }
      });
    }, 15000);
  }

  function init() {
    state.deepLinkPostId = getInitialDeepLinkPostId();
    initTheme();
    syncModeTabs();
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
