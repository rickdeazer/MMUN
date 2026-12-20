(function () {
  const hub = document.getElementById("profileHubSection");
  if (!hub) return;

  const profileUsername = String(hub.dataset.profileUsername || "").trim();
  const isOwnerFlag = hub.dataset.isOwner === "true";
  const TABS = [
    { key: "topics", label: "Topics", icon: "auto_stories" },
    { key: "photos", label: "Photos", icon: "photo_library" },
    { key: "reels", label: "Reels", icon: "smart_display" },
    { key: "jobs", label: "Jobs", icon: "work" },
    { key: "tmt", label: "TMT", icon: "directions_walk" },
    { key: "files", label: "Files", icon: "description" },
    { key: "notics", label: "Notics", icon: "notifications" },
  ];

  const cache = new Map();
  let activeTab = "topics";
  let isOwner = isOwnerFlag;
  let currentViewerItems = [];
  let currentViewerIndex = 0;
  let currentViewerMode = "photo";
  let autosaveTimer = null;
  let composerState = {
    topicId: "",
    title: "",
    summary: "",
    tags: "",
    coverImage: "",
    blocks: [],
  };

  function escapeHtml(str) {
    return String(str || "")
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

  function renderHubShell() {
    hub.innerHTML = `
      <div class="pb-tabs-wrap">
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
              <span class="material-symbols-outlined">${t.icon}</span>
              <span>${t.label}</span>
              <span class="pb-tab-count" data-pb-count="${t.key}">—</span>
            </button>`,
          ).join("")}
        </div>
      </div>
      <div class="pb-panel-bar" id="pbPanelBar"></div>
      <div class="pb-panel-body" id="pbPanelBody">
        <div class="pb-loading">Loading ${activeTab}...</div>
      </div>
    `;

    hub.querySelectorAll("[data-pb-tab]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = btn.dataset.pbTab;
        if (!next || next === activeTab) return;
        selectTab(next);
        btn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
      });
    });
  }

  async function loadCounts() {
    try {
      const res = await fetch(
        `/api/profile/${encodeURIComponent(profileUsername)}/sections?tab=counts`,
        { credentials: "same-origin" },
      );
      if (!res.ok) return;
      const data = await res.json();
      if (data.success && data.counts) {
        if (typeof data.isOwner === "boolean") isOwner = data.isOwner;
        Object.entries(data.counts).forEach(([k, v]) => {
          const badge = hub.querySelector(`[data-pb-count="${k}"]`);
          if (badge) badge.textContent = String(v ?? 0);
        });
      }
    } catch {}
  }

  async function selectTab(tabKey, forceRefresh = false) {
    activeTab = tabKey;
    hub.querySelectorAll("[data-pb-tab]").forEach((b) => {
      const active = b.dataset.pbTab === tabKey;
      b.classList.toggle("is-active", active);
      b.setAttribute("aria-selected", String(active));
    });

    const bodyEl = document.getElementById("pbPanelBody");
    const barEl = document.getElementById("pbPanelBar");
    if (!bodyEl || !barEl) return;

    renderPanelHeader(tabKey, 0);

    if (!forceRefresh && cache.has(tabKey)) {
      renderTabItems(tabKey, cache.get(tabKey));
      return;
    }

    bodyEl.innerHTML = `<div class="pb-loading">Loading ${escapeHtml(tabKey)}...</div>`;
    try {
      const res = await fetch(
        `/api/profile/${encodeURIComponent(profileUsername)}/sections?tab=${encodeURIComponent(tabKey)}`,
        { credentials: "same-origin" },
      );
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || "Failed to load section");
      if (typeof data.isOwner === "boolean") isOwner = data.isOwner;
      const items = Array.isArray(data.items) ? data.items : [];
      cache.set(tabKey, items);
      const countEl = hub.querySelector(`[data-pb-count="${tabKey}"]`);
      if (countEl) countEl.textContent = String(items.length);
      renderTabItems(tabKey, items);
    } catch (err) {
      bodyEl.innerHTML = `<div class="pb-empty"><span class="material-symbols-outlined">error</span><div>${escapeHtml(err.message || "Could not load items.")}</div></div>`;
    }
  }

  function renderPanelHeader(tabKey, count) {
    const barEl = document.getElementById("pbPanelBar");
    if (!barEl) return;
    const titles = {
      topics: ["Topics & Blog Stories", "Magazine-style campus discussions"],
      photos: ["Photos", "Tap any photo to view fullscreen"],
      reels: ["Reels & Videos", "Tap any clip to play"],
      jobs: ["Jobs", "Opportunities posted by this user"],
      tmt: ["TMT", "Take Me To & campus meetup requests"],
      files: ["Files", "Shared notes, slides & past papers"],
      notics: ["Notics", isOwner ? "Your updates & announcements" : "Public announcements"],
    };
    const [t, sub] = titles[tabKey] || ["Section", ""];
    barEl.innerHTML = `
      <div>
        <h2 class="pb-panel-title">${escapeHtml(t)}</h2>
        <div class="pb-panel-sub">${escapeHtml(sub)}${count ? ` · ${count} item${count === 1 ? "" : "s"}` : ""}</div>
      </div>
      ${
        tabKey === "topics" && isOwner
          ? `<button type="button" class="pb-primary-btn" id="pbNewTopicBtn">
               <span class="material-symbols-outlined">edit_square</span>
               <span>New Topic</span>
             </button>`
          : tabKey === "topics"
            ? `<a class="pb-ghost-btn" href="/topics">Browse All Topics</a>`
            : ""
      }
    `;
    document.getElementById("pbNewTopicBtn")?.addEventListener("click", () => {
      openTopicComposer(null);
    });
  }

  function renderTabItems(tabKey, items) {
    renderPanelHeader(tabKey, items.length);
    const bodyEl = document.getElementById("pbPanelBody");
    if (!bodyEl) return;

    if (!items.length) {
      const empties = {
        topics: isOwner
          ? "You haven't written a Topic yet. Start a magazine-style campus discussion!"
          : `No published topics from @${profileUsername} yet.`,
        photos: "No photos shared yet.",
        reels: "No reels or videos posted yet.",
        jobs: "No job listings posted yet.",
        tmt: "No TMT meetups posted yet.",
        files: "No study files uploaded yet.",
        notics: isOwner ? "No notics yet." : "No public announcements yet.",
      };
      bodyEl.innerHTML = `
        <div class="pb-empty">
          <span class="material-symbols-outlined">${escapeHtml(TABS.find((t) => t.key === tabKey)?.icon || "folder_open")}</span>
          <div>${escapeHtml(empties[tabKey] || "Nothing here yet.")}</div>
          ${
            tabKey === "topics" && isOwner
              ? `<button type="button" class="pb-primary-btn" id="pbEmptyNewTopicBtn">Write Your First Topic</button>`
              : ""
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
                    : `<span class="material-symbols-outlined pb-topic-cover-placeholder">auto_stories</span>`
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
                    <span class="material-symbols-outlined" style="font-size:15px;">menu_book</span>
                    <span>${topic.status === "published" ? "Read" : "Preview"}</span>
                  </a>
                  ${
                    isOwner
                      ? `<button type="button" class="pb-ghost-btn" data-edit-topic="${escapeHtml(topic._id)}">
                           <span class="material-symbols-outlined" style="font-size:15px;">edit</span>
                           <span>Edit</span>
                         </button>
                         <button type="button" class="pb-ghost-btn is-danger" data-del-topic="${escapeHtml(topic._id)}">
                           <span class="material-symbols-outlined" style="font-size:15px;">delete</span>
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

    if (tabKey === "photos") {
      bodyEl.innerHTML = `
        <div class="pb-photos-grid">
          ${items
            .map(
              (ph, idx) => `
            <button type="button" class="pb-photo-tile" data-photo-idx="${idx}" aria-label="View photo ${idx + 1}">
              <img src="${escapeHtml(ph.src)}" alt="${escapeHtml(ph.description || "Photo")}" loading="lazy" />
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

    if (tabKey === "reels") {
      bodyEl.innerHTML = `
        <div class="pb-reels-grid">
          ${items
            .map(
              (r, idx) => `
            <button type="button" class="pb-reel-tile" data-reel-idx="${idx}" aria-label="Play reel ${idx + 1}">
              <img src="${escapeHtml(r.poster || "")}" alt="${escapeHtml(r.description || "Reel")}" loading="lazy" onerror="this.style.opacity='0.2'" />
              <div class="pb-reel-overlay">
                <span class="pb-reel-play-icon"><span class="material-symbols-outlined">play_arrow</span></span>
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

  /* ───── Media Lightbox / Reel Player ───── */
  function ensureViewerModal() {
    let backdrop = document.getElementById("pbViewerBackdrop");
    if (backdrop) return backdrop;
    backdrop = document.createElement("div");
    backdrop.id = "pbViewerBackdrop";
    backdrop.className = "pb-modal-backdrop hidden";
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.innerHTML = `
      <button type="button" class="pb-viewer-close" id="pbViewerClose" aria-label="Close">
        <span class="material-symbols-outlined">close</span>
      </button>
      <button type="button" class="pb-viewer-nav is-prev" id="pbViewerPrev" aria-label="Previous">
        <span class="material-symbols-outlined">chevron_left</span>
      </button>
      <button type="button" class="pb-viewer-nav is-next" id="pbViewerNext" aria-label="Next">
        <span class="material-symbols-outlined">chevron_right</span>
      </button>
      <div class="pb-viewer" id="pbViewerContent"></div>
    `;
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeMediaViewer();
    });
    document.body.appendChild(backdrop);
    document.getElementById("pbViewerClose")?.addEventListener("click", closeMediaViewer);
    document.getElementById("pbViewerPrev")?.addEventListener("click", () => stepViewer(-1));
    document.getElementById("pbViewerNext")?.addEventListener("click", () => stepViewer(1));
    return backdrop;
  }

  function closeMediaViewer() {
    const backdrop = document.getElementById("pbViewerBackdrop");
    const content = document.getElementById("pbViewerContent");
    if (content) {
      content.querySelectorAll("video").forEach((v) => {
        try {
          v.pause();
          v.src = "";
        } catch {}
      });
      content.innerHTML = "";
    }
    backdrop?.classList.add("hidden");
  }

  function stepViewer(delta) {
    if (!currentViewerItems.length) return;
    currentViewerIndex =
      (currentViewerIndex + delta + currentViewerItems.length) % currentViewerItems.length;
    renderViewerItem();
  }

  function renderViewerItem() {
    const content = document.getElementById("pbViewerContent");
    if (!content) return;
    const item = currentViewerItems[currentViewerIndex];
    if (!item) return;

    const prevBtn = document.getElementById("pbViewerPrev");
    const nextBtn = document.getElementById("pbViewerNext");
    const showNav = currentViewerItems.length > 1;
    if (prevBtn) prevBtn.style.display = showNav ? "inline-flex" : "none";
    if (nextBtn) nextBtn.style.display = showNav ? "inline-flex" : "none";

    if (currentViewerMode === "reel") {
      content.innerHTML = `
        <video src="${escapeHtml(item.src)}" poster="${escapeHtml(item.poster || "")}" controls autoplay playsinline loop></video>
        ${item.description ? `<div class="pb-viewer-caption">${escapeHtml(item.description)}</div>` : ""}
      `;
    } else {
      content.innerHTML = `
        <img src="${escapeHtml(item.src)}" alt="${escapeHtml(item.description || "Photo")}" />
        ${item.description ? `<div class="pb-viewer-caption">${escapeHtml(item.description)}</div>` : ""}
      `;
    }
  }

  function openMediaViewer(mode, items, startIndex) {
    currentViewerMode = mode;
    currentViewerItems = items;
    currentViewerIndex = startIndex;
    const backdrop = ensureViewerModal();
    renderViewerItem();
    backdrop.classList.remove("hidden");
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
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="pb-composer-body">
          <input type="text" id="pbTopicTitleInput" class="pb-input pb-title-input" maxlength="180" placeholder="Topic Headline..." />
          <input type="text" id="pbTopicSummaryInput" class="pb-input" maxlength="400" placeholder="Short magazine deck / subtitle (shown on Google & cards)" />
          <div style="display:grid;grid-template-columns:1fr;gap:10px;">
            <input type="text" id="pbTopicTagsInput" class="pb-input" placeholder="Tags separated by commas (e.g. hostels, exams, campus-life)" />
            <div style="display:flex;flex-wrap:wrap;align-items:center;gap:10px;">
              <label class="pb-ghost-btn" style="cursor:pointer;">
                <span class="material-symbols-outlined" style="font-size:16px;">add_photo_alternate</span>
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
            <button type="button" class="pb-ghost-btn" id="pbSaveDraftBtn">
              <span class="material-symbols-outlined" style="font-size:16px;">save</span>
              <span>Save Draft</span>
            </button>
            <button type="button" class="pb-primary-btn" id="pbPublishTopicBtn">
              <span class="material-symbols-outlined" style="font-size:16px;">publish</span>
              <span>Publish Topic</span>
            </button>
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    document.getElementById("pbComposerClose")?.addEventListener("click", () => {
      persistLocalAutosave();
      backdrop.classList.add("hidden");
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

    document.getElementById("pbSaveDraftBtn")?.addEventListener("click", () => submitTopic("draft"));
    document.getElementById("pbPublishTopicBtn")?.addEventListener("click", () => submitTopic("publish"));

    return backdrop;
  }

  async function uploadTopicMediaFile(file) {
    const fd = new FormData();
    fd.append("media", file);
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
              <input type="text" class="pb-input" data-blk-caption="${idx}" maxlength="300" value="${escapeHtml(blk.caption || "")}" placeholder="Optional caption..." />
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
                ? `<input type="text" class="pb-input" style="margin-top:6px;" data-blk-caption="${idx}" maxlength="300" value="${escapeHtml(blk.caption || "")}" placeholder="Quote attribution (optional)" />`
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
                    <span class="material-symbols-outlined">arrow_upward</span>
                  </button>
                  <button type="button" class="pb-mini-btn" data-blk-move="1" data-blk-idx="${idx}" ${idx === composerState.blocks.length - 1 ? "disabled" : ""} aria-label="Move down">
                    <span class="material-symbols-outlined">arrow_downward</span>
                  </button>
                  <button type="button" class="pb-mini-btn is-danger" data-blk-del="${idx}" aria-label="Remove block">
                    <span class="material-symbols-outlined">delete</span>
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
      const res = await fetch(endpoint, {
        method,
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topicId: composerState.topicId || undefined,
          title: composerState.title,
          summary: composerState.summary,
          tags: composerState.tags,
          coverImage: composerState.coverImage,
          blocks: composerState.blocks,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not save topic");
      }

      const saved = data.topic;
      if (isPublish) {
        clearLocalAutosave(composerState.topicId);
        clearLocalAutosave("");
        document.getElementById("pbComposerBackdrop")?.classList.add("hidden");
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
      closeMediaViewer();
      const comp = document.getElementById("pbComposerBackdrop");
      if (comp && !comp.classList.contains("hidden")) {
        persistLocalAutosave();
        comp.classList.add("hidden");
      }
    } else if (!document.getElementById("pbViewerBackdrop")?.classList.contains("hidden")) {
      if (e.key === "ArrowLeft") stepViewer(-1);
      if (e.key === "ArrowRight") stepViewer(1);
    }
  });

  // Boot: Topics selected & open by default
  renderHubShell();
  loadCounts();
  selectTab("topics");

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
