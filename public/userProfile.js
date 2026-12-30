/* Unified Profile Blog Posts & Interactions Engine
   Shared cleanly between userProfile.ejs (owner) and foreignUser.ejs (visitor). */
(function () {
  const hubEl = document.getElementById("profileHubSection");
  const profileNameEl = document.getElementById("profName");
  const profileUsername = String(
    hubEl?.dataset.profileUsername ||
      window.MMUN_PROFILE_CONFIG?.username ||
      profileNameEl?.innerText ||
      "",
  ).trim();
  const isOwnerMode =
    window.MMUN_PROFILE_CONFIG?.mode === "owner" ||
    (window.MMUN_PROFILE_CONFIG?.mode !== "foreign" &&
      hubEl?.dataset.isOwner === "true");

  const followersElement = document.getElementById("followersCount");
  const audioClick = document.getElementById("click");
  const audioUnClick = document.getElementById("unClick");
  const blogTitle = document.querySelector(".blogTitle");
  const postsContainer = document.querySelector(".POSTS-CONTENT");
  const commentDrawerP = document.getElementById("commentDrawerP");
  const commentListP = document.getElementById("commentListP");
  const commentHeaderP = document.getElementById("commentHeaderP");
  const closeCommentsP = document.getElementById("closeCommentsP");
  const newCommentP = document.getElementById("newCommentP");
  const sendCommentP = document.getElementById("sendCommentP");
  const overlay = document.getElementById("overlay");
  const showTonnerDiv = document.getElementById("showTonner");
  const Handle = document.getElementById("Handle");

  const VIDEO_EXT_RE = /\.(mp4|webm|ogg|mov|m4v|mkv|m3u8)(\?.*)?$/i;

  function getStoredMainUser() {
    try {
      const raw = localStorage.getItem("mainUser");
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return typeof parsed === "string" ? parsed.trim() : parsed;
    } catch {
      const raw = localStorage.getItem("mainUser");
      return raw ? raw.trim() : null;
    }
  }

  function escapePostHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function playSafe(audioEl) {
    if (!audioEl || typeof audioEl.play !== "function") return;
    try {
      const p = audioEl.play();
      if (p && typeof p.catch === "function") p.catch(() => {});
    } catch {}
  }

  if (blogTitle && typeof window.blogChanger === "function") {
    blogTitle.addEventListener("click", () => {
      window.blogChanger();
    });
  }

  function clampMediaAspectRatio(w, h, minRatio = 0.5625, maxRatio = 1.778) {
    const nw = Number(w || 0);
    const nh = Number(h || 0);
    if (!nw || !nh || !Number.isFinite(nw / nh)) return null;
    const clamped = Math.max(minRatio, Math.min(maxRatio, nw / nh));
    return `${clamped.toFixed(4)} / 1`;
  }

  function hydratePostMediaState(postEl) {
    if (!postEl) return;

    postEl.querySelectorAll(".POST-HEADER .profileImg").forEach((avatar) => {
      if (avatar.dataset.mmunAvatarBound === "1") return;
      avatar.dataset.mmunAvatarBound = "1";
      avatar.addEventListener("error", () => {
        if (avatar.dataset.fallbackTried !== "1") {
          avatar.dataset.fallbackTried = "1";
          avatar.src = "/Assets/media/defaultProfile.png";
        }
      });
    });

    postEl.querySelectorAll(".media-box img:not(.fb-media-bg)").forEach((img) => {
      const box = img.closest(".media-box");
      if (!box || img.dataset.mmunHydrated === "1") return;
      img.dataset.mmunHydrated = "1";
      const isSingle = Boolean(box.closest(".media-1"));

      const markLoaded = () => {
        box.classList.remove("is-media-error");
        box.classList.add("is-media-loaded");
        if (isSingle && img.naturalWidth > 0 && img.naturalHeight > 0) {
          const ar = clampMediaAspectRatio(img.naturalWidth, img.naturalHeight, 0.72, 1.9);
          if (ar) box.style.setProperty("--mmun-media-ar", ar);
        }
      };
      const markError = () => {
        box.classList.remove("is-media-loaded");
        box.classList.add("is-media-error");
      };

      if (img.complete) {
        if (img.naturalWidth > 0) markLoaded();
        else markError();
      } else {
        img.addEventListener("load", markLoaded, { once: true });
        img.addEventListener("error", markError, { once: true });
      }
    });

    postEl.querySelectorAll(".media-box video").forEach((vid) => {
      const box = vid.closest(".media-box");
      const stage = vid.closest(".feed-video-stage");
      if (!box || vid.dataset.mmunHydrated === "1") return;
      vid.dataset.mmunHydrated = "1";
      const isSingle = Boolean(box.closest(".media-1"));

      const applyRatio = (w, h) => {
        if (!isSingle) return;
        const ar = clampMediaAspectRatio(w, h, 0.5625, 1.778);
        if (ar) {
          box.style.setProperty("--mmun-media-ar", ar);
          if (stage) stage.style.setProperty("--mmun-media-ar", ar);
        }
      };
      const markLoaded = () => {
        box.classList.add("is-media-loaded");
        if (stage) stage.classList.add("is-media-loaded");
      };

      const posterSrc = String(vid.getAttribute("poster") || "").trim();
      if (posterSrc && isSingle) {
        const probe = new Image();
        probe.decoding = "async";
        probe.onload = () => {
          if (probe.naturalWidth > 0 && probe.naturalHeight > 0 && !vid.videoWidth) {
            applyRatio(probe.naturalWidth, probe.naturalHeight);
          }
          markLoaded();
        };
        probe.src = posterSrc;
      }

      const onMeta = () => {
        if (vid.videoWidth > 0 && vid.videoHeight > 0) {
          applyRatio(vid.videoWidth, vid.videoHeight);
        }
        markLoaded();
      };
      if (vid.readyState >= 1) onMeta();
      vid.addEventListener("loadedmetadata", onMeta, { once: true });
      vid.addEventListener("loadeddata", markLoaded, { once: true });
      vid.addEventListener("canplay", markLoaded, { once: true });
      vid.addEventListener("playing", markLoaded, { once: true });
    });
  }

  function showMiniToast(message) {
    let el = document.getElementById("pbToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "pbToast";
      el.className = "pb-toast hidden";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    el.textContent = String(message || "");
    el.classList.remove("is-error", "hidden");
    clearTimeout(showMiniToast._t);
    showMiniToast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function fallbackCopyLink(url) {
    if (window.AndroidInterface && typeof window.AndroidInterface.copyToClipboard === "function") {
      try {
        window.AndroidInterface.copyToClipboard(url);
        showMiniToast("Link copied!");
        return;
      } catch {}
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      navigator.clipboard
        .writeText(url)
        .then(() => showMiniToast("Link copied!"))
        .catch(() => showMiniToast(url));
      return;
    }
    showMiniToast(url);
  }

  window.fallbackCopyLink = window.fallbackCopyLink || fallbackCopyLink;

  async function sharePostUrl(postUrl) {
    const shareTitle = "Check out this post on MMUN!";
    const shareText = "Someone shared something interesting on MMUN...";

    if (window.AndroidInterface && typeof window.AndroidInterface.shareContent === "function") {
      try {
        window.AndroidInterface.shareContent(shareTitle, postUrl);
        return;
      } catch {}
    }
    if (navigator.share) {
      try {
        await navigator.share({ title: shareTitle, text: shareText, url: postUrl });
        return;
      } catch (err) {
        if (err && err.name !== "AbortError") fallbackCopyLink(postUrl);
        return;
      }
    }
    fallbackCopyLink(postUrl);
  }

  function attachLikeListeners(scope = document) {
    scope.querySelectorAll(".like-btn").forEach((btn) => {
      if (btn.dataset.mmunBound === "1") return;
      btn.dataset.mmunBound = "1";

      const postId = btn.dataset.postId;
      const wl = window.MMUNWeightedLike;
      const wrap = btn.closest(".mmun-wl-wrap");

      if (wl && wrap && typeof wl.bindPostLike === "function") {
        wl.bindPostLike(wrap, btn, {
          postId,
          getUsername: () => getStoredMainUser(),
          requireAuth: () => {
            if (!getStoredMainUser()) {
              showMiniToast("Please log in to like posts.");
              return false;
            }
            return true;
          },
          onSound: (liked) => playSafe(liked ? audioClick : audioUnClick),
          onError: () => showMiniToast("Couldn't update like. Please try again."),
        });
      }
    });
  }

  function attachShareListeners(scope = document) {
    scope.querySelectorAll(".share-btn").forEach((button) => {
      if (button.dataset.mmunBound === "1") return;
      button.dataset.mmunBound = "1";
      button.addEventListener("click", (e) => {
        e.preventDefault();
        const postUrl = button.dataset.postUrl || window.location.href;
        sharePostUrl(postUrl);
      });
    });
  }

  let docMoreMenuBound = false;
  function attachMoreMenuListeners(scope = document) {
    if (!docMoreMenuBound) {
      docMoreMenuBound = true;
      document.addEventListener("click", (e) => {
        if (!e.target.closest(".more-wrapper")) {
          document.querySelectorAll(".more-menu").forEach((menu) => {
            menu.style.display = "none";
          });
        }
      });
    }

    scope.querySelectorAll(".more-btn").forEach((btn) => {
      if (btn.dataset.mmunBound === "1") return;
      btn.dataset.mmunBound = "1";
      btn.addEventListener("click", function (e) {
        e.stopPropagation();
        const menu = this.nextElementSibling;
        if (!menu) return;
        document.querySelectorAll(".more-menu").forEach((m) => {
          if (m !== menu) m.style.display = "none";
        });
        menu.style.display = menu.style.display === "block" ? "none" : "block";
        menu.style.right = "0";
        menu.style.top = "30px";
      });
    });

    scope.querySelectorAll(".save-post-btn").forEach((item) => {
      if (item.dataset.mmunBound === "1") return;
      item.dataset.mmunBound = "1";
      item.addEventListener("click", function (e) {
        e.stopPropagation();
        const menu = this.closest(".more-menu");
        if (menu) menu.style.display = "none";
        if (typeof window.showSaveToast === "function") {
          window.showSaveToast();
        } else {
          showMiniToast("Post saved!");
        }
      });
    });
  }

  function attachCommentLikeListeners() {
    document.querySelectorAll(".like-comment-btn").forEach((btn) => {
      if (btn.dataset.mmunBound === "1") return;
      btn.dataset.mmunBound = "1";
      btn.addEventListener("click", async function () {
        const commentId = this.dataset.commentId;
        const countEl = this.querySelector(".like-count");
        const svg = this.querySelector("svg");
        const currentUser = getStoredMainUser();

        if (!currentUser) {
          showMiniToast("Log in to like comments.");
          return;
        }

        const wasLiked = this.classList.contains("liked");
        const nowLiked = !wasLiked;
        const prevCount = parseInt(countEl?.textContent || "0", 10) || 0;

        this.classList.toggle("liked", nowLiked);
        this.style.color = nowLiked ? "#ef4444" : "#64748b";
        if (svg) svg.setAttribute("fill", nowLiked ? "currentColor" : "none");
        if (countEl) countEl.textContent = String(Math.max(0, prevCount + (nowLiked ? 1 : -1)));

        try {
          const res = await fetch(`/comments/${encodeURIComponent(commentId)}/like`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "same-origin",
            body: JSON.stringify({ username: currentUser }),
          });
          if (!res.ok) throw new Error("Failed");
          const data = await res.json();
          this.classList.toggle("liked", Boolean(data.liked));
          this.style.color = data.liked ? "#ef4444" : "#64748b";
          if (svg) svg.setAttribute("fill", data.liked ? "currentColor" : "none");
          if (countEl && data.likesCount != null) countEl.textContent = String(data.likesCount);
        } catch (err) {
          console.error(err);
          this.classList.toggle("liked", wasLiked);
          this.style.color = wasLiked ? "#ef4444" : "#64748b";
          if (svg) svg.setAttribute("fill", wasLiked ? "currentColor" : "none");
          if (countEl) countEl.textContent = String(prevCount);
        }
      });
    });
  }

  function isPostMediaVideo(postData, src, index) {
    const explicit = Array.isArray(postData.mediaTypes)
      ? String(postData.mediaTypes[index] || "").toLowerCase()
      : "";
    return explicit.startsWith("video") || VIDEO_EXT_RE.test(String(src || ""));
  }

  function timeAgo(date) {
    const now = new Date();
    const past = new Date(date);
    const diff = now - past;
    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    const weeks = Math.floor(days / 7);
    const months = Math.floor(days / 30);
    const years = Math.floor(days / 365);

    if (seconds < 60) return "just now";
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    if (weeks < 5) return `${weeks}w ago`;
    if (months < 12) return `${Math.max(1, months)}mo ago`;
    return `${years}y ago`;
  }

  function navigateToUser(targetName) {
    const clean = String(targetName || "").trim();
    if (!clean) return;
    if (typeof window.openMMUNProfile === "function") {
      window.openMMUNProfile(clean);
      return;
    }
    const me = getStoredMainUser();
    if (typeof me === "string" && me.toLowerCase() === clean.toLowerCase()) {
      window.location.href = "/userProfile";
      return;
    }
    const form = document.createElement("form");
    form.method = "POST";
    form.action = "/user";
    form.style.display = "none";
    const input = document.createElement("input");
    input.type = "hidden";
    input.name = "username";
    input.value = clean;
    form.appendChild(input);
    document.body.appendChild(form);
    form.submit();
    form.remove();
  }

  window.visitUser = window.visitUser || ((username) => navigateToUser(username));

  async function updateFollowers() {
    if (!isOwnerMode || !followersElement) return;
    try {
      const response = await fetch("/followersCount", { credentials: "same-origin" });
      if (!response.ok) return;
      const data = await response.json();
      if (data?.followersCount != null) {
        followersElement.innerHTML = `<br>${Number(data.followersCount).toLocaleString()}`;
      }
    } catch (err) {
      console.log("→ followers update failed", err);
    }
  }

  if (isOwnerMode) {
    updateFollowers();
    setInterval(updateFollowers, 30000);
  }

  function attachSeeMoreListeners(postEl) {
    const desc = postEl.querySelector(".desc-text");
    const btn = postEl.querySelector(".see-more");
    if (!desc || !btn) return;
    const raw = desc.textContent.trim();
    if (!raw || raw.length < 140) {
      btn.classList.add("hidden");
      desc.classList.remove("is-clamped");
      return;
    }
    desc.classList.add("is-clamped");
    btn.classList.remove("hidden");
    btn.textContent = "See more";
    btn.addEventListener("click", () => {
      const clamped = desc.classList.toggle("is-clamped");
      btn.textContent = clamped ? "See more" : "See less";
    });
  }

  async function renderPosts() {
    if (!postsContainer) return;
    postsContainer.innerHTML = `
      <div class="pb-loading" role="status" aria-live="polite">
        <div class="pb-loading-text">Loading posts...</div>
        <div class="loadB pb-loadB" aria-hidden="true"></div>
      </div>
    `;

    let postsFetchTimer = null;
    const endpoint = isOwnerMode
      ? "/posts/data/vidualPosts"
      : profileUsername
        ? `/posts/data/${encodeURIComponent(profileUsername)}`
        : "/posts/data/vidualPosts";
    const startedAtIso = new Date().toISOString();
    const startedMs = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
    const elapsedNow = () =>
      Math.round((typeof performance !== "undefined" && performance.now ? performance.now() : Date.now()) - startedMs);
    let timedOut = false;
    let lastStatus = null;
    let controller = null;
    try {
      console.log("[PROFILE-DIAG][FE] START", {
        section: "posts",
        url: endpoint,
        isOwnerMode,
        profileUsername,
        startedAt: startedAtIso,
        timeoutMs: 12000,
      });
      controller = typeof AbortController === "function" ? new AbortController() : null;
      const timeoutPromise = new Promise((_, reject) => {
        postsFetchTimer = setTimeout(() => {
          timedOut = true;
          if (controller) {
            try {
              controller.abort("client_timeout_12000ms");
            } catch {}
          }
          const abortErr = new Error("Loading posts took too long. Tap Retry.");
          abortErr.name = "AbortError";
          abortErr.abortReason = "client_timeout_12000ms";
          reject(abortErr);
        }, 12000);
      });
      const fetchOpts = {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
      };
      if (controller) fetchOpts.signal = controller.signal;
      const res = await Promise.race([fetch(endpoint, fetchOpts), timeoutPromise]);
      clearTimeout(postsFetchTimer);
      postsFetchTimer = null;
      lastStatus = res.status;
      const contentType = String(res.headers.get("content-type") || "").toLowerCase();
      if (res.status === 401) {
        console.warn("[PROFILE-DIAG][FE] HTTP_401", {
          section: "posts",
          url: endpoint,
          startedAt: startedAtIso,
          elapsedMs: elapsedNow(),
          status: res.status,
          contentType,
        });
        postsContainer.innerHTML = `<div class="pb-empty" style="margin:8px 0;">
          <div>Please log in to view posts.</div>
        </div>`;
        return;
      }
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);

      if (!contentType.includes("application/json")) {
        console.warn("[PROFILE-DIAG][FE] BAD_CONTENT_TYPE", {
          section: "posts",
          url: endpoint,
          startedAt: startedAtIso,
          elapsedMs: elapsedNow(),
          status: res.status,
          contentType,
        });
        postsContainer.innerHTML = `<div class="pb-empty" style="margin:8px 0;">
          <div>Please log in to view posts.</div>
        </div>`;
        return;
      }

      const rawPosts = await res.json();
      const posts = Array.isArray(rawPosts) ? rawPosts : [];
      console.log("[PROFILE-DIAG][FE] OK", {
        section: "posts",
        url: endpoint,
        startedAt: startedAtIso,
        elapsedMs: elapsedNow(),
        status: res.status,
        contentType,
        postCount: posts.length,
      });
      posts.sort((a, b) => {
        const dateA = new Date(a.date || a.createdAt || 0);
        const dateB = new Date(b.date || b.createdAt || 0);
        return dateB - dateA;
      });

      postsContainer.innerHTML = "";

      if (!posts.length) {
        postsContainer.innerHTML = `
          <div class="pb-empty" style="margin:8px 0;">
            <div>${isOwnerMode ? "You haven't posted anything yet." : `@${escapePostHtml(profileUsername || "User")} hasn't posted anything yet.`}</div>
          </div>
        `;
        return;
      }

      const currentUser = getStoredMainUser();
      const commentPromises = new Map();

      const frag = document.createDocumentFragment();
      for (const postData of posts) {
        const post = document.createElement("div");
        post.classList.add("POST-ITEM");
        const postId = String(postData._id || "");
        post.dataset.postId = postId;

        let mediaArray = [];
        if (Array.isArray(postData.mediaLinks)) {
          mediaArray = postData.mediaLinks.filter(Boolean);
        } else if (typeof postData.mediaLinks === "string" && postData.mediaLinks.trim()) {
          mediaArray = [postData.mediaLinks.trim()];
        } else if (Array.isArray(postData.mediaLink)) {
          mediaArray = postData.mediaLink.filter(Boolean);
        } else if (typeof postData.mediaLink === "string" && postData.mediaLink.trim()) {
          mediaArray = [postData.mediaLink.trim()];
        }

        let mediaHTML = "";
        const mediaCount = mediaArray.length;
        if (mediaCount > 0) {
          const visibleMedia = mediaArray.slice(0, 4);
          const extra = mediaCount - 4;
          const isOneMedia = mediaCount === 1;
          const isMultiMedia = mediaCount >= 2;
          let bgMediaUrl = "";
          if (isMultiMedia) {
            for (let i = mediaArray.length - 1; i >= 0; i -= 1) {
              const candidate = mediaArray[i];
              if (!isPostMediaVideo(postData, candidate, i)) {
                bgMediaUrl = String(candidate || "").trim();
                break;
              }
            }
            if (!bgMediaUrl && Array.isArray(postData.mediaPosters)) {
              const posterCandidate = postData.mediaPosters.find(Boolean);
              if (posterCandidate) bgMediaUrl = String(posterCandidate).trim();
            }
          }
          const safeCssBgUrl = bgMediaUrl ? bgMediaUrl.replace(/["'()\\]/g, "\\$&") : "";
          const fbMediaStyle = safeCssBgUrl ? ` style="background-image:url('${escapePostHtml(safeCssBgUrl)}')"` : "";
          const bgMarkup = bgMediaUrl
            ? `<img class="fb-media-bg" src="${escapePostHtml(bgMediaUrl)}" alt="" loading="lazy" decoding="async" aria-hidden="true" />`
            : "";

          mediaHTML = `
            <div class="fb-media media-${Math.min(mediaCount, 4)}${isMultiMedia ? " is-multi-media" : ""}"${fbMediaStyle}>
              ${bgMarkup}
              ${visibleMedia
                .map((src, index) => {
                  const isLast = index === 3 && extra > 0;
                  const itemIsVideo = isPostMediaVideo(postData, src, index);
                  const isVideoClass = itemIsVideo ? "video-1" : "video-n";
                  const posterUrl = itemIsVideo
                    ? escapePostHtml(
                        (Array.isArray(postData.mediaPosters) && postData.mediaPosters[index]) ||
                          `/api/reels/poster?postId=${encodeURIComponent(postId)}&index=${index}`,
                      )
                    : "";
                  const hlsCandidate =
                    itemIsVideo &&
                    Array.isArray(postData.mediaHlsLinks) &&
                    postData.mediaHlsLinks[index]
                      ? String(postData.mediaHlsLinks[index]).trim()
                      : "";
                  const effectiveVideoSrc = itemIsVideo && hlsCandidate ? hlsCandidate : src;
                  const isM3u8Src = itemIsVideo && /\.m3u8(\?|$)/i.test(effectiveVideoSrc);
                  const fallbackMp4Src = itemIsVideo && !/\.m3u8(\?|$)/i.test(src) ? src : "";
                  return `
                    <div class="media-box ${isOneMedia ? `borderNone ${isVideoClass}` : ""} ${isLast ? "dark" : ""}">
                      ${
                        itemIsVideo
                          ? `<div class="feed-video-stage">
                              <div class="feed-video-loader loads" style="display:none;">
                                <div class="loadB"></div>
                              </div>
                              <video class="feed-post-video ${isOneMedia ? "oneMedia" : "notOneMedia"}" ${isM3u8Src ? `data-hls-src="${escapePostHtml(effectiveVideoSrc)}"` : `data-video-src="${escapePostHtml(effectiveVideoSrc)}"`} ${fallbackMp4Src ? `data-fallback-src="${escapePostHtml(fallbackMp4Src)}"` : ""} poster="${posterUrl}" playsinline webkit-playsinline muted preload="none" loop data-index="${index}" data-post-id="${escapePostHtml(postId)}"></video>
                              <div class="feed-video-overlay-actions">
                                <button type="button" class="feed-video-ctrl-btn feed-video-mute-btn" aria-label="Toggle video sound" title="Mute or unmute">
                                  <span class="material-symbols-outlined">volume_off</span>
                                </button>
                              </div>
                              <div class="mmun-timeline-wrap">
                                <div class="mmun-timeline-row">
                                  <div class="mmun-timeline" role="slider" aria-label="Video timeline">
                                    <div class="mmun-timeline-track">
                                      <div class="mmun-timeline-buffer"></div>
                                      <div class="mmun-timeline-played"></div>
                                      <div class="mmun-timeline-thumb"></div>
                                    </div>
                                  </div>
                                  <span class="mmun-timeline-time">0:00 / 0:00</span>
                                  <span class="mmun-buffer-stat" title="Preloaded buffer">0% buf</span>
                                </div>
                              </div>
                            </div>`
                          : `<img src="${escapePostHtml(src)}" data-index="${index}" data-full="true" alt="Post media ${index + 1}" onclick="openMediaViewer(this)" loading="lazy" decoding="async"/>`
                      }
                      ${isLast ? `<div class="media-overlay">+${extra}</div>` : ""}
                    </div>
                  `;
                })
                .join("")}
            </div>
          `;
        }

        const wl = window.MMUNWeightedLike;
        const likeScores = wl
          ? wl.normalizeScores(postData.likeScores, postData.likes ?? postData.likesCount ?? 0)
          : [0, Number(postData.likes ?? postData.likesCount ?? 0) || 0, 0];
        const likesCount = wl ? wl.getTotalScore(likeScores, 0) : Number(postData.likes ?? postData.likesCount ?? 0);
        const isLiked =
          Number(postData.userLikeScore || 0) > 0 ||
          (Array.isArray(postData.likedBy) && currentUser ? postData.likedBy.includes(currentUser) : false);
        const userLikeScore = Number(postData.userLikeScore || (isLiked ? 1 : 0));
        const dominantLikeScore = Number(postData.dominantLikeScore || (wl ? wl.getDominantScore(likeScores, likesCount) : 1));
        const displayLikeScore = isLiked && (userLikeScore === 5 || userLikeScore === 3) ? userLikeScore : dominantLikeScore;
        const domHeartSrc = wl ? wl.getHeartSrc(displayLikeScore, true) : "/Assets/MMUN-red-heart-svg.svg";
        const domClass = wl
          ? wl.getScoreClass(isLiked, displayLikeScore)
          : isLiked
            ? displayLikeScore === 5
              ? "is-wl-green"
              : displayLikeScore === 3
                ? "is-wl-blue"
                : "is-wl-red"
            : "";
        const wlTopOpt = wl ? wl.renderOptionMarkup(5, "floating") : "";
        const wlBotOpt = wl ? wl.renderOptionMarkup(3, "floating") : "";
        const hypeText = isLiked ? "LIKED" : "LIKE";
        const initialCommentCount = Number(
          postData.commentCount ??
            (Array.isArray(postData.comments) ? postData.comments.length : 0),
        );
        const authorName = String(postData.fromName || "Unknown");
        const safeAuthorAttr = escapePostHtml(authorName);
        const description = String(postData.description || "").trim();
        const postUrl = `${window.location.origin}/post/${encodeURIComponent(postId)}`;

        post.innerHTML = `
          <div class="POST-HEADER" data-visit-user="${safeAuthorAttr}"
               style="display:flex;align-items:center;padding:10px 15px;cursor:pointer;">
            <img class="profileImg" src="${escapePostHtml(postData.fromPic || "/Assets/media/defaultProfile.png")}" alt="${safeAuthorAttr}" loading="lazy" decoding="async">
            <div style="min-width:0;">
              <strong>${safeAuthorAttr}</strong><br>
              <small style="color:#aaa;">${postData.date || postData.createdAt ? timeAgo(postData.date || postData.createdAt) : "Just now"}</small>
            </div>
          </div>

          <div class="POST-DESCRIPTION">
            <p class="desc-text ${description ? "" : "hidden"}">${escapePostHtml(description)}</p>
            <button type="button" class="see-more hidden" style="background:none;border:none;color:#38bdf8;font-size:0.85rem;padding:4px 0;cursor:pointer;">See more</button>
          </div>

          <div class="POST-MEDIA" data-post-id="${escapePostHtml(postId)}">
            ${mediaHTML}
            <div class="media-viewer hidden">
              <span class="nav left" onclick="navigateMedia(-1)">❮</span>
              <img class="viewer-img" alt="Full screen media" />
              <span class="nav right" onclick="navigateMedia(1)">❯</span>
              <span class="close-viewer" onclick="closeMediaViewer()">✕</span>
            </div>
          </div>

          <div class="POST-ACTIONS">
            <div class="mmun-wl-wrap">
              ${wlTopOpt}
              <button type="button" class="like-btn ${isLiked ? "liked" : ""} ${domClass}"
                      data-post-id="${escapePostHtml(postId)}"
                      data-liked="${isLiked}"
                      data-user-score="${userLikeScore}"
                      data-dominant-score="${dominantLikeScore}"
                      data-like-scores="${escapePostHtml(JSON.stringify(likeScores))}"
                      style="display:flex; align-items:center; gap:5px;">
                ${wl && typeof wl.renderHeartSvg === "function" ? wl.renderHeartSvg() : `<img class="truelikedImg ${isLiked ? "" : "hidden"}" src="${domHeartSrc}" alt="" /><img class="falselikedImg ${isLiked ? "hidden" : ""}" src="/Assets/MMUN-white-heart-svg.svg" alt="" />`}
                <span class="hypeText">${hypeText}</span><span class="pLikesCount" style="padding-right: 3px">${likesCount}</span>
              </button>
              ${wlBotOpt}
            </div>

            <button type="button" class="comment-btn" style="display:flex;align-items:center;gap:5px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2z"></path>
              </svg>
              Insights <span class="comment-count">${initialCommentCount}</span>
            </button>

            <button type="button" class="share-btn" data-post-id="${escapePostHtml(postId)}" data-post-url="${escapePostHtml(postUrl)}" title="Share this post" style="display:flex;align-items:center;gap:5px;border:none;background:none;cursor:pointer;padding:5px;">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="18" cy="5" r="3"></circle>
                <circle cx="6" cy="12" r="3"></circle>
                <circle cx="18" cy="19" r="3"></circle>
                <line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line>
                <line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line>
              </svg>
              <span>Share</span>
            </button>

            <div class="more-wrapper" style="position: relative;">
              <button type="button" class="more-btn" data-post-id="${escapePostHtml(postId)}" style="font-size:18px;background:none;border:none;color:#aaa;cursor:pointer;padding:0 8px;">•••</button>
              <div class="more-menu" data-post-id="${escapePostHtml(postId)}">
                <div class="more-menu-item save-post-btn">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M17 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V7l-4-4zm-5 16c-1.66 0-3-1.34-3-3s1.34-3 3-3 3 1.34 3 3-1.34 3-3 3zm3-10H5V5h10v4z"/>
                  </svg>
                  Save post
                </div>
              </div>
            </div>
          </div>
        `;

        post.querySelector(".POST-HEADER")?.addEventListener("click", () => {
          navigateToUser(authorName);
        });
        attachSeeMoreListeners(post);
        frag.appendChild(post);

        if (postData.commentCount == null && postId) {
          commentPromises.set(postId, post);
        }
      }

      postsContainer.appendChild(frag);
      postsContainer.querySelectorAll(".POST-ITEM").forEach((postEl) => {
        if (typeof window.observeThis === "function") window.observeThis(postEl);
        hydratePostMediaState(postEl);
        attachLikeListeners(postEl);
        attachShareListeners(postEl);
        attachMoreMenuListeners(postEl);
      });

      // Fetch comment counts asynchronously in small batches so posts appear immediately without stalling
      const entries = [...commentPromises.entries()].slice(0, 18);
      for (let i = 0; i < entries.length; i += 4) {
        const chunk = entries.slice(i, i + 4);
        Promise.allSettled(
          chunk.map(async ([pid, postEl]) => {
            const cRes = await fetch("/obtain/commentsP", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              credentials: "same-origin",
              body: JSON.stringify({ postId: pid }),
            });
            if (!cRes.ok) return;
            const cData = await cRes.json();
            const arr = cData.commentsData || cData.comments || cData.data || [];
            const cntEl = postEl.querySelector(".comment-count");
            if (cntEl && Array.isArray(arr)) cntEl.textContent = String(arr.length);
          }),
        );
      }
    } catch (err) {
      if (postsFetchTimer) clearTimeout(postsFetchTimer);
      console.error("[PROFILE-DIAG][FE] FAIL", {
        section: "posts",
        url: endpoint,
        startedAt: startedAtIso,
        elapsedMs: elapsedNow(),
        status: lastStatus,
        errName: err?.name || "Error",
        errMessage: err?.message || String(err),
        abortReason:
          err?.abortReason ||
          (timedOut
            ? "client_timeout_12000ms"
            : controller?.signal?.aborted
              ? String(controller.signal.reason || "signal_aborted")
              : err?.name || "error"),
      });
      const errMsg =
        err?.name === "AbortError"
          ? "Loading posts took too long. Tap Retry."
          : "Failed to load posts. Tap Retry.";
      postsContainer.innerHTML = `
        <div class="pb-empty" style="margin:8px 0;">
          <div>${escapePostHtml(errMsg)}</div>
          <button type="button" class="pb-ghost-btn" data-posts-retry="1">Retry</button>
        </div>
      `;
      postsContainer.querySelector("[data-posts-retry]")?.addEventListener("click", () => {
        renderPosts();
      });
    }
  }

  renderPosts();

  /* ───── Comments Drawer ───── */
  function closePostComments() {
    commentDrawerP?.classList.remove("show");
    if (overlay) overlay.style.display = "none";
    document.body.style.overflow = "";
  }

  function renderComments(post) {
    if (!post || !commentListP) return;
    const postId = post.dataset.postId;
    commentListP.innerHTML = "";

    fetch("/obtain/commentsP", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ postId }),
    })
      .then((res) => res.json())
      .then((data) => {
        const comments = Array.isArray(data?.commentsData) ? data.commentsData : [];
        comments.forEach((c) => {
          const div = document.createElement("div");
          div.classList.add("comment-item");
          div.style.cssText =
            "display:flex;align-items:flex-start;gap:12px;margin-bottom:12px;padding:8px 12px;";

          const isLiked = Boolean(c.hasLiked);
          const authorName = String(c.from || "").trim();
          const authorInitial = authorName ? authorName[0].toUpperCase() : "?";

          div.innerHTML = `
            <div class="comment-pic" style="
              width:36px;height:36px;border-radius:50%;flex-shrink:0;
              background:#3b82f6;color:white;display:flex;align-items:center;
              justify-content:center;font-weight:bold;font-size:16px;
              cursor:${authorName ? "pointer" : "default"};
            "></div>
            <div style="flex:1;min-width:0;">
              <strong class="comment-author-name" style="cursor:${authorName ? "pointer" : "default"};"></strong>
              <div class="comment-body-text" style="margin-top:2px;word-break:break-word;"></div>
              <small style="color:#888;font-size:12px;">
                ${new Date(c.time).toLocaleString([], { hour: "2-digit", minute: "2-digit", day: "numeric", month: "short" })}
              </small>
            </div>
            <button type="button" class="like-comment-btn ${isLiked ? "liked" : ""}"
                    data-comment-id="${escapePostHtml(c._id)}"
                    style="background:none;border:none;cursor:pointer;padding:6px;display:flex;align-items:center;gap:6px;color:${isLiked ? "#ef4444" : "#64748b"}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="${isLiked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2">
                <path d="M7 11v9m-4-9v9h4m4-9v9m-4-9h4m-4 0v-4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4m-4 5h4"/>
              </svg>
              <span class="like-count">${c.likesCount || 0}</span>
            </button>
          `;

          const picNode = div.querySelector(".comment-pic");
          const nameNode = div.querySelector(".comment-author-name");
          const bodyNode = div.querySelector(".comment-body-text");
          if (picNode) picNode.textContent = authorInitial;
          if (nameNode) nameNode.textContent = authorName || "User";
          if (bodyNode) bodyNode.textContent = String(c.comment || "");

          if (authorName) {
            const go = (e) => {
              e.stopPropagation();
              navigateToUser(authorName);
            };
            picNode?.addEventListener("click", go);
            nameNode?.addEventListener("click", go);
          }

          commentListP.appendChild(div);
        });
        attachCommentLikeListeners();
      })
      .catch((err) => console.error("Comments load error:", err));
  }

  if (postsContainer && commentDrawerP) {
    postsContainer.addEventListener("click", (e) => {
      const btn = e.target.closest(".comment-btn");
      if (!btn) return;
      const post = btn.closest(".POST-ITEM");
      if (!post) return;
      commentDrawerP.dataset.activePostId = post.dataset.postId;
      renderComments(post);
      commentDrawerP.classList.add("show");
      if (overlay) overlay.style.display = "block";
      document.body.style.overflow = "hidden";
    });
  }

  closeCommentsP?.addEventListener("click", closePostComments);
  commentHeaderP?.addEventListener("click", closePostComments);
  overlay?.addEventListener("click", closePostComments);

  sendCommentP?.addEventListener("click", async () => {
    const text = newCommentP?.value.trim() || "";
    if (!text) return;
    const activePostId = commentDrawerP?.dataset.activePostId;
    if (!activePostId) return;
    const postEl = document.querySelector(`.POST-ITEM[data-post-id="${activePostId}"]`);
    const postOwner = postEl?.querySelector(".POST-HEADER strong")?.textContent || "";
    const currentUser = getStoredMainUser();

    try {
      const res = await fetch("/post/commentsP", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          postId: activePostId,
          from: currentUser,
          to: postOwner,
          comment: text,
          time: new Date(),
        }),
      });
      if (!res.ok) throw new Error("Failed to post comment");
      if (newCommentP) newCommentP.value = "";
      if (postEl) {
        const cntEl = postEl.querySelector(".comment-count");
        if (cntEl) cntEl.textContent = String((parseInt(cntEl.textContent || "0", 10) || 0) + 1);
        renderComments(postEl);
      }
      if (commentListP) commentListP.scrollTop = commentListP.scrollHeight;
    } catch (err) {
      console.error(err);
      showMiniToast("Error posting comment.");
    }
  });

  function tryCloseForeignOverlay() {
    try {
      if (
        window.parent &&
        window.parent !== window &&
        typeof window.parent.closeForeignUserOverlay === "function"
      ) {
        window.parent.closeForeignUserOverlay();
        return true;
      }
    } catch {
      // Cross-origin parent frame (e.g. embedded preview) — fall through to normal navigation
    }
    return false;
  }

  window.exit = function exit() {
    const editBeacon = localStorage.getItem("editAuthBeacon") || null;
    if (editBeacon) {
      localStorage.removeItem("editAuthBeacon");
      if (!tryCloseForeignOverlay()) {
        window.location.href = "/home";
      }
      return;
    }
    if (tryCloseForeignOverlay()) {
      return;
    }
    let sameOriginRef = false;
    try {
      if (document.referrer) {
        sameOriginRef = new URL(document.referrer).origin === window.location.origin;
      }
    } catch {}
    if (sameOriginRef && window.history.length > 1) {
      let left = false;
      const markLeft = () => {
        left = true;
      };
      window.addEventListener("pagehide", markLeft, { once: true });
      window.addEventListener("beforeunload", markLeft, { once: true });
      window.history.back();
      setTimeout(() => {
        if (!left) window.location.href = "/home";
      }, 400);
    } else if (window.history.length > 1) {
      window.history.back();
    } else {
      window.location.href = "/home";
    }
  };

  if (isOwnerMode) {
    const logOut = document.querySelector(".log-out");
    if (logOut && !logOut.querySelector("a[href='/editProfile']")) {
      logOut.addEventListener("click", () => {
        localStorage.clear();
        window.location.href = "/logout";
      });
    }
  }

  window.showTonner =
    window.showTonner ||
    function showTonner(value) {
      if (!showTonnerDiv) return;
      const str = String(value || "");
      if (str.slice(0, 2) === "no") {
        showTonnerDiv.textContent = str;
      } else if (Handle) {
        Handle.innerText = str;
      }
      showTonnerDiv.style.display = "flex";
      setTimeout(() => {
        showTonnerDiv.style.display = "none";
      }, 1400);
    };
})();