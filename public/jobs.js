/* ============================================================
   jobs.js — MMUN Opportunities & MABS Independent System
   - Strict collapsed cards: title, poster avatar + username,
     short description, Save & Apply/Offer, Expand button
   - 3-step guided job posting (with criteria) & MABS selling wizards
   - Full Applicant Review & MABS Buyer-Seller Exchange Lifecycle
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
      workMode: "Hybrid",
      positions: 2,
      location: "Nairobi · Remote OK",
      pay: "KSh 32,000 / mo",
      deadline: "2026-06-30",
      postedLabel: "3 days ago",
      applicants: 142,
      skills: ["Flutter", "Firebase", "Riverpod"],
      criteria: "Year 3+ CS/IT student or fresh grad. Must submit an active GitHub repo or Play Store link.",
      description:
        "6-month paid internship with a clear path to full-time. Work on real Flutter & Firebase production builds alongside senior mobile engineers.",
      image: "/Assets/jobs/job_mobile_dev_1796402072854.jpg",
      owner: "Stratech_Kenya",
      avatar: "/mediafiles/boynguitar.png",
      createdAt: 1764800000000,
    },
    {
      id: "job-campusvibe-creator",
      title: "Social Media Content Creator",
      company: "CampusVibe Media",
      type: "Part-time",
      workMode: "On-Site",
      positions: 3,
      location: "On-Campus Preferred",
      pay: "KSh 800 – 1,200 / reel",
      deadline: "2026-06-25",
      postedLabel: "5 days ago",
      applicants: 87,
      skills: ["Reels", "TikTok", "Canva", "CapCut"],
      criteria: "Active campus creator with at least 2 sample short-form reels and smartphone/camera access.",
      description:
        "Produce short-form campus reels and event highlights for student brands. Flexible 15–20 hrs/week built around your lecture timetable.",
      image: "/Assets/jobs/job_content_creator_1796402073898.jpg",
      owner: "CampusVibe",
      avatar: "/mediafiles/profileOfagirl.jpg",
      createdAt: 1764700000000,
    },
    {
      id: "job-moi-ict-attachment",
      title: "Campus Network & Systems Attachment",
      company: "Eldoret ICT Lab",
      type: "Attachment",
      workMode: "On-Site",
      positions: 4,
      location: "Eldoret · On-Site",
      pay: "KSh 18,000 stipend",
      deadline: "2026-07-10",
      postedLabel: "2 days ago",
      applicants: 54,
      skills: ["Linux", "MikroTik", "Helpdesk", "LAN"],
      criteria: "Official university industrial attachment letter required. Basic Linux CLI & Ethernet crimping familiarity.",
      description:
        "12-week industrial attachment supporting campus Wi-Fi access points, Ubuntu lab imaging, and student workstation diagnostics.",
      image: "/Assets/jobs/job_network_lab.jpg",
      owner: "Eldoret_ICT",
      avatar: "/mediafiles/MMUNlogo_production.png",
      createdAt: 1764850000000,
    },
    {
      id: "job-peer-tutor-cs",
      title: "Algorithms & Discrete Math Peer Tutor",
      company: "Academic Guild",
      type: "Campus Gig",
      workMode: "Flexible",
      positions: 2,
      location: "Science Complex / Online",
      pay: "KSh 650 / hour",
      deadline: "2026-06-20",
      postedLabel: "1 day ago",
      applicants: 29,
      skills: ["Data Structures", "C++", "Python"],
      criteria: "Grade A in Data Structures or Discrete Math; available evenings after 4 PM twice weekly.",
      description:
        "Lead small-group CAT revision clinics twice a week for 1st and 2nd year Computing cohorts. Evening slots after 4 PM.",
      image: "/Assets/jobs/job_peer_tutor.jpg",
      owner: "AcademicGuild",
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
  ];

  const SEED_INTERESTED_MABS = ["mabs-macbook-m1"];

  const state = {
    activeTab: "jobs",
    activeSubTab: "sub-listings",
    composerMode: null, // null | "choice" | "job" | "item"
    jobStep: 1,
    itemStep: 1,
    applyDrawerJobId: null,
    dealDrawerItemId: null,
    expandedCardIds: new Set(),
    jobDraftImg: "",
    jobFile: null,
    itemDraftImg: "",
    itemFile: null,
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
    const rootEl = document.querySelector("[data-current-user]");
    return (el?.textContent || rootEl?.dataset?.currentUser || "Comrade").trim() || "Comrade";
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

  function _safeUrl(raw, fallback = "") {
    const val = String(raw || "").trim();
    if (!val) return fallback;
    if (val.startsWith("/") && !val.startsWith("//")) return val;
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val)) return val;
    try {
      const u = new URL(val);
      if (u.protocol === "http:" || u.protocol === "https:") return u.href;
    } catch {
      // invalid URL
    }
    return fallback;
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

  /* ── Theme System ─────────────────────────────────────── */
  function applyTheme(mode) {
    const normalized = THEME_MODES.includes(mode) ? mode : "purple-dark";
    const root = document.documentElement;
    root.classList.remove("purple-dark", "purple-light", "simple-dark", "simple-light", "light-mode");
    root.classList.add(normalized);
    if (normalized === "purple-light") root.classList.add("light-mode");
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

  /* ── State Load / Sync ────────────────────────────────── */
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

      const serverJobs = Array.isArray(data.jobs) ? data.jobs : [];
      const serverMabs = Array.isArray(data.mabs) ? data.mabs : [];
      const closedMap = _safeReadJson(_keys().closedIds, {});

      const localJobs = _safeReadJson(_keys().customJobs, []).filter((lj) => !_isObjectId(lj.id));
      const seedJobsFiltered = SEED_JOBS.filter(
        (sj) => !serverJobs.some((j) => j.id === sj.id)
      ).map((j) => ({ ...j, closed: Boolean(closedMap[j.id]) }));

      const localMabs = _safeReadJson(_keys().customMabs, []).filter((lm) => !_isObjectId(lm.id));
      const seedMabsFiltered = SEED_MABS.filter(
        (sm) => !serverMabs.some((m) => m.id === sm.id)
      ).map((m) => ({
        ...m,
        status: closedMap[m.id] ? "Sold / Closed" : m.status,
        closed: Boolean(closedMap[m.id]),
      }));

      state.jobs = [...serverJobs, ...localJobs, ...seedJobsFiltered];
      state.mabs = [...serverMabs, ...localMabs, ...seedMabsFiltered];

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
      // Keep local/seed mode cleanly if DB offline
    }
  }

  /* ── Media Helpers ────────────────────────────────────── */
  function _mediaMarkup(src, alt, iconName, fallbackLabel) {
    const safeSrc = _safeUrl(src, "");
    if (safeSrc) {
      return `
        <div class="opp-media">
          <img
            src="${_esc(safeSrc)}"
            alt="${_esc(alt)}"
            loading="lazy"
            referrerPolicy="no-referrer"
            onerror="this.classList.add('hidden'); this.nextElementSibling.classList.remove('hidden');"
          />
          <div class="opp-media-fallback hidden">
            <span class="material-symbols-outlined" aria-hidden="true">${_esc(iconName)}</span>
            <span style="font-size:0.78rem;font-weight:600;">${_esc(fallbackLabel)}</span>
          </div>
        </div>`;
    }
    return "";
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
    if (stateProp === "jobDraftImg") {
      document.querySelectorAll("[data-job-cover-preset].is-active").forEach((b) => b.classList.remove("is-active"));
    }
  }

  /* ── Navigation & Wizard Step Logic ───────────────────── */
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

    if (tabId === "my-applications") renderApplications();
    else if (tabId === "marketplace") renderMabs();
    else renderJobs();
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

  function setJobStep(stepNum) {
    const errEl = document.getElementById("jobFormError");
    if (errEl) errEl.classList.add("hidden");

    if (stepNum === 2) {
      const title = (document.getElementById("jobTitleInput")?.value || "").trim();
      const company = (document.getElementById("jobCompanyInput")?.value || "").trim();
      if (!title || !company) {
        _toast("Enter Job Title and Company / Organizer first.", "error");
        return;
      }
    }
    if (stepNum === 3) {
      const loc = (document.getElementById("jobLocationInput")?.value || "").trim();
      const pay = (document.getElementById("jobPayInput")?.value || "").trim();
      const dl = (document.getElementById("jobDeadlineInput")?.value || "").trim();
      const crit = (document.getElementById("jobCriteriaInput")?.value || "").trim();
      if (!loc || !pay || !dl || !crit) {
        _toast("Fill in Location, Pay, Deadline, and Applicant Criteria.", "error");
        return;
      }
      _renderJobPreview();
    }

    state.jobStep = stepNum;
    const subLabels = {
      1: "Step 1 of 3 · Role & Organization",
      2: "Step 2 of 3 · Eligibility Criteria & Compensation",
      3: "Step 3 of 3 · Description, Banner & Preview",
    };
    const subEl = document.getElementById("jobStepSubtitle");
    if (subEl) subEl.textContent = subLabels[stepNum] || "";

    document.querySelectorAll("[data-job-pane]").forEach((pane) => {
      pane.classList.toggle("hidden", Number(pane.dataset.jobPane) !== stepNum);
    });
    document.querySelectorAll("[data-job-step-btn]").forEach((btn) => {
      const n = Number(btn.dataset.jobStepBtn);
      btn.classList.toggle("is-active", n === stepNum);
      btn.classList.toggle("is-done", n < stepNum);
    });
  }

  function _renderJobPreview() {
    const box = document.getElementById("jobLivePreviewBox");
    if (!box) return;
    const title = (document.getElementById("jobTitleInput")?.value || "").trim() || "Untitled Role";
    const company = (document.getElementById("jobCompanyInput")?.value || "").trim() || "Organizer";
    const type = document.getElementById("jobTypeSelect")?.value || "Internship";
    const workMode = document.getElementById("jobWorkModeSelect")?.value || "On-Site";
    const pay = (document.getElementById("jobPayInput")?.value || "").trim() || "Negotiable";
    const criteria = (document.getElementById("jobCriteriaInput")?.value || "").trim() || "No extra criteria specified.";
    const desc = (document.getElementById("jobDescInput")?.value || "").trim() || "Role summary will appear here.";

    box.innerHTML = `
      <span class="jobs-preview-kicker">Card &amp; Criteria Preview</span>
      <strong style="font-size:0.98rem;">${_esc(title)}</strong>
      <span style="font-size:0.82rem;color:var(--j-muted);">${_esc(company)} · ${_esc(type)} (${_esc(workMode)}) · ${_esc(pay)}</span>
      <span style="font-size:0.82rem;color:var(--j-ink);"><strong>Criteria:</strong> ${_esc(criteria)}</span>
      <span style="font-size:0.8rem;color:var(--j-muted);">${_esc(desc)}</span>
    `;
  }

  function setItemStep(stepNum) {
    const errEl = document.getElementById("itemFormError");
    if (errEl) errEl.classList.add("hidden");

    if (stepNum === 2) {
      const title = (document.getElementById("itemTitleInput")?.value || "").trim();
      if (!title) {
        _toast("Enter an item or service title first.", "error");
        return;
      }
    }
    if (stepNum === 3) {
      const loc = (document.getElementById("itemLocationInput")?.value || "").trim();
      if (!loc) {
        _toast("Enter a campus meetup spot.", "error");
        return;
      }
      _renderItemPreview();
    }

    state.itemStep = stepNum;
    const subLabels = {
      1: "Step 1 of 3 · Item & Category",
      2: "Step 2 of 3 · Price & Meetup Spot",
      3: "Step 3 of 3 · Specs, Photo & Preview",
    };
    const subEl = document.getElementById("itemStepSubtitle");
    if (subEl) subEl.textContent = subLabels[stepNum] || "";

    document.querySelectorAll("[data-item-pane]").forEach((pane) => {
      pane.classList.toggle("hidden", Number(pane.dataset.itemPane) !== stepNum);
    });
    document.querySelectorAll("[data-item-step-btn]").forEach((btn) => {
      const n = Number(btn.dataset.itemStepBtn);
      btn.classList.toggle("is-active", n === stepNum);
      btn.classList.toggle("is-done", n < stepNum);
    });
  }

  function _renderItemPreview() {
    const box = document.getElementById("itemLivePreviewBox");
    if (!box) return;
    const intent = document.getElementById("itemIntentSelect")?.value || "For Sale";
    const cat = document.getElementById("itemCategorySelect")?.value || "Electronics";
    const title = (document.getElementById("itemTitleInput")?.value || "").trim() || "Untitled Listing";
    const price = Number(document.getElementById("itemPriceInput")?.value || 0);
    const loc = (document.getElementById("itemLocationInput")?.value || "").trim() || "Campus";
    const desc = (document.getElementById("itemDescInput")?.value || "").trim() || "Description & specs will appear here.";

    box.innerHTML = `
      <span class="jobs-preview-kicker">MABS Listing Preview</span>
      <strong style="font-size:0.98rem;">${_esc(title)}</strong>
      <span style="font-size:0.82rem;color:var(--j-muted);">${_esc(intent)} · ${_esc(cat)} · ${_formatKsh(price)} · Meetup: ${_esc(loc)}</span>
      <span style="font-size:0.8rem;color:var(--j-muted);">${_esc(desc)}</span>
    `;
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

    if (mode === "job") {
      setJobStep(1);
      if (window.SmartDateTime && typeof window.SmartDateTime.applyDefaults === "function") {
        window.SmartDateTime.applyDefaults(jobV);
      }
    } else if (mode === "item") {
      setItemStep(1);
      _syncItemComposerIntent();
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
      if (titleInput) titleInput.placeholder = "e.g. Wanted: Clean Core i5 Laptop";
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
    setTxt("appsTotalCounter", myListingsCount + appsCount + intCount);
  }

  /* ── Quick Apply & MABS Offer Drawers ─────────────────── */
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
          <h2 class="jobs-panel-title">Apply · ${_esc(job.title)}</h2>
          <p class="jobs-panel-sub">${_esc(job.company)} · ${_esc(job.location)} (${_esc(job.workMode || "On-Site")}) · ${_esc(job.pay)}</p>
        </div>
        <button type="button" class="jobs-icon-close" data-close-apply-drawer aria-label="Close application drawer">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      ${
        job.criteria
          ? `<div class="opp-criteria-box" style="margin-bottom:14px;"><strong>Poster Criteria &amp; Requirements</strong>${_esc(job.criteria)}</div>`
          : ""
      }
      <form id="quickApplyForm" class="jobs-form-grid" data-apply-job-id="${_esc(job.id)}">
        <div class="jobs-field">
          <label for="applyNameInput" class="jobs-field-label">Applicant Username</label>
          <input id="applyNameInput" type="text" class="jobs-input" value="${_esc(me)}" readonly />
        </div>
        <div class="jobs-field">
          <label for="applyContactInput" class="jobs-field-label">Phone / WhatsApp or Email *</label>
          <input id="applyContactInput" type="text" class="jobs-input" placeholder="e.g. 07XX XXX XXX or name@student.ac.ke" required />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="applyPortfolioInput" class="jobs-field-label">GitHub / CV / Portfolio Link (https://)</label>
          <input id="applyPortfolioInput" type="url" class="jobs-input" placeholder="https://github.com/yourhandle" />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="applyNoteInput" class="jobs-field-label">How do you meet the criteria? (Short Pitch) *</label>
          <textarea id="applyNoteInput" class="jobs-textarea" rows="3" placeholder="Highlight relevant coursework, portfolio samples, or weekly availability..." required></textarea>
        </div>
        <div class="jobs-form-footer jobs-field-span2">
          <a href="/chats?user=${encodeURIComponent(job.owner || job.company)}" class="jobs-ghost-btn">Message Poster</a>
          <button type="button" class="jobs-ghost-btn" data-close-apply-drawer>Cancel</button>
          <button type="submit" class="jobs-primary-btn">Submit Application</button>
        </div>
      </form>
    `;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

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
    const existing = state.offersLog[item.id] || item.myOffer;
    drawer.classList.remove("hidden");
    drawer.innerHTML = `
      <div class="jobs-panel-head">
        <div>
          <h2 class="jobs-panel-title">${isWanted ? "Submit Item Offer" : "Make Offer / Arrange Exchange"} · ${_esc(item.title)}</h2>
          <p class="jobs-panel-sub">Posted by <span class="mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span> · Meetup: ${_esc(item.location)} · ${_formatKsh(item.price)}</p>
        </div>
        <button type="button" class="jobs-icon-close" data-close-deal-drawer aria-label="Close offer drawer">
          <span class="material-symbols-outlined">close</span>
        </button>
      </div>
      <form id="mabsOfferForm" class="jobs-form-grid" data-offer-item-id="${_esc(item.id)}">
        <div class="jobs-field">
          <label for="offerAmountInput" class="jobs-field-label">${isWanted ? "Your Asking Price (KSh) *" : "Your Offer (KSh) *"}</label>
          <input id="offerAmountInput" type="number" min="0" step="50" class="jobs-input" value="${existing?.amount || (item.price > 0 ? item.price : "")}" required />
        </div>
        <div class="jobs-field">
          <label for="offerSpotInput" class="jobs-field-label">Proposed Campus Meetup Spot</label>
          <input id="offerSpotInput" type="text" class="jobs-input" value="${_esc(existing?.meetupSpot || item.location)}" />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="offerTimeInput" class="jobs-field-label">Preferred Meetup Time (optional)</label>
          <input id="offerTimeInput" type="text" class="jobs-input" value="${_esc(existing?.meetupTime || "")}" placeholder="e.g. Today 4:30 PM or Tomorrow Noon" />
        </div>
        <div class="jobs-field jobs-field-span2">
          <label for="offerMsgInput" class="jobs-field-label">Message to @${_esc(item.seller)} *</label>
          <textarea id="offerMsgInput" class="jobs-textarea" rows="2" placeholder="${isWanted ? "Share condition, specs, and inspection availability..." : "Confirm availability, condition questions, or payment method (Cash/M-Pesa)..."}" required>${_esc(existing?.msg || "")}</textarea>
        </div>
        <div class="jobs-form-footer jobs-field-span2">
          <a href="/chats?user=${encodeURIComponent(item.seller)}" class="jobs-ghost-btn">Open MMUN Chat</a>
          <button type="button" class="jobs-ghost-btn" data-close-deal-drawer>Cancel</button>
          <button type="submit" class="jobs-primary-btn">${existing ? "Update Offer" : isWanted ? "Send Offer" : "Send Exchange Offer"}</button>
        </div>
      </form>
    `;
    drawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /* ── Render Jobs (Strict Collapsed Card + Expandable Details) ── */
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
        const hay = `${j.title} ${j.company} ${j.owner} ${j.type} ${j.location} ${j.criteria || ""} ${j.description} ${(j.skills || []).join(" ")}`.toLowerCase();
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
          <span style="font-size:0.86rem;">Clear your search or press + Create to post a job with criteria.</span>
        </div>`;
      return;
    }

    const appliedIds = new Set(state.applications.map((a) => a.jobId));

    grid.innerHTML = pool
      .map((job) => {
        const isApplied = appliedIds.has(job.id);
        const isSaved = state.savedJobIds.has(job.id);
        const dl = _formatDeadline(job.deadline);
        const skillsLine = (job.skills || []).join(", ");
        const posterUsername = job.owner || job.company;
        const avatarSrc = _safeUrl(job.avatar, "/mediafiles/defaultProfile.png");
        const cardKey = `job:${job.id}`;
        const isExpanded = state.expandedCardIds.has(cardKey);

        return `
          <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-job-id="${_esc(job.id)}" data-card-key="${_esc(cardKey)}">
            <div class="opp-body">
              <div class="opp-poster-row">
                <div class="opp-poster-id">
                  <img
                    class="opp-poster-avatar mmun-profile-link"
                    data-profile-user="${_esc(posterUsername)}"
                    src="${_esc(avatarSrc)}"
                    alt="@${_esc(posterUsername)}"
                    onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';"
                  />
                  <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(posterUsername)}">@${_esc(posterUsername)}</span>
                </div>
              </div>

              <h3 class="opp-title">${_esc(job.title)}</h3>

              ${_mediaMarkup(job.image, job.title, "work_outline", `${job.company} · ${job.type}`)}

              <p class="opp-short-desc">${_esc(job.description)}</p>

              <div class="opp-details-extra">
                <p class="opp-desc">${_esc(job.description)}</p>

                <div class="opp-detail-kv">
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Organization</span>
                    <span class="opp-kv-val">${_esc(job.company)}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Compensation</span>
                    <span class="opp-kv-val opp-kv-mono">${_esc(job.pay)}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Type &amp; Mode</span>
                    <span class="opp-kv-val">${_esc(job.type)} · ${_esc(job.workMode || "On-Site")}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Location</span>
                    <span class="opp-kv-val">${_esc(job.location)}</span>
                  </div>
                </div>

                ${
                  job.criteria
                    ? `<div class="opp-criteria-box"><strong>Eligibility &amp; Posting Criteria</strong>${_esc(job.criteria)}</div>`
                    : ""
                }

                ${
                  skillsLine
                    ? `<div class="opp-specs-row"><span><strong>Skills:</strong> ${_esc(skillsLine)}</span></div>`
                    : ""
                }

                <div class="opp-specs-row">
                  <span>${job.applicants} applicant(s) · ${Number(job.positions || 1)} slot(s)</span>
                  <span class="${dl.soon ? "opp-deadline-soon" : ""}">Due ${_esc(dl.text)}</span>
                </div>
              </div>

              <div class="opp-footer">
                ${
                  job.isMine
                    ? `<button type="button" class="jobs-primary-btn" data-open-workspace-post="${_esc(job.id)}">Manage (${(job.receivedApplications || []).length})</button>`
                    : `<button
                        type="button"
                        class="jobs-primary-btn ${isApplied ? "is-done" : ""}"
                        data-open-apply="${_esc(job.id)}"
                        ${isApplied ? "disabled" : ""}
                      >
                        ${isApplied ? "Applied ✓" : "Apply"}
                      </button>`
                }
                <button
                  type="button"
                  class="jobs-ghost-btn ${isSaved ? "is-active" : ""}"
                  data-toggle-save-job="${_esc(job.id)}"
                >
                  ${isSaved ? "Saved ✓" : "Save"}
                </button>
                <button
                  type="button"
                  class="opp-expand-btn"
                  data-toggle-opp-details="${_esc(cardKey)}"
                  aria-expanded="${isExpanded}"
                >
                  <span>${isExpanded ? "Collapse" : "Expand"}</span>
                  <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                </button>
              </div>
            </div>
          </article>`;
      })
      .join("");
  }

  /* ── Render MABS (Strict Collapsed Card + Expandable Specs) ── */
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
          <span style="font-size:0.86rem;">Try another budget or category, or tap + Create to sell or request an item.</span>
        </div>`;
      return;
    }

    grid.innerHTML = pool
      .map((item) => {
        const isInterested = state.interestedMabsIds.has(item.id);
        const isWanted = item.intent === "Wanted";
        const isService = item.intent === "Service";
        const ctaLabel = isWanted ? "Offer Item" : isService ? "Book" : "Buy / Offer";
        const iconName = isWanted ? "search_check" : isService ? "build" : "shopping_bag";
        const existingOffer = state.offersLog[item.id] || item.myOffer;
        const avatarSrc = _safeUrl(item.avatar, "/mediafiles/defaultProfile.png");
        const cardKey = `mabs:${item.id}`;
        const isExpanded = state.expandedCardIds.has(cardKey);

        return `
          <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-mabs-id="${_esc(item.id)}" data-card-key="${_esc(cardKey)}">
            <div class="opp-body">
              <div class="opp-poster-row">
                <div class="opp-poster-id">
                  <img
                    class="opp-poster-avatar mmun-profile-link"
                    data-profile-user="${_esc(item.seller)}"
                    src="${_esc(avatarSrc)}"
                    alt="@${_esc(item.seller)}"
                    onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';"
                  />
                  <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span>
                </div>
              </div>

              <h3 class="opp-title">${_esc(item.title)}</h3>

              <p class="opp-short-desc">${_esc(item.description)}</p>

              <div class="opp-details-extra">
                ${_mediaMarkup(item.image, item.title, iconName, `${item.intent} · ${item.category}`)}
                <p class="opp-desc">${_esc(item.description)}</p>

                <div class="opp-detail-kv">
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">${isWanted ? "Max Budget" : isService ? "Starting Rate" : "Price"}</span>
                    <span class="opp-kv-val opp-kv-mono">${_formatKsh(item.price)}${item.negotiable ? " (Neg.)" : ""}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Type &amp; Condition</span>
                    <span class="opp-kv-val">${_esc(item.intent)} · ${_esc(item.condition)}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Meetup Spot</span>
                    <span class="opp-kv-val">${_esc(item.location)}</span>
                  </div>
                  <div class="opp-kv-item">
                    <span class="opp-kv-label">Status</span>
                    <span class="opp-kv-val">${_esc(item.status)}</span>
                  </div>
                </div>

                <div class="opp-specs-row">
                  <span>Category: ${_esc(item.category)}</span>
                  <span>${item.tradesCount} trades${item.verified ? " · Verified" : ""}</span>
                </div>
              </div>

              <div class="opp-footer">
                ${
                  item.isMine
                    ? `<button type="button" class="jobs-primary-btn" data-open-workspace-post="${_esc(item.id)}">Manage (${(item.receivedOffers || []).length})</button>`
                    : `<button type="button" class="jobs-primary-btn" data-open-deal="${_esc(item.id)}">
                        ${_esc(existingOffer ? `Offer: ${existingOffer.status || "Sent"}` : ctaLabel)}
                      </button>`
                }
                <button
                  type="button"
                  class="jobs-ghost-btn ${isInterested ? "is-active" : ""}"
                  data-toggle-interest="${_esc(item.id)}"
                >
                  ${isInterested ? "Saved ✓" : "Save"}
                </button>
                <button
                  type="button"
                  class="opp-expand-btn"
                  data-toggle-opp-details="${_esc(cardKey)}"
                  aria-expanded="${isExpanded}"
                >
                  <span>${isExpanded ? "Collapse" : "Expand"}</span>
                  <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                </button>
              </div>
            </div>
          </article>`;
      })
      .join("");
  }

  /* ── Render Workspace (My Posts & Inbox + My Job Apps + My Exchanges + Saved) ── */
  function _statusColorClass(st) {
    if (st === "Accepted" || st === "Completed" || st === "Meetup Scheduled") return "is-good";
    if (st === "Shortlisted" || st === "Pending" || st === "Under Review") return "is-warn";
    if (st === "Declined" || st === "Cancelled") return "is-bad";
    return "";
  }

  function renderApplications() {
    _syncCounters();

    const appsEl = document.getElementById("appliedJobsList");
    const itemsEl = document.getElementById("interestedItemsList");
    const savedEl = document.getElementById("savedJobsList");
    const mineEl = document.getElementById("myListingsList");

    if (mineEl) {
      const myJobs = state.jobs.filter((j) => j.isMine).map((j) => ({ kind: "job", item: j }));
      const myMabs = state.mabs.filter((m) => m.isMine).map((m) => ({ kind: "mabs", item: m }));
      const combined = [...myJobs, ...myMabs].sort((a, b) => (b.item.createdAt || 0) - (a.item.createdAt || 0));

      if (!combined.length) {
        mineEl.innerHTML = `
          <div class="jobs-empty-card">
            <strong style="color:var(--j-ink);font-size:1rem;">You haven't posted any jobs or MABS items yet</strong>
            <span style="font-size:0.86rem;">Press + Create to publish a job with criteria or list an item on MABS. Your applicants and buyer offers will appear here.</span>
          </div>`;
      } else {
        mineEl.innerHTML = combined
          .map(({ kind, item }) => {
            if (kind === "job") {
              const apps = Array.isArray(item.receivedApplications) ? item.receivedApplications : [];
              const appsHtml = apps.length
                ? apps
                    .map((a) => {
                      const portfolioUrl = _safeUrl(a.portfolio, "");
                      const avatarUrl = _safeUrl(a.applicantAvatar, "/mediafiles/defaultProfile.png");
                      return `
                        <div class="console-entry">
                          <div class="console-entry-top">
                            <div class="console-entry-user">
                              <img src="${_esc(avatarUrl)}" alt="@${_esc(a.applicant)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                              <div>
                                <strong class="mmun-profile-link" data-profile-user="${_esc(a.applicant)}">@${_esc(a.applicant)}</strong>
                                <div style="font-size:0.74rem;color:var(--j-muted);">Applied ${_esc(a.appliedAtLabel || "recently")}</div>
                              </div>
                            </div>
                            <span class="console-status-text ${_statusColorClass(a.status)}">${_esc(a.status || "Under Review")}</span>
                          </div>
                          <p class="console-entry-note">${_esc(a.note)}</p>
                          <div class="console-entry-sub">
                            <span><strong>Contact:</strong> ${_esc(a.contact)}</span>
                            ${
                              portfolioUrl
                                ? `<a href="${_esc(portfolioUrl)}" target="_blank" rel="noopener noreferrer">Open Portfolio ↗</a>`
                                : ""
                            }
                          </div>
                          <div class="console-actions-row">
                            <button type="button" class="console-mini-btn ${a.status === "Shortlisted" ? "is-primary" : ""}" data-review-app="${_esc(item.id)}" data-app-id="${_esc(a.id)}" data-app-status="Shortlisted">Shortlist</button>
                            <button type="button" class="console-mini-btn ${a.status === "Accepted" ? "is-success" : ""}" data-review-app="${_esc(item.id)}" data-app-id="${_esc(a.id)}" data-app-status="Accepted">Accept</button>
                            <button type="button" class="console-mini-btn is-danger" data-review-app="${_esc(item.id)}" data-app-id="${_esc(a.id)}" data-app-status="Declined">Decline</button>
                            <a href="/chats?user=${encodeURIComponent(a.applicant)}" class="console-mini-btn">Chat</a>
                          </div>
                        </div>`;
                    })
                    .join("")
                : `<div class="console-entry"><span style="font-size:0.83rem;color:var(--j-muted);">No applicants yet. Once candidates apply, you can Shortlist, Accept, Decline, or Chat with them here.</span></div>`;

              return `
                <article class="console-listing-card" data-console-id="${_esc(item.id)}">
                  <div class="console-listing-head">
                    <div>
                      <div class="console-listing-meta">JOB POST · ${_esc(item.type)} · ${_esc(item.closed ? "Closed" : "Open")} · ${_esc(item.pay)}</div>
                      <h3 class="console-listing-title">${_esc(item.title)}</h3>
                      <div style="font-size:0.82rem;color:var(--j-muted);">Applicants (${apps.length})${item.criteria ? ` · Criteria: ${_esc(item.criteria)}` : ""}</div>
                    </div>
                    <div class="console-actions-row">
                      <button type="button" class="jobs-ghost-btn" data-toggle-close-listing="${_esc(item.id)}" data-listing-kind="job">${item.closed ? "Reopen" : "Mark Closed"}</button>
                      <button type="button" class="jobs-ghost-btn" data-delete-listing="${_esc(item.id)}" data-listing-kind="job">Delete</button>
                    </div>
                  </div>
                  <div class="console-inbox-list">${appsHtml}</div>
                </article>`;
            }

            // MABS seller exchange management card
            const offers = Array.isArray(item.receivedOffers) ? item.receivedOffers : [];
            const offersHtml = offers.length
              ? offers
                  .map((o) => {
                    const buyerAvatar = _safeUrl(o.buyerAvatar, "/mediafiles/defaultProfile.png");
                    const st = o.status || "Pending";
                    return `
                      <div class="console-entry">
                        <div class="console-entry-top">
                          <div class="console-entry-user">
                            <img src="${_esc(buyerAvatar)}" alt="@${_esc(o.buyer)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                            <div>
                              <strong class="mmun-profile-link" data-profile-user="${_esc(o.buyer)}">@${_esc(o.buyer)}</strong>
                              <div style="font-size:0.74rem;color:var(--j-muted);">Offer ${_formatKsh(o.amount)} · ${_esc(o.createdLabel || "recently")}</div>
                            </div>
                          </div>
                          <span class="console-status-text ${_statusColorClass(st)}">${_esc(st)}</span>
                        </div>
                        <p class="console-entry-note">${_esc(o.message)}</p>
                        <div class="console-entry-sub">
                          <span><strong>Meetup Spot:</strong> ${_esc(o.meetupSpot || item.location)}</span>
                          ${o.meetupTime ? `<span><strong>Time:</strong> ${_esc(o.meetupTime)}</span>` : ""}
                          ${o.sellerNote ? `<span><strong>Your Note:</strong> ${_esc(o.sellerNote)}</span>` : ""}
                        </div>
                        <div class="console-actions-row">
                          <button type="button" class="console-mini-btn ${st === "Accepted" ? "is-primary" : ""}" data-review-offer="${_esc(item.id)}" data-offer-id="${_esc(o.id)}" data-offer-status="Accepted">Accept Offer</button>
                          <button type="button" class="console-mini-btn ${st === "Meetup Scheduled" ? "is-primary" : ""}" data-review-offer="${_esc(item.id)}" data-offer-id="${_esc(o.id)}" data-offer-status="Meetup Scheduled">Confirm Meetup</button>
                          <button type="button" class="console-mini-btn ${st === "Completed" ? "is-success" : ""}" data-review-offer="${_esc(item.id)}" data-offer-id="${_esc(o.id)}" data-offer-status="Completed">Complete Exchange</button>
                          <button type="button" class="console-mini-btn is-danger" data-review-offer="${_esc(item.id)}" data-offer-id="${_esc(o.id)}" data-offer-status="Declined">Decline</button>
                          <a href="/chats?user=${encodeURIComponent(o.buyer)}" class="console-mini-btn">Chat</a>
                        </div>
                      </div>`;
                  })
                  .join("")
              : `<div class="console-entry"><span style="font-size:0.83rem;color:var(--j-muted);">No buyer offers yet. Incoming offers and meetup requests will appear here for you to accept and hand over.</span></div>`;

            return `
              <article class="console-listing-card" data-console-id="${_esc(item.id)}">
                <div class="console-listing-head">
                  <div>
                    <div class="console-listing-meta">MABS · ${_esc(item.intent)} · ${_esc(item.status)} · ${_formatKsh(item.price)}</div>
                    <h3 class="console-listing-title">${_esc(item.title)}</h3>
                    <div style="font-size:0.82rem;color:var(--j-muted);">Buyer Offers (${offers.length}) · Meetup: ${_esc(item.location)}</div>
                  </div>
                  <div class="console-actions-row">
                    <button type="button" class="jobs-ghost-btn" data-toggle-close-listing="${_esc(item.id)}" data-listing-kind="mabs">${item.closed ? "Reopen" : "Mark Sold"}</button>
                    <button type="button" class="jobs-ghost-btn" data-delete-listing="${_esc(item.id)}" data-listing-kind="mabs">Delete</button>
                  </div>
                </div>
                <div class="console-inbox-list">${offersHtml}</div>
              </article>`;
          })
          .join("");
      }
    }

    if (appsEl) {
      if (!state.applications.length) {
        appsEl.innerHTML = `<div class="jobs-empty-card"><strong>No submitted job applications yet</strong><span>Press Apply on any opportunity in Jobs to track shortlist and acceptance updates here.</span></div>`;
      } else {
        appsEl.innerHTML = state.applications
          .map((app) => {
            const job = state.jobs.find((j) => j.id === app.jobId);
            if (!job) return "";
            const dl = _formatDeadline(job.deadline);
            const poster = job.owner || job.company;
            const avatarSrc = _safeUrl(job.avatar, "/mediafiles/defaultProfile.png");
            const cardKey = `app:${job.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            return `
              <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
                <div class="opp-body">
                  <div class="opp-poster-row">
                    <div class="opp-poster-id">
                      <img class="opp-poster-avatar mmun-profile-link" data-profile-user="${_esc(poster)}" src="${_esc(avatarSrc)}" alt="@${_esc(poster)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                      <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(poster)}">@${_esc(poster)}</span>
                    </div>
                    <span class="console-status-text ${_statusColorClass(app.status)}">${_esc(app.status)}</span>
                  </div>
                  <h3 class="opp-title">${_esc(job.title)}</h3>
                  ${_mediaMarkup(job.image, job.title, "work_outline", `${job.company} · ${job.type}`)}
                  <p class="opp-short-desc">${_esc(app.note || job.description)}</p>
                  <div class="opp-details-extra">
                    <div class="opp-detail-kv">
                      <div class="opp-kv-item"><span class="opp-kv-label">Company</span><span class="opp-kv-val">${_esc(job.company)}</span></div>
                      <div class="opp-kv-item"><span class="opp-kv-label">Applied</span><span class="opp-kv-val">${_esc(app.appliedAt)}</span></div>
                    </div>
                    <p class="opp-desc">${_esc(job.description)}</p>
                    <div class="opp-specs-row">
                      <span>${_esc(job.pay)}</span>
                      <span class="${dl.soon ? "opp-deadline-soon" : ""}">Due ${_esc(dl.text)}</span>
                    </div>
                  </div>
                  <div class="opp-footer">
                    <a href="/chats?user=${encodeURIComponent(poster)}" class="jobs-primary-btn">Message</a>
                    <button type="button" class="jobs-ghost-btn" data-withdraw-app="${_esc(job.id)}">Withdraw</button>
                    <button type="button" class="opp-expand-btn" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                      <span>${isExpanded ? "Collapse" : "Expand"}</span>
                      <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                    </button>
                  </div>
                </div>
              </article>`;
          })
          .join("");
      }
    }

    if (itemsEl) {
      const watched = state.mabs.filter((m) => state.interestedMabsIds.has(m.id) || state.offersLog[m.id] || m.myOffer);
      if (!watched.length) {
        itemsEl.innerHTML = `<div class="jobs-empty-card"><strong>No active MABS offers or exchanges</strong><span>Send an offer or save an item on MABS to coordinate meetups and handovers here.</span></div>`;
      } else {
        itemsEl.innerHTML = watched
          .map((item) => {
            const offer = state.offersLog[item.id] || item.myOffer;
            const st = offer?.status || (offer ? "Pending" : "Watching");
            const avatarSrc = _safeUrl(item.avatar, "/mediafiles/defaultProfile.png");
            const cardKey = `watch:${item.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            const reachedOffer = Boolean(offer);
            const reachedAccept = ["Accepted", "Meetup Scheduled", "Completed"].includes(st);
            const reachedMeetup = ["Meetup Scheduled", "Completed"].includes(st);
            const reachedDone = st === "Completed";

            return `
            <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
              <div class="opp-body">
                <div class="opp-poster-row">
                  <div class="opp-poster-id">
                    <img class="opp-poster-avatar mmun-profile-link" data-profile-user="${_esc(item.seller)}" src="${_esc(avatarSrc)}" alt="@${_esc(item.seller)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                    <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(item.seller)}">@${_esc(item.seller)}</span>
                  </div>
                  <span class="console-status-text ${_statusColorClass(st)}">${_esc(st)}</span>
                </div>
                <h3 class="opp-title">${_esc(item.title)}</h3>
                <p class="opp-short-desc">${_esc(offer?.msg || item.description)}</p>
                ${
                  offer
                    ? `<div class="exchange-stepper" aria-label="Exchange progress">
                        <div class="exchange-step ${reachedOffer ? "is-reached" : ""}">1. Offer</div>
                        <div class="exchange-step ${reachedAccept ? "is-reached" : ""}">2. Accepted</div>
                        <div class="exchange-step ${reachedMeetup ? "is-reached" : ""}">3. Meetup</div>
                        <div class="exchange-step ${reachedDone ? "is-reached" : ""}">4. Handed Over</div>
                      </div>`
                    : ""
                }
                <div class="opp-details-extra">
                  <div class="opp-detail-kv">
                    <div class="opp-kv-item"><span class="opp-kv-label">Your Offer</span><span class="opp-kv-val opp-kv-mono">${_formatKsh(offer?.amount ?? item.price)}</span></div>
                    <div class="opp-kv-item"><span class="opp-kv-label">Meetup Spot</span><span class="opp-kv-val">${_esc(offer?.meetupSpot || item.location)}</span></div>
                  </div>
                  ${offer?.meetupTime ? `<div class="opp-specs-row"><span><strong>Time:</strong> ${_esc(offer.meetupTime)}</span></div>` : ""}
                  ${offer?.sellerNote ? `<div class="opp-criteria-box"><strong>Seller Update</strong>${_esc(offer.sellerNote)}</div>` : ""}
                  <p class="opp-desc">${_esc(item.description)}</p>
                </div>
                <div class="opp-footer">
                  <a href="/chats?user=${encodeURIComponent(item.seller)}" class="jobs-primary-btn">Chat Seller</a>
                  ${
                    offer && (st === "Accepted" || st === "Meetup Scheduled") && offer.id
                      ? `<button type="button" class="jobs-ghost-btn" data-buyer-offer-action="${_esc(item.id)}" data-offer-id="${_esc(offer.id)}" data-offer-status="Completed">Confirm Received</button>`
                      : `<button type="button" class="jobs-ghost-btn" data-toggle-interest="${_esc(item.id)}">Remove</button>`
                  }
                  <button type="button" class="opp-expand-btn" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                    <span>${isExpanded ? "Collapse" : "Expand"}</span>
                    <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                  </button>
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
        savedEl.innerHTML = `<div class="jobs-empty-card"><strong>No saved jobs yet</strong><span>Press Save on any job to bookmark it for later.</span></div>`;
      } else {
        savedEl.innerHTML = savedJobs
          .map((job) => {
            const isApplied = appliedIds.has(job.id);
            const poster = job.owner || job.company;
            const avatarSrc = _safeUrl(job.avatar, "/mediafiles/defaultProfile.png");
            const cardKey = `saved:${job.id}`;
            const isExpanded = state.expandedCardIds.has(cardKey);
            return `
              <article class="opp-card ${isExpanded ? "is-expanded" : ""}" data-card-key="${_esc(cardKey)}">
                <div class="opp-body">
                  <div class="opp-poster-row">
                    <div class="opp-poster-id">
                      <img class="opp-poster-avatar mmun-profile-link" data-profile-user="${_esc(poster)}" src="${_esc(avatarSrc)}" alt="@${_esc(poster)}" onerror="this.onerror=null;this.src='/mediafiles/defaultProfile.png';" />
                      <span class="opp-poster-name mmun-profile-link" data-profile-user="${_esc(poster)}">@${_esc(poster)}</span>
                    </div>
                  </div>
                  <h3 class="opp-title">${_esc(job.title)}</h3>
                  ${_mediaMarkup(job.image, job.title, "work_outline", `${job.company} · ${job.type}`)}
                  <p class="opp-short-desc">${_esc(job.description)}</p>
                  <div class="opp-details-extra">
                    <div class="opp-detail-kv">
                      <div class="opp-kv-item"><span class="opp-kv-label">Organization</span><span class="opp-kv-val">${_esc(job.company)}</span></div>
                      <div class="opp-kv-item"><span class="opp-kv-label">Pay</span><span class="opp-kv-val opp-kv-mono">${_esc(job.pay)}</span></div>
                    </div>
                    <p class="opp-desc">${_esc(job.description)}</p>
                  </div>
                  <div class="opp-footer">
                    <button type="button" class="jobs-primary-btn ${isApplied ? "is-done" : ""}" data-jump-apply="${_esc(job.id)}" ${isApplied ? "disabled" : ""}>
                      ${isApplied ? "Applied ✓" : "Apply"}
                    </button>
                    <button type="button" class="jobs-ghost-btn" data-toggle-save-job="${_esc(job.id)}">Unsave</button>
                    <button type="button" class="opp-expand-btn" data-toggle-opp-details="${_esc(cardKey)}" aria-expanded="${isExpanded}">
                      <span>${isExpanded ? "Collapse" : "Expand"}</span>
                      <span class="opp-details-chevron" aria-hidden="true">${isExpanded ? "▴" : "▾"}</span>
                    </button>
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
    const workMode = document.getElementById("jobWorkModeSelect")?.value || "On-Site";
    const positions = Number(document.getElementById("jobPositionsInput")?.value || 1);
    const location = (document.getElementById("jobLocationInput")?.value || "").trim();
    const pay = (document.getElementById("jobPayInput")?.value || "").trim();
    const deadline = document.getElementById("jobDeadlineInput")?.value || "";
    const skillsRaw = (document.getElementById("jobSkillsInput")?.value || "").trim();
    const criteria = (document.getElementById("jobCriteriaInput")?.value || "").trim();
    const description = (document.getElementById("jobDescInput")?.value || "").trim();
    const errEl = document.getElementById("jobFormError");

    if (!title || !company || !location || !pay || !deadline || !criteria || !description) {
      if (errEl) {
        errEl.textContent = "Complete all required fields including Applicant Criteria and Description.";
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
      fd.append("workMode", workMode);
      fd.append("positions", String(positions));
      fd.append("location", location);
      fd.append("pay", pay);
      fd.append("deadline", deadline);
      fd.append("skills", skillsRaw);
      fd.append("criteria", criteria);
      fd.append("description", description);
      if (state.jobFile) {
        fd.append("image", state.jobFile);
      } else if (state.jobDraftImg && state.jobDraftImg.startsWith("/Assets/")) {
        fd.append("image", state.jobDraftImg);
      }

      const uploadFn =
        typeof window.uploadWithProgress === "function"
          ? (opts) => window.uploadWithProgress(opts)
          : async (opts) => {
              const r = await fetch(opts.url, { method: opts.method, body: opts.body, credentials: "same-origin" });
              return { ok: r.ok, status: r.status, data: await r.json() };
            };

      let createdJob = null;
      try {
        const result = await uploadFn({
          url: "/api/jobs",
          method: "POST",
          body: fd,
          label: "Publishing job...",
          liveNoticeType: "post",
        });
        createdJob = result?.data?.job || null;
      } catch (apiErr) {
        if (apiErr?.status && apiErr.status !== 503) throw apiErr;
        // Offline / preview fallback
        createdJob = {
          id: `local-job-${Date.now()}`,
          title,
          company,
          type,
          workMode,
          positions,
          location,
          pay,
          deadline,
          postedLabel: "Just now",
          applicants: 0,
          skills: skillsRaw.split(",").map((s) => s.trim()).filter(Boolean),
          criteria,
          description,
          image: state.jobDraftImg || "",
          owner: _getCurrentUser(),
          avatar: "/mediafiles/defaultProfile.png",
          createdAt: Date.now(),
          isMine: true,
          closed: false,
          receivedApplications: [],
        };
      }

      if (createdJob) {
        state.jobs = [createdJob, ...state.jobs.filter((j) => j.id !== createdJob.id)];
        _saveCustomListings();
      }

      document.getElementById("jobForm")?.reset();
      _clearUpload("jobImageInput", "jobUploadPreviewImg", "jobUploadEmpty", "jobUploadPreview", "jobDraftImg", "jobFile");
      setComposerMode(null);
      switchTab("jobs");
      _toast("Job published with posting criteria!", "success");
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
        errEl.textContent = "Complete Title, Price/Budget, Meetup Location, and Description.";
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
      if (state.itemFile) fd.append("image", state.itemFile);

      const uploadFn =
        typeof window.uploadWithProgress === "function"
          ? (opts) => window.uploadWithProgress(opts)
          : async (opts) => {
              const r = await fetch(opts.url, { method: opts.method, body: opts.body, credentials: "same-origin" });
              return { ok: r.ok, status: r.status, data: await r.json() };
            };

      let createdItem = null;
      try {
        const result = await uploadFn({
          url: "/api/mabs",
          method: "POST",
          body: fd,
          label: "Publishing to MABS...",
          liveNoticeType: "post",
        });
        createdItem = result?.data?.item || null;
      } catch (apiErr) {
        if (apiErr?.status && apiErr.status !== 503) throw apiErr;
        createdItem = {
          id: `local-mabs-${Date.now()}`,
          intent,
          category,
          title,
          price: priceVal,
          negotiable,
          condition,
          location,
          description,
          image: state.itemDraftImg || "",
          seller: _getCurrentUser(),
          avatar: "/mediafiles/defaultProfile.png",
          tradesCount: 1,
          verified: true,
          status: intent === "Wanted" ? "Active Request" : intent === "Service" ? "Open Daily" : "Available",
          createdAt: Date.now(),
          isMine: true,
          closed: false,
          receivedOffers: [],
        };
      }

      if (createdItem) {
        state.mabs = [createdItem, ...state.mabs.filter((m) => m.id !== createdItem.id)];
        _saveCustomListings();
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

    shell.addEventListener("click", async (e) => {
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

      const jumpWorkspace = e.target.closest("[data-open-workspace-post]");
      if (jumpWorkspace) {
        state.activeSubTab = "sub-listings";
        switchTab("my-applications");
        switchSubTab("sub-listings");
        return;
      }

      const toggleDetailsBtn = e.target.closest("[data-toggle-opp-details]");
      if (toggleDetailsBtn) {
        const cardKey = toggleDetailsBtn.dataset.toggleOppDetails;
        const card = toggleDetailsBtn.closest(".opp-card");
        const nextOpen = !state.expandedCardIds.has(cardKey);
        if (nextOpen) state.expandedCardIds.add(cardKey);
        else state.expandedCardIds.delete(cardKey);
        if (card) card.classList.toggle("is-expanded", nextOpen);
        toggleDetailsBtn.setAttribute("aria-expanded", String(nextOpen));
        const lbl = toggleDetailsBtn.querySelector("span:first-child");
        const chv = toggleDetailsBtn.querySelector(".opp-details-chevron");
        if (lbl) lbl.textContent = nextOpen ? "Collapse" : "Expand";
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

      const jobNextBtn = e.target.closest("[data-job-next]");
      if (jobNextBtn) {
        setJobStep(Number(jobNextBtn.dataset.jobNext));
        return;
      }
      const jobPrevBtn = e.target.closest("[data-job-prev]");
      if (jobPrevBtn) {
        setJobStep(Number(jobPrevBtn.dataset.jobPrev));
        return;
      }
      const jobStepBtn = e.target.closest("[data-job-step-btn]");
      if (jobStepBtn) {
        const targetStep = Number(jobStepBtn.dataset.jobStepBtn);
        if (targetStep <= state.jobStep || targetStep === state.jobStep + 1) setJobStep(targetStep);
        return;
      }

      const itemNextBtn = e.target.closest("[data-item-next]");
      if (itemNextBtn) {
        setItemStep(Number(itemNextBtn.dataset.itemNext));
        return;
      }
      const itemPrevBtn = e.target.closest("[data-item-prev]");
      if (itemPrevBtn) {
        setItemStep(Number(itemPrevBtn.dataset.itemPrev));
        return;
      }
      const itemStepBtn = e.target.closest("[data-item-step-btn]");
      if (itemStepBtn) {
        const targetStep = Number(itemStepBtn.dataset.itemStepBtn);
        if (targetStep <= state.itemStep || targetStep === state.itemStep + 1) setItemStep(targetStep);
        return;
      }

      const criteriaPreset = e.target.closest("[data-criteria-preset]");
      if (criteriaPreset) {
        const inp = document.getElementById("jobCriteriaInput");
        if (inp) {
          const text = criteriaPreset.dataset.criteriaPreset || "";
          inp.value = inp.value.trim() ? `${inp.value.trim()} ${text}` : text;
          inp.focus();
        }
        return;
      }

      const spotPreset = e.target.closest("[data-spot-preset]");
      if (spotPreset) {
        const inp = document.getElementById("itemLocationInput");
        if (inp) {
          inp.value = spotPreset.dataset.spotPreset || "";
          inp.focus();
        }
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

      const coverPresetBtn = e.target.closest("[data-job-cover-preset]");
      if (coverPresetBtn) {
        const presetUrl = coverPresetBtn.dataset.jobCoverPreset || "";
        state.jobFile = null;
        state.jobDraftImg = presetUrl;
        const f = document.getElementById("jobImageInput");
        if (f) f.value = "";
        const imgEl = document.getElementById("jobUploadPreviewImg");
        const emptyEl = document.getElementById("jobUploadEmpty");
        const wrapEl = document.getElementById("jobUploadPreview");
        if (imgEl) imgEl.src = presetUrl;
        if (emptyEl) emptyEl.classList.add("hidden");
        if (wrapEl) wrapEl.classList.remove("hidden");
        document.querySelectorAll("[data-job-cover-preset]").forEach((b) => {
          b.classList.toggle("is-active", b === coverPresetBtn);
        });
        return;
      }

      if (e.target.closest("#jobUploadBox")) {
        const fi = document.getElementById("jobImageInput");
        if (fi && e.target !== fi) fi.click();
        return;
      }
      if (e.target.closest("#itemUploadBox")) {
        const fi = document.getElementById("itemImageInput");
        if (fi && e.target !== fi) fi.click();
        return;
      }

      // Quick Apply Drawer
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

      const jumpBtn = e.target.closest("[data-jump-apply]");
      if (jumpBtn) {
        state.applyDrawerJobId = jumpBtn.dataset.jumpApply;
        switchTab("jobs");
        return;
      }

      // Save Job
      const saveJobBtn = e.target.closest("[data-toggle-save-job]");
      if (saveJobBtn) {
        const jid = saveJobBtn.dataset.toggleSaveJob;
        const wasSaved = state.savedJobIds.has(jid);
        if (wasSaved) state.savedJobIds.delete(jid);
        else state.savedJobIds.add(jid);
        _safeWriteJson(_keys().savedJobs, [...state.savedJobIds]);
        renderJobs();
        if (state.activeTab === "my-applications") renderApplications();
        if (_isObjectId(jid)) {
          _apiJson(`/api/jobs/${encodeURIComponent(jid)}/save`, { method: wasSaved ? "DELETE" : "POST" }).catch(() => {});
        }
        _toast(wasSaved ? "Removed from Saved." : "Saved to Workspace!", wasSaved ? "info" : "success");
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

      // MABS Offer Drawer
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

      // Save MABS Interest
      const intBtn = e.target.closest("[data-toggle-interest]");
      if (intBtn) {
        const mid = intBtn.dataset.toggleInterest;
        const wasInt = state.interestedMabsIds.has(mid);
        if (wasInt) state.interestedMabsIds.delete(mid);
        else state.interestedMabsIds.add(mid);
        _safeWriteJson(_keys().interestedMabs, [...state.interestedMabsIds]);
        renderMabs();
        if (state.activeTab === "my-applications") renderApplications();
        if (_isObjectId(mid)) {
          _apiJson(`/api/mabs/${encodeURIComponent(mid)}/interest`, { method: wasInt ? "DELETE" : "POST" }).catch(() => {});
        }
        _toast(wasInt ? "Removed from Saved." : "Saved to Workspace!", wasInt ? "info" : "success");
        return;
      }

      // Employer reviews applicant status
      const reviewAppBtn = e.target.closest("[data-review-app]");
      if (reviewAppBtn) {
        const jobId = reviewAppBtn.dataset.reviewApp;
        const appId = reviewAppBtn.dataset.appId;
        const status = reviewAppBtn.dataset.appStatus;
        reviewAppBtn.disabled = true;
        try {
          if (_isObjectId(jobId) && _isObjectId(appId)) {
            const res = await _apiJson(`/api/jobs/${encodeURIComponent(jobId)}/applications/${encodeURIComponent(appId)}`, {
              method: "PATCH",
              body: { status },
            });
            if (res?.job) {
              state.jobs = state.jobs.map((j) => (j.id === jobId ? res.job : j));
            }
          } else {
            const job = state.jobs.find((j) => j.id === jobId);
            const app = job?.receivedApplications?.find((a) => a.id === appId);
            if (app) app.status = status;
          }
          renderApplications();
          _toast(`Applicant marked ${status}.`, "success");
        } catch (err) {
          _toast(err.message || "Could not update applicant.", "error");
        } finally {
          reviewAppBtn.disabled = false;
        }
        return;
      }

      // Seller manages MABS offer & exchange lifecycle
      const reviewOfferBtn = e.target.closest("[data-review-offer]");
      if (reviewOfferBtn) {
        const itemId = reviewOfferBtn.dataset.reviewOffer;
        const offerId = reviewOfferBtn.dataset.offerId;
        const status = reviewOfferBtn.dataset.offerStatus;
        reviewOfferBtn.disabled = true;
        try {
          let sellerNote = "";
          if (status === "Meetup Scheduled") {
            sellerNote = "Seller confirmed meetup time and campus spot.";
          }
          if (_isObjectId(itemId) && _isObjectId(offerId)) {
            const res = await _apiJson(`/api/mabs/${encodeURIComponent(itemId)}/offers/${encodeURIComponent(offerId)}`, {
              method: "PATCH",
              body: { status, sellerNote },
            });
            if (res?.item) {
              state.mabs = state.mabs.map((m) => (m.id === itemId ? res.item : m));
            }
          } else {
            const item = state.mabs.find((m) => m.id === itemId);
            const offer = item?.receivedOffers?.find((o) => o.id === offerId);
            if (offer) {
              offer.status = status;
              if (sellerNote) offer.sellerNote = sellerNote;
              if (status === "Accepted" || status === "Meetup Scheduled") item.status = status === "Meetup Scheduled" ? "Meetup Scheduled" : "Reserved";
              if (status === "Completed") {
                item.closed = true;
                item.status = "Sold / Closed";
              }
            }
          }
          renderApplications();
          _toast(`Exchange updated to ${status}.`, "success");
        } catch (err) {
          _toast(err.message || "Could not update exchange.", "error");
        } finally {
          reviewOfferBtn.disabled = false;
        }
        return;
      }

      // Buyer confirms handover completion
      const buyerActionBtn = e.target.closest("[data-buyer-offer-action]");
      if (buyerActionBtn) {
        const itemId = buyerActionBtn.dataset.buyerOfferAction;
        const offerId = buyerActionBtn.dataset.offerId;
        const status = buyerActionBtn.dataset.offerStatus;
        buyerActionBtn.disabled = true;
        try {
          if (_isObjectId(itemId) && _isObjectId(offerId)) {
            const res = await _apiJson(`/api/mabs/${encodeURIComponent(itemId)}/offers/${encodeURIComponent(offerId)}`, {
              method: "PATCH",
              body: { status },
            });
            if (res?.item) {
              state.mabs = state.mabs.map((m) => (m.id === itemId ? res.item : m));
              if (res.item.myOffer) state.offersLog[itemId] = res.item.myOffer;
            }
          }
          renderApplications();
          _toast("Exchange marked Completed!", "success");
        } catch (err) {
          _toast(err.message || "Could not confirm handover.", "error");
        } finally {
          buyerActionBtn.disabled = false;
        }
        return;
      }

      // Close / Reopen / Delete My Listings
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
            _apiJson(`/api/${kind === "job" ? "jobs" : "mabs"}/${encodeURIComponent(id)}/status`, { method: "PATCH" }).catch(() => {});
          }
          _toast(found.closed ? "Listing closed." : "Listing reopened.", "info");
        }
        return;
      }

      const delBtn = e.target.closest("[data-delete-listing]");
      if (delBtn) {
        const id = delBtn.dataset.deleteListing;
        const kind = delBtn.dataset.listingKind;
        if (kind === "job") state.jobs = state.jobs.filter((x) => x.id !== id);
        else state.mabs = state.mabs.filter((x) => x.id !== id);
        _saveCustomListings();
        renderApplications();
        if (_isObjectId(id)) {
          _apiJson(`/api/${kind === "job" ? "jobs" : "mabs"}/${encodeURIComponent(id)}`, { method: "DELETE" }).catch(() => {});
        }
        _toast("Listing deleted.", "info");
      }
    });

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
        if (portfolio && !/^https?:\/\//i.test(portfolio)) {
          _toast("Portfolio link must start with http:// or https://", "error");
          return;
        }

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
          _toast("Application sent! Track status in Workspace.", "success");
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
        const meetupTime = (document.getElementById("offerTimeInput")?.value || "").trim();
        const msg = (document.getElementById("offerMsgInput")?.value || "").trim();
        const btn = e.target.querySelector("button[type='submit']");
        if (btn) btn.disabled = true;

        try {
          if (_isObjectId(mid)) {
            const res = await _apiJson(`/api/mabs/${encodeURIComponent(mid)}/offer`, {
              method: "POST",
              body: { amount, meetupSpot, meetupTime, message: msg },
            });
            state.offersLog[mid] = res?.offer || { amount, meetupSpot, meetupTime, msg, status: "Pending", ts: Date.now() };
            if (res?.item) {
              state.mabs = state.mabs.map((m) => (m.id === mid ? res.item : m));
            }
          } else {
            state.offersLog[mid] = { amount, meetupSpot, meetupTime, msg, status: "Pending", ts: Date.now() };
            _safeWriteJson(_keys().offers, state.offersLog);
          }
          state.interestedMabsIds.add(mid);
          _safeWriteJson(_keys().interestedMabs, [...state.interestedMabsIds]);
          state.dealDrawerItemId = null;
          renderMabs();
          _toast("Offer sent! Track exchange steps in Workspace.", "success");
        } catch (err) {
          _toast(err.message || "Could not send offer.", "error");
        } finally {
          if (btn) btn.disabled = false;
        }
      }
    });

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
    let initialTab = "jobs";
    try {
      const params = new URLSearchParams(window.location.search);
      const qTab = String(params.get("tab") || "").trim().toLowerCase();
      if (qTab === "mabs" || qTab === "marketplace" || params.has("mabs")) {
        initialTab = "marketplace";
      } else if (qTab === "applications" || qTab === "my-applications") {
        initialTab = "my-applications";
      }
    } catch {
      initialTab = "jobs";
    }
    switchTab(initialTab);
    switchSubTab("sub-listings");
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
