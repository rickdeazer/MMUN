(function () {
  "use strict";

  const triggerBtn = document.getElementById("profileCommentsBtn");
  const countBadge = document.getElementById("profileCommentsCount");
  const backdrop = document.getElementById("profileCommentsBackdrop");
  const sheet = document.getElementById("profileCommentsSheet");
  const closeBtn = document.getElementById("profileCommentsClose");
  const subtitleEl = document.getElementById("profileCommentsSubtitle");
  const noticeEl = document.getElementById("profileCommentsNotice");
  const listEl = document.getElementById("profileCommentsList");
  const inputEl = document.getElementById("profileCommentsInput");
  const sendBtn = document.getElementById("profileCommentsSend");

  if (!triggerBtn || !backdrop || !sheet || !listEl || !inputEl || !sendBtn) return;

  const cfg = window.MMUN_PROFILE_CONFIG || {};
  const targetUser = String(cfg.username || document.getElementById("profName")?.innerText || "").trim();
  if (!targetUser) return;

  function resolveViewer() {
    if (cfg.viewer) return String(cfg.viewer).trim();
    try {
      const raw = localStorage.getItem("mainUser");
      if (!raw) return "";
      const parsed = JSON.parse(raw);
      if (typeof parsed === "string") return parsed.trim();
      if (parsed && typeof parsed.username === "string") return parsed.username.trim();
    } catch {
      const fallback = localStorage.getItem("mainUser");
      if (fallback) return fallback.trim();
    }
    return "";
  }

  let viewer = resolveViewer();
  let items = [];
  let loaded = false;
  let loading = false;
  let submitting = false;
  let openMenuEl = null;
  let noticeTimer = null;

  function showNotice(msg, isError) {
    if (!noticeEl) return;
    noticeEl.textContent = msg;
    noticeEl.classList.toggle("is-error", Boolean(isError));
    noticeEl.classList.add("is-visible");
    if (noticeTimer) clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => {
      noticeEl.classList.remove("is-visible");
    }, 3200);
  }

  function formatTime(raw) {
    if (!raw) return "";
    const str = String(raw).trim();
    const parts = str.split(":");
    if (parts.length === 2 && /^\d{1,2}$/.test(parts[0]) && /^\d{1,2}$/.test(parts[1])) {
      return `${parts[0].padStart(2, "0")}:${parts[1].padStart(2, "0")}`;
    }
    return str;
  }

  function updateCounts() {
    const count = items.length;
    if (countBadge) countBadge.textContent = String(count);
    if (subtitleEl) {
      subtitleEl.textContent = count === 1 ? `1 on ${targetUser}` : `${count} on ${targetUser}`;
    }
    triggerBtn.setAttribute("aria-label", `Comments (${count})`);
  }

  function updateSendState() {
    sendBtn.disabled = submitting || !inputEl.value.trim();
  }

  function closeOpenMenu() {
    if (openMenuEl) {
      openMenuEl.remove();
      openMenuEl = null;
    }
  }

  function createHeartSvg(filled) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("fill", filled ? "currentColor" : "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "2");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute(
      "d",
      "M12 21.35l-1.45-1.32C5 15 2 12 2 8.5 2 6 4 4 6.5 4c1.54 0 3.04.99 3.57 2.36h1.87C14.46 4.99 15.96 4 17.5 4 20 4 22 6 22 8.5c0 3.5-3 6.5-8.55 11.54L12 21.35z"
    );
    svg.appendChild(path);
    return svg;
  }

  function renderEmptyState() {
    const box = document.createElement("div");
    box.className = "pc-empty";
    const title = document.createElement("strong");
    title.textContent = "No comments yet";
    const hint = document.createElement("span");
    hint.textContent = `Be the first to leave a note for ${targetUser}.`;
    box.appendChild(title);
    box.appendChild(hint);
    listEl.appendChild(box);
  }

  function renderList() {
    closeOpenMenu();
    listEl.textContent = "";
    updateCounts();

    if (!items.length) {
      renderEmptyState();
      return;
    }

    items.forEach((c) => {
      const card = document.createElement("article");
      card.className = "pc-item";
      card.dataset.commentId = String(c._id || "");

      const head = document.createElement("div");
      head.className = "pc-item-head";

      const authorWrap = document.createElement("div");
      authorWrap.className = "pc-item-author-wrap";

      const authorBtn = document.createElement("button");
      authorBtn.type = "button";
      authorBtn.className = "pc-author";
      authorBtn.textContent = String(c.from || "User");
      authorBtn.addEventListener("click", () => {
        if (!c.from) return;
        window.location.href = `/modern/${encodeURIComponent(c.from)}`;
      });

      const timeEl = document.createElement("span");
      timeEl.className = "pc-time";
      timeEl.textContent = formatTime(c.time);

      authorWrap.appendChild(authorBtn);
      if (timeEl.textContent) authorWrap.appendChild(timeEl);

      const controls = document.createElement("div");
      controls.className = "pc-item-controls";

      const likedBy = Array.isArray(c.likedBy) ? c.likedBy : [];
      const isLiked = Boolean(viewer && likedBy.includes(viewer));

      const likeBtn = document.createElement("button");
      likeBtn.type = "button";
      likeBtn.className = isLiked ? "pc-like-btn is-liked" : "pc-like-btn";
      likeBtn.setAttribute("aria-label", isLiked ? "Unlike comment" : "Like comment");
      likeBtn.appendChild(createHeartSvg(isLiked));
      const likeCount = document.createElement("span");
      likeCount.textContent = String(Number(c.likes || 0));
      likeBtn.appendChild(likeCount);
      likeBtn.addEventListener("click", () => handleToggleLike(c, likeBtn, likeCount));

      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "pc-more-btn";
      moreBtn.setAttribute("aria-label", "Comment options");
      moreBtn.textContent = "⋯";
      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggleItemMenu(card, c);
      });

      controls.appendChild(likeBtn);
      controls.appendChild(moreBtn);
      head.appendChild(authorWrap);
      head.appendChild(controls);

      const textEl = document.createElement("p");
      textEl.className = "pc-text";
      textEl.textContent = String(c.comment || "");

      card.appendChild(head);
      card.appendChild(textEl);
      listEl.appendChild(card);
    });
  }

  function toggleItemMenu(card, comment) {
    const existing = card.querySelector(".pc-menu");
    closeOpenMenu();
    if (existing) return;

    const menu = document.createElement("div");
    menu.className = "pc-menu";
    menu.setAttribute("role", "menu");

    const replyBtn = document.createElement("button");
    replyBtn.type = "button";
    replyBtn.setAttribute("role", "menuitem");
    replyBtn.textContent = "Reply";
    replyBtn.addEventListener("click", () => {
      closeOpenMenu();
      const prefix = comment.from ? `@${comment.from} ` : "";
      if (prefix && !inputEl.value.startsWith(prefix)) {
        inputEl.value = prefix + inputEl.value.trimStart();
      }
      updateSendState();
      inputEl.focus();
      inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
    });
    menu.appendChild(replyBtn);

    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.setAttribute("role", "menuitem");
    copyBtn.textContent = "Copy text";
    copyBtn.addEventListener("click", async () => {
      closeOpenMenu();
      try {
        await navigator.clipboard.writeText(String(comment.comment || ""));
        showNotice("Comment copied.");
      } catch {
        showNotice("Could not copy comment.", true);
      }
    });
    menu.appendChild(copyBtn);

    if (viewer && comment.from === viewer && comment._id) {
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "is-danger";
      delBtn.setAttribute("role", "menuitem");
      delBtn.textContent = "Delete";
      delBtn.addEventListener("click", () => {
        closeOpenMenu();
        handleDelete(comment._id);
      });
      menu.appendChild(delBtn);
    }

    card.appendChild(menu);
    const listRect = listEl.getBoundingClientRect();
    const menuRect = menu.getBoundingClientRect();
    if (menuRect.bottom > listRect.bottom - 6) {
      menu.classList.add("is-upward");
    }
    openMenuEl = menu;
  }

  async function fetchComments(showSpinner) {
    if (loading) return;
    loading = true;
    if (showSpinner && !loaded) {
      listEl.textContent = "";
      const p = document.createElement("div");
      p.className = "pc-loading";
      p.textContent = "Loading comments...";
      listEl.appendChild(p);
    }
    try {
      const res = await fetch("/obtainComments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ currentCommentUser: targetUser }),
      });
      if (!res.ok) throw new Error("Failed to load");
      const data = await res.json();
      items = Array.isArray(data.comments) ? data.comments : [];
      loaded = true;
      updateCounts();
      if (backdrop.classList.contains("is-open")) {
        renderList();
      }
    } catch {
      if (backdrop.classList.contains("is-open")) {
        showNotice("Couldn't load comments right now.", true);
        if (!loaded) {
          listEl.textContent = "";
          renderEmptyState();
        }
      }
    } finally {
      loading = false;
    }
  }

  async function handleToggleLike(comment, likeBtn, likeCountEl) {
    if (!viewer) {
      showNotice("Please log in to like comments.", true);
      return;
    }
    const prevLiked = likeBtn.classList.contains("is-liked");
    const prevLikes = Number(comment.likes || 0);
    const nextLiked = !prevLiked;
    const nextLikes = Math.max(0, prevLikes + (nextLiked ? 1 : -1));

    likeBtn.classList.toggle("is-liked", nextLiked);
    likeBtn.replaceChild(createHeartSvg(nextLiked), likeBtn.firstChild);
    likeCountEl.textContent = String(nextLikes);

    try {
      const res = await fetch("/toggleLike", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ commentId: comment._id }),
      });
      if (!res.ok) throw new Error("Like failed");
      const data = await res.json();
      comment.likes = Number(data.likes || 0);
      if (!Array.isArray(comment.likedBy)) comment.likedBy = [];
      if (data.liked) {
        if (!comment.likedBy.includes(viewer)) comment.likedBy.push(viewer);
      } else {
        comment.likedBy = comment.likedBy.filter((u) => u !== viewer);
      }
      likeBtn.classList.toggle("is-liked", Boolean(data.liked));
      likeBtn.replaceChild(createHeartSvg(Boolean(data.liked)), likeBtn.firstChild);
      likeBtn.setAttribute("aria-label", data.liked ? "Unlike comment" : "Like comment");
      likeCountEl.textContent = String(comment.likes);
    } catch {
      likeBtn.classList.toggle("is-liked", prevLiked);
      likeBtn.replaceChild(createHeartSvg(prevLiked), likeBtn.firstChild);
      likeCountEl.textContent = String(prevLikes);
      showNotice("Couldn't update like right now.", true);
    }
  }

  async function handleDelete(commentId) {
    if (!commentId) return;
    try {
      const res = await fetch("/deleteComment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ commentId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showNotice(data.error || "Could not delete comment.", true);
        return;
      }
      items = items.filter((c) => String(c._id) !== String(commentId));
      renderList();
    } catch {
      showNotice("Could not delete comment right now.", true);
    }
  }

  async function handleSubmit() {
    const text = inputEl.value.trim();
    if (!text || submitting) return;
    if (!viewer) {
      showNotice("Please log in to add a comment.", true);
      return;
    }

    submitting = true;
    sendBtn.textContent = "...";
    updateSendState();
    try {
      const res = await fetch("/post/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ to: targetUser, comment: text }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.comment) {
        showNotice(data.message || "Couldn't post comment.", true);
        return;
      }
      items.push(data.comment);
      inputEl.value = "";
      renderList();
      listEl.scrollTop = listEl.scrollHeight;
    } catch {
      showNotice("Couldn't post comment right now.", true);
    } finally {
      submitting = false;
      sendBtn.textContent = "Send";
      updateSendState();
    }
  }

  function openSheet() {
    viewer = resolveViewer() || viewer;
    backdrop.classList.add("is-open");
    backdrop.setAttribute("aria-hidden", "false");
    document.body.classList.add("pc-lock");
    if (loaded) {
      renderList();
    } else {
      fetchComments(true);
    }
    setTimeout(() => inputEl.focus(), 220);
  }

  function closeSheet() {
    closeOpenMenu();
    backdrop.classList.remove("is-open");
    backdrop.setAttribute("aria-hidden", "true");
    document.body.classList.remove("pc-lock");
  }

  triggerBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openSheet();
  });

  if (closeBtn) closeBtn.addEventListener("click", closeSheet);

  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeSheet();
  });

  sheet.addEventListener("click", (e) => {
    if (openMenuEl && !e.target.closest(".pc-menu") && !e.target.closest(".pc-more-btn")) {
      closeOpenMenu();
    }
  });

  inputEl.addEventListener("input", updateSendState);
  inputEl.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  });

  sendBtn.addEventListener("click", handleSubmit);

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && backdrop.classList.contains("is-open")) {
      if (openMenuEl) {
        closeOpenMenu();
      } else {
        closeSheet();
      }
    }
  });

  updateSendState();
  fetchComments(false);
})();
