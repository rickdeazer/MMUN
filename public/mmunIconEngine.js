/* Shared kinetic gradient SVG controls engine for MMUN
 * Reusable across any page: back button, play/pause morph, mute/unmute morph, and Following/For You tab bar.
 * Single shared engine keeps bandwidth tiny and automatically cancels animations when nodes unmount.
 */
(function initMMUNIconEngine() {
  if (window.MMUNIconEngine) return;

  let uidSeq = 0;
  const nextId = (prefix) => `mk-${prefix}-${++uidSeq}`;
  const prefersReduced = () =>
    typeof window !== "undefined" &&
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Shared damped spring curve used by Play/Pause, Mute/Unmute, and Tab Bar underline
  function spring(x, amp = 0.4, freq = 8, phase = 2.0943951) {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    return 1 - Math.pow(2, -8 * x) * Math.cos((x * freq - 0.75) * phase) * amp;
  }

  // Shared animation frame runner with automatic unmount safety
  function createRunner(hostEl) {
    let rafId = 0;
    const cancel = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };
    const run = (duration, stepFn, onDone) => {
      cancel();
      if (prefersReduced() || duration <= 0) {
        stepFn(duration, 1);
        if (onDone) onDone();
        return;
      }
      const t0 = performance.now();
      const loop = (now) => {
        if (!hostEl || !hostEl.isConnected) {
          rafId = 0;
          return;
        }
        const elapsed = Math.max(0, now - t0);
        const k = Math.min(elapsed / duration, 1);
        stepFn(elapsed, k);
        if (elapsed < duration) {
          rafId = requestAnimationFrame(loop);
        } else {
          rafId = 0;
          if (onDone) onDone();
        }
      };
      rafId = requestAnimationFrame(loop);
    };
    return { run, cancel };
  }

  function injectStyles() {
    if (document.getElementById("mmun-kinetic-icon-styles")) return;
    const style = document.createElement("style");
    style.id = "mmun-kinetic-icon-styles";
    style.textContent = `
      .mmun-k-btn {
        --mk-size: 40px;
        --mk-icon: 60%;
        width: var(--mk-size);
        height: var(--mk-size);
        min-width: var(--mk-size);
        min-height: var(--mk-size);
        padding: 0;
        border-radius: 50%;
        border: 2px solid transparent;
        background:
          linear-gradient(#12151e, #12151e) padding-box,
          conic-gradient(from 45deg, #ff2a5f, #ff8c00, #00e676, #0095ff, #ff2a5f) border-box;
        cursor: pointer;
        display: inline-grid;
        place-items: center;
        flex-shrink: 0;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        transition: transform 0.2s ease, box-shadow 0.2s ease;
        box-sizing: border-box;
      }
      .mmun-k-btn:active {
        transform: scale(0.92);
      }
      .mmun-k-btn:focus-visible {
        outline: 2px solid rgba(0, 149, 255, 0.72);
        outline-offset: 2px;
      }
      .mmun-k-btn svg {
        width: var(--mk-icon);
        height: var(--mk-icon);
        overflow: visible;
        pointer-events: none;
        display: block;
      }
      .mmun-k-mute .mmun-k-stage {
        transform-box: view-box;
        transform-origin: 30px 30px;
        will-change: transform;
      }

      /* Kinetic segmented bar (Following | For You) */
      .mmun-k-bar {
        position: relative;
        display: inline-flex;
        align-items: center;
        gap: 20px;
        padding: 7px 18px 12px;
        border-radius: 999px;
        border: 2px solid transparent;
        background:
          linear-gradient(#12151e, #12151e) padding-box,
          conic-gradient(from 45deg, #ff2a5f, #ff8c00, #00e676, #0095ff, #ff2a5f) border-box;
        user-select: none;
        -webkit-tap-highlight-color: transparent;
        box-sizing: border-box;
        max-width: calc(100vw - 104px);
      }
      .mmun-k-spot {
        position: absolute;
        left: 0;
        top: 3px;
        bottom: 3px;
        border-radius: 999px;
        pointer-events: none;
        background: radial-gradient(ellipse at center, rgba(255, 42, 95, 0.32) 0%, rgba(255, 140, 0, 0.1) 65%, transparent 100%);
        transition: background 0.4s ease;
        will-change: transform, width;
      }
      .mmun-k-tab {
        position: relative;
        z-index: 2;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        border: 0;
        background: none;
        color: rgba(255, 255, 255, 0.46);
        font: 700 13.5px/1 system-ui, -apple-system, sans-serif;
        padding: 4px 3px;
        white-space: nowrap;
        cursor: pointer;
        transition: color 0.3s ease;
      }
      .mmun-k-tab.is-active,
      .mmun-k-tab.active {
        color: #ffffff;
      }
      .mmun-k-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        transform: scale(0);
        opacity: 0;
        flex-shrink: 0;
        transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.25s ease;
      }
      .mmun-k-tab[data-mk-idx="0"] .mmun-k-dot { background: #ff5722; }
      .mmun-k-tab[data-mk-idx="1"] .mmun-k-dot { background: #00e676; }
      .mmun-k-tab.is-active .mmun-k-dot,
      .mmun-k-tab.active .mmun-k-dot {
        transform: scale(1);
        opacity: 1;
      }
      .mmun-k-bar > svg {
        position: absolute;
        bottom: 3px;
        left: 0;
        width: 100%;
        height: 14px;
        pointer-events: none;
        overflow: visible;
        z-index: 2;
      }
      @media (max-width: 390px) {
        .mmun-k-bar {
          gap: 14px;
          padding: 6px 14px 11px;
        }
        .mmun-k-tab {
          font-size: 12.5px;
          gap: 5px;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function applySize(el, size) {
    if (typeof size === "number" && size > 0) {
      el.style.setProperty("--mk-size", `${size}px`);
    }
  }

  function gradDefs(idA, idB, botY1 = "100%", botY2 = "0%") {
    return `<defs>
      <linearGradient id="${idA}" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ff2a5f"/><stop offset="100%" stop-color="#ff8c00"/>
      </linearGradient>
      <linearGradient id="${idB}" x1="0%" y1="${botY1}" x2="100%" y2="${botY2}">
        <stop offset="0%" stop-color="#00e676"/><stop offset="100%" stop-color="#0095ff"/>
      </linearGradient>
    </defs>`;
  }

  const muteRegistry = new Set();

  /* ── 1. Back Button (exact recoil wave + chevron flare) ───────────────── */
  function mountBack(el, opts = {}) {
    if (!el) return null;
    if (el._mmunKinetic && el._mmunKinetic.type === "back") return el._mmunKinetic;
    injectStyles();

    const gTop = nextId("bt");
    const gBot = nextId("bb");
    el.classList.add("mmun-k-btn", "mmun-k-back");
    if (opts.size) applySize(el, opts.size);
    if (!el.getAttribute("aria-label")) el.setAttribute("aria-label", opts.label || "Go Back");
    el.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true">
      ${gradDefs(gTop, gBot, "100%", "0%")}
      <path class="mk-head" fill="url(#${gTop})" d="M16,30 L31,15 Q34,15 34,18 L24,28 L44,28 Q46,28 46,30 L16,30 Z"/>
      <path class="mk-tail" fill="url(#${gBot})" d="M16,30 L46,30 Q46,32 44,32 L24,32 L34,42 Q34,45 31,45 L16,30 Z"/>
    </svg>`;

    const head = el.querySelector(".mk-head");
    const tail = el.querySelector(".mk-tail");
    const runner = createRunner(el);

    const trigger = (onComplete) => {
      runner.run(
        420,
        (_, k) => {
          const kick = Math.sin(k * Math.PI * 2) * (1 - k);
          const headX = -kick * 7;
          const tailX = -kick * 4.5;
          const flare = Math.sin(k * Math.PI) * 2.2;
          head.setAttribute("transform", `translate(${headX.toFixed(2)}, ${(-flare).toFixed(2)})`);
          tail.setAttribute("transform", `translate(${tailX.toFixed(2)}, ${flare.toFixed(2)})`);
        },
        () => {
          head.setAttribute("transform", "translate(0,0)");
          tail.setAttribute("transform", "translate(0,0)");
          if (typeof onComplete === "function") onComplete();
        },
      );
    };

    const onEnter = () => trigger();
    const onClick = (e) => {
      if (typeof opts.onClick === "function") {
        e.preventDefault();
        trigger(() => opts.onClick(e));
      } else {
        trigger();
      }
    };

    el.addEventListener("mouseenter", onEnter);
    el.addEventListener("click", onClick);

    const api = {
      type: "back",
      el,
      trigger,
      destroy() {
        runner.cancel();
        el.removeEventListener("mouseenter", onEnter);
        el.removeEventListener("click", onClick);
        delete el._mmunKinetic;
      },
    };
    el._mmunKinetic = api;
    return api;
  }

  /* ── 2. Play / Pause Morph (exact 850ms lag + 450° spring spin) ───────── */
  const PLAY_PAUSE_PTS = {
    a1: [17, 15, 20.5, 15, 24.5, 15, 24.5, 45, 20.5, 45, 17, 45, 15.5, 30],
    b1: [30, 14, 26, 22, 22.5, 30, 30.5, 30, 30.5, 38, 16, 42, 22, 28],
    a2: [35.5, 15, 39.5, 15, 43, 15, 44.5, 30, 43, 45, 39.5, 45, 35.5, 45],
    b2: [30, 14, 34, 22, 37.5, 30, 44, 42, 37, 39, 29.5, 38, 29.5, 30],
  };

  function mountPlayPause(el, opts = {}) {
    if (!el) return null;
    if (el._mmunKinetic && el._mmunKinetic.type === "play-pause") return el._mmunKinetic;
    injectStyles();

    const gL = nextId("gl");
    const gR = nextId("gr");
    el.classList.add("mmun-k-btn", "mmun-k-playpause");
    if (opts.size) applySize(el, opts.size);
    el.style.setProperty("--mk-icon", "57%");

    el.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true">
      ${gradDefs(gL, gR, "0%", "100%")}
      <g class="mk-stage" transform="rotate(0 30 30)">
        <path class="mk-s1" fill="url(#${gL})" d="M17,15 L24,15 L24,45 L17,45 Z"/>
        <path class="mk-s2" fill="url(#${gR})" d="M36,15 L43,15 L43,45 L36,45 Z"/>
      </g>
    </svg>`;

    const stage = el.querySelector(".mk-stage");
    const s1 = el.querySelector(".mk-s1");
    const s2 = el.querySelector(".mk-s2");
    const runner = createRunner(el);

    let playing = opts.playing !== false;
    let cur1 = playing ? 0 : 1;
    let cur2 = playing ? 0 : 1;

    const draw = (c1, c2) => {
      const L = PLAY_PAUSE_PTS.a1.map((v, i) => v + (PLAY_PAUSE_PTS.b1[i] - v) * c1);
      const R = PLAY_PAUSE_PTS.a2.map((v, i) => v + (PLAY_PAUSE_PTS.b2[i] - v) * c2);
      const angle = ((c1 + c2) * 225).toFixed(1);
      stage.setAttribute("transform", `rotate(${angle} 30 30)`);
      s1.setAttribute(
        "d",
        `M${L[0]},${L[1]} Q${L[2]},${L[3]} ${L[4]},${L[5]} L${L[6]},${L[7]} Q${L[8]},${L[9]} ${L[10]},${L[11]} Q${L[12]},${L[13]} ${L[0]},${L[1]} Z`,
      );
      s2.setAttribute(
        "d",
        `M${R[0]},${R[1]} Q${R[2]},${R[3]} ${R[4]},${R[5]} Q${R[6]},${R[7]} ${R[8]},${R[9]} Q${R[10]},${R[11]} ${R[12]},${R[13]} Z`,
      );
    };

    const syncAria = () => {
      el.classList.toggle("playing", playing);
      el.setAttribute("aria-label", playing ? "Pause" : "Play");
    };

    const animateTo = (target, animate = true) => {
      playing = target === 0;
      syncAria();
      if (!animate) {
        runner.cancel();
        cur1 = target;
        cur2 = target;
        draw(cur1, cur2);
        return;
      }
      const sA = cur1;
      const sB = cur2;
      const dur = 850;
      const lag = 120;
      runner.run(dur, (elapsed) => {
        const k1 = Math.min(Math.max(elapsed / (dur - lag), 0), 1);
        const k2 = Math.min(Math.max((elapsed - lag) / (dur - lag), 0), 1);
        cur1 = sA + (target - sA) * spring(k1, 0.4, 8, (2 * Math.PI) / 3);
        cur2 = sB + (target - sB) * spring(k2, 0.4, 8, (2 * Math.PI) / 3);
        draw(cur1, cur2);
      });
    };

    draw(cur1, cur2);
    syncAria();

    const onClick = (e) => {
      if (typeof opts.onToggle === "function") {
        e.stopPropagation();
        const nextPlaying = !playing;
        animateTo(nextPlaying ? 0 : 1, true);
        opts.onToggle(nextPlaying, e);
      } else if (opts.autoToggle !== false) {
        animateTo(playing ? 1 : 0, true);
      }
    };
    if (opts.interactive !== false) {
      el.addEventListener("click", onClick);
    }

    const api = {
      type: "play-pause",
      el,
      isPlaying: () => playing,
      setPlaying: (nextPlaying, animate = true) => animateTo(nextPlaying ? 0 : 1, animate),
      toggle: () => {
        animateTo(playing ? 1 : 0, true);
        return playing;
      },
      destroy() {
        runner.cancel();
        el.removeEventListener("click", onClick);
        delete el._mmunKinetic;
      },
    };
    el._mmunKinetic = api;
    return api;
  }

  /* ── 3. Mute / Unmute Morph (exact spin + speaker split + blast wave) ─── */
  const MUTE_PTS = {
    a1: [38, 22, 44, 30, 38, 38],
    b1: [16, 16, 30, 30, 44, 44],
    a2: [43, 16, 52, 30, 43, 44],
    b2: [44, 16, 30, 30, 16, 44],
  };

  function mountMute(el, opts = {}) {
    if (!el) return null;
    if (el._mmunKinetic && el._mmunKinetic.type === "mute") return el._mmunKinetic;
    injectStyles();

    const gT = nextId("mt");
    const gB = nextId("mb");
    el.classList.add("mmun-k-btn", "mmun-k-mute");
    if (opts.size) applySize(el, opts.size);

    el.innerHTML = `<svg viewBox="0 0 60 60" aria-hidden="true">
      ${gradDefs(gT, gB, "100%", "0%")}
      <g class="mmun-k-stage">
        <path class="mk-spk-t" fill="url(#${gT})" d="M12,24 Q12,22 14,22 L20,22 L30,13 Q32,12 32,15 L32,30 L12,30 Z"/>
        <path class="mk-spk-b" fill="url(#${gB})" d="M12,30 L32,30 L32,45 Q32,48 30,47 L20,38 L14,38 Q12,38 12,36 Z"/>
        <path class="mk-blast" fill="none" stroke="url(#${gB})" stroke-width="3" stroke-linecap="round" opacity="0" d="M46,14 Q56,30 46,46"/>
        <path class="mk-w1" fill="none" stroke="url(#${gT})" stroke-width="3.8" stroke-linecap="round" d="M38,22 Q44,30 38,38"/>
        <path class="mk-w2" fill="none" stroke="url(#${gB})" stroke-width="3.8" stroke-linecap="round" d="M43,16 Q52,30 43,44"/>
      </g>
    </svg>`;

    const stage = el.querySelector(".mmun-k-stage");
    const spkTop = el.querySelector(".mk-spk-t");
    const spkBot = el.querySelector(".mk-spk-b");
    const w1 = el.querySelector(".mk-w1");
    const w2 = el.querySelector(".mk-w2");
    const blast = el.querySelector(".mk-blast");
    const runner = createRunner(el);

    let muted = Boolean(opts.muted);
    let cur1 = muted ? 1 : 0;
    let cur2 = muted ? 1 : 0;

    const drawWaves = (c1, c2) => {
      const spin = ((c1 + c2) * 180).toFixed(1);
      stage.style.transform = `rotate(${spin}deg)`;
      const L = MUTE_PTS.a1.map((v, i) => v + (MUTE_PTS.b1[i] - v) * c1);
      const R = MUTE_PTS.a2.map((v, i) => v + (MUTE_PTS.b2[i] - v) * c2);
      w1.setAttribute("d", `M${L[0].toFixed(1)},${L[1].toFixed(1)} Q${L[2].toFixed(1)},${L[3].toFixed(1)} ${L[4].toFixed(1)},${L[5].toFixed(1)}`);
      w2.setAttribute("d", `M${R[0].toFixed(1)},${R[1].toFixed(1)} Q${R[2].toFixed(1)},${R[3].toFixed(1)} ${R[4].toFixed(1)},${R[5].toFixed(1)}`);
    };

    const syncAria = () => {
      el.classList.toggle("muted", muted);
      el.setAttribute("aria-label", muted ? "Unmute" : "Mute");
      el.setAttribute("aria-pressed", String(muted));
      el.setAttribute("title", muted ? "Unmute video" : "Mute video");
    };

    const animateTo = (target, animate = true) => {
      const nextMuted = target === 1;
      const changed = nextMuted !== muted;
      muted = nextMuted;
      syncAria();
      if (!animate || !changed) {
        if (!animate) {
          runner.cancel();
          cur1 = target;
          cur2 = target;
          drawWaves(cur1, cur2);
          spkTop.setAttribute("transform", "translate(0,0)");
          spkBot.setAttribute("transform", "translate(0,0)");
          blast.setAttribute("opacity", "0");
        }
        return;
      }

      const sA = cur1;
      const sB = cur2;
      const dur = 850;
      const lag = 95;
      runner.run(
        dur,
        (elapsed, raw) => {
          const k1 = Math.min(Math.max(elapsed / (dur - lag), 0), 1);
          const k2 = Math.min(Math.max((elapsed - lag) / (dur - lag), 0), 1);
          cur1 = sA + (target - sA) * spring(k1, 0.42, 8, (2 * Math.PI) / 3);
          cur2 = sB + (target - sB) * spring(k2, 0.42, 8, (2 * Math.PI) / 3);
          drawWaves(cur1, cur2);

          const kick = Math.sin(raw * Math.PI * 2) * (1 - raw) * (target === 1 ? -5 : 5);
          const split = Math.sin(raw * Math.PI * 2.5) * (1 - raw) * 5.5;
          spkTop.setAttribute("transform", `translate(${kick.toFixed(2)}, ${(-split).toFixed(2)})`);
          spkBot.setAttribute("transform", `translate(${kick.toFixed(2)}, ${split.toFixed(2)})`);

          if (target === 0 && raw > 0.25) {
            const bProg = (raw - 0.25) / 0.75;
            blast.setAttribute("opacity", (Math.sin(bProg * Math.PI) * 0.95).toFixed(2));
            blast.setAttribute("transform", `translate(${(bProg * 7).toFixed(1)}, 0)`);
          } else {
            blast.setAttribute("opacity", "0");
          }
        },
        () => {
          spkTop.setAttribute("transform", "translate(0,0)");
          spkBot.setAttribute("transform", "translate(0,0)");
          blast.setAttribute("opacity", "0");
        },
      );
    };

    drawWaves(cur1, cur2);
    syncAria();

    const onClick = (e) => {
      if (typeof opts.onToggle === "function") {
        opts.onToggle(!muted, e);
      } else {
        animateTo(muted ? 0 : 1, true);
      }
    };
    if (opts.interactive !== false) {
      el.addEventListener("click", onClick);
    }

    const api = {
      type: "mute",
      el,
      isMuted: () => muted,
      setMuted: (nextMuted, animate = true) => animateTo(nextMuted ? 1 : 0, animate),
      toggle: () => {
        animateTo(muted ? 0 : 1, true);
        return muted;
      },
      destroy() {
        runner.cancel();
        muteRegistry.delete(api);
        el.removeEventListener("click", onClick);
        delete el._mmunKinetic;
      },
    };
    muteRegistry.add(api);
    el._mmunKinetic = api;
    return api;
  }

  /* ── 4. Kinetic Tab Bar (Following | For You elastic line + spotlight) ── */
  function mountTabBar(barEl, opts = {}) {
    if (!barEl) return null;
    if (barEl._mmunKinetic && barEl._mmunKinetic.type === "tabs") return barEl._mmunKinetic;
    injectStyles();

    const tabs = Array.from(barEl.querySelectorAll(".mmun-k-tab, .reels-feed-tab, .tab"));
    if (tabs.length < 2) return null;

    barEl.classList.add("mmun-k-bar");
    const gLine = nextId("tl");

    let spot = barEl.querySelector(".mmun-k-spot");
    if (!spot) {
      spot = document.createElement("div");
      spot.className = "mmun-k-spot";
      barEl.prepend(spot);
    }

    tabs.forEach((btn, idx) => {
      btn.classList.add("mmun-k-tab");
      btn.dataset.mkIdx = String(idx);
      if (!btn.querySelector(".mmun-k-dot")) {
        const dot = document.createElement("span");
        dot.className = "mmun-k-dot";
        dot.setAttribute("aria-hidden", "true");
        btn.prepend(dot);
      }
    });

    let svg = barEl.querySelector("svg.mmun-k-line-svg");
    if (!svg) {
      svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "mmun-k-line-svg");
      svg.setAttribute("aria-hidden", "true");
      svg.innerHTML = `<defs><linearGradient id="${gLine}" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#ff2a5f"/><stop offset="35%" stop-color="#ff8c00"/>
        <stop offset="70%" stop-color="#00e676"/><stop offset="100%" stop-color="#0095ff"/>
      </linearGradient></defs><path class="mk-line" fill="none" stroke="url(#${gLine})" stroke-width="3.4" stroke-linecap="round"/>`;
      barEl.appendChild(svg);
    }
    const line = svg.querySelector(".mk-line");
    const runner = createRunner(barEl);

    let cur = Math.max(
      0,
      typeof opts.activeIndex === "number"
        ? opts.activeIndex
        : tabs.findIndex((b) => b.classList.contains("is-active") || b.classList.contains("active")),
    );
    let x1 = 0;
    let x2 = 0;

    const span = (i) => [tabs[i].offsetLeft, tabs[i].offsetLeft + tabs[i].offsetWidth];
    const applySpotBg = (idx) => {
      spot.style.background =
        idx === 0
          ? "radial-gradient(ellipse at center, rgba(255,42,95,0.32) 0%, rgba(255,140,0,0.10) 65%, transparent 100%)"
          : "radial-gradient(ellipse at center, rgba(0,230,118,0.30) 0%, rgba(0,149,255,0.12) 65%, transparent 100%)";
    };
    const syncSpot = (a, b) => {
      const pad = 10;
      spot.style.transform = `translateX(${(a - pad).toFixed(1)}px)`;
      spot.style.width = `${Math.max(0, b - a + pad * 2).toFixed(1)}px`;
    };
    const syncClasses = (idx) => {
      tabs.forEach((b, i) => {
        const isOn = i === idx;
        b.classList.toggle("is-active", isOn);
        b.classList.toggle("active", isOn);
        b.setAttribute("aria-selected", String(isOn));
      });
      applySpotBg(idx);
    };

    const syncGeometry = () => {
      const [a, b] = span(cur);
      if (b <= a) return;
      x1 = a;
      x2 = b;
      line.setAttribute("d", `M${x1},7 Q${(x1 + x2) / 2},7 ${x2},7`);
      syncSpot(x1, x2);
    };

    const go = (next, animate = true, notify = true) => {
      const idx = Math.max(0, Math.min(tabs.length - 1, next));
      const changed = idx !== cur;
      cur = idx;
      syncClasses(idx);

      if (!animate || !changed) {
        runner.cancel();
        syncGeometry();
      } else {
        const s1 = x1;
        const s2 = x2;
        const [e1, e2] = span(idx);
        if (e2 > e1) {
          runner.run(520, (_, k) => {
            const lead = spring(Math.min(k * 1.25, 1), 0.32, 8, 2.094);
            const trail = spring(Math.max((k - 0.15) / 0.85, 0), 0.32, 8, 2.094);
            x1 = s1 + (e1 - s1) * (idx === 1 ? trail : lead);
            x2 = s2 + (e2 - s2) * (idx === 1 ? lead : trail);
            const bend = 7 + Math.sin(k * Math.PI) * (idx === 1 ? 6 : -6);
            line.setAttribute("d", `M${x1.toFixed(1)},7 Q${((x1 + x2) / 2).toFixed(1)},${bend.toFixed(1)} ${x2.toFixed(1)},7`);
            syncSpot(x1, x2);
          });
        }
      }

      if (notify && typeof opts.onChange === "function") {
        opts.onChange(idx, tabs[idx]);
      }
    };

    const clickHandlers = tabs.map((btn, idx) => {
      const fn = () => go(idx, true, true);
      btn.addEventListener("click", fn);
      return fn;
    });

    const onResize = () => syncGeometry();
    window.addEventListener("resize", onResize);
    let ro = null;
    if (typeof ResizeObserver === "function") {
      ro = new ResizeObserver(() => syncGeometry());
      ro.observe(barEl);
    }

    syncClasses(cur);
    requestAnimationFrame(syncGeometry);

    const api = {
      type: "tabs",
      el: barEl,
      getActive: () => cur,
      setActive: (idx, animate = true) => go(idx, animate, false),
      setActiveByAttr: (attrName, attrValue, animate = true) => {
        const found = tabs.findIndex((b) => b.getAttribute(attrName) === attrValue);
        if (found >= 0) go(found, animate, false);
      },
      sync: syncGeometry,
      destroy() {
        runner.cancel();
        window.removeEventListener("resize", onResize);
        if (ro) ro.disconnect();
        tabs.forEach((b, i) => b.removeEventListener("click", clickHandlers[i]));
        delete barEl._mmunKinetic;
      },
    };
    barEl._mmunKinetic = api;
    return api;
  }

  function createButton(type, opts = {}) {
    const btn = document.createElement("button");
    btn.type = "button";
    if (type === "back") mountBack(btn, opts);
    else if (type === "play-pause") mountPlayPause(btn, opts);
    else if (type === "mute") mountMute(btn, opts);
    return btn;
  }

  function syncAllMuteButtons(muted, animate = true) {
    muteRegistry.forEach((api) => {
      if (!api.el || !api.el.isConnected) {
        muteRegistry.delete(api);
        return;
      }
      api.setMuted(muted, animate);
    });
  }

  function autoMount(scope = document) {
    scope.querySelectorAll("[data-mmun-kinetic]").forEach((el) => {
      const kind = el.getAttribute("data-mmun-kinetic");
      if (kind === "back") mountBack(el);
      else if (kind === "play-pause") mountPlayPause(el);
      else if (kind === "mute") mountMute(el);
      else if (kind === "tabs") mountTabBar(el);
    });
  }

  injectStyles();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => autoMount(), { once: true });
  } else {
    autoMount();
  }

  window.MMUNIconEngine = {
    spring,
    mountBack,
    mountPlayPause,
    mountMute,
    mountTabBar,
    createButton,
    syncAllMuteButtons,
    autoMount,
  };
})();
