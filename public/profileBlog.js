(function () {
  const hub = document.getElementById("profileHubSection");
  if (!hub) return;

  const profileUsername = String(
    hub.dataset.profileUsername ||
      window.MMUN_PROFILE_CONFIG?.username ||
      document.getElementById("profName")?.textContent ||
      "",
  ).trim();
  const isOwnerFlag = hub.dataset.isOwner === "true";
  const TABS = [
    { key: "topics", label: "Topics", icon: "auto_stories" },
    { key: "discussions", label: "Discussions", icon: "forum" },
    { key: "photos", label: "Photos", icon: "image" },
    { key: "reels", label: "Reels", icon: "smart_display" },
    { key: "jobs", label: "Jobs", icon: "business_center" },
    { key: "tmt", label: "TMT", icon: "directions_walk" },
    { key: "files", label: "Files", icon: "folder_open" },
    { key: "notics", label: "Notics", icon: "notifications" },
    ...(isOwnerFlag ? [{ key: "saved", label: "Saved", icon: "bookmark" }] : []),
  ];

  const cache = new Map();
  const sectionControllers = new Map();
  let activeTab = "topics";
  let isOwner = isOwnerFlag;
  let currentViewerItems = [];
  let currentViewerIndex = 0;
  let currentViewerMode = "photo";
  let activeViewerHls = null;
  let viewerSlideObserver = null;
  let autosaveTimer = null;
  let composerState = {
    topicId: "",
    title: "",
    summary: "",
    tags: "",
    coverImage: "",
    blocks: [],
  };

  function decodeHtmlEntities(str) {
    return String(str || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&#x27;/gi, "'");
  }

  function escapeHtml(str) {
    return decodeHtmlEntities(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDate(d) {
    if (!d) return "";
    try {
      return new Date(d).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return "";
    }
  }

  function formatBytes(bytes) {
    const b = Number(bytes || 0);
    if (b < 1024) return `${b} B`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  }

  function getToastEl() {
    let el = document.getElementById("pbToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "pbToast";
      el.className = "pb-toast hidden";
      el.setAttribute("role", "status");
      document.body.appendChild(el);
    }
    return el;
  }

  function showToast(msg, isError = false) {
    const el = getToastEl();
    el.textContent = msg;
    el.classList.toggle("is-error", Boolean(isError));
    el.classList.remove("hidden");
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => el.classList.add("hidden"), 3200);
  }

  function renderLoadingState(tabKey) {
    const label = escapeHtml(String(tabKey || "items").toLowerCase());
    return `
      <div class="pb-loading" role="status" aria-live="polite">
        <div class="pb-loading-text">Loading ${label}...</div>
        <div class="loadB pb-loadB" aria-hidden="true"></div>
      </div>
    `;
  }

  let tabsWrapEl = null;

  function renderHubShell() {
    const existingWrap = document.querySelector(".pb-tabs-wrap");
    if (existingWrap) existingWrap.remove();

    const wrap = document.createElement("div");
    wrap.className = "pb-tabs-wrap";
    wrap.innerHTML = `
      <div class="pb-tabs" role="tablist" aria-label="Profile sections">
        ${TABS.map(
          (t) => `
          <button
            type="button"
            class="pb-tab ${t.key === activeTab ? "is-active" : ""}"
            role="tab"
            aria-selected="${t.key === activeTab}"
            data-pb-tab="${t.key}"
          >
            <span class="material-symbols-outlined mmun-svg-icon" data-icon="${t.icon}" style="--mmun-icon:url(/Assets/navbutton-svgs/${t.icon}.svg)" aria-hidden="true"></span>
            <span>${t.label}</span>
            <span class="pb-tab-count" data-pb-count="${t.key}">—</span>
          </button>`,
        ).join("")}
      </div>
    `;
    // Place .pb-tabs-wrap as a direct sibling before #profileHubSection inside .pb-main-col
    // so position:sticky stays pinned through BOTH hub sections and #postsSection
    hub.insertAdjacentElement("beforebegin", wrap);
    tabsWrapEl = wrap;

    hub.innerHTML = `
      <div class="pb-panel-bar" id="pbPanelBar"></div>
      <div class="pb-panel-body" id="pbPanelBody">
        ${renderLoadingState(activeTab)}
      </div>
    `;

    wrap.querySelectorAll("[data-pb-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.pbTab;
        if (!next) return;
        const shouldForce = next === activeTab;
        selectTab(next, shouldForce);
        btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      });
    });
  }

  function applyCounts(counts) {
    if (!counts || typeof counts !== "object") return;
    const root = tabsWrapEl || hub;
    Object.entries(counts).forEach(([k, v]) => {
      const badge = root.querySelector(`[data-pb-count="${k}"]`);
      if (badge) badge.textContent = String(v ?? 0);
    });
  }

  async function fetchProfileTabJson(
    tabKey,
    { timeoutMs = 10000, retries = 1, includeCounts = false } = {},
  ) {
    if (!profileUsername) {
      throw new Error("Profile username is missing.");
    }
    const prev = sectionControllers.get(tabKey);
    if (prev) {
      try {
        prev.abort();
      } catch {}
    }

    const extraQuery = includeCounts ? "&includeCounts=1" : "";
    const requestUrl = `/api/profile/${encodeURIComponent(profileUsername)}/sections?tab=${encodeURIComponent(tabKey)}${extraQuery}`;
    let lastErr = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      const controller = typeof AbortController === "function" ? new AbortController() : null;
      if (controller) sectionControllers.set(tabKey, controller);
      const startedAtIso = new Date().toISOString();
      const startedMs = typeof performance !== "undefined" && performance.now ? performance.now() : Date.now();
      let abortReason = "";
      let timedOut = false;
      const elapsedNow = () =>
        Math.round((typeof performance !== "undefined" && performance.now ? performance.now() : Date.now()) - startedMs);

      console.log("[PROFILE-DIAG][FE] START", {
        section: tabKey,
        attempt: attempt + 1,
        url: requestUrl,
        startedAt: startedAtIso,
        timeoutMs,
      });

      let timeoutTimer = null;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutTimer = setTimeout(() => {
          timedOut = true;
          abortReason = `client_timeout_${timeoutMs}ms`;
          if (controller) {
            try {
              controller.abort(abortReason);
            } catch {}
          }
          const abortErr = new Error("Loading took too long. Tap Retry to load again.");
          abortErr.name = "AbortError";
          abortErr.abortReason = abortReason;
          reject(abortErr);
        }, timeoutMs);
      });

      try {
        const fetchOpts = {
          credentials: "same-origin",
          cache: "no-store",
          headers: { Accept: "application/json" },
        };
        if (controller) fetchOpts.signal = controller.signal;

        const workPromise = (async () => {
          const res = await fetch(requestUrl, fetchOpts);
          const rawText = await res.text();
          let data = null;
          try {
            data = rawText ? JSON.parse(rawText) : null;
          } catch {
            console.error("[PROFILE-DIAG][FE] BAD_JSON", {
              section: tabKey,
              url: requestUrl,
              startedAt: startedAtIso,
              elapsedMs: elapsedNow(),
              status: res.status,
              contentType: res.headers.get("content-type") || "",
              bytes: rawText.length,
              snippet: rawText.slice(0, 180),
            });
            throw new Error(
              res.ok
                ? "Server returned an unexpected response. Tap Retry."
                : `Request failed (HTTP ${res.status}). Tap Retry.`,
            );
          }
          if (!res.ok || !data?.success) {
            console.error("[PROFILE-DIAG][FE] HTTP_ERR", {
              section: tabKey,
              url: requestUrl,
              startedAt: startedAtIso,
              elapsedMs: elapsedNow(),
              status: res.status,
              serverError: data?.error || null,
            });
            throw new Error(data?.error || `Failed to load section (HTTP ${res.status}).`);
          }
          console.log("[PROFILE-DIAG][FE] OK", {
            section: tabKey,
            url: requestUrl,
            startedAt: startedAtIso,
            elapsedMs: elapsedNow(),
            status: res.status,
            bytes: rawText.length,
            itemCount: Array.isArray(data.items) ? data.items.length : undefined,
            counts: data.counts || undefined,
          });
          return data;
        })();

        return await Promise.race([workPromise, timeoutPromise]);
      } catch (err) {
        lastErr = err;
        const replaced = Boolean(controller && sectionControllers.get(tabKey) !== controller);
        const reason =
          err?.abortReason ||
          (timedOut
            ? `client_timeout_${timeoutMs}ms`
            : replaced
              ? "superseded_by_newer_request"
              : controller?.signal?.aborted
                ? String(controller.signal.reason || "signal_aborted")
                : err?.name || "error");
        console.error("[PROFILE-DIAG][FE] FAIL", {
          section: tabKey,
          attempt: attempt + 1,
          url: requestUrl,
          startedAt: startedAtIso,
          elapsedMs: elapsedNow(),
          status: null,
          errName: err?.name || "Error",
          errMessage: err?.message || String(err),
          abortReason: reason,
        });
        // Stop retrying if a newer call explicitly replaced this controller
        if (replaced) {
          throw err;
        }
        // Only retry once on transient network blip (TypeError), never after waiting out a full timeout
        if (attempt < retries && err?.name === "TypeError") {
          await new Promise((r) => setTimeout(r, 300));
          continue;
        }
        throw err;
      } finally {
        clearTimeout(timeoutTimer);
        if (controller && sectionControllers.get(tabKey) === controller) {
          sectionControllers.delete(tabKey);
        }
      }
    }
    throw lastErr || new Error("Failed to load section.");
  }

  let countsLoaded = false;

  async function loadCounts() {
    try {
      const data = await fetchProfileTabJson("counts", { timeoutMs: 10000, retries: 1 });
      if (data.success && data.counts) {
        if (typeof data.isOwner === "boolean") isOwner = data.isOwner;
        applyCounts(data.counts);
        countsLoaded = true;
      }
    } catch (err) {
      console.warn("[PROFILE-DIAG][FE] counts error:", err?.name, err?.abortReason || "", err?.message || err);
    }
  }

  async function selectTab(tabKey, forceRefresh = false, { includeCounts = false } = {}) {
    activeTab = tabKey;
    const tabsRoot = tabsWrapEl || hub;
    tabsRoot.querySelectorAll("[data-pb-tab]").forEach((b) => {
      const active = b.dataset.pbTab === tabKey;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });

    const bodyEl = document.getElementById("pbPanelBody");
    const barEl = document.getElementById("pbPanelBar");
    if (!bodyEl || !barEl) return;

    renderPanelHeader(tabKey, cache.has(tabKey) ? cache.get(tabKey).length : 0);

    if (!forceRefresh && cache.has(tabKey)) {
      renderTabItems(tabKey, cache.get(tabKey));
      return;
    }

    bodyEl.innerHTML = renderLoadingState(tabKey);
    try {
      let data;
      if (tabKey === "saved") {
        const res = await fetch("/api/profile/saved-media", {
          credentials: "same-origin",
          cache: "no-store",
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
          throw new Error(json.message || "Could not load saved items.");
        }
        data = { success: true, items: Array.isArray(json.items) ? json.items : [] };
      } else {
        data = await fetchProfileTabJson(tabKey, {
          timeoutMs: 10000,
          retries: 1,
          includeCounts,
        });
      }
      if (typeof data.isOwner === "boolean") isOwner = data.isOwner;
      if (data.counts) {
        applyCounts(data.counts);
        countsLoaded = true;
      }
      const items = Array.isArray(data.items) ? data.items : [];
      cache.set(tabKey, items);
      const countEl = (tabsWrapEl || hub).querySelector(`[data-pb-count="${tabKey}"]`);
      if (countEl && !data.counts) countEl.textContent = String(items.length);
      if (activeTab !== tabKey) return;
      renderTabItems(tabKey, items);
    } catch (err) {
      if (activeTab !== tabKey) return;
      const msg =
        err?.name === "AbortError"
          ? "Loading took too long. Tap Retry to load again."
          : err?.message || "Could not load items.";
      bodyEl.innerHTML = `
        <div class="pb-empty">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/error.svg)" data-icon="error" aria-hidden="true"></span>
          <div>${escapeHtml(msg)}</div>
          <button type="button" class="pb-ghost-btn" data-pb-retry="${escapeHtml(tabKey)}">Retry</button>
        </div>
      `;
      bodyEl.querySelector("[data-pb-retry]")?.addEventListener("click", () => {
        selectTab(tabKey, true, { includeCounts: false });
        if (!countsLoaded) loadCounts();
      });
    }
  }

  // Explicit named section loader functions for each profile section
  const loadTopicsSection = (force = false) => selectTab("topics", force);
  const loadDiscussionsSection = (force = false) => selectTab("discussions", force);
  const loadPhotosSection = (force = false) => selectTab("photos", force);
  const loadReelsSection = (force = false) => selectTab("reels", force);
  const loadJobsSection = (force = false) => selectTab("jobs", force);
  const loadTmtSection = (force = false) => selectTab("tmt", force);
  const loadFilesSection = (force = false) => selectTab("files", force);
  const loadNoticsSection = (force = false) => selectTab("notics", force);

  window.mmunProfileSections = {
    loadCounts,
    selectTab,
    loadTopicsSection,
    loadDiscussionsSection,
    loadPhotosSection,
    loadReelsSection,
    loadJobsSection,
    loadTmtSection,
    loadFilesSection,
    loadNoticsSection,
  };

  function renderPanelHeader(tabKey, count) {
    const barEl = document.getElementById("pbPanelBar");
    if (!barEl) return;
    const titles = {
      topics: ["Topics & Blog Stories", "Magazine-style campus stories"],
      discussions: ["Discussions", "Additions and replies across campus topics"],
      photos: ["Photos", "Tap any photo to view fullscreen"],
      reels: ["Reels & Videos", "Tap any clip to play"],
      jobs: ["Jobs", "Opportunities posted by this user"],
      tmt: ["TMT", "Take Me To & campus meetup requests"],
      files: ["Files", "Shared notes, slides & past papers"],
      notics: ["Notics", isOwner ? "Your updates & announcements" : "Public announcements"],
      saved: ["Saved Items", "Photos & GIFs you saved from chats (private to you)"],
    };
    const [t, sub] = titles[tabKey] || ["Section", ""];
    barEl.innerHTML = `
      <div>
        <h2 class="pb-panel-title">${escapeHtml(t)}</h2>
        <div class="pb-panel-sub">${escapeHtml(sub)}${count ? ` · ${count} item${count === 1 ? "" : "s"}` : ""}</div>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
        ${
          tabKey === "topics" || tabKey === "discussions"
            ? `<a class="pb-ghost-btn" href="/browse-topics">Browse Topics</a>`
            : ""
        }
        ${
          tabKey === "topics" && isOwner
            ? `<button type="button" class="pb-primary-btn" id="pbNewTopicBtn">
                 <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/edit.svg)" data-icon="edit_square" aria-hidden="true"></span>
                 <span>New Topic</span>
               </button>`
            : ""
        }
      </div>
    `;
    document.getElementById("pbNewTopicBtn")?.addEventListener("click", () => {
      openTopicComposer(null);
    });
  }

  function hydrateHubTileImages(root) {
    if (!root) return;
    root
      .querySelectorAll(".pb-topic-cover img, .pb-photo-tile img, .pb-reel-tile img")
      .forEach((img) => {
        const container = img.closest(".pb-topic-cover, .pb-photo-tile, .pb-reel-tile");
        if (!container || img.dataset.pbBound === "1") return;
        img.dataset.pbBound = "1";
        const onLoad = () => {
          container.classList.remove("is-error");
          container.classList.add("is-loaded");
        };
        const onErr = () => {
          container.classList.remove("is-loaded");
          container.classList.add("is-error");
        };
        if (img.complete) {
          if (img.naturalWidth > 0) onLoad();
          else onErr();
        } else {
          img.addEventListener("load", onLoad, { once: true });
          img.addEventListener("error", onErr, { once: true });
        }
      });
  }

  function renderTabItems(tabKey, items) {
    renderPanelHeader(tabKey, items.length);
    const bodyEl = document.getElementById("pbPanelBody");
    if (!bodyEl) return;
    const origFinish = () => hydrateHubTileImages(bodyEl);
    setTimeout(origFinish, 0);

    if (!items.length) {
      const empties = {
        topics: isOwner
          ? "Topics are your space to publish magazine-style campus stories with images, videos, quotes, and numbered sections."
          : `No published topics from @${profileUsername} yet.`,
        discussions: isOwner
          ? "You haven't joined a Topic discussion yet. Browse Topics to add your perspective!"
          : `@${profileUsername} hasn't added to any Topic discussions yet.`,
        photos: "No photos shared yet.",
        reels: "No reels or videos posted yet.",
        jobs: "No job listings posted yet.",
        tmt: "No TMT meetups posted yet.",
        files: "No study files uploaded yet.",
        notics: isOwner ? "No notics yet." : "No public announcements yet.",
        saved: "No saved chat photos yet. Open any photo's ••• menu → More → Save.",
      };
      const activeTabIcon = TABS.find((t) => t.key === tabKey)?.icon || "folder_open";
      const isOwnerTopicsEmpty = tabKey === "topics" && isOwner;
      bodyEl.innerHTML = `
        <div class="pb-empty ${isOwnerTopicsEmpty ? "pb-empty-topics" : ""}">
          <span class="material-symbols-outlined mmun-svg-icon" data-icon="${escapeHtml(activeTabIcon)}" style="--mmun-icon:url(/Assets/navbutton-svgs/${escapeHtml(activeTabIcon)}.svg)" aria-hidden="true"></span>
          ${
            isOwnerTopicsEmpty
              ? `
                <h3 class="pb-empty-title">Share your first Topic</h3>
                <p class="pb-empty-copy">${escapeHtml(empties.topics)}</p>
                <p class="pb-empty-why">Unlike quick feed posts, every numbered section gets its own shareable link, likes, and nested campus discussion thread—so your ideas, guides, debates, and stories stay organized and easy to discover.</p>
                <button type="button" class="pb-primary-btn" id="pbEmptyNewTopicBtn">Write Your First Topic</button>
              `
              : `<div>${escapeHtml(empties[tabKey] || "Nothing here yet.")}</div>`
          }
        </div>
      `;
      document.getElementById("pbEmptyNewTopicBtn")?.addEventListener("click", () => {
        openTopicComposer(null);
      });
      return;
    }

    if (tabKey === "topics") {
      bodyEl.innerHTML = `
        <div class="pb-topics-grid">
          ${items
            .map(
              (topic) => `
            <article class="pb-topic-card" data-topic-id="${escapeHtml(topic._id)}">
              <a class="pb-topic-cover" href="${escapeHtml(topic.url)}">
                ${
                  topic.coverImage
                    ? `<img src="${escapeHtml(topic.coverImage)}" alt="${escapeHtml(topic.title)}" loading="lazy" />`
                    : `<span class="material-symbols-outlined pb-topic-cover-placeholder mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/auto_stories.svg)" data-icon="auto_stories" aria-hidden="true"></span>`
                }
                ${
                  isOwner
                    ? `<span class="pb-status-badge ${topic.status === "published" ? "is-published" : "is-draft"}">${topic.status === "published" ? "Published" : "Draft"}</span>`
                    : ""
                }
              </a>
              <div class="pb-topic-body">
                <a href="${escapeHtml(topic.url)}">
                  <h3 class="pb-topic-title">${escapeHtml(topic.title)}</h3>
                </a>
                <p class="pb-topic-excerpt">${escapeHtml(topic.summary || "")}</p>
                <div class="pb-topic-meta">
                  <span>${escapeHtml(topic.readingMinutes || 1)} min read</span>
                  <span>${escapeHtml(topic.blocksCount || 0)} lines</span>
                  <span>${escapeHtml(topic.contributionsCount || 0)} added</span>
                  <span>${escapeHtml(formatDate(topic.publishedAt || topic.updatedAt))}</span>
                </div>
                <div class="pb-topic-actions">
                  <a class="pb-ghost-btn" href="${escapeHtml(topic.url)}">
                    <span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;--mmun-icon:url(/Assets/navbutton-svgs/auto_stories.svg)" data-icon="menu_book" aria-hidden="true"></span>
                    <span>${topic.status === "published" ? "Read" : "Preview"}</span>
                  </a>
                  ${
                    isOwner
                      ? `<button type="button" class="pb-ghost-btn" data-edit-topic="${escapeHtml(topic._id)}">
                           <span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;--mmun-icon:url(/Assets/navbutton-svgs/edit.svg)" data-icon="edit" aria-hidden="true"></span>
                           <span>Edit</span>
                         </button>
                         <button type="button" class="pb-ghost-btn is-danger" data-del-topic="${escapeHtml(topic._id)}">
                           <span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;--mmun-icon:url(/Assets/navbutton-svgs/delete.svg)" data-icon="delete" aria-hidden="true"></span>
                           <span>Delete</span>
                         </button>`
                      : ""
                  }
                </div>
              </div>
            </article>`,
            )
            .join("")}
        </div>
      `;

      bodyEl.querySelectorAll("[data-edit-topic]").forEach((btn) => {
        btn.addEventListener("click", () => openTopicComposer(btn.dataset.editTopic));
      });
      bodyEl.querySelectorAll("[data-del-topic]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const id = btn.dataset.delTopic;
          if (!id) return;
          if (btn.dataset.armed !== "1") {
            btn.dataset.armed = "1";
            btn.querySelector("span:last-child").textContent = "Confirm?";
            setTimeout(() => {
              if (btn.isConnected) {
                btn.dataset.armed = "";
                btn.querySelector("span:last-child").textContent = "Delete";
              }
            }, 3200);
            return;
          }
          try {
            const res = await fetch(`/api/topics/${encodeURIComponent(id)}`, {
              method: "DELETE",
              credentials: "same-origin",
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.error || "Delete failed");
            showToast("Topic deleted");
            cache.delete("topics");
            selectTab("topics", true);
            loadCounts();
          } catch (err) {
            showToast(err.message || "Could not delete topic", true);
          }
        });
      });
      return;
    }

    if (tabKey === "discussions") {
      bodyEl.innerHTML = `
        <div class="pb-cards-grid">
          ${items
            .map(
              (d) => `
            <a class="pb-info-card" href="${escapeHtml(d.targetUrl || "/browse-topics")}">
              <div class="pb-info-label">
                ${escapeHtml(d.isReply ? "Reply" : "Addition")} · Section ${escapeHtml(String(d.sectionNumber || 1).padStart(2, "0"))}
              </div>
              <h3 class="pb-info-title">${escapeHtml(d.topicTitle || "Campus Topic")}</h3>
              <p class="pb-info-desc">${escapeHtml(d.body || "")}</p>
              ${d.imageUrl ? `<img class="pb-media-preview" src="${escapeHtml(d.imageUrl)}" alt="Discussion attachment" loading="lazy" referrerpolicy="no-referrer" style="max-height:160px;margin:4px 0;" />` : ""}
              <div class="pb-info-meta">
                <span>${Number(d.likesCount || 0)} likes · ${Number(d.repliesCount || 0)} replies</span>
                <span>${escapeHtml(formatDate(d.createdAt))}</span>
              </div>
            </a>`,
            )
            .join("")}
        </div>
      `;
      return;
    }

    if (tabKey === "photos") {
      bodyEl.innerHTML = `
        <div class="pb-photos-grid">
          ${items
            .map(
              (ph, idx) => `
            <button type="button" class="pb-photo-tile" data-photo-idx="${idx}" aria-label="View photo ${idx + 1}">
              <img src="${escapeHtml(ph.src)}" alt="${escapeHtml(ph.description || "Photo")}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='/Assets/media/chalk-4829602_1280.jpg';" />
            </button>`,
            )
            .join("")}
        </div>
      `;
      bodyEl.querySelectorAll("[data-photo-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openMediaViewer("photo", items, Number(btn.dataset.photoIdx || 0));
        });
      });
      return;
    }

    if (tabKey === "saved") {
      const viewerItems = items.map((s) => ({
        src: s.url,
        description: s.fromUser ? `Saved from @${s.fromUser}` : "Saved item",
      }));
      bodyEl.innerHTML = `
        <div class="pb-photos-grid pb-saved-grid">
          ${items
            .map(
              (s, idx) => `
            <div class="pb-saved-card" data-saved-id="${escapeHtml(s._id)}">
              <button type="button" class="pb-photo-tile" data-saved-idx="${idx}" aria-label="View saved media ${idx + 1}">
                <img src="${escapeHtml(s.url)}" alt="${escapeHtml(s.fromUser ? `From @${s.fromUser}` : "Saved photo")}" loading="lazy" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='/Assets/media/chalk-4829602_1280.jpg';" />
                ${s.mediaType === "gif" ? `<span class="pb-saved-gif-badge">GIF</span>` : ""}
              </button>
              <div class="pb-saved-actions">
                <a class="pb-saved-act-btn" href="${escapeHtml(s.url)}" download rel="noopener noreferrer" title="Download">Download</a>
                <button type="button" class="pb-saved-act-btn is-danger" data-saved-remove="${escapeHtml(s._id)}" title="Remove">Remove</button>
              </div>
            </div>`,
            )
            .join("")}
        </div>
      `;
      bodyEl.querySelectorAll("[data-saved-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openMediaViewer("photo", viewerItems, Number(btn.dataset.savedIdx || 0));
        });
      });
      bodyEl.querySelectorAll("[data-saved-remove]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const itemId = btn.dataset.savedRemove;
          if (!itemId) return;
          btn.disabled = true;
          try {
            const res = await fetch(`/api/profile/saved-media/${encodeURIComponent(itemId)}`, {
              method: "DELETE",
              credentials: "same-origin",
            });
            const json = await res.json().catch(() => ({}));
            if (!res.ok || !json.ok) {
              throw new Error(json.message || "Could not remove saved item");
            }
            const next = (cache.get("saved") || []).filter((x) => String(x._id) !== String(itemId));
            cache.set("saved", next);
            const countEl = (tabsWrapEl || hub).querySelector('[data-pb-count="saved"]');
            if (countEl) countEl.textContent = String(next.length);
            renderTabItems("saved", next);
            showToast("Removed from Saved");
          } catch (err) {
            btn.disabled = false;
            showToast(err.message || "Failed to remove item", true);
          }
        });
      });
      return;
    }

    if (tabKey === "reels") {
      bodyEl.innerHTML = `
        <div class="pb-reels-grid">
          ${items
            .map(
              (r, idx) => `
            <button type="button" class="pb-reel-tile" data-reel-idx="${idx}" aria-label="Play reel ${idx + 1}">
              <img src="${escapeHtml(r.poster || "")}" alt="${escapeHtml(r.description || "Reel")}" loading="lazy" referrerpolicy="no-referrer" onerror="this.style.opacity='0.18'" />
              <div class="pb-reel-overlay">
                <span class="pb-reel-play-icon"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/play_arrow.svg)" data-icon="play_arrow" aria-hidden="true"></span></span>
                <div class="pb-reel-caption">${escapeHtml(r.description || "Watch reel")}</div>
              </div>
            </button>`,
            )
            .join("")}
        </div>
      `;
      bodyEl.querySelectorAll("[data-reel-idx]").forEach((btn) => {
        btn.addEventListener("click", () => {
          openMediaViewer("reel", items, Number(btn.dataset.reelIdx || 0));
        });
      });
      return;
    }

    if (tabKey === "jobs") {
      bodyEl.innerHTML = `
        <div class="pb-cards-grid">
          ${items
            .map(
              (j) => `
            <a class="pb-info-card" href="/jobs">
              <div class="pb-info-label">${escapeHtml(j.type || "Opportunity")}${j.closed ? " · Closed" : ""}</div>
              <h3 class="pb-info-title">${escapeHtml(j.title || "Job Listing")}</h3>
              <p class="pb-info-desc">${escapeHtml(j.company || "")} · ${escapeHtml(j.location || "")}</p>
              <div class="pb-info-meta">
                <span>${escapeHtml(j.pay || "")}</span>
                <span>Due: ${escapeHtml(j.deadline || "—")}</span>
              </div>
            </a>`,
            )
            .join("")}
        </div>
      `;
      return;
    }

    if (tabKey === "tmt") {
      bodyEl.innerHTML = `
        <div class="pb-cards-grid">
          ${items
            .map(
              (item) => `
            <a class="pb-info-card" href="/tmt">
              <div class="pb-info-label">${escapeHtml(String(item.mode || "tmt").toUpperCase())}${item.cancelled ? " · Cancelled" : ""}</div>
              <h3 class="pb-info-title">${escapeHtml(item.customDestination || item.destination || "Campus Meetup")}</h3>
              <p class="pb-info-desc">${escapeHtml(item.note || item.roleOption || "")}</p>
              <div class="pb-info-meta">
                <span>${escapeHtml(item.meetupSpot || "Campus")}</span>
                <span>${escapeHtml(item.meetupTime || "")}</span>
              </div>
            </a>`,
            )
            .join("")}
        </div>
      `;
      return;
    }

    if (tabKey === "files") {
      bodyEl.innerHTML = `
        <div class="pb-cards-grid">
          ${items
            .map(
              (f) => `
            <a class="pb-info-card" href="${escapeHtml(f.fileUrl || "/files")}" target="_blank" rel="noopener">
              <div class="pb-info-label">${escapeHtml(f.fileTypeLabel || f.extension || "FILE")} · ${escapeHtml(f.unitCode || "Study")}</div>
              <h3 class="pb-info-title">${escapeHtml(f.title || "Document")}</h3>
              <p class="pb-info-desc">${escapeHtml(f.description || "")}</p>
              <div class="pb-info-meta">
                <span>${formatBytes(f.sizeBytes)}</span>
                <span>${Number(f.downloadsCount || 0)} downloads</span>
              </div>
            </a>`,
            )
            .join("")}
        </div>
      `;
      return;
    }

    if (tabKey === "notics") {
      bodyEl.innerHTML = `
        <div class="pb-cards-grid">
          ${items
            .map(
              (n) => `
            <a class="pb-info-card" href="${escapeHtml(n.targetUrl || "/notics")}">
              <div class="pb-info-label">${escapeHtml(n.label || "Notice")}${n.unread ? " · New" : ""}</div>
              <h3 class="pb-info-title">${escapeHtml(n.headline || "Update")}</h3>
              ${n.body ? `<p class="pb-info-desc">${escapeHtml(n.body)}</p>` : ""}
              <div class="pb-info-meta">
                <span>${escapeHtml(formatDate(n.createdAt))}</span>
              </div>
            </a>`,
            )
            .join("")}
        </div>
      `;
    }
  }

  /* ───── Global Overlay Scroll Lock (prevents background scroll leak) ───── */
  function syncBodyScrollLock() {
    const isModalOpen = (id) => {
      const el = document.getElementById(id);
      return Boolean(el && !el.classList.contains("hidden"));
    };
    const avatarZoomed = Boolean(document.querySelector(".clickedPhoto"));
    const locked = Boolean(
      isModalOpen("pbViewerBackdrop") ||
        isModalOpen("pbComposerBackdrop") ||
        isModalOpen("pbPreviewOverlay") ||
        avatarZoomed,
    );
    document.documentElement.classList.toggle("pb-scroll-locked", locked);
    document.body.classList.toggle("pb-scroll-locked", locked);
  }
  window.mmunSyncProfileScrollLock = syncBodyScrollLock;

  function attachBackdropScrollGuard(backdrop, allowInnerSelector) {
    if (!backdrop || backdrop.dataset.pbScrollGuarded === "1") return;
    backdrop.dataset.pbScrollGuarded = "1";
    backdrop.addEventListener(
      "wheel",
      (e) => {
        if (allowInnerSelector && e.target.closest(allowInnerSelector)) return;
        e.preventDefault();
      },
      { passive: false },
    );
    backdrop.addEventListener(
      "touchmove",
      (e) => {
        if (allowInnerSelector && e.target.closest(allowInnerSelector)) return;
        e.preventDefault();
      },
      { passive: false },
    );
  }

  /* ───── Media Lightbox / Reel Player (Scroll-Snap + Non-blocking Orbital Dock) ───── */
  function destroyActiveViewerHls() {
    if (activeViewerHls) {
      try {
        activeViewerHls.destroy();
      } catch {}
      activeViewerHls = null;
    }
  }

  function padIndex(n) {
    return String(n).padStart(2, "0");
  }

  function ensureViewerModal() {
    let backdrop = document.getElementById("pbViewerBackdrop");
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.id = "pbViewerBackdrop";
    backdrop.className = "pb-modal-backdrop hidden";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <div class="pb-viewer-shell" id="pbViewerShell">
        <div class="pb-viewer-topbar">
          <div class="pb-viewer-counter" id="pbViewerCounter">01 / 01</div>
          <button type="button" class="pb-viewer-close" id="pbViewerClose" aria-label="Close">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
          </button>
        </div>
        <div class="pb-viewer">
          <div class="pb-viewer-track" id="pbViewerTrack"></div>
        </div>
        <div class="pb-viewer-dock is-hidden" id="pbViewerDock" aria-label="Media navigation">
          <button type="button" class="pb-orb-btn is-prev" id="pbViewerPrev" aria-label="Previous">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
            <span>Prev</span>
          </button>
          <div class="pb-dock-rail" id="pbDockRail" role="tablist" aria-label="Slides"></div>
          <button type="button" class="pb-orb-btn is-next" id="pbViewerNext" aria-label="Next">
            <span>Next</span>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        </div>
      </div>
    `;
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop || e.target.id === "pbViewerShell") closeMediaViewer();
    });
    attachBackdropScrollGuard(backdrop, ".pb-dock-rail");
    document.body.appendChild(backdrop);

    document.getElementById("pbViewerClose")?.addEventListener("click", closeMediaViewer);
    document.getElementById("pbViewerPrev")?.addEventListener("click", () => stepViewer(-1));
    document.getElementById("pbViewerNext")?.addEventListener("click", () => stepViewer(1));

    const track = document.getElementById("pbViewerTrack");
    if (track) {
      track.addEventListener(
        "wheel",
        (e) => {
          // Allow horizontal trackpad swipe inside carousel; block vertical page bleed
          if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
          if (e.shiftKey) {
            track.scrollLeft += e.deltaY;
          }
          e.preventDefault();
        },
        { passive: false },
      );

      track.addEventListener(
        "touchmove",
        (e) => {
          // Stop touch scroll from bubbling to document behind overlay
          e.stopPropagation();
        },
        { passive: true },
      );
    }

    return backdrop;
  }

  function closeMediaViewer() {
    destroyActiveViewerHls();
    if (viewerSlideObserver) {
      viewerSlideObserver.disconnect();
      viewerSlideObserver = null;
    }
    const backdrop = document.getElementById("pbViewerBackdrop");
    const track = document.getElementById("pbViewerTrack");
    if (track) {
      track.querySelectorAll("video").forEach((v) => {
        try {
          v.pause();
          v.removeAttribute("src");
          v.load();
        } catch {}
      });
      track.innerHTML = "";
    }
    const rail = document.getElementById("pbDockRail");
    if (rail) rail.innerHTML = "";
    backdrop?.classList.add("hidden");
    syncBodyScrollLock();
  }

  function syncViewerActiveState(attachMedia) {
    const total = currentViewerItems.length;
    const counter = document.getElementById("pbViewerCounter");
    if (counter) {
      counter.textContent = `${padIndex(currentViewerIndex + 1)} / ${padIndex(Math.max(1, total))}`;
    }

    const track = document.getElementById("pbViewerTrack");
    if (track) {
      const slides = track.querySelectorAll(".pb-viewer-slide");
      slides.forEach((slide, idx) => {
        const isCurrent = idx === currentViewerIndex;
        slide.classList.toggle("is-current", isCurrent);
        const vid = slide.querySelector("video");
        if (vid && !isCurrent) {
          try {
            vid.pause();
          } catch {}
        }
      });

      if (attachMedia && currentViewerMode === "reel") {
        destroyActiveViewerHls();
        const activeSlide = slides[currentViewerIndex];
        const activeItem = currentViewerItems[currentViewerIndex];
        const vid = activeSlide?.querySelector("video");
        if (vid && activeItem) {
          if (activeItem.hlsUrl && window.Hls && window.Hls.isSupported()) {
            try {
              const hls = new window.Hls();
              hls.loadSource(activeItem.hlsUrl);
              hls.attachMedia(vid);
              activeViewerHls = hls;
            } catch {}
          } else if (activeItem.src && !vid.getAttribute("src")) {
            vid.setAttribute("src", activeItem.src);
          }
          vid.play?.().catch(() => {});
        }
      }
    }

    const rail = document.getElementById("pbDockRail");
    if (rail) {
      const pips = rail.querySelectorAll(".pb-dock-pip");
      pips.forEach((pip, idx) => {
        const active = idx === currentViewerIndex;
        pip.classList.toggle("is-active", active);
        pip.setAttribute("aria-selected", active ? "true" : "false");
        if (active) {
          try {
            pip.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
          } catch {}
        }
      });
    }
  }

  function goToViewerSlide(index, smooth = true) {
    if (!currentViewerItems.length) return;
    const total = currentViewerItems.length;
    const nextIdx = ((index % total) + total) % total;
    currentViewerIndex = nextIdx;
    const track = document.getElementById("pbViewerTrack");
    if (track) {
      const targetLeft = nextIdx * (track.clientWidth || 1);
      if (smooth) {
        track.scrollTo({ left: targetLeft, behavior: "smooth" });
      } else {
        const prevBehavior = track.style.scrollBehavior;
        track.style.scrollBehavior = "auto";
        track.scrollLeft = targetLeft;
        track.style.scrollBehavior = prevBehavior;
      }
    }
    syncViewerActiveState(true);
  }

  function stepViewer(delta) {
    goToViewerSlide(currentViewerIndex + delta, true);
  }

  function renderViewerSlides() {
    const track = document.getElementById("pbViewerTrack");
    const dock = document.getElementById("pbViewerDock");
    const rail = document.getElementById("pbDockRail");
    if (!track) return;

    destroyActiveViewerHls();
    const showNav = currentViewerItems.length > 1;
    if (dock) dock.classList.toggle("is-hidden", !showNav);

    track.innerHTML = currentViewerItems
      .map((item, idx) => {
        const caption = item.description
          ? `<div class="pb-viewer-caption">${escapeHtml(item.description)}</div>`
          : "";
        if (currentViewerMode === "reel") {
          const initialSrc = idx === currentViewerIndex && !item.hlsUrl ? item.src || "" : item.src || "";
          return `
            <div class="pb-viewer-slide ${idx === currentViewerIndex ? "is-current" : ""}" data-slide-idx="${idx}">
              <video ${initialSrc ? `src="${escapeHtml(initialSrc)}"` : ""} poster="${escapeHtml(item.poster || "")}" controls playsinline loop preload="metadata"></video>
              ${caption}
            </div>
          `;
        }
        return `
          <div class="pb-viewer-slide ${idx === currentViewerIndex ? "is-current" : ""}" data-slide-idx="${idx}">
            <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.description || "Photo")}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='/Assets/media/chalk-4829602_1280.jpg';" />
            ${caption}
          </div>
        `;
      })
      .join("");

    if (rail) {
      rail.innerHTML = showNav
        ? currentViewerItems
            .map(
              (_, idx) =>
                `<button type="button" class="pb-dock-pip ${idx === currentViewerIndex ? "is-active" : ""}" role="tab" aria-selected="${idx === currentViewerIndex ? "true" : "false"}" aria-label="View item ${idx + 1}" data-pip-idx="${idx}"></button>`,
            )
            .join("")
        : "";
      rail.querySelectorAll(".pb-dock-pip").forEach((pip) => {
        pip.addEventListener("click", () => {
          goToViewerSlide(Number(pip.dataset.pipIdx), true);
        });
      });
    }

    // Track active slide via IntersectionObserver (zero scroll event listeners)
    if (viewerSlideObserver) {
      viewerSlideObserver.disconnect();
      viewerSlideObserver = null;
    }
    if (showNav && typeof IntersectionObserver === "function") {
      viewerSlideObserver = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            const idx = Number(entry.target.dataset.slideIdx);
            if (Number.isInteger(idx) && idx !== currentViewerIndex) {
              currentViewerIndex = idx;
              syncViewerActiveState(true);
            }
          }
        },
        { root: track, threshold: 0.6 },
      );
      track.querySelectorAll(".pb-viewer-slide").forEach((el) => viewerSlideObserver.observe(el));
    }
  }

  function openMediaViewer(mode, items, startIndex) {
    currentViewerMode = mode;
    currentViewerItems = Array.isArray(items) ? items : [];
    currentViewerIndex = Math.max(0, Math.min(currentViewerItems.length - 1, Number(startIndex) || 0));
    const backdrop = ensureViewerModal();
    renderViewerSlides();
    backdrop.classList.remove("hidden");
    syncBodyScrollLock();
    requestAnimationFrame(() => {
      goToViewerSlide(currentViewerIndex, false);
    });
  }

  /* ───── Magazine Topic Composer (localStorage Auto-save + Save Draft + Publish) ───── */
  function getAutosaveKey(topicId) {
    return `mmun_topic_autosave:${profileUsername.toLowerCase()}:${topicId || "new"}`;
  }

  function persistLocalAutosave() {
    try {
      const payload = { ...composerState, savedAt: Date.now() };
      localStorage.setItem(getAutosaveKey(composerState.topicId), JSON.stringify(payload));
      const statusEl = document.getElementById("pbAutosaveStatus");
      if (statusEl) {
        const t = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        statusEl.textContent = `Auto-saved locally · ${t}`;
      }
    } catch {}
  }

  function scheduleAutosave() {
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(persistLocalAutosave, 350);
  }

  function clearLocalAutosave(topicId) {
    try {
      localStorage.removeItem(getAutosaveKey(topicId));
    } catch {}
  }

  function ensureComposerModal() {
    let backdrop = document.getElementById("pbComposerBackdrop");
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.id = "pbComposerBackdrop";
    backdrop.className = "pb-modal-backdrop hidden";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <div class="pb-composer">
        <div class="pb-composer-head">
          <div>
            <h3 id="pbComposerTitle">Create Magazine Topic</h3>
            <div class="pb-autosave-status" id="pbAutosaveStatus">Auto-saves locally as you type</div>
          </div>
          <button type="button" class="pb-mini-btn" id="pbComposerClose" aria-label="Close">
            <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
          </button>
        </div>

        <div class="pb-composer-body">
          <textarea id="pbTopicTitleInput" class="pb-textarea pb-title-input pb-thin-textarea" rows="1" maxlength="180" placeholder="Topic Headline..."></textarea>
          <textarea id="pbTopicSummaryInput" class="pb-textarea pb-thin-textarea" rows="2" maxlength="400" placeholder="Short magazine deck / subtitle (shown on Google & cards)"></textarea>
          <div style="display:grid;grid-template-columns:1fr;gap:10px;">
            <textarea id="pbTopicTagsInput" class="pb-textarea pb-thin-textarea" rows="1" placeholder="Tags separated by commas (e.g. hostels, exams, campus-life)"></textarea>
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
              <label class="pb-ghost-btn" style="cursor:pointer;">
                <span class="material-symbols-outlined mmun-svg-icon" style="font-size:16px;--mmun-icon:url(/Assets/navbutton-svgs/add_photo_alternate.svg)" data-icon="add_photo_alternate" aria-hidden="true"></span>
                <span>Upload Cover Image</span>
                <input type="file" id="pbCoverFileInput" accept="image/*" hidden />
              </label>
              <span id="pbCoverStatus" class="pb-panel-sub"></span>
            </div>
            <img id="pbCoverPreview" class="pb-media-preview hidden" alt="Cover preview" />
          </div>

          <div class="pb-block-list" id="pbBlockList"></div>

          <div class="pb-add-toolbar" aria-label="Add content block">
            <button type="button" class="pb-ghost-btn" data-add-block="heading">+ Heading</button>
            <button type="button" class="pb-ghost-btn" data-add-block="subheading">+ Subheading</button>
            <button type="button" class="pb-ghost-btn" data-add-block="text">+ Paragraph</button>
            <button type="button" class="pb-ghost-btn" data-add-block="quote">+ Quote</button>
            <button type="button" class="pb-ghost-btn" data-add-block="image">+ Image</button>
            <button type="button" class="pb-ghost-btn" data-add-block="video">+ Video</button>
            <button type="button" class="pb-ghost-btn" data-add-block="divider">+ Divider</button>
          </div>
        </div>

        <div class="pb-composer-foot">
          <button type="button" class="pb-ghost-btn" id="pbDiscardLocalBtn">Reset</button>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" class="pb-ghost-btn" id="pbPreviewTopicBtn">
              <span class="material-symbols-outlined mmun-svg-icon" style="font-size:16px;--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility" aria-hidden="true"></span>
              <span>Preview</span>
            </button>
            <button type="button" class="pb-ghost-btn" id="pbSaveDraftBtn">
              <span class="material-symbols-outlined mmun-svg-icon" style="font-size:16px;--mmun-icon:url(/Assets/navbutton-svgs/bookmark.svg)" data-icon="save" aria-hidden="true"></span>
              <span>Save Draft</span>
            </button>
            <button type="button" class="pb-primary-btn" id="pbPublishTopicBtn">
              <span class="material-symbols-outlined mmun-svg-icon" style="font-size:16px;--mmun-icon:url(/Assets/navbutton-svgs/send.svg)" data-icon="publish" aria-hidden="true"></span>
              <span>Publish Topic</span>
            </button>
          </div>
        </div>
      </div>
    `;
    attachBackdropScrollGuard(backdrop, ".pb-composer-body");
    document.body.appendChild(backdrop);

    document.getElementById("pbComposerClose")?.addEventListener("click", () => {
      persistLocalAutosave();
      backdrop.classList.add("hidden");
      syncBodyScrollLock();
    });

    const titleIn = document.getElementById("pbTopicTitleInput");
    const sumIn = document.getElementById("pbTopicSummaryInput");
    const tagsIn = document.getElementById("pbTopicTagsInput");
    titleIn?.addEventListener("input", () => {
      composerState.title = titleIn.value;
      scheduleAutosave();
    });
    sumIn?.addEventListener("input", () => {
      composerState.summary = sumIn.value;
      scheduleAutosave();
    });
    tagsIn?.addEventListener("input", () => {
      composerState.tags = tagsIn.value;
      scheduleAutosave();
    });

    document.getElementById("pbCoverFileInput")?.addEventListener("change", async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const status = document.getElementById("pbCoverStatus");
      if (status) status.textContent = "Uploading cover...";
      try {
        const uploaded = await uploadTopicMediaFile(file);
        composerState.coverImage = uploaded.url;
        const prev = document.getElementById("pbCoverPreview");
        if (prev) {
          prev.src = uploaded.url;
          prev.classList.remove("hidden");
        }
        if (status) status.textContent = "Cover uploaded!";
        persistLocalAutosave();
      } catch (err) {
        if (status) status.textContent = "";
        showToast(err.message || "Cover upload failed", true);
      }
      e.target.value = "";
    });

    backdrop.querySelectorAll("[data-add-block]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const type = btn.dataset.addBlock;
        composerState.blocks.push({
          id: `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          type,
          content: "",
          mediaUrl: "",
          caption: "",
        });
        renderComposerBlocks();
        persistLocalAutosave();
      });
    });

    document.getElementById("pbDiscardLocalBtn")?.addEventListener("click", () => {
      clearLocalAutosave(composerState.topicId);
      composerState = {
        topicId: composerState.topicId,
        title: "",
        summary: "",
        tags: "",
        coverImage: "",
        blocks: [{ id: `blk_${Date.now().toString(36)}`, type: "text", content: "", mediaUrl: "", caption: "" }],
      };
      syncComposerInputs();
      renderComposerBlocks();
      showToast("Draft cleared locally");
    });

    document.getElementById("pbPreviewTopicBtn")?.addEventListener("click", openTopicPreview);
    document.getElementById("pbSaveDraftBtn")?.addEventListener("click", () => submitTopic("draft"));
    document.getElementById("pbPublishTopicBtn")?.addEventListener("click", () => submitTopic("publish"));

    return backdrop;
  }

  function getSavedTopicTheme() {
    const allowed = ["light", "dark", "colorful-dark", "colorful-light"];
    try {
      const val = localStorage.getItem("mmun_topics_theme");
      if (allowed.includes(val)) return val;
    } catch {}
    return "dark";
  }

  function closeTopicPreview() {
    const el = document.getElementById("pbPreviewOverlay");
    if (el) el.classList.add("hidden");
    syncBodyScrollLock();
  }

  function getAuthorAvatarForPreview() {
    const img =
      document.querySelector(".profile-pic, #profileImage, .avatar-img, img[alt*='profile' i]") ||
      null;
    const src = img?.getAttribute("src") || "";
    return src && !src.startsWith("javascript:") ? src : "/Assets/media/chalk-4829602_1280.jpg";
  }

  function openTopicPreview() {
    const title = String(composerState.title || "").trim() || "Untitled Topic";
    const summary = String(composerState.summary || "").trim();
    const tags = String(composerState.tags || "")
      .split(",")
      .map((s) => s.trim().replace(/^#+/, ""))
      .filter(Boolean)
      .slice(0, 8);
    const validBlocks = (composerState.blocks || []).filter((b) => {
      if (b.type === "divider") return true;
      if (b.type === "image" || b.type === "video") return Boolean(b.mediaUrl);
      return Boolean(String(b.content || "").trim());
    });
    const coverImage =
      composerState.coverImage ||
      validBlocks.find((b) => b.type === "image" && b.mediaUrl)?.mediaUrl ||
      "";
    const words = validBlocks
      .map((b) => `${b.content || ""} ${b.caption || ""}`)
      .join(" ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;
    const readingMinutes = Math.max(1, Math.round(words / 180));
    const activeTheme = getSavedTopicTheme();
    const avatarUrl = getAuthorAvatarForPreview();
    const todayStr = new Date().toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });

    let overlay = document.getElementById("pbPreviewOverlay");
    if (!overlay) {
      overlay = document.createElement("div");
      overlay.id = "pbPreviewOverlay";
      overlay.className = "tr-preview-overlay hidden";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.setAttribute("aria-label", "Topic publish preview");
      document.body.appendChild(overlay);
    }

    const blocksHtml = validBlocks.length
      ? validBlocks
          .map((blk, i) => {
            const lineNum = i + 1;
            const lineStr = String(lineNum).padStart(2, "0");
            const refBtn = `<button type="button" class="tr-line-ref" data-pv-line="${lineNum}" title="Section ${lineStr}">${lineStr}</button>`;
            let bodyHtml = "";
            if (blk.type === "heading") {
              bodyHtml = `<h2 class="tr-block-heading">${refBtn}${escapeHtml(blk.content)}</h2>`;
            } else if (blk.type === "subheading") {
              bodyHtml = `<h3 class="tr-block-subheading">${refBtn}${escapeHtml(blk.content)}</h3>`;
            } else if (blk.type === "quote") {
              bodyHtml = `<blockquote class="tr-block-quote">${refBtn}“${escapeHtml(blk.content)}”${blk.caption ? `<cite>— ${escapeHtml(blk.caption)}</cite>` : ""}</blockquote>`;
            } else if (blk.type === "image") {
              bodyHtml = `<figure class="tr-block-figure"><div class="tr-block-figure-head">${refBtn}<span class="tr-author-meta">Image</span></div><img src="${escapeHtml(blk.mediaUrl)}" alt="${escapeHtml(blk.caption || title)}" />${blk.caption ? `<figcaption>${escapeHtml(blk.caption)}</figcaption>` : ""}</figure>`;
            } else if (blk.type === "video") {
              bodyHtml = `<figure class="tr-block-figure"><div class="tr-block-figure-head">${refBtn}<span class="tr-author-meta">Video</span></div><video src="${escapeHtml(blk.mediaUrl)}" controls playsinline preload="metadata"></video>${blk.caption ? `<figcaption>${escapeHtml(blk.caption)}</figcaption>` : ""}</figure>`;
            } else if (blk.type === "divider") {
              bodyHtml = `<div class="tr-divider-wrap">${refBtn}<hr class="tr-block-divider" /></div>`;
            } else {
              bodyHtml = `<p class="tr-block-text">${refBtn}${escapeHtml(blk.content)}</p>`;
            }
            return `<div class="tr-line-row" id="pv-line-${lineNum}"><div class="tr-line-inline">${bodyHtml}</div></div>`;
          })
          .join("")
      : `<div class="tr-empty">Add at least one heading, paragraph, quote, image, or video block to preview content.</div>`;

    overlay.innerHTML = `
      <div class="tr-preview-surface" data-tr-theme="${escapeHtml(activeTheme)}" style="min-height:100%;">
        <div class="tr-preview-bar">
          <div class="tr-preview-badge">
            <span class="material-symbols-outlined mmun-svg-icon" style="font-size:18px;--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility" aria-hidden="true"></span>
            <span>Exact Publish Preview</span>
          </div>
          <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
            <select id="pbPreviewThemeSelect" class="tr-btn" style="padding:0 10px;" aria-label="Preview color mode">
              <option value="light" ${activeTheme === "light" ? "selected" : ""}>Light</option>
              <option value="dark" ${activeTheme === "dark" ? "selected" : ""}>Dark</option>
              <option value="colorful-dark" ${activeTheme === "colorful-dark" ? "selected" : ""}>Colorful Dark</option>
              <option value="colorful-light" ${activeTheme === "colorful-light" ? "selected" : ""}>Colorful Light</option>
            </select>
            <button type="button" class="tr-btn" id="pbClosePreviewBtn">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
              <span>Close preview</span>
            </button>
            <button type="button" class="tr-btn tr-btn-primary" id="pbPublishFromPreviewBtn">
              <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/send.svg)" data-icon="publish" aria-hidden="true"></span>
              <span>Publish</span>
            </button>
          </div>
        </div>

        <main class="tr-shell">
          <article>
            <header class="tr-hero">
              <div class="tr-kicker">
                <span>Campus Magazine</span>
                <span>·</span>
                <span>${readingMinutes} min read</span>
                ${tags.map((t) => `<span class="tr-tag">#${escapeHtml(t)}</span>`).join("")}
              </div>
              <h1 class="tr-title">${escapeHtml(title)}</h1>
              ${summary ? `<p class="tr-subtitle">${escapeHtml(summary)}</p>` : ""}
              <div class="tr-byline">
                <div class="tr-author">
                  <img src="${escapeHtml(avatarUrl)}" alt="${escapeHtml(profileUsername)}" />
                  <div>
                    <div class="tr-author-name">@${escapeHtml(profileUsername || "you")}</div>
                    <div class="tr-author-meta">Campus Writer · ${escapeHtml(todayStr)}</div>
                  </div>
                </div>
                <div class="tr-stats">
                  <span><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/visibility.svg)" data-icon="visibility" aria-hidden="true"></span> 0</span>
                  <span><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/forum.svg)" data-icon="forum" aria-hidden="true"></span> 0</span>
                </div>
              </div>
            </header>

            ${coverImage ? `<figure class="tr-cover"><img src="${escapeHtml(coverImage)}" alt="${escapeHtml(title)}" /></figure>` : ""}

            <section class="tr-article-body" aria-label="Preview topic content">
              ${blocksHtml}
            </section>
          </article>
        </main>
      </div>
    `;

    overlay.classList.remove("hidden");
    syncBodyScrollLock();

    overlay.querySelector("#pbClosePreviewBtn")?.addEventListener("click", closeTopicPreview);
    overlay.querySelector("#pbPublishFromPreviewBtn")?.addEventListener("click", () => {
      closeTopicPreview();
      submitTopic("publish");
    });
    overlay.querySelector("#pbPreviewThemeSelect")?.addEventListener("change", (e) => {
      const next = e.target.value;
      const surface = overlay.querySelector(".tr-preview-surface");
      if (surface) surface.setAttribute("data-tr-theme", next);
      try {
        localStorage.setItem("mmun_topics_theme", next);
      } catch {}
    });
    overlay.querySelectorAll("[data-pv-line]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const num = btn.dataset.pvLine;
        const row = overlay.querySelector(`#pv-line-${num}`);
        const isAlready = row?.classList.contains("is-highlighted");
        overlay.querySelectorAll(".tr-line-row.is-highlighted").forEach((el) => {
          el.classList.remove("is-highlighted");
        });
        if (!isAlready && row) {
          void row.offsetWidth;
          row.classList.add("is-highlighted");
        }
      });
    });
  }

  async function uploadTopicMediaFile(file) {
    const fd = new FormData();
    fd.append("media", file);
    if (typeof window.uploadWithProgress === "function") {
      const result = await window.uploadWithProgress({
        url: "/api/topics/upload-media",
        method: "POST",
        body: fd,
        label: "Uploading media to Topic...",
        processingLabel: "Finalizing upload...",
      });
      const data = result?.data;
      if (!result?.ok || !data?.success || !data?.url) {
        throw new Error(data?.error || "Upload failed");
      }
      return data;
    }
    const res = await fetch("/api/topics/upload-media", {
      method: "POST",
      credentials: "same-origin",
      body: fd,
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.url) {
      throw new Error(data.error || "Upload failed");
    }
    return data;
  }

  function syncComposerInputs() {
    const titleIn = document.getElementById("pbTopicTitleInput");
    const sumIn = document.getElementById("pbTopicSummaryInput");
    const tagsIn = document.getElementById("pbTopicTagsInput");
    const prev = document.getElementById("pbCoverPreview");
    const head = document.getElementById("pbComposerTitle");
    if (head) head.textContent = composerState.topicId ? "Edit Magazine Topic" : "Create Magazine Topic";
    if (titleIn) titleIn.value = composerState.title || "";
    if (sumIn) sumIn.value = composerState.summary || "";
    if (tagsIn) tagsIn.value = composerState.tags || "";
    if (prev) {
      if (composerState.coverImage) {
        prev.src = composerState.coverImage;
        prev.classList.remove("hidden");
      } else {
        prev.classList.add("hidden");
      }
    }
  }

  function renderComposerBlocks() {
    const listEl = document.getElementById("pbBlockList");
    if (!listEl) return;
    listEl.innerHTML = composerState.blocks
      .map((blk, idx) => {
        const lineStr = String(idx + 1).padStart(2, "0");
        let inner = "";
        if (blk.type === "divider") {
          inner = `<hr style="border:none;border-top:1px solid rgba(255,255,255,0.22);margin:10px 0;" />`;
        } else if (blk.type === "image" || blk.type === "video") {
          inner = `
            <div style="display:flex;flex-direction:column;gap:8px;">
              <label class="pb-ghost-btn" style="align-self:flex-start;cursor:pointer;">
                <span class="material-symbols-outlined" style="font-size:16px;">${blk.type === "video" ? "videocam" : "image"}</span>
                <span>${blk.mediaUrl ? "Replace" : "Upload"} ${blk.type}</span>
                <input type="file" accept="${blk.type}/*" data-blk-file="${idx}" hidden />
              </label>
              ${
                blk.mediaUrl
                  ? blk.type === "video"
                    ? `<video class="pb-media-preview" src="${escapeHtml(blk.mediaUrl)}" controls playsinline></video>`
                    : `<img class="pb-media-preview" src="${escapeHtml(blk.mediaUrl)}" alt="Uploaded block media" />`
                  : `<span class="pb-panel-sub">No ${blk.type} uploaded yet.</span>`
              }
              <textarea class="pb-textarea pb-thin-textarea" rows="1" data-blk-caption="${idx}" maxlength="300" placeholder="Optional caption...">${escapeHtml(blk.caption || "")}</textarea>
            </div>
          `;
        } else {
          const placeholder =
            blk.type === "heading"
              ? "Section heading..."
              : blk.type === "subheading"
                ? "Subheading..."
                : blk.type === "quote"
                  ? "Pull quote..."
                  : "Write your paragraph...";
          inner = `
            <textarea class="pb-textarea" data-blk-content="${idx}" rows="${blk.type === "text" ? 4 : 2}" maxlength="6000" placeholder="${placeholder}">${escapeHtml(blk.content || "")}</textarea>
            ${
              blk.type === "quote"
                ? `<textarea class="pb-textarea pb-thin-textarea" rows="1" style="margin-top:6px;" data-blk-caption="${idx}" maxlength="300" placeholder="Quote attribution (optional)">${escapeHtml(blk.caption || "")}</textarea>`
                : ""
            }
          `;
        }

        return `
          <div class="pb-block-item">
            <div class="pb-block-linenum">${lineStr}</div>
            <div>
              <div class="pb-block-head">
                <span class="pb-block-type-label">${escapeHtml(blk.type)}</span>
                <div class="pb-block-controls">
                  <button type="button" class="pb-mini-btn" data-blk-move="-1" data-blk-idx="${idx}" ${idx === 0 ? "disabled" : ""} aria-label="Move up">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/arrow_upward.svg)" data-icon="arrow_upward" aria-hidden="true"></span>
                  </button>
                  <button type="button" class="pb-mini-btn" data-blk-move="1" data-blk-idx="${idx}" ${idx === composerState.blocks.length - 1 ? "disabled" : ""} aria-label="Move down">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/keyboard_arrow_down.svg)" data-icon="arrow_downward" aria-hidden="true"></span>
                  </button>
                  <button type="button" class="pb-mini-btn is-danger" data-blk-del="${idx}" aria-label="Remove block">
                    <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/delete.svg)" data-icon="delete" aria-hidden="true"></span>
                  </button>
                </div>
              </div>
              ${inner}
            </div>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-blk-content]").forEach((ta) => {
      ta.addEventListener("input", () => {
        const i = Number(ta.dataset.blkContent);
        if (composerState.blocks[i]) {
          composerState.blocks[i].content = ta.value;
          scheduleAutosave();
        }
      });
    });

    listEl.querySelectorAll("[data-blk-caption]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const i = Number(inp.dataset.blkCaption);
        if (composerState.blocks[i]) {
          composerState.blocks[i].caption = inp.value;
          scheduleAutosave();
        }
      });
    });

    listEl.querySelectorAll("[data-blk-file]").forEach((fi) => {
      fi.addEventListener("change", async (e) => {
        const i = Number(fi.dataset.blkFile);
        const file = e.target.files?.[0];
        if (!file || !composerState.blocks[i]) return;
        showToast("Uploading media...");
        try {
          const uploaded = await uploadTopicMediaFile(file);
          composerState.blocks[i].mediaUrl = uploaded.url;
          renderComposerBlocks();
          persistLocalAutosave();
          showToast("Media attached!");
        } catch (err) {
          showToast(err.message || "Upload failed", true);
        }
        e.target.value = "";
      });
    });

    listEl.querySelectorAll("[data-blk-move]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.blkIdx);
        const dir = Number(btn.dataset.blkMove);
        const target = i + dir;
        if (target < 0 || target >= composerState.blocks.length) return;
        const arr = composerState.blocks;
        [arr[i], arr[target]] = [arr[target], arr[i]];
        renderComposerBlocks();
        persistLocalAutosave();
      });
    });

    listEl.querySelectorAll("[data-blk-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const i = Number(btn.dataset.blkDel);
        composerState.blocks.splice(i, 1);
        renderComposerBlocks();
        persistLocalAutosave();
      });
    });
  }

  async function openTopicComposer(topicId) {
    const backdrop = ensureComposerModal();
    if (topicId) {
      try {
        const res = await fetch(`/api/topics/${encodeURIComponent(topicId)}`, {
          credentials: "same-origin",
        });
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || "Could not load topic");
        const t = data.topic;
        composerState = {
          topicId: t._id,
          title: t.title || "",
          summary: t.summary || "",
          tags: Array.isArray(t.tags) ? t.tags.join(", ") : "",
          coverImage: t.coverImage || "",
          blocks:
            Array.isArray(t.blocks) && t.blocks.length
              ? t.blocks.map((b) => ({ ...b }))
              : [{ id: `blk_${Date.now().toString(36)}`, type: "text", content: "", mediaUrl: "", caption: "" }],
        };
      } catch (err) {
        showToast(err.message || "Could not open topic", true);
        return;
      }
    } else {
      let restored = null;
      try {
        const raw = localStorage.getItem(getAutosaveKey(""));
        if (raw) restored = JSON.parse(raw);
      } catch {}
      if (restored && (restored.title || (Array.isArray(restored.blocks) && restored.blocks.length))) {
        composerState = {
          topicId: "",
          title: restored.title || "",
          summary: restored.summary || "",
          tags: restored.tags || "",
          coverImage: restored.coverImage || "",
          blocks: Array.isArray(restored.blocks) && restored.blocks.length
            ? restored.blocks
            : [{ id: `blk_${Date.now().toString(36)}`, type: "text", content: "", mediaUrl: "", caption: "" }],
        };
        const statusEl = document.getElementById("pbAutosaveStatus");
        if (statusEl) statusEl.textContent = "Restored your unsaved local draft";
      } else {
        composerState = {
          topicId: "",
          title: "",
          summary: "",
          tags: "",
          coverImage: "",
          blocks: [
            { id: `blk_${Date.now().toString(36)}_1`, type: "heading", content: "", mediaUrl: "", caption: "" },
            { id: `blk_${Date.now().toString(36)}_2`, type: "text", content: "", mediaUrl: "", caption: "" },
          ],
        };
      }
    }

    syncComposerInputs();
    renderComposerBlocks();
    backdrop.classList.remove("hidden");
    syncBodyScrollLock();
  }

  async function submitTopic(mode) {
    const isPublish = mode === "publish";
    const draftBtn = document.getElementById("pbSaveDraftBtn");
    const pubBtn = document.getElementById("pbPublishTopicBtn");
    if (draftBtn) draftBtn.disabled = true;
    if (pubBtn) pubBtn.disabled = true;

    const endpoint = isPublish
      ? composerState.topicId
        ? `/api/topics/${encodeURIComponent(composerState.topicId)}/publish`
        : "/api/topics/publish"
      : composerState.topicId
        ? `/api/topics/${encodeURIComponent(composerState.topicId)}/draft`
        : "/api/topics/draft";
    const method = !isPublish && composerState.topicId ? "PATCH" : "POST";

    try {
      const payload = JSON.stringify({
        topicId: composerState.topicId || undefined,
        title: composerState.title,
        summary: composerState.summary,
        tags: composerState.tags,
        coverImage: composerState.coverImage,
        blocks: composerState.blocks,
      });
      let data = null;
      if (typeof window.uploadWithProgress === "function") {
        const result = await window.uploadWithProgress({
          url: endpoint,
          method,
          headers: { "Content-Type": "application/json" },
          body: payload,
          label: isPublish ? "Publishing Topic..." : "Saving Draft...",
          processingLabel: isPublish ? "Going live..." : "Saving to account...",
        });
        data = result?.data;
        if (!result?.ok || !data?.success) {
          throw new Error(data?.error || "Could not save topic");
        }
      } else {
        const res = await fetch(endpoint, {
          method,
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: payload,
        });
        data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Could not save topic");
        }
      }

      const saved = data.topic;
      if (isPublish) {
        clearLocalAutosave(composerState.topicId);
        clearLocalAutosave("");
        document.getElementById("pbComposerBackdrop")?.classList.add("hidden");
        syncBodyScrollLock();
        showToast("Topic published! Redirecting...");
        cache.delete("topics");
        selectTab("topics", true);
        loadCounts();
        setTimeout(() => {
          window.location.href = saved.url;
        }, 700);
      } else {
        composerState.topicId = saved._id;
        clearLocalAutosave("");
        persistLocalAutosave();
        showToast("Draft saved safely to your account");
        cache.delete("topics");
        selectTab("topics", true);
        loadCounts();
      }
    } catch (err) {
      showToast(err.message || "Request failed", true);
    } finally {
      if (draftBtn) draftBtn.disabled = false;
      if (pubBtn) pubBtn.disabled = false;
    }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      const prev = document.getElementById("pbPreviewOverlay");
      if (prev && !prev.classList.contains("hidden")) {
        closeTopicPreview();
        return;
      }
      closeMediaViewer();
      const comp = document.getElementById("pbComposerBackdrop");
      if (comp && !comp.classList.contains("hidden")) {
        persistLocalAutosave();
        comp.classList.add("hidden");
        syncBodyScrollLock();
      }
    } else if (!document.getElementById("pbViewerBackdrop")?.classList.contains("hidden")) {
      if (e.key === "ArrowLeft") stepViewer(-1);
      if (e.key === "ArrowRight") stepViewer(1);
    }
  });

  // Hydrate profile gallery slides: shimmer state, fullscreen swipe viewer & animated snap-scroll bar
  const galleryEl = document.querySelector(".gallery");
  if (galleryEl) {
    const galleryImgs = Array.from(galleryEl.querySelectorAll(".item img"));
    const galleryItems = galleryImgs.map((img, idx) => ({
      src: img.currentSrc || img.getAttribute("src") || "/Assets/media/chalk-4829602_1280.jpg",
      description: img.getAttribute("alt") || `Gallery photo ${idx + 1}`,
    }));

    galleryImgs.forEach((img, idx) => {
      const item = img.closest(".item");
      if (!item) return;
      const markOk = () => {
        item.classList.add("is-loaded");
        galleryItems[idx].src = img.currentSrc || img.getAttribute("src") || galleryItems[idx].src;
      };
      const markFail = () => {
        item.classList.add("is-error");
        if (img.dataset.pbFallback !== "1") {
          img.dataset.pbFallback = "1";
          img.src = "/Assets/media/chalk-4829602_1280.jpg";
          galleryItems[idx].src = "/Assets/media/chalk-4829602_1280.jpg";
        }
      };
      if (img.complete) {
        if (img.naturalWidth > 0) markOk();
        else markFail();
      } else {
        img.addEventListener("load", markOk, { once: true });
        img.addEventListener("error", markFail, { once: true });
      }

      item.setAttribute("role", "button");
      item.setAttribute("tabindex", "0");
      item.setAttribute("aria-label", `View ${galleryItems[idx].description} fullscreen`);
      const openFull = () => openMediaViewer("photo", galleryItems, idx);
      item.addEventListener("click", openFull);
      item.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openFull();
        }
      });
    });

    if (galleryItems.length > 1 && !galleryEl.nextElementSibling?.classList.contains("pb-gallery-snapbar")) {
      const snapbar = document.createElement("div");
      snapbar.className = "pb-gallery-snapbar";
      snapbar.setAttribute("aria-label", "Gallery scroll progress");
      snapbar.innerHTML = `
        <div class="pb-gallery-dots" role="tablist">
          ${galleryItems
            .map(
              (_, idx) =>
                `<button type="button" class="pb-gallery-dot ${idx === 0 ? "is-active" : ""}" role="tab" aria-selected="${idx === 0 ? "true" : "false"}" aria-label="Show gallery photo ${idx + 1}" data-g-idx="${idx}"></button>`,
            )
            .join("")}
        </div>
      `;
      galleryEl.insertAdjacentElement("afterend", snapbar);

      const dots = Array.from(snapbar.querySelectorAll(".pb-gallery-dot"));
      const slideNodes = Array.from(galleryEl.querySelectorAll(".item"));

      const updateGallerySnap = (activeIdx) => {
        dots.forEach((d, i) => {
          const isAct = i === activeIdx;
          d.classList.toggle("is-active", isAct);
          d.setAttribute("aria-selected", isAct ? "true" : "false");
        });
      };

      dots.forEach((dot) => {
        dot.addEventListener("click", () => {
          const idx = Number(dot.dataset.gIdx) || 0;
          const targetItem = slideNodes[idx];
          if (targetItem) {
            galleryEl.scrollTo({
              left: targetItem.offsetLeft - galleryEl.offsetLeft,
              behavior: "smooth",
            });
          }
          updateGallerySnap(idx);
        });
      });

      // Track active gallery slide smoothly via passive rAF scroll + IntersectionObserver
      let scrollRaf = 0;
      galleryEl.addEventListener(
        "scroll",
        () => {
          if (scrollRaf) return;
          scrollRaf = requestAnimationFrame(() => {
            scrollRaf = 0;
            const width = galleryEl.clientWidth || 1;
            const idx = Math.max(0, Math.min(slideNodes.length - 1, Math.round(galleryEl.scrollLeft / width)));
            updateGallerySnap(idx);
          });
        },
        { passive: true },
      );

      if (typeof IntersectionObserver === "function") {
        const gObs = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (!entry.isIntersecting) continue;
              const idx = slideNodes.indexOf(entry.target);
              if (idx >= 0) updateGallerySnap(idx);
            }
          },
          { root: galleryEl, threshold: 0.55 },
        );
        slideNodes.forEach((el) => gObs.observe(el));
      }
    }
  }

  /* ───── Pure CSS Scroll-Driven Fixed Tiny Rails (0 scroll listeners, 0 arrows) ───── */
  function initCssScrollRails() {
    const grid = document.querySelector(".pb-layout-grid");
    if (!grid || grid.querySelector(".pb-css-rail")) return;
    ["left", "right"].forEach((side) => {
      const rail = document.createElement("div");
      rail.className = `pb-css-rail is-${side}`;
      rail.setAttribute("aria-hidden", "true");
      const thumb = document.createElement("div");
      thumb.className = "pb-css-thumb";
      rail.appendChild(thumb);
      grid.appendChild(rail);
    });
  }

  initCssScrollRails();

  // Boot: load Topics immediately without blocking on counts, then fetch counts separately
  renderHubShell();
  selectTab("topics", false, { includeCounts: false }).finally(() => {
    if (!countsLoaded) loadCounts();
  });

  // Support deep links from /topics or draft preview
  try {
    const params = new URLSearchParams(window.location.search);
    if (isOwner && params.get("newTopic") === "1") {
      setTimeout(() => openTopicComposer(null), 200);
    } else if (isOwner && params.get("editTopic")) {
      setTimeout(() => openTopicComposer(params.get("editTopic")), 200);
    }
  } catch {}
})();
