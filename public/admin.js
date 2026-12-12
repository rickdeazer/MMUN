(() => {
  const THEMES = ["light", "color", "dark", "colorful-dark"];
  const THEME_STORAGE_KEY = "mmun_c_tone";

  function getSavedTheme() {
    try {
      const val = localStorage.getItem(THEME_STORAGE_KEY);
      if (val && THEMES.includes(val)) return val;
    } catch {
      // ignore storage access issues
    }
    return "light";
  }

  function applyTheme(theme) {
    const valid = THEMES.includes(theme) ? theme : "light";
    document.documentElement.setAttribute("data-theme", valid);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, valid);
    } catch {
      // ignore storage errors
    }
    return valid;
  }

  let currentTheme = applyTheme(getSavedTheme());

  const body = document.body;
  const basePath = body.getAttribute("data-base-path") || "";
  const pageMode = body.getAttribute("data-page") || "";
  const timeZone = body.getAttribute("data-timezone") || "Africa/Nairobi";

  const PALETTES = {
    light: ["#1d4ed8", "#0f766e", "#6d28d9", "#d97706", "#be123c", "#0284c7", "#4f46e5", "#64748b"],
    color: ["#2563eb", "#7c3aed", "#059669", "#ea580c", "#db2777", "#0891b2", "#4338ca", "#ca8a04"],
    dark: ["#58a6ff", "#3fb950", "#bc8cff", "#d29922", "#f85149", "#39c5cf", "#79c0ff", "#8b949e"],
    "colorful-dark": ["#60a5fa", "#a78bfa", "#34d399", "#fbbf24", "#fb7185", "#22d3ee", "#818cf8", "#f472b6"],
  };

  function getThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    return {
      ink: cs.getPropertyValue("--ink").trim() || "#0f172a",
      muted: cs.getPropertyValue("--ink-muted").trim() || "#64748b",
      border: cs.getPropertyValue("--border").trim() || "#e2e8f0",
      surface: cs.getPropertyValue("--bg-surface").trim() || "#ffffff",
      ok: cs.getPropertyValue("--ok").trim() || "#15803d",
      warn: cs.getPropertyValue("--warn").trim() || "#b45309",
      err: cs.getPropertyValue("--err").trim() || "#b91c1c",
      series: PALETTES[currentTheme] || PALETTES.light,
    };
  }

  function hexAlpha(color, alpha) {
    const hex = color.replace("#", "").trim();
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
    return color;
  }

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const compactNumberFmt = new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  });

  function fmtNum(value) {
    const n = Number(value || 0);
    return Number.isFinite(n) ? n.toLocaleString("en-US") : "0";
  }

  function fmtCompact(value) {
    const n = Number(value || 0);
    if (!Number.isFinite(n)) return "0";
    if (Math.abs(n) < 1000) return String(Math.round(n * 10) / 10);
    return compactNumberFmt.format(n);
  }

  const dateTimeFormatter = (() => {
    try {
      return new Intl.DateTimeFormat("en-GB", {
        timeZone,
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    } catch {
      return new Intl.DateTimeFormat("en-GB", {
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    }
  })();

  function fmtTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "—";
    return dateTimeFormatter.format(d);
  }

  function fmtDevices(hasAndroid, webTokenCount) {
    const parts = [];
    if (hasAndroid) parts.push("Android");
    if (webTokenCount > 0) parts.push(webTokenCount > 1 ? `Web (${webTokenCount})` : "Web");
    if (parts.length === 0) return '<span class="tone-muted">None</span>';
    return esc(parts.join(" + "));
  }

  async function apiRequest(pathSuffix, options = {}) {
    const method = (options.method || "GET").toUpperCase();
    const headers = {
      Accept: "application/json",
      "X-Requested-With": "XMLHttpRequest",
      ...(options.headers || {}),
    };
    const fetchOpts = { method, headers, credentials: "same-origin" };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      fetchOpts.body = JSON.stringify(options.body);
    }
    const response = await fetch(`${basePath}${pathSuffix}`, fetchOpts);
    const data = await response.json().catch(() => ({ ok: false, error: "Unexpected response." }));
    if (response.status === 401 && pageMode === "dashboard") {
      window.location.replace(basePath);
      throw new Error("Session expired.");
    }
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || data.message || `Request failed (${response.status}).`);
    }
    return data;
  }

  const toneDot = document.getElementById("toneDot");

  /* ---------- Login & One-Time Setup Page ---------- */
  if (pageMode === "login") {
    toneDot?.addEventListener("click", () => {
      const next = THEMES[(THEMES.indexOf(currentTheme) + 1) % THEMES.length];
      currentTheme = applyTheme(next);
    });

    const feedbackEl = document.getElementById("authFeedback");
    const submitBtn = document.getElementById("authSubmitBtn");
    const loginForm = document.getElementById("adminLoginForm");
    const setupForm = document.getElementById("adminSetupForm");

    function showAuthError(msg) {
      if (!feedbackEl) return;
      feedbackEl.textContent = msg;
      feedbackEl.className = "inline-notice";
      feedbackEl.hidden = false;
    }

    if (loginForm) {
      loginForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (feedbackEl) feedbackEl.hidden = true;
        const username = (document.getElementById("loginUsername")?.value || "").trim();
        const password = document.getElementById("loginPassword")?.value || "";
        if (!username || !password) {
          showAuthError("Enter both username and passcode.");
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Verifying…";
        try {
          await apiRequest("/login", { method: "POST", body: { username, password } });
          window.location.replace(basePath);
        } catch (err) {
          showAuthError(err.message);
          submitBtn.disabled = false;
          submitBtn.textContent = "Sign In";
        }
      });
    }

    if (setupForm) {
      setupForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (feedbackEl) feedbackEl.hidden = true;
        const username = (document.getElementById("setupUsername")?.value || "").trim();
        const password = document.getElementById("setupPassword")?.value || "";
        const confirm = document.getElementById("setupPasswordConfirm")?.value || "";
        if (password !== confirm) {
          showAuthError("Passcodes do not match.");
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Creating…";
        try {
          await apiRequest("/setup", { method: "POST", body: { username, password } });
          window.location.replace(basePath);
        } catch (err) {
          showAuthError(err.message);
          submitBtn.disabled = false;
          submitBtn.textContent = "Create & Sign In";
        }
      });
    }
    return;
  }

  if (pageMode !== "dashboard") return;

  const adminIsRoot = body.getAttribute("data-admin-root") === "1";
  const adminPermissions = new Set(
    (() => {
      try {
        const parsed = JSON.parse(body.getAttribute("data-admin-permissions") || "[]");
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
  );
  function can(perm) {
    return adminIsRoot || adminPermissions.has(perm);
  }

  /* ---------- Dashboard State ---------- */
  const SECTION_TITLES = {
    overview: "Overview & Visits",
    analytics: "Database Charts",
    "deep-query": "Deep Query",
    interests: "Interests",
    push: "Push Deliveries",
    users: "Users & Roles",
    feedback: "Feedback & Queue",
    content: "Content & Files",
    explorer: "Database Explorer",
    team: "Admin Team",
    system: "System & Security",
  };
  const SECTION_PERMS = {
    overview: "overview",
    analytics: "analytics",
    "deep-query": "deep_query",
    interests: "interests",
    push: "push_view",
    users: "users_view",
    feedback: "feedback_view",
    content: "content_view",
    explorer: "explorer_read",
    team: "manage_admins",
    system: "system_view",
  };

  let activeSection = "overview";
  let usersPage = 1;
  let interestsPage = 1;
  let explorerPage = 1;
  let dqPage = 1;
  let dqExactUser = false;
  let dqOptionsLoaded = false;
  let explorerCollection = "Users";
  let explorerReadOnly = false;
  let explorerEditableFields = [];
  let explorerCatalogLoaded = false;
  let auditActive = false;
  let auditExpiresAtMs = 0;
  let auditTickTimer = null;
  let toastTimer = null;
  let searchTimer = null;

  const loadedSections = new Set();
  const chartInstances = new Map();
  const scaleModes = {
    visits: "linear",
    growth: "linear",
    activity: "linear",
    collections: "linear",
    dqSpread: "linear",
    dqTimeline: "linear",
    interests: "linear",
    push: "linear",
  };
  const dataCache = {
    overview: null,
    analytics: null,
    deepQuery: null,
    interests: null,
    push: null,
    feedback: null,
    explorerRows: [],
    team: null,
    auditLogs: [],
  };

  const sidebar = document.getElementById("adminSidebar");
  const sidebarBackdrop = document.getElementById("sidebarBackdrop");
  const sectionTitleEl = document.getElementById("activeSectionTitle");
  const clockEl = document.getElementById("serverClockLabel");
  const toastEl = document.getElementById("consoleToast");
  const pushActionsBtn = document.getElementById("pushActionsBtn");
  const pushActionsPanel = document.getElementById("pushActionsPanel");
  const drawer = document.getElementById("consoleDrawer");
  const drawerBackdrop = document.getElementById("drawerBackdrop");
  const drawerTitle = document.getElementById("drawerTitle");
  const drawerSubtitle = document.getElementById("drawerSubtitle");
  const drawerBody = document.getElementById("drawerBody");

  function showToast(message, tone = "info") {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.className = "console-toast";
    if (tone === "ok") toastEl.classList.add("is-ok");
    if (tone === "err") toastEl.classList.add("is-err");
    toastEl.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 4800);
  }

  function setTableBody(tableId, html) {
    const tbody = document.querySelector(`#${tableId} tbody`);
    if (tbody) tbody.innerHTML = html;
  }

  function openDrawer(title, subtitle, bodyHtml) {
    if (!drawer || !drawerBody) return;
    if (drawerTitle) drawerTitle.textContent = title;
    if (drawerSubtitle) drawerSubtitle.textContent = subtitle || "";
    drawerBody.innerHTML = bodyHtml;
    drawer.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    if (drawerBackdrop) drawerBackdrop.hidden = false;
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.hidden = true;
    drawer.setAttribute("aria-hidden", "true");
    if (drawerBackdrop) drawerBackdrop.hidden = true;
  }

  document.getElementById("drawerCloseBtn")?.addEventListener("click", closeDrawer);
  drawerBackdrop?.addEventListener("click", closeDrawer);
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeDrawer();
      closePushPopover();
      closeAuditPopover();
      closeSidebar();
    }
  });

  function closeSidebar() {
    sidebar?.classList.remove("is-open");
    if (sidebarBackdrop) sidebarBackdrop.hidden = true;
  }

  function closePushPopover() {
    if (pushActionsPanel) pushActionsPanel.hidden = true;
    pushActionsBtn?.setAttribute("aria-expanded", "false");
  }

  /* ---------- Scalable Chart.js Helpers ---------- */
  function valueAxisConfig(mode, stacked = false) {
    const c = getThemeColors();
    const isLog = mode === "logarithmic";
    return {
      type: isLog ? "logarithmic" : "linear",
      stacked: isLog ? false : stacked,
      beginAtZero: !isLog,
      grid: { color: hexAlpha(c.border, 0.75) },
      border: { display: false },
      ticks: {
        color: c.muted,
        maxTicksLimit: 6,
        font: { family: "JetBrains Mono, monospace", size: 10.5 },
        callback(val) {
          const n = Number(val);
          if (isLog) {
            const log10 = Math.log10(n);
            if (!Number.isFinite(log10) || Math.abs(log10 - Math.round(log10)) > 0.001) return "";
          } else if (!Number.isInteger(n) && Math.abs(n) < 10) {
            return "";
          }
          return fmtCompact(n);
        },
      },
    };
  }

  function prepLogData(values, mode) {
    if (mode !== "logarithmic") return values;
    return values.map((v) => (Number(v) > 0 ? Number(v) : null));
  }

  function categoryAxisConfig(stacked = false, maxTicks = 10) {
    const c = getThemeColors();
    return {
      stacked,
      grid: { display: false },
      border: { display: false },
      ticks: {
        color: c.muted,
        autoSkip: true,
        maxTicksLimit: maxTicks,
        maxRotation: 0,
        font: { family: "Plus Jakarta Sans, sans-serif", size: 10.5 },
      },
    };
  }

  function basePlugins(showLegend = true) {
    const c = getThemeColors();
    return {
      legend: {
        display: showLegend,
        position: "bottom",
        labels: {
          color: c.ink,
          boxWidth: 10,
          boxHeight: 10,
          padding: 12,
          font: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
        },
      },
      tooltip: {
        backgroundColor: c.surface,
        titleColor: c.ink,
        bodyColor: c.ink,
        borderColor: c.border,
        borderWidth: 1,
        padding: 9,
        titleFont: { family: "Plus Jakarta Sans, sans-serif", size: 11.5, weight: "600" },
        bodyFont: { family: "JetBrains Mono, monospace", size: 11 },
        callbacks: {
          label(ctx) {
            const raw = ctx.parsed && typeof ctx.parsed === "object"
              ? (ctx.chart.options.indexAxis === "y" ? ctx.parsed.x : ctx.parsed.y)
              : ctx.parsed;
            const prefix = ctx.dataset.label ? `${ctx.dataset.label}: ` : `${ctx.label}: `;
            return `${prefix}${fmtNum(raw ?? 0)}`;
          },
        },
      },
    };
  }

  function renderChart(canvasId, config) {
    if (typeof window.Chart !== "function") return null;
    const canvas = document.getElementById(canvasId);
    if (!canvas) return null;
    const existing = chartInstances.get(canvasId);
    if (existing) {
      existing.destroy();
      chartInstances.delete(canvasId);
    }
    const instance = new window.Chart(canvas.getContext("2d"), {
      ...config,
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 220 },
        interaction: { mode: "index", intersect: false },
        ...(config.options || {}),
      },
    });
    chartInstances.set(canvasId, instance);
    return instance;
  }

  function renderDoughnut(canvasId, items) {
    const c = getThemeColors();
    const list = Array.isArray(items) && items.length ? items : [{ label: "No records", count: 0 }];
    const hasValues = list.some((x) => x.count > 0);
    renderChart(canvasId, {
      type: "doughnut",
      data: {
        labels: hasValues ? list.map((x) => x.label) : ["No data yet"],
        datasets: [
          {
            data: hasValues ? list.map((x) => x.count) : [1],
            backgroundColor: hasValues
              ? list.map((_, i) => c.series[i % c.series.length])
              : [hexAlpha(c.border, 0.9)],
            borderColor: c.surface,
            borderWidth: 2,
          },
        ],
      },
      options: {
        cutout: "60%",
        interaction: { mode: "nearest", intersect: true },
        plugins: {
          ...basePlugins(true),
          tooltip: {
            ...basePlugins(true).tooltip,
            enabled: hasValues,
            callbacks: {
              label(ctx) {
                const total = ctx.dataset.data.reduce((a, b) => a + b, 0) || 1;
                const val = Number(ctx.parsed || 0);
                const pct = ((val / total) * 100).toFixed(1);
                return `${ctx.label}: ${fmtNum(val)} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  function renderHorizontalBar(canvasId, items, { scaleKey = null, colorIndex = 0, onBarClick = null } = {}) {
    const c = getThemeColors();
    const mode = scaleKey ? scaleModes[scaleKey] : "linear";
    const list = Array.isArray(items) ? items : [];
    const labels = list.map((x) => (x.label.length > 26 ? `${x.label.slice(0, 25)}…` : x.label));
    const values = prepLogData(list.map((x) => x.count), mode);
    renderChart(canvasId, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Records",
            data: values,
            backgroundColor: list.map((_, i) =>
              scaleKey === "collections"
                ? c.series[i % c.series.length]
                : c.series[colorIndex % c.series.length],
            ),
            borderRadius: 2,
            maxBarThickness: 18,
          },
        ],
      },
      options: {
        indexAxis: "y",
        interaction: { mode: "nearest", axis: "y", intersect: true },
        onClick: onBarClick
          ? (_evt, elements) => {
              if (elements && elements.length > 0) {
                const item = list[elements[0].index];
                if (item) onBarClick(item);
              }
            }
          : undefined,
        onHover: onBarClick
          ? (evt, elements) => {
              if (evt.native?.target) {
                evt.native.target.style.cursor = elements.length ? "pointer" : "default";
              }
            }
          : undefined,
        plugins: basePlugins(false),
        scales: {
          x: valueAxisConfig(mode, false),
          y: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: c.ink,
              autoSkip: false,
              font: { family: "Plus Jakarta Sans, sans-serif", size: 11 },
            },
          },
        },
      },
    });
  }

  function renderVerticalBar(canvasId, items, colorIndex = 0) {
    const c = getThemeColors();
    const list = Array.isArray(items) ? items : [];
    renderChart(canvasId, {
      type: "bar",
      data: {
        labels: list.map((x) => (x.label.length > 18 ? `${x.label.slice(0, 17)}…` : x.label)),
        datasets: [
          {
            label: "Count",
            data: list.map((x) => x.count),
            backgroundColor: c.series[colorIndex % c.series.length],
            borderRadius: 2,
            maxBarThickness: 34,
          },
        ],
      },
      options: {
        plugins: basePlugins(false),
        scales: {
          x: categoryAxisConfig(false, 12),
          y: valueAxisConfig("linear", false),
        },
      },
    });
  }

  function redrawVisibleCharts() {
    if (activeSection === "overview" && dataCache.overview) drawOverviewCharts(dataCache.overview);
    else if (activeSection === "analytics" && dataCache.analytics) drawAnalyticsCharts(dataCache.analytics);
    else if (activeSection === "deep-query" && dataCache.deepQuery) drawDeepQueryCharts(dataCache.deepQuery);
    else if (activeSection === "interests" && dataCache.interests) drawInterestsCharts(dataCache.interests);
    else if (activeSection === "push" && dataCache.push) drawPushCharts(dataCache.push);
    else if (activeSection === "feedback" && dataCache.feedback) drawFeedbackCharts(dataCache.feedback);
  }

  toneDot?.addEventListener("click", () => {
    const next = THEMES[(THEMES.indexOf(currentTheme) + 1) % THEMES.length];
    currentTheme = applyTheme(next);
    requestAnimationFrame(redrawVisibleCharts);
  });

  document.querySelectorAll(".scale-toggle[data-scale-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const key = btn.getAttribute("data-scale-key");
      if (!key || !(key in scaleModes)) return;
      const isNowLog = scaleModes[key] !== "logarithmic";
      scaleModes[key] = isNowLog ? "logarithmic" : "linear";
      btn.textContent = isNowLog ? "Log" : "Lin";
      btn.classList.toggle("is-log", isNowLog);
      redrawVisibleCharts();
    });
  });

  /* ---------- Overview ---------- */
  function drawOverviewCharts(data) {
    const c = getThemeColors();
    const chrono = [...data.dailyVisits].reverse();
    const labels = chrono.map((r) => r.shortLabel || r.label);
    const showPoints = chrono.length <= 20;

    renderChart("visitsTrendChart", {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Active (lastSeen)",
            data: prepLogData(chrono.map((r) => r.activeVisits), scaleModes.visits),
            borderColor: c.series[0],
            backgroundColor: hexAlpha(c.series[0], 0.14),
            fill: true,
            tension: 0.25,
            pointRadius: showPoints ? 2.5 : 0,
            borderWidth: 2,
          },
          {
            label: "Password Sign-Ins",
            data: prepLogData(chrono.map((r) => r.loginVisits), scaleModes.visits),
            borderColor: c.series[2],
            backgroundColor: "transparent",
            tension: 0.25,
            pointRadius: showPoints ? 2 : 0,
            borderWidth: 1.8,
          },
          {
            label: "New Signups",
            data: prepLogData(chrono.map((r) => r.newSignups), scaleModes.visits),
            borderColor: c.series[1],
            backgroundColor: hexAlpha(c.series[1], 0.25),
            type: "bar",
            maxBarThickness: 18,
            borderRadius: 2,
          },
        ],
      },
      options: {
        plugins: basePlugins(true),
        scales: {
          x: categoryAxisConfig(false, 10),
          y: valueAxisConfig(scaleModes.visits, false),
        },
      },
    });

    renderChart("userGrowthChart", {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Cumulative Users",
            data: prepLogData(chrono.map((r) => r.cumulativeUsers), scaleModes.growth),
            borderColor: c.series[1],
            backgroundColor: hexAlpha(c.series[1], 0.16),
            fill: true,
            tension: 0.2,
            pointRadius: showPoints ? 2.5 : 0,
            borderWidth: 2,
          },
        ],
      },
      options: {
        plugins: basePlugins(false),
        scales: {
          x: categoryAxisConfig(false, 10),
          y: {
            ...valueAxisConfig(scaleModes.growth, false),
            beginAtZero: false,
          },
        },
      },
    });

    const act = data.dailyActivity || [];
    const actLabels = act.map((r) => r.label);
    const actMode = scaleModes.activity;
    const actSeries = [
      ["Direct Messages", act.map((r) => r.dms), c.series[0]],
      ["Group Messages", act.map((r) => r.groupMsgs), c.series[5]],
      ["Posts", act.map((r) => r.posts), c.series[2]],
      ["Interests", act.map((r) => r.interests), c.series[4]],
      ["Study Files", act.map((r) => r.files), c.series[1]],
      ["Announcements", act.map((r) => r.announcements), c.series[3]],
    ];
    renderChart("platformActivityChart", {
      type: "line",
      data: {
        labels: actLabels,
        datasets: actSeries.map(([label, vals, color]) => ({
          label,
          data: prepLogData(vals, actMode),
          borderColor: color,
          backgroundColor: "transparent",
          tension: 0.22,
          pointRadius: act.length <= 20 ? 2 : 0,
          borderWidth: 1.8,
        })),
      },
      options: {
        plugins: basePlugins(true),
        scales: {
          x: categoryAxisConfig(false, 12),
          y: valueAxisConfig(actMode, false),
        },
      },
    });
  }

  async function loadOverview() {
    const days = document.getElementById("visitDaysSelect")?.value || "14";
    try {
      const data = await apiRequest(`/api/overview?days=${encodeURIComponent(days)}`);
      dataCache.overview = data;
      if (clockEl && data.serverClock) clockEl.textContent = data.serverClock;
      const s = data.summary;

      drawOverviewCharts(data);

      const summaryRows = [
        ["Registered Users", fmtNum(s.totalUsers), `${fmtNum(s.todaySignups)} signed up today`],
        ["Active Today (lastSeen)", fmtNum(s.todayActive), `${fmtNum(s.weekActive)} unique in last 7 days · auto-tracks returning sessions`],
        ["Password Sign-Ins Today", fmtNum(s.todayLogins), `${fmtNum(s.weekLogins)} in last 7 days · tracks fresh username/password logins`],
        ["Push-Enabled Accounts", fmtNum(s.androidDevices + s.webDevices), `${fmtNum(s.androidDevices)} Android · ${fmtNum(s.webDevices)} Web · SDK ${s.firebaseReady ? "ready" : "not configured"}`],
        ["Logged Push Dispatches", fmtNum(s.totalPushDispatches), `Android ${fmtNum(s.androidDelivered)} ok / ${fmtNum(s.androidFailed)} fail · Web ${fmtNum(s.webDelivered)} ok / ${fmtNum(s.webFailed)} fail`],
        ["Interests Sent", fmtNum(s.totalInterests), "View full sender/recipient breakdown in Interests"],
        ["Messages (DM + Group)", fmtNum(s.totalMessages), `${fmtNum(s.totalDms)} direct · ${fmtNum(s.totalGroupMsgs)} group`],
        ["Campus Content", fmtNum(s.totalPosts + s.totalFiles + s.totalArenas + s.totalAnnouncements), `${fmtNum(s.totalPosts)} posts · ${fmtNum(s.totalFiles)} files · ${fmtNum(s.totalArenas)} arenas · ${fmtNum(s.totalAnnouncements)} notices`],
        ["Feedback & Applications", fmtNum(s.totalFeedback + s.totalApplications), `${fmtNum(s.unrepliedFeedback)} unreplied feedback · ${fmtNum(s.pendingApplications)} pending applications`],
      ];
      setTableBody(
        "summaryTable",
        summaryRows
          .map(
            ([label, val, note]) =>
              `<tr><td class="cell-primary">${esc(label)}</td><td class="num">${esc(val)}</td><td class="tone-muted">${esc(note)}</td></tr>`,
          )
          .join(""),
      );

      setTableBody(
        "dailyVisitsTable",
        data.dailyVisits.length
          ? data.dailyVisits
              .map(
                (row) => `
                <tr>
                  <td class="mono-cell">${esc(row.date)}</td>
                  <td>${esc(row.label)}</td>
                  <td class="num">${fmtNum(row.activeVisits)}</td>
                  <td class="num">${fmtNum(row.loginVisits)}</td>
                  <td class="num">${fmtNum(row.updatedAccounts)}</td>
                  <td class="num">${fmtNum(row.newSignups)}</td>
                  <td class="num">${fmtNum(row.cumulativeUsers)}</td>
                  <td class="num">${esc(row.sharePct.toFixed(1))}%</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="8" class="empty-cell">No visit records in this window.</td></tr>',
      );

      setTableBody(
        "recentLoginsTable",
        data.recentLogins.length
          ? data.recentLogins
              .map(
                (u) => `
                <tr>
                  <td class="cell-primary">${esc(u.username)}</td>
                  <td>${esc(u.role)}</td>
                  <td>${fmtDevices(u.hasAndroid, u.webTokenCount)}</td>
                  <td class="num">${esc(fmtTime(u.lastSeen))}</td>
                  <td class="num">${esc(fmtTime(u.lastLogin))}</td>
                  <td class="num">${esc(fmtTime(u.updatedAt))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="6" class="empty-cell">No recent activity recorded yet.</td></tr>',
      );
      loadedSections.add("overview");
    } catch (err) {
      setTableBody("summaryTable", `<tr><td colspan="3" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Database Charts (All Schemas) ---------- */
  function drawAnalyticsCharts(data) {
    renderHorizontalBar("allCollectionsChart", data.collections, {
      scaleKey: "collections",
      onBarClick: (item) => {
        if (!item?.key) return;
        explorerCollection = item.key;
        const sel = document.getElementById("explorerCollectionSelect");
        if (sel && [...sel.options].some((o) => o.value === item.key)) {
          sel.value = item.key;
        }
        switchSection("explorer", true);
      },
    });
    renderDoughnut("usersRoleChart", data.users.byRole);
    renderDoughnut("usersPushChart", data.users.pushCoverage);
    renderDoughnut("usersGenderChart", data.users.byGender);
    renderVerticalBar("usersYearChart", data.users.byYear, 0);
    renderHorizontalBar("usersCourseChart", data.users.byCourse, { colorIndex: 2 });
    renderHorizontalBar("usersInstitutionChart", data.users.byInstitution, { colorIndex: 1 });
    renderDoughnut("usersRelationshipChart", data.users.byRelationship);
    renderDoughnut("usersVerifiedChart", data.users.byVerified);

    renderVerticalBar("filesCategoryChart", data.modules.filesByCategory, 0);
    renderDoughnut("filesSourceChart", data.modules.filesBySource);
    renderVerticalBar("announcementsTypeChart", data.modules.announcementsByType, 3);
    renderDoughnut("callsStatusChart", data.modules.callsByStatus);
    renderDoughnut("mabsIntentChart", data.modules.mabsByIntent);
    renderVerticalBar("jobsTypeChart", data.modules.jobsByType, 1);
    renderVerticalBar("tmtModeChart", [
      ...data.modules.tmtByMode.map((x) => ({ label: `TMT: ${x.label}`, count: x.count })),
      ...data.modules.arenasByJoinMode.map((x) => ({ label: `Arena: ${x.label}`, count: x.count })),
    ], 2);
    renderVerticalBar("tmtRatingsChart", data.modules.tmtRatings, 3);
    renderVerticalBar("noticsChannelChart", data.modules.noticsByChannel, 5);
    renderDoughnut("noticStyleChart", data.modules.noticPrefByStyle);
  }

  async function loadAnalytics() {
    try {
      const data = await apiRequest("/api/analytics");
      dataCache.analytics = data;
      const heading = document.getElementById("analyticsTotalHeading");
      if (heading) {
        heading.textContent = `All ${data.totalCollections} Collections (${fmtNum(data.totalDocuments)} Total Records)`;
      }
      drawAnalyticsCharts(data);
      loadedSections.add("analytics");
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  /* ---------- Deep Query (Cross-System Cohort & User Spread) ---------- */
  async function loadDeepQueryOptions(force = false) {
    if (dqOptionsLoaded && !force) return;
    try {
      const data = await apiRequest("/api/deep-query/options");
      const opts = data.options || {};
      const fillDatalist = (id, list) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.innerHTML = (list || []).map((v) => `<option value="${esc(v)}"></option>`).join("");
      };
      const fillSelect = (id, list, anyLabel, anyValue) => {
        const el = document.getElementById(id);
        if (!el) return;
        const prev = el.value;
        el.innerHTML = [`<option value="${esc(anyValue)}">${esc(anyLabel)}</option>`]
          .concat((list || []).map((v) => `<option value="${esc(v)}">${esc(v)}</option>`))
          .join("");
        if ([...el.options].some((o) => o.value === prev)) el.value = prev;
      };
      fillDatalist("dqInstitutionList", opts.institutions);
      fillDatalist("dqCourseList", opts.courses);
      fillSelect("dqYearSelect", opts.years, "Any year", "");
      fillSelect("dqRoleSelect", opts.roles, "Any role", "all");
      fillSelect("dqGenderSelect", opts.genders, "Any gender", "all");
      dqOptionsLoaded = true;
    } catch {
      // keep manual text entry functional even if options fetch fails
    }
  }

  function drawDeepQueryCharts(data) {
    const spreadItems = (data.spread || []).map((row) => ({
      key: row.key,
      label: row.label,
      count: row.count,
    }));
    renderHorizontalBar("dqSpreadChart", spreadItems, {
      scaleKey: "dqSpread",
      colorIndex: 0,
      onBarClick: can("explorer_read")
        ? (item) => {
            if (!item?.key) return;
            explorerCollection = item.key;
            const sel = document.getElementById("explorerCollectionSelect");
            if (sel && [...sel.options].some((o) => o.value === item.key)) {
              sel.value = item.key;
            }
            switchSection("explorer", true);
          }
        : null,
    });

    const c = getThemeColors();
    const tl = data.timeline || [];
    const tlMode = scaleModes.dqTimeline;
    const tlSeries = [
      ["Direct Msgs", tl.map((r) => r.dms), c.series[0]],
      ["Group Msgs", tl.map((r) => r.groupMsgs), c.series[5]],
      ["Posts", tl.map((r) => r.posts), c.series[2]],
      ["Study Files", tl.map((r) => r.files), c.series[1]],
      ["Interests", tl.map((r) => r.interests), c.series[4]],
    ];
    renderChart("dqTimelineChart", {
      type: "line",
      data: {
        labels: tl.map((r) => r.label),
        datasets: tlSeries.map(([label, vals, color]) => ({
          label,
          data: prepLogData(vals, tlMode),
          borderColor: color,
          backgroundColor: "transparent",
          tension: 0.24,
          pointRadius: tl.length <= 20 ? 2.5 : 0,
          borderWidth: 1.9,
        })),
      },
      options: {
        plugins: basePlugins(true),
        scales: {
          x: categoryAxisConfig(false, 10),
          y: valueAxisConfig(tlMode, false),
        },
      },
    });

    if (!data.singleUser && data.demographics) {
      renderVerticalBar("dqYearChart", data.demographics.byYear || [], 0);
      renderHorizontalBar("dqCourseChart", data.demographics.byCourse || [], { colorIndex: 2 });
      renderDoughnut("dqGenderChart", data.demographics.byGender || []);
      renderDoughnut("dqPushChart", data.demographics.pushCoverage || []);
    }
  }

  function formatDeepQueryScopeLabel(filters, windowDays, truncated) {
    const tags = [];
    if (filters.username) tags.push(`@${filters.username}`);
    if (filters.institution) tags.push(filters.institution);
    if (filters.course) tags.push(filters.course);
    if (filters.year) tags.push(`Year ${filters.year}`);
    if (filters.role && filters.role !== "all") tags.push(filters.role);
    if (filters.gender && filters.gender !== "all") tags.push(filters.gender);
    const base = tags.length ? tags.join(" · ") : "All users";
    const win = windowDays ? `Last ${windowDays}d` : "All time";
    return truncated ? `${base} · ${win} (first 2,500 active)` : `${base} · ${win}`;
  }

  async function loadDeepQuery(page = 1, keepExact = dqExactUser) {
    dqPage = page;
    dqExactUser = Boolean(keepExact);
    loadDeepQueryOptions(false);

    const institution = (document.getElementById("dqInstitutionInput")?.value || "").trim();
    const course = (document.getElementById("dqCourseInput")?.value || "").trim();
    const year = (document.getElementById("dqYearSelect")?.value || "").trim();
    const username = (document.getElementById("dqUsernameInput")?.value || "").trim();
    const role = (document.getElementById("dqRoleSelect")?.value || "all").trim();
    const gender = (document.getElementById("dqGenderSelect")?.value || "all").trim();
    const days = (document.getElementById("dqDaysSelect")?.value || "all").trim();

    const params = new URLSearchParams({ days, page: String(dqPage) });
    if (institution) params.set("institution", institution);
    if (course) params.set("course", course);
    if (year) params.set("year", year);
    if (username) params.set("username", username);
    if (dqExactUser && username) params.set("exactUser", "1");
    if (role && role !== "all") params.set("role", role);
    if (gender && gender !== "all") params.set("gender", gender);

    const runBtn = document.getElementById("dqRunBtn");
    if (runBtn) {
      runBtn.disabled = true;
      runBtn.textContent = "Querying…";
    }

    try {
      const data = await apiRequest(`/api/deep-query?${params.toString()}`);
      dataCache.deepQuery = data;

      const scopeEl = document.getElementById("dqScopeSummary");
      if (scopeEl) {
        scopeEl.textContent = formatDeepQueryScopeLabel(data.filters || {}, data.windowDays, data.truncated);
      }
      const tlTitle = document.getElementById("dqTimelineTitle");
      if (tlTitle) tlTitle.textContent = `Daily Activity (Last ${data.chartDays}d)`;

      // Single-user profile block
      const singleWrap = document.getElementById("dqSingleUserWrap");
      const msgBtn = document.getElementById("dqMessageUserBtn");
      if (singleWrap && data.singleUser) {
        const u = data.singleUser;
        const h = document.getElementById("dqSingleUserHeading");
        if (h) h.textContent = `Profile: @${u.username}`;
        if (msgBtn) {
          msgBtn.hidden = !can("push_send");
          msgBtn.setAttribute("data-username", u.username);
        }
        setTableBody(
          "dqSingleUserTable",
          `
            <tr>
              <td class="cell-primary">Role</td><td>${esc(u.role)}</td>
              <td class="cell-primary">Institution</td><td>${esc(u.institution)}</td>
            </tr>
            <tr>
              <td class="cell-primary">Course</td><td>${esc(u.course)}</td>
              <td class="cell-primary">Year</td><td>${esc(u.year)}</td>
            </tr>
            <tr>
              <td class="cell-primary">Gender / Status</td><td>${esc(u.gender)} · ${esc(u.relationship)}</td>
              <td class="cell-primary">Email Verified</td><td>${u.emailVerified ? '<span class="tone-ok">Yes</span>' : '<span class="tone-muted">No</span>'}</td>
            </tr>
            <tr>
              <td class="cell-primary">Push Devices</td><td>${fmtDevices(u.hasAndroid, u.webTokenCount)}</td>
              <td class="cell-primary">Last Seen / Login</td><td class="mono-cell">${esc(fmtTime(u.lastSeen))} / ${esc(fmtTime(u.lastLogin))}</td>
            </tr>
          `,
        );
        singleWrap.hidden = false;
      } else if (singleWrap) {
        singleWrap.hidden = true;
      }

      const demoWrap = document.getElementById("dqDemographicsWrap");
      if (demoWrap) demoWrap.hidden = Boolean(data.singleUser) || data.summary.matchedUsers === 0;

      const s = data.summary;
      const pushReachCount = Math.max(0, s.sampledUsers - s.noPush);
      setTableBody(
        "dqSummaryTable",
        [
          ["Matched Users", fmtNum(s.matchedUsers), `${s.shareOfUsersPct.toFixed(1)}% of ${fmtNum(s.totalPlatformUsers)} total accounts`],
          ["Active (Last 7 Days)", fmtNum(s.active7d), s.sampledUsers > 0 ? `${((s.active7d / s.sampledUsers) * 100).toFixed(1)}% of selection active recently` : "—"],
          ["Push-Reachable Users", fmtNum(pushReachCount), `${fmtNum(s.androidCount)} Android · ${fmtNum(s.webCount)} Web · ${fmtNum(s.noPush)} none`],
          ["Verified Emails", fmtNum(s.verifiedEmails), s.sampledUsers > 0 ? `${((s.verifiedEmails / s.sampledUsers) * 100).toFixed(1)}% verified` : "—"],
          ["Total Activity Records", fmtNum(s.totalActivityRecords), data.windowDays ? `Within last ${data.windowDays} days` : "Across all core modules"],
          ["Study File Impact", fmtNum(s.fileDownloads), `Downloads · ${fmtNum(s.fileThanks)} thanks received`],
        ]
          .map(
            ([label, val, ctx]) =>
              `<tr><td class="cell-primary">${esc(label)}</td><td class="num">${esc(val)}</td><td class="tone-muted">${esc(ctx)}</td></tr>`,
          )
          .join(""),
      );

      setTableBody(
        "dqSpreadTable",
        data.spread.length
          ? data.spread
              .map(
                (row) => `
                <tr>
                  <td class="cell-primary">${esc(row.label)}</td>
                  <td class="num">${fmtNum(row.count)}</td>
                  <td class="num tone-muted">${row.platformTotal === null ? "—" : fmtNum(row.platformTotal)}</td>
                  <td class="num">${row.sharePct === null ? "—" : `${row.sharePct.toFixed(1)}%`}</td>
                  <td class="tone-muted">${esc(row.note || "—")}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="5" class="empty-cell">No records match the current filters.</td></tr>',
      );

      setTableBody(
        "dqContributorsTable",
        data.topContributors.length
          ? data.topContributors
              .map(
                (row) => `
                <tr class="is-clickable" data-dq-drill="${esc(row.username)}">
                  <td class="cell-primary">${esc(row.username)}</td>
                  <td class="tone-muted">${esc([row.course, row.year].filter((v) => v && v !== "—").join(" · ") || "—")}</td>
                  <td class="num">${fmtNum(row.posts)}</td>
                  <td class="num">${fmtNum(row.files)}</td>
                  <td class="num">${fmtNum(row.dms)}</td>
                  <td class="num">${fmtNum(row.groupMsgs)}</td>
                  <td class="num">${fmtNum(row.interests)}</td>
                  <td class="num cell-primary">${fmtNum(row.total)}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="8" class="empty-cell">No recorded contributions in this selection.</td></tr>',
      );

      setTableBody(
        "dqRecentActivityTable",
        data.recentActivity.length
          ? data.recentActivity
              .map(
                (item) => `
                <tr>
                  <td class="mono-cell">${esc(item.type)}</td>
                  <td class="cell-primary">${esc(item.actor)}</td>
                  <td class="cell-wrap">${esc(item.summary || "—")}</td>
                  <td class="tone-muted">${esc(item.meta || "—")}</td>
                  <td class="num">${esc(fmtTime(item.at))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="5" class="empty-cell">No recent activity for this selection.</td></tr>',
      );

      const up = data.usersPage || { page: 1, totalPages: 1, total: 0, rows: [] };
      const uHead = document.getElementById("dqUsersHeading");
      if (uHead) uHead.textContent = `Matched Users (${fmtNum(s.matchedUsers)})`;
      setTableBody(
        "dqUsersTable",
        up.rows.length
          ? up.rows
              .map(
                (u) => `
                <tr class="is-clickable" data-dq-drill="${esc(u.username)}">
                  <td class="cell-primary">${esc(u.username)}</td>
                  <td>${esc(u.role)}</td>
                  <td class="cell-wrap">${esc(u.institution)}</td>
                  <td class="cell-wrap">${esc(u.course)}</td>
                  <td>${esc(u.year)}</td>
                  <td>${fmtDevices(u.hasAndroid, u.webTokenCount)}</td>
                  <td class="num">${esc(fmtTime(u.lastSeen || u.lastLogin))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No matching users found.</td></tr>',
      );
      const pagerLabel = document.getElementById("dqUsersPagerLabel");
      if (pagerLabel) pagerLabel.textContent = `Page ${up.page} of ${up.totalPages}`;
      const prevBtn = document.getElementById("dqUsersPrevBtn");
      const nextBtn = document.getElementById("dqUsersNextBtn");
      if (prevBtn) prevBtn.disabled = up.page <= 1;
      if (nextBtn) nextBtn.disabled = up.page >= up.totalPages;

      drawDeepQueryCharts(data);
      loadedSections.add("deep-query");
    } catch (err) {
      setTableBody("dqSummaryTable", `<tr><td colspan="3" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    } finally {
      if (runBtn) {
        runBtn.disabled = false;
        runBtn.textContent = "Run Query";
      }
    }
  }

  function drillIntoDeepQueryUser(username) {
    if (!username || !can("deep_query")) return;
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v;
    };
    setVal("dqInstitutionInput", "");
    setVal("dqCourseInput", "");
    setVal("dqYearSelect", "");
    setVal("dqRoleSelect", "all");
    setVal("dqGenderSelect", "all");
    setVal("dqUsernameInput", username);
    dqExactUser = true;
    switchSection("deep-query", true);
  }

  /* ---------- Interests ---------- */
  function drawInterestsCharts(data) {
    const c = getThemeColors();
    const mode = scaleModes.interests;
    const labels = data.timeline.map((r) => r.label);
    const statuses = data.statusBreakdown || [];

    const datasets = statuses.length
      ? statuses.map((st, idx) => ({
          label: st.label,
          data: prepLogData(data.timeline.map((r) => r.byStatus[st.key] || 0), mode),
          backgroundColor: /accept|match/i.test(st.key)
            ? c.ok
            : /declin|reject/i.test(st.key)
              ? c.err
              : /pend/i.test(st.key)
                ? c.warn
                : c.series[idx % c.series.length],
          borderRadius: 1,
          maxBarThickness: 24,
        }))
      : [{ label: "Interests", data: data.timeline.map(() => 0), backgroundColor: c.series[0] }];

    renderChart("interestsTrendChart", {
      type: "bar",
      data: { labels, datasets },
      options: {
        plugins: basePlugins(true),
        scales: {
          x: categoryAxisConfig(mode !== "logarithmic", 12),
          y: valueAxisConfig(mode, true),
        },
      },
    });
    renderDoughnut("interestsStatusChart", statuses);
  }

  function statusToneClass(status) {
    const s = String(status || "").toLowerCase();
    if (/accept|match|approv/.test(s)) return "tone-ok";
    if (/declin|reject|cancel/.test(s)) return "tone-err";
    if (/pend|wait/.test(s)) return "tone-warn";
    return "tone-muted";
  }

  async function loadInterests(page = 1) {
    interestsPage = page;
    const days = document.getElementById("interestsDaysSelect")?.value || "30";
    const statusSel = document.getElementById("interestsStatusFilter");
    const status = statusSel?.value || "all";
    const q = (document.getElementById("interestsSearchInput")?.value || "").trim();
    const params = new URLSearchParams({ days, status, page: String(interestsPage) });
    if (q) params.set("q", q);

    try {
      const data = await apiRequest(`/api/interests?${params.toString()}`);
      dataCache.interests = data;
      drawInterestsCharts(data);

      if (statusSel) {
        const prev = statusSel.value;
        const opts = ['<option value="all">All statuses</option>'].concat(
          (data.statusBreakdown || []).map(
            (s) => `<option value="${esc(s.label)}">${esc(s.label)} (${fmtNum(s.count)})</option>`,
          ),
        );
        statusSel.innerHTML = opts.join("");
        if ([...statusSel.options].some((o) => o.value === prev)) statusSel.value = prev;
      }

      const t = data.totals;
      setTableBody(
        "interestsSummaryTable",
        [
          ["All-Time Interests", fmtNum(t.totalAll)],
          [`Sent (Last ${data.days}d)`, fmtNum(t.windowTotal)],
          ["Accepted", `${fmtNum(t.acceptedCount)} (${t.acceptanceRatePct.toFixed(1)}%)`],
          ["Pending", fmtNum(t.pendingCount)],
          ["Unique Senders", fmtNum(t.uniqueSenders)],
          ["Unique Receivers", fmtNum(t.uniqueReceivers)],
        ]
          .map(([k, v]) => `<tr><td class="cell-primary">${esc(k)}</td><td class="num">${esc(v)}</td></tr>`)
          .join(""),
      );

      setTableBody(
        "topInterestSendersTable",
        data.topSenders.length
          ? data.topSenders.map((r) => `<tr><td>${esc(r.username)}</td><td class="num">${fmtNum(r.count)}</td></tr>`).join("")
          : '<tr><td colspan="2" class="empty-cell">No data yet.</td></tr>',
      );

      setTableBody(
        "topInterestReceiversTable",
        data.topReceivers.length
          ? data.topReceivers.map((r) => `<tr><td>${esc(r.username)}</td><td class="num">${fmtNum(r.count)}</td></tr>`).join("")
          : '<tr><td colspan="2" class="empty-cell">No data yet.</td></tr>',
      );

      const heading = document.getElementById("interestsCountHeading");
      if (heading) heading.textContent = `Interests Log (${fmtNum(data.total)})`;

      setTableBody(
        "interestsDirectoryTable",
        data.rows.length
          ? data.rows
              .map(
                (r) => `
                <tr>
                  <td class="cell-primary">${esc(r.from)}</td>
                  <td class="cell-primary">${esc(r.to)}</td>
                  <td class="${statusToneClass(r.status)}">${esc(r.status)}</td>
                  <td class="tone-muted">${esc(r.timeNote || "—")}</td>
                  <td class="num">${esc(fmtTime(r.createdAt))}</td>
                  <td class="num">${esc(fmtTime(r.updatedAt))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="6" class="empty-cell">No matching interests found.</td></tr>',
      );

      const pagerLabel = document.getElementById("interestsPagerLabel");
      if (pagerLabel) pagerLabel.textContent = `Page ${data.page} of ${data.totalPages}`;
      const prevBtn = document.getElementById("interestsPrevBtn");
      const nextBtn = document.getElementById("interestsNextBtn");
      if (prevBtn) prevBtn.disabled = data.page <= 1;
      if (nextBtn) nextBtn.disabled = data.page >= data.totalPages;
      loadedSections.add("interests");
    } catch (err) {
      setTableBody("interestsDirectoryTable", `<tr><td colspan="6" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Push Deliveries ---------- */
  function drawPushCharts(data) {
    const c = getThemeColors();
    const mode = scaleModes.push;
    const rows = data.timeline || [];
    renderChart("pushTrendChart", {
      type: "bar",
      data: {
        labels: rows.map((r) => r.label),
        datasets: [
          {
            label: "Android Delivered",
            data: prepLogData(rows.map((r) => r.androidDelivered), mode),
            backgroundColor: c.ok,
            maxBarThickness: 22,
          },
          {
            label: "Web Delivered",
            data: prepLogData(rows.map((r) => r.webDelivered), mode),
            backgroundColor: c.series[0],
            maxBarThickness: 22,
          },
          {
            label: "Android Failed",
            data: prepLogData(rows.map((r) => r.androidFailed), mode),
            backgroundColor: c.err,
            maxBarThickness: 22,
          },
          {
            label: "Web Failed",
            data: prepLogData(rows.map((r) => r.webFailed), mode),
            backgroundColor: c.warn,
            maxBarThickness: 22,
          },
        ],
      },
      options: {
        plugins: basePlugins(true),
        scales: {
          x: categoryAxisConfig(mode !== "logarithmic", 12),
          y: valueAxisConfig(mode, true),
        },
      },
    });
  }

  function openDirectPushDrawer(prefillUsername = "") {
    closePushPopover();
    openDrawer(
      "Send Direct Notification",
      "Saves to in-app Notics & sends push to active devices",
      `
        <form id="directPushDrawerForm" class="drawer-form">
          <div class="field-group">
            <label for="dpUsername">Recipient Username</label>
            <input id="dpUsername" type="text" maxlength="64" required value="${esc(prefillUsername)}" placeholder="Exact username" />
          </div>
          <div class="field-group">
            <label for="dpTitle">Title</label>
            <input id="dpTitle" type="text" maxlength="120" required value="Message from MMUN Team" />
          </div>
          <div class="field-group">
            <label for="dpMessage">Message</label>
            <textarea id="dpMessage" maxlength="400" required placeholder="Write the notification message…"></textarea>
          </div>
          <div class="field-group">
            <label for="dpUrl">Open Path (optional)</label>
            <input id="dpUrl" type="text" maxlength="200" value="/notics" placeholder="/notics" />
          </div>
          <button id="dpSubmitBtn" type="submit" class="btn-primary">Send Notification</button>
        </form>
      `,
    );
    document.getElementById("directPushDrawerForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("dpSubmitBtn");
      const username = (document.getElementById("dpUsername")?.value || "").trim();
      const title = (document.getElementById("dpTitle")?.value || "").trim();
      const message = (document.getElementById("dpMessage")?.value || "").trim();
      const redirectUrl = (document.getElementById("dpUrl")?.value || "/notics").trim();
      if (!username || message.length < 2) return;
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        const res = await apiRequest("/api/push/send-direct", {
          method: "POST",
          body: { username, title, message, redirectUrl },
        });
        closeDrawer();
        const d = res.delivery || {};
        const note = d.reason
          ? d.reason
          : `Sent to @${res.target}: ${fmtNum(d.created)} in-app, ${fmtNum(d.pushed)} push delivered.`;
        showToast(note, d.pushed > 0 ? "ok" : "info");
        if (activeSection === "push") loadPushLogs();
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.textContent = "Send Notification";
      }
    });
  }

  async function loadPushLogs() {
    const days = document.getElementById("pushDaysSelect")?.value || "30";
    const typeSelect = document.getElementById("pushTypeSelect");
    const type = typeSelect?.value || "all";
    const status = document.getElementById("pushStatusSelect")?.value || "all";
    const q = (document.getElementById("pushSearchInput")?.value || "").trim();
    const params = new URLSearchParams({ days, type, status });
    if (q) params.set("q", q);

    try {
      const data = await apiRequest(`/api/push-logs?${params.toString()}`);
      dataCache.push = data;
      drawPushCharts(data);

      if (typeSelect && Array.isArray(data.types)) {
        const current = typeSelect.value;
        typeSelect.innerHTML = ['<option value="all">All types</option>']
          .concat(data.types.map((t) => `<option value="${esc(t)}">${esc(t)}</option>`))
          .join("");
        typeSelect.value = data.types.includes(current) ? current : "all";
      }

      const t = data.totals;
      const d = data.devices;
      const totalsRows = [
        [
          "Android (FCM App)",
          fmtNum(d.usersWithAndroid),
          fmtNum(t.androidTargeted),
          `<span class="tone-ok">${fmtNum(t.androidDelivered)}</span>`,
          t.androidFailed > 0 ? `<span class="tone-err">${fmtNum(t.androidFailed)}</span>` : "0",
          `${t.androidRatePct.toFixed(1)}%`,
        ],
        [
          "Web Push (Browser)",
          `${fmtNum(d.usersWithWeb)} (${fmtNum(d.totalWebTokens)} tokens)`,
          fmtNum(t.webTargeted),
          `<span class="tone-ok">${fmtNum(t.webDelivered)}</span>`,
          t.webFailed > 0 ? `<span class="tone-err">${fmtNum(t.webFailed)}</span>` : "0",
          `${t.webRatePct.toFixed(1)}%`,
        ],
        [
          "All Channels Combined",
          `${fmtNum(t.dispatches)} dispatches · ${fmtNum(t.staleCount)} stale pruned`,
          fmtNum(t.totalTokens),
          `<span class="tone-ok">${fmtNum(t.sentCount)}</span>`,
          t.failureCount > 0 ? `<span class="tone-err">${fmtNum(t.failureCount)}</span>` : "0",
          `${t.deliveryRatePct.toFixed(1)}%`,
        ],
      ];
      setTableBody(
        "pushTotalsTable",
        totalsRows
          .map(
            (r) =>
              `<tr><td class="cell-primary">${r[0]}</td><td class="num">${r[1]}</td><td class="num">${r[2]}</td><td class="num">${r[3]}</td><td class="num">${r[4]}</td><td class="num">${r[5]}</td></tr>`,
          )
          .join(""),
      );

      setTableBody(
        "pushDeliveryTable",
        data.logs.length
          ? data.logs
              .map(
                (row) => `
                <tr>
                  <td class="mono-cell">${esc(fmtTime(row.createdAt))}</td>
                  <td class="mono-cell">${esc(row.type)}</td>
                  <td class="cell-wrap">
                    <div class="cell-primary">${esc(row.title || "(No title)")}</div>
                    ${row.message ? `<div class="cell-sub">${esc(row.message)}</div>` : ""}
                  </td>
                  <td class="num">
                    <span class="tone-ok">${fmtNum(row.androidDelivered)}</span> /
                    <span class="${row.androidFailed > 0 ? "tone-err" : "tone-muted"}">${fmtNum(row.androidFailed)}</span>
                  </td>
                  <td class="num">
                    <span class="tone-ok">${fmtNum(row.webDelivered)}</span> /
                    <span class="${row.webFailed > 0 ? "tone-err" : "tone-muted"}">${fmtNum(row.webFailed)}</span>
                  </td>
                  <td class="num">${fmtNum(row.staleCount)}</td>
                  <td class="cell-wrap tone-muted">${esc(row.errorSummary || "—")}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No push dispatches logged for this filter yet.</td></tr>',
      );
      loadedSections.add("push");
    } catch (err) {
      setTableBody("pushDeliveryTable", `<tr><td colspan="7" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Users ---------- */
  async function loadUsers(page = 1) {
    usersPage = page;
    const q = (document.getElementById("userSearchInput")?.value || "").trim();
    const role = document.getElementById("userRoleFilter")?.value || "all";
    const push = document.getElementById("userPushFilter")?.value || "all";
    const sort = document.getElementById("userSortSelect")?.value || "lastSeen";
    const params = new URLSearchParams({ role, push, sort, page: String(usersPage) });
    if (q) params.set("q", q);

    try {
      const data = await apiRequest(`/api/users?${params.toString()}`);
      const heading = document.getElementById("usersCountHeading");
      if (heading) heading.textContent = `Users Directory (${fmtNum(data.total)})`;

      const roles = Array.isArray(data.roles) ? data.roles : [];
      setTableBody(
        "usersDirectoryTable",
        data.users.length
          ? data.users
              .map((u) => {
                const roleDisabled = !(auditActive && can("users_role"));
                const roleControl = u.isSelf
                  ? `<span class="cell-primary">${esc(u.role)} (you)</span>`
                  : `<select class="role-select" data-user-id="${esc(u.id)}" data-prev-role="${esc(u.role)}" aria-label="Role for ${esc(u.username)}"${roleDisabled ? " disabled" : ""}>
                      ${roles.map((r) => `<option value="${esc(r)}"${r === u.role ? " selected" : ""}>${esc(r)}</option>`).join("")}
                    </select>`;
                const userCell = can("deep_query")
                  ? `<button type="button" class="user-drill-link" data-dq-drill="${esc(u.username)}">${esc(u.username)}</button>`
                  : `<span class="cell-primary">${esc(u.username)}</span>`;
                return `
                  <tr>
                    <td>${userCell}</td>
                    <td class="tone-muted">${esc(u.email || "—")}</td>
                    <td>${roleControl}</td>
                    <td>${fmtDevices(u.hasAndroid, u.webTokenCount)}</td>
                    <td class="num">${esc(fmtTime(u.lastSeen))}</td>
                    <td class="num">${esc(fmtTime(u.lastLogin))}</td>
                    <td class="num">${esc(fmtTime(u.createdAt))}</td>
                    <td class="num">
                      ${can("push_send") ? `<button type="button" class="row-more-btn" data-notify-user="${esc(u.username)}" aria-label="Notify ${esc(u.username)}">…</button>` : ""}
                    </td>
                  </tr>`;
              })
              .join("")
          : '<tr><td colspan="8" class="empty-cell">No matching users found.</td></tr>',
      );

      const pagerLabel = document.getElementById("usersPagerLabel");
      if (pagerLabel) pagerLabel.textContent = `Page ${data.page} of ${data.totalPages}`;
      const prevBtn = document.getElementById("usersPrevBtn");
      const nextBtn = document.getElementById("usersNextBtn");
      if (prevBtn) prevBtn.disabled = data.page <= 1;
      if (nextBtn) nextBtn.disabled = data.page >= data.totalPages;
      loadedSections.add("users");
    } catch (err) {
      setTableBody("usersDirectoryTable", `<tr><td colspan="8" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Feedback & Applications ---------- */
  function drawFeedbackCharts(data) {
    renderDoughnut("feedbackVoteChart", data.stats?.byVote || []);
    renderHorizontalBar("feedbackPageChart", data.stats?.byPage || [], { colorIndex: 0 });
  }

  function formatVoteLabel(vote) {
    if (vote === "true") return '<span class="tone-ok">Helpful</span>';
    if (vote === "false") return '<span class="tone-err">Not helpful</span>';
    return '<span class="tone-warn">Improve</span>';
  }

  function openFeedbackDrawer(item) {
    const devLabel =
      item.hasAndroid || item.webTokenCount > 0
        ? [item.hasAndroid ? "Android" : "", item.webTokenCount ? `Web (${item.webTokenCount})` : ""]
            .filter(Boolean)
            .join(" + ")
        : "In-app only (no push token registered)";
    const prevReplyBlock = item.repliedAt
      ? `
        <div>
          <div class="section-heading" style="margin-bottom:6px">Last Reply (${esc(item.repliedBy)} · ${esc(fmtTime(item.repliedAt))})</div>
          <div class="detail-block">${esc(item.adminReply)}</div>
        </div>`
      : "";

    openDrawer(
      `Feedback from @${item.username}`,
      `${item.page} · ${fmtTime(item.createdAt)}`,
      `
        <table class="detail-kv">
          <tr><th>User</th><td class="cell-primary">${esc(item.username)}</td></tr>
          <tr><th>Page</th><td class="mono-cell">${esc(item.page)}</td></tr>
          <tr><th>Vote</th><td>${formatVoteLabel(item.vote)}</td></tr>
          <tr><th>Push Reach</th><td>${esc(devLabel)}</td></tr>
          <tr><th>Replies Sent</th><td class="mono-cell">${fmtNum(item.replyCount)}</td></tr>
        </table>
        <div>
          <div class="section-heading" style="margin-bottom:6px">User Message</div>
          <div class="detail-block">${esc(item.message || "No written message — vote only.")}</div>
        </div>
        ${prevReplyBlock}
        ${
          can("feedback_reply")
            ? `
        <form id="feedbackReplyForm" class="drawer-form">
          <div class="section-heading">Send Notification to @${esc(item.username)}</div>
          <div class="field-group">
            <label for="fbReplyTitle">Title</label>
            <input id="fbReplyTitle" type="text" maxlength="120" required value="${esc(`Reply to your ${item.page} feedback`)}" />
          </div>
          <div class="field-group">
            <label for="fbReplyMsg">Message</label>
            <textarea id="fbReplyMsg" maxlength="400" required placeholder="Thank them or share an update…"></textarea>
          </div>
          <button id="fbReplySubmitBtn" type="submit" class="btn-primary">Send Push &amp; In-App Reply</button>
        </form>`
            : '<div class="mono-meta">Your account has read-only access to feedback.</div>'
        }
      `,
    );

    document.getElementById("feedbackReplyForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("fbReplySubmitBtn");
      const title = (document.getElementById("fbReplyTitle")?.value || "").trim();
      const message = (document.getElementById("fbReplyMsg")?.value || "").trim();
      if (message.length < 2) return;
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        const res = await apiRequest(`/api/feedback/${encodeURIComponent(item.id)}/notify`, {
          method: "POST",
          body: { title, message },
        });
        closeDrawer();
        const d = res.delivery || {};
        const note = d.reason
          ? `@${res.recipient}: ${d.reason}`
          : `Reply sent to @${res.recipient}: ${fmtNum(d.created)} in-app, ${fmtNum(d.pushed)} push delivered.`;
        showToast(note, d.pushed > 0 ? "ok" : "info");
        loadFeedback();
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.textContent = "Send Push & In-App Reply";
      }
    });
  }

  function openApplicationDrawer(app) {
    openDrawer(
      app.applicant,
      `${app.role} · ${app.status}`,
      `
        <table class="detail-kv">
          <tr><th>Username</th><td>${esc(app.username || "—")}</td></tr>
          <tr><th>Email</th><td>${esc(app.email || "—")}</td></tr>
          <tr><th>Phone</th><td>${esc(app.phone || "—")}</td></tr>
          <tr><th>Institution</th><td>${esc(app.institution || "—")}</td></tr>
          <tr><th>Programme</th><td>${esc([app.programme, app.acYear].filter(Boolean).join(" · ") || "—")}</td></tr>
          <tr><th>Skill Level</th><td>${esc(app.skillLevel || "—")}</td></tr>
          <tr><th>Hours / Week</th><td>${esc(app.hoursPerWeek || "—")}</td></tr>
          <tr><th>Skills</th><td>${esc((app.skills || []).join(", ") || "—")}</td></tr>
          <tr><th>Submitted</th><td class="mono-cell">${esc(fmtTime(app.createdAt))}</td></tr>
        </table>
        <div>
          <div class="section-heading" style="margin-bottom:6px">Motivation</div>
          <div class="detail-block">${esc(app.motivation || "—")}</div>
        </div>
        ${app.username ? `<button type="button" class="btn-secondary" id="notifyApplicantBtn">Notify @${esc(app.username)}</button>` : ""}
      `,
    );
    document.getElementById("notifyApplicantBtn")?.addEventListener("click", () => {
      openDirectPushDrawer(app.username);
    });
  }

  async function loadFeedback() {
    const filter = document.getElementById("feedbackModeFilter")?.value || "all";
    const vote = document.getElementById("feedbackVoteFilter")?.value || "all";
    const q = (document.getElementById("feedbackSearchInput")?.value || "").trim();
    const params = new URLSearchParams({ filter, vote });
    if (q) params.set("q", q);

    try {
      const data = await apiRequest(`/api/feedback?${params.toString()}`);
      dataCache.feedback = data;
      drawFeedbackCharts(data);

      setTableBody(
        "feedbackQueueTable",
        data.feedback.length
          ? data.feedback
              .map(
                (item, idx) => `
                <tr class="is-clickable" data-fb-idx="${idx}">
                  <td class="cell-primary">${esc(item.username)}</td>
                  <td class="mono-cell">${esc(item.page)}</td>
                  <td>${formatVoteLabel(item.vote)}</td>
                  <td class="cell-wrap">${item.message ? esc(item.message.slice(0, 140) + (item.message.length > 140 ? "…" : "")) : '<span class="tone-muted">Vote only</span>'}</td>
                  <td>${fmtDevices(item.hasAndroid, item.webTokenCount)}</td>
                  <td>${item.repliedAt ? `<span class="tone-ok">Replied (${item.replyCount || 1})</span>` : '<span class="tone-muted">—</span>'}</td>
                  <td class="num">${esc(fmtTime(item.createdAt))}</td>
                  <td class="num"><button type="button" class="row-more-btn" data-fb-idx="${idx}" aria-label="Read and reply">…</button></td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="8" class="empty-cell">No feedback matches this filter.</td></tr>',
      );

      setTableBody(
        "applicationsTable",
        data.applications.length
          ? data.applications
              .map(
                (app, idx) => `
                <tr class="is-clickable" data-app-idx="${idx}">
                  <td class="cell-primary">${esc(app.applicant)}</td>
                  <td class="tone-muted">${esc(app.email || app.phone || "—")}</td>
                  <td>${esc(app.role)}</td>
                  <td class="${statusToneClass(app.status)}">${esc(app.status)}</td>
                  <td class="num">${esc(fmtTime(app.createdAt))}</td>
                  <td class="num"><button type="button" class="row-more-btn" data-app-idx="${idx}" aria-label="View application">…</button></td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="6" class="empty-cell">No applications submitted yet.</td></tr>',
      );
      loadedSections.add("feedback");
    } catch (err) {
      setTableBody("feedbackQueueTable", `<tr><td colspan="8" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Content & Files ---------- */
  async function loadContent() {
    try {
      const data = await apiRequest("/api/content");
      setTableBody(
        "contentInventoryTable",
        data.collections
          .map(
            (c) =>
              `<tr><td class="cell-primary">${esc(c.name)}</td><td class="num">${fmtNum(c.count)}</td><td class="tone-muted">${esc(c.note)}</td></tr>`,
          )
          .join(""),
      );
      setTableBody(
        "recentFilesTable",
        data.recentFiles.length
          ? data.recentFiles
              .map(
                (f) => `
                <tr>
                  <td class="cell-wrap cell-primary">${esc(f.title)}</td>
                  <td>${esc(f.uploader)} <span class="tone-muted">(${esc(f.role)})</span></td>
                  <td>${esc(f.course || "—")}</td>
                  <td class="mono-cell">${esc(f.ext || "—")}</td>
                  <td class="num">${fmtNum(f.sizeKb)} KB</td>
                  <td class="num">${fmtNum(f.downloads)}</td>
                  <td class="num">${esc(fmtTime(f.createdAt))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No study files uploaded yet.</td></tr>',
      );
      setTableBody(
        "recentPostsTable",
        data.recentPosts.length
          ? data.recentPosts
              .map(
                (p) => `
                <tr>
                  <td class="cell-primary">${esc(p.username)}</td>
                  <td class="cell-wrap">${esc(p.caption || "—")}</td>
                  <td class="mono-cell">${esc(p.category)}</td>
                  <td class="num">${fmtNum(p.likes)} / ${fmtNum(p.comments)}</td>
                  <td class="num">${esc(fmtTime(p.marketingNotifiedAt))}</td>
                  <td class="num">${esc(fmtTime(p.createdAt))}</td>
                </tr>`,
              )
              .join("")
          : '<tr><td colspan="6" class="empty-cell">No posts found.</td></tr>',
      );
      loadedSections.add("content");
    } catch (err) {
      setTableBody("contentInventoryTable", `<tr><td colspan="3" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Database Explorer ---------- */
  function isIsoDateString(val) {
    return typeof val === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val);
  }

  async function loadExplorer(page = 1, forceCatalog = false) {
    explorerPage = page;
    const sel = document.getElementById("explorerCollectionSelect");
    const searchInput = document.getElementById("explorerSearchInput");
    if (sel && sel.value) explorerCollection = sel.value;
    const q = (searchInput?.value || "").trim();
    const params = new URLSearchParams({
      collection: explorerCollection,
      page: String(explorerPage),
    });
    if (q) params.set("q", q);
    if (!explorerCatalogLoaded || forceCatalog) params.set("includeCatalog", "1");

    try {
      const data = await apiRequest(`/api/explorer?${params.toString()}`);
      explorerCollection = data.collection;
      explorerReadOnly = Boolean(data.readOnly);
      explorerEditableFields = Array.isArray(data.editableFields) ? data.editableFields : [];
      dataCache.explorerRows = data.rows || [];

      if (sel && Array.isArray(data.catalog)) {
        const grouped = new Map();
        for (const item of data.catalog) {
          if (!grouped.has(item.category)) grouped.set(item.category, []);
          grouped.get(item.category).push(item);
        }
        sel.innerHTML = [...grouped.entries()]
          .map(
            ([cat, items]) =>
              `<optgroup label="${esc(cat)}">${items
                .map(
                  (it) =>
                    `<option value="${esc(it.key)}"${it.key === explorerCollection ? " selected" : ""}>${esc(it.label)} (${fmtNum(it.count)})</option>`,
                )
                .join("")}</optgroup>`,
          )
          .join("");
        explorerCatalogLoaded = true;
      } else if (sel) {
        sel.value = explorerCollection;
      }

      if (searchInput) {
        searchInput.disabled = !data.searchable;
        searchInput.placeholder = data.searchable
          ? `Search ${data.searchHint}…`
          : "Search unavailable for this table";
      }

      const heading = document.getElementById("explorerHeading");
      if (heading) {
        heading.textContent = `${data.label} (${fmtNum(data.total)})${explorerReadOnly ? " · Read-Only" : ""}`;
      }

      const thead = document.querySelector("#explorerTable thead");
      const cols = data.columns || [];
      if (thead) {
        thead.innerHTML = `<tr>${cols.map((c) => `<th>${esc(c)}</th>`).join("")}<th class="num"></th></tr>`;
      }

      setTableBody(
        "explorerTable",
        data.rows.length
          ? data.rows
              .map(
                (row, idx) => `
                <tr class="is-clickable" data-exp-idx="${idx}">
                  ${row.cells
                    .map((cell, ci) => {
                      if (isIsoDateString(cell)) return `<td class="mono-cell">${esc(fmtTime(cell))}</td>`;
                      return `<td class="${ci === 0 ? "cell-primary" : "cell-wrap"}">${esc(cell ?? "—")}</td>`;
                    })
                    .join("")}
                  <td class="num"><button type="button" class="row-more-btn" data-exp-idx="${idx}" aria-label="Inspect record">…</button></td>
                </tr>`,
              )
              .join("")
          : `<tr><td colspan="${cols.length + 1}" class="empty-cell">No records found in ${esc(data.label)}.</td></tr>`,
      );

      const pagerLabel = document.getElementById("explorerPagerLabel");
      if (pagerLabel) pagerLabel.textContent = `Page ${data.page} of ${data.totalPages}`;
      const prevBtn = document.getElementById("explorerPrevBtn");
      const nextBtn = document.getElementById("explorerNextBtn");
      if (prevBtn) prevBtn.disabled = data.page <= 1;
      if (nextBtn) nextBtn.disabled = data.page >= data.totalPages;
      loadedSections.add("explorer");
    } catch (err) {
      setTableBody("explorerTable", `<tr><td class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Admin Team & Permission Levels ---------- */
  function buildPermCheckboxesHtml(selectedPerms, defs, disabled) {
    const selected = new Set(selectedPerms || []);
    const grouped = new Map();
    for (const def of defs || []) {
      if (!grouped.has(def.group)) grouped.set(def.group, []);
      grouped.get(def.group).push(def);
    }
    return `
      <div class="perm-group-list">
        ${[...grouped.entries()]
          .map(
            ([group, items]) => `
            <div class="perm-group-box">
              <div class="perm-group-title">${esc(group)}</div>
              <div class="perm-check-grid">
                ${items
                  .map((item) => {
                    const allowed = can(item.key);
                    const isDisabled = disabled || !allowed;
                    return `
                      <label class="perm-check-item">
                        <input type="checkbox" name="adminPerm" value="${esc(item.key)}"${selected.has(item.key) ? " checked" : ""}${isDisabled ? " disabled" : ""} />
                        <span>${esc(item.label)}</span>
                      </label>`;
                  })
                  .join("")}
              </div>
            </div>`,
          )
          .join("")}
      </div>`;
  }

  function openAdminUserDrawer(existing = null) {
    const teamData = dataCache.team || { permissionDefs: [], presets: {} };
    const defs = teamData.permissionDefs || [];
    const presets = teamData.presets || {};
    const isEdit = Boolean(existing);
    const readOnly = !auditActive || Boolean(existing?.isSelf);
    const initialLevel = isEdit ? existing.level || "Custom" : "Viewer";
    const initialPerms = isEdit ? existing.permissions || [] : presets.Viewer || [];
    const levelNames = [...Object.keys(presets), "Custom"];

    const statusBanner = existing?.isSelf
      ? '<div class="mono-meta">You cannot edit your own delegated account.</div>'
      : !auditActive
        ? '<div class="mono-meta">Audit Mode is locked. Unlock to save changes.</div>'
        : "";

    openDrawer(
      isEdit ? `Admin: @${existing.username}` : "Create Admin User",
      isEdit ? `${existing.level} · ${existing.isActive ? "Active" : "Disabled"}` : "Requires active Audit Mode",
      `
        ${statusBanner}
        <form id="adminUserDrawerForm" class="drawer-form" autocomplete="off">
          ${
            isEdit
              ? ""
              : `
            <div class="field-group">
              <label for="auUsername">Username</label>
              <input id="auUsername" type="text" required minlength="3" maxlength="40" pattern="[a-zA-Z0-9._-]+" placeholder="e.g. jane.support" autocomplete="off" />
            </div>`
          }
          <div class="field-group">
            <label for="auDisplayName">Display Name (optional)</label>
            <input id="auDisplayName" type="text" maxlength="80" value="${esc(existing?.displayName || "")}" placeholder="e.g. Jane — Support Lead"${readOnly ? " disabled" : ""} />
          </div>
          <div class="field-group">
            <label for="auPassword">${isEdit ? "Reset Password (leave blank to keep)" : "Password (min 10 chars)"}</label>
            <input id="auPassword" type="password" ${isEdit ? "" : "required "}minlength="10" maxlength="128" placeholder="At least 10 characters" autocomplete="new-password"${readOnly ? " disabled" : ""} />
          </div>
          <div class="field-group">
            <label for="auLevel">Permission Level Preset</label>
            <select id="auLevel" class="control-select"${readOnly ? " disabled" : ""}>
              ${levelNames
                .map((lvl) => `<option value="${esc(lvl)}"${lvl === initialLevel ? " selected" : ""}>${esc(lvl)}</option>`)
                .join("")}
            </select>
          </div>
          <div class="field-group">
            <label>Granular Permissions</label>
            ${buildPermCheckboxesHtml(initialPerms, defs, readOnly)}
          </div>
          ${
            isEdit
              ? `
            <label class="perm-check-item">
              <input id="auIsActive" type="checkbox"${existing.isActive ? " checked" : ""}${readOnly ? " disabled" : ""} />
              <span>Account active (uncheck to revoke access immediately)</span>
            </label>`
              : ""
          }
          <div class="field-group">
            <label for="auNotes">Internal Note (optional)</label>
            <input id="auNotes" type="text" maxlength="240" value="${esc(existing?.notes || "")}" placeholder="Team role or scope"${readOnly ? " disabled" : ""} />
          </div>
          ${
            readOnly
              ? ""
              : `<button id="auSubmitBtn" type="submit" class="btn-primary">${isEdit ? "Save Changes" : "Create Admin Account"}</button>`
          }
        </form>
        ${
          isEdit && !existing.isSelf
            ? `
          <div class="drawer-danger-zone">
            <span class="cell-sub">Permanent removal</span>
            <button id="auDeleteBtn" type="button" class="btn-danger-ghost" data-armed="0"${readOnly ? " disabled" : ""}>Remove Account</button>
          </div>`
            : ""
        }
      `,
    );

    const levelSel = document.getElementById("auLevel");
    levelSel?.addEventListener("change", () => {
      const chosen = levelSel.value;
      if (!presets[chosen]) return;
      const set = new Set(presets[chosen]);
      document.querySelectorAll('#adminUserDrawerForm input[name="adminPerm"]').forEach((cb) => {
        if (!cb.disabled) cb.checked = set.has(cb.value);
      });
    });

    document.getElementById("adminUserDrawerForm")?.addEventListener("change", (e) => {
      if (e.target?.name === "adminPerm" && levelSel) {
        const checked = [...document.querySelectorAll('#adminUserDrawerForm input[name="adminPerm"]:checked')]
          .map((cb) => cb.value)
          .sort()
          .join(",");
        const matchedPreset = Object.entries(presets).find(
          ([, list]) => [...list].sort().join(",") === checked,
        );
        levelSel.value = matchedPreset ? matchedPreset[0] : "Custom";
      }
    });

    document.getElementById("adminUserDrawerForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (readOnly) return;
      const btn = document.getElementById("auSubmitBtn");
      const permissions = [...document.querySelectorAll('#adminUserDrawerForm input[name="adminPerm"]:checked')].map(
        (cb) => cb.value,
      );
      if (permissions.length === 0) {
        showToast("Select at least one permission.", "err");
        return;
      }
      const displayName = (document.getElementById("auDisplayName")?.value || "").trim();
      const level = levelSel?.value || "Custom";
      const notes = (document.getElementById("auNotes")?.value || "").trim();
      const password = document.getElementById("auPassword")?.value || "";

      btn.disabled = true;
      btn.textContent = isEdit ? "Saving…" : "Creating…";
      try {
        if (isEdit) {
          const isActive = Boolean(document.getElementById("auIsActive")?.checked);
          const payload = { displayName, level, permissions, isActive, notes };
          if (password) payload.newPassword = password;
          await apiRequest(`/api/admin-users/${encodeURIComponent(existing.id)}`, {
            method: "PATCH",
            body: payload,
          });
          showToast(`Updated admin account @${existing.username}.`, "ok");
        } else {
          const username = (document.getElementById("auUsername")?.value || "").trim();
          const res = await apiRequest("/api/admin-users", {
            method: "POST",
            body: { username, displayName, password, level, permissions, notes },
          });
          showToast(`Created ${res.user.level} account @${res.user.username}.`, "ok");
        }
        closeDrawer();
        loadAdminTeam();
        loadedSections.delete("system");
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.textContent = isEdit ? "Save Changes" : "Create Admin Account";
      }
    });

    document.getElementById("auDeleteBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (readOnly) return;
      if (btn.getAttribute("data-armed") !== "1") {
        btn.setAttribute("data-armed", "1");
        btn.textContent = "Confirm Remove";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Removing…";
      try {
        await apiRequest(`/api/admin-users/${encodeURIComponent(existing.id)}`, { method: "DELETE" });
        closeDrawer();
        showToast(`Removed admin account @${existing.username}.`, "ok");
        loadAdminTeam();
        loadedSections.delete("system");
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.setAttribute("data-armed", "0");
        btn.textContent = "Remove Account";
      }
    });
  }

  async function loadAdminTeam() {
    try {
      const data = await apiRequest("/api/admin-users");
      dataCache.team = data;
      const users = data.users || [];
      const heading = document.getElementById("teamCountHeading");
      if (heading) heading.textContent = `Delegated Admin Accounts (${fmtNum(users.length)})`;

      const defMap = new Map((data.permissionDefs || []).map((d) => [d.key, d.label]));
      setTableBody(
        "adminTeamTable",
        users.length
          ? users
              .map((u, idx) => {
                const preview = (u.permissions || []).slice(0, 3).map((k) => defMap.get(k) || k).join(", ");
                const extra = (u.permissions || []).length > 3 ? ` +${u.permissions.length - 3}` : "";
                return `
                  <tr class="is-clickable" data-team-idx="${idx}">
                    <td>
                      <div class="cell-primary">${esc(u.username)}${u.isSelf ? " (you)" : ""}</div>
                      ${u.displayName ? `<div class="cell-sub">${esc(u.displayName)}</div>` : ""}
                    </td>
                    <td class="mono-cell">${esc(u.level)}</td>
                    <td class="cell-wrap tone-muted">${esc(preview)}${esc(extra)}</td>
                    <td>${u.isActive ? '<span class="tone-ok">Active</span>' : '<span class="tone-err">Disabled</span>'}</td>
                    <td class="tone-muted">${esc(u.createdBy)}</td>
                    <td class="num">${esc(fmtTime(u.lastLogin))}</td>
                    <td class="num"><button type="button" class="row-more-btn" data-team-idx="${idx}" aria-label="Manage ${esc(u.username)}">…</button></td>
                  </tr>`;
              })
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No delegated admin accounts yet. Unlock Audit Mode to create one.</td></tr>',
      );

      const presets = data.presets || {};
      setTableBody(
        "adminPresetsTable",
        Object.entries(presets)
          .map(
            ([name, list]) => `
            <tr>
              <td class="cell-primary">${esc(name)}</td>
              <td class="num">${fmtNum(list.length)}</td>
              <td class="cell-wrap tone-muted">${esc(list.map((k) => defMap.get(k) || k).join(" · "))}</td>
            </tr>`,
          )
          .join(""),
      );

      syncAuditLockControls();
      loadedSections.add("team");
    } catch (err) {
      setTableBody("adminTeamTable", `<tr><td colspan="7" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- System ---------- */
  async function loadSystem() {
    try {
      const data = await apiRequest("/api/system");
      setTableBody(
        "systemDiagnosticsTable",
        data.diagnostics
          .map(
            (row) =>
              `<tr><td class="cell-primary">${esc(row.metric)}</td><td class="mono-cell">${esc(row.value)}</td><td class="tone-muted">${esc(row.detail)}</td></tr>`,
          )
          .join(""),
      );
      setTableBody(
        "gateSlotsTable",
        data.gateSlots
          .map(
            (slot) =>
              `<tr><td class="mono-cell cell-primary">${esc(slot.position)}</td><td>${esc(slot.meaning)}</td></tr>`,
          )
          .join(""),
      );
      dataCache.auditLogs = data.auditLogs || [];
      setTableBody(
        "auditLogTable",
        dataCache.auditLogs.length
          ? dataCache.auditLogs
              .map((entry, idx) => {
                const tone =
                  entry.status === "ok"
                    ? "tone-ok"
                    : entry.status === "denied"
                      ? "tone-warn"
                      : "tone-err";
                const targetLabel = entry.collectionName
                  ? `${entry.collectionName}/${String(entry.documentId || "").slice(-6)}`
                  : entry.ip;
                const changeBadge =
                  Array.isArray(entry.changes) && entry.changes.length
                    ? `<div class="cell-primary">${entry.changes.length} field${entry.changes.length === 1 ? "" : "s"} changed</div>`
                    : "";
                return `
                  <tr class="is-clickable" data-audit-idx="${idx}">
                    <td class="mono-cell">${esc(fmtTime(entry.createdAt))}</td>
                    <td class="mono-cell">${esc(entry.event)}</td>
                    <td>${esc(entry.actor)}</td>
                    <td class="${tone}">${esc(entry.status)}</td>
                    <td class="mono-cell tone-muted">${esc(targetLabel)}</td>
                    <td class="cell-wrap tone-muted">${changeBadge}${esc(entry.detail || "—")}</td>
                    <td class="num"><button type="button" class="row-more-btn" data-audit-idx="${idx}" aria-label="View diff">…</button></td>
                  </tr>`;
              })
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No audit events recorded yet.</td></tr>',
      );
      loadedSections.add("system");
    } catch (err) {
      setTableBody("systemDiagnosticsTable", `<tr><td colspan="3" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Navigation & Event Wiring ---------- */
  function loadActiveSection(force = false) {
    if (!force && loadedSections.has(activeSection)) {
      requestAnimationFrame(redrawVisibleCharts);
      return;
    }
    if (activeSection === "overview") loadOverview();
    else if (activeSection === "analytics") loadAnalytics();
    else if (activeSection === "deep-query") loadDeepQuery(force ? 1 : dqPage, dqExactUser);
    else if (activeSection === "interests") loadInterests(interestsPage);
    else if (activeSection === "push") loadPushLogs();
    else if (activeSection === "users") loadUsers(usersPage);
    else if (activeSection === "feedback") loadFeedback();
    else if (activeSection === "content") loadContent();
    else if (activeSection === "explorer") loadExplorer(force ? 1 : explorerPage, force);
    else if (activeSection === "team") loadAdminTeam();
    else if (activeSection === "system") loadSystem();
  }

  function switchSection(target, force = false) {
    if (!target || !SECTION_TITLES[target]) return;
    const reqPerm = SECTION_PERMS[target];
    if (reqPerm && !can(reqPerm)) {
      showToast("Your account does not have access to that section.", "err");
      return;
    }
    activeSection = target;
    document.querySelectorAll(".nav-item").forEach((n) => {
      n.classList.toggle("is-active", n.getAttribute("data-section") === target);
    });
    document.querySelectorAll(".console-section").forEach((sec) => {
      sec.hidden = sec.id !== `section-${target}`;
    });
    if (sectionTitleEl) sectionTitleEl.textContent = SECTION_TITLES[target];
    closeSidebar();
    closePushPopover();
    loadActiveSection(force);
  }

  document.querySelectorAll(".nav-item[data-section]").forEach((btn) => {
    btn.addEventListener("click", () => switchSection(btn.getAttribute("data-section"), false));
  });

  document.getElementById("menuToggleBtn")?.addEventListener("click", () => {
    const open = sidebar?.classList.toggle("is-open");
    if (sidebarBackdrop) sidebarBackdrop.hidden = !open;
  });
  sidebarBackdrop?.addEventListener("click", closeSidebar);

  document.getElementById("refreshBtn")?.addEventListener("click", () => {
    loadActiveSection(true);
    showToast("Refreshed.", "ok");
  });

  document.getElementById("signOutBtn")?.addEventListener("click", async () => {
    try {
      await apiRequest("/logout", { method: "POST" });
    } catch {
      // ignore network error on sign out
    }
    window.location.replace(basePath);
  });

  document.getElementById("visitDaysSelect")?.addEventListener("change", loadOverview);

  document.getElementById("interestsDaysSelect")?.addEventListener("change", () => loadInterests(1));
  document.getElementById("interestsStatusFilter")?.addEventListener("change", () => loadInterests(1));
  document.getElementById("interestsSearchInput")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadInterests(1), 280);
  });
  document.getElementById("interestsPrevBtn")?.addEventListener("click", () => {
    if (interestsPage > 1) loadInterests(interestsPage - 1);
  });
  document.getElementById("interestsNextBtn")?.addEventListener("click", () => {
    loadInterests(interestsPage + 1);
  });

  document.getElementById("pushDaysSelect")?.addEventListener("change", loadPushLogs);
  document.getElementById("pushTypeSelect")?.addEventListener("change", loadPushLogs);
  document.getElementById("pushStatusSelect")?.addEventListener("change", loadPushLogs);
  document.getElementById("pushSearchInput")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadPushLogs, 280);
  });
  document.getElementById("openDirectPushBtn")?.addEventListener("click", () => openDirectPushDrawer(""));

  pushActionsBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    if (!pushActionsPanel) return;
    const nextHidden = !pushActionsPanel.hidden;
    pushActionsPanel.hidden = nextHidden;
    pushActionsBtn.setAttribute("aria-expanded", String(!nextHidden));
  });

  document.addEventListener("click", (e) => {
    if (
      pushActionsPanel &&
      !pushActionsPanel.hidden &&
      !pushActionsPanel.contains(e.target) &&
      e.target !== pushActionsBtn
    ) {
      closePushPopover();
    }
  });

  document.getElementById("runScheduledPushBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const ignoreQuietHours = Boolean(document.getElementById("ignoreQuietHoursCheck")?.checked);
    btn.disabled = true;
    btn.textContent = "Dispatching…";
    try {
      const data = await apiRequest("/api/push/dispatch-scheduled", {
        method: "POST",
        body: { ignoreQuietHours },
      });
      closePushPopover();
      const summary = data.result?.reason || data.result?.status || "Scheduled push completed.";
      showToast(String(summary), "ok");
      loadPushLogs();
    } catch (err) {
      showToast(err.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Scheduled Push";
    }
  });

  document.getElementById("testPushForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const input = document.getElementById("testPushUsername");
    const btn = document.getElementById("sendTestPushBtn");
    const username = (input?.value || "").trim();
    if (!username) return;
    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const data = await apiRequest("/api/push/send-test", {
        method: "POST",
        body: { username },
      });
      closePushPopover();
      if (input) input.value = "";
      showToast(
        data.result?.sent
          ? `Test push triggered for @${data.target} (FCM delivered: ${data.result?.fcmDelivered ? "yes" : "no token"}).`
          : data.result?.reason || `Test push skipped for @${data.target}.`,
        data.result?.sent ? "ok" : "err",
      );
      loadPushLogs();
    } catch (err) {
      showToast(err.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Test";
    }
  });

  document.getElementById("userSearchInput")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadUsers(1), 280);
  });
  document.getElementById("userRoleFilter")?.addEventListener("change", () => loadUsers(1));
  document.getElementById("userPushFilter")?.addEventListener("change", () => loadUsers(1));
  document.getElementById("userSortSelect")?.addEventListener("change", () => loadUsers(1));
  document.getElementById("usersPrevBtn")?.addEventListener("click", () => {
    if (usersPage > 1) loadUsers(usersPage - 1);
  });
  document.getElementById("usersNextBtn")?.addEventListener("click", () => {
    loadUsers(usersPage + 1);
  });

  document.getElementById("usersDirectoryTable")?.addEventListener("change", async (e) => {
    const select = e.target.closest(".role-select");
    if (!select) return;
    const userId = select.getAttribute("data-user-id");
    const prevRole = select.getAttribute("data-prev-role") || "Student";
    const nextRole = select.value;
    select.disabled = true;
    try {
      const data = await apiRequest(`/api/users/${encodeURIComponent(userId)}/role`, {
        method: "PATCH",
        body: { role: nextRole },
      });
      select.setAttribute("data-prev-role", data.role);
      showToast(`Updated ${data.username} to ${data.role}.`, "ok");
    } catch (err) {
      select.value = prevRole;
      showToast(err.message, "err");
    } finally {
      select.disabled = false;
    }
  });

  document.getElementById("usersDirectoryTable")?.addEventListener("click", (e) => {
    const drill = e.target.closest("[data-dq-drill]");
    if (drill) {
      drillIntoDeepQueryUser(drill.getAttribute("data-dq-drill") || "");
      return;
    }
    const btn = e.target.closest("[data-notify-user]");
    if (!btn) return;
    openDirectPushDrawer(btn.getAttribute("data-notify-user") || "");
  });

  document.getElementById("deepQueryForm")?.addEventListener("submit", (e) => {
    e.preventDefault();
    loadDeepQuery(1, false);
  });
  document.getElementById("dqUsernameInput")?.addEventListener("input", () => {
    dqExactUser = false;
  });
  document.getElementById("dqResetBtn")?.addEventListener("click", () => {
    document.getElementById("deepQueryForm")?.reset();
    dqExactUser = false;
    loadDeepQuery(1, false);
  });
  document.getElementById("dqUsersPrevBtn")?.addEventListener("click", () => {
    if (dqPage > 1) loadDeepQuery(dqPage - 1, dqExactUser);
  });
  document.getElementById("dqUsersNextBtn")?.addEventListener("click", () => {
    loadDeepQuery(dqPage + 1, dqExactUser);
  });
  document.getElementById("dqMessageUserBtn")?.addEventListener("click", (e) => {
    const u = e.currentTarget.getAttribute("data-username") || "";
    if (u) openDirectPushDrawer(u);
  });
  ["dqContributorsTable", "dqUsersTable"].forEach((tblId) => {
    document.getElementById(tblId)?.addEventListener("click", (e) => {
      const row = e.target.closest("[data-dq-drill]");
      if (!row) return;
      drillIntoDeepQueryUser(row.getAttribute("data-dq-drill") || "");
    });
  });

  document.getElementById("openCreateAdminBtn")?.addEventListener("click", () => {
    if (!auditActive) {
      showToast("Unlock Audit Mode first to create an admin account.", "info");
      return;
    }
    openAdminUserDrawer(null);
  });
  document.getElementById("adminTeamTable")?.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-team-idx]");
    if (!trigger) return;
    const idx = Number(trigger.getAttribute("data-team-idx"));
    const user = dataCache.team?.users?.[idx];
    if (user) openAdminUserDrawer(user);
  });

  document.getElementById("feedbackModeFilter")?.addEventListener("change", loadFeedback);
  document.getElementById("feedbackVoteFilter")?.addEventListener("change", loadFeedback);
  document.getElementById("feedbackSearchInput")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadFeedback, 280);
  });

  document.getElementById("feedbackQueueTable")?.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-fb-idx]");
    if (!trigger) return;
    const idx = Number(trigger.getAttribute("data-fb-idx"));
    const item = dataCache.feedback?.feedback?.[idx];
    if (item) openFeedbackDrawer(item);
  });

  document.getElementById("applicationsTable")?.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-app-idx]");
    if (!trigger) return;
    const idx = Number(trigger.getAttribute("data-app-idx"));
    const app = dataCache.feedback?.applications?.[idx];
    if (app) openApplicationDrawer(app);
  });

  document.getElementById("explorerCollectionSelect")?.addEventListener("change", () => {
    const input = document.getElementById("explorerSearchInput");
    if (input) input.value = "";
    loadExplorer(1, false);
  });
  document.getElementById("explorerSearchInput")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => loadExplorer(1, false), 280);
  });
  document.getElementById("explorerPrevBtn")?.addEventListener("click", () => {
    if (explorerPage > 1) loadExplorer(explorerPage - 1, false);
  });
  document.getElementById("explorerNextBtn")?.addEventListener("click", () => {
    loadExplorer(explorerPage + 1, false);
  });
  function formatAuditClock(totalSeconds) {
    const s = Math.max(0, Math.floor(totalSeconds));
    const mm = String(Math.floor(s / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    return `AUDIT · ${mm}:${ss}`;
  }

  const auditModeBtn = document.getElementById("auditModeBtn");
  const auditActiveBar = document.getElementById("auditActiveBar");
  const auditCountdownLabel = document.getElementById("auditCountdownLabel");
  const auditPopover = document.getElementById("auditPopover");
  const auditStepGate = document.getElementById("auditStepGate");
  const auditUnlockForm = document.getElementById("auditUnlockForm");
  const auditPassInput = document.getElementById("auditPassInput");
  const auditUnlockError = document.getElementById("auditUnlockError");

  function closeAuditPopover() {
    if (auditPopover) auditPopover.hidden = true;
    auditModeBtn?.setAttribute("aria-expanded", "false");
    if (auditStepGate) auditStepGate.hidden = false;
    if (auditUnlockForm) auditUnlockForm.hidden = true;
    if (auditPassInput) auditPassInput.value = "";
    if (auditUnlockError) auditUnlockError.hidden = true;
  }

  function syncAuditLockControls() {
    const canEditRoles = auditActive && can("users_role");
    document.querySelectorAll("#usersDirectoryTable .role-select").forEach((sel) => {
      sel.disabled = !canEditRoles;
    });
    const createAdminBtn = document.getElementById("openCreateAdminBtn");
    const teamLockHint = document.getElementById("teamLockHint");
    if (createAdminBtn) createAdminBtn.disabled = !auditActive;
    if (teamLockHint) teamLockHint.hidden = auditActive;
  }

  function setAuditUiState(active, expiresAtIso = null, notifyExpired = false) {
    auditActive = Boolean(active);
    auditExpiresAtMs = auditActive && expiresAtIso ? new Date(expiresAtIso).getTime() : 0;
    if (auditTickTimer) {
      clearInterval(auditTickTimer);
      auditTickTimer = null;
    }

    if (auditModeBtn) auditModeBtn.hidden = auditActive;
    if (auditActiveBar) auditActiveBar.hidden = !auditActive;
    body.classList.toggle("is-audit-armed", auditActive);
    body.classList.remove("is-audit-expiring");
    syncAuditLockControls();

    if (auditActive && auditExpiresAtMs > Date.now()) {
      const tick = () => {
        const rem = Math.max(0, Math.floor((auditExpiresAtMs - Date.now()) / 1000));
        if (auditCountdownLabel) auditCountdownLabel.textContent = formatAuditClock(rem);
        body.classList.toggle("is-audit-expiring", rem <= 120 && rem > 0);
        if (rem <= 0) {
          setAuditUiState(false, null, true);
        }
      };
      tick();
      auditTickTimer = setInterval(tick, 1000);
    } else if (notifyExpired) {
      showToast("Audit Mode expired after 10 minutes. Write access locked.", "info");
    }
  }

  async function refreshAuditStatus() {
    try {
      const data = await apiRequest("/api/audit/status");
      setAuditUiState(data.active, data.expiresAt, false);
    } catch {
      setAuditUiState(false, null, false);
    }
  }

  auditModeBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    closePushPopover();
    if (!auditPopover) return;
    const willOpen = auditPopover.hidden;
    if (willOpen) {
      if (auditStepGate) auditStepGate.hidden = false;
      if (auditUnlockForm) auditUnlockForm.hidden = true;
      if (auditUnlockError) auditUnlockError.hidden = true;
      auditPopover.hidden = false;
      auditModeBtn.setAttribute("aria-expanded", "true");
    } else {
      closeAuditPopover();
    }
  });

  document.getElementById("revealAuditInputBtn")?.addEventListener("click", () => {
    if (auditStepGate) auditStepGate.hidden = true;
    if (auditUnlockForm) auditUnlockForm.hidden = false;
    if (auditUnlockError) auditUnlockError.hidden = true;
    auditPassInput?.focus();
  });

  auditUnlockForm?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("auditUnlockSubmitBtn");
    const passcode = auditPassInput?.value || "";
    if (!passcode.trim()) return;
    if (auditUnlockError) auditUnlockError.hidden = true;
    btn.disabled = true;
    btn.textContent = "Verifying…";
    try {
      const data = await apiRequest("/api/audit/unlock", {
        method: "POST",
        body: { passcode },
      });
      closeAuditPopover();
      setAuditUiState(true, data.expiresAt, false);
      showToast("Audit Mode unlocked for 10 minutes. All edits will be logged.", "ok");
    } catch (err) {
      if (auditUnlockError) {
        auditUnlockError.textContent = err.message;
        auditUnlockError.hidden = false;
      }
    } finally {
      btn.disabled = false;
      btn.textContent = "Unlock (10 min)";
    }
  });

  document.getElementById("auditLockBtn")?.addEventListener("click", async () => {
    try {
      await apiRequest("/api/audit/lock", { method: "POST" });
    } catch {
      // ignore error and still lock locally
    }
    setAuditUiState(false, null, false);
    showToast("Audit Mode locked.", "info");
  });

  document.addEventListener("click", (e) => {
    if (
      auditPopover &&
      !auditPopover.hidden &&
      !auditPopover.contains(e.target) &&
      e.target !== auditModeBtn
    ) {
      closeAuditPopover();
    }
  });

  function formatInputValueForField(val, type) {
    if (val === null || val === undefined) return "";
    if (type === "String[]" || type === "Number[]") {
      return Array.isArray(val) ? val.join(", ") : String(val);
    }
    if (type === "Date") {
      const d = new Date(val);
      return Number.isNaN(d.getTime()) ? "" : d.toISOString();
    }
    return String(val);
  }

  function openExplorerRecordDrawer(row, editMode = false) {
    const canEdit = auditActive && can("explorer_patch") && !explorerReadOnly && explorerEditableFields.length > 0;
    const statusNote = explorerReadOnly
      ? '<span class="mono-meta">Read-only collection</span>'
      : !can("explorer_patch")
        ? '<span class="mono-meta">View-only permission</span>'
        : auditActive
          ? `<button type="button" class="btn-secondary" id="togglePatchModeBtn">${editMode ? "View JSON" : "Patch Record"}</button>`
          : '<span class="mono-meta">Unlock Audit Mode to patch</span>';

    if (!editMode || !canEdit) {
      openDrawer(
        `${explorerCollection} Record`,
        row.id,
        `
          <div class="drawer-toolbar">
            <span class="mono-meta">${esc(explorerCollection)}</span>
            ${statusNote}
          </div>
          <pre class="json-view">${esc(JSON.stringify(row.record, null, 2))}</pre>
        `,
      );
      document.getElementById("togglePatchModeBtn")?.addEventListener("click", () => {
        openExplorerRecordDrawer(row, true);
      });
      return;
    }

    const originalMap = new Map();
    const fieldsHtml = explorerEditableFields
      .map((field) => {
        const currentVal = formatInputValueForField(row.record?.[field.name], field.type);
        originalMap.set(field.name, currentVal);
        const inputId = `pf_${field.name.replace(/[^a-zA-Z0-9_-]/g, "_")}`;
        let control = "";
        if (field.type === "Boolean") {
          const curBool = row.record?.[field.name] === true ? "true" : "false";
          originalMap.set(field.name, curBool);
          control = `
            <select id="${esc(inputId)}" data-field-name="${esc(field.name)}" data-field-type="${esc(field.type)}">
              <option value="true"${curBool === "true" ? " selected" : ""}>true</option>
              <option value="false"${curBool === "false" ? " selected" : ""}>false</option>
            </select>`;
        } else if (Array.isArray(field.enumValues) && field.enumValues.length) {
          control = `
            <select id="${esc(inputId)}" data-field-name="${esc(field.name)}" data-field-type="${esc(field.type)}">
              ${field.enumValues
                .map(
                  (opt) =>
                    `<option value="${esc(opt)}"${String(opt) === currentVal ? " selected" : ""}>${esc(opt)}</option>`,
                )
                .join("")}
            </select>`;
        } else {
          const placeholder = field.type.endsWith("[]")
            ? "Comma-separated values"
            : field.type === "Date"
              ? "ISO timestamp (YYYY-MM-DDTHH:mm:ssZ)"
              : "";
          control = `<input id="${esc(inputId)}" type="${field.type === "Number" ? "number" : "text"}" step="any" data-field-name="${esc(field.name)}" data-field-type="${esc(field.type)}" value="${esc(currentVal)}" placeholder="${esc(placeholder)}" />`;
        }
        return `
          <div class="patch-field-row">
            <label for="${esc(inputId)}">
              <span>${esc(field.name)}</span>
              <span class="patch-field-type">${esc(field.type)}</span>
            </label>
            ${control}
          </div>`;
      })
      .join("");

    openDrawer(
      `Patch ${explorerCollection}`,
      row.id,
      `
        <div class="drawer-toolbar">
          <span class="mono-meta">Only edited fields are sent</span>
          ${statusNote}
        </div>
        <form id="explorerPatchForm" class="drawer-form">
          <div class="field-group">
            <label for="patchReasonInput">Change Note (saved to audit log)</label>
            <input id="patchReasonInput" type="text" maxlength="180" placeholder="Optional reason for edit" />
          </div>
          <div class="patch-field-grid">${fieldsHtml}</div>
          <button id="savePatchBtn" type="submit" class="btn-primary">Save Patch</button>
        </form>
      `,
    );

    document.getElementById("togglePatchModeBtn")?.addEventListener("click", () => {
      openExplorerRecordDrawer(row, false);
    });

    document.getElementById("explorerPatchForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("savePatchBtn");
      const updates = {};
      document.querySelectorAll("#explorerPatchForm [data-field-name]").forEach((el) => {
        const name = el.getAttribute("data-field-name");
        const type = el.getAttribute("data-field-type");
        const nextStr = el.value;
        if (nextStr === originalMap.get(name)) return;
        if (type === "Boolean") updates[name] = nextStr === "true";
        else updates[name] = nextStr;
      });
      if (Object.keys(updates).length === 0) {
        showToast("No fields were changed.", "info");
        return;
      }
      const reason = (document.getElementById("patchReasonInput")?.value || "").trim();
      btn.disabled = true;
      btn.textContent = "Saving…";
      try {
        const res = await apiRequest(
          `/api/explorer/${encodeURIComponent(explorerCollection)}/${encodeURIComponent(row.id)}`,
          { method: "PATCH", body: { updates, reason } },
        );
        row.record = res.record || row.record;
        showToast(
          res.changed
            ? `Patched ${explorerCollection}: ${res.changes.map((c) => c.field).join(", ")} (logged).`
            : "No effective changes.",
          "ok",
        );
        openExplorerRecordDrawer(row, false);
        loadExplorer(explorerPage, false);
        loadedSections.delete("system");
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.textContent = "Save Patch";
      }
    });
  }

  document.getElementById("explorerTable")?.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-exp-idx]");
    if (!trigger) return;
    const idx = Number(trigger.getAttribute("data-exp-idx"));
    const row = dataCache.explorerRows?.[idx];
    if (row) openExplorerRecordDrawer(row, false);
  });

  document.getElementById("auditLogTable")?.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-audit-idx]");
    if (!trigger) return;
    const idx = Number(trigger.getAttribute("data-audit-idx"));
    const entry = dataCache.auditLogs?.[idx];
    if (!entry) return;
    const changesHtml =
      Array.isArray(entry.changes) && entry.changes.length
        ? `
          <div>
            <div class="section-heading" style="margin-bottom:6px">Recorded Field Changes</div>
            <div class="table-frame">
              <table class="data-table">
                <thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead>
                <tbody>
                  ${entry.changes
                    .map(
                      (c) => `
                      <tr>
                        <td class="mono-cell cell-primary">${esc(c.field)}</td>
                        <td class="cell-wrap mono-cell tone-err">${esc(typeof c.before === "object" ? JSON.stringify(c.before) : String(c.before ?? "null"))}</td>
                        <td class="cell-wrap mono-cell tone-ok">${esc(typeof c.after === "object" ? JSON.stringify(c.after) : String(c.after ?? "null"))}</td>
                      </tr>`,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </div>`
        : "";
    openDrawer(
      `Audit: ${entry.event}`,
      `Immutable · ${fmtTime(entry.createdAt)}`,
      `
        <table class="detail-kv">
          <tr><th>Event</th><td class="mono-cell">${esc(entry.event)}</td></tr>
          <tr><th>Actor</th><td class="cell-primary">${esc(entry.actor)}</td></tr>
          <tr><th>Status</th><td>${esc(entry.status)}</td></tr>
          <tr><th>IP</th><td class="mono-cell">${esc(entry.ip)}</td></tr>
          <tr><th>Target</th><td class="mono-cell">${esc(entry.collectionName ? `${entry.collectionName}/${entry.documentId}` : "—")}</td></tr>
        </table>
        <div>
          <div class="section-heading" style="margin-bottom:6px">Summary</div>
          <div class="detail-block">${esc(entry.detail || "—")}</div>
        </div>
        ${changesHtml}
      `,
    );
  });

  // Apply client-side permission visibility (enforced server-side on every endpoint)
  let firstAllowedSection = null;
  document.querySelectorAll(".nav-item[data-section]").forEach((btn) => {
    const sec = btn.getAttribute("data-section");
    const perm = btn.getAttribute("data-perm");
    const allowed = !perm || can(perm);
    btn.hidden = !allowed;
    if (allowed && !firstAllowedSection) firstAllowedSection = sec;
  });
  const auditWrap = document.getElementById("auditControlWrap");
  if (auditWrap && !can("audit_unlock")) auditWrap.hidden = true;
  if (pushActionsBtn && !can("push_send")) {
    const wrap = pushActionsBtn.closest(".action-menu-wrap");
    if (wrap) wrap.hidden = true;
  }

  if (can("audit_unlock")) refreshAuditStatus();
  if (firstAllowedSection) {
    switchSection(firstAllowedSection, true);
  } else {
    showToast("No dashboard sections are assigned to your account.", "err");
  }
})();
