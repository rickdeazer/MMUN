(function initMMUNWeightedLike() {
  if (window.MMUNWeightedLike) return;

  // Color mapping: 5 = GREEN (top / swipe up), 1 = RED (normal / middle), 3 = BLUE (bottom / swipe down)
  const ORDER = [5, 1, 3];
  const HEART_ASSETS = {
    0: "/Assets/MMUN-white-heart-svg.svg",
    1: "/Assets/MMUN-red-heart-svg.svg",
    3: "/Assets/MMUN-blue-heart-svg.svg",
    5: "/Assets/MMUN-green-heart-svg.svg",
  };
  const SCORE_HEX = {
    1: "#ef4444",
    3: "#3b82f6",
    5: "#22c55e",
  };
  const SCORE_CLASS = {
    1: "is-wl-red",
    3: "is-wl-blue",
    5: "is-wl-green",
  };
  const GUIDE_STORAGE_KEY = "mmun_wl_swipe_guide_count_v1";
  const GUIDE_MAX_SHOWS = 2;
  let activeGuideEl = null;
  let activeGuideTimer = null;

  function getSwipeGuideCount() {
    try {
      const raw = Number(window.localStorage.getItem(GUIDE_STORAGE_KEY) || "0");
      return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : 0;
    } catch {
      return GUIDE_MAX_SHOWS;
    }
  }

  function hasSeenSwipeGuide() {
    return getSwipeGuideCount() >= GUIDE_MAX_SHOWS;
  }

  function markSwipeGuideSeen() {
    try {
      window.localStorage.setItem(GUIDE_STORAGE_KEY, String(getSwipeGuideCount() + 1));
    } catch {}
  }

  function dismissSwipeGuide() {
    if (activeGuideTimer) {
      clearTimeout(activeGuideTimer);
      activeGuideTimer = null;
    }
    if (activeGuideEl) {
      const el = activeGuideEl;
      activeGuideEl = null;
      el.classList.remove("is-visible");
      setTimeout(() => el.remove(), 220);
    }
  }

  function showOneTimeSwipeGuide(anchorEl) {
    if (!anchorEl || hasSeenSwipeGuide()) return;
    markSwipeGuideSeen();
    dismissSwipeGuide();

    const tip = document.createElement("div");
    tip.className = "mmun-wl-guide";
    tip.setAttribute("role", "status");
    tip.setAttribute("aria-live", "polite");
    tip.innerHTML = `
      <span class="mmun-wl-guide-title">Next time on Like</span>
      <span class="mmun-wl-guide-row">
        <span><b class="g5">↑ 5</b> swipe up</span>
        <span class="dot">·</span>
        <span><b class="g3">↓ 3</b> down</span>
        <span class="dot">·</span>
        <span><b class="g1">1</b> tap</span>
      </span>
    `;
    document.body.appendChild(tip);
    activeGuideEl = tip;

    const place = () => {
      if (!anchorEl.isConnected || !tip.isConnected) return;
      const r = anchorEl.getBoundingClientRect();
      const tw = tip.offsetWidth || 228;
      const th = tip.offsetHeight || 48;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 10;

      // Prefer above the button; if near the right edge (e.g. Reels), align right edge safely
      let left = r.left + r.width / 2 - tw / 2;
      if (left + tw > vw - margin) left = vw - tw - margin;
      if (left < margin) left = margin;

      let top = r.top - th - 10;
      if (top < margin) top = Math.min(vh - th - margin, r.bottom + 10);

      tip.style.left = `${Math.round(left)}px`;
      tip.style.top = `${Math.round(top)}px`;
    };

    place();
    requestAnimationFrame(() => {
      place();
      tip.classList.add("is-visible");
    });

    const onDismiss = () => {
      dismissSwipeGuide();
      window.removeEventListener("scroll", onDismiss, true);
      document.removeEventListener("pointerdown", onDismiss, true);
    };
    window.addEventListener("scroll", onDismiss, true);
    setTimeout(() => {
      document.addEventListener("pointerdown", onDismiss, true);
    }, 350);

    activeGuideTimer = setTimeout(onDismiss, 5200);
  }

  function normalizeScores(rawScores, legacyCount = 0) {
    if (Array.isArray(rawScores) && rawScores.length === 3) {
      const s5 = Math.max(0, Math.round(Number(rawScores[0]) || 0));
      const s1 = Math.max(0, Math.round(Number(rawScores[1]) || 0));
      const s3 = Math.max(0, Math.round(Number(rawScores[2]) || 0));
      if (s5 > 0 || s1 > 0 || s3 > 0) return [s5, s1, s3];
    }
    const fallback = Math.max(0, Math.round(Number(legacyCount) || 0));
    return [0, fallback, 0];
  }

  function getTotalScore(rawScores, legacyCount = 0) {
    const [s5, s1, s3] = normalizeScores(rawScores, legacyCount);
    return s5 + s1 + s3;
  }

  function getDominantScore(rawScores, legacyCount = 0) {
    const [s5, s1, s3] = normalizeScores(rawScores, legacyCount);
    const c5 = s5 / 5;
    const c1 = s1 / 1;
    const c3 = s3 / 3;
    if (c5 === 0 && c1 === 0 && c3 === 0) return 1;
    if (c5 > c1 && c5 >= c3) return 5;
    if (c3 > c1 && c3 > c5) return 3;
    return 1;
  }

  function getScoreClass(liked, dominantScore) {
    if (!liked) return "";
    return SCORE_CLASS[dominantScore] || "is-wl-red";
  }

  function getHeartSrc(score, liked = true) {
    if (!liked) return HEART_ASSETS[0];
    return HEART_ASSETS[score] || HEART_ASSETS[1];
  }

  function getScoreColorHex(score) {
    return SCORE_HEX[score] || SCORE_HEX[1];
  }

  function applyScoreClass(el, liked, dominantScore) {
    if (!el || !el.classList) return;
    el.classList.remove("is-wl-red", "is-wl-green", "is-wl-blue");
    if (liked) {
      el.classList.add(SCORE_CLASS[dominantScore] || "is-wl-red");
    }
  }

  function applyHeartImage(imgEl, liked, dominantScore) {
    if (!imgEl) return;
    const target = getHeartSrc(dominantScore, liked);
    if (imgEl.getAttribute("src") !== target) {
      imgEl.setAttribute("src", target);
    }
  }

  function renderHeartSvg(extraClass = "") {
    const cls = extraClass ? `mmun-pad-heart ${extraClass}` : "mmun-pad-heart";
    return `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>`;
  }

  function renderOptionMarkup(score, variant = "floating") {
    const s = score === 5 ? 5 : 3;
    const posClass = s === 5 ? "mmun-wl-opt--top" : "mmun-wl-opt--bottom";
    const sizeClass = variant === "inline" ? " mmun-wl-opt--inline" : "";
    const label = s === 5 ? "Give 5 (green heart)" : "Give 3 (blue heart)";
    return `<button type="button" class="mmun-wl-opt ${posClass}${sizeClass}" data-wl-score="${s}" tabindex="-1" aria-label="${label}"><img src="${HEART_ASSETS[s]}" alt="" /><span class="mmun-wl-score">${s}</span></button>`;
  }

  function readButtonSnapshot(btnEl) {
    if (!btnEl) {
      return { likeScores: [0, 0, 0], likesCount: 0, liked: false, userLikeScore: 0, dominantLikeScore: 1 };
    }
    const liked = btnEl.classList.contains("liked") || btnEl.dataset.liked === "true";
    const countEl = btnEl.querySelector(".pLikesCount, .reel-like-count");
    const fallbackCount = parseInt(countEl?.textContent || "0", 10) || 0;
    let rawScores = null;
    try {
      const parsed = JSON.parse(btnEl.dataset.likeScores || "[]");
      if (Array.isArray(parsed) && parsed.length === 3) rawScores = parsed;
    } catch {}
    const likeScores = normalizeScores(rawScores, fallbackCount);
    const likesCount = getTotalScore(likeScores, fallbackCount);
    const userLikeScore = Number(btnEl.dataset.userScore ?? (liked ? 1 : 0)) || 0;
    const dominantLikeScore = Number(btnEl.dataset.dominantScore ?? getDominantScore(likeScores, likesCount)) || 1;
    return { likeScores, likesCount, liked, userLikeScore, dominantLikeScore };
  }

  function computeOptimisticState(snapshot, action, score) {
    const snap = snapshot || { likeScores: [0, 0, 0], likesCount: 0, liked: false, userLikeScore: 0, dominantLikeScore: 1 };
    const likeScores = normalizeScores(snap.likeScores, snap.likesCount);
    const idxOf = (sc) => (sc === 5 ? 0 : sc === 1 ? 1 : sc === 3 ? 2 : -1);
    const nextScores = [...likeScores];
    const prevUserScore = Number(snap.userLikeScore || 0);
    if (prevUserScore > 0 && idxOf(prevUserScore) >= 0) {
      nextScores[idxOf(prevUserScore)] = Math.max(0, nextScores[idxOf(prevUserScore)] - prevUserScore);
    }
    const nextScore = action === "unlike" ? 0 : (score === 5 || score === 3 || score === 1 ? score : 1);
    if (nextScore > 0 && idxOf(nextScore) >= 0) {
      nextScores[idxOf(nextScore)] += nextScore;
    }
    const likesCount = getTotalScore(nextScores, 0);
    const dominantLikeScore = getDominantScore(nextScores, likesCount);
    return {
      prev: {
        liked: Boolean(snap.liked),
        userLikeScore: prevUserScore,
        likeScores,
        likesCount: Number(snap.likesCount ?? getTotalScore(likeScores, 0)),
        dominantLikeScore: Number(snap.dominantLikeScore ?? getDominantScore(likeScores, snap.likesCount)),
      },
      next: {
        liked: nextScore > 0,
        userLikeScore: nextScore,
        likeScores: nextScores,
        likesCount,
        dominantLikeScore,
      },
    };
  }

  function playHeartPop(heartEl, liked) {
    if (!heartEl) return;
    heartEl.classList.remove("mmun-wl-heart-pop", "mmun-wl-heart-unpop");
    void heartEl.getBoundingClientRect();
    heartEl.classList.add(liked ? "mmun-wl-heart-pop" : "mmun-wl-heart-unpop");
  }

  function applyButtonState(btnEl, state, opts = {}) {
    if (!btnEl || !state) return;
    const liked = Boolean(state.liked);
    const likeScores = normalizeScores(state.likeScores, state.likesCount);
    const totalCount =
      state.likesCount !== undefined && state.likesCount !== null
        ? Number(state.likesCount)
        : getTotalScore(likeScores, 0);
    const userLikeScore =
      state.userLikeScore !== undefined ? Number(state.userLikeScore || 0) : liked ? 1 : 0;
    const dominantLikeScore =
      state.dominantLikeScore !== undefined
        ? Number(state.dominantLikeScore || 1)
        : getDominantScore(likeScores, totalCount);
    const displayScore = liked && (userLikeScore === 5 || userLikeScore === 3) ? userLikeScore : dominantLikeScore;

    btnEl.classList.toggle("liked", liked);
    btnEl.dataset.liked = String(liked);
    btnEl.dataset.userScore = String(userLikeScore);
    btnEl.dataset.dominantScore = String(dominantLikeScore);
    btnEl.dataset.likeScores = JSON.stringify(likeScores);
    applyScoreClass(btnEl, liked, displayScore);

    const hypeEl = btnEl.querySelector(".hypeText");
    if (hypeEl) hypeEl.textContent = liked ? "LIKED" : "LIKE";

    const padHeart = btnEl.querySelector(".mmun-pad-heart");
    if (padHeart) {
      if (opts.animate) playHeartPop(padHeart, liked);
    } else {
      const likedImg = btnEl.querySelector(".truelikedImg, .mmun-heart-img--liked");
      const unlikedImg = btnEl.querySelector(".falselikedImg, .mmun-heart-img--unliked");
      if (likedImg) {
        applyHeartImage(likedImg, true, displayScore);
        likedImg.classList.toggle("hidden", !liked);
      }
      if (unlikedImg) unlikedImg.classList.toggle("hidden", liked);
      if (opts.animate) playHeartPop(liked ? likedImg : unlikedImg, liked);
    }

    const countEl = btnEl.querySelector(".pLikesCount, .reel-like-count");
    if (countEl) countEl.textContent = String(totalCount);
  }

  function injectStyles() {
    const existing = document.getElementById("mmun-weighted-like-styles");
    if (existing) existing.remove();
    const style = document.createElement("style");
    style.id = "mmun-weighted-like-styles";
    style.textContent = `
      /* Transparent wrapper around any normal like button — zero visual change at rest */
      .mmun-wl-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        overflow: visible;
        background: transparent;
        border: none;
        padding: 0;
        margin: 0;
        z-index: 12;
      }
      .mmun-wl-wrap:hover,
      .mmun-wl-wrap:focus-within,
      .mmun-wl-wrap.is-wl-open {
        z-index: 80;
      }

      /* Pre-rendered 5 (green, above) and 3 (blue, below) — hidden with display:none until hover/engage */
      .mmun-wl-opt {
        display: none;
        position: absolute;
        left: 50%;
        transform: translateX(-50%);
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1px;
        min-width: 30px;
        padding: 3px 5px;
        margin: 0;
        border: none;
        outline: none;
        background: transparent;
        box-shadow: none;
        border-radius: 999px;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        z-index: 90;
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), filter 0.14s ease, opacity 0.14s ease;
        opacity: 0.92;
      }
      /* Invisible hover bridges so moving mouse from main button to 5/3 never drops :hover */
      .mmun-wl-opt--top {
        bottom: 100%;
        padding-bottom: 5px;
      }
      .mmun-wl-opt--bottom {
        top: 100%;
        padding-top: 5px;
      }
      .mmun-wl-opt img {
        width: 19px;
        height: 19px;
        object-fit: contain;
        pointer-events: none;
        filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.45));
        transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .mmun-wl-score {
        font-family: "Work Sans", system-ui, -apple-system, sans-serif;
        font-size: 10px;
        font-weight: 800;
        line-height: 1;
        letter-spacing: -0.01em;
        pointer-events: none;
        text-shadow: 0 1px 3px rgba(0, 0, 0, 0.65);
      }

      /* 5 = GREEN, 3 = BLUE, 1 = RED */
      .mmun-wl-opt[data-wl-score="5"] .mmun-wl-score { color: #4ade80; }
      .mmun-wl-opt[data-wl-score="3"] .mmun-wl-score { color: #60a5fa; }

      /* Adapt label readability on light themes automatically */
      [data-theme="light"] .mmun-wl-opt[data-wl-score="5"] .mmun-wl-score,
      [data-theme="colorful-light"] .mmun-wl-opt[data-wl-score="5"] .mmun-wl-score {
        color: #15803d;
        text-shadow: 0 1px 3px rgba(255, 255, 255, 0.9);
      }
      [data-theme="light"] .mmun-wl-opt[data-wl-score="3"] .mmun-wl-score,
      [data-theme="colorful-light"] .mmun-wl-opt[data-wl-score="3"] .mmun-wl-score {
        color: #1d4ed8;
        text-shadow: 0 1px 3px rgba(255, 255, 255, 0.9);
      }
      [data-theme="light"] .mmun-wl-opt img,
      [data-theme="colorful-light"] .mmun-wl-opt img {
        filter: drop-shadow(0 1px 3px rgba(0, 0, 0, 0.2));
      }

      /* Extra 5/3 buttons stay hidden (display:none); scrolling/sliding up gives 5 (green) and down gives 3 (blue). */

      .mmun-wl-opt:hover,
      .mmun-wl-opt.is-wl-hot {
        opacity: 1;
        transform: translateX(-50%) scale(1.24);
      }
      .mmun-wl-opt[data-wl-score="5"]:hover img,
      .mmun-wl-opt[data-wl-score="5"].is-wl-hot img {
        filter: drop-shadow(0 0 8px rgba(34, 197, 94, 0.78));
      }
      .mmun-wl-opt[data-wl-score="3"]:hover img,
      .mmun-wl-opt[data-wl-score="3"].is-wl-hot img {
        filter: drop-shadow(0 0 8px rgba(59, 130, 246, 0.78));
      }
      .mmun-wl-opt:active {
        transform: translateX(-50%) scale(1.06);
      }

      /* First-time swipe guide tooltip (theme-adaptive, borderless, non-blocking) */
      .mmun-wl-guide {
        position: fixed;
        z-index: 9999;
        display: inline-flex;
        flex-direction: column;
        gap: 3px;
        padding: 9px 13px;
        border-radius: 14px;
        background: rgba(15, 23, 42, 0.92);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        color: #f8fafc;
        font-family: system-ui, -apple-system, sans-serif;
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.48);
        pointer-events: none;
        opacity: 0;
        transform: translateY(6px) scale(0.96);
        transition: opacity 0.2s ease, transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
        max-width: calc(100vw - 20px);
        white-space: nowrap;
      }
      .mmun-wl-guide.is-visible {
        opacity: 1;
        transform: translateY(0) scale(1);
      }
      .mmun-wl-guide-title {
        font-size: 10.5px;
        font-weight: 700;
        letter-spacing: 0.03em;
        text-transform: uppercase;
        color: rgba(248, 250, 252, 0.65);
      }
      .mmun-wl-guide-row {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        font-size: 12.5px;
        font-weight: 600;
      }
      .mmun-wl-guide-row .dot {
        opacity: 0.4;
      }
      .mmun-wl-guide-row .g5 { color: #4ade80; font-weight: 800; }
      .mmun-wl-guide-row .g3 { color: #60a5fa; font-weight: 800; }
      .mmun-wl-guide-row .g1 { color: #f87171; font-weight: 800; }
      [data-theme="light"] .mmun-wl-guide,
      [data-theme="colorful-light"] .mmun-wl-guide {
        background: rgba(255, 255, 255, 0.94);
        color: #0f172a;
        box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
      }
      [data-theme="light"] .mmun-wl-guide-title,
      [data-theme="colorful-light"] .mmun-wl-guide-title {
        color: rgba(15, 23, 42, 0.55);
      }
      [data-theme="light"] .mmun-wl-guide-row .g5,
      [data-theme="colorful-light"] .mmun-wl-guide-row .g5 { color: #16a34a; }
      [data-theme="light"] .mmun-wl-guide-row .g3,
      [data-theme="colorful-light"] .mmun-wl-guide-row .g3 { color: #2563eb; }
      [data-theme="light"] .mmun-wl-guide-row .g1,
      [data-theme="colorful-light"] .mmun-wl-guide-row .g1 { color: #dc2626; }

      /* Ensure feed post buttons never clip the revealed above/below options */
      .POST-ACTIONS {
        overflow: visible !important;
      }
      .reel-actions {
        overflow: visible !important;
      }
      .mmun-wl-wrap--reel {
        width: 42px;
      }
      .mmun-wl-wrap--reel .mmun-wl-opt--top {
        bottom: calc(100% - 2px);
      }
      .mmun-wl-wrap--reel .mmun-wl-opt--bottom {
        top: calc(100% - 4px);
      }

      /* Inline transparent wheel inside .userLikeHeartBox on the Users page */
      .userLikeHeartBox {
        overflow: visible;
        background: transparent !important;
      }
      .userLikeHeartBox .mmun-wl-user-core {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        width: 100%;
        cursor: pointer;
      }
      .userLikeHeartBox .mmun-wl-opt--inline {
        position: static;
        transform: none;
        padding: 1px 0;
        min-width: 0;
        width: 100%;
        gap: 0;
        background: transparent !important;
      }
      .userLikeHeartBox .mmun-wl-opt--inline img {
        width: 13px !important;
        height: 13px !important;
      }
      .userLikeHeartBox .mmun-wl-opt--inline .mmun-wl-score {
        font-size: 8px !important;
        line-height: 1;
        margin-top: 1px;
      }
      .userLikeHeartBox .mmun-wl-opt--inline:hover,
      .userLikeHeartBox .mmun-wl-opt--inline.is-wl-hot {
        transform: scale(1.22);
      }

      /* Likes count text stays white on reels / default color everywhere else (only the heart changes color) */

      /* Shared smooth vector heart for Reels, Feed Posts, and Profile Posts (zero bg, zero border, zero decode flash) */
      .reel-like-btn .mmun-pad-heart,
      .like-btn .mmun-pad-heart {
        width: 26px;
        height: 26px;
        flex-shrink: 0;
        overflow: visible;
        pointer-events: none;
        filter: drop-shadow(0 2px 6px rgba(0, 0, 0, 0.72));
        transition: transform 0.16s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.16s ease;
      }
      .like-btn .mmun-pad-heart {
        width: 21px;
        height: 21px;
        filter: none;
      }
      .reel-like-btn .mmun-pad-heart path,
      .like-btn .mmun-pad-heart path {
        fill: none;
        stroke: #ffffff;
        stroke-width: 2;
        stroke-linejoin: round;
        transition: fill 0.14s ease, stroke 0.14s ease;
      }
      [data-theme="light"] .like-btn .mmun-pad-heart path,
      [data-theme="colorful-light"] .like-btn .mmun-pad-heart path {
        stroke: #334155;
      }
      .reel-like-btn.liked.is-wl-red .mmun-pad-heart path,
      .like-btn.liked.is-wl-red .mmun-pad-heart path {
        fill: #ef4444;
        stroke: #ef4444;
      }
      .reel-like-btn.liked.is-wl-green .mmun-pad-heart path,
      .reel-like-btn.is-wl-preview-5 .mmun-pad-heart path,
      .like-btn.liked.is-wl-green .mmun-pad-heart path,
      .like-btn.is-wl-preview-5 .mmun-pad-heart path {
        fill: #22c55e;
        stroke: #22c55e;
      }
      .reel-like-btn.liked.is-wl-blue .mmun-pad-heart path,
      .reel-like-btn.is-wl-preview-3 .mmun-pad-heart path,
      .like-btn.liked.is-wl-blue .mmun-pad-heart path,
      .like-btn.is-wl-preview-3 .mmun-pad-heart path {
        fill: #3b82f6;
        stroke: #3b82f6;
      }
      .reel-like-btn.is-wl-preview-5 .mmun-pad-heart,
      .like-btn.is-wl-preview-5 .mmun-pad-heart {
        filter: drop-shadow(0 0 10px rgba(34, 197, 94, 0.8));
      }
      .reel-like-btn.is-wl-preview-3 .mmun-pad-heart,
      .like-btn.is-wl-preview-3 .mmun-pad-heart {
        filter: drop-shadow(0 0 10px rgba(59, 130, 246, 0.8));
      }
      .like-btn:active .mmun-pad-heart,
      .reel-like-btn:active .mmun-pad-heart {
        transform: scale(0.84);
      }
      @keyframes mmunWlHeartPop {
        0% { transform: scale(0.76); }
        45% { transform: scale(1.26); }
        75% { transform: scale(0.95); }
        100% { transform: scale(1); }
      }
      @keyframes mmunWlHeartUnpop {
        0% { transform: scale(1.1); }
        50% { transform: scale(0.84); }
        100% { transform: scale(1); }
      }
      .mmun-wl-heart-pop {
        animation: mmunWlHeartPop 0.34s cubic-bezier(0.22, 1, 0.36, 1);
      }
      .mmun-wl-heart-unpop {
        animation: mmunWlHeartUnpop 0.22s ease-out;
      }
      .POST-ACTIONS button.like-btn {
        transition: transform 0.14s ease, color 0.14s ease, background 0.16s ease, border-color 0.16s ease;
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
      }
      .POST-ACTIONS button.like-btn.liked {
        color: inherit !important;
      }
      .POST-ACTIONS button.like-btn .pLikesCount {
        color: inherit !important;
      }
      .mmun-wl-wrap--reel .mmun-wl-opt img {
        width: 16px;
        height: 16px;
      }
      .mmun-wl-wrap--reel .mmun-wl-opt[data-wl-score="5"] .mmun-wl-score {
        color: #4ade80;
      }
      .mmun-wl-wrap--reel .mmun-wl-opt[data-wl-score="3"] .mmun-wl-score {
        color: #60a5fa;
      }

      /* Likes count text remains neutral across light themes as well */

      @keyframes mmunWlPopIn {
        0% { opacity: 0; transform: translateX(-50%) scale(0.72); }
        100% { opacity: 0.96; transform: translateX(-50%) scale(1); }
      }
      @keyframes mmunWlInlinePop {
        0% { opacity: 0; transform: scale(0.65); }
        100% { opacity: 0.96; transform: scale(1); }
      }
      @keyframes mmunWlBurstFloat {
        0% { transform: translate(-50%, 0) scale(0.55); opacity: 0; }
        20% { transform: translate(-50%, -10px) scale(1.18); opacity: 1; }
        100% { transform: translate(-50%, -44px) scale(0.95); opacity: 0; }
      }
      @keyframes mmunWlRingPulse {
        0% { transform: translate(-50%, -50%) scale(0.45); opacity: 0.88; }
        100% { transform: translate(-50%, -50%) scale(1.85); opacity: 0; }
      }
      .mmun-wl-burst {
        position: fixed;
        z-index: 2147483290;
        pointer-events: none;
        display: inline-flex;
        align-items: center;
        gap: 3px;
        font-family: "Work Sans", system-ui, -apple-system, sans-serif;
        font-size: 13px;
        font-weight: 900;
        line-height: 1;
        text-shadow: 0 2px 8px rgba(0, 0, 0, 0.5);
        animation: mmunWlBurstFloat 0.68s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      .mmun-wl-burst img {
        width: 15px;
        height: 15px;
        object-fit: contain;
      }
      .mmun-wl-ring {
        position: fixed;
        z-index: 2147483285;
        width: 32px;
        height: 32px;
        border-radius: 999px;
        border: 2.5px solid #ef4444;
        pointer-events: none;
        animation: mmunWlRingPulse 0.46s cubic-bezier(0.22, 1, 0.36, 1) forwards;
      }
      @media (prefers-reduced-motion: reduce) {
        .mmun-wl-opt,
        .mmun-wl-opt img,
        .mmun-wl-burst,
        .mmun-wl-ring {
          transition: none !important;
          animation: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function playScoreBurst(anchorEl, score) {
    if (!anchorEl || !document.body) return;
    injectStyles();
    const s = score === 5 || score === 3 || score === 1 ? score : 1;
    const rect = anchorEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const color = getScoreColorHex(s);

    const ring = document.createElement("div");
    ring.className = "mmun-wl-ring";
    ring.style.left = `${Math.round(cx)}px`;
    ring.style.top = `${Math.round(cy)}px`;
    ring.style.borderColor = color;
    ring.style.boxShadow = `0 0 12px ${color}`;
    document.body.appendChild(ring);

    const burst = document.createElement("div");
    burst.className = "mmun-wl-burst";
    burst.style.left = `${Math.round(cx)}px`;
    burst.style.top = `${Math.round(cy - 6)}px`;
    burst.style.color = color;
    burst.innerHTML = `<img src="${HEART_ASSETS[s]}" alt="" /><span>+${s}</span>`;
    document.body.appendChild(burst);

    setTimeout(() => {
      ring.remove();
      burst.remove();
    }, 720);
  }

  /**
   * Bind hover-reveal + drag/swipe-up(5)/down(3) + wheel-scroll + normal click/unlike
   * onto a wrapper containing:
   *   - .mmun-wl-opt--top[data-wl-score="5"] (green)
   *   - mainEl (normal untouched like button)
   *   - .mmun-wl-opt--bottom[data-wl-score="3"] (blue)
   */
  function bindControl(wrapEl, mainEl, handlers = {}) {
    if (!wrapEl || !mainEl || wrapEl.dataset.mmunWlBound === "1") return;
    wrapEl.dataset.mmunWlBound = "1";
    injectStyles();

    const getState = typeof handlers.getState === "function" ? handlers.getState : () => ({ liked: false, userLikeScore: 0 });
    const onSetScore = typeof handlers.onSetScore === "function" ? handlers.onSetScore : () => {};
    const onUnlike = typeof handlers.onUnlike === "function" ? handlers.onUnlike : () => {};

    const topBtn = wrapEl.querySelector('.mmun-wl-opt[data-wl-score="5"]');
    const botBtn = wrapEl.querySelector('.mmun-wl-opt[data-wl-score="3"]');

    let startY = null;
    let isSliding = false;
    let hoveredScore = null;
    let holdTimer = null;
    let suppressNextClick = false;
    let wheelCooldown = 0;

    const getHeartVisual = () => {
      const svg = mainEl.querySelector(".mmun-pad-heart");
      if (svg) return svg;
      const imgs = mainEl.querySelectorAll(".truelikedImg, .falselikedImg, .mmun-heart-img--liked, .mmun-heart-img--unliked, img");
      for (let i = 0; i < imgs.length; i += 1) {
        if (!imgs[i].classList.contains("hidden")) return imgs[i];
      }
      return imgs[0] || null;
    };

    const setPreview = (score, dy = 0) => {
      mainEl.classList.toggle("is-wl-preview-5", score === 5);
      mainEl.classList.toggle("is-wl-preview-3", score === 3);
      const hv = getHeartVisual();
      if (hv) {
        const clamped = Math.max(-24, Math.min(24, dy));
        hv.style.transform = clamped ? `translateY(${(clamped * 0.36).toFixed(1)}px)` : "";
      }
      // For image-based hearts on feed/users cards, tint visually via drop-shadow preview
      if (hv && hv.tagName === "IMG") {
        if (score === 5) hv.style.filter = "drop-shadow(0 0 8px rgba(34, 197, 94, 0.9))";
        else if (score === 3) hv.style.filter = "drop-shadow(0 0 8px rgba(59, 130, 246, 0.9))";
        else hv.style.filter = "";
      }
    };

    const setHot = (score, dy = 0) => {
      hoveredScore = score;
      if (topBtn) topBtn.classList.toggle("is-wl-hot", score === 5);
      if (botBtn) botBtn.classList.toggle("is-wl-hot", score === 3);
      setPreview(score, dy);
    };

    const clearGesture = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      startY = null;
      isSliding = false;
      setHot(null, 0);
      wrapEl.classList.remove("is-wl-open");
    };

    const commitNormalToggle = () => {
      const st = getState();
      if (st.liked) {
        onUnlike();
      } else {
        playScoreBurst(mainEl, 1);
        showOneTimeSwipeGuide(mainEl);
        onSetScore(1);
      }
    };

    const commitOptionScore = (score) => {
      const s = score === 5 ? 5 : 3;
      const st = getState();
      if (st.liked && Number(st.userLikeScore) === s) {
        onUnlike();
      } else {
        playScoreBurst(mainEl, s);
        showOneTimeSwipeGuide(mainEl);
        onSetScore(s);
      }
    };

    // Direct clicks on the pre-rendered 5 (green) or 3 (blue) options
    [topBtn, botBtn].forEach((opt) => {
      if (!opt) return;
      opt.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        const s = Number(opt.dataset.wlScore);
        clearGesture();
        commitOptionScore(s);
      });
    });

    // Normal click on the main button -> untouched toggle (like 1 / unlike)
    mainEl.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (suppressNextClick) {
        suppressNextClick = false;
        return;
      }
      clearGesture();
      commitNormalToggle();
    });

    // Mouse wheel scroll over the tiny hovered box -> up = 5 (green), down = 3 (blue)
    wrapEl.addEventListener(
      "wheel",
      (e) => {
        const now = Date.now();
        if (Math.abs(e.deltaY) < 4) return;
        e.preventDefault();
        e.stopPropagation();
        if (now < wheelCooldown) return;
        wheelCooldown = now + 260;
        const score = e.deltaY < 0 ? 5 : 3;
        wrapEl.classList.add("is-wl-open");
        setHot(score);
        playScoreBurst(mainEl, score);
        onSetScore(score);
        setTimeout(() => setHot(null), 180);
      },
      { passive: false },
    );

    // Touch slide / hold directly on the main button (prevents page scroll ONLY during drag on the button)
    const onTouchStart = (e) => {
      if (e.touches.length !== 1) return;
      startY = e.touches[0].clientY;
      isSliding = false;
      setHot(null);
      if (holdTimer) clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        wrapEl.classList.add("is-wl-open");
      }, 130);
    };

    const onTouchMove = (e) => {
      if (startY === null || e.touches.length !== 1) return;
      const dy = e.touches[0].clientY - startY;
      if (Math.abs(dy) >= 8) {
        e.preventDefault();
        e.stopPropagation();
        isSliding = true;
        wrapEl.classList.add("is-wl-open");
        if (dy <= -14) setHot(5, dy);
        else if (dy >= 14) setHot(3, dy);
        else setHot(null, dy);
      }
    };

    const onTouchEnd = (e) => {
      if (startY === null) return;
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      const chosen = hoveredScore;
      const slid = isSliding;
      clearGesture();
      if (slid) {
        e.preventDefault();
        e.stopPropagation();
        suppressNextClick = true;
        setTimeout(() => {
          suppressNextClick = false;
        }, 320);
        if (chosen === 5 || chosen === 3) {
          playScoreBurst(mainEl, chosen);
          onSetScore(chosen);
        } else {
          commitNormalToggle();
        }
      }
    };

    mainEl.addEventListener("touchstart", onTouchStart, { passive: true });
    mainEl.addEventListener("touchmove", onTouchMove, { passive: false });
    mainEl.addEventListener("touchend", onTouchEnd, { passive: false });
    mainEl.addEventListener("touchcancel", clearGesture, { passive: true });

    // Desktop mouse press-and-drag up/down on the main button
    let mouseDragging = false;
    mainEl.addEventListener("mousedown", (e) => {
      if (e.button !== 0) return;
      startY = e.clientY;
      mouseDragging = true;
      isSliding = false;
      setHot(null, 0);

      const onMouseMove = (me) => {
        if (!mouseDragging || startY === null) return;
        const dy = me.clientY - startY;
        if (Math.abs(dy) >= 8) {
          isSliding = true;
          wrapEl.classList.add("is-wl-open");
          if (dy <= -14) setHot(5, dy);
          else if (dy >= 14) setHot(3, dy);
          else setHot(null, dy);
        }
      };

      const onMouseUp = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        if (!mouseDragging) return;
        mouseDragging = false;
        const chosen = hoveredScore;
        const slid = isSliding;
        clearGesture();
        if (slid) {
          suppressNextClick = true;
          setTimeout(() => {
            suppressNextClick = false;
          }, 220);
          if (chosen === 5 || chosen === 3) {
            playScoreBurst(mainEl, chosen);
            onSetScore(chosen);
          } else {
            commitNormalToggle();
          }
        }
      };

      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("mouseup", onMouseUp);
    });
  }

  /**
   * Shared controller for any post/reel like control.
   * Reused across homepage feed, reels viewer, and profile pages so every surface feels identical.
   */
  function bindPostLike(wrapEl, btnEl, opts = {}) {
    if (!wrapEl || !btnEl) return;
    const postId = String(opts.postId || btnEl.dataset.postId || "");
    const getUsername = typeof opts.getUsername === "function" ? opts.getUsername : () => null;
    const getSnapshot =
      typeof opts.getSnapshot === "function" ? opts.getSnapshot : () => readButtonSnapshot(btnEl);
    const applyState =
      typeof opts.applyState === "function"
        ? opts.applyState
        : (state, animate) => applyButtonState(btnEl, state, { animate });
    const onAfterOptimistic = typeof opts.onAfterOptimistic === "function" ? opts.onAfterOptimistic : null;
    const onError = typeof opts.onError === "function" ? opts.onError : null;
    const onSound = typeof opts.onSound === "function" ? opts.onSound : null;
    const requireAuth = typeof opts.requireAuth === "function" ? opts.requireAuth : null;

    const sendWeighted = async (action, score) => {
      if (requireAuth && !requireAuth()) return;
      const { prev, next } = computeOptimisticState(getSnapshot(), action, score);
      if (onSound) {
        try {
          onSound(next.liked);
        } catch {}
      }
      applyState(next, true);
      if (onAfterOptimistic) {
        try {
          onAfterOptimistic(next);
        } catch {}
      }
      if (!postId) return;
      try {
        const res = await fetch(`/posts/${encodeURIComponent(postId)}/like`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({ username: getUsername() || null, action, score }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (data && typeof data.likesCount === "number") {
          applyState(
            {
              liked: Boolean(data.liked),
              likesCount: data.likesCount,
              likeScores: data.likeScores,
              userLikeScore: data.userLikeScore,
              dominantLikeScore: data.dominantLikeScore,
            },
            false,
          );
        }
      } catch (err) {
        console.error("Failed to toggle post like:", err);
        applyState(prev, false);
        if (onError) {
          try {
            onError(err);
          } catch {}
        }
      }
    };

    bindControl(wrapEl, btnEl, {
      getState: () => getSnapshot(),
      onSetScore: (chosen) => sendWeighted("set", chosen),
      onUnlike: () => sendWeighted("unlike", null),
    });

    return { sendWeighted };
  }

  injectStyles();

  window.MMUNWeightedLike = {
    ORDER,
    HEART_ASSETS,
    SCORE_HEX,
    SCORE_CLASS,
    normalizeScores,
    getTotalScore,
    getDominantScore,
    getScoreClass,
    getHeartSrc,
    getScoreColorHex,
    applyScoreClass,
    applyHeartImage,
    renderHeartSvg,
    renderOptionMarkup,
    readButtonSnapshot,
    computeOptimisticState,
    playHeartPop,
    applyButtonState,
    playScoreBurst,
    bindControl,
    bindPostLike,
    closeAll: () => {
      document.querySelectorAll(".mmun-wl-wrap.is-wl-open, .userLikeHeartBox.is-wl-open").forEach((el) => {
        el.classList.remove("is-wl-open");
      });
    },
  };
})();
