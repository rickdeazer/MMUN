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

  function viewArena(btn, arenaId) {
    Arenas.viewArena(btn, arenaId);
  }

  function viewFriendRequest(btn, senderId) {
    alert(`Viewing friend request from: ${senderId}`);
  }

  function viewEvent(btn, arenaId) {
    Arenas.viewArena(btn, arenaId);
  }

  async function followBack(btn, targetUserId) {
    btn.disabled = true;
    try {
      await _post(`/follow/${targetUserId}`);
      btn.textContent = "Following";
    } catch {
      alert("Could not follow back.");
    } finally {
      btn.disabled = false;
    }
  }

  function init() { /* no top-level bindings needed for Notics */ }

  return { viewArena, viewFriendRequest, viewEvent, followBack, init };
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
      savedBtn.style.background = active ? "var(--accent-green)" : "";
      savedBtn.style.color = active ? "#ffffff" : "";
      savedBtn.style.borderColor = active ? "var(--accent-green-darker)" : "";
    }

    if (attendingBtn) {
      const active = activeFilter === "attending";
      attendingBtn.classList.toggle("active", active);
      attendingBtn.style.background = active ? "var(--accent-green)" : "";
      attendingBtn.style.color = active ? "#ffffff" : "";
      attendingBtn.style.borderColor = active ? "var(--accent-green-darker)" : "";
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
      joinBtn.style.backgroundColor = arena.hasJoined ? "#10b981" : "#2563eb";
      joinBtn.style.borderColor = arena.hasJoined ? "#065f46" : "darkblue";
      joinBtn.style.color = "#ffffff";
    }

    if (likeBtn) {
      likeBtn.textContent = arena.hasLiked ? "Liked" : "Like";
      likeBtn.classList.toggle("active-liked", Boolean(arena.hasLiked));
      likeBtn.style.backgroundColor = arena.hasLiked ? "#dc2626" : "#2563eb";
      likeBtn.style.borderColor = arena.hasLiked ? "#7f1d1d" : "darkblue";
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

    card.innerHTML = `
      <div class="block1">
        <img class="userPic" src="${_esc(hostPic)}" alt="${_esc(arena.host)}" loading="lazy"
             style="object-fit: cover; flex-shrink: 0;"
             onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';">
        <h3 class="arenaTitle">${_esc(arena.title)}</h3>
      </div>
      <div class="block2">
        <div class="block21">
          <h2 class="arenaLabel">Host</h2>
          <h4 class="arenaDetail">${_esc(arena.host || "MMUN Host")}</h4>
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
      emptyEl.style.cssText =
        "padding: 40px 20px; text-align: center; color: var(--text-accent); " +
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
        loader.className = "loads";
        loader.style.cssText = "width:100%;height:56px;margin:12px 0;display:flex;justify-content:center;align-items:center;";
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
      `<div class="loads" style="width:100%;padding:36px 16px;display:flex;justify-content:center;align-items:center;">` +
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
        label: "Uploading Arena to MMUN...",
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
              <p><strong>Host:</strong> ${_esc(arena.host || "MMUN Host")}</p>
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

  /* ── Toast ── */
  function showToast(message, type = "info") {
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    toast.textContent = message;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add("visible"), 10);
    setTimeout(() => toast.remove(), 3000);
  }

  /* ── Keep / Unkeep ── */
  async function toggleKeep(btn) {
    const id = btn.dataset.announcementId;
    if (!id) return;
    const isKept = btn.classList.contains("kept");
    btn.disabled = true;
    try {
      if (isKept) {
        await _del(`/announcements/${id}/keep`);
        btn.classList.remove("kept");
        btn.textContent = "Keep";
      } else {
        await _post(`/announcements/${id}/keep`);
        btn.classList.add("kept");
        btn.textContent = "Kept";
      }
    } catch {
      alert("Could not update keep status.");
    } finally {
      btn.disabled = false;
    }
  }

  /* ── Announce options (opens the announcement modal) ── */
  function showAnnounceOptions() {
    openAnnounceModal();
  }

  /* ── Announcement modal ── */
  function openAnnounceModal() {
    const html = `
      <div class="announce-modal small-popup">
        <div class="modal-content">
          <div class="modal-header">
            <div class="modal-title">📢 New Announcement</div>
            <button class="close-btn" onclick="Nounces.closeAnnounceModal()">✕</button>
          </div>
          <div class="modal-body">
            <input type="text" id="ann-title" placeholder="Announcement title" maxlength="100">
            <textarea id="ann-body" rows="5" placeholder="Write your announcement here…"></textarea>
            <div class="ends-on">
              <label>Ends on</label>
              <input type="datetime-local" id="ann-ends">
            </div>
            <label class="custom-file-btn">
              📎 Attach image (optional)
              <input type="file" id="ann-image" accept="image/*"
                     onchange="Nounces.handleAnnImageChange()">
            </label>
            <div id="ann-preview" class="image-preview" style="display:none;">
              <img id="ann-preview-img" alt="Preview">
              <button type="button" onclick="Nounces.removeAnnImage()">Remove</button>
            </div>
            <div id="ann-error" class="ann-error" style="display:none;"></div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" onclick="Nounces.closeAnnounceModal()">Cancel</button>
            <button class="btn-post-announce" onclick="Nounces.submitAnnouncement()">📢 Post</button>
          </div>
        </div>
      </div>`;

    _makeModal("announce-modal", html);
    _showModal("announce-modal");
  }

  function closeAnnounceModal() {
    _hideModal("announce-modal");
  }

  /* ── Image preview helpers ── */
  function handleAnnImageChange() {
    const fileInput    = document.getElementById("ann-image");
    const previewWrap  = document.getElementById("ann-preview");
    const previewImg   = document.getElementById("ann-preview-img");
    if (!fileInput || !previewWrap || !previewImg) return;

    const file = fileInput.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        previewImg.src = e.target.result;
        previewWrap.style.display = "block";
      };
      reader.readAsDataURL(file);
    } else {
      previewWrap.style.display = "none";
      previewImg.src = "";
    }
  }

  function removeAnnImage() {
    const fileInput   = document.getElementById("ann-image");
    const previewWrap = document.getElementById("ann-preview");
    const previewImg  = document.getElementById("ann-preview-img");
    if (!fileInput || !previewWrap || !previewImg) return;
    fileInput.value = "";
    previewWrap.style.display = "none";
    previewImg.src = "";
  }

  /* ── Submit announcement ── */
  async function submitAnnouncement() {
    const title     = document.getElementById("ann-title").value.trim();
    const body      = document.getElementById("ann-body").value.trim();
    const endsAt    = document.getElementById("ann-ends").value;
    const imgFile   = document.getElementById("ann-image").files[0];
    const errorEl   = document.getElementById("ann-error");
    const submitBtn = document.querySelector(".btn-post-announce");

    errorEl.style.display = "none";

    if (!body) {
      errorEl.textContent = "Announcement text cannot be empty.";
      errorEl.style.display = "block";
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = "Posting…";

    try {
      const fd = new FormData();
      fd.append("title",  title);
      fd.append("body",   body);
      fd.append("endsAt", endsAt);
      if (imgFile) fd.append("image", imgFile);

      const res = await fetch("/announcements", { method: "POST", body: fd });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to post.");
      }

      const newAnn = await res.json();
      closeAnnounceModal();
      appendToFeed(newAnn);
      showToast("Announcement posted successfully!", "success");
    } catch (err) {
      console.error("Submit Announcement Error:", err);
      errorEl.textContent = `Could not post announcement: ${err.message}`;
      errorEl.style.display = "block";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "📢 Post";
    }
  }

  /* ── Append new announcement card to feed ── */
  function appendToFeed(ann) {
    const feed = document.getElementById("announcements-feed");
    if (!feed) return;

    const card = document.createElement("div");
    card.className = "announcement-post";
    card.dataset.announcementId = ann._id;
    card.innerHTML = `
      <div class="announcement-header">
        <div class="announcement-profile"
             style="background-image:url('${ann.author.profileLink || "/mediafiles/defaultProfile.png"}');"></div>
        <div>
          <div class="announcement-username">${ann.author.username}</div>
          <div class="announcement-time">Posted just now</div>
        </div>
      </div>
      <div class="announcement-body">
        ${ann.title
          ? `<h3 style="font-weight:bold;font-size:1.2rem;margin-bottom:8px;
                        color:var(--accent-magenta);">${ann.title}</h3>`
          : ""}
        <p style="line-height:1.6;">${ann.body}</p>
        ${ann.image
          ? `<img src="${ann.image}" alt="Announcement image"
                  style="max-width:100%;margin-top:10px;border-radius:8px;">`
          : ""}
      </div>
      <div class="announcement-footer">
        <div class="end-time">
          Ends: ${ann.endsAt ? new Date(ann.endsAt).toDateString() : "N/A"}
        </div>
        <button class="keep-btn" data-announcement-id="${ann._id}">Keep</button>
      </div>`;

    const keepBtn = card.querySelector(".keep-btn");
    if (keepBtn) keepBtn.onclick = function () { Nounces.toggleKeep(this); };

    feed.prepend(card);
  }

  /* ── Subscribe to announcer ── */
  function showSubscribeModal() {
    const html = `
      <div class="announce-modal small-popup">
        <div class="modal-content" style="max-width:380px;">
          <div class="modal-header">
            <div class="modal-title">🔖 Subscribe to Announcer</div>
            <button class="close-btn" onclick="Nounces.closeSubscribeModal()">✕</button>
          </div>
          <div class="modal-body">
            <input type="text" id="subscribe-username"
                   placeholder="Enter username (e.g. RickDeazer)">
            <div id="subscribe-error" style="color:red;margin-top:10px;display:none;"></div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" onclick="Nounces.closeSubscribeModal()">Cancel</button>
            <button class="btn-post-announce" onclick="Nounces.subscribeToUser()">Subscribe</button>
          </div>
        </div>
      </div>`;

    _makeModal("subscribe-modal", html);
    _showModal("subscribe-modal");
  }

  function closeSubscribeModal() {
    _hideModal("subscribe-modal");
  }

  async function subscribeToUser() {
    const username = document.getElementById("subscribe-username").value.trim();
    const errorEl  = document.getElementById("subscribe-error");

    errorEl.style.display = "none";

    if (!username) {
      errorEl.textContent = "Please enter a username.";
      errorEl.style.display = "block";
      return;
    }
    try {
      await _post("/subscribe/announcer", { username });
      closeSubscribeModal();
      showToast(`Successfully subscribed to ${username}!`, "success");
    } catch {
      errorEl.textContent = "Failed to subscribe. User may not exist.";
      errorEl.style.display = "block";
    }
  }

  /* ── Filter kept announcements ── */
  function filterKept() {
    const feed      = document.getElementById("announcements-feed");
    const keptView  = document.getElementById("kept-view");
    const timetableView = document.getElementById("timetable-view");
    if (!feed || !keptView) return;

    feed.style.display = "none";
    if (timetableView) timetableView.style.display = "none";
    keptView.style.display = "block";
    keptView.innerHTML = "";

    const keptBtns = feed.querySelectorAll(".announcement-post .keep-btn.kept");
    if (!keptBtns.length) {
      keptView.innerHTML =
        `<div style="text-align:center;color:gray;padding:40px;">
           You haven't kept any announcements yet.
         </div>`;
      return;
    }

    keptBtns.forEach((btn) => {
      const card = btn.closest(".announcement-post").cloneNode(true);
      card.querySelector(".keep-btn").onclick = function () {
        Nounces.toggleKeep(this);
      };
      keptView.appendChild(card);
    });
  }

  /* ── Timetable view ── */
  async function showTimetable(btn) {
    const feed          = document.getElementById("announcements-feed");
    const keptView      = document.getElementById("kept-view");
    const timetableView = document.getElementById("timetable-view");
    if (!feed || !keptView || !timetableView) return;

    // Toggle off if already active
    if (btn && btn.classList.contains("active")) {
      feed.style.display          = "block";
      keptView.style.display      = "none";
      timetableView.style.display = "none";
      btn.classList.remove("active");
      return;
    }

    feed.style.display          = "none";
    keptView.style.display      = "none";
    timetableView.style.display = "block";
    if (btn) btn.classList.add("active");

    timetableView.innerHTML =
      `<div class="loading-spinner">Loading Timetables…</div>`;

    const addBtn = document.createElement("button");
    addBtn.textContent = "+ Add Timetable";
    addBtn.className   = "option-btn announce-btn";
    addBtn.style.cssText =
      "margin-bottom:20px;width:100%;border-radius:12px;padding:12px;";
    addBtn.onclick = () => Nounces.openTimetableModal();

    try {
      const res        = await fetch("/timetables");
      if (!res.ok) throw new Error("Failed to load timetables.");
      const timetables = await res.json();

      timetableView.innerHTML = "";
      timetableView.appendChild(addBtn);

      if (!timetables.length) {
        timetableView.innerHTML +=
          `<div style="text-align:center;color:gray;padding:40px;
                       font-family:'Lora';">No timetables found.</div>`;
        return;
      }

      timetables.forEach((t) => {
        const card = document.createElement("div");
        card.className = "announcement-post";
        card.innerHTML = `
          <div class="announcement-header">
            <div class="announcement-profile"
                 style="background-image:url('${t.author.profileLink || "/mediafiles/defaultProfile.png"}');"></div>
            <div>
              <div class="announcement-username">${t.author.username}</div>
              <div class="announcement-time">
                Posted ${new Date(t.postedDate).toDateString()}
              </div>
            </div>
          </div>
          <div class="announcement-body">
            <h3 style="font-weight:bold;font-size:1.2rem;margin-bottom:8px;
                       color:var(--accent-magenta);">${t.title}</h3>
            <p style="line-height:1.6;">${t.description}</p>
          </div>
          <div class="announcement-footer">
            <div class="end-time">
              Runs till: ${t.runsTill ? new Date(t.runsTill).toDateString() : "N/A"}
            </div>
          </div>`;
        timetableView.appendChild(card);
      });
    } catch (err) {
      timetableView.innerHTML =
        `<div style="color:red;text-align:center;padding:40px;">
           ${err.message}
         </div>`;
    }
  }

  /* ── Timetable modal ── */
  function openTimetableModal() {
    const html = `
      <div class="announce-modal small-popup">
        <div class="modal-content">
          <div class="modal-header">
            <div class="modal-title">📅 New Timetable</div>
            <button class="close-btn" onclick="Nounces.closeTimetableModal()">✕</button>
          </div>
          <div class="modal-body">
            <input type="text" id="tt-title" placeholder="Timetable Title">
            <textarea id="tt-desc" rows="4" placeholder="Description…"></textarea>
            <div class="ends-on">
              <label>Runs till</label>
              <input type="date" id="tt-runs">
            </div>
            <div id="tt-error" style="color:red;display:none;margin-top:10px;"></div>
          </div>
          <div class="modal-footer">
            <button class="btn-cancel" onclick="Nounces.closeTimetableModal()">Cancel</button>
            <button class="btn-post-announce" onclick="Nounces.submitTimetable()">Post Timetable</button>
          </div>
        </div>
      </div>`;

    _makeModal("timetable-modal", html);
    _showModal("timetable-modal");
  }

  function closeTimetableModal() {
    _hideModal("timetable-modal");
  }

  async function submitTimetable() {
    const title       = document.getElementById("tt-title").value.trim();
    const description = document.getElementById("tt-desc").value.trim();
    const runsTill    = document.getElementById("tt-runs").value;
    const errorEl     = document.getElementById("tt-error");
    const submitBtn   = document.querySelector("#timetable-modal .btn-post-announce");

    errorEl.style.display = "none";

    if (!title) {
      errorEl.textContent = "Title is required.";
      errorEl.style.display = "block";
      return;
    }

    submitBtn.disabled    = true;
    submitBtn.textContent = "Posting…";

    try {
      await _post("/timetables", { title, description, runsTill });
      closeTimetableModal();
      showToast("Timetable posted!", "success");
      await showTimetable(document.querySelector(".btn-timetable")); // refresh view
    } catch {
      errorEl.textContent = "Failed to post timetable.";
      errorEl.style.display = "block";
    } finally {
      submitBtn.disabled    = false;
      submitBtn.textContent = "Post Timetable";
    }
  }

  /* ── Init ── */
  function init() {
    const bindings = {
      ".btn-kept":      filterKept,
      ".btn-announce":  showAnnounceOptions,
      ".btn-subscribe": showSubscribeModal,
      ".btn-timetable": (e) => showTimetable(e.currentTarget),
    };

    Object.entries(bindings).forEach(([sel, fn]) => {
      const el = document.querySelector(sel);
      if (el && !el.dataset.wired) {
        el.addEventListener("click", fn);
        el.dataset.wired = "true";
      }
    });
  }

  return {
    showToast,
    toggleKeep,
    showAnnounceOptions,
    openAnnounceModal,
    closeAnnounceModal,
    handleAnnImageChange,
    removeAnnImage,
    submitAnnouncement,
    appendToFeed,
    showSubscribeModal,
    closeSubscribeModal,
    subscribeToUser,
    filterKept,
    showTimetable,
    openTimetableModal,
    closeTimetableModal,
    submitTimetable,
    init,
  };
})();

/* ── Bootstrap ──────────────────────────────────────────── */

document.addEventListener("DOMContentLoaded", () => {
  Arenas.init();
  Nounces.init();
});