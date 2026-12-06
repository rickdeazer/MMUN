/* ============================================================
   jobs.js — MMUN Opportunities & MABS Campus Marketplace
   ============================================================ */

"use strict";

(() => {
  const THEME_MODES = ["purple-dark", "purple-light", "simple-dark", "simple-light"];

  const SEED_JOBS = [
    {
      id: "job-stratech-mobile",
      title: "Mobile App Developer Internship",
      company: "Stratech Kenya",
      type: "Internship",
      location: "Nairobi · Remote OK",
      pay: "KSh 32,000 / mo",
      deadline: "2026-02-05",
      postedLabel: "3 days ago",
      applicants: 142,
      skills: ["Flutter", "Firebase", "Riverpod"],
      description:
        "6-month paid internship with a clear path to full-time. Work on real Flutter & Firebase production builds alongside senior mobile engineers.",
      image: "/Assets/jobs/job_mobile_dev_1796402072854.jpg",
      owner: "Stratech Kenya",
      avatar: "/mediafiles/boynguitar.png",
      createdAt: 1764800000000,
    },
    {
      id: "job-campusvibe-creator",
      title: "Social Media Content Creator",
      company: "CampusVibe Media",
      type: "Part-time",
      location: "On-Campus Preferred",
      pay: "KSh 800 – 1,200 / reel",
      deadline: "2026-01-31",
      postedLabel: "5 days ago",
      applicants: 87,
      skills: ["Reels", "TikTok", "Canva", "CapCut"],
      description:
        "Produce short-form campus reels and event highlights for student brands. Flexible 15–20 hrs/week built around your lecture timetable.",
      image: "/Assets/jobs/job_content_creator_1796402073898.jpg",
      owner: "CampusVibe Media",
      avatar: "/mediafiles/profileOfagirl.jpg",
      createdAt: 1764700000000,
    },
    {
      id: "job-moi-ict-attachment",
      title: "Campus Network & Systems Attachment",
      company: "Eldoret ICT Lab",
      type: "Attachment",
      location: "Eldoret · On-Site",
      pay: "KSh 18,000 stipend",
      deadline: "2026-03-10",
      postedLabel: "2 days ago",
      applicants: 54,
      skills: ["Linux", "MikroTik", "Helpdesk", "LAN"],
      description:
        "12-week industrial attachment supporting campus Wi-Fi access points, Ubuntu lab imaging, and student workstation diagnostics.",
      image: "",
      owner: "Eldoret ICT Lab",
      avatar: "/mediafiles/MMUNlogo_production.png",
      createdAt: 1764850000000,
    },
    {
      id: "job-peer-tutor-cs",
      title: "Algorithms & Discrete Math Peer Tutor",
      company: "Academic Guild",
      type: "Campus Gig",
      location: "Science Complex / Online",
      pay: "KSh 650 / hour",
      deadline: "2026-02-20",
      postedLabel: "1 day ago",
      applicants: 29,
      skills: ["Data Structures", "C++", "Python"],
      description:
        "Lead small-group CAT revision clinics twice a week for 1st and 2nd year Computing cohorts. Evening slots after 4 PM.",
      image: "",
      owner: "Academic Guild",
      avatar: "/mediafiles/darkgirl.jpg",
      createdAt: 1764880000000,
    },
  ];

  const SEED_MABS = [
    {
      id: "mabs-macbook-m1",
      intent: "For Sale",
      category: "Electronics",
      title: "MacBook Air M1 2020 · 16GB / 512GB",
      price: 95000,
      negotiable: true,
      condition: "Like New",
      location: "Nairobi CBD / Main Gate",
      description:
        "Excellent condition, 92% battery health, original MagSafe/USB-C charger and box included. Ready for coding and video editing.",
      image: "/Assets/jobs/mabs_macbook_air_1796402073527.jpg",
      seller: "Kiptoo_tech",
      avatar: "/mediafiles/boynguitar.png",
      tradesCount: 38,
      verified: true,
      status: "Available",
      createdAt: 1764870000000,
    },
    {
      id: "mabs-wanted-laptop",
      intent: "Wanted",
      category: "Electronics",
      title: "Wanted: Reliable Second-hand Laptop (Core i5+)",
      price: 45000,
      negotiable: true,
      condition: "Any Clean",
      location: "Nairobi / Main Campus",
      description:
        "Need a clean laptop for coursework and Android Studio (minimum i5 8th gen, 8GB RAM, SSD). Cash / M-Pesa ready on inspection.",
      image: "",
      seller: "Aisha254",
      avatar: "/mediafiles/profileOfagirl.jpg",
      tradesCount: 14,
      verified: true,
      status: "Active Request",
      createdAt: 1764860000000,
    },
    {
      id: "mabs-textbooks-calc",
      intent: "For Sale",
      category: "Books",
      title: "CS & Engineering Textbook Bundle + Casio fx-991EX",
      price: 3800,
      negotiable: true,
      condition: "Used · Clean",
      location: "Student Centre",
      description:
        "Introduction to Algorithms, Engineering Mathematics (Stroud), and genuine Casio fx-991EX scientific calculator. Buy bundle or individual.",
      image: "/Assets/jobs/mabs_textbooks_calc_1796402073808.jpg",
      seller: "Brian_O",
      avatar: "/mediafiles/darkishImagegirl.jpg",
      tradesCount: 9,
      verified: true,
      status: "Available",
      createdAt: 1764840000000,
    },
    {
      id: "mabs-mini-fridge",
      intent: "For Sale",
      category: "Hostel",
      title: "Compact 45L Dorm Mini Fridge + Electric Kettle",
      price: 11500,
      negotiable: true,
      condition: "Like New",
      location: "Hostel K · Block B",
      description:
        "Graduating clearance deal: low-power 45L bedside mini fridge paired with 1.8L stainless kettle. Whisper-quiet for shared rooms.",
      image: "/Assets/jobs/mabs_hostel_fridge_1796402074218.jpg",
      seller: "MercyW",
      avatar: "/mediafiles/africanGirl.jpg",
      tradesCount: 21,
      verified: true,
      status: "Available",
      createdAt: 1764830000000,
    },
    {
      id: "mabs-anc-headphones",
      intent: "For Sale",
      category: "Electronics",
      title: "Wireless ANC Study Headphones + USB-C Cable",
      price: 4200,
      negotiable: false,
      condition: "Like New",
      location: "Library Steps",
      description:
        "35-hour battery life, crisp active noise cancellation for quiet library revision and late-night lecture recordings.",
      image: "/Assets/jobs/mabs_studio_headphones_1796402074074.jpg",
      seller: "ZedBeats",
      avatar: "/mediafiles/smiling-cheerful-dark-skinned-young-boy-stylish-spectacles-getting-ready-jump-before-camera.jpg",
      tradesCount: 16,
      verified: true,
      status: "Available",
      createdAt: 1764820000000,
    },
    {
      id: "mabs-service-printing",
      intent: "Service",
      category: "Services",
      title: "Same-Day Assignment Printing, Binding & OS Setup",
      price: 150,
      negotiable: true,
      condition: "Service",
      location: "Stage Shops / Hostel Delivery",
      description:
        "Spiral binding, color project reports, dual-boot Ubuntu/Windows installs, and SSD upgrades for fellow comrades.",
      image: "",
      seller: "TechDesk_KE",
      avatar: "/mediafiles/defaultProfile.png",
      tradesCount: 64,
      verified: true,
      status: "Open Daily",
      createdAt: 1764810000000,
    },
  ];

  const SEED_APPLICATIONS = [
    {
      jobId: "job-stratech-mobile",
      appliedAt: "2 days ago",
      status: "Under Review",
      note: "Shared Flutter campus timetable project repo.",
    },
    {
      jobId: "job-campusvibe-creator",
      appliedAt: "5 days ago",
      status: "Pending",
      note: "Submitted links to 3 campus event highlight reels.",
    },
  ];

  const SEED_INTERESTED_MABS = ["mabs-macbook-m1"];

  const state = {
    activeTab: "jobs",
    activeSubTab: "sub-jobs",
    composerMode: null, // null | "choice" | "job" | "item"
    applyDrawerJobId: null,
    dealDrawerItemId: null,
    expandedCardIds: new Set(),
    jobDraftImg: "",
    jobFile: null,
    itemDraftImg: "",
    itemFile: null,
    hasServerData: false,
    jobs: [],
    mabs: [],
    applications: [],
    savedJobIds: new Set(),
    interestedMabsIds: new Set(),
    offersLog: {},
    filters: {
      jobQuery: "",
      jobType: "all",
      jobSort: "newest",
      mabsQuery: "",
      mabsCategory: "all",
      mabsPrice: "all",
    },
  };

  /* ── Utilities ────────────────────────────────────────── */
  const _isObjectId = (id) => /^[a-fA-F0-9]{24}$/.test(String(id || ""));

  async function _apiJson(url, options = {}) {
    const { method = "GET", body } = options;
    const opts = { method, credentials: "same-origin" };
    if (body !== undefined) {
      opts.headers = { "Content-Type": "application/json" };
      opts.body = JSON.stringify(body);
    }
    const res = await fetch(url, opts);
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok) {
      const err = new Error(data?.error || data?.message || `${method} ${url} → ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function _getCurrentUser() {
    const el = document.querySelector("#HEADER-USERNAME h3");
    return (el?.textContent || "Comrade").trim() || "Comrade";
  }

  function _keys() {
    const suffix = _getCurrentUser().toLowerCase().replace(/[^a-z0-9_-]/g, "_");
    return {
      customJobs: `mmun_custom_jobs_${suffix}`,
      customMabs: `mmun_custom_mabs_${suffix}`,
      closedIds: `mmun_closed_listings_${suffix}`,
      apps: `mmun_job_apps_${suffix}`,
      savedJobs: `mmun_saved_jobs_${suffix}`,
      interestedMabs: `mmun_interested_mabs_${suffix}`,
      offers: `mmun_mabs_offers_${suffix}`,
    };
  }

  function _esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function _formatKsh(num) {
    const n = Number(num);
    if (!Number.isFinite(n) || n <= 0) return "Negotiable";
    return `KSh ${n.toLocaleString("en-KE")}`;
  }

  function _formatDeadline(iso) {
    if (!iso) return { text: "Open", soon: false };
    const target = new Date(`${iso}T23:59:59`);
    if (Number.isNaN(target.getTime())) return { text: iso, soon: false };
    const diffDays = Math.ceil((target.getTime() - Date.now()) / 86400000);
    const short = target.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    if (diffDays >= 0 && diffDays <= 7) {
      return { text: `${short} (${diffDays === 0 ? "Today" : `${diffDays}d left`})`, soon: true };
    }
    return { text: short, soon: false };
  }

  function _toast(msg, type = "info") {
    const old = document.getElementById("jobs-floating-toast");
    if (old) old.remove();
    const el = document.createElement("div");
    el.id = "jobs-floating-toast";
    el.textContent = msg;
    el.style.cssText =
      "position:fixed;bottom:76px;left:50%;transform:translateX(-50%);z-index:10050;" +
      "max-width:90vw;text-align:center;padding:11px 18px;border-radius:10px;color:#fff;" +
      "font-weight:700;font-size:0.84rem;pointer-events:none;" +
      `background:${type === "error" ? "#dc2626" : type === "success" ? "#059669" : "#6d28d9"};` +
      "box-shadow:0 8px 24px rgba(0,0,0,0.4);";
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  function _safeReadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function _safeWriteJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {
      // ignore storage quota failures
    }
  }

  /* ── Theme System (Purple Dark/Light + Simple Dark/Light) ─ */
  function applyTheme(mode) {
    const normalized = THEME_MODES.includes(mode) ? mode : "purple-dark";
    const root = document.documentElement;
    root.classList.remove("purple-dark", "purple-light", "simple-dark", "simple-light", "light-mode");
    root.classList.add(normalized);
    if (normalized === "purple-light") {
      root.classList.add("light-mode");
    }

    try {
      localStorage.setItem("mmun_jobs_theme", normalized);
    } catch {}

    const btn = document.getElementById("themeToggleBtn");
    const icons = {
      "purple-dark": "🟣",
      "purple-light": "🪻",
      "simple-dark": "🌑",
      "simple-light": "☀️",
    };
    if (btn) btn.textContent = icons[normalized] || "🟣";

    const headerColors = {
      "purple-dark": "#120720",
      "purple-light": "#6D28D9",
      "simple-dark": "#09090B",
      "simple-light": "#FFFFFF",
    };
    if (typeof window.setAndroidHeaderColor === "function") {
      window.setAndroidHeaderColor(headerColors[normalized]);
    }
  }

  function cycleTheme() {
    const root = document.documentElement;
    const current = THEME_MODES.find((m) => root.classList.contains(m)) || "purple-dark";
    const next = THEME_MODES[(THEME_MODES.indexOf(current) + 1) % THEME_MODES.length];
    applyTheme(next);
  }

  function _initTheme() {
    let initial = "purple-dark";
    try {
      const savedJobs = localStorage.getItem("mmun_jobs_theme");
      const savedShared = localStorage.getItem("mmun_theme_mode");
      if (savedJobs && THEME_MODES.includes(savedJobs)) {
        initial = savedJobs;
      } else if (savedShared === "simple-light" || savedShared === "simple-dark") {
        initial = savedShared;
      } else if (savedShared === "colorful-light") {
        initial = "purple-light";
      }
    } catch {}
    applyTheme(initial);
  }

  /* ── State Load / Save ────────────────────────────────── */
  function _loadState() {
    const k = _keys();
    const customJobs = _safeReadJson(k.customJobs, []);
    const customMabs = _safeReadJson(k.customMabs, []);
    const closedMap = _safeReadJson(k.closedIds, {});

    state.jobs = [...(Array.isArray(customJobs) ? customJobs : []), ...SEED_JOBS].map((j) => ({
      ...j,
      closed: Boolean(closedMap[j.id]),
    }));

    state.mabs = [...(Array.isArray(customMabs) ? customMabs : []), ...SEED_MABS].map((m) => ({
      ...m,
      status: closedMap[m.id] ? "Sold / Closed" : m.status,
      closed: Boolean(closedMap[m.id]),
    }));

    const storedApps = _safeReadJson(k.apps, null);
    state.applications = Array.isArray(storedApps) ? storedApps : [...SEED_APPLICATIONS];

    const storedSaved = _safeReadJson(k.savedJobs, []);
    state.savedJobIds = new Set(Array.isArray(storedSaved) ? storedSaved : []);

    const storedInt = _safeReadJson(k.interestedMabs, null);
    state.interestedMabsIds = new Set(Array.isArray(storedInt) ? storedInt : SEED_INTERESTED_MABS);

    state.offersLog = _safeReadJson(k.offers, {});
  }

  function _saveCustomListings() {
    const k = _keys();
    _safeWriteJson(
      k.customJobs,
      state.jobs.filter((j) => j.isMine && !_isObjectId(j.id))
    );
    _safeWriteJson(
      k.customMabs,
      state.mabs.filter((m) => m.isMine && !_isObjectId(m.id))
    );
    const closedMap = {};
    [...state.jobs, ...state.mabs].forEach((x) => {
      if (x.closed) closedMap[x.id] = true;
    });
    _safeWriteJson(k.closedIds, closedMap);
  }

  async function _refreshFromServer() {
    try {
      const data = await _apiJson("/api/jobs/state");
      if (!data || !data.success) return;
      state.hasServerData = true;

      const serverJobs = Array.isArray(data.jobs) ? data.jobs : [];
      const serverMabs = Array.isArray(data.mabs) ? data.mabs : [];

      const closedMap = _safeReadJson(_keys().closedIds, {});
      const seedJobsFiltered = SEED_JOBS.filter(
        (sj) => !serverJobs.some((j) => j.id === sj.id)
      ).map((j) => ({ ...j, closed: Boolean(closedMap[j.id]) }));

      const seedMabsFiltered = SEED_MABS.filter(
        (sm) => !serverMabs.some((m) => m.id === sm.id)
      ).map((m) => ({
        ...m,
        status: closedMap[m.id] ? "Sold / Closed" : m.status,
        closed: Boolean(closedMap[m.id]),
      }));

      state.jobs = serverJobs.length ? [...serverJobs, ...seedJobsFiltered] : [...serverJobs, ...seedJobsFiltered];
      state.mabs = serverMabs.length ? [...serverMabs, ...seedMabsFiltered] : [...serverMabs, ...seedMabsFiltered];

      if (Array.isArray(data.applications)) {
        const localSeedApps = _safeReadJson(_keys().apps, []).filter((a) => !_isObjectId(a.jobId));
        state.applications = [...data.applications, ...localSeedApps];
      }
      if (Array.isArray(data.savedJobIds)) {
        const localSeedSaved = _safeReadJson(_keys().savedJobs, []).filter((id) => !_isObjectId(id));
        state.savedJobIds = new Set([...data.savedJobIds, ...localSeedSaved]);
      }
      if (Array.isArray(data.interestedMabsIds)) {
        const localSeedInt = _safeReadJson(_keys().interestedMabs, []).filter((id) => !_isObjectId(id));
        state.interestedMabsIds = new Set([...data.interestedMabsIds, ...localSeedInt]);
      }
      if (data.offersLog && typeof data.offersLog === "object") {
        state.offersLog = { ..._safeReadJson(_keys().offers, {}), ...data.offersLog };
      }

      if (state.activeTab === "my-applications") renderApplications();
      else if (state.activeTab === "marketplace") renderMabs();
      else renderJobs();
    } catch {
      // Keep local/seed view cleanly if offline or unauthenticated
    }
  }

  /* ── Image Helper ─────────────────────────────────────── */
  function _mediaMarkup(src, alt, iconName, fallbackLabel) {
    if (src) {
      return `
        <div class="opp-media">
          <img
            src="${_esc(src)}"
            alt="${_esc(alt)}"
            loading="lazy"
            referrerPolicy="no-referrer"
            onerror="this.classList.add('hidden'); this.nextElementSibling.classList.remove('hidden');"
          />
          <div class="opp-media-fallback hidden">
            <span class="material-symbols-outlined" aria-hidden="true">${_esc(iconName)}</span>
            <span style="font-size:0.8rem;font-weight:600;">${_esc(fallbackLabel)}</span>
          </div>
        </div>`;
    }
    return `
      <div class="opp-media">
        <div class="opp-media-fallback">
          <span class="material-symbols-outlined" aria-hidden="true">${_esc(iconName)}</span>
          <span style="font-size:0.8rem;font-weight:600;">${_esc(fallbackLabel)}</span>
        </div>
      </div>`;
  }

  function _compressAndPreview(file, previewImgId, emptyId, wrapId, stateProp, fileProp) {
    if (!file || !file.type.startsWith("image/")) {
      _toast("Please select a valid PNG, JPG, or WEBP image.", "error");
      return;
    }
    if (fileProp) state[fileProp] = file;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL("image/jpeg", 0.82);
        state[stateProp] = compressed;

        const imgEl = document.getElementById(previewImgId);
        const emptyEl = document.getElementById(emptyId);
        const wrapEl = document.getElementById(wrapId);
        if (imgEl) imgEl.src = compressed;
        if (emptyEl) emptyEl.classList.add("hidden");
        if (wrapEl) wrapEl.classList.remove("hidden");
      };
      img.src = ev.target?.result || "";
    };
    reader.readAsDataURL(file);
  }

  function _clearUpload(fileInputId, previewImgId, emptyId, wrapId, stateProp, fileProp) {
    state[stateProp] = "";
    if (fileProp) state[fileProp] = null;
    const f = document.getElementById(fileInputId);
    const imgEl = document.getElementById(previewImgId);
    const emptyEl = document.getElementById(emptyId);
    const wrapEl = document.getElementById(wrapId);
    if (f) f.value = "";
    if (imgEl) imgEl.src = "";
    if (wrapEl) wrapEl.classList.add("hidden");
    if (emptyEl) emptyEl.classList.remove("hidden");
  }

  /* ── Tabs & Composers ─────────────────────────────────── */
  function switchTab(tabId) {
    state.activeTab = tabId;
    document.querySelectorAll(".tab-content").forEach((el) => {
      el.classList.toggle("hidden", el.id !== tabId);
    });
    document.querySelectorAll("[data-main-tab]").forEach((btn) => {
      const active = btn.dataset.mainTab === tabId;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (tabId === "my-applications") {
      renderApplications();
    } else if (tabId === "marketplace") {
      renderMabs();
    } else {
      renderJobs();
    }
  }

  function switchSubTab(subId) {
    state.activeSubTab = subId;
    document.querySelectorAll(".sub-section").forEach((el) => {
      el.classList.toggle("hidden", el.id !== subId);
    });
    document.querySelectorAll("[data-subtab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.subtab === subId);
    });
    renderApplications();
  }

  function setComposerMode(mode) {
    state.composerMode = mode; // null | "choice" | "job" | "item"
    const stage = document.getElementById("postComposerStage");
    const choiceV = document.getElementById("postChoiceView");
    const jobV = document.getElementById("jobComposerView");
    const itemV = document.getElementById("itemComposerView");

    if (!stage) return;
    if (!mode) {
      stage.classList.add("hidden");
      return;
    }

    stage.classList.remove("hidden");
    if (choiceV) choiceV.classList.toggle("hidden", mode !== "choice");
    if (jobV) jobV.classList.toggle("hidden", mode !== "job");
    if (itemV) itemV.classList.toggle("hidden", mode !== "item");
    if (mode === "job" && window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
      window.SmartDateTime.applyDefaults(jobV);
    }
    stage.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function _syncItemComposerIntent() {
    const intent = document.getElementById("itemIntentSelect")?.value || "For Sale";
    const titleLabel = document.getElementById("itemTitleLabel");
    const titleInput = document.getElementById("itemTitleInput");
    const priceLabel = document.getElementById("itemPriceLabel");
    const priceInput = document.getElementById("itemPriceInput");
    const condGroup = document.getElementById("itemConditionGroup");

    if (intent === "Wanted") {
      if (titleLabel) titleLabel.textContent = "What are you looking for? *";
      if (titleInput) titleInput.placeholder = "e.g. Wanted: Clean Core i5 Laptop or Drawing Tablet";
      if (priceLabel) priceLabel.textContent = "Max Budget (KSh) *";
      if (priceInput) priceInput.placeholder = "e.g. 45000";
      if (condGroup) condGroup.classList.add("hidden");
    } else if (intent === "Service") {
      if (titleLabel) titleLabel.textContent = "Service Title *";
      if (titleInput) titleInput.placeholder = "e.g. Assignment Binding, Braiding, or Laptop Tune-up";
      if (priceLabel) priceLabel.textContent = "Starting Rate (KSh) *";
      if (priceInput) priceInput.placeholder = "e.g. 300";
      if (condGroup) condGroup.classList.add("hidden");
    } else if (intent === "Swap") {
      if (titleLabel) titleLabel.textContent = "Item Offered to Swap / Borrow *";
      if (titleInput) titleInput.placeholder = "e.g. Swap: Engineering Calculus Vol. 2 for Data Structures";
      if (priceLabel) priceLabel.textContent = "Estimated Value (KSh)";
      if (priceInput) priceInput.placeholder = "e.g. 1500";
      if (condGroup) condGroup.classList.remove("hidden");
    } else {
      if (titleLabel) titleLabel.textContent = "Item Title *";
      if (titleInput) titleInput.placeholder = "e.g. HP EliteBook 840 G6 · 16GB / 512GB";
      if (priceLabel) priceLabel.textContent = "Price (KSh) *";
      if (priceInput) priceInput.placeholder = "e.g. 34000";
      if (condGroup) condGroup.classList.remove("hidden");
    }
  }

  /* ── Counters ─────────────────────────────────────────── */
  function _syncCounters() {
    const myListingsCount = [...state.jobs, ...state.mabs].filter((x) => x.isMine).length;
    const appsCount = state.applications.length;
    const savedCount = state.savedJobIds.size;
    const intCount = state.interestedMabsIds.size;

    const setTxt = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    };

    setTxt("appliedJobsCount", appsCount);
    setTxt("interestedItemsCount", intCount);
    setTxt("savedJobsCount", savedCount);
    setTxt("myListingsCount", myListingsCount);
    setTxt("appsTotalCounter", appsCount + intCount + savedCount);
  }

  /* ── Render Jobs & Inline Quick-Apply ─────────────────── */
  function _renderApplyDrawer() {
    const drawer = document.getElementById("jobApplyDrawer");
    if (!drawer) return;

    const job = state.applyDrawerJobId ? state.jobs.find((j) => j.id === state.applyDrawerJobId) : null;
    if (!job) {
      drawer.classList.add("hidden");
      drawer.innerHTML = "";
      return;
    }

    const me = _getCurrentUser();
    drawer.classList.remove("hidden");
    drawer.innerHTML = `
      <div class="jobs-panel-head">
        <div>
          <h2 class="jobs-panel-title">Quick Apply · ${_esc(job.title)}</h2>
          <p class="jobs-panel-sub">${_esc(job.company)} · ${_esc(job.location)} · ${_esc(job.pay)}</p>
        </div>
        <button type="button" class="jobs-icon-close" data-close-apply-drawer aria-label="Close application drawer">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <form id="quickApplyForm" class="jobs-form-grid" data-apply-job-id="${_esc(job.id)}">
        <div class="jobs-field">
          <label for="applyNameInput" class="jobs-field-label">Applicant Username / Name *</label>
          <input id="applyNameInput" type="text" class="jobs-input" value="${_esc(me)}" required />
        </div>
        <div class="jobs-field">
          <label for="applyContactInput" class="jobs-field-label">Phone / WhatsApp or Email *</label>
          <input id="applyContactInput" type="text" class="jobs-input" placeholder="e.g. 07XX XXX XXX or name@student.ac.ke" required />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="applyPortfolioInput" class="jobs-field-label">GitHub / CV / Portfolio Link (optional)</label>
          <input id="applyPortfolioInput" type="url" class="jobs-input" placeholder="https://github.com/yourhandle" />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="applyNoteInput" class="jobs-field-label">Short Pitch to ${_esc(job.company)} *</label>
          <textarea id="applyNoteInput" class="jobs-textarea" rows="2" placeholder="Highlight relevant coursework, projects, or availability..." required></textarea>
        </div>
        <div class="jobs-form-footer jobs-field-span2">
          <button type="button" class="jobs-ghost-btn" data-close-apply-drawer>Cancel</button>
          <button type="submit" class="jobs-primary-btn">Submit Application</button>
        </div>
      </form>
    `;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderJobs() {
    _syncCounters();
    _renderApplyDrawer();
    const grid = document.getElementById("jobsFeedGrid");
    if (!grid) return;

    const q = state.filters.jobQuery.trim().toLowerCase();
    let pool = state.jobs.filter((j) => !j.closed);

    if (state.filters.jobType !== "all") {
      pool = pool.filter((j) => j.type === state.filters.jobType);
    }

    if (q) {
      pool = pool.filter((j) => {
        const hay = `${j.title} ${j.company} ${j.type} ${j.location} ${j.description} ${(j.skills || []).join(" ")}`.toLowerCase();
        return hay.includes(q);
      });
    }

    if (state.filters.jobSort === "deadline") {
      pool = [...pool].sort((a, b) => String(a.deadline).localeCompare(String(b.deadline)));
    } else if (state.filters.jobSort === "applicants") {
      pool = [...pool].sort((a, b) => (b.applicants || 0) - (a.applicants || 0));
    } else {
      pool = [...pool].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }

    if (!pool.length) {
      grid.innerHTML = `
        <div class="jobs-empty-card">
          <strong style="color:var(--j-ink);font-size:1rem;">No opportunities matched</strong>
          <span style="font-size:0.86rem;">Clear your search or post a new campus gig using + Post.</span>
        </div>`;
      return;
    }

    const appliedIds = new Set(state.applications.map((a) => a.jobId));

    grid.innerHTML = pool
      .map((job) => {
        const isApplied = appliedIds.has(job.id);
        const isSaved = state.savedJobIds.has(job.id);
        const dl = _formatDeadline(job.deadline);
        const skillsLine = (job.skills || []).slice(0, 3).join(" · ");
        const profileName = job.owner || job.company;
        const cardKey = `job:${job.id}`;
        const isExpanded = state.expandedCardIds.has(cardKey);

        return `
          <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-job-id="${_esc(job.id)}" data-card-key="${_esc(cardKey)}">
            ${_mediaMarkup(job.image, job.title, "work_outline", `${job.company} · ${job.type}`)}
            <div class="opp-body">
              <div class="opp-meta-line">
                <span class="opp-meta-accent">${_esc(job.type)}</span>
                <span aria-hidden="true">·</span>
                <span>${_esc(job.location)}</span>
                ${skillsLine ? `<span aria-hidden="true">·</span><span>${_esc(skillsLine)}</span>` : ""}
              </div>

              <h3 class="opp-title">${_esc(job.title)}</h3>
              <div class="opp-price-line">${_esc(job.pay)}</div>

              <div class="opp-poster-row">
                <div class="opp-poster-id">
                  <img class="opp-poster-avatar mmun-profile-link" data-profile-user="${_esc(profileName)}" src="${_esc(job.avatar || "/mediafiles/defaultProfile.png")}" alt="${_esc(job.company)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                  <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(profileName)}">${_esc(job.company)}</span>
                </div>
                <span>${_esc(job.postedLabel)}</span>
              </div>

              <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                <span>${isExpanded ? "Hide Details" : "Details"}</span>
                <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
              </button>

              <div class="opp-details-extra">
                <p class="opp-desc">${_esc(job.description)}</p>
                <div class="opp-specs-row">
                  <span>${job.applicants} applicants</span>
                  <span class="${dl.soon ? "opp-deadline-soon" : ""}">Due ${_esc(dl.text)}</span>
                </div>
              </div>

              <div class="opp-footer">
                <button
                  type="button"
                  class="jobs-primary-btn ${isApplied ? "is-done" : ""}"
                  data-open-apply="${_esc(job.id)}"
                  ${isApplied ? "disabled" : ""}
                >
                  ${isApplied ? "Applied ✓" : "Apply Now"}
                </button>
                <button
                  type="button"
                  class="jobs-ghost-btn ${isSaved ? "is-active" : ""}"
                  data-toggle-save-job="${_esc(job.id)}"
                >
                  ${isSaved ? "Saved ✓" : "Save"}
                </button>
              </div>
            </div>
          </article>`;
      })
      .join("");
  }

  /* ── Render MABS & Inline Offer Drawer ────────────────── */
  function _renderDealDrawer() {
    const drawer = document.getElementById("mabsDealDrawer");
    if (!drawer) return;

    const item = state.dealDrawerItemId ? state.mabs.find((m) => m.id === state.dealDrawerItemId) : null;
    if (!item) {
      drawer.classList.add("hidden");
      drawer.innerHTML = "";
      return;
    }

    const isWanted = item.intent === "Wanted";
    drawer.classList.remove("hidden");
    drawer.innerHTML = `
      <div class="jobs-panel-head">
        <div>
          <h2 class="jobs-panel-title">${isWanted ? "Make an Offer" : "Contact Seller"} · ${_esc(item.title)}</h2>
          <p class="jobs-panel-sub">Posted by <span class="mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span> · Meetup: ${_esc(item.location)} · ${_formatKsh(item.price)}</p>
        </div>
        <button type="button" class="jobs-icon-close" data-close-deal-drawer aria-label="Close offer drawer">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <form id="mabsOfferForm" class="jobs-form-grid" data-offer-item-id="${_esc(item.id)}">
        <div class="jobs-field">
          <label for="offerAmountInput" class="jobs-field-label">${isWanted ? "Your Asking Price (KSh) *" : "Your Offer / Bid (KSh)"}</label>
          <input id="offerAmountInput" type="number" min="0" step="50" class="jobs-input" value="${item.price > 0 ? item.price : ""}" required />
        </div>
        <div class="jobs-field">
          <label for="offerSpotInput" class="jobs-field-label">Preferred Campus Meetup Spot</label>
          <input id="offerSpotInput" type="text" class="jobs-input" value="${_esc(item.location)}" />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="offerMsgInput" class="jobs-field-label">Message to <span class="mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span> *</label>
          <textarea id="offerMsgInput" class="jobs-textarea" rows="2" placeholder="${isWanted ? "Share item specs, condition, and when you can meet for inspection..." : "Ask about availability, inspection time, or negotiable price..."}" required></textarea>
        </div>
        <div class="jobs-form-footer jobs-field-span2">
          <a href="/chats?user=${encodeURIComponent(item.seller)}" class="jobs-ghost-btn" style="text-decoration:none;">Open in MMUN Chats</a>
          <button type="submit" class="jobs-primary-btn">${isWanted ? "Send Offer" : "Send Inquiry"}</button>
        </div>
      </form>
    `;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function renderMabs() {
    _syncCounters();
    _renderDealDrawer();
    const grid = document.getElementById("mabsFeedGrid");
    if (!grid) return;

    const q = state.filters.mabsQuery.trim().toLowerCase();
    let pool = state.mabs.filter((m) => !m.closed);

    const cat = state.filters.mabsCategory;
    if (cat !== "all") {
      if (["For Sale", "Wanted", "Service", "Swap"].includes(cat)) {
        pool = pool.filter((m) => m.intent === cat);
      } else {
        pool = pool.filter((m) => m.category === cat);
      }
    }

    const pr = state.filters.mabsPrice;
    if (pr === "under2k") {
      pool = pool.filter((m) => Number(m.price) > 0 && Number(m.price) < 2000);
    } else if (pr === "2kto15k") {
      pool = pool.filter((m) => Number(m.price) >= 2000 && Number(m.price) <= 15000);
    } else if (pr === "over15k") {
      pool = pool.filter((m) => Number(m.price) > 15000);
    }

    if (q) {
      pool = pool.filter((m) => {
        const hay = `${m.title} ${m.description} ${m.category} ${m.intent} ${m.location} ${m.seller}`.toLowerCase();
        return hay.includes(q);
      });
    }

    pool = [...pool].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (!pool.length) {
      grid.innerHTML = `
        <div class="jobs-empty-card">
          <strong style="color:var(--j-ink);font-size:1rem;">No MABS listings found</strong>
          <span style="font-size:0.86rem;">Try adjusting category or budget filters, or tap + Post to list an item.</span>
        </div>`;
      return;
    }

    grid.innerHTML = pool
      .map((item) => {
        const isInterested = state.interestedMabsIds.has(item.id);
        const isWanted = item.intent === "Wanted";
        const isService = item.intent === "Service";
        const ctaLabel = isWanted ? "Make Offer" : isService ? "Book Service" : "Contact Seller";
        const iconName = isWanted ? "search_check" : isService ? "build" : "shopping_bag";
        const priceNote = isWanted ? "max budget" : isService ? "starting rate" : item.negotiable ? "negotiable" : "fixed price";
        const existingOffer = state.offersLog[item.id];
        const cardKey = `mabs:${item.id}`;
        const isExpanded = state.expandedCardIds.has(cardKey);

        return `
          <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-mabs-id="${_esc(item.id)}" data-card-key="${_esc(cardKey)}">
            ${_mediaMarkup(item.image, item.title, iconName, `${item.intent} · ${item.category}`)}
            <div class="opp-body">
              <div class="opp-meta-line">
                <span class="opp-meta-accent">${_esc(item.intent)}</span>
                <span aria-hidden="true">·</span>
                <span>${_esc(item.category)}</span>
                <span aria-hidden="true">·</span>
                <span>${_esc(item.condition)}</span>
              </div>

              <h3 class="opp-title">${_esc(item.title)}</h3>
              <div class="opp-price-line">
                ${_formatKsh(item.price)}<span class="opp-price-note">${_esc(priceNote)}</span>
              </div>

              <div class="opp-poster-row">
                <div class="opp-poster-id">
                  <img class="opp-poster-avatar mmun-profile-link" data-profile-user="${_esc(item.seller)}" src="${_esc(item.avatar || "/mediafiles/defaultProfile.png")}" alt="${_esc(item.seller)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                  <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span>
                </div>
                <span>${item.tradesCount} trades${item.verified ? " · Verified" : ""}</span>
              </div>

              <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                <span>${isExpanded ? "Hide Details" : "Details"}</span>
                <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
              </button>

              <div class="opp-details-extra">
                <p class="opp-desc">${_esc(item.description)}</p>
                <div class="opp-specs-row">
                  <span>Meetup: ${_esc(item.location)}</span>
                  <span>${existingOffer ? "Inquiry Sent ✓" : _esc(item.status)}</span>
                </div>
              </div>

              <div class="opp-footer">
                <button type="button" class="jobs-primary-btn" data-open-deal="${_esc(item.id)}">
                  ${_esc(existingOffer ? "Update Offer" : ctaLabel)}
                </button>
                <button
                  type="button"
                  class="jobs-ghost-btn ${isInterested ? "is-active" : ""}"
                  data-toggle-interest="${_esc(item.id)}"
                >
                  ${isInterested ? "Interested ✓" : "Interest"}
                </button>
              </div>
            </div>
          </article>`;
      })
      .join("");
  }

  /* ── Render Applications Hub ──────────────────────────── */
  function renderApplications() {
    _syncCounters();

    const appsEl = document.getElementById("appliedJobsList");
    const itemsEl = document.getElementById("interestedItemsList");
    const savedEl = document.getElementById("savedJobsList");
    const mineEl = document.getElementById("myListingsList");

    if (appsEl) {
      if (!state.applications.length) {
        appsEl.innerHTML = `<div class="jobs-empty-card"><strong>No applied jobs yet</strong><span>Tap Apply Now on any opportunity in Jobs to track its review status here.</span></div>`;
      } else {
        appsEl.innerHTML = state.applications
          .map((app) => {
            const job = state.jobs.find((j) => j.id === app.jobId);
            if (!job) return "";
            const dl = _formatDeadline(job.deadline);
            const cardKey = `app:${job.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            return `
              <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
                <div class="opp-body">
                  <div class="opp-meta-line">
                    <span class="opp-meta-accent">${_esc(app.status)}</span>
                    <span aria-hidden="true">·</span>
                    <span>Applied ${_esc(app.appliedAt)}</span>
                  </div>
                  <h3 class="opp-title">${_esc(job.title)}</h3>
                  <div class="opp-price-line"><span class="mmun-profile-link" data-profile-user="${_esc(job.owner || job.company)}">${_esc(job.company)}</span> <span class="opp-price-note">${_esc(job.pay)}</span></div>
                  <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                    <span>${isExpanded ? "Hide Details" : "Details"}</span>
                    <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                  </button>
                  <div class="opp-details-extra">
                    <p class="opp-desc">${_esc(app.note || job.description)}</p>
                    <div class="opp-specs-row">
                      <span>${job.applicants} applicants</span>
                      <span class="${dl.soon ? "opp-deadline-soon" : ""}">Due ${_esc(dl.text)}</span>
                    </div>
                  </div>
                  <div class="opp-footer">
                    <button type="button" class="jobs-ghost-btn" data-withdraw-app="${_esc(job.id)}">Withdraw</button>
                  </div>
                </div>
              </article>`;
          })
          .join("");
      }
    }

    if (itemsEl) {
      const watched = state.mabs.filter((m) => state.interestedMabsIds.has(m.id));
      if (!watched.length) {
        itemsEl.innerHTML = `<div class="jobs-empty-card"><strong>No interested items yet</strong><span>Tap Interest on any MABS item or service to keep track of it here.</span></div>`;
      } else {
        itemsEl.innerHTML = watched
          .map((item) => {
            const cardKey = `watch:${item.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            return `
            <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
              ${_mediaMarkup(item.image, item.title, "shopping_bag", item.category)}
              <div class="opp-body">
                <div class="opp-meta-line">
                  <span class="opp-meta-accent">Watching</span>
                  <span aria-hidden="true">·</span>
                  <span class="mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span>
                  <span aria-hidden="true">·</span>
                  <span>${item.tradesCount} trades</span>
                </div>
                <h3 class="opp-title">${_esc(item.title)}</h3>
                <div class="opp-price-line">${_formatKsh(item.price)}</div>
                <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                  <span>${isExpanded ? "Hide Details" : "Details"}</span>
                  <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                </button>
                <div class="opp-details-extra">
                  <p class="opp-desc">${_esc(item.description)}</p>
                  <div class="opp-specs-row">
                    <span>Meetup: ${_esc(item.location)}</span>
                    <span>${_esc(item.status)}</span>
                  </div>
                </div>
                <div class="opp-footer">
                  <a href="/chats?user=${encodeURIComponent(item.seller)}" class="jobs-primary-btn" style="text-decoration:none;">Message Seller</a>
                  <button type="button" class="jobs-ghost-btn" data-toggle-interest="${_esc(item.id)}">Remove</button>
                </div>
              </div>
            </article>`;
          })
          .join("");
      }
    }

    if (savedEl) {
      const savedJobs = state.jobs.filter((j) => state.savedJobIds.has(j.id));
      const appliedIds = new Set(state.applications.map((a) => a.jobId));
      if (!savedJobs.length) {
        savedEl.innerHTML = `<div class="jobs-empty-card"><strong>No saved jobs yet</strong><span>Bookmark opportunities using Save so you can review and apply later.</span></div>`;
      } else {
        savedEl.innerHTML = savedJobs
          .map((job) => {
            const isApplied = appliedIds.has(job.id);
            const cardKey = `saved:${job.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            return `
              <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
                <div class="opp-body">
                  <div class="opp-meta-line">
                    <span class="opp-meta-accent">${_esc(job.type)}</span>
                    <span aria-hidden="true">·</span>
                    <span class="mmun-profile-link" data-profile-user="${_esc(job.owner || job.company)}">${_esc(job.company)}</span>
                  </div>
                  <h3 class="opp-title">${_esc(job.title)}</h3>
                  <div class="opp-price-line">${_esc(job.pay)}</div>
                  <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                    <span>${isExpanded ? "Hide Details" : "Details"}</span>
                    <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                  </button>
                  <div class="opp-details-extra">
                    <p class="opp-desc">${_esc(job.description)}</p>
                  </div>
                  <div class="opp-footer">
                    <button type="button" class="jobs-primary-btn ${isApplied ? "is-done" : ""}" data-jump-apply="${_esc(job.id)}" ${isApplied ? "disabled" : ""}>
                      ${isApplied ? "Applied ✓" : "Apply Now"}
                    </button>
                    <button type="button" class="jobs-ghost-btn" data-toggle-save-job="${_esc(job.id)}">Unsave</button>
                  </div>
                </div>
              </article>`;
          })
          .join("");
      }
    }

    if (mineEl) {
      const myJobs = state.jobs.filter((j) => j.isMine).map((j) => ({ kind: "job", item: j }));
      const myMabs = state.mabs.filter((m) => m.isMine).map((m) => ({ kind: "mabs", item: m }));
      const combined = [...myJobs, ...myMabs];
      if (!combined.length) {
        mineEl.innerHTML = `<div class="jobs-empty-card"><strong>No personal listings yet</strong><span>Tap + Post at the top right to publish a job or list an item on MABS.</span></div>`;
      } else {
        mineEl.innerHTML = combined
          .map(({ kind, item }) => {
            const label = kind === "job" ? `${item.type} · ${item.company}` : `${item.intent} · ${item.category}`;
            const stat = item.closed ? "Closed / Sold" : "Active";
            const cardKey = `mine:${kind}:${item.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            const inboxHtml =
              kind === "job" && Array.isArray(item.receivedApplications) && item.receivedApplications.length
                ? `<div class="opp-specs-row"><span>${item.receivedApplications.length} application(s)</span><span>Latest: <span class="mmun-profile-link" data-profile-user="${_esc(item.receivedApplications[0].applicant)}">@${_esc(item.receivedApplications[0].applicant)}</span> (${_esc(item.receivedApplications[0].contact)})</span></div>`
                : kind === "mabs" && Array.isArray(item.receivedOffers) && item.receivedOffers.length
                  ? `<div class="opp-specs-row"><span>${item.receivedOffers.length} offer(s)</span><span>Latest: <span class="mmun-profile-link" data-profile-user="${_esc(item.receivedOffers[0].buyer)}">@${_esc(item.receivedOffers[0].buyer)}</span> · ${_formatKsh(item.receivedOffers[0].amount)}</span></div>`
                  : "";
            return `
              <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
                <div class="opp-body">
                  <div class="opp-meta-line">
                    <span class="opp-meta-accent">${_esc(stat)}</span>
                    <span aria-hidden="true">·</span>
                    <span>${_esc(label)}</span>
                  </div>
                  <h3 class="opp-title">${_esc(item.title)}</h3>
                  <div class="opp-price-line">${kind === "job" ? _esc(item.pay) : _formatKsh(item.price)}</div>
                  <button type="button" class="opp-details-toggle" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                    <span>${isExpanded ? "Hide Details" : "Details"}</span>
                    <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                  </button>
                  <div class="opp-details-extra">
                    <p class="opp-desc">${_esc(item.description)}</p>
                    ${inboxHtml}
                  </div>
                  <div class="opp-footer">
                    <button type="button" class="jobs-ghost-btn" data-toggle-close-listing="${_esc(item.id)}" data-listing-kind="${kind}">
                      ${item.closed ? "Reopen" : kind === "job" ? "Mark Closed" : "Mark Sold"}
                    </button>
                    <button type="button" class="jobs-ghost-btn" data-delete-listing="${_esc(item.id)}" data-listing-kind="${kind}">Delete</button>
                  </div>
                </div>
              </article>`;
          })
          .join("");
      }
    }
  }

  /* ── Form Submissions ─────────────────────────────────── */
  async function _handleJobSubmit(e) {
    e.preventDefault();
    const title = (document.getElementById("jobTitleInput")?.value || "").trim();
    const company = (document.getElementById("jobCompanyInput")?.value || "").trim();
    const type = document.getElementById("jobTypeSelect")?.value || "Internship";
    const location = (document.getElementById("jobLocationInput")?.value || "").trim();
    const pay = (document.getElementById("jobPayInput")?.value || "").trim();
    const deadline = document.getElementById("jobDeadlineInput")?.value || "";
    const skillsRaw = (document.getElementById("jobSkillsInput")?.value || "").trim();
    const description = (document.getElementById("jobDescInput")?.value || "").trim();
    const errEl = document.getElementById("jobFormError");

    if (!title || !company || !location || !pay || !deadline || !description) {
      if (errEl) {
        errEl.textContent = "Please fill in Title, Company, Location, Compensation, Deadline, and Description.";
        errEl.classList.remove("hidden");
      }
      return;
    }
    if (errEl) errEl.classList.add("hidden");

    const submitBtn = document.querySelector("#jobForm button[type='submit']");
    if (submitBtn) submitBtn.disabled = true;

    try {
      const fd = new FormData();
      fd.append("title", title);
      fd.append("company", company);
      fd.append("type", type);
      fd.append("location", location);
      fd.append("pay", pay);
      fd.append("deadline", deadline);
      fd.append("skills", skillsRaw);
      fd.append("description", description);
      if (state.jobFile) {
        fd.append("image", state.jobFile);
      }

      const uploadFn =
        typeof window.uploadWithProgress === "function"
          ? (opts) => window.uploadWithProgress(opts)
          : async (opts) => {
              const r = await fetch(opts.url, { method: opts.method, body: opts.body, credentials: "same-origin" });
              return { ok: r.ok, status: r.status, data: await r.json() };
            };

      const result = await uploadFn({
        url: "/api/jobs",
        method: "POST",
        body: fd,
        label: "Uploading to MMUN...",
        liveNoticeType: "post",
      });

      const createdJob = result?.data?.job;
      if (createdJob) {
        state.jobs = [createdJob, ...state.jobs.filter((j) => j.id !== createdJob.id)];
      }

      document.getElementById("jobForm")?.reset();
      _clearUpload("jobImageInput", "jobUploadPreviewImg", "jobUploadEmpty", "jobUploadPreview", "jobDraftImg", "jobFile");
      if (window.SmartDateTime?.applyDefaults) {
        window.SmartDateTime.applyDefaults(document.getElementById("jobForm"));
      }
      setComposerMode(null);
      switchTab("jobs");
      _toast("Opportunity published to Jobs!", "success");
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || "Could not publish opportunity.";
        errEl.classList.remove("hidden");
      }
      _toast(err.message || "Could not publish opportunity.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function _handleItemSubmit(e) {
    e.preventDefault();
    const intent = document.getElementById("itemIntentSelect")?.value || "For Sale";
    const category = document.getElementById("itemCategorySelect")?.value || "Electronics";
    const title = (document.getElementById("itemTitleInput")?.value || "").trim();
    const priceVal = Number(document.getElementById("itemPriceInput")?.value || 0);
    const condition =
      intent === "Wanted" ? "Wanted Budget" : intent === "Service" ? "Service" : document.getElementById("itemConditionSelect")?.value || "Like New";
    const location = (document.getElementById("itemLocationInput")?.value || "").trim();
    const negotiable = Boolean(document.getElementById("itemNegotiableInput")?.checked);
    const description = (document.getElementById("itemDescInput")?.value || "").trim();
    const errEl = document.getElementById("itemFormError");

    if (!title || !location || !description || (intent !== "Swap" && (!Number.isFinite(priceVal) || priceVal < 0))) {
      if (errEl) {
        errEl.textContent = "Please complete Title, Price/Budget, Meetup Location, and Description.";
        errEl.classList.remove("hidden");
      }
      return;
    }
    if (errEl) errEl.classList.add("hidden");

    const submitBtn = document.querySelector("#itemForm button[type='submit']");
    if (submitBtn) submitBtn.disabled = true;

    try {
      const fd = new FormData();
      fd.append("intent", intent);
      fd.append("category", category);
      fd.append("title", title);
      fd.append("price", String(priceVal));
      fd.append("condition", condition);
      fd.append("location", location);
      fd.append("negotiable", String(negotiable));
      fd.append("description", description);
      if (state.itemFile) {
        fd.append("image", state.itemFile);
      }

      const uploadFn =
        typeof window.uploadWithProgress === "function"
          ? (opts) => window.uploadWithProgress(opts)
          : async (opts) => {
              const r = await fetch(opts.url, { method: opts.method, body: opts.body, credentials: "same-origin" });
              return { ok: r.ok, status: r.status, data: await r.json() };
            };

      const result = await uploadFn({
        url: "/api/mabs",
        method: "POST",
        body: fd,
        label: "Uploading to MMUN...",
        liveNoticeType: "post",
      });

      const createdItem = result?.data?.item;
      if (createdItem) {
        state.mabs = [createdItem, ...state.mabs.filter((m) => m.id !== createdItem.id)];
      }

      document.getElementById("itemForm")?.reset();
      _clearUpload("itemImageInput", "itemUploadPreviewImg", "itemUploadEmpty", "itemUploadPreview", "itemDraftImg", "itemFile");
      _syncItemComposerIntent();
      setComposerMode(null);
      switchTab("marketplace");
      _toast("Listing published to MABS!", "success");
    } catch (err) {
      if (errEl) {
        errEl.textContent = err.message || "Could not publish listing.";
        errEl.classList.remove("hidden");
      }
      _toast(err.message || "Could not publish listing.", "error");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  /* ── Wire Events ──────────────────────────────────────── */
  function _wireEvents() {
    const shell = document.getElementById("JOBS-PAGE");
    if (!shell || shell.dataset.wired) return;
    shell.dataset.wired = "true";

    shell.addEventListener("click", (e) => {
      const mainTabBtn = e.target.closest("[data-main-tab]");
      if (mainTabBtn) {
        switchTab(mainTabBtn.dataset.mainTab);
        return;
      }

      const subTabBtn = e.target.closest("[data-subtab]");
      if (subTabBtn) {
        switchSubTab(subTabBtn.dataset.subtab);
        return;
      }

      const toggleDetailsBtn = e.target.closest("[data-toggle-opp-details]");
      if (toggleDetailsBtn) {
        const cardKey = toggleDetailsBtn.dataset.toggleOppDetails;
        const card = toggleDetailsBtn.closest(".opp-card");
        const nextOpen = !state.expandedCardIds.has(cardKey);
        if (nextOpen) {
          state.expandedCardIds.add(cardKey);
        } else {
          state.expandedCardIds.delete(cardKey);
        }
        if (card) card.classList.toggle("is-expanded", nextOpen);
        toggleDetailsBtn.setAttribute("aria-expanded", String(nextOpen));
        const lbl = toggleDetailsBtn.querySelector("span:first-child");
        const chv = toggleDetailsBtn.querySelector(".opp-details-chevron");
        if (lbl) lbl.textContent = nextOpen ? "Hide Details" : "Details";
        if (chv) chv.textContent = nextOpen ? "▴" : "▾";
        return;
      }

      if (e.target.closest("#fab")) {
        setComposerMode(state.composerMode ? null : "choice");
        return;
      }

      if (e.target.closest("#choosePostJobBtn")) {
        setComposerMode("job");
        return;
      }

      if (e.target.closest("#choosePostItemBtn")) {
        setComposerMode("item");
        return;
      }

      const switchCompBtn = e.target.closest("[data-switch-composer]");
      if (switchCompBtn) {
        setComposerMode(switchCompBtn.dataset.switchComposer);
        return;
      }

      if (e.target.closest("[data-close-composer]")) {
        setComposerMode(null);
        return;
      }

      if (e.target.closest("#themeToggleBtn")) {
        cycleTheme();
        return;
      }

      if (e.target.closest("#clearJobSearch")) {
        state.filters.jobQuery = "";
        const inp = document.getElementById("jobSearchInput");
        if (inp) inp.value = "";
        e.target.closest("#clearJobSearch").classList.add("hidden");
        renderJobs();
        return;
      }

      if (e.target.closest("#clearMabsSearch")) {
        state.filters.mabsQuery = "";
        const inp = document.getElementById("mabsSearchInput");
        if (inp) inp.value = "";
        e.target.closest("#clearMabsSearch").classList.add("hidden");
        renderMabs();
        return;
      }

      if (e.target.closest("#jobRemoveImgBtn")) {
        e.stopPropagation();
        _clearUpload("jobImageInput", "jobUploadPreviewImg", "jobUploadEmpty", "jobUploadPreview", "jobDraftImg", "jobFile");
        return;
      }

      if (e.target.closest("#itemRemoveImgBtn")) {
        e.stopPropagation();
        _clearUpload("itemImageInput", "itemUploadPreviewImg", "itemUploadEmpty", "itemUploadPreview", "itemDraftImg", "itemFile");
        return;
      }

      const jobUploadBox = e.target.closest("#jobUploadBox");
      if (jobUploadBox) {
        const fi = document.getElementById("jobImageInput");
        if (fi && e.target !== fi) fi.click();
        return;
      }

      const itemUploadBox = e.target.closest("#itemUploadBox");
      if (itemUploadBox) {
        const fi = document.getElementById("itemImageInput");
        if (fi && e.target !== fi) fi.click();
        return;
      }

      // Open / Close Inline Apply Drawer
      const applyBtn = e.target.closest("[data-open-apply]");
      if (applyBtn) {
        const jid = applyBtn.dataset.openApply;
        state.applyDrawerJobId = state.applyDrawerJobId === jid ? null : jid;
        _renderApplyDrawer();
        return;
      }

      if (e.target.closest("[data-close-apply-drawer]")) {
        state.applyDrawerJobId = null;
        _renderApplyDrawer();
        return;
      }

      // Jump from Saved Jobs -> Jobs quick apply
      const jumpBtn = e.target.closest("[data-jump-apply]");
      if (jumpBtn) {
        state.applyDrawerJobId = jumpBtn.dataset.jumpApply;
        switchTab("jobs");
        return;
      }

      // Toggle Save Job
      const saveJobBtn = e.target.closest("[data-toggle-save-job]");
      if (saveJobBtn) {
        const jid = saveJobBtn.dataset.toggleSaveJob;
        const wasSaved = state.savedJobIds.has(jid);
        if (wasSaved) {
          state.savedJobIds.delete(jid);
        } else {
          state.savedJobIds.add(jid);
        }
        _safeWriteJson(_keys().savedJobs, [...state.savedJobIds]);
        renderJobs();
        if (state.activeTab === "my-applications") renderApplications();

        if (_isObjectId(jid)) {
          _apiJson(`/api/jobs/${encodeURIComponent(jid)}/save`, { method: wasSaved ? "DELETE" : "POST" }).catch(() => {});
        }
        _toast(wasSaved ? "Removed from Saved Jobs." : "Job saved to Applications!", wasSaved ? "info" : "success");
        return;
      }

      // Withdraw Job Application
      const withdrawBtn = e.target.closest("[data-withdraw-app]");
      if (withdrawBtn) {
        const jid = withdrawBtn.dataset.withdrawApp;
        state.applications = state.applications.filter((a) => a.jobId !== jid);
        const job = state.jobs.find((j) => j.id === jid);
        if (job && job.applicants > 0) job.applicants -= 1;
        _safeWriteJson(_keys().apps, state.applications);
        renderApplications();
        if (_isObjectId(jid)) {
          _apiJson(`/api/jobs/${encodeURIComponent(jid)}/apply`, { method: "DELETE" }).catch(() => {});
        }
        _toast("Application withdrawn.", "info");
        return;
      }

      // Open / Close MABS Contact / Offer Drawer
      const dealBtn = e.target.closest("[data-open-deal]");
      if (dealBtn) {
        const mid = dealBtn.dataset.openDeal;
        state.dealDrawerItemId = state.dealDrawerItemId === mid ? null : mid;
        _renderDealDrawer();
        return;
      }

      if (e.target.closest("[data-close-deal-drawer]")) {
        state.dealDrawerItemId = null;
        _renderDealDrawer();
        return;
      }

      // Toggle MABS Interest
      const intBtn = e.target.closest("[data-toggle-interest]");
      if (intBtn) {
        const mid = intBtn.dataset.toggleInterest;
        const wasInt = state.interestedMabsIds.has(mid);
        if (wasInt) {
          state.interestedMabsIds.delete(mid);
        } else {
          state.interestedMabsIds.add(mid);
        }
        _safeWriteJson(_keys().interestedMabs, [...state.interestedMabsIds]);
        renderMabs();
        if (state.activeTab === "my-applications") renderApplications();
        if (_isObjectId(mid)) {
          _apiJson(`/api/mabs/${encodeURIComponent(mid)}/interest`, { method: wasInt ? "DELETE" : "POST" }).catch(() => {});
        }
        _toast(wasInt ? "Removed from Interested Items." : "Added to Interested Items!", wasInt ? "info" : "success");
        return;
      }

      // Manage My Listings
      const toggleCloseBtn = e.target.closest("[data-toggle-close-listing]");
      if (toggleCloseBtn) {
        const id = toggleCloseBtn.dataset.toggleCloseListing;
        const kind = toggleCloseBtn.dataset.listingKind;
        const pool = kind === "job" ? state.jobs : state.mabs;
        const found = pool.find((x) => x.id === id);
        if (found) {
          found.closed = !found.closed;
          if (kind === "mabs") found.status = found.closed ? "Sold / Closed" : "Available";
          _saveCustomListings();
          renderApplications();
          if (_isObjectId(id)) {
            _apiJson(`/api/${kind === "job" ? "jobs" : "mabs"}/${encodeURIComponent(id)}/status`, {
              method: "PATCH",
            }).catch(() => {});
          }
          _toast(found.closed ? "Listing marked closed." : "Listing reopened.", "info");
        }
        return;
      }

      const delBtn = e.target.closest("[data-delete-listing]");
      if (delBtn) {
        const id = delBtn.dataset.deleteListing;
        const kind = delBtn.dataset.listingKind;
        if (kind === "job") {
          state.jobs = state.jobs.filter((x) => x.id !== id);
        } else {
          state.mabs = state.mabs.filter((x) => x.id !== id);
        }
        _saveCustomListings();
        renderApplications();
        if (_isObjectId(id)) {
          _apiJson(`/api/${kind === "job" ? "jobs" : "mabs"}/${encodeURIComponent(id)}`, {
            method: "DELETE",
          }).catch(() => {});
        }
        _toast("Listing deleted.", "info");
        return;
      }

      // MVP Corner Dialog
      if (e.target.closest("#mvpCornerTrigger")) {
        document.getElementById("feedBackMVP")?.classList.toggle("hidden");
        return;
      }

      if (e.target.closest("#closeMvpBtn")) {
        document.getElementById("feedBackMVP")?.classList.add("hidden");
        return;
      }

      if (e.target.closest("#options")) {
        document.getElementById("whatToDo")?.classList.toggle("hidden");
        return;
      }

      const voteBtn = e.target.closest("[data-mvp-vote]");
      if (voteBtn) {
        const vote = voteBtn.dataset.mvpVote;
        document.querySelectorAll(".voteBtn").forEach((b) => b.classList.add("hidden"));
        fetch("/feedback/page/vote", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ voteData: { vote, page: "jobs" } }),
        })
          .then((r) => r.json())
          .then((data) => {
            const box = document.getElementById("x");
            if (box && data?.response) box.textContent = data.response;
          })
          .catch(() => {});
        _toast("Thanks for sharing your feedback!", "success");
      }
    });

    // Dynamic Form Submissions (Composer + Inline Quick Apply + MABS Offer)
    shell.addEventListener("submit", async (e) => {
      if (e.target.id === "jobForm") {
        _handleJobSubmit(e);
        return;
      }

      if (e.target.id === "itemForm") {
        _handleItemSubmit(e);
        return;
      }

      if (e.target.id === "quickApplyForm") {
        e.preventDefault();
        const jid = e.target.dataset.applyJobId;
        const contact = (document.getElementById("applyContactInput")?.value || "").trim();
        const portfolio = (document.getElementById("applyPortfolioInput")?.value || "").trim();
        const note = (document.getElementById("applyNoteInput")?.value || "").trim();
        const btn = e.target.querySelector("button[type='submit']");
        if (btn) btn.disabled = true;

        try {
          if (_isObjectId(jid)) {
            const res = await _apiJson(`/api/jobs/${encodeURIComponent(jid)}/apply`, {
              method: "POST",
              body: { contact, portfolio, note },
            });
            const job = state.jobs.find((j) => j.id === jid);
            if (job) job.applicants = Number(res?.applicants ?? (job.applicants || 0) + 1);
            if (res?.application) state.applications.unshift(res.application);
          } else {
            const job = state.jobs.find((j) => j.id === jid);
            if (job && !state.applications.some((a) => a.jobId === jid)) {
              job.applicants = (job.applicants || 0) + 1;
              state.applications.unshift({
                jobId: jid,
                appliedAt: "Just now",
                status: "Under Review",
                note,
              });
              _safeWriteJson(_keys().apps, state.applications);
            }
          }
          state.applyDrawerJobId = null;
          renderJobs();
          _toast("Application submitted! Track it under Apps.", "success");
        } catch (err) {
          _toast(err.message || "Could not submit application.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
        return;
      }

      if (e.target.id === "mabsOfferForm") {
        e.preventDefault();
        const mid = e.target.dataset.offerItemId;
        const amount = Number(document.getElementById("offerAmountInput")?.value || 0);
        const meetupSpot = (document.getElementById("offerSpotInput")?.value || "").trim();
        const msg = (document.getElementById("offerMsgInput")?.value || "").trim();
        const btn = e.target.querySelector("button[type='submit']");
        if (btn) btn.disabled = true;

        try {
          if (_isObjectId(mid)) {
            const res = await _apiJson(`/api/mabs/${encodeURIComponent(mid)}/offer`, {
              method: "POST",
              body: { amount, meetupSpot, message: msg },
            });
            state.offersLog[mid] = res?.offer || { amount, meetupSpot, msg, ts: Date.now() };
          } else {
            state.offersLog[mid] = { amount, meetupSpot, msg, ts: Date.now() };
            _safeWriteJson(_keys().offers, state.offersLog);
          }
          state.interestedMabsIds.add(mid);
          _safeWriteJson(_keys().interestedMabs, [...state.interestedMabsIds]);
          state.dealDrawerItemId = null;
          renderMabs();
          _toast("Offer sent & item added to Interested Items!", "success");
        } catch (err) {
          _toast(err.message || "Could not send offer.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      }
    });

    // Inputs & Selects
    document.getElementById("itemIntentSelect")?.addEventListener("change", _syncItemComposerIntent);

    const jobSearchEl = document.getElementById("jobSearchInput");
    jobSearchEl?.addEventListener("input", (e) => {
      state.filters.jobQuery = e.target.value;
      document.getElementById("clearJobSearch")?.classList.toggle("hidden", !e.target.value.trim());
      renderJobs();
    });
    if (window.MMUNSearchSuggest && jobSearchEl) {
      window.MMUNSearchSuggest.attach({
        input: jobSearchEl,
        getSuggestions: () => {
          const items = [];
          state.jobs.filter((j) => !j.closed).forEach((j) => {
            if (j.title) items.push({ label: j.title, value: j.title, meta: j.type || "Role", icon: "work" });
            if (j.company) items.push({ label: j.company, value: j.company, meta: j.location || "Organizer", icon: "business" });
            (j.skills || []).slice(0, 2).forEach((s) => {
              items.push({ label: s, value: s, meta: "Skill", icon: "code" });
            });
          });
          ["Attachment", "Internship", "Remote", "Campus Gig"].forEach((t) => {
            items.push({ label: t, value: t, meta: "Type", icon: "tune" });
          });
          return items;
        },
        onSelect: (item) => {
          state.filters.jobQuery = item.value;
          document.getElementById("clearJobSearch")?.classList.toggle("hidden", !item.value.trim());
          renderJobs();
        },
      });
    }

    document.getElementById("jobTypeFilter")?.addEventListener("change", (e) => {
      state.filters.jobType = e.target.value;
      renderJobs();
    });

    document.getElementById("jobSortSelect")?.addEventListener("change", (e) => {
      state.filters.jobSort = e.target.value;
      renderJobs();
    });

    const mabsSearchEl = document.getElementById("mabsSearchInput");
    mabsSearchEl?.addEventListener("input", (e) => {
      state.filters.mabsQuery = e.target.value;
      document.getElementById("clearMabsSearch")?.classList.toggle("hidden", !e.target.value.trim());
      renderMabs();
    });
    if (window.MMUNSearchSuggest && mabsSearchEl) {
      window.MMUNSearchSuggest.attach({
        input: mabsSearchEl,
        getSuggestions: () => {
          const items = [];
          state.mabs.filter((m) => !m.closed).forEach((m) => {
            if (m.title) items.push({ label: m.title, value: m.title, meta: _formatKsh(m.price), icon: "storefront" });
            if (m.location) items.push({ label: m.location, value: m.location, meta: "Meetup", icon: "location_on" });
            if (m.category) items.push({ label: m.category, value: m.category, meta: m.intent || "MABS", icon: "category" });
          });
          ["Laptop", "Calculator", "Books", "Wanted", "Service"].forEach((t) => {
            items.push({ label: t, value: t, meta: "Popular", icon: "trending_up" });
          });
          return items;
        },
        onSelect: (item) => {
          state.filters.mabsQuery = item.value;
          document.getElementById("clearMabsSearch")?.classList.toggle("hidden", !item.value.trim());
          renderMabs();
        },
      });
    }

    document.getElementById("mabsCategoryFilter")?.addEventListener("change", (e) => {
      state.filters.mabsCategory = e.target.value;
      renderMabs();
    });

    document.getElementById("mabsPriceFilter")?.addEventListener("change", (e) => {
      state.filters.mabsPrice = e.target.value;
      renderMabs();
    });

    document.getElementById("jobImageInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) _compressAndPreview(f, "jobUploadPreviewImg", "jobUploadEmpty", "jobUploadPreview", "jobDraftImg", "jobFile");
    });

    document.getElementById("itemImageInput")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (f) _compressAndPreview(f, "itemUploadPreviewImg", "itemUploadEmpty", "itemUploadPreview", "itemDraftImg", "itemFile");
    });
  }

  function init() {
    _initTheme();
    _loadState();
    _syncItemComposerIntent();
    _wireEvents();
    switchTab("jobs");
    switchSubTab("sub-jobs");
    _refreshFromServer();
  }

  window.JobsApp = {
    init,
    applyTheme,
    cycleTheme,
    switchTab,
    switchSubTab,
    setComposerMode,
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
