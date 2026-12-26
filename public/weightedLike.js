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

  function renderOptionMarkup(score, variant = "floating") {
    const s = score === 5 ? 5 : 3;
    const posClass = s === 5 ? "mmun-wl-opt--top" : "mmun-wl-opt--bottom";
    const sizeClass = variant === "inline" ? " mmun-wl-opt--inline" : "";
    const label = s === 5 ? "Give 5 (green heart)" : "Give 3 (blue heart)";
    return `<button type="button" class="mmun-wl-opt ${posClass}${sizeClass}" data-wl-score="${s}" tabindex="-1" aria-label="${label}"><img src="${HEART_ASSETS[s]}" alt="" /><span class="mmun-wl-score">${s}</span></button>`;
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

      /* Pure CSS hover/focus reveal (JS also toggles .is-wl-open for touch hold/slide) */
      .mmun-wl-wrap:hover > .mmun-wl-opt,
      .mmun-wl-wrap:focus-within > .mmun-wl-opt,
      .mmun-wl-wrap.is-wl-open > .mmun-wl-opt {
        display: flex;
        animation: mmunWlPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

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
      .userLikeHeartBox:hover,
      .userLikeHeartBox:focus-within,
      .userLikeHeartBox.is-wl-open {
        height: auto !important;
        min-height: 86px !important;
        padding: 3px 0 !important;
        border-radius: 16px !important;
        justify-content: space-between !important;
        gap: 2px;
        background: transparent !important;
        backdrop-filter: blur(2px);
        -webkit-backdrop-filter: blur(2px);
        z-index: 160 !important;
      }
      .userLikeHeartBox:hover > .mmun-wl-opt--inline,
      .userLikeHeartBox:focus-within > .mmun-wl-opt--inline,
      .userLikeHeartBox.is-wl-open > .mmun-wl-opt--inline {
        display: flex;
        animation: mmunWlInlinePop 0.16s cubic-bezier(0.22, 1, 0.36, 1) both;
      }

      /* Applied dominant color state on text & badges (5=green, 3=blue, 1=red) */
      .like-btn.liked.is-wl-green .hypeText,
      .like-btn.liked.is-wl-green .pLikesCount,
      .reel-like-btn.liked.is-wl-green .reel-like-count,
      .userLikeHeartBox.is-wl-green .mmun-wl-user-count { color: #4ade80 !important; }
      .like-btn.liked.is-wl-blue .hypeText,
      .like-btn.liked.is-wl-blue .pLikesCount,
      .reel-like-btn.liked.is-wl-blue .reel-like-count,
      .userLikeHeartBox.is-wl-blue .mmun-wl-user-count { color: #60a5fa !important; }
      .like-btn.liked.is-wl-red .hypeText,
      .like-btn.liked.is-wl-red .pLikesCount,
      .reel-like-btn.liked.is-wl-red .reel-like-count,
      .userLikeHeartBox.is-wl-red .mmun-wl-user-count { color: #f87171 !important; }

      [data-theme="light"] .like-btn.liked.is-wl-green .hypeText,
      [data-theme="light"] .like-btn.liked.is-wl-green .pLikesCount,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-green .hypeText,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-green .pLikesCount { color: #15803d !important; }
      [data-theme="light"] .like-btn.liked.is-wl-blue .hypeText,
      [data-theme="light"] .like-btn.liked.is-wl-blue .pLikesCount,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-blue .hypeText,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-blue .pLikesCount { color: #1d4ed8 !important; }
      [data-theme="light"] .like-btn.liked.is-wl-red .hypeText,
      [data-theme="light"] .like-btn.liked.is-wl-red .pLikesCount,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-red .hypeText,
      [data-theme="colorful-light"] .like-btn.liked.is-wl-red .pLikesCount { color: #b91c1c !important; }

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

    const setHot = (score) => {
      hoveredScore = score;
      if (topBtn) topBtn.classList.toggle("is-wl-hot", score === 5);
      if (botBtn) botBtn.classList.toggle("is-wl-hot", score === 3);
    };

    const clearGesture = () => {
      if (holdTimer) {
        clearTimeout(holdTimer);
        holdTimer = null;
      }
      startY = null;
      isSliding = false;
      setHot(null);
      wrapEl.classList.remove("is-wl-open");
    };

    const commitNormalToggle = () => {
      const st = getState();
      if (st.liked) {
        onUnlike();
      } else {
        playScoreBurst(mainEl, 1);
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
      if (Math.abs(dy) >= 10) {
        e.preventDefault();
        e.stopPropagation();
        isSliding = true;
        wrapEl.classList.add("is-wl-open");
        if (dy <= -16) setHot(5);
        else if (dy >= 16) setHot(3);
        else setHot(null);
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
      setHot(null);

      const onMouseMove = (me) => {
        if (!mouseDragging || startY === null) return;
        const dy = me.clientY - startY;
        if (Math.abs(dy) >= 10) {
          isSliding = true;
          wrapEl.classList.add("is-wl-open");
          if (dy <= -16) setHot(5);
          else if (dy >= 16) setHot(3);
          else setHot(null);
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
    renderOptionMarkup,
    playScoreBurst,
    bindControl,
    closeAll: () => {
      document.querySelectorAll(".mmun-wl-wrap.is-wl-open, .userLikeHeartBox.is-wl-open").forEach((el) => {
        el.classList.remove("is-wl-open");
      });
    },
  };
})();
