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
    units: "Notification Units",
    users: "Users & Roles",
    feedback: "Feedback & Queue",
    content: "Content & Files",
    "tmt-travel": "TMT & Travel",
    roles: "Roles & Access",
    explorer: "Database Explorer",
    team: "Admin Team",
    coins: "Coins & Pricing",
    system: "System & Security",
    "r2-migration": "Cloudflare R2 Migration",
  };
  const SECTION_PERMS = {
    overview: "overview",
    analytics: "analytics",
    "deep-query": "deep_query",
    interests: "interests",
    push: "push_view",
    units: "push_view",
    users: "users_view",
    feedback: "feedback_view",
    content: "content_view",
    "tmt-travel": "tmt_manage",
    roles: "roles_manage",
    explorer: "explorer_read",
    team: "manage_admins",
    coins: "system_view",
    system: "system_view",
    "r2-migration": "system_view",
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
    units: null,
    feedback: null,
    explorerRows: [],
    team: null,
    auditLogs: [],
  };
  let envVarsCache = [];
  let envVarsLoading = false;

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

  function openDrawer(title, subtitle, bodyHtml, { wide = false } = {}) {
    if (!drawer || !drawerBody) return;
    if (drawerTitle) drawerTitle.textContent = title;
    if (drawerSubtitle) drawerSubtitle.textContent = subtitle || "";
    drawer.classList.toggle("is-wide", Boolean(wide));
    drawerBody.innerHTML = bodyHtml;
    drawer.hidden = false;
    drawer.setAttribute("aria-hidden", "false");
    if (drawerBackdrop) drawerBackdrop.hidden = false;
  }

  function closeDrawer() {
    if (!drawer) return;
    drawer.classList.remove("is-wide");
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
        const counts = `${fmtNum(d.created)} in-app, ${fmtNum(d.pushed)} push delivered`;
        const note = d.reason
          ? `@${res.target}: ${counts} — ${d.reason}`
          : `Sent to @${res.target}: ${counts}.`;
        showToast(note, d.pushed > 0 ? "ok" : (d.pushError ? "err" : "info"));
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

      const diagBanner = document.getElementById("webPushDiagBanner");
      if (diagBanner) {
        const ps = data.pushStatus || {};
        const warnings = Array.isArray(ps.webPushDiagnostics?.warnings)
          ? [...ps.webPushDiagnostics.warnings]
          : [];
        if (Array.isArray(ps.webPushMissingKeys) && ps.webPushMissingKeys.length) {
          warnings.unshift(`Missing Web Push env var(s): ${ps.webPushMissingKeys.join(", ")}`);
        }
        const recentWebErr = (data.logs || []).find((r) => r.webErrorSummary)?.webErrorSummary || "";
        if (warnings.length || recentWebErr) {
          diagBanner.hidden = false;
          diagBanner.className = "group-push-status is-err";
          const parts = [];
          if (warnings.length) parts.push(`Config check: ${warnings.join(" · ")}`);
          if (recentWebErr) parts.push(`Latest Web Push error: ${recentWebErr}`);
          diagBanner.textContent = parts.join(" — ");
        } else {
          diagBanner.hidden = true;
          diagBanner.textContent = "";
        }
      }

      setTableBody(
        "pushDeliveryTable",
        data.logs.length
          ? data.logs
              .map((row) => {
                const errParts = [];
                if (row.webErrorSummary) errParts.push(`Web: ${row.webErrorSummary}`);
                if (row.androidErrorSummary) errParts.push(`Android: ${row.androidErrorSummary}`);
                const errText = errParts.length ? errParts.join(" | ") : (row.errorSummary || "—");
                return `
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
                  <td class="cell-wrap ${row.webErrorSummary ? "tone-err" : "tone-muted"}">${esc(errText)}</td>
                </tr>`;
              })
              .join("")
          : '<tr><td colspan="7" class="empty-cell">No push dispatches logged for this filter yet.</td></tr>',
      );
      loadedSections.add("push");
    } catch (err) {
      setTableBody("pushDeliveryTable", `<tr><td colspan="7" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  /* ---------- Dynamic Notification Units ---------- */
  const DAY_SHORT_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function safeBannerSrc(raw) {
    const s = String(raw || "").trim();
    if (!s) return "/Assets/media/MMUNlogo_production.png";
    if ((s.startsWith("/") && !s.startsWith("//")) || /^https:\/\/[^\s]+$/i.test(s)) {
      return s;
    }
    return "/Assets/media/MMUNlogo_production.png";
  }

  function formatUnitScheduleSummary(u) {
    const days = Array.isArray(u.activeDays) ? u.activeDays : [0, 1, 2, 3, 4, 5, 6];
    const dayTag =
      days.length === 7
        ? "Daily"
        : days.map((d) => DAY_SHORT_LABELS[d] || "").filter(Boolean).join(",");
    if (u.scheduleMode === "interval") {
      return `${dayTag} · Every ${u.intervalHours || 6}h (${String(u.activeStartHourEat ?? 8).padStart(2, "0")}:00–${String(u.activeEndHourEat ?? 21).padStart(2, "0")}:00 EAT)`;
    }
    const times = Array.isArray(u.dailyTimesEat) && u.dailyTimesEat.length ? u.dailyTimesEat.join(", ") : "12:00";
    return `${dayTag} @ ${times} EAT`;
  }

  function formatAudienceSummary(ta = {}) {
    const tags = [];
    if (ta.roles?.length) tags.push(`Roles: ${ta.roles.join(", ")}`);
    if (ta.years?.length) tags.push(`Years: ${ta.years.join(", ")}`);
    if (ta.courses?.length) tags.push(`Courses: ${ta.courses.join(", ")}`);
    if (ta.institutions?.length) tags.push(`Inst: ${ta.institutions.join(", ")}`);
    if (ta.genders?.length) tags.push(`Gender: ${ta.genders.join(", ")}`);
    if (ta.usernames?.length) tags.push(`Users: ${ta.usernames.length}`);
    if (Number(ta.inactiveHoursMin) > 0) tags.push(`Inactive ≥ ${ta.inactiveHoursMin}h`);
    return tags.length ? tags.join(" · ") : "All active users";
  }

  function renderUnitsTable() {
    const payload = dataCache.units;
    if (!payload) return;
    const allUnits = payload.units || [];
    const q = (document.getElementById("unitSearchInput")?.value || "").trim().toLowerCase();
    const statusFilter = document.getElementById("unitStatusFilter")?.value || "all";

    const filtered = allUnits.filter((u) => {
      if (statusFilter === "enabled" && !u.enabled) return false;
      if (statusFilter === "paused" && u.enabled) return false;
      if (!q) return true;
      const hay = [
        u.name,
        u.slug,
        u.unitKey,
        u.redirectUrl,
        u.description,
        ...(u.variants || []).map((v) => `${v.title} ${v.body}`),
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });

    const activeCount = allUnits.filter((u) => u.enabled).length;
    const pausedCount = allUnits.length - activeCount;
    const totalVariants = allUnits.reduce((sum, u) => sum + (u.variants?.length || 0), 0);
    const earliestWake = allUnits
      .filter((u) => u.enabled && u.nextRunAt)
      .map((u) => new Date(u.nextRunAt).getTime())
      .filter((t) => Number.isFinite(t))
      .sort((a, b) => a - b)[0];

    const setStat = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };
    setStat("unitsActiveStat", fmtNum(activeCount));
    setStat("unitsPausedStat", fmtNum(pausedCount));
    setStat("unitsVariantsStat", fmtNum(totalVariants));
    setStat("unitsNextWakeStat", earliestWake ? fmtTime(new Date(earliestWake).toISOString()) : "Idle");

    const heading = document.getElementById("unitsCountHeading");
    if (heading) heading.textContent = `Dynamic Notification Units (${fmtNum(allUnits.length)})`;

    const canEdit = can("push_send");
    setTableBody(
      "unitsDirectoryTable",
      filtered.length
        ? filtered
            .map((u) => {
              const idx = allUnits.indexOf(u);
              const thumb = safeBannerSrc(u.bannerImage);
              const statusBadge = u.enabled
                ? '<span class="tone-ok">Active</span>'
                : '<span class="tone-muted">Paused</span>';
              const nextWake = u.enabled && u.nextRunAt ? fmtTime(u.nextRunAt) : "Paused";
              const lastStat = u.lastRunAt
                ? `${fmtTime(u.lastRunAt)}<div class="cell-sub">${esc(u.lastRunStatus || `${fmtNum(u.totalPushed)} total push`)}</div>`
                : '<span class="tone-muted">Never run</span>';
              const variantSub =
                u.lastVariantIndex >= 0
                  ? `Last sent #${u.lastVariantIndex + 1}`
                  : "Fresh rotation";
              return `
                <tr>
                  <td>
                    <div class="unit-row-head">
                      <img class="unit-banner-thumb" src="${esc(thumb)}" alt="" loading="lazy" />
                      <div>
                        <div class="cell-primary">${esc(u.name)} ${statusBadge}</div>
                        <div class="cell-sub mono-cell">${esc(u.unitKey)} → ${esc(u.redirectUrl)}</div>
                      </div>
                    </div>
                  </td>
                  <td class="cell-wrap">
                    <div>${esc(formatUnitScheduleSummary(u))}</div>
                    <div class="cell-sub mono-cell">Next: ${esc(nextWake)} · Cooldown ${fmtNum(u.cooldownHours)}h</div>
                  </td>
                  <td class="cell-wrap">${esc(formatAudienceSummary(u.targetAudience))}</td>
                  <td>
                    <div class="cell-primary">${fmtNum(u.variants?.length || 0)} versions</div>
                    <div class="cell-sub">${esc(variantSub)}</div>
                  </td>
                  <td class="cell-wrap">${lastStat}</td>
                  <td class="num">
                    <div class="unit-row-actions">
                      <button type="button" class="btn-ghost" data-unit-variants="${idx}">Templates</button>
                      <button type="button" class="btn-secondary" data-unit-edit="${idx}">${canEdit ? "Edit" : "View"}</button>
                      ${
                        canEdit
                          ? `
                        <button type="button" class="btn-secondary" data-unit-send="${idx}">Send</button>
                        <button type="button" class="btn-ghost" data-unit-toggle="${idx}">${u.enabled ? "Pause" : "Resume"}</button>
                        <button type="button" class="btn-danger-ghost" data-unit-delete="${idx}" data-armed="0">Delete</button>`
                          : ""
                      }
                    </div>
                  </td>
                </tr>`;
            })
            .join("")
        : '<tr><td colspan="6" class="empty-cell">No notification units match this filter. Click "+ New Unit" to create one.</td></tr>',
    );
  }

  async function loadUnits() {
    try {
      const data = await apiRequest("/api/push/units");
      dataCache.units = data;
      renderUnitsTable();
      loadedSections.add("units");
    } catch (err) {
      setTableBody("unitsDirectoryTable", `<tr><td colspan="6" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
    loadAiTemplatePools();
  }

  /* ---------- Saved AI Notification Templates (Next Cycle) ---------- */
  function openUnitVariantsDrawer(unit) {
    if (!unit) return;
    const variants = Array.isArray(unit.variants) ? unit.variants : [];
    const lastIdx = Number.isInteger(unit.lastVariantIndex) ? unit.lastVariantIndex : -1;
    const nextRun = unit.enabled && unit.nextRunAt ? fmtTime(unit.nextRunAt) : "Paused";
    openDrawer(
      `Saved Templates: ${unit.name}`,
      `${variants.length} saved variants · Next scheduled wake: ${nextRun}`,
      variants.length
        ? `<div class="ai-tpl-list">${variants
            .map(
              (v, i) => `
          <div class="ai-tpl-card ${i === lastIdx ? "is-last-sent" : ""}">
            <div class="ai-tpl-card-head">
              <span class="mono-meta">#${i + 1}</span>
              ${i === lastIdx ? '<span class="tone-ok ai-tpl-badge">Last sent</span>' : '<span class="tone-muted ai-tpl-badge">Queued</span>'}
            </div>
            <div class="cell-primary">${esc(v.title || "")}</div>
            <div class="cell-sub">${esc(v.body || "")}</div>
          </div>`,
            )
            .join("")}</div>`
        : '<div class="empty-cell">No saved templates in this unit yet.</div>',
    );
  }

  function openAiPoolTemplatesDrawer(pool) {
    if (!pool) return;
    const list = Array.isArray(pool.templates) && pool.templates.length
      ? pool.templates
      : Array.isArray(pool.sampleTemplates)
        ? pool.sampleTemplates
        : [];
    const cursorIdx = Number(pool.cursorIndex || 0);
    const expiryLabel = pool.expiresAt ? fmtTime(pool.expiresAt) : "Not cached in DB yet";
    openDrawer(
      `AI Pool: ${pool.label || pool.category}`,
      `${list.length} templates · Provider: ${pool.provider} (${pool.model || "—"}) · Expires: ${expiryLabel}`,
      `
        <div class="ai-tpl-meta-row mono-meta">
          Allowed markers: ${esc((pool.allowedMarkers || []).join(", ") || "None")}
        </div>
        ${pool.lastError ? `<div class="inline-notice is-warn">${esc(pool.lastError)}</div>` : ""}
        <div class="ai-tpl-list">
          ${list
            .map(
              (tpl, i) => `
            <div class="ai-tpl-card ${i === cursorIdx ? "is-next-up" : ""}">
              <div class="ai-tpl-card-head">
                <span class="mono-meta">#${i + 1}</span>
                ${i === cursorIdx ? '<span class="tone-ok ai-tpl-badge">Next cursor</span>' : '<span class="tone-muted ai-tpl-badge">Ready</span>'}
              </div>
              <div class="cell-primary">${esc(tpl.title || "")}</div>
              <div class="cell-sub">${esc(tpl.body || "")}</div>
            </div>`,
            )
            .join("") || '<div class="empty-cell">No templates saved yet.</div>'}
        </div>
      `,
    );
  }

  function renderAiTemplatePools() {
    const status = dataCache.aiNotifStatus;
    const pools = dataCache.aiNotifPools || [];
    const setStat = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const providers = status?.providers || {};
    const cfLabel = providers.cloudflare?.configured ? "CF✓" : "CF—";
    const groqLabel = providers.groq?.configured ? "Groq✓" : "Groq—";
    setStat("aiPoolsProvidersStat", `${cfLabel} · ${groqLabel} · Fallback✓`);
    setStat(
      "aiPoolsPromptSourceStat",
      providers.systemPromptSource === "env" ? "ENV override" : "Built-in default",
    );
    const ttlHrs = status?.ttlHours || 168;
    const scanMins = status?.scheduler?.scanIntervalMinutes || 15;
    setStat("aiPoolsTtlStat", `TTL ${ttlHrs}h · Scan ${scanMins}m`);
    const sc = status?.startupConfig || {};
    setStat(
      "aiPoolsStartupStat",
      `AI:${sc.aiStartupRun ? "ON" : "OFF"} · Units:${sc.aiStartupSendUnits ? "ON" : "OFF"} · Cap:${sc.globalPushCooldownHours ?? 1}h`,
    );

    const metaEl = document.getElementById("aiPoolsMeta");
    if (metaEl) {
      const cached = status?.poolsSummary?.cachedInDb ?? 0;
      const total = status?.poolsSummary?.totalCategories ?? pools.length;
      const totalTpls = status?.poolsSummary?.totalTemplates ?? 0;
      const sent24h = status?.dispatchedLast24h ?? 0;
      metaEl.textContent = `${cached}/${total} categories cached in DB · ${totalTpls} saved templates ready · ${sent24h} smart reminders dispatched (24h)`;
    }

    const promptWrap = document.getElementById("aiPoolsPromptPreview");
    const promptText = document.getElementById("aiPoolsPromptText");
    if (promptWrap && promptText && providers.systemPromptPreview) {
      promptWrap.hidden = false;
      promptText.textContent = providers.systemPromptPreview;
    }

    const canEdit = can("push_send");
    setTableBody(
      "aiTemplatePoolsTable",
      pools.length
        ? pools
            .map((p, idx) => {
              const provClass =
                p.provider === "cloudflare" || p.provider === "groq" ? "tone-ok" : "tone-muted";
              const count = Number(p.templateCount || p.templates?.length || 0);
              const nextCycleText = p.expiresAt
                ? `${fmtTime(p.expiresAt)}${typeof p.nextCycleInHours === "number" ? `<div class="cell-sub mono-cell">${p.nextCycleInHours > 0 ? `in ${p.nextCycleInHours}h` : "due now"}</div>` : ""}`
                : '<span class="tone-muted">Not cached yet</span>';
              const statusHtml = p.lastError
                ? `<span class="tone-warn" title="${esc(p.lastError)}">Note: ${esc(p.lastError.slice(0, 48))}</span>`
                : p.cachedInDb
                  ? '<span class="tone-ok">Cached &amp; ready</span>'
                  : '<span class="tone-muted">Built-in fallback</span>';
              return `
                <tr>
                  <td class="cell-wrap">
                    <div class="cell-primary">${esc(p.label || p.category)}</div>
                    <div class="cell-sub mono-cell">${esc(p.category)} · ${esc((p.allowedMarkers || []).join(" "))}</div>
                  </td>
                  <td class="cell-wrap">
                    <div class="cell-primary ${provClass}">${esc(p.provider || "fallback")}</div>
                    <div class="cell-sub mono-cell">${esc(p.model || "—")}</div>
                  </td>
                  <td>
                    <div class="cell-primary">${fmtNum(count)} templates</div>
                    <div class="cell-sub mono-cell">Cursor #${Number(p.cursorIndex || 0) + 1}</div>
                  </td>
                  <td class="cell-wrap">${nextCycleText}</td>
                  <td class="cell-wrap">${statusHtml}</td>
                  <td class="num">
                    <div class="unit-row-actions">
                      <button type="button" class="btn-secondary" data-pool-view="${idx}">View All</button>
                      <button type="button" class="btn-ghost" data-pool-preview="${idx}">Preview</button>
                      ${
                        canEdit
                          ? `<button type="button" class="btn-secondary" data-pool-refresh="${esc(p.category)}">Refresh</button>`
                          : ""
                      }
                    </div>
                  </td>
                </tr>`;
            })
            .join("")
        : '<tr><td colspan="6" class="empty-cell">No saved AI template pools found.</td></tr>',
    );
  }

  async function loadAiTemplatePools() {
    if (!document.getElementById("aiTemplatePoolsTable")) return;
    try {
      const [statusRes, poolsRes] = await Promise.all([
        apiRequest("/api/ai-notifications/status"),
        apiRequest("/api/ai-notifications/pools"),
      ]);
      dataCache.aiNotifStatus = statusRes;
      dataCache.aiNotifPools = poolsRes?.pools || [];
      renderAiTemplatePools();
    } catch (err) {
      setTableBody(
        "aiTemplatePoolsTable",
        `<tr><td colspan="6" class="empty-cell">${esc(err?.message || "Failed to load AI pools.")}</td></tr>`,
      );
    }
  }

  function openUnitDispatchDrawer(unit) {
    if (!can("push_send") || !unit) return;
    const variants = Array.isArray(unit.variants) ? unit.variants : [];
    openDrawer(
      `Dispatch: ${unit.name}`,
      `Send immediately to targeted cohort or test a single user`,
      `
        <form id="unitDispatchForm" class="drawer-form">
          <div class="field-group">
            <label for="udTestUsername">Test Username (optional — leave blank to send to full unit cohort)</label>
            <input id="udTestUsername" type="text" maxlength="64" placeholder="e.g. your own username for safe preview" />
          </div>
          <div class="field-group">
            <label for="udVariantSelect">Message Variant</label>
            <select id="udVariantSelect" class="control-select">
              <option value="-1">Auto-rotate (next unseen variant)</option>
              ${variants
                .map((v, i) => `<option value="${i}">#${i + 1}: ${esc((v.title || "").slice(0, 75))}</option>`)
                .join("")}
            </select>
          </div>
          <label class="perm-check-item">
            <input id="udIgnoreQuiet" type="checkbox" checked />
            <span>Bypass EAT quiet hours (10 PM – 6:30 AM) for this manual send</span>
          </label>
          <label class="perm-check-item">
            <input id="udRespectCooldown" type="checkbox" />
            <span>Skip users who already received a marketing push recently</span>
          </label>
          <div class="cohort-box">
            <div class="cohort-box-title">Unit Cohort Summary</div>
            <div class="cell-sub">${esc(formatAudienceSummary(unit.targetAudience))}</div>
            <div class="cell-sub mono-cell">Redirect: ${esc(unit.redirectUrl)} · Banner: ${esc(unit.bannerImage)}</div>
          </div>
          <button id="udSubmitBtn" type="submit" class="btn-primary">Dispatch Now</button>
        </form>
      `,
    );

    document.getElementById("unitDispatchForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = document.getElementById("udSubmitBtn");
      const testUsername = (document.getElementById("udTestUsername")?.value || "").trim();
      const rawIdx = Number(document.getElementById("udVariantSelect")?.value ?? -1);
      const ignoreQuietHours = Boolean(document.getElementById("udIgnoreQuiet")?.checked);
      const respectUserCooldown = Boolean(document.getElementById("udRespectCooldown")?.checked);

      btn.disabled = true;
      btn.textContent = "Dispatching…";
      try {
        const res = await apiRequest(`/api/push/units/${encodeURIComponent(unit.id)}/dispatch`, {
          method: "POST",
          body: {
            testUsername,
            variantIndex: rawIdx >= 0 ? rawIdx : null,
            ignoreQuietHours,
            respectUserCooldown,
          },
        });
        const r = res.result || {};
        closeDrawer();
        const unitReason = r.pushReason || r.pushError || "";
        showToast(
          r.skipped
            ? `Skipped: ${r.reason}`
            : `Sent "${unit.name}" (#${(r.variantIndex ?? 0) + 1}): ${fmtNum(r.totalSent)}/${fmtNum(r.totalEligible)} push · ${fmtNum(r.created)} in-app${unitReason ? ` — ${unitReason}` : ""}`,
          r.skipped || (r.totalSent === 0 && r.pushError) ? "err" : (r.totalSent > 0 ? "ok" : "info"),
        );
        loadUnits();
        loadedSections.delete("push");
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.textContent = "Dispatch Now";
      }
    });
  }

  function openUnitEditorDrawer(existing = null) {
    const canEdit = can("push_send");
    const isEdit = Boolean(existing);
    const opts = dataCache.units?.options || {
      roles: ["Student", "Class Rep", "Lecturer", "Official", "President", "Admin", "Founder"],
      years: ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year", "6th Year"],
      courses: [],
      institutions: [],
      genders: ["Female", "Male"],
      unitKeys: ["tmt", "sit", "arenas", "posts", "reels", "files", "jobs", "mabs", "chats", "topics", "custom"],
      contextTypes: ["none", "tmt_dinner", "tmt_sit", "arena_spotlight", "posts_or_reels", "study_files", "jobs_mabs", "topics_prompt"],
      noticChannels: ["notics", "arenas", "posts", "nounces", "messages"],
    };
    const presets = dataCache.units?.bannerPresets || [];

    const unit = existing
      ? JSON.parse(JSON.stringify(existing))
      : {
          name: "",
          description: "",
          unitKey: "custom",
          contextType: "none",
          enabled: true,
          bannerImage: "/Assets/media/MMUNlogo_production.png",
          redirectUrl: "/notics",
          alsoSaveInAppNotic: true,
          noticGroup: "activity",
          noticChannel: "notics",
          kindLabel: "Campus Update",
          catchyTag: "UPDATE:",
          ctaLabel: "Open",
          isHeadsUp: true,
          bypassQuietHours: false,
          scheduleMode: "daily_times",
          dailyTimesEat: ["18:00"],
          intervalHours: 6,
          activeStartHourEat: 8,
          activeEndHourEat: 21,
          activeDays: [0, 1, 2, 3, 4, 5, 6],
          cooldownHours: 10,
          skipActiveMinutes: 15,
          targetAudience: {
            roles: [],
            years: [],
            courses: [],
            institutions: [],
            genders: [],
            usernames: [],
            inactiveHoursMin: 0,
          },
          variants: [{ title: "", body: "", bannerImage: "" }],
        };

    const stateCourses = [...(unit.targetAudience?.courses || [])];
    const stateInstitutions = [...(unit.targetAudience?.institutions || [])];
    const stateVariants = (Array.isArray(unit.variants) && unit.variants.length
      ? unit.variants
      : [{ title: "", body: "", bannerImage: "" }]
    ).map((v) => ({ ...v }));

    const roleSet = new Set((unit.targetAudience?.roles || []).map((v) => v.toLowerCase()));
    const yearSet = new Set((unit.targetAudience?.years || []).map((v) => v.toLowerCase()));
    const genderSet = new Set((unit.targetAudience?.genders || []).map((v) => v.toLowerCase()));
    const daySet = new Set(Array.isArray(unit.activeDays) ? unit.activeDays : [0, 1, 2, 3, 4, 5, 6]);
    const roAttr = canEdit ? "" : " disabled";

    openDrawer(
      isEdit ? `Edit Unit: ${unit.name}` : "Create Notification Unit Profile",
      isEdit ? `${unit.slug} · ${stateVariants.length} variants` : "Configure banner, cadence, cohort & 20+ variants",
      `
        <form id="unitProfileForm" class="drawer-form" autocomplete="off">
          <div class="unit-editor-section">
            <div class="cohort-box-title">1. Unit Profile &amp; Destination</div>
            <div class="unit-editor-grid">
              <div class="field-group">
                <label for="ueName">Unit Profile Name</label>
                <input id="ueName" type="text" required minlength="2" maxlength="100" value="${esc(unit.name)}" placeholder="e.g. TMT Evening Dinner"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueRedirect">Target Page Path</label>
                <input id="ueRedirect" type="text" required maxlength="240" value="${esc(unit.redirectUrl)}" placeholder="/tmt?mode=tmt"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueUnitKey">Module Key</label>
                <select id="ueUnitKey" class="control-select"${roAttr}>
                  ${opts.unitKeys.map((k) => `<option value="${esc(k)}"${k === unit.unitKey ? " selected" : ""}>${esc(k.toUpperCase())}</option>`).join("")}
                </select>
              </div>
              <div class="field-group">
                <label for="ueContext">Smart Exclusion Context</label>
                <select id="ueContext" class="control-select"${roAttr}>
                  ${opts.contextTypes.map((c) => `<option value="${esc(c)}"${c === unit.contextType ? " selected" : ""}>${esc(c)}</option>`).join("")}
                </select>
              </div>
            </div>
            <div class="field-group">
              <label for="ueDescription">Internal Description</label>
              <input id="ueDescription" type="text" maxlength="260" value="${esc(unit.description)}" placeholder="Notes for ops team"${roAttr} />
            </div>
            <div class="unit-editor-grid">
              <div class="field-group">
                <label for="ueNoticChannel">Notics Channel</label>
                <select id="ueNoticChannel" class="control-select"${roAttr}>
                  ${opts.noticChannels.map((c) => `<option value="${esc(c)}"${c === unit.noticChannel ? " selected" : ""}>${esc(c)}</option>`).join("")}
                </select>
              </div>
              <div class="field-group">
                <label for="ueCtaLabel">Button CTA Label</label>
                <input id="ueCtaLabel" type="text" maxlength="40" value="${esc(unit.ctaLabel || "Open")}"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueKindLabel">Badge Label</label>
                <input id="ueKindLabel" type="text" maxlength="60" value="${esc(unit.kindLabel || "Campus Update")}"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueCatchyTag">Tag Prefix</label>
                <input id="ueCatchyTag" type="text" maxlength="32" value="${esc(unit.catchyTag || "UPDATE:")}"${roAttr} />
              </div>
            </div>
            <div class="cohort-check-row">
              <label class="perm-check-item"><input id="ueEnabled" type="checkbox"${unit.enabled ? " checked" : ""}${roAttr} /> <span>Enabled (active schedule)</span></label>
              <label class="perm-check-item"><input id="ueSaveInApp" type="checkbox"${unit.alsoSaveInAppNotic ? " checked" : ""}${roAttr} /> <span>Also save in In-App Notics</span></label>
              <label class="perm-check-item"><input id="ueHeadsUp" type="checkbox"${unit.isHeadsUp ? " checked" : ""}${roAttr} /> <span>High-priority heads-up push</span></label>
              <label class="perm-check-item"><input id="ueBypassQuiet" type="checkbox"${unit.bypassQuietHours ? " checked" : ""}${roAttr} /> <span>Allow during quiet hours</span></label>
            </div>
          </div>

          <div class="unit-editor-section">
            <div class="cohort-box-title">2. Image Burner (Rich Push Banner)</div>
            <div class="unit-banner-preview-wrap">
              <img id="ueBannerPreview" class="unit-banner-preview" src="${esc(safeBannerSrc(unit.bannerImage))}" alt="Banner preview" />
              <div class="unit-banner-controls">
                <div class="field-group">
                  <label for="ueBannerUrl">Banner Image URL or Path</label>
                  <input id="ueBannerUrl" type="text" maxlength="1000" value="${esc(unit.bannerImage)}" placeholder="/Assets/media/..."${roAttr} />
                </div>
                <div class="unit-editor-grid">
                  <div class="field-group">
                    <label for="ueBannerPreset">Choose Existing App Image</label>
                    <select id="ueBannerPreset" class="control-select"${roAttr}>
                      <option value="">Select preset…</option>
                      ${presets.map((p) => `<option value="${esc(p.url)}"${p.url === unit.bannerImage ? " selected" : ""}>${esc(p.label)}</option>`).join("")}
                    </select>
                  </div>
                  <div class="field-group">
                    <label for="ueBannerUpload">Upload New Banner (≤5MB)</label>
                    <input id="ueBannerUpload" type="file" accept="image/png,image/jpeg,image/webp,image/gif"${roAttr} />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="unit-editor-section">
            <div class="cohort-box-title">3. Target Durations &amp; Cadence (Africa/Nairobi EAT)</div>
            <div class="unit-editor-grid">
              <div class="field-group">
                <label for="ueScheduleMode">Schedule Mode</label>
                <select id="ueScheduleMode" class="control-select"${roAttr}>
                  <option value="daily_times"${unit.scheduleMode !== "interval" ? " selected" : ""}>Exact Daily Times (EAT)</option>
                  <option value="interval"${unit.scheduleMode === "interval" ? " selected" : ""}>Repeating Hour Interval</option>
                </select>
              </div>
              <div class="field-group" id="ueDailyTimesWrap">
                <label for="ueDailyTimes">Daily Times (24h HH:MM, comma-separated)</label>
                <input id="ueDailyTimes" type="text" value="${esc((unit.dailyTimesEat || ["12:00"]).join(", "))}" placeholder="14:30, 19:30"${roAttr} />
              </div>
              <div class="field-group" id="ueIntervalWrap">
                <label for="ueIntervalHours">Interval (Every N Hours)</label>
                <input id="ueIntervalHours" type="number" min="1" max="168" value="${esc(unit.intervalHours || 6)}"${roAttr} />
              </div>
              <div class="field-group" id="ueWindowStartWrap">
                <label for="ueStartHour">Active Start Hour (0–23 EAT)</label>
                <input id="ueStartHour" type="number" min="0" max="23" value="${esc(unit.activeStartHourEat ?? 8)}"${roAttr} />
              </div>
              <div class="field-group" id="ueWindowEndWrap">
                <label for="ueEndHour">Active End Hour (0–23 EAT)</label>
                <input id="ueEndHour" type="number" min="0" max="23" value="${esc(unit.activeEndHourEat ?? 21)}"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueCooldownHours">Per-User Cooldown (Hours)</label>
                <input id="ueCooldownHours" type="number" min="0" max="168" value="${esc(unit.cooldownHours ?? 10)}"${roAttr} />
              </div>
              <div class="field-group">
                <label for="ueSkipActiveMins">Skip If Online Recently (Mins)</label>
                <input id="ueSkipActiveMins" type="number" min="0" max="1440" value="${esc(unit.skipActiveMinutes ?? 15)}"${roAttr} />
              </div>
            </div>
            <div class="field-group">
              <label>Active Days</label>
              <div class="weekday-pills">
                ${DAY_SHORT_LABELS.map(
                  (lbl, d) => `
                  <label class="weekday-pill">
                    <input type="checkbox" name="ueDay" value="${d}"${daySet.has(d) ? " checked" : ""}${roAttr} />
                    <span>${lbl}</span>
                  </label>`,
                ).join("")}
              </div>
            </div>
          </div>

          <div class="unit-editor-section">
            <div class="cohort-box-title">4. Target User Group (Leave empty to target all users)</div>
            <div class="cohort-picker-grid">
              <div class="cohort-box">
                <div class="cohort-box-title">User Roles / Categories</div>
                <div class="cohort-check-row">
                  ${opts.roles
                    .map(
                      (r) => `
                      <label class="perm-check-item">
                        <input type="checkbox" name="ueRole" value="${esc(r)}"${roleSet.has(r.toLowerCase()) ? " checked" : ""}${roAttr} />
                        <span>${esc(r)}</span>
                      </label>`,
                    )
                    .join("")}
                </div>
              </div>

              <div class="cohort-box">
                <div class="cohort-box-title">Academic Years (Matches "4", "4th Year", "Fourth Year", etc.)</div>
                <div class="cohort-check-row">
                  ${opts.years
                    .map(
                      (y) => `
                      <label class="perm-check-item">
                        <input type="checkbox" name="ueYear" value="${esc(y)}"${yearSet.has(y.toLowerCase()) ? " checked" : ""}${roAttr} />
                        <span>${esc(y)}</span>
                      </label>`,
                    )
                    .join("")}
                </div>
              </div>

              <div class="cohort-box">
                <div class="cohort-box-title">Specific Courses / Programmes</div>
                <div class="cohort-input-row">
                  <input id="ueCourseInput" type="search" class="control-input" list="ueCoursesDatalist" placeholder="Type course e.g. Computer Science"${roAttr} />
                  <datalist id="ueCoursesDatalist">${opts.courses.map((c) => `<option value="${esc(c)}"></option>`).join("")}</datalist>
                  ${canEdit ? '<button id="ueAddCourseBtn" type="button" class="btn-secondary">Add</button>' : ""}
                </div>
                <div id="ueCourseChips" class="cohort-chips"></div>
              </div>

              <div class="cohort-box">
                <div class="cohort-box-title">Specific Institutions</div>
                <div class="cohort-input-row">
                  <input id="ueInstInput" type="search" class="control-input" list="ueInstDatalist" placeholder="Type institution name"${roAttr} />
                  <datalist id="ueInstDatalist">${opts.institutions.map((i) => `<option value="${esc(i)}"></option>`).join("")}</datalist>
                  ${canEdit ? '<button id="ueAddInstBtn" type="button" class="btn-secondary">Add</button>' : ""}
                </div>
                <div id="ueInstChips" class="cohort-chips"></div>
              </div>

              <div class="unit-editor-grid">
                <div class="cohort-box">
                  <div class="cohort-box-title">Gender Filter</div>
                  <div class="cohort-check-row">
                    ${opts.genders
                      .map(
                        (g) => `
                        <label class="perm-check-item">
                          <input type="checkbox" name="ueGender" value="${esc(g)}"${genderSet.has(g.toLowerCase()) ? " checked" : ""}${roAttr} />
                          <span>${esc(g)}</span>
                        </label>`,
                      )
                      .join("")}
                  </div>
                </div>
                <div class="cohort-box">
                  <div class="field-group">
                    <label for="ueInactiveHours">Inactive At Least (Hours)</label>
                    <input id="ueInactiveHours" type="number" min="0" max="720" value="${esc(unit.targetAudience?.inactiveHoursMin || 0)}"${roAttr} />
                  </div>
                </div>
              </div>

              <div class="field-group">
                <label for="ueUsernames">Only Specific Usernames (optional, comma-separated)</label>
                <input id="ueUsernames" type="text" value="${esc((unit.targetAudience?.usernames || []).join(", "))}" placeholder="Leave empty for cohort rules above"${roAttr} />
              </div>

              <div class="cohort-reach-bar">
                <span id="ueReachText" class="mono-meta">Click Check Reach to preview matching users</span>
                <button id="ueCheckReachBtn" type="button" class="btn-secondary">Check Reach</button>
              </div>
            </div>
          </div>

          <div class="unit-editor-section">
            <div class="drawer-toolbar">
              <div class="cohort-box-title">5. Rotating Message Versions (<span id="ueVariantCount">${stateVariants.length}</span>)</div>
              ${canEdit ? '<button id="ueAddVariantBtn" type="button" class="btn-secondary">+ Add Variant</button>' : ""}
            </div>
            <div class="cell-sub">Supports optional placeholders like {firstName}, {course}, {year}. Scheduler prevents repeating recent versions.</div>
            <div id="ueVariantList" class="variant-list"></div>
          </div>

          ${
            canEdit
              ? `
            <div class="drawer-toolbar">
              <button id="ueSaveBtn" type="submit" class="btn-primary">${isEdit ? "Save Unit Changes" : "Create Unit Profile"}</button>
              ${isEdit ? '<button id="ueDeleteInDrawerBtn" type="button" class="btn-danger-ghost" data-armed="0">Delete Unit</button>' : ""}
            </div>`
              : ""
          }
        </form>
      `,
      { wide: true },
    );

    const scheduleModeSel = document.getElementById("ueScheduleMode");
    const syncScheduleFields = () => {
      const isInterval = scheduleModeSel?.value === "interval";
      const dWrap = document.getElementById("ueDailyTimesWrap");
      const iWrap = document.getElementById("ueIntervalWrap");
      const sWrap = document.getElementById("ueWindowStartWrap");
      const eWrap = document.getElementById("ueWindowEndWrap");
      if (dWrap) dWrap.hidden = isInterval;
      if (iWrap) iWrap.hidden = !isInterval;
      if (sWrap) sWrap.hidden = !isInterval;
      if (eWrap) eWrap.hidden = !isInterval;
    };
    syncScheduleFields();
    scheduleModeSel?.addEventListener("change", syncScheduleFields);

    const bannerUrlInput = document.getElementById("ueBannerUrl");
    const bannerPreviewImg = document.getElementById("ueBannerPreview");
    const bannerPresetSel = document.getElementById("ueBannerPreset");
    const updateBannerPreview = (url) => {
      if (bannerPreviewImg) bannerPreviewImg.src = safeBannerSrc(url);
    };
    bannerUrlInput?.addEventListener("input", () => updateBannerPreview(bannerUrlInput.value));
    bannerPresetSel?.addEventListener("change", () => {
      if (!bannerPresetSel.value || !bannerUrlInput) return;
      bannerUrlInput.value = bannerPresetSel.value;
      updateBannerPreview(bannerPresetSel.value);
    });

    document.getElementById("ueBannerUpload")?.addEventListener("change", async (e) => {
      const file = e.target?.files?.[0];
      if (!file || !canEdit) return;
      const fd = new FormData();
      fd.append("banner", file);
      showToast("Uploading banner image…", "info");
      try {
        const resp = await fetch(`${basePath}/api/push/upload-banner`, {
          method: "POST",
          headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" },
          body: fd,
          credentials: "same-origin",
        });
        const data = await resp.json().catch(() => ({ ok: false, error: "Upload failed." }));
        if (!resp.ok || !data.ok || !data.url) {
          throw new Error(data.error || "Banner upload failed.");
        }
        if (bannerUrlInput) bannerUrlInput.value = data.url;
        updateBannerPreview(data.url);
        showToast("Banner image uploaded.", "ok");
      } catch (err) {
        showToast(err.message, "err");
      } finally {
        e.target.value = "";
      }
    });

    const renderChips = (containerId, list, attrName) => {
      const el = document.getElementById(containerId);
      if (!el) return;
      el.innerHTML = list.length
        ? list
            .map(
              (val, idx) => `
              <span class="cohort-chip">
                <span>${esc(val)}</span>
                ${canEdit ? `<button type="button" data-${attrName}="${idx}" aria-label="Remove ${esc(val)}">×</button>` : ""}
              </span>`,
            )
            .join("")
        : '<span class="mono-meta">Any</span>';
    };

    const refreshChips = () => {
      renderChips("ueCourseChips", stateCourses, "rm-course");
      renderChips("ueInstChips", stateInstitutions, "rm-inst");
    };
    refreshChips();

    const addCourse = () => {
      const inp = document.getElementById("ueCourseInput");
      const val = (inp?.value || "").trim();
      if (!val) return;
      if (!stateCourses.some((x) => x.toLowerCase() === val.toLowerCase())) {
        stateCourses.push(val);
        refreshChips();
      }
      if (inp) inp.value = "";
    };
    const addInst = () => {
      const inp = document.getElementById("ueInstInput");
      const val = (inp?.value || "").trim();
      if (!val) return;
      if (!stateInstitutions.some((x) => x.toLowerCase() === val.toLowerCase())) {
        stateInstitutions.push(val);
        refreshChips();
      }
      if (inp) inp.value = "";
    };
    document.getElementById("ueAddCourseBtn")?.addEventListener("click", addCourse);
    document.getElementById("ueCourseInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addCourse();
      }
    });
    document.getElementById("ueAddInstBtn")?.addEventListener("click", addInst);
    document.getElementById("ueInstInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        addInst();
      }
    });
    document.getElementById("ueCourseChips")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rm-course]");
      if (!btn || !canEdit) return;
      stateCourses.splice(Number(btn.getAttribute("data-rm-course")), 1);
      refreshChips();
    });
    document.getElementById("ueInstChips")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-rm-inst]");
      if (!btn || !canEdit) return;
      stateInstitutions.splice(Number(btn.getAttribute("data-rm-inst")), 1);
      refreshChips();
    });

    const collectTargetAudience = () => {
      const checked = (name) =>
        [...document.querySelectorAll(`#unitProfileForm input[name="${name}"]:checked`)].map(
          (cb) => cb.value,
        );
      const usernamesRaw = document.getElementById("ueUsernames")?.value || "";
      const usernames = usernamesRaw
        .split(/[\n,;]+/)
        .map((u) => u.trim())
        .filter(Boolean);
      return {
        roles: checked("ueRole"),
        years: checked("ueYear"),
        courses: [...stateCourses],
        institutions: [...stateInstitutions],
        genders: checked("ueGender"),
        usernames,
        inactiveHoursMin: Number(document.getElementById("ueInactiveHours")?.value || 0),
      };
    };

    const runReachCheck = async () => {
      const reachText = document.getElementById("ueReachText");
      if (reachText) reachText.textContent = "Calculating matching cohort…";
      try {
        const res = await apiRequest("/api/push/units/preview-reach", {
          method: "POST",
          body: { targetAudience: collectTargetAudience() },
        });
        if (reachText) {
          reachText.textContent = `Matches ${fmtNum(res.matchedUsers)} users (${fmtNum(res.pushDevicesUsers)} with push tokens)`;
        }
      } catch (err) {
        if (reachText) reachText.textContent = err.message;
      }
    };
    document.getElementById("ueCheckReachBtn")?.addEventListener("click", runReachCheck);
    runReachCheck();

    const syncVariantInputsIntoState = () => {
      document.querySelectorAll("#ueVariantList .variant-row").forEach((row) => {
        const idx = Number(row.getAttribute("data-v-idx"));
        if (!stateVariants[idx]) return;
        stateVariants[idx].title = row.querySelector(".vr-title")?.value || "";
        stateVariants[idx].body = row.querySelector(".vr-body")?.value || "";
        stateVariants[idx].bannerImage = row.querySelector(".vr-banner")?.value || "";
      });
    };

    const renderVariantsList = () => {
      const listEl = document.getElementById("ueVariantList");
      const countEl = document.getElementById("ueVariantCount");
      if (countEl) countEl.textContent = fmtNum(stateVariants.length);
      if (!listEl) return;
      listEl.innerHTML = stateVariants
        .map(
          (v, idx) => `
          <div class="variant-row" data-v-idx="${idx}">
            <div class="variant-row-head">
              <span class="variant-row-label">Variant #${idx + 1}${unit.lastVariantIndex === idx ? " · LAST SENT" : ""}</span>
              <div class="variant-row-actions">
                ${
                  canEdit && stateVariants.length > 1
                    ? `<button type="button" class="btn-ghost" data-v-remove="${idx}">Remove</button>`
                    : ""
                }
              </div>
            </div>
            <input class="vr-title" type="text" maxlength="140" value="${esc(v.title)}" placeholder="Notification title"${roAttr} />
            <textarea class="vr-body" maxlength="500" placeholder="Notification message body">${esc(v.body)}</textarea>
            <input class="vr-banner" type="text" maxlength="1000" value="${esc(v.bannerImage || "")}" placeholder="Optional banner override URL (leave blank for unit banner)"${roAttr} />
          </div>`,
        )
        .join("");
    };
    renderVariantsList();

    document.getElementById("ueAddVariantBtn")?.addEventListener("click", () => {
      syncVariantInputsIntoState();
      if (stateVariants.length >= 60) {
        showToast("Maximum 60 variants per unit.", "info");
        return;
      }
      stateVariants.push({ title: "", body: "", bannerImage: "" });
      renderVariantsList();
      const listEl = document.getElementById("ueVariantList");
      if (listEl) listEl.scrollTop = listEl.scrollHeight;
    });

    document.getElementById("ueVariantList")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-v-remove]");
      if (!btn || !canEdit) return;
      syncVariantInputsIntoState();
      if (stateVariants.length <= 1) return;
      stateVariants.splice(Number(btn.getAttribute("data-v-remove")), 1);
      renderVariantsList();
    });

    document.getElementById("ueDeleteInDrawerBtn")?.addEventListener("click", async (e) => {
      const btn = e.currentTarget;
      if (!isEdit || !canEdit) return;
      if (btn.getAttribute("data-armed") !== "1") {
        btn.setAttribute("data-armed", "1");
        btn.textContent = "Confirm Delete";
        return;
      }
      btn.disabled = true;
      btn.textContent = "Deleting…";
      try {
        await apiRequest(`/api/push/units/${encodeURIComponent(unit.id)}`, { method: "DELETE" });
        closeDrawer();
        showToast(`Deleted "${unit.name}".`, "ok");
        loadUnits();
      } catch (err) {
        showToast(err.message, "err");
        btn.disabled = false;
        btn.setAttribute("data-armed", "0");
        btn.textContent = "Delete Unit";
      }
    });

    document.getElementById("unitProfileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!canEdit) return;
      syncVariantInputsIntoState();
      const cleanVariants = stateVariants
        .map((v) => ({
          title: (v.title || "").trim(),
          body: (v.body || "").trim(),
          bannerImage: (v.bannerImage || "").trim(),
        }))
        .filter((v) => v.title && v.body);

      if (!cleanVariants.length) {
        showToast("Add at least one variant with both a title and a message body.", "err");
        return;
      }

      const activeDays = [...document.querySelectorAll('#unitProfileForm input[name="ueDay"]:checked')].map(
        (cb) => Number(cb.value),
      );
      const bodyPayload = {
        name: (document.getElementById("ueName")?.value || "").trim(),
        description: (document.getElementById("ueDescription")?.value || "").trim(),
        unitKey: document.getElementById("ueUnitKey")?.value || "custom",
        contextType: document.getElementById("ueContext")?.value || "none",
        enabled: Boolean(document.getElementById("ueEnabled")?.checked),
        bannerImage: (document.getElementById("ueBannerUrl")?.value || "").trim(),
        redirectUrl: (document.getElementById("ueRedirect")?.value || "/notics").trim(),
        alsoSaveInAppNotic: Boolean(document.getElementById("ueSaveInApp")?.checked),
        noticChannel: document.getElementById("ueNoticChannel")?.value || "notics",
        kindLabel: (document.getElementById("ueKindLabel")?.value || "Campus Update").trim(),
        catchyTag: (document.getElementById("ueCatchyTag")?.value || "UPDATE:").trim(),
        ctaLabel: (document.getElementById("ueCtaLabel")?.value || "Open").trim(),
        isHeadsUp: Boolean(document.getElementById("ueHeadsUp")?.checked),
        bypassQuietHours: Boolean(document.getElementById("ueBypassQuiet")?.checked),
        scheduleMode: document.getElementById("ueScheduleMode")?.value || "daily_times",
        dailyTimesEat: document.getElementById("ueDailyTimes")?.value || "12:00",
        intervalHours: Number(document.getElementById("ueIntervalHours")?.value || 6),
        activeStartHourEat: Number(document.getElementById("ueStartHour")?.value ?? 8),
        activeEndHourEat: Number(document.getElementById("ueEndHour")?.value ?? 21),
        activeDays,
        cooldownHours: Number(document.getElementById("ueCooldownHours")?.value ?? 10),
        skipActiveMinutes: Number(document.getElementById("ueSkipActiveMins")?.value ?? 15),
        targetAudience: collectTargetAudience(),
        variants: cleanVariants,
      };

      const saveBtn = document.getElementById("ueSaveBtn");
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = isEdit ? "Saving…" : "Creating…";
      }
      try {
        if (isEdit) {
          await apiRequest(`/api/push/units/${encodeURIComponent(unit.id)}`, {
            method: "PATCH",
            body: bodyPayload,
          });
          showToast(`Saved "${bodyPayload.name}" (${cleanVariants.length} variants).`, "ok");
        } else {
          await apiRequest("/api/push/units", {
            method: "POST",
            body: bodyPayload,
          });
          showToast(`Created unit "${bodyPayload.name}" (${cleanVariants.length} variants).`, "ok");
        }
        closeDrawer();
        loadUnits();
      } catch (err) {
        showToast(err.message, "err");
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = isEdit ? "Save Unit Changes" : "Create Unit Profile";
        }
      }
    });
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
                const testTag = u.isTestAccount ? ' <span class="tmt-admin-tag tone-warn" style="font-size:0.65rem;padding:1px 6px;margin-left:4px;">TEST</span>' : "";
                const userCell = (can("deep_query")
                  ? `<button type="button" class="user-drill-link" data-dq-drill="${esc(u.username)}">${esc(u.username)}</button>`
                  : `<span class="cell-primary">${esc(u.username)}</span>`) + testTag;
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
        const counts = `${fmtNum(d.created)} in-app, ${fmtNum(d.pushed)} push delivered`;
        const note = d.reason
          ? `@${res.recipient}: ${counts} — ${d.reason}`
          : `Reply sent to @${res.recipient}: ${counts}.`;
        showToast(note, d.pushed > 0 ? "ok" : (d.pushError ? "err" : "info"));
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
  async function copyTextToClipboard(text) {
    const value = String(text ?? "");
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch {
        // Fallback below for restricted frames/WebViews
      }
    }
    const ta = document.createElement("textarea");
    ta.value = value;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    ta.style.top = "0";
    document.body.appendChild(ta);
    ta.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {
      copied = false;
    }
    document.body.removeChild(ta);
    return copied;
  }

  function formatEnvFileLine(key, val) {
    const raw = String(val ?? "");
    if (!raw) return `${key}=`;
    if (/[\r\n"\\$`#\s]/.test(raw)) {
      const escaped = raw
        .replace(/\\/g, "\\\\")
        .replace(/"/g, '\\"')
        .replace(/\r/g, "\\r")
        .replace(/\n/g, "\\n");
      return `${key}="${escaped}"`;
    }
    return `${key}=${raw}`;
  }

  function getFilteredEnvVars() {
    const q = (document.getElementById("envSearchInput")?.value || "").trim().toLowerCase();
    return envVarsCache
      .map((entry, idx) => ({ ...entry, idx }))
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.key.toLowerCase().includes(q) ||
          entry.value.toLowerCase().includes(q)
        );
      });
  }

  function renderEnvVarsTable() {
    const noticeEl = document.getElementById("envVarsLockNotice");
    const wrapEl = document.getElementById("envVarsTableWrap");
    const headingEl = document.getElementById("envVarsHeading");
    const searchEl = document.getElementById("envSearchInput");
    const reloadEl = document.getElementById("envReloadBtn");
    const copyAllEl = document.getElementById("envCopyAllBtn");

    const allowed = auditActive && can("system_view") && can("audit_unlock");
    if (!allowed) {
      envVarsCache = [];
      if (headingEl) headingEl.textContent = "Environment Variables (Temporary · Read-Only)";
      if (noticeEl) noticeEl.hidden = false;
      if (wrapEl) wrapEl.hidden = true;
      if (searchEl) searchEl.disabled = true;
      if (reloadEl) reloadEl.disabled = true;
      if (copyAllEl) copyAllEl.disabled = true;
      setTableBody(
        "envVarsTable",
        '<tr><td colspan="3" class="empty-cell">Unlock Audit Mode to view environment variables.</td></tr>',
      );
      return;
    }

    if (noticeEl) noticeEl.hidden = true;
    if (wrapEl) wrapEl.hidden = false;
    if (searchEl) searchEl.disabled = false;
    if (reloadEl) reloadEl.disabled = envVarsLoading;

    if (envVarsLoading && envVarsCache.length === 0) {
      if (copyAllEl) copyAllEl.disabled = true;
      setTableBody("envVarsTable", '<tr><td colspan="3" class="empty-cell">Loading environment variables…</td></tr>');
      return;
    }

    const filtered = getFilteredEnvVars();
    if (headingEl) {
      headingEl.textContent = `Environment Variables (${filtered.length}${filtered.length !== envVarsCache.length ? ` / ${envVarsCache.length}` : ""} · Read-Only)`;
    }
    if (copyAllEl) copyAllEl.disabled = filtered.length === 0;

    if (!filtered.length) {
      setTableBody(
        "envVarsTable",
        `<tr><td colspan="3" class="empty-cell">${envVarsCache.length ? "No variables match your filter." : "No environment variables found."}</td></tr>`,
      );
      return;
    }

    setTableBody(
      "envVarsTable",
      filtered
        .map(
          (entry) => `
            <tr>
              <td class="mono-cell cell-primary">${esc(entry.key)}</td>
              <td class="cell-wrap"><code class="env-val-code">${esc(entry.value || "(empty)")}</code></td>
              <td class="num">
                <div class="env-row-actions">
                  <button type="button" class="btn-secondary" data-copy-env-val="${entry.idx}">Copy</button>
                  <button type="button" class="btn-ghost" data-copy-env-line="${entry.idx}">KEY=VAL</button>
                </div>
              </td>
            </tr>`,
        )
        .join(""),
    );
  }

  async function loadSystemEnvVars() {
    if (!auditActive || !can("system_view") || !can("audit_unlock")) {
      renderEnvVarsTable();
      return;
    }
    if (envVarsLoading) return;
    envVarsLoading = true;
    renderEnvVarsTable();
    try {
      const data = await apiRequest("/api/system/env-vars");
      envVarsCache = Array.isArray(data.variables) ? data.variables : [];
    } catch (err) {
      envVarsCache = [];
      showToast(err.message, "err");
      if (String(err.message || "").toLowerCase().includes("audit mode")) {
        setAuditUiState(false, null, false);
      }
    } finally {
      envVarsLoading = false;
      renderEnvVarsTable();
    }
  }

  document.getElementById("envSearchInput")?.addEventListener("input", () => {
    renderEnvVarsTable();
  });

  document.getElementById("envReloadBtn")?.addEventListener("click", () => {
    loadSystemEnvVars();
  });

  document.getElementById("envCopyAllBtn")?.addEventListener("click", async () => {
    if (!auditActive) return;
    const rows = getFilteredEnvVars();
    if (!rows.length) return;
    const payload = rows.map((r) => formatEnvFileLine(r.key, r.value)).join("\n");
    const ok = await copyTextToClipboard(payload);
    showToast(ok ? `Copied ${rows.length} variables in .env format.` : "Clipboard copy blocked by browser.", ok ? "ok" : "err");
  });

  document.getElementById("envVarsTable")?.addEventListener("click", async (e) => {
    const valBtn = e.target.closest("[data-copy-env-val]");
    const lineBtn = e.target.closest("[data-copy-env-line]");
    const btn = valBtn || lineBtn;
    if (!btn || !auditActive) return;
    const idx = Number(btn.getAttribute(valBtn ? "data-copy-env-val" : "data-copy-env-line"));
    const item = envVarsCache[idx];
    if (!item) return;
    const text = valBtn ? item.value : formatEnvFileLine(item.key, item.value);
    const ok = await copyTextToClipboard(text);
    showToast(
      ok ? `Copied ${valBtn ? item.key : `${item.key}=...`}` : "Clipboard copy blocked by browser.",
      ok ? "ok" : "err",
    );
  });

  const diagState = {
    page: 1,
    limit: 25,
    category: "",
    level: "",
    q: "",
    totalPages: 1,
  };
  let diagSearchTimer = null;

  async function loadDiagnosticLogs(page = diagState.page) {
    diagState.page = Math.max(1, Number(page) || 1);
    const bannerEl = document.getElementById("diagR2Banner");
    const pagerEl = document.getElementById("diagPagerLabel");
    const prevBtn = document.getElementById("diagPrevBtn");
    const nextBtn = document.getElementById("diagNextBtn");
    const params = new URLSearchParams({
      page: String(diagState.page),
      limit: String(diagState.limit),
    });
    if (diagState.category) params.set("category", diagState.category);
    if (diagState.level) params.set("level", diagState.level);
    if (diagState.q) params.set("q", diagState.q);

    try {
      const data = await apiRequest(`/api/system/diagnostic-logs?${params.toString()}`);
      if (bannerEl && data.r2Status) {
        bannerEl.textContent = data.r2Status.configured
          ? `R2 Active · ${data.r2Status.summary}`
          : `R2 Disabled · ${data.r2Status.summary}`;
        bannerEl.classList.toggle("is-warn", !data.r2Status.configured);
        bannerEl.hidden = false;
      }

      const rows = Array.isArray(data.rows) ? data.rows : [];
      setTableBody(
        "diagLogsTable",
        rows.length
          ? rows
              .map((entry) => {
                const lvl = String(entry.level || "info").toLowerCase();
                const tone =
                  lvl === "fatal" || lvl === "error"
                    ? "tone-err"
                    : lvl === "warn"
                      ? "tone-warn"
                      : "tone-ok";
                const detailsObj =
                  entry.details && typeof entry.details === "object" ? entry.details : null;
                const detailKeys = detailsObj ? Object.keys(detailsObj) : [];
                const detailLine = detailKeys.length
                  ? `<div class="mono-meta">${esc(JSON.stringify(detailsObj))}</div>`
                  : "";
                return `
                  <tr>
                    <td class="mono-cell">${esc(fmtTime(entry.createdAt))}</td>
                    <td class="mono-cell ${tone}">${esc(lvl.toUpperCase())}</td>
                    <td class="mono-cell tone-muted">${esc(entry.category || "system")}</td>
                    <td class="mono-cell cell-primary">${esc(entry.event || "—")}</td>
                    <td class="cell-wrap"><div>${esc(entry.message || "—")}</div>${detailLine}</td>
                  </tr>`;
              })
              .join("")
          : '<tr><td colspan="5" class="empty-cell">No diagnostic events match the current filters.</td></tr>',
      );

      diagState.page = Number(data.page) || 1;
      diagState.totalPages = Math.max(1, Number(data.totalPages) || 1);
      const totalCount = Number(data.total) || 0;
      const srcLabel = data.source === "memory_buffer" ? "startup buffer" : "retained 14d · redacted";
      if (pagerEl) {
        pagerEl.textContent = `Page ${diagState.page} of ${diagState.totalPages} · ${totalCount.toLocaleString()} event${totalCount === 1 ? "" : "s"} (${srcLabel})`;
      }
      if (prevBtn) prevBtn.disabled = diagState.page <= 1;
      if (nextBtn) nextBtn.disabled = diagState.page >= diagState.totalPages;
    } catch (err) {
      setTableBody(
        "diagLogsTable",
        `<tr><td colspan="5" class="empty-cell">${esc(err.message)}</td></tr>`,
      );
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
    }
  }

  document.getElementById("diagRefreshBtn")?.addEventListener("click", () => loadDiagnosticLogs(1));
  document.getElementById("diagCategorySelect")?.addEventListener("change", (ev) => {
    diagState.category = String(ev.target.value || "").trim();
    loadDiagnosticLogs(1);
  });
  document.getElementById("diagLevelSelect")?.addEventListener("change", (ev) => {
    diagState.level = String(ev.target.value || "").trim();
    loadDiagnosticLogs(1);
  });
  document.getElementById("diagLimitSelect")?.addEventListener("change", (ev) => {
    diagState.limit = Math.min(100, Math.max(10, Number(ev.target.value) || 25));
    loadDiagnosticLogs(1);
  });
  document.getElementById("diagSearchInput")?.addEventListener("input", (ev) => {
    diagState.q = String(ev.target.value || "").trim();
    clearTimeout(diagSearchTimer);
    diagSearchTimer = setTimeout(() => loadDiagnosticLogs(1), 220);
  });
  document.getElementById("diagPrevBtn")?.addEventListener("click", () => {
    if (diagState.page > 1) loadDiagnosticLogs(diagState.page - 1);
  });
  document.getElementById("diagNextBtn")?.addEventListener("click", () => {
    if (diagState.page < diagState.totalPages) loadDiagnosticLogs(diagState.page + 1);
  });

  async function loadSystem() {
    loadAiTesterStatus();
    loadDiagnosticLogs(1);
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
      if (auditActive) {
        loadSystemEnvVars();
      } else {
        renderEnvVarsTable();
      }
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
    else if (activeSection === "units") loadUnits();
    else if (activeSection === "users") loadUsers(usersPage);
    else if (activeSection === "feedback") loadFeedback();
    else if (activeSection === "content") loadContent();
    else if (activeSection === "tmt-travel") loadTmtTravelSection();
    else if (activeSection === "roles") loadRolesSection();
    else if (activeSection === "explorer") loadExplorer(force ? 1 : explorerPage, force);
    else if (activeSection === "team") loadAdminTeam();
    else if (activeSection === "coins") loadCoinsSection();
    else if (activeSection === "system") loadSystem();
    else if (activeSection === "r2-migration") loadR2MigrationStatus();
  }

  function switchSection(target, force = false) {
    if (!target || !SECTION_TITLES[target]) return;
    const reqPerm = SECTION_PERMS[target];
    if (reqPerm && !can(reqPerm)) {
      showToast("Your account does not have access to that section.", "err");
      return;
    }
    activeSection = target;
    try {
      const nextHash = `#${target}`;
      if (window.location.hash !== nextHash) {
        window.history.replaceState(null, "", nextHash);
      }
      sessionStorage.setItem("mmun_admin_active_section", target);
    } catch {}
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

  function collectGroupPushAudience() {
    const checkedValues = (name) =>
      [...document.querySelectorAll(`#groupPushForm input[name="${name}"]:checked`)].map(
        (el) => el.value,
      );
    const splitList = (id) =>
      String(document.getElementById(id)?.value || "")
        .split(/[\n,;]+/)
        .map((s) => s.trim())
        .filter(Boolean);
    const genderVal = (document.getElementById("gpGender")?.value || "").trim();
    return {
      roles: checkedValues("gpRole"),
      years: checkedValues("gpYear"),
      courses: splitList("gpCourses"),
      institutions: splitList("gpInstitutions"),
      genders: genderVal ? [genderVal] : [],
      usernames: splitList("gpUsernames"),
    };
  }

  function setGroupPushStatus(text, tone = "info") {
    const el = document.getElementById("gpStatusLine");
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = "";
      return;
    }
    el.hidden = false;
    el.textContent = text;
    el.classList.remove("is-ok", "is-err", "is-info");
    el.classList.add(tone === "ok" ? "is-ok" : tone === "err" ? "is-err" : "is-info");
  }

  document.getElementById("gpClearBtn")?.addEventListener("click", () => {
    const form = document.getElementById("groupPushForm");
    if (!form) return;
    form.querySelectorAll('input[type="checkbox"][name="gpRole"], input[type="checkbox"][name="gpYear"]').forEach((cb) => {
      cb.checked = false;
    });
    ["gpCourses", "gpInstitutions", "gpUsernames", "gpMessage", "gpBannerImage"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.value = "";
    });
    const genderEl = document.getElementById("gpGender");
    if (genderEl) genderEl.value = "";
    const titleEl = document.getElementById("gpTitle");
    if (titleEl) titleEl.value = "Update from MMUN Team";
    const urlEl = document.getElementById("gpRedirectUrl");
    if (urlEl) urlEl.value = "/notics";
    const reachEl = document.getElementById("gpReachReadout");
    if (reachEl) reachEl.textContent = "Select filters & preview reach";
    setGroupPushStatus("");
  });

  document.getElementById("gpPreviewBtn")?.addEventListener("click", async () => {
    const reachEl = document.getElementById("gpReachReadout");
    const audience = collectGroupPushAudience();
    if (reachEl) reachEl.textContent = "Calculating reach…";
    try {
      const res = await apiRequest("/api/push/units/preview-reach", {
        method: "POST",
        body: { targetAudience: audience },
      });
      if (reachEl) {
        reachEl.textContent = `Matches ${fmtNum(res.matchedUsers)} user(s) · ${fmtNum(res.pushDevicesUsers)} with push`;
      }
      setGroupPushStatus(
        `Audience preview: ${fmtNum(res.matchedUsers)} matched user(s), ${fmtNum(res.pushDevicesUsers)} push-enabled device account(s).`,
        "info",
      );
    } catch (err) {
      if (reachEl) reachEl.textContent = "Preview failed";
      setGroupPushStatus(err.message || "Could not preview reach.", "err");
    }
  });

  document.getElementById("groupPushForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!can("push_send")) {
      showToast("Your account does not have permission to send push notifications.", "err");
      return;
    }
    const targetAudience = collectGroupPushAudience();
    const hasFilter =
      targetAudience.roles.length > 0 ||
      targetAudience.years.length > 0 ||
      targetAudience.courses.length > 0 ||
      targetAudience.institutions.length > 0 ||
      targetAudience.genders.length > 0 ||
      targetAudience.usernames.length > 0;
    if (!hasFilter) {
      setGroupPushStatus("Select at least one filter (role, year, course, institution, gender, or username).", "err");
      return;
    }

    const title = (document.getElementById("gpTitle")?.value || "").trim();
    const message = (document.getElementById("gpMessage")?.value || "").trim();
    const redirectUrl = (document.getElementById("gpRedirectUrl")?.value || "/notics").trim();
    const bannerImage = (document.getElementById("gpBannerImage")?.value || "").trim();
    const isHeadsUp = Boolean(document.getElementById("gpHeadsUp")?.checked);
    const alsoSaveInAppNotic = Boolean(document.getElementById("gpSaveNotic")?.checked);

    const btn = document.getElementById("gpSendBtn");
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Sending…";
    }
    setGroupPushStatus("Sending targeted notification…", "info");

    try {
      const res = await apiRequest("/api/push/send-group", {
        method: "POST",
        body: {
          targetAudience,
          title,
          message,
          redirectUrl,
          bannerImage,
          isHeadsUp,
          alsoSaveInAppNotic,
        },
      });
      const reasonNote = res.pushReason || res.pushError || "";
      const summary = `Sent to ${fmtNum(res.matchedUsers)} matched user(s) · ${fmtNum(res.inAppCreated)} in-app · ${fmtNum(res.sentCount)} push delivered${res.failureCount ? ` · ${fmtNum(res.failureCount)} failed` : ""}${reasonNote ? ` — ${reasonNote}` : ""}`;
      const statusTone =
        res.sentCount > 0 && !res.failureCount
          ? "ok"
          : (res.pushError || (!res.pushReady && res.totalTokens > 0) || (res.failureCount > 0 && res.sentCount === 0))
            ? "err"
            : "info";
      setGroupPushStatus(summary, statusTone);
      showToast(summary, statusTone);
      const msgEl = document.getElementById("gpMessage");
      if (msgEl) msgEl.value = "";
      if (activeSection === "push") loadPushLogs();
    } catch (err) {
      setGroupPushStatus(err.message || "Failed to send targeted push.", "err");
      showToast(err.message || "Failed to send targeted push.", "err");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Send Targeted Push";
      }
    }
  });

  document.getElementById("unitSearchInput")?.addEventListener("input", renderUnitsTable);
  document.getElementById("unitStatusFilter")?.addEventListener("change", renderUnitsTable);
  document.getElementById("createUnitBtn")?.addEventListener("click", () => {
    if (!can("push_send")) {
      showToast("Your account does not have permission to create units.", "err");
      return;
    }
    openUnitEditorDrawer(null);
  });
  document.getElementById("unitsDirectoryTable")?.addEventListener("click", async (e) => {
    const allUnits = dataCache.units?.units || [];
    const variantsBtn = e.target.closest("[data-unit-variants]");
    if (variantsBtn) {
      const unit = allUnits[Number(variantsBtn.getAttribute("data-unit-variants"))];
      if (unit) openUnitVariantsDrawer(unit);
      return;
    }
    const editBtn = e.target.closest("[data-unit-edit]");
    if (editBtn) {
      const unit = allUnits[Number(editBtn.getAttribute("data-unit-edit"))];
      if (unit) openUnitEditorDrawer(unit);
      return;
    }
    const sendBtn = e.target.closest("[data-unit-send]");
    if (sendBtn) {
      const unit = allUnits[Number(sendBtn.getAttribute("data-unit-send"))];
      if (unit) openUnitDispatchDrawer(unit);
      return;
    }
    const toggleBtn = e.target.closest("[data-unit-toggle]");
    if (toggleBtn) {
      const unit = allUnits[Number(toggleBtn.getAttribute("data-unit-toggle"))];
      if (!unit) return;
      toggleBtn.disabled = true;
      try {
        await apiRequest(`/api/push/units/${encodeURIComponent(unit.id)}`, {
          method: "PATCH",
          body: { enabled: !unit.enabled },
        });
        showToast(`${!unit.enabled ? "Resumed" : "Paused"} "${unit.name}".`, "ok");
        loadUnits();
      } catch (err) {
        showToast(err.message, "err");
        toggleBtn.disabled = false;
      }
      return;
    }
    const delBtn = e.target.closest("[data-unit-delete]");
    if (delBtn) {
      const unit = allUnits[Number(delBtn.getAttribute("data-unit-delete"))];
      if (!unit) return;
      if (delBtn.getAttribute("data-armed") !== "1") {
        delBtn.setAttribute("data-armed", "1");
        delBtn.textContent = "Confirm?";
        return;
      }
      delBtn.disabled = true;
      delBtn.textContent = "…";
      try {
        await apiRequest(`/api/push/units/${encodeURIComponent(unit.id)}`, { method: "DELETE" });
        showToast(`Deleted "${unit.name}".`, "ok");
        loadUnits();
      } catch (err) {
        showToast(err.message, "err");
        delBtn.disabled = false;
        delBtn.setAttribute("data-armed", "0");
        delBtn.textContent = "Delete";
      }
    }
  });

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
      const r = data.result || {};
      const testTone = r.fcmDelivered ? "ok" : "err";
      const testMsg = r.sent
        ? (r.fcmDelivered
            ? `Test push sent to @${data.target}: ${fmtNum(r.sentCount || 1)}/${fmtNum(r.totalTokens || 1)} device(s)${r.reason ? ` — ${r.reason}` : "."}`
            : `In-app test triggered for @${data.target}, but push failed — ${r.reason || "No device accepted the push."}`)
        : (r.reason || `Test push skipped for @${data.target}.`);
      showToast(testMsg, testTone);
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
    const wasActive = auditActive;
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
    if (!auditActive) {
      renderEnvVarsTable();
    } else if (!wasActive && activeSection === "system") {
      loadSystemEnvVars();
    }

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

  /* ---------- Temporary Cloudflare R2 Migration UI (Server-Persisted) ---------- */
  const IMAGE_STAGES = ["checking", "downloading", "uploading", "verifying", "updating_db"];
  const VIDEO_STAGES = ["checking", "downloading", "probing", "transcoding", "uploading", "poster", "verifying", "updating_db"];

  const r2State = {
    r2Configured: false,
    r2PublicUrl: "",
    pollTimer: null,
    wasRunning: false,
    job: {
      status: "idle",
      isRunning: false,
      totalCount: 0,
      completedCount: 0,
      successCount: 0,
      failedCount: 0,
      skippedCount: 0,
      cancelledCount: 0,
      currentItem: null,
      currentStage: "idle",
      currentStageLabel: "Idle",
      currentPercent: 0,
      currentBytesDone: 0,
      currentBytesTotal: 0,
      currentDetail: "",
      currentStartedAt: null,
      cancelRequested: false,
      statusMessage: "Ready to process 1 item at a time with full rollback safety.",
      stageEvents: [],
      failedItems: [],
      logs: [],
    },
  };

  function isR2JobActive(job = r2State.job) {
    return Boolean(job && (job.isRunning || job.status === "running" || job.status === "cancelling"));
  }

  function formatR2Duration(ms) {
    const val = Number(ms || 0);
    if (!val || val < 0) return "";
    if (val < 1000) return `${Math.round(val)}ms`;
    const secs = val / 1000;
    if (secs < 60) return `${secs.toFixed(1)}s`;
    const mins = Math.floor(secs / 60);
    const rem = Math.round(secs % 60);
    return `${mins}m ${rem}s`;
  }

  function formatR2Bytes(bytes) {
    const b = Number(bytes || 0);
    if (!b || b < 0) return "";
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(2)} MB`;
  }

  function stopR2Polling() {
    if (r2State.pollTimer) {
      clearTimeout(r2State.pollTimer);
      r2State.pollTimer = null;
    }
  }

  function scheduleR2Polling(delayMs = 750) {
    stopR2Polling();
    if (!isR2JobActive()) return;
    r2State.pollTimer = setTimeout(() => {
      pollR2MigrationState();
    }, delayMs);
  }

  function syncR2ActionButtons() {
    const job = r2State.job || {};
    const running = isR2JobActive(job);
    const cancelling = job.status === "cancelling" || Boolean(job.cancelRequested);
    const failedCount = Array.isArray(job.failedItems) ? job.failedItems.length : 0;

    const migrateBtn = document.getElementById("r2MigrateBatchBtn");
    const stopBtn = document.getElementById("r2StopBatchBtn");
    const retryBtn = document.getElementById("r2RetryFailedBtn");
    const retryInlineBtn = document.getElementById("r2RetryAllInlineBtn");
    const bulkBtn = document.getElementById("r2BulkReplaceBtn");
    const rescanBtn = document.getElementById("r2RescanBtn");
    const prioSel = document.getElementById("r2PrioritySelect");
    const sizeSel = document.getElementById("r2BatchSizeSelect");

    if (migrateBtn) migrateBtn.disabled = running || !r2State.r2Configured;
    if (stopBtn) {
      stopBtn.hidden = !running;
      stopBtn.disabled = !running || cancelling;
      stopBtn.textContent = cancelling ? "Cancelling…" : "Cancel Migration";
    }
    if (retryBtn) {
      retryBtn.textContent = `Retry Failed (${failedCount})`;
      retryBtn.disabled = running || !r2State.r2Configured || failedCount === 0;
    }
    if (retryInlineBtn) {
      retryInlineBtn.disabled = running || !r2State.r2Configured || failedCount === 0;
      retryInlineBtn.textContent = `Retry All Failed (${failedCount})`;
    }
    if (bulkBtn) bulkBtn.disabled = running || !r2State.r2Configured;
    if (rescanBtn) rescanBtn.disabled = running;
    if (prioSel) prioSel.disabled = running;
    if (sizeSel) sizeSel.disabled = running;
  }

  function renderR2FailedTable() {
    const section = document.getElementById("r2FailedSection");
    const heading = document.getElementById("r2FailedHeading");
    const failed = Array.isArray(r2State.job?.failedItems) ? r2State.job.failedItems : [];
    const running = isR2JobActive();

    if (section) section.hidden = failed.length === 0;
    if (heading) {
      heading.textContent = `Failed Items (${failed.length}) — Unchanged in MongoDB, Safe to Retry`;
    }
    if (!failed.length) {
      setTableBody("r2FailedTable", '<tr><td colspan="6" class="empty-cell">No failed items.</td></tr>');
      return;
    }

    const rows = failed
      .map((item) => {
        const badgeClass = item.priority === "video" ? "is-video" : "is-image";
        const typeLabel = item.priority === "video" ? "VIDEO → HLS" : "IMAGE / FILE";
        return `
          <tr>
            <td><span class="r2-badge ${badgeClass}">${esc(typeLabel)}</span></td>
            <td class="cell-wrap">
              ${esc(item.label)}
              <div class="cell-sub mono-cell">${esc(item.collectionName || item.collection)}.${esc(item.field)} · ${esc(item.docId)}</div>
            </td>
            <td class="mono-cell">${esc(item.failedStage || "unknown")}</td>
            <td class="mono-cell">${esc(String(item.attempts || 1))}</td>
            <td class="cell-wrap tone-err">${esc(item.lastError || "Failed")}</td>
            <td>
              <button
                type="button"
                class="btn-secondary"
                data-r2-retry-item="${esc(item.id)}"
                ${running || !r2State.r2Configured ? "disabled" : ""}
              >Retry</button>
            </td>
          </tr>
        `;
      })
      .join("");
    setTableBody("r2FailedTable", rows);
  }

  function renderR2LogTable() {
    const logs = Array.isArray(r2State.job?.logs) ? r2State.job.logs : [];
    if (!logs.length) {
      setTableBody(
        "r2LogTable",
        '<tr><td colspan="6" class="empty-cell">Click "Migrate Next Batch" to start sequential migration.</td></tr>',
      );
      return;
    }
    const rowsHtml = logs
      .slice(0, 200)
      .map((entry) => {
        const badgeClass = entry.priority === "video" ? "is-video" : "is-image";
        const typeLabel = entry.priority === "video" ? "VIDEO → HLS" : "IMAGE / FILE";
        const st = entry.status || (entry.ok ? "success" : "failed");
        let statusHtml = '<span class="tone-ok">SUCCESS</span>';
        if (st === "failed") statusHtml = '<span class="tone-err">FAILED</span>';
        else if (st === "cancelled") statusHtml = '<span class="tone-warn">CANCELLED</span>';
        else if (st === "skipped") statusHtml = '<span class="mono-meta">SKIPPED</span>';
        const stageSub = entry.stage ? `<div class="cell-sub mono-cell">${esc(entry.stage)}${entry.durationMs ? ` · ${esc(formatR2Duration(entry.durationMs))}` : ""}</div>` : "";
        const resultText =
          st === "success"
            ? entry.tiers?.length
              ? `HLS (${entry.tiers.join("/")}) + WebP poster${entry.bytes ? ` · ${formatR2Bytes(entry.bytes)}` : ""}`
              : `${entry.newUrl || "Migrated"}${entry.bytes ? ` · ${formatR2Bytes(entry.bytes)}` : ""}`
            : entry.error || st;
        return `
          <tr>
            <td class="mono-cell">${esc(entry.time || "—")}</td>
            <td><span class="r2-badge ${badgeClass}">${esc(typeLabel)}</span></td>
            <td class="cell-wrap">${esc(entry.label)}<div class="cell-sub mono-cell">${esc(entry.collectionName || entry.collection)} · ${esc(entry.docId)}</div></td>
            <td class="mono-cell cell-wrap">${esc(entry.r2Key || "—")}</td>
            <td>${statusHtml}${stageSub}</td>
            <td class="cell-wrap ${st === "failed" ? "tone-err" : ""}">${esc(resultText)}</td>
          </tr>
        `;
      })
      .join("");
    setTableBody("r2LogTable", rowsHtml);
  }

  function renderR2JobState(job) {
    if (!job) return;
    r2State.job = job;

    const status = String(job.status || "idle");
    const total = Number(job.totalCount || 0);
    const completed = Number(job.completedCount || 0);
    const pct = total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 0;

    const badgeEl = document.getElementById("r2JobStateBadge");
    const progressTextEl = document.getElementById("r2BatchProgressText");
    const counterLineEl = document.getElementById("r2RunCounterLine");
    const statusLineEl = document.getElementById("r2RunStatusLine");
    const fillEl = document.getElementById("r2ProgressBarFill");
    const breakdownEl = document.getElementById("r2BatchBreakdown");

    const badgeLabels = {
      idle: "IDLE",
      running: "RUNNING",
      cancelling: "CANCELLING",
      cancelled: "CANCELLED",
      completed: "COMPLETED",
      completed_with_errors: "PARTIAL ERRORS",
      interrupted: "INTERRUPTED",
    };

    if (badgeEl) {
      badgeEl.textContent = badgeLabels[status] || status.toUpperCase();
      badgeEl.className = `r2-state-pill is-${status}`;
    }
    if (progressTextEl) {
      progressTextEl.textContent = total > 0 ? `${completed} / ${total} (${pct}%)` : "Idle";
    }
    if (counterLineEl) {
      counterLineEl.textContent = `${completed} / ${total} completed`;
    }
    if (statusLineEl && job.statusMessage) {
      statusLineEl.textContent = job.statusMessage;
    }
    if (fillEl) {
      fillEl.style.width = `${pct}%`;
    }
    if (breakdownEl) {
      breakdownEl.textContent = `Passed: ${job.successCount || 0} · Failed: ${job.failedCount || 0} · Skipped: ${job.skippedCount || 0} · Cancelled: ${job.cancelledCount || 0}`;
    }

    // Active Current Item live card
    const activeCard = document.getElementById("r2ActiveItemCard");
    const item = job.currentItem;
    const showActive = Boolean(item && isR2JobActive(job));
    if (activeCard) activeCard.hidden = !showActive;

    if (showActive && item) {
      const isVideo = item.priority === "video";
      const activeBadge = document.getElementById("r2ActiveItemBadge");
      const activeTitle = document.getElementById("r2ActiveItemTitle");
      const activeTarget = document.getElementById("r2ActiveItemTarget");
      const stagePill = document.getElementById("r2ActiveStagePill");
      const stageLabel = document.getElementById("r2ActiveStageLabel");
      const itemPctEl = document.getElementById("r2ActiveItemPct");
      const itemFill = document.getElementById("r2ItemProgressBarFill");
      const detailLine = document.getElementById("r2ActiveDetailLine");
      const elapsedLine = document.getElementById("r2ActiveElapsedLine");

      if (activeBadge) {
        activeBadge.className = `r2-badge ${isVideo ? "is-video" : "is-image"}`;
        activeBadge.textContent = isVideo ? "VIDEO → HLS" : "IMAGE / FILE";
      }
      if (activeTitle) activeTitle.textContent = `[${job.currentIndex || 1}/${total}] ${item.label}`;
      if (activeTarget) activeTarget.textContent = `${item.collectionName || item.collection}.${item.field} → ${item.r2KeyPreview || "R2"}`;

      const curStage = String(job.currentStage || "checking");
      if (stagePill) stagePill.textContent = curStage.replace(/_/g, " ").toUpperCase();
      if (stageLabel) stageLabel.textContent = job.currentStageLabel || "Working…";
      const itemPct = Math.max(0, Math.min(100, Number(job.currentPercent || 0)));
      if (itemPctEl) itemPctEl.textContent = `${itemPct}%`;
      if (itemFill) itemFill.style.width = `${itemPct}%`;
      if (detailLine) detailLine.textContent = job.currentDetail || "";
      if (elapsedLine) {
        const startedMs = job.currentStartedAt ? new Date(job.currentStartedAt).getTime() : 0;
        elapsedLine.textContent = startedMs > 0 ? `Elapsed: ${formatR2Duration(Date.now() - startedMs)}` : "";
      }

      const stageList = isVideo ? VIDEO_STAGES : IMAGE_STAGES;
      const curIdx = stageList.indexOf(curStage);
      document.querySelectorAll("#r2StageSteps .r2-step").forEach((el) => {
        const stepName = el.getAttribute("data-step");
        const stepIdx = stageList.indexOf(stepName);
        el.classList.toggle("is-hidden-step", stepIdx === -1);
        el.classList.toggle("is-done", stepIdx !== -1 && curIdx !== -1 && stepIdx < curIdx);
        el.classList.toggle("is-active", stepIdx !== -1 && stepName === curStage);
      });

      const trailWrap = document.getElementById("r2StageTrailWrap");
      const trailList = document.getElementById("r2StageTrailList");
      const events = Array.isArray(job.stageEvents) ? job.stageEvents : [];
      if (trailWrap) trailWrap.hidden = events.length === 0;
      if (trailList) {
        trailList.innerHTML = events
          .slice(0, 20)
          .map(
            (ev) =>
              `<li><span class="r2-trail-time">${esc(ev.time || "")}</span><span class="r2-trail-stage">[${esc(ev.stage || "")}]</span><span>${esc(ev.message || "")}</span></li>`,
          )
          .join("");
      }
    }

    renderR2FailedTable();
    renderR2LogTable();
    syncR2ActionButtons();
  }

  function applyR2ScanCounts(data) {
    if (data.counts) {
      const vCount = document.getElementById("r2VideosCount");
      const iCount = document.getElementById("r2ImagesCount");
      const tCount = document.getElementById("r2TotalCount");
      if (vCount) vCount.textContent = fmtNum(data.counts.reelsVideos || 0);
      if (iCount) iCount.textContent = fmtNum(data.counts.imagesAndFiles || 0);
      if (tCount) tCount.textContent = fmtNum(data.counts.total || 0);
    }
    if (Array.isArray(data.preview)) {
      const preview = data.preview;
      if (!preview.length) {
        setTableBody(
          "r2PreviewTable",
          '<tr><td colspan="4" class="empty-cell">No ImageKit items remaining in database.</td></tr>',
        );
      } else {
        setTableBody(
          "r2PreviewTable",
          preview
            .map((item) => {
              const badgeClass = item.priority === "video" ? "is-video" : "is-image";
              const prioLabel = item.priority === "video" ? "HIGH · VIDEO" : "SECOND · ASSET";
              return `
                <tr>
                  <td><span class="r2-badge ${badgeClass}">${esc(prioLabel)}</span></td>
                  <td class="cell-wrap">${esc(item.label)}<div class="cell-sub mono-cell">${esc(item.collectionName || item.collection)}.${esc(item.field)}</div></td>
                  <td class="mono-cell cell-wrap">${esc(item.sourceUrl)}</td>
                  <td class="mono-cell cell-wrap">${esc(item.r2KeyPreview || "—")}</td>
                </tr>
              `;
            })
            .join(""),
        );
      }
    }
  }

  async function pollR2MigrationState() {
    try {
      const data = await apiRequest("/api/r2-migration/status?lite=1");
      r2State.r2Configured = Boolean(data.r2Configured);
      r2State.r2PublicUrl = data.r2PublicUrl || "";
      const nowRunning = isR2JobActive(data.job);
      renderR2JobState(data.job);

      if (nowRunning) {
        r2State.wasRunning = true;
        scheduleR2Polling(750);
      } else if (r2State.wasRunning) {
        r2State.wasRunning = false;
        stopR2Polling();
        const st = data.job?.status;
        if (st === "completed") showToast(data.job.statusMessage || "Migration batch completed.", "ok");
        else if (st === "cancelled") showToast("Migration cancelled cleanly. Unmigrated records remain unchanged.", "info");
        else if (st === "completed_with_errors") showToast(data.job.statusMessage || "Batch finished with errors — check Failed Items.", "info");
        await loadR2MigrationStatus();
      }
    } catch (err) {
      scheduleR2Polling(2000);
    }
  }

  async function loadR2MigrationStatus() {
    const bannerEl = document.getElementById("r2ConfigBanner");
    try {
      const data = await apiRequest("/api/r2-migration/status");
      r2State.r2Configured = Boolean(data.r2Configured);
      r2State.r2PublicUrl = data.r2PublicUrl || "";

      if (bannerEl) {
        if (!r2State.r2Configured) {
          const reason =
            data.r2Diagnosis && data.r2Diagnosis.summary
              ? data.r2Diagnosis.summary
              : "Missing required R2 env variables (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL).";
          bannerEl.textContent = `Cloudflare R2 is not configured: ${reason} Add/fix them on your host and restart before migrating.`;
          bannerEl.hidden = false;
        } else {
          bannerEl.textContent = `R2 Active · Bucket: ${data.bucketName || "configured"} · Public URL: ${r2State.r2PublicUrl}`;
          bannerEl.hidden = false;
        }
      }

      applyR2ScanCounts(data);
      if (data.job) {
        renderR2JobState(data.job);
        if (isR2JobActive(data.job)) {
          r2State.wasRunning = true;
          scheduleR2Polling(750);
        } else {
          stopR2Polling();
        }
      }
      loadedSections.add("r2-migration");
      syncR2ActionButtons();
    } catch (err) {
      showToast(err.message, "err");
      if (bannerEl) {
        bannerEl.textContent = err.message;
        bannerEl.hidden = false;
      }
      syncR2ActionButtons();
    }
  }

  document.getElementById("r2MigrateBatchBtn")?.addEventListener("click", async () => {
    if (isR2JobActive()) return;
    const priority = document.getElementById("r2PrioritySelect")?.value || "all";
    const limit = Number(document.getElementById("r2BatchSizeSelect")?.value || "25");
    try {
      const data = await apiRequest("/api/r2-migration/start", {
        method: "POST",
        body: { priority, limit },
      });
      if (data.counts) applyR2ScanCounts(data);
      if (data.job) renderR2JobState(data.job);
      if (!data.started) {
        showToast(data.message || "No matching ImageKit items remaining.", "info");
        return;
      }
      r2State.wasRunning = true;
      showToast(`Started migrating ${data.queuedCount} item${data.queuedCount === 1 ? "" : "s"}…`, "info");
      scheduleR2Polling(450);
    } catch (err) {
      showToast(err.message, "err");
      if (err.message) pollR2MigrationState();
    }
  });

  document.getElementById("r2StopBatchBtn")?.addEventListener("click", async () => {
    if (!isR2JobActive()) return;
    try {
      const data = await apiRequest("/api/r2-migration/cancel", { method: "POST" });
      if (data.job) renderR2JobState(data.job);
      showToast("Cancelling current transfer and cleaning up partial R2 files…", "info");
      scheduleR2Polling(400);
    } catch (err) {
      showToast(err.message, "err");
    }
  });

  async function triggerR2RetryAll() {
    if (isR2JobActive()) return;
    try {
      const data = await apiRequest("/api/r2-migration/retry-failed", { method: "POST" });
      if (data.job) renderR2JobState(data.job);
      if (!data.started) {
        showToast(data.message || "No failed items to retry.", "info");
        return;
      }
      r2State.wasRunning = true;
      showToast(`Retrying ${data.queuedCount} failed item${data.queuedCount === 1 ? "" : "s"} safely…`, "info");
      scheduleR2Polling(450);
    } catch (err) {
      showToast(err.message, "err");
    }
  }

  document.getElementById("r2RetryFailedBtn")?.addEventListener("click", triggerR2RetryAll);
  document.getElementById("r2RetryAllInlineBtn")?.addEventListener("click", triggerR2RetryAll);

  document.getElementById("r2FailedTable")?.addEventListener("click", async (e) => {
    const btn = e.target.closest("[data-r2-retry-item]");
    if (!btn || isR2JobActive()) return;
    const itemId = btn.getAttribute("data-r2-retry-item");
    if (!itemId) return;
    btn.disabled = true;
    try {
      const data = await apiRequest("/api/r2-migration/retry-item", {
        method: "POST",
        body: { itemId },
      });
      if (data.job) renderR2JobState(data.job);
      r2State.wasRunning = true;
      showToast("Retrying item safely…", "info");
      scheduleR2Polling(400);
    } catch (err) {
      showToast(err.message, "err");
      syncR2ActionButtons();
    }
  });

  document.getElementById("r2RescanBtn")?.addEventListener("click", () => {
    loadR2MigrationStatus();
  });

  document.getElementById("r2ClearLogBtn")?.addEventListener("click", async () => {
    try {
      const data = await apiRequest("/api/r2-migration/clear-logs", { method: "POST" });
      if (data.job) renderR2JobState(data.job);
      showToast("Run log cleared. Failed items remain safe for retry.", "info");
    } catch (err) {
      showToast(err.message, "err");
    }
  });

  document.getElementById("r2BulkReplaceBtn")?.addEventListener("click", () => {
    const bar = document.getElementById("r2BulkConfirmBar");
    if (bar) bar.hidden = !bar.hidden;
  });

  document.getElementById("r2BulkConfirmNoBtn")?.addEventListener("click", () => {
    const bar = document.getElementById("r2BulkConfirmBar");
    if (bar) bar.hidden = true;
  });

  document.getElementById("r2BulkConfirmYesBtn")?.addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    const bar = document.getElementById("r2BulkConfirmBar");
    btn.disabled = true;
    btn.textContent = "Replacing…";
    try {
      const res = await apiRequest("/api/r2-migration/bulk-domain-replace", { method: "POST" });
      if (bar) bar.hidden = true;
      showToast(
        `Replaced ${res.updatedRefs || 0} residual ImageKit links across ${res.updatedDocs || 0} documents.`,
        "ok",
      );
      await loadR2MigrationStatus();
    } catch (err) {
      showToast(err.message, "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Bulk Replace";
    }
  });

  /* ---------- AI Model Prompt Tester ---------- */
  async function loadAiTesterStatus() {
    const metaEl = document.getElementById("aiTesterStatusMeta");
    const barEl = document.getElementById("aiTesterProviderBar");
    if (!metaEl || !barEl) return;
    metaEl.textContent = "Checking providers…";
    try {
      const data = await apiRequest("/api/ai/status");
      const cf = data?.providers?.cloudflare || {};
      const groq = data?.providers?.groq || {};
      const cfText = cf.configured
        ? `Cloudflare: Ready (${cf.model || "default"})`
        : "Cloudflare: Not configured";
      const groqText = groq.configured
        ? `Groq: Ready (${groq.model || "default"})`
        : "Groq: Not configured";
      barEl.textContent = `${cfText}  ·  ${groqText}`;
      metaEl.textContent =
        cf.configured || groq.configured ? "Live provider ready" : "No provider keys set";
    } catch (err) {
      metaEl.textContent = "Status unavailable";
      barEl.textContent = err?.message || "Could not load provider status.";
    }
  }

  document.getElementById("aiTestRefreshBtn")?.addEventListener("click", () => {
    loadAiTesterStatus();
  });

  document.getElementById("aiTestRunBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("aiTestRunBtn");
    const providerEl = document.getElementById("aiTestProviderSelect");
    const modelEl = document.getElementById("aiTestModelInput");
    const systemEl = document.getElementById("aiTestSystemInput");
    const promptEl = document.getElementById("aiTestPromptInput");
    const latencyEl = document.getElementById("aiTestLatencyLabel");
    const boxEl = document.getElementById("aiTestResultBox");
    const headerEl = document.getElementById("aiTestResultHeader");
    const bodyEl = document.getElementById("aiTestResultBody");
    if (!btn || !promptEl || !boxEl || !headerEl || !bodyEl) return;

    const prompt = promptEl.value.trim();
    if (!prompt) {
      showToast("Enter a test prompt first.", "err");
      promptEl.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = "Running…";
    if (latencyEl) latencyEl.textContent = "Waiting for model response…";
    boxEl.hidden = false;
    boxEl.classList.remove("is-ok", "is-err");
    headerEl.textContent = "Contacting backend AI provider…";
    bodyEl.textContent = "";

    try {
      const res = await apiRequest("/api/ai/prompt-test", {
        method: "POST",
        body: {
          provider: providerEl?.value || "auto",
          model: modelEl?.value?.trim() || "",
          systemPrompt: systemEl?.value?.trim() || "",
          prompt,
        },
      });

      const latencyText = res.latencyMs ? `${res.latencyMs} ms` : "—";
      if (latencyEl) latencyEl.textContent = `Latency: ${latencyText}`;

      if (res.ok) {
        boxEl.classList.add("is-ok");
        const fallbackNote = res.fallbackUsed ? " · Fallback used" : "";
        headerEl.textContent = `OK · Provider: ${res.provider || "?"} · Model: ${res.model || "?"} · ${latencyText}${fallbackNote}`;
        const parts = [];
        if (res.reply) parts.push(res.reply);
        else parts.push("(Model returned an empty reply)");
        if (Array.isArray(res.errors) && res.errors.length) {
          parts.push(`\nPrimary attempt note:\n${res.errors.join("\n")}`);
        }
        bodyEl.textContent = parts.join("\n");
        showToast(`AI responded via ${res.provider}.`, "ok");
      } else {
        boxEl.classList.add("is-err");
        headerEl.textContent = `FAILED · Provider: ${res.provider || "none"}${res.model ? ` · Model: ${res.model}` : ""}`;
        bodyEl.textContent =
          Array.isArray(res.errors) && res.errors.length
            ? res.errors.join("\n")
            : res.error || "Unknown error.";
        showToast("AI test failed. See error details.", "err");
      }
    } catch (err) {
      boxEl.classList.add("is-err");
      if (latencyEl) latencyEl.textContent = "";
      headerEl.textContent = "REQUEST ERROR";
      bodyEl.textContent = err?.message || "Failed to reach backend endpoint.";
      showToast(err?.message || "Request failed.", "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Test Prompt";
    }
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
  const createUnitBtn = document.getElementById("createUnitBtn");
  if (createUnitBtn && !can("push_send")) createUnitBtn.hidden = true;

  if (can("audit_unlock")) refreshAuditStatus();

  let initialSection = firstAllowedSection;
  try {
    const hashCandidate = String(window.location.hash || "").replace(/^#/, "").trim();
    const storedCandidate = sessionStorage.getItem("mmun_admin_active_section") || "";
    const candidate = SECTION_TITLES[hashCandidate] ? hashCandidate : SECTION_TITLES[storedCandidate] ? storedCandidate : "";
    if (candidate && (!SECTION_PERMS[candidate] || can(SECTION_PERMS[candidate]))) {
      initialSection = candidate;
    }
  } catch {}

  if (initialSection) {
    switchSection(initialSection, true);
  } else {
    showToast("No dashboard sections are assigned to your account.", "err");
  }

  /* ---------- Saved AI Template Pools Controls ---------- */
  document.getElementById("aiPoolsReloadBtn")?.addEventListener("click", () => {
    loadAiTemplatePools();
  });

  document.getElementById("aiPoolsRefreshAllBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("aiPoolsRefreshAllBtn");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Compiling…";
    try {
      const res = await apiRequest("/api/ai-notifications/pools/refresh-all", {
        method: "POST",
        body: { onlyExpiredOrFallback: false },
      });
      const count = Array.isArray(res?.results) ? res.results.length : 0;
      showToast(`Compiled ${count} AI notification template pools.`, "ok");
      await loadAiTemplatePools();
    } catch (err) {
      showToast(err?.message || "Failed to refresh AI template pools.", "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Compile / Refresh All AI";
    }
  });

  document.getElementById("aiPoolsDryScanBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("aiPoolsDryScanBtn");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Scanning…";
    try {
      const res = await apiRequest("/api/ai-notifications/scan", {
        method: "POST",
        body: { dryRun: true, ignoreQuietHours: true },
      });
      const items = Array.isArray(res?.items) ? res.items : [];
      openDrawer(
        "Smart Reminder Dry-Run Preview",
        `Scanned ${res?.scannedAnnouncements || 0} announcements · ${items.length} queued items`,
        items.length
          ? `<div class="ai-tpl-list">${items
              .map(
                (it) => `
              <div class="ai-tpl-card">
                <div class="ai-tpl-card-head">
                  <span class="mono-meta">${esc(it.category)} · ${esc(it.stage)}</span>
                  <span class="tone-ok ai-tpl-badge">${fmtNum(it.recipientsCount || 0)} users</span>
                </div>
                <div class="cell-primary">${esc(it.headlinePreview || "")}</div>
                <div class="cell-sub">${esc(it.bodyPreview || "")}</div>
              </div>`,
              )
              .join("")}</div>`
          : '<div class="empty-cell">No announcements or arenas currently qualify for a reminder window.</div>',
      );
    } catch (err) {
      showToast(err?.message || "Dry-run scan failed.", "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Dry-Run Scan";
    }
  });

  document.getElementById("aiPoolsLiveScanBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("aiPoolsLiveScanBtn");
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const res = await apiRequest("/api/ai-notifications/scan", {
        method: "POST",
        body: { dryRun: false, ignoreQuietHours: false },
      });
      if (res?.skipped) {
        showToast(`Scan skipped: ${res.reason}`, "warn");
      } else {
        showToast(`Batch done — scanned ${res?.scannedAnnouncements || 0}, dispatched ${res?.dispatched || 0}.`, "ok");
      }
      await loadAiTemplatePools();
    } catch (err) {
      showToast(err?.message || "Batch run failed.", "err");
    } finally {
      btn.disabled = false;
      btn.textContent = "Run Batch Now";
    }
  });

  document.getElementById("aiTemplatePoolsTable")?.addEventListener("click", async (e) => {
    const pools = dataCache.aiNotifPools || [];
    const viewBtn = e.target.closest("[data-pool-view]");
    if (viewBtn) {
      const pool = pools[Number(viewBtn.getAttribute("data-pool-view"))];
      if (pool) openAiPoolTemplatesDrawer(pool);
      return;
    }
    const previewBtn = e.target.closest("[data-pool-preview]");
    if (previewBtn) {
      const pool = pools[Number(previewBtn.getAttribute("data-pool-preview"))];
      if (!pool) return;
      try {
        const res = await apiRequest("/api/ai-notifications/preview", {
          method: "POST",
          body: {
            category: pool.category,
            count: 5,
            context: {
              user: "Amina",
              title: "CSC 301 Exam",
              course: "BSc Computer Science",
              venue: "Hall B",
              time: "08:30",
              date: "Tomorrow",
              deadline: "Fri 11:59 PM",
              author: "mmun_rep",
              arena: "Campus Tech Night",
              host: "tech_club",
              dest: "Dinner",
              spot: "Gate A",
              item: "HP EliteBook",
              specs: "16GB RAM",
              price: "KES 38,000",
              location: "Hostel K",
              company: "Safaricom",
              topic: "First-Year Survival Guide",
              body: "Check the updated room list before heading out.",
            },
          },
        });
        const samples = Array.isArray(res?.samples) ? res.samples : [];
        openDrawer(
          `Rendered Preview: ${pool.label || pool.category}`,
          `Sample marker fill (${res?.provider || "fallback"})`,
          `<div class="ai-tpl-list">${samples
            .map(
              (s, i) => `
            <div class="ai-tpl-card">
              <div class="ai-tpl-card-head"><span class="mono-meta">Sample #${i + 1}</span></div>
              <div class="cell-primary">${esc(s.renderedTitle || "")}</div>
              <div class="cell-sub">${esc(s.renderedBody || "")}</div>
            </div>`,
            )
            .join("")}</div>`,
        );
      } catch (err) {
        showToast(err?.message || "Preview failed.", "err");
      }
      return;
    }
    const refreshBtn = e.target.closest("[data-pool-refresh]");
    if (refreshBtn) {
      const cat = refreshBtn.getAttribute("data-pool-refresh");
      if (!cat) return;
      refreshBtn.disabled = true;
      refreshBtn.textContent = "…";
      try {
        const res = await apiRequest(`/api/ai-notifications/pools/${encodeURIComponent(cat)}/refresh`, {
          method: "POST",
        });
        showToast(`${cat}: ${res?.templateCount || 0} templates (${res?.provider || "fallback"})`, "ok");
        await loadAiTemplatePools();
      } catch (err) {
        showToast(err?.message || "Category refresh failed.", "err");
      } finally {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "Refresh";
      }
    }
  });

  /* ---------- TMT Quick Options & Travel (Matatus) Management ---------- */
  let tmtAdminTab = "options";
  let tmtAdminOptions = [];
  let tmtAdminVehicles = [];
  let tmtAdminBookings = [];

  function formatAudienceSummary(aud) {
    if (!aud || typeof aud !== "object") return `<span class="tmt-admin-tag">Everyone (Global)</span>`;
    const parts = [];
    if (Array.isArray(aud.years) && aud.years.length) parts.push(`Years: ${aud.years.join(", ")}`);
    if (Array.isArray(aud.roles) && aud.roles.length) parts.push(`Roles: ${aud.roles.join(", ")}`);
    if (Array.isArray(aud.courses) && aud.courses.length) parts.push(`Courses: ${aud.courses.join(", ")}`);
    if (Array.isArray(aud.institutions) && aud.institutions.length) parts.push(`Institutions: ${aud.institutions.join(", ")}`);
    if (Array.isArray(aud.genders) && aud.genders.length) parts.push(`Genders: ${aud.genders.join(", ")}`);
    if (!parts.length) return `<span class="tmt-admin-tag">Everyone (Global)</span>`;
    return parts.map((p) => `<span class="tmt-admin-tag is-pers">${esc(p)}</span>`).join("");
  }

  function toDatetimeLocalValue(iso) {
    if (!iso) {
      const d = new Date(Date.now() + 2 * 60 * 60 * 1000);
      d.setMinutes(0, 0, 0);
      const pad = (n) => String(n).padStart(2, "0");
      return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function switchTmtAdminTab(nextTab) {
    tmtAdminTab = nextTab || "options";
    document.querySelectorAll("[data-tmt-admin-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.getAttribute("data-tmt-admin-tab") === tmtAdminTab);
    });
    const optPane = document.getElementById("tmtAdminOptionsPane");
    const vehPane = document.getElementById("tmtAdminVehiclesPane");
    const bkPane = document.getElementById("tmtAdminBookingsPane");
    if (optPane) optPane.hidden = tmtAdminTab !== "options";
    if (vehPane) vehPane.hidden = tmtAdminTab !== "vehicles";
    if (bkPane) bkPane.hidden = tmtAdminTab !== "bookings";
    loadTmtTravelSection();
  }

  async function loadTmtTravelSection() {
    if (tmtAdminTab === "vehicles") {
      await loadTmtAdminVehicles();
    } else if (tmtAdminTab === "bookings") {
      await loadTmtAdminBookings();
    } else {
      await loadTmtAdminOptions();
    }
  }

  async function loadTmtAdminOptions() {
    const tbody = document.querySelector("#tmtOptionsTable tbody");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">Loading quick posting options…</td></tr>`;
    try {
      const res = await apiRequest("/api/tmt/options");
      tmtAdminOptions = Array.isArray(res?.options) ? res.options : [];
      if (!tmtAdminOptions.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">No quick options found. Click "Seed Defaults" or "+ New Option".</td></tr>`;
        return;
      }
      tbody.innerHTML = tmtAdminOptions
        .map(
          (o) => `
          <tr>
            <td><div class="cell-primary">${esc(o.label)}</div></td>
            <td><span class="tmt-admin-tag">${esc(o.modeGroup)}</span></td>
            <td>${formatAudienceSummary(o.targetAudience)}</td>
            <td class="mono-meta">${esc(o.sortOrder)}</td>
            <td>
              <span class="tmt-admin-tag ${o.active ? "is-ok" : "is-warn"}">${o.active ? "Active" : "Paused"}</span>
            </td>
            <td class="num">
              <button type="button" class="btn-ghost" data-tmt-opt-edit="${esc(o.id)}">Edit</button>
              <button type="button" class="btn-ghost" data-tmt-opt-toggle="${esc(o.id)}">${o.active ? "Pause" : "Enable"}</button>
              <button type="button" class="btn-danger-ghost" data-tmt-opt-del="${esc(o.id)}">Delete</button>
            </td>
          </tr>`,
        )
        .join("");
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">${esc(err?.message || "Failed to load options.")}</td></tr>`;
    }
  }

  function openTmtOptionDrawer(existing) {
    const aud = existing?.targetAudience || {};
    const isEdit = Boolean(existing?.id);
    openDrawer(
      isEdit ? "Edit Quick Option" : "New Quick Option",
      "Shown in TMT, TYT, or SIT quick-post buttons",
      `<form id="tmtOptForm" class="tmt-admin-form">
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Label *
            <input name="label" required maxlength="50" value="${esc(existing?.label || "")}" placeholder="e.g. Orientation Hall" />
          </label>
          <label class="tmt-admin-field">Mode Group
            <select name="modeGroup">
              <option value="walk" ${(existing?.modeGroup || "walk") === "walk" ? "selected" : ""}>Walk (TMT &amp; TYT)</option>
              <option value="tmt" ${existing?.modeGroup === "tmt" ? "selected" : ""}>TMT Only</option>
              <option value="tyt" ${existing?.modeGroup === "tyt" ? "selected" : ""}>TYT Only</option>
              <option value="sit" ${existing?.modeGroup === "sit" ? "selected" : ""}>SIT Only</option>
              <option value="both" ${existing?.modeGroup === "both" ? "selected" : ""}>All Modes</option>
            </select>
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Sort Order
            <input name="sortOrder" type="number" value="${esc(existing?.sortOrder ?? 50)}" />
          </label>
          <label class="tmt-admin-field">Status
            <select name="active">
              <option value="true" ${existing?.active !== false ? "selected" : ""}>Active</option>
              <option value="false" ${existing?.active === false ? "selected" : ""}>Paused</option>
            </select>
          </label>
        </div>
        <div class="tmt-admin-audience-box">
          <div class="cell-primary">Audience Personalization (optional, comma-separated)</div>
          <div class="cell-sub">Leave blank so every student sees this button. Fill in any field to personalize for that group (e.g. Years: <code>1, First Year</code>).</div>
          <div class="tmt-admin-grid2">
            <label class="tmt-admin-field">Years
              <input name="years" value="${esc((aud.years || []).join(", "))}" placeholder="e.g. 1, First Year" />
            </label>
            <label class="tmt-admin-field">Roles
              <input name="roles" value="${esc((aud.roles || []).join(", "))}" placeholder="e.g. Student" />
            </label>
          </div>
          <label class="tmt-admin-field">Courses
            <input name="courses" value="${esc((aud.courses || []).join(", "))}" placeholder="e.g. Computer Science, Medicine" />
          </label>
          <div class="tmt-admin-grid2">
            <label class="tmt-admin-field">Institutions
              <input name="institutions" value="${esc((aud.institutions || []).join(", "))}" placeholder="e.g. Moi University" />
            </label>
            <label class="tmt-admin-field">Genders
              <input name="genders" value="${esc((aud.genders || []).join(", "))}" placeholder="e.g. Female, Male" />
            </label>
          </div>
        </div>
        <div class="bar-controls">
          <button type="submit" class="btn-primary">${isEdit ? "Save Changes" : "Create Option"}</button>
        </div>
      </form>`,
    );

    document.getElementById("tmtOptForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const payload = {
        label: String(fd.get("label") || "").trim(),
        modeGroup: String(fd.get("modeGroup") || "walk"),
        sortOrder: Number(fd.get("sortOrder") || 0),
        active: fd.get("active") === "true",
        targetAudience: {
          years: String(fd.get("years") || ""),
          roles: String(fd.get("roles") || ""),
          courses: String(fd.get("courses") || ""),
          institutions: String(fd.get("institutions") || ""),
          genders: String(fd.get("genders") || ""),
        },
      };
      try {
        await apiRequest(isEdit ? `/api/tmt/options/${encodeURIComponent(existing.id)}` : "/api/tmt/options", {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        });
        showToast(isEdit ? "Quick option updated." : "Quick option created.", "ok");
        closeDrawer();
        await loadTmtAdminOptions();
      } catch (err) {
        showToast(err?.message || "Save failed.", "err");
      }
    });
  }

  async function loadTmtAdminVehicles() {
    const tbody = document.querySelector("#tmtVehiclesTable tbody");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">Loading travel vehicles…</td></tr>`;
    try {
      const res = await apiRequest("/api/tmt/vehicles");
      tmtAdminVehicles = Array.isArray(res?.vehicles) ? res.vehicles : [];
      if (!tmtAdminVehicles.length) {
        tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">No matatus or travel vehicles added yet. Click "+ Add Matatu / Vehicle".</td></tr>`;
        return;
      }
      tbody.innerHTML = tmtAdminVehicles
        .map((v) => {
          const depTxt = v.departureAt
            ? new Date(v.departureAt).toLocaleString("en-KE", { dateStyle: "medium", timeStyle: "short" })
            : "—";
          const stCls =
            v.status === "open" || v.status === "boarding"
              ? "is-ok"
              : v.status === "full"
                ? "is-warn"
                : "is-err";
          return `
          <tr>
            <td>
              <div class="cell-primary">${esc(v.vehicleName)}</div>
              <div class="cell-sub">${esc([v.sacco, v.plateNumber].filter(Boolean).join(" · ") || "—")}</div>
            </td>
            <td>
              <div class="cell-primary">${esc(v.routeFrom)} → ${esc(v.routeTo)}</div>
              <div class="cell-sub">${esc(v.pickupPoint || "Pickup TBA")}</div>
            </td>
            <td class="mono-meta">${esc(depTxt)}</td>
            <td>
              <div class="cell-primary">KES ${esc(v.priceKes)}</div>
              <div class="cell-sub">${esc(v.seatsBooked)} / ${esc(v.totalSeats)} booked</div>
            </td>
            <td>
              <div class="cell-primary">${esc(v.paymentMethodLabel || v.paymentMethod)}</div>
              <div class="cell-sub">${esc(v.paymentNumber || "—")}${v.paybillAccount ? ` · Acc: ${esc(v.paybillAccount)}` : ""}</div>
            </td>
            <td><span class="tmt-admin-tag ${stCls}">${esc(v.status)}</span></td>
            <td class="num">
              <button type="button" class="btn-ghost" data-tmt-veh-edit="${esc(v.id)}">Edit</button>
              <button type="button" class="btn-danger-ghost" data-tmt-veh-del="${esc(v.id)}">Delete</button>
            </td>
          </tr>`;
        })
        .join("");
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="7" class="empty-cell">${esc(err?.message || "Failed to load vehicles.")}</td></tr>`;
    }
  }

  function openTmtVehicleDrawer(existing) {
    const isEdit = Boolean(existing?.id);
    openDrawer(
      isEdit ? "Edit Travel Vehicle" : "Add Matatu / Travel Vehicle",
      "Visible to students under TMT → Travel",
      `<form id="tmtVehForm" class="tmt-admin-form">
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Vehicle Name *
            <input name="vehicleName" required maxlength="80" value="${esc(existing?.vehicleName || "")}" placeholder="e.g. Eldoret Express Shuttle" />
          </label>
          <label class="tmt-admin-field">Sacco
            <input name="sacco" maxlength="80" value="${esc(existing?.sacco || "")}" placeholder="e.g. North Rift Sacco" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Plate Number
            <input name="plateNumber" maxlength="24" value="${esc(existing?.plateNumber || "")}" placeholder="e.g. KDK 123A" />
          </label>
          <label class="tmt-admin-field">Status
            <select name="status">
              ${["open", "boarding", "full", "departed", "cancelled"]
                .map((st) => `<option value="${st}" ${(existing?.status || "open") === st ? "selected" : ""}>${st}</option>`)
                .join("")}
            </select>
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">From *
            <input name="routeFrom" required maxlength="80" value="${esc(existing?.routeFrom || "")}" placeholder="e.g. Moi University Main" />
          </label>
          <label class="tmt-admin-field">To *
            <input name="routeTo" required maxlength="80" value="${esc(existing?.routeTo || "")}" placeholder="e.g. Eldoret Town" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Pickup Point
            <input name="pickupPoint" maxlength="120" value="${esc(existing?.pickupPoint || "")}" placeholder="e.g. Stage Gate A" />
          </label>
          <label class="tmt-admin-field">Departure Date &amp; Time *
            <input name="departureAt" type="datetime-local" required value="${esc(toDatetimeLocalValue(existing?.departureAt))}" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Fare per Seat (KES) *
            <input name="priceKes" type="number" min="0" required value="${esc(existing?.priceKes ?? 200)}" />
          </label>
          <label class="tmt-admin-field">Total Seats *
            <input name="totalSeats" type="number" min="1" max="120" required value="${esc(existing?.totalSeats ?? 14)}" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Payment Method
            <select name="paymentMethod">
              <option value="mpesa_till" ${(existing?.paymentMethod || "mpesa_till") === "mpesa_till" ? "selected" : ""}>M-Pesa Buy Goods (Till)</option>
              <option value="mpesa_paybill" ${existing?.paymentMethod === "mpesa_paybill" ? "selected" : ""}>M-Pesa Paybill</option>
              <option value="mpesa_phone" ${existing?.paymentMethod === "mpesa_phone" ? "selected" : ""}>M-Pesa Send Money</option>
              <option value="cash" ${existing?.paymentMethod === "cash" ? "selected" : ""}>Cash on Boarding</option>
            </select>
          </label>
          <label class="tmt-admin-field">Till / Paybill / Phone No.
            <input name="paymentNumber" maxlength="40" value="${esc(existing?.paymentNumber || "")}" placeholder="e.g. 5248912" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Paybill Account (optional)
            <input name="paybillAccount" maxlength="60" value="${esc(existing?.paybillAccount || "")}" placeholder="e.g. Your name / Plate" />
          </label>
          <label class="tmt-admin-field">Driver Name &amp; Phone
            <input name="driverName" maxlength="80" value="${esc(existing?.driverName || "")}" placeholder="e.g. John Kamau" />
          </label>
        </div>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Driver Phone
            <input name="driverPhone" maxlength="30" value="${esc(existing?.driverPhone || "")}" placeholder="e.g. 0712345678" />
          </label>
          <label class="tmt-admin-field">Image URL (optional)
            <input name="imageUrl" maxlength="400" value="${esc(existing?.imageUrl || "")}" placeholder="https://..." />
          </label>
        </div>
        <label class="tmt-admin-field">Notes / Instructions
          <textarea name="notes" rows="2" maxlength="400" placeholder="e.g. Report 15 minutes before departure. Luggage allowed.">${esc(existing?.notes || "")}</textarea>
        </label>
        <div class="bar-controls">
          <button type="submit" class="btn-primary">${isEdit ? "Save Vehicle" : "Add Vehicle"}</button>
        </div>
      </form>`,
    );

    document.getElementById("tmtVehForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      const rawLocal = String(fd.get("departureAt") || "");
      const isoDep = rawLocal ? new Date(rawLocal).toISOString() : "";
      const payload = {
        vehicleName: String(fd.get("vehicleName") || "").trim(),
        sacco: String(fd.get("sacco") || "").trim(),
        plateNumber: String(fd.get("plateNumber") || "").trim(),
        status: String(fd.get("status") || "open"),
        routeFrom: String(fd.get("routeFrom") || "").trim(),
        routeTo: String(fd.get("routeTo") || "").trim(),
        pickupPoint: String(fd.get("pickupPoint") || "").trim(),
        departureAt: isoDep,
        priceKes: Number(fd.get("priceKes") || 0),
        totalSeats: Number(fd.get("totalSeats") || 14),
        paymentMethod: String(fd.get("paymentMethod") || "mpesa_till"),
        paymentNumber: String(fd.get("paymentNumber") || "").trim(),
        paybillAccount: String(fd.get("paybillAccount") || "").trim(),
        driverName: String(fd.get("driverName") || "").trim(),
        driverPhone: String(fd.get("driverPhone") || "").trim(),
        imageUrl: String(fd.get("imageUrl") || "").trim(),
        notes: String(fd.get("notes") || "").trim(),
      };
      try {
        await apiRequest(isEdit ? `/api/tmt/vehicles/${encodeURIComponent(existing.id)}` : "/api/tmt/vehicles", {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        });
        showToast(isEdit ? "Vehicle updated." : "Vehicle added to Travel tab.", "ok");
        closeDrawer();
        await loadTmtAdminVehicles();
      } catch (err) {
        showToast(err?.message || "Save failed.", "err");
      }
    });
  }

  async function loadTmtAdminBookings() {
    const tbody = document.querySelector("#tmtBookingsTable tbody");
    if (!tbody) return;
    tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">Loading bookings…</td></tr>`;
    const filterVal = document.getElementById("tmtBookingStatusFilter")?.value || "";
    try {
      const res = await apiRequest(`/api/tmt/bookings${filterVal ? `?paymentStatus=${encodeURIComponent(filterVal)}` : ""}`);
      tmtAdminBookings = Array.isArray(res?.bookings) ? res.bookings : [];
      if (!tmtAdminBookings.length) {
        tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">No bookings match this filter yet.</td></tr>`;
        return;
      }
      tbody.innerHTML = tmtAdminBookings
        .map((b) => {
          const v = b.vehicle;
          const payCls =
            b.paymentStatus === "verified"
              ? "is-ok"
              : b.paymentStatus === "submitted"
                ? "is-pers"
                : b.paymentStatus === "cancelled"
                  ? "is-err"
                  : "is-warn";
          return `
          <tr>
            <td>
              <div class="cell-primary">@${esc(b.passengerUsername)}</div>
              <div class="cell-sub">${esc(b.passengerPhone || "—")}</div>
            </td>
            <td>
              <div class="cell-primary">${esc(v ? v.vehicleName : "Removed vehicle")}</div>
              <div class="cell-sub">${esc(v ? `${v.routeFrom} → ${v.routeTo}` : "—")}</div>
            </td>
            <td>
              <div class="cell-primary">${esc(b.seatsCount)} seat(s)</div>
              <div class="cell-sub">KES ${esc(b.totalAmount)}</div>
            </td>
            <td class="mono-meta">${esc(b.paymentRef || "—")}</td>
            <td>
              <span class="tmt-admin-tag ${payCls}">${esc(b.paymentStatus)}</span>
              <span class="tmt-admin-tag">${esc(b.bookingStatus)}</span>
            </td>
            <td class="num">
              ${b.bookingStatus !== "cancelled" && b.paymentStatus !== "verified" ? `<button type="button" class="btn-ghost" data-tmt-bk-verify="${esc(b.id)}">Verify Paid</button>` : ""}
              ${b.bookingStatus !== "cancelled" ? `<button type="button" class="btn-danger-ghost" data-tmt-bk-cancel="${esc(b.id)}">Cancel</button>` : ""}
            </td>
          </tr>`;
        })
        .join("");
    } catch (err) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-cell">${esc(err?.message || "Failed to load bookings.")}</td></tr>`;
    }
  }

  document.getElementById("section-tmt-travel")?.addEventListener("click", async (e) => {
    const tabBtn = e.target.closest("[data-tmt-admin-tab]");
    if (tabBtn) {
      switchTmtAdminTab(tabBtn.getAttribute("data-tmt-admin-tab"));
      return;
    }
    if (e.target.closest("#tmtNewOptionBtn")) {
      openTmtOptionDrawer(null);
      return;
    }
    if (e.target.closest("#tmtSeedOptionsBtn")) {
      try {
        const res = await apiRequest("/api/tmt/options/seed", { method: "POST" });
        showToast(res?.seeded ? "Default quick options seeded." : "Options already exist.", "ok");
        await loadTmtAdminOptions();
      } catch (err) {
        showToast(err?.message || "Seed failed.", "err");
      }
      return;
    }
    const optEdit = e.target.closest("[data-tmt-opt-edit]");
    if (optEdit) {
      const id = optEdit.getAttribute("data-tmt-opt-edit");
      const found = tmtAdminOptions.find((x) => x.id === id);
      if (found) openTmtOptionDrawer(found);
      return;
    }
    const optToggle = e.target.closest("[data-tmt-opt-toggle]");
    if (optToggle) {
      const id = optToggle.getAttribute("data-tmt-opt-toggle");
      const found = tmtAdminOptions.find((x) => x.id === id);
      if (!found) return;
      try {
        await apiRequest(`/api/tmt/options/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ active: !found.active }),
        });
        showToast(found.active ? "Option paused." : "Option enabled.", "ok");
        await loadTmtAdminOptions();
      } catch (err) {
        showToast(err?.message || "Update failed.", "err");
      }
      return;
    }
    const armInlineConfirm = (btn, confirmLabel = "Confirm?") => {
      if (btn.getAttribute("data-armed") === "1") return true;
      const orig = btn.textContent;
      btn.setAttribute("data-armed", "1");
      btn.textContent = confirmLabel;
      setTimeout(() => {
        if (btn.getAttribute("data-armed") === "1") {
          btn.removeAttribute("data-armed");
          btn.textContent = orig;
        }
      }, 4000);
      return false;
    };

    const optDel = e.target.closest("[data-tmt-opt-del]");
    if (optDel) {
      const id = optDel.getAttribute("data-tmt-opt-del");
      if (!armInlineConfirm(optDel, "Confirm delete?")) return;
      try {
        await apiRequest(`/api/tmt/options/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Quick option deleted.", "ok");
        await loadTmtAdminOptions();
      } catch (err) {
        showToast(err?.message || "Delete failed.", "err");
      }
      return;
    }
    if (e.target.closest("#tmtNewVehicleBtn")) {
      openTmtVehicleDrawer(null);
      return;
    }
    const vehEdit = e.target.closest("[data-tmt-veh-edit]");
    if (vehEdit) {
      const id = vehEdit.getAttribute("data-tmt-veh-edit");
      const found = tmtAdminVehicles.find((x) => x.id === id);
      if (found) openTmtVehicleDrawer(found);
      return;
    }
    const vehDel = e.target.closest("[data-tmt-veh-del]");
    if (vehDel) {
      const id = vehDel.getAttribute("data-tmt-veh-del");
      if (!armInlineConfirm(vehDel, "Confirm delete?")) return;
      try {
        await apiRequest(`/api/tmt/vehicles/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Vehicle deleted.", "ok");
        await loadTmtAdminVehicles();
      } catch (err) {
        showToast(err?.message || "Delete failed.", "err");
      }
      return;
    }
    const bkVerify = e.target.closest("[data-tmt-bk-verify]");
    if (bkVerify) {
      const id = bkVerify.getAttribute("data-tmt-bk-verify");
      try {
        await apiRequest(`/api/tmt/bookings/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ paymentStatus: "verified", bookingStatus: "confirmed" }),
        });
        showToast("Payment marked as verified.", "ok");
        await loadTmtAdminBookings();
      } catch (err) {
        showToast(err?.message || "Update failed.", "err");
      }
      return;
    }
    const bkCancel = e.target.closest("[data-tmt-bk-cancel]");
    if (bkCancel) {
      const id = bkCancel.getAttribute("data-tmt-bk-cancel");
      if (!armInlineConfirm(bkCancel, "Confirm cancel?")) return;
      try {
        await apiRequest(`/api/tmt/bookings/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body: JSON.stringify({ paymentStatus: "cancelled", bookingStatus: "cancelled" }),
        });
        showToast("Booking cancelled and seats released.", "ok");
        await loadTmtAdminBookings();
      } catch (err) {
        showToast(err?.message || "Cancel failed.", "err");
      }
    }
  });

  document.getElementById("tmtBookingStatusFilter")?.addEventListener("change", () => {
    loadTmtAdminBookings();
  });

  /* ---------- Roles, Feature Permissions & Sandbox Test Account ---------- */
  let cachedUserRoles = [];
  let cachedFeaturePermDefs = [];
  let cachedTestAccount = null;

  async function loadRolesSection() {
    const rolesPanel = document.getElementById("rolesTabPanel");
    const testerPanel = document.getElementById("testerTabPanel");
    const isTester = testerPanel && !testerPanel.hidden;
    await loadAdminUserRoles();
    if (isTester) {
      await loadAdminTestAccount();
    }
    loadedSections.add("roles");
  }

  async function loadAdminUserRoles() {
    try {
      const data = await apiRequest("/api/roles");
      cachedUserRoles = Array.isArray(data.roles) ? data.roles : [];
      cachedFeaturePermDefs = Array.isArray(data.permissionDefs) ? data.permissionDefs : [];
      renderAdminUserRolesTable();
    } catch (err) {
      setTableBody("rolesConfigTable", `<tr><td colspan="7" class="empty-cell">${esc(err.message)}</td></tr>`);
      showToast(err.message, "err");
    }
  }

  function renderAdminUserRolesTable() {
    if (!cachedUserRoles.length) {
      setTableBody("rolesConfigTable", '<tr><td colspan="7" class="empty-cell">No roles found. Click "Seed Defaults" to create the standard roles.</td></tr>');
      return;
    }
    const permLabelMap = new Map(cachedFeaturePermDefs.map((d) => [d.key, d.label]));
    setTableBody(
      "rolesConfigTable",
      cachedUserRoles
        .map((r) => {
          const isLocked = r.key === "admin" || r.key === "founder";
          const signupBadge = r.showOnSignup && !isLocked
            ? '<span class="tone-ok">Shown</span>'
            : '<span class="tone-muted">Hidden</span>';
          const permCount = Array.isArray(r.permissions) ? r.permissions.length : 0;
          const topPerms = (r.permissions || [])
            .slice(0, 3)
            .map((k) => permLabelMap.get(k) || k)
            .join(", ");
          const extra = permCount > 3 ? ` +${permCount - 3}` : "";
          return `
            <tr>
              <td>
                <div class="cell-primary">${esc(r.name)}${r.isSystem ? ' <span class="mono-meta" style="font-size:0.68rem;">(system)</span>' : ""}</div>
                ${r.description ? `<div class="mono-meta">${esc(r.description)}</div>` : ""}
              </td>
              <td>${esc(r.signupLabel || r.name)}</td>
              <td class="mono-meta">${esc(r.signupProfileMode || "simple")}</td>
              <td>${signupBadge}</td>
              <td class="num">${fmtNum(r.userCount || 0)}</td>
              <td class="mono-meta">${permCount ? esc(topPerms + extra) : "None"}</td>
              <td class="num" style="white-space:nowrap;">
                <button type="button" class="btn-ghost" data-role-edit="${esc(r.id)}">Edit</button>
                ${!r.isSystem ? `<button type="button" class="btn-ghost tone-err" data-role-del="${esc(r.id)}">Delete</button>` : ""}
              </td>
            </tr>`;
        })
        .join("")
    );
  }

  function openRoleConfigDrawer(role = null) {
    const isEdit = Boolean(role && role.id);
    const isLocked = isEdit && (role.key === "admin" || role.key === "founder");
    const selectedPerms = new Set(Array.isArray(role?.permissions) ? role.permissions : ["travel_view", "travel_book", "tmt_post", "posts_create"]);
    const groups = new Map();
    for (const def of cachedFeaturePermDefs) {
      const g = def.group || "Features";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(def);
    }
    const permCheckboxes = Array.from(groups.entries())
      .map(
        ([groupName, defs]) => `
        <div style="margin-bottom:12px;">
          <div class="mono-meta" style="font-weight:700;margin-bottom:6px;">${esc(groupName)}</div>
          <div style="display:flex;flex-direction:column;gap:6px;">
            ${defs
              .map(
                (d) => `
              <label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer;font-size:0.84rem;">
                <input type="checkbox" name="rolePerm" value="${esc(d.key)}"${selectedPerms.has(d.key) ? " checked" : ""} style="margin-top:3px;" />
                <span><strong>${esc(d.label)}</strong><br/><span class="mono-meta">${esc(d.description || "")}</span></span>
              </label>`
              )
              .join("")}
          </div>
        </div>`
      )
      .join("");

    openDrawer(
      isEdit ? `Edit Role: ${role.name}` : "Create User Role",
      isEdit ? `key: ${role.key}` : "Defines signup option & JWT permissions",
      `
      <form id="roleConfigDrawerForm" class="tmt-admin-form">
        <label class="tmt-admin-field">Role Name
          <input type="text" name="name" maxlength="48" required value="${esc(role?.name || "")}"${isEdit && role.isSystem ? " disabled" : ""} placeholder="e.g. Travel Operator" />
        </label>
        <label class="tmt-admin-field">Signup Dropdown Label
          <input type="text" name="signupLabel" maxlength="80" required value="${esc(role?.signupLabel || "")}" placeholder="e.g. Travel / Matatu Operator (VNR)" />
        </label>
        <label class="tmt-admin-field">Short Description
          <input type="text" name="description" maxlength="220" value="${esc(role?.description || "")}" placeholder="What this role is for" />
        </label>
        <div class="tmt-admin-grid2">
          <label class="tmt-admin-field">Signup Profile Steps
            <select name="signupProfileMode">
              <option value="simple"${(role?.signupProfileMode || "simple") === "simple" ? " selected" : ""}>Simple (Org / Channel)</option>
              <option value="student"${role?.signupProfileMode === "student" ? " selected" : ""}>Student (Course &amp; Year)</option>
              <option value="lecturer"${role?.signupProfileMode === "lecturer" ? " selected" : ""}>Lecturer (Subject &amp; Exp)</option>
              <option value="department"${role?.signupProfileMode === "department" ? " selected" : ""}>Department Worker</option>
              <option value="experience"${role?.signupProfileMode === "experience" ? " selected" : ""}>Experience Years</option>
            </select>
          </label>
          <label class="tmt-admin-field">Sort Order
            <input type="number" name="sortOrder" value="${esc(role?.sortOrder ?? 65)}" />
          </label>
        </div>
        <div style="display:flex;gap:18px;flex-wrap:wrap;">
          <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;cursor:pointer;">
            <input type="checkbox" name="showOnSignup"${role ? (role.showOnSignup && !isLocked ? " checked" : "") : " checked"}${isLocked ? " disabled" : ""} />
            <span>Show on signup page</span>
          </label>
          <label style="display:flex;align-items:center;gap:8px;font-size:0.86rem;cursor:pointer;">
            <input type="checkbox" name="active"${role ? (role.active !== false ? " checked" : "") : " checked"}${isLocked ? " disabled" : ""} />
            <span>Active</span>
          </label>
        </div>
        <div style="border-top:1px solid var(--border, rgba(255,255,255,0.08));padding-top:12px;">
          <div style="font-weight:700;font-size:0.88rem;margin-bottom:8px;">Feature Permissions (Zero-Latency JWT)</div>
          ${permCheckboxes}
        </div>
        <div style="display:flex;justify-content:flex-end;gap:8px;padding-top:8px;">
          <button type="button" class="btn-secondary" id="cancelRoleDrawerBtn">Cancel</button>
          <button type="submit" class="btn-primary">${isEdit ? "Save Role" : "Create Role"}</button>
        </div>
      </form>
      `
    );

    document.getElementById("cancelRoleDrawerBtn")?.addEventListener("click", closeDrawer);
    document.getElementById("roleConfigDrawerForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const fd = new FormData(form);
      const permissions = fd.getAll("rolePerm").map(String);
      const payload = {
        signupLabel: String(fd.get("signupLabel") || "").trim(),
        description: String(fd.get("description") || "").trim(),
        signupProfileMode: String(fd.get("signupProfileMode") || "simple"),
        sortOrder: Number(fd.get("sortOrder") || 0),
        showOnSignup: isLocked ? false : Boolean(form.querySelector('[name="showOnSignup"]')?.checked),
        active: isLocked ? true : Boolean(form.querySelector('[name="active"]')?.checked),
        permissions,
      };
      if (!isEdit || !role.isSystem) {
        payload.name = String(fd.get("name") || "").trim();
      }
      try {
        const path = isEdit ? `/api/roles/${encodeURIComponent(role.id)}` : "/api/roles";
        await apiRequest(path, {
          method: isEdit ? "PATCH" : "POST",
          body: JSON.stringify(payload),
        });
        showToast(isEdit ? "Role updated & permission cache refreshed." : "Role created.", "ok");
        closeDrawer();
        await loadAdminUserRoles();
      } catch (err) {
        showToast(err?.message || "Failed to save role.", "err");
      }
    });
  }

  async function loadAdminTestAccount() {
    try {
      const data = await apiRequest("/api/test-account");
      cachedTestAccount = data.testAccount || null;
      const roles = Array.isArray(data.roles) ? data.roles : cachedUserRoles;
      const roleSelect = document.getElementById("testAccRole");
      if (roleSelect) {
        roleSelect.innerHTML = roles
          .map((r) => `<option value="${esc(r.name)}">${esc(r.name)}</option>`)
          .join("");
      }
      const badge = document.getElementById("testAccountBadge");
      const summary = document.getElementById("testAccountSummary");
      const pwLabel = document.getElementById("testAccPasswordLabel");
      const pwInput = document.getElementById("testAccPassword");

      if (cachedTestAccount) {
        if (badge) {
          badge.className = "tone-ok";
          badge.textContent = "Active";
        }
        if (summary) {
          summary.textContent = `Current login: @${cachedTestAccount.username} · Role: ${cachedTestAccount.role} · Last login: ${cachedTestAccount.lastLogin ? fmtTime(cachedTestAccount.lastLogin) : "Never"}`;
        }
        document.getElementById("testAccUsername").value = cachedTestAccount.username || "";
        document.getElementById("testAccEmail").value = cachedTestAccount.email || "";
        document.getElementById("testAccPhone").value = cachedTestAccount.phone || "";
        document.getElementById("testAccInstitution").value = cachedTestAccount.institution || "Moi University";
        if (roleSelect) roleSelect.value = cachedTestAccount.role || "Student";
        if (pwLabel) pwLabel.textContent = "New Password (optional, 6–12 chars)";
        if (pwInput) {
          pwInput.required = false;
          pwInput.value = "";
          pwInput.placeholder = "Leave blank to keep current password";
        }
      } else {
        if (badge) {
          badge.className = "tone-warn";
          badge.textContent = "Not created yet";
        }
        if (summary) {
          summary.textContent = "Set a username, role, and initial password below to create your reusable sandbox login.";
        }
        if (!document.getElementById("testAccUsername").value) {
          document.getElementById("testAccUsername").value = "mmun_tester";
        }
        if (!document.getElementById("testAccEmail").value) {
          document.getElementById("testAccEmail").value = "tester@mmun.local";
        }
        if (!document.getElementById("testAccPhone").value) {
          document.getElementById("testAccPhone").value = "0700000000";
        }
        if (!document.getElementById("testAccInstitution").value) {
          document.getElementById("testAccInstitution").value = "Moi University";
        }
        if (pwLabel) pwLabel.textContent = "Initial Password (required, 6–12 chars)";
        if (pwInput) {
          pwInput.required = true;
          pwInput.placeholder = "Choose a password (6–12 chars)";
        }
      }
      updateTestAccountPermPreview(roles);
    } catch (err) {
      showToast(err?.message || "Failed to load test account.", "err");
    }
  }

  function updateTestAccountPermPreview(rolesList = cachedUserRoles) {
    const roleSelect = document.getElementById("testAccRole");
    const preview = document.getElementById("testAccPermPreview");
    if (!roleSelect || !preview) return;
    const match = (rolesList || []).find((r) => r.name === roleSelect.value);
    const perms = match && Array.isArray(match.permissions) ? match.permissions : [];
    preview.textContent = perms.length
      ? `Permissions on login: ${perms.join(", ")}`
      : "No extra feature permissions assigned to this role.";
  }

  document.getElementById("testAccRole")?.addEventListener("change", () => {
    updateTestAccountPermPreview();
  });

  document.querySelectorAll("[data-roles-subtab]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const target = btn.getAttribute("data-roles-subtab");
      document.querySelectorAll("[data-roles-subtab]").forEach((b) => b.classList.toggle("is-active", b === btn));
      const rolesPanel = document.getElementById("rolesTabPanel");
      const testerPanel = document.getElementById("testerTabPanel");
      if (rolesPanel) rolesPanel.hidden = target !== "roles";
      if (testerPanel) testerPanel.hidden = target !== "tester";
      if (target === "tester") await loadAdminTestAccount();
      else await loadAdminUserRoles();
    });
  });

  document.getElementById("newRoleBtn")?.addEventListener("click", () => openRoleConfigDrawer(null));

  document.getElementById("seedDefaultRolesBtn")?.addEventListener("click", async () => {
    try {
      const data = await apiRequest("/api/roles/seed", { method: "POST" });
      showToast(`Default roles verified (${data.count} total).`, "ok");
      await loadAdminUserRoles();
    } catch (err) {
      showToast(err?.message || "Failed to seed roles.", "err");
    }
  });

  document.getElementById("rolesConfigTable")?.addEventListener("click", async (e) => {
    const editBtn = e.target.closest("[data-role-edit]");
    if (editBtn) {
      const id = editBtn.getAttribute("data-role-edit");
      const found = cachedUserRoles.find((r) => r.id === id);
      if (found) openRoleConfigDrawer(found);
      return;
    }
    const delBtn = e.target.closest("[data-role-del]");
    if (delBtn) {
      const id = delBtn.getAttribute("data-role-del");
      if (!armInlineConfirm(delBtn, "Confirm delete?")) return;
      try {
        await apiRequest(`/api/roles/${encodeURIComponent(id)}`, { method: "DELETE" });
        showToast("Role deleted.", "ok");
        await loadAdminUserRoles();
      } catch (err) {
        showToast(err?.message || "Delete failed.", "err");
      }
    }
  });

  document.getElementById("testAccountForm")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const saveBtn = document.getElementById("saveTestAccBtn");
    const payload = {
      username: (document.getElementById("testAccUsername")?.value || "").trim(),
      email: (document.getElementById("testAccEmail")?.value || "").trim(),
      phone: (document.getElementById("testAccPhone")?.value || "").trim(),
      role: document.getElementById("testAccRole")?.value || "Student",
      institution: (document.getElementById("testAccInstitution")?.value || "").trim(),
      password: document.getElementById("testAccPassword")?.value || "",
    };
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = "Saving…";
    }
    try {
      const data = await apiRequest("/api/test-account", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      showToast(
        data.passwordChanged
          ? `Test account @${data.testAccount.username} saved with new password (${data.testAccount.role}).`
          : `Test account @${data.testAccount.username} updated to ${data.testAccount.role}.`,
        "ok"
      );
      await loadAdminTestAccount();
    } catch (err) {
      showToast(err?.message || "Failed to save test account.", "err");
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = "Save Test Account";
      }
    }
  });

  /* ---------- Coins, Free Credits & Payment Settings ---------- */
  let coinPackRows = [];
  let clearCoinSecretFlag = false;

  function renderCoinPackRows() {
    const tbody = document.getElementById("coinPacksEditorBody");
    if (!tbody) return;
    const currency = (document.getElementById("coinCfgCurrency")?.value || "KES").trim().toUpperCase() || "KES";
    tbody.innerHTML = "";

    coinPackRows.forEach((pack, idx) => {
      const tr = document.createElement("tr");
      const rate = pack.coins > 0 && pack.amountMajor > 0 ? (Number(pack.amountMajor) / Number(pack.coins)).toFixed(2) : "—";

      const makeInput = (type, value, attrs = {}, onInput) => {
        const inp = document.createElement("input");
        inp.type = type;
        if (type === "checkbox") inp.checked = Boolean(value);
        else inp.value = value ?? "";
        Object.entries(attrs).forEach(([k, v]) => inp.setAttribute(k, String(v)));
        inp.addEventListener(type === "checkbox" ? "change" : "input", (e) => onInput(e.target));
        return inp;
      };

      const tdName = document.createElement("td");
      tdName.appendChild(makeInput("text", pack.name, { maxlength: 32, placeholder: "Pack name" }, (el) => {
        coinPackRows[idx].name = el.value;
      }));

      const tdCoins = document.createElement("td");
      const tdRate = document.createElement("td");
      tdRate.className = "mono-meta";
      tdRate.textContent = rate === "—" ? "—" : `${currency} ${rate}/c`;

      tdCoins.appendChild(makeInput("number", pack.coins, { min: 1, max: 100000, step: 1 }, (el) => {
        coinPackRows[idx].coins = Math.max(1, Math.floor(Number(el.value) || 0));
        const r = coinPackRows[idx].coins > 0 && coinPackRows[idx].amountMajor > 0
          ? (coinPackRows[idx].amountMajor / coinPackRows[idx].coins).toFixed(2)
          : "—";
        tdRate.textContent = r === "—" ? "—" : `${currency} ${r}/c`;
      }));

      const tdPrice = document.createElement("td");
      tdPrice.appendChild(makeInput("number", pack.amountMajor, { min: 1, step: "0.01" }, (el) => {
        coinPackRows[idx].amountMajor = Math.max(0, Number(el.value) || 0);
        const r = coinPackRows[idx].coins > 0 && coinPackRows[idx].amountMajor > 0
          ? (coinPackRows[idx].amountMajor / coinPackRows[idx].coins).toFixed(2)
          : "—";
        tdRate.textContent = r === "—" ? "—" : `${currency} ${r}/c`;
      }));

      const tdTag = document.createElement("td");
      tdTag.appendChild(makeInput("text", pack.tagline, { maxlength: 48, placeholder: "e.g. 10 first chats" }, (el) => {
        coinPackRows[idx].tagline = el.value;
      }));

      const tdBadge = document.createElement("td");
      tdBadge.appendChild(makeInput("text", pack.badge, { maxlength: 20, placeholder: "Optional" }, (el) => {
        coinPackRows[idx].badge = el.value;
      }));

      const tdLive = document.createElement("td");
      tdLive.appendChild(makeInput("checkbox", pack.active !== false, { "aria-label": "Show pack in wallet" }, (el) => {
        coinPackRows[idx].active = el.checked;
      }));

      const tdDel = document.createElement("td");
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "btn-ghost";
      delBtn.textContent = "×";
      delBtn.title = "Remove pack";
      delBtn.addEventListener("click", () => {
        if (coinPackRows.length <= 1) {
          showToast("Keep at least one coin pack.", "err");
          return;
        }
        coinPackRows.splice(idx, 1);
        renderCoinPackRows();
      });
      tdDel.appendChild(delBtn);

      tr.append(tdName, tdCoins, tdPrice, tdTag, tdBadge, tdRate, tdLive, tdDel);
      tbody.appendChild(tr);
    });
  }

  function applyCoinsConfigToUI(cfg, stats = null, recentTx = null) {
    if (!cfg) return;
    const setVal = (id, v) => {
      const el = document.getElementById(id);
      if (el) el.value = v ?? "";
    };
    setVal("coinCfgCurrency", cfg.currency || "KES");
    setVal("coinCfgInterestCost", cfg.interestCostCoins ?? 1);
    setVal("coinCfgDmCost", cfg.dmUnlockCostCoins ?? 3);
    setVal("coinCfgInitInterests", cfg.initialFreeInterests ?? 5);
    setVal("coinCfgDailyInterests", cfg.dailyFreeInterests ?? 1);
    setVal("coinCfgInitContacts", cfg.initialFreeNewContacts ?? 1);
    setVal("coinCfgDailyContacts", cfg.dailyFreeNewContacts ?? 0);
    setVal("coinCfgPublicKey", cfg.publicKey || "");
    setVal("coinCfgCallbackUrl", cfg.callbackUrl || "");
    setVal("coinCfgWebhookUrl", cfg.webhookUrl || "");
    setVal("coinCfgSecretKey", "");
    clearCoinSecretFlag = false;

    const badge = document.getElementById("coinsAdminConnBadge");
    if (badge) {
      badge.className = `coins-admin-pill ${cfg.checkoutEnabled ? "is-ok" : "is-warn"}`;
      badge.textContent = cfg.checkoutEnabled ? "Checkout Live" : "Needs Secret Key";
    }
    const hint = document.getElementById("coinCfgSecretHint");
    if (hint) {
      hint.textContent = cfg.hasSecretKey ? `(saved: ${cfg.secretHint || "••••"})` : "(not set)";
    }
    const srcEl = document.getElementById("coinCfgSecretSource");
    if (srcEl) {
      srcEl.textContent =
        cfg.secretSource === "admin"
          ? "Saved in Admin (encrypted)"
          : cfg.secretSource === "env"
            ? "Loaded from server env"
            : "Not configured yet";
    }
    const clearBtn = document.getElementById("coinCfgClearSecretBtn");
    if (clearBtn) clearBtn.hidden = cfg.secretSource !== "admin";
    const encWarn = document.getElementById("coinCfgEncryptWarn");
    if (encWarn) encWarn.hidden = Boolean(cfg.canSaveSecrets);

    const updatedEl = document.getElementById("coinCfgUpdatedMeta");
    if (updatedEl) {
      updatedEl.textContent = cfg.updatedAt
        ? `Last saved ${new Date(cfg.updatedAt).toLocaleString()} by ${cfg.updatedBy || "admin"}`
        : "Using defaults";
    }

    coinPackRows = Array.isArray(cfg.packages) ? cfg.packages.map((p) => ({ ...p })) : [];
    renderCoinPackRows();

    if (stats) {
      const cur = cfg.currency || "KES";
      const revEl = document.getElementById("coinsKpiRevenue");
      if (revEl) revEl.textContent = `${cur} ${Number(stats.revenueMajor || 0).toLocaleString()}`;
      const purchEl = document.getElementById("coinsKpiPurchases");
      if (purchEl) purchEl.textContent = `${stats.successfulPurchases || 0} completed top-ups`;
      const soldEl = document.getElementById("coinsKpiSold");
      if (soldEl) soldEl.textContent = Number(stats.coinsSold || 0).toLocaleString();
      const packsEl = document.getElementById("coinsKpiPacks");
      if (packsEl) packsEl.textContent = String(stats.activePackages ?? coinPackRows.length);
      const pendEl = document.getElementById("coinsKpiPending");
      if (pendEl) pendEl.textContent = String(stats.pendingPurchases || 0);
    }

    if (Array.isArray(recentTx)) {
      const body = document.getElementById("coinsAdminTxBody");
      if (!body) return;
      if (!recentTx.length) {
        body.innerHTML = '<tr><td colspan="6" class="empty-cell">No coin activity yet.</td></tr>';
        return;
      }
      body.innerHTML = "";
      recentTx.forEach((tx) => {
        const tr = document.createElement("tr");
        const kindLabel =
          tx.kind === "purchase"
            ? "Top-Up"
            : tx.kind === "spend_interest"
              ? `Interest${tx.targetUser ? ` → ${tx.targetUser}` : ""}`
              : tx.kind === "spend_dm_unlock"
                ? `Chat Unlock${tx.targetUser ? ` → ${tx.targetUser}` : ""}`
                : "Grant";
        const amountText =
          tx.kind === "purchase" && Number(tx.amountMinor) > 0
            ? `${tx.currency || cfg.currency} ${(Number(tx.amountMinor) / 100).toLocaleString()}`
            : "—";
        const cells = [
          tx.username || "—",
          kindLabel,
          tx.status || "—",
          `${Number(tx.coinsDelta) > 0 ? "+" : ""}${tx.coinsDelta ?? 0}`,
          amountText,
          tx.createdAt ? new Date(tx.createdAt).toLocaleString() : "—",
        ];
        cells.forEach((val, idx) => {
          const td = document.createElement("td");
          if (idx === 3 || idx === 4) td.className = "num";
          td.textContent = String(val);
          tr.appendChild(td);
        });
        body.appendChild(tr);
      });
    }
  }

  async function loadCoinsSection() {
    try {
      const data = await apiRequest("/api/coins-config");
      applyCoinsConfigToUI(data.config, data.stats, data.recentTransactions);
      loadedSections.add("coins");
    } catch (err) {
      showToast(err?.message || "Could not load coin settings.", "err");
    }
  }

  document.getElementById("addCoinPackBtn")?.addEventListener("click", () => {
    coinPackRows.push({
      id: `pack_${Date.now().toString(36)}`,
      name: "New Pack",
      coins: 50,
      amountMajor: 200,
      tagline: "",
      badge: "",
      active: true,
      sortOrder: coinPackRows.length,
    });
    renderCoinPackRows();
  });

  document.getElementById("coinCfgCurrency")?.addEventListener("input", () => renderCoinPackRows());

  document.getElementById("coinCfgClearSecretBtn")?.addEventListener("click", (e) => {
    const btn = e.currentTarget;
    if (!armInlineConfirm(btn, "Confirm clear?")) return;
    clearCoinSecretFlag = true;
    const hint = document.getElementById("coinCfgSecretHint");
    if (hint) hint.textContent = "(will clear on save)";
    showToast("Secret key marked to clear — click Save Changes.", "ok");
  });

  document.getElementById("coinCfgCopyWebhookBtn")?.addEventListener("click", async () => {
    const input = document.getElementById("coinCfgWebhookUrl");
    const val = input?.value || "";
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast("Webhook URL copied.", "ok");
    } catch {
      input.select();
      showToast("Select and copy the Webhook URL.", "ok");
    }
  });

  document.getElementById("saveCoinsConfigBtn")?.addEventListener("click", async () => {
    const btn = document.getElementById("saveCoinsConfigBtn");
    const payload = {
      currency: (document.getElementById("coinCfgCurrency")?.value || "KES").trim().toUpperCase(),
      interestCostCoins: Number(document.getElementById("coinCfgInterestCost")?.value ?? 1),
      dmUnlockCostCoins: Number(document.getElementById("coinCfgDmCost")?.value ?? 3),
      initialFreeInterests: Number(document.getElementById("coinCfgInitInterests")?.value ?? 5),
      dailyFreeInterests: Number(document.getElementById("coinCfgDailyInterests")?.value ?? 1),
      initialFreeNewContacts: Number(document.getElementById("coinCfgInitContacts")?.value ?? 1),
      dailyFreeNewContacts: Number(document.getElementById("coinCfgDailyContacts")?.value ?? 0),
      paymentSecretKey: (document.getElementById("coinCfgSecretKey")?.value || "").trim(),
      clearSecretKey: clearCoinSecretFlag,
      paymentPublicKey: (document.getElementById("coinCfgPublicKey")?.value || "").trim(),
      callbackUrl: (document.getElementById("coinCfgCallbackUrl")?.value || "").trim(),
      packages: coinPackRows.map((p, i) => ({ ...p, sortOrder: i })),
    };
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Saving…";
    }
    try {
      const data = await apiRequest("/api/coins-config", {
        method: "PUT",
        body: JSON.stringify(payload),
      });
      applyCoinsConfigToUI(data.config);
      showToast("Coins & pricing updated live.", "ok");
      await loadCoinsSection();
    } catch (err) {
      showToast(err?.message || "Unlock Audit Mode to save changes.", "err");
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Save Changes";
      }
    }
  });
})();
