(function () {
  "use strict";

  const seedEl = document.getElementById("institutionSeedData");
  if (!seedEl) return;

  let SEED = null;
  try {
    SEED = JSON.parse(seedEl.textContent || "{}");
  } catch {
    return;
  }

  let snapshot = SEED.snapshot;
  const AURA_PRESETS = SEED.auraPresets || {};
  let draft = cloneObj(snapshot.profile);
  let activeViewTab = "overview";
  let activeGalleryCat = "all";
  let lightboxIndex = 0;
  let visibleGalleryList = [];

  const dirState = {
    role: "all",
    course: "all",
    q: "",
    page: 1,
    totalPages: 1,
    total: Number(snapshot?.population?.totalAccounts || 0),
    members: Array.isArray(snapshot?.initialMembers) ? snapshot.initialMembers : [],
    loading: false,
    fetchedOnce: false,
  };

  function cloneObj(obj) {
    return JSON.parse(JSON.stringify(obj || {}));
  }

  function esc(val) {
    return String(val ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeUrl(raw, fallback = "") {
    if (typeof raw !== "string") return fallback;
    const v = raw.trim();
    if (!v) return fallback;
    if (v.startsWith("/") && !v.startsWith("//")) return v;
    try {
      const u = new URL(v);
      return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : fallback;
    } catch {
      return fallback;
    }
  }

  function showToast(msg, ms = 3200) {
    const el = document.getElementById("instToast");
    if (!el) return;
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => el.classList.add("hidden"), ms);
  }

  function formatDate(d) {
    if (!d) return "";
    const dt = new Date(d);
    if (Number.isNaN(dt.getTime())) return "";
    return dt.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
  }

  /* ================= ROOM SWITCHING & KINETIC TAB GLIDER ================= */
  function updateTabGlider() {
    const glider = document.getElementById("instTabGlider");
    const activeBtn = document.querySelector("[data-view-tab].is-active");
    if (!glider || !activeBtn || activeBtn.classList.contains("hidden")) {
      if (glider) glider.style.width = "0px";
      return;
    }
    glider.style.width = `${activeBtn.offsetWidth}px`;
    glider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;
  }

  function switchViewTab(tabName) {
    const allowed = new Set(["overview", "gallery", "directory", "ecosystem", "governance"]);
    const next = allowed.has(tabName) ? tabName : "overview";
    activeViewTab = next;

    document.querySelectorAll("[data-view-tab]").forEach((btn) => {
      const isOn = btn.dataset.viewTab === next;
      btn.classList.toggle("is-active", isOn);
      btn.setAttribute("aria-selected", isOn ? "true" : "false");
    });

    document.querySelectorAll("[data-view-panel]").forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.viewPanel !== next);
    });

    requestAnimationFrame(updateTabGlider);

    if (next === "directory" && !dirState.fetchedOnce && dirState.total > dirState.members.length) {
      dirState.fetchedOnce = true;
      fetchMembersDirectory(1);
    }
  }

  /* ================= AURA DOM & KINETIC STAGE ================= */
  function applyAuraToDom(profileObj) {
    const p = profileObj || snapshot.profile;
    const aura = p.aura || {};
    const root = document.documentElement;
    root.setAttribute("data-surface-tone", aura.surfaceTone || "warm");
    root.setAttribute("data-display-font", aura.displayFont || "playfair");
    root.setAttribute("data-texture", aura.textureStyle || "glow-mesh");
    root.setAttribute("data-intensity", aura.auraIntensity || "vibrant");
    if (/^#[0-9a-f]{6}$/i.test(aura.primaryColor || "")) {
      root.style.setProperty("--inst-primary", aura.primaryColor);
    }
    if (/^#[0-9a-f]{6}$/i.test(aura.accentColor || "")) {
      root.style.setProperty("--inst-accent", aura.accentColor);
    }

    const stageEl = document.getElementById("instStage");
    if (stageEl) {
      stageEl.setAttribute("data-hero-layout", aura.heroLayout || "editorial-split");
    }

    const dirNavBtn = document.getElementById("navBtnDirectory");
    if (dirNavBtn) dirNavBtn.classList.toggle("hidden", aura.showDirectory === false);
    if (aura.showDirectory === false && activeViewTab === "directory") {
      switchViewTab("overview");
    }

    renderFacade(p);
    renderOverview(p);
    renderGallery(p);
    renderGovernance(p);
    renderEcosystem(p);
    requestAnimationFrame(updateTabGlider);
  }

  function renderFacade(p) {
    const facadeBg = document.getElementById("instFacadeBg");
    const ident = document.getElementById("facadeIdentity");
    if (!ident) return;

    const aura = p.aura || {};
    const pop = snapshot.population || {};
    const eco = snapshot.ecosystem || {};
    const cover = safeUrl(p.coverUrl, "/Assets/institutions/campus-quad-hero.jpg");
    const crest = safeUrl(p.crestUrl, "/Assets/institutions/collegiate-crest-default.jpg");
    const badge = aura.heroBadgeText || p.shortName || "MMUN CAMPUS";
    if (facadeBg) {
      facadeBg.style.backgroundImage = `url('${cover}')`;
    }

    const metaParts = [
      p.institutionType || "University",
      p.location?.city || "",
      p.foundedYear ? `Est. ${p.foundedYear}` : "",
    ].filter(Boolean);

    ident.innerHTML = `
      <div style="display:flex; align-items:center; gap:14px; margin-bottom:14px;">
        <img class="inst-crest" src="${esc(crest)}" alt="${esc(p.name)} crest" />
        <div>
          <div class="inst-kicker">${esc(badge)}</div>
          <div class="inst-meta-line" style="margin-top:3px;">
            ${metaParts.map((m) => `<span>${esc(m)}</span>`).join('<span class="inst-meta-sep">·</span>')}
            ${p.verified ? `<span class="inst-meta-sep">·</span><span class="inst-verified-seal"><span class="material-symbols-outlined mmun-svg-icon" style="font-size:15px;--mmun-icon:url(/Assets/navbutton-svgs/check_circle.svg)" data-icon="verified" aria-hidden="true"></span>Verified</span>` : ""}
          </div>
        </div>
      </div>

      <h1 class="inst-title">${esc(p.name)}</h1>
      ${p.motto ? `<p class="inst-motto">“${esc(p.motto)}”</p>` : ""}
      ${p.tagline ? `<p class="inst-tagline">${esc(p.tagline)}</p>` : ""}

      <div class="inst-facade-ledger">
        <div class="inst-ledger-cell">
          <span class="inst-ledger-val">${Number(pop.totalAccounts || 0)}</span>
          <span class="inst-ledger-lbl">Members</span>
        </div>
        <div class="inst-ledger-cell">
          <span class="inst-ledger-val">${Number(pop.studentsCount || 0)}</span>
          <span class="inst-ledger-lbl">Students</span>
        </div>
        <div class="inst-ledger-cell">
          <span class="inst-ledger-val">${Number(pop.staffCount || 0)}</span>
          <span class="inst-ledger-lbl">Staff</span>
        </div>
        <div class="inst-ledger-cell">
          <span class="inst-ledger-val">${Number(eco.studyFilesCount || 0)}</span>
          <span class="inst-ledger-lbl">Notes</span>
        </div>
      </div>
    `;
  }

  /* ================= OVERVIEW ROOM (FULL-BLEED BANDS + BORDERLESS ZEBRA TABLES) ================= */
  function renderOverview(p) {
    const el = document.getElementById("overviewDynamic");
    if (!el) return;
    const aura = p.aura || {};
    const perms = snapshot.permissions || {};
    const pop = snapshot.population || {};
    const eco = snapshot.ecosystem || {};
    const presUser = snapshot.presidentUser;
    const uname = presUser?.username || p.presidentUsername;
    const msg =
      p.presidentMessage ||
      `Welcome to ${p.name} on MMUN. Browse shared course notes, meet classmates and faculty, or explore campus life.`;

    const gallery = Array.isArray(p.gallery) ? p.gallery.slice(0, 3) : [];
    const filmstripHtml = gallery.length
      ? `
        <div class="inst-filmstrip">
          ${gallery
            .map(
              (g, idx) => `
              <div class="inst-film-tile" data-open-lightbox-direct="${idx}">
                <img src="${esc(safeUrl(g.url, "/Assets/institutions/campus-quad-hero.jpg"))}" alt="${esc(g.caption || p.name)}" loading="lazy" />
                <div class="inst-film-cap">${esc(g.caption || g.category || "Campus View")}</div>
              </div>`,
            )
            .join("")}
        </div>`
      : "";

    const sampleFaces = (snapshot.initialMembers || []).slice(0, 7);
    const facesHtml =
      aura.showDirectory !== false
        ? `
        <div class="inst-face-rail">
          <div style="display:flex; align-items:center; gap:14px; flex-wrap:wrap;">
            ${
              sampleFaces.length
                ? `
              <div class="inst-face-stack">
                ${sampleFaces
                  .map(
                    (m) => `
                    <img
                      class="inst-face-chip"
                      src="${esc(safeUrl(m.profileLink, "/Assets/media/defaultProfile.png"))}"
                      alt="@${esc(m.username)}"
                      title="@${esc(m.username)} (${esc(m.role)})"
                      data-profile-user="${esc(m.username)}"
                    />`,
                  )
                  .join("")}
              </div>`
                : ""
            }
            <div>
              <div style="font-weight:700; font-size:0.94rem;">${Number(pop.totalAccounts || 0)} Registered Campus Accounts</div>
              <div class="inst-table-sub">
                ${Number(pop.studentsCount || 0)} students · ${Number(pop.staffCount || 0)} staff · ${Number(eco.studyFilesCount || 0)} notes
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="inst-btn inst-btn-surface inst-btn-pill inst-btn-sm" data-open-view="directory">Open People</button>
            <button type="button" class="inst-btn inst-btn-primary inst-btn-pill inst-btn-sm" data-open-view="ecosystem">Notes &amp; Courses</button>
          </div>
        </div>`
        : "";

    const highlights = Array.isArray(p.highlights) ? p.highlights : [];
    const faculties = Array.isArray(p.faculties) ? p.faculties : [];

    const highlightsTableHtml = highlights.length
      ? `
        <div style="margin-top:20px;">
          <div class="inst-kicker" style="margin-bottom:8px;">Campus Facts &amp; Landmarks</div>
          <div class="inst-table-wrap">
            <table class="inst-table">
              <thead>
                <tr>
                  <th>Aspect</th>
                  <th>Highlight</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                ${highlights
                  .map(
                    (h) => `
                    <tr>
                      <td><span class="inst-role-tag">${esc(h.label)}</span></td>
                      <td><span class="inst-table-primary">${esc(h.value)}</span></td>
                      <td class="inst-table-sub">${esc(h.detail || "—")}</td>
                    </tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>`
      : "";

    const facultiesTableHtml = faculties.length
      ? `
        <div style="margin-top:24px;">
          <div class="inst-section-head" style="margin-bottom:8px;">
            <div>
              <div class="inst-kicker">Academic Divisions</div>
              <h3 class="inst-card-title" style="margin:3px 0 0;">Schools &amp; Faculties</h3>
            </div>
            <div style="display:flex; gap:8px;">
              ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-studio-tab="campus">Edit Divisions</button>` : ""}
              <button type="button" class="inst-btn inst-btn-sm" data-open-view="ecosystem">Full Breakdown</button>
            </div>
          </div>
          <div class="inst-table-wrap">
            <table class="inst-table">
              <thead>
                <tr>
                  <th>School / Faculty</th>
                  <th>Flagship Programmes</th>
                </tr>
              </thead>
              <tbody>
                ${faculties
                  .map(
                    (f) => `
                    <tr>
                      <td><span class="inst-table-primary">${esc(f.name)}</span></td>
                      <td class="inst-table-sub">${esc(f.highlight || "—")}</td>
                    </tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>`
      : "";

    el.innerHTML = `
      <div class="inst-band inst-band-aura">
        <div style="display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; margin-bottom:10px;">
          <span class="inst-kicker">${uname ? esc(p.presidentTitle || "Student Union President") : "Campus Address"}</span>
          <div style="display:flex; gap:8px;">
            ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-primary inst-btn-sm" data-open-studio-tab="proclaim">Edit Statement</button>` : ""}
            <button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-view="governance">Office &amp; Cabinet</button>
          </div>
        </div>
        <blockquote class="inst-quote">“${esc(msg)}”</blockquote>
        ${
          uname
            ? `
          <div class="inst-person-row" style="cursor:pointer; margin-top:14px;" data-profile-user="${esc(uname)}">
            <img class="inst-avatar" style="width:36px; height:36px;" src="${esc(safeUrl(presUser?.profileLink, "/Assets/media/defaultProfile.png"))}" alt="@${esc(uname)}" />
            <div>
              <div style="font-weight:700; font-size:0.86rem;">@${esc(uname)}</div>
              <div class="inst-table-sub">${esc(p.presidentTerm || "2025/2026")}</div>
            </div>
          </div>`
            : ""
        }
      </div>

      ${filmstripHtml}
      ${facesHtml}

      <div class="inst-band">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
          <div>
            <div class="inst-kicker">Institution Profile</div>
            <h2 class="inst-section-title" style="margin-top:3px;">About ${esc(p.shortName || p.name)}</h2>
          </div>
          ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-studio-tab="identity">Edit Details</button>` : ""}
        </div>
        <p style="margin:8px 0 0; font-size:0.9rem; color:var(--inst-muted); max-width:74ch; white-space:pre-line;">${esc(p.overview || p.tagline || "")}</p>
        ${highlightsTableHtml}
        ${facultiesTableHtml}
      </div>
    `;
  }

  /* ================= GOVERNANCE, PRESIDENT & CABINET (BORDERLESS TABLE) ================= */
  function renderGovernance(p) {
    const container = document.getElementById("governanceDynamic");
    if (!container) return;
    const presUser = snapshot.presidentUser;
    const perms = snapshot.permissions || {};
    const proclamationText =
      p.presidentMessage ||
      `Welcome to the official ${p.name} campus space on MMUN. Connect across faculties, access shared study repositories, and stay updated on campus events.`;
    const msgDate = formatDate(p.presidentMessageAt);

    let presidentStrip = "";
    if (presUser || p.presidentUsername) {
      const uname = presUser?.username || p.presidentUsername;
      const avatar = safeUrl(presUser?.profileLink, "/Assets/media/defaultProfile.png");
      presidentStrip = `
        <div class="inst-band inst-band-tint" style="display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:14px;">
          <div class="inst-person-row" style="cursor:pointer;" data-profile-user="${esc(uname)}">
            <img class="inst-avatar" src="${esc(avatar)}" alt="@${esc(uname)}" />
            <div>
              <div class="inst-role-tag">${esc(p.presidentTitle || "Student Union President")}</div>
              <div style="font-weight:700; font-size:1.02rem;">@${esc(uname)}</div>
              <div class="inst-table-sub">
                ${esc([presUser?.course, presUser?.year, p.presidentTerm || "2025/2026", p.officeLocation].filter(Boolean).join(" · "))}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="inst-btn inst-btn-sm" data-profile-user="${esc(uname)}">View Profile</button>
            ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-primary inst-btn-sm" data-open-studio-tab="aura">Customize Page</button>` : ""}
          </div>
        </div>
      `;
    }

    const cabinet = Array.isArray(p.cabinet) ? p.cabinet : [];
    const cabinetTableHtml = cabinet.length
      ? `
        <div class="inst-band" style="padding-top:16px;">
          <div class="inst-section-head" style="margin-bottom:8px;">
            <div>
              <div class="inst-kicker">Executive Roster</div>
              <h3 class="inst-card-title" style="margin:3px 0 0;">Cabinet Officers</h3>
            </div>
            ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-studio-tab="campus">Edit Cabinet</button>` : ""}
          </div>
          <div class="inst-table-wrap">
            <table class="inst-table">
              <thead>
                <tr>
                  <th>Role</th>
                  <th>Officer</th>
                  <th>Handle</th>
                  <th>Portfolio</th>
                  <th>Contact</th>
                </tr>
              </thead>
              <tbody>
                ${cabinet
                  .map((c) => {
                    const rowAttrs = c.username
                      ? `class="is-clickable" data-profile-user="${esc(c.username)}"`
                      : "";
                    return `
                      <tr ${rowAttrs}>
                        <td><span class="inst-role-tag">${esc(c.roleTitle)}</span></td>
                        <td><span class="inst-table-primary">${esc(c.fullName)}</span></td>
                        <td class="inst-table-sub">${c.username ? `@${esc(c.username)}` : "—"}</td>
                        <td class="inst-table-sub">${esc(c.portfolio || "—")}</td>
                        <td class="inst-table-sub">${esc(c.contact || "—")}</td>
                      </tr>
                    `;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `
      : `
        <div class="inst-band" style="color:var(--inst-muted); font-size:0.86rem;">
          Cabinet executive positions will appear here once published.
        </div>
      `;

    container.innerHTML = `
      <div class="inst-band inst-band-aura">
        <div class="inst-kicker" style="margin-bottom:8px;">Official Statement ${msgDate ? "· " + esc(msgDate) : ""}</div>
        <blockquote class="inst-quote">“${esc(proclamationText)}”</blockquote>
        <div class="inst-meta-line" style="margin-top:12px;">
          ${p.email ? `<span>${esc(p.email)}</span>` : ""}
          ${p.phone ? `<span class="inst-meta-sep">·</span><span>${esc(p.phone)}</span>` : ""}
          ${p.location?.campusAddress ? `<span class="inst-meta-sep">·</span><span>${esc(p.location.campusAddress)}</span>` : ""}
        </div>
      </div>
      ${presidentStrip}
      ${cabinetTableHtml}
    `;
  }

  /* ================= PHOTO GALLERY & LIGHTBOX ================= */
  function renderGallery(p) {
    const grid = document.getElementById("galleryGrid");
    if (!grid) return;
    const all = Array.isArray(p.gallery) ? p.gallery : [];
    visibleGalleryList = activeGalleryCat === "all" ? all : all.filter((g) => g.category === activeGalleryCat);

    if (!visibleGalleryList.length) {
      grid.innerHTML = `<div style="grid-column:1/-1; padding:24px 0; color:var(--inst-muted);">No campus photos in this category yet.</div>`;
      return;
    }

    grid.innerHTML = visibleGalleryList
      .map(
        (item, idx) => `
        <article class="inst-gallery-card" data-lightbox-idx="${idx}" tabindex="0">
          <img src="${esc(safeUrl(item.url, "/Assets/institutions/campus-quad-hero.jpg"))}" alt="${esc(item.caption || p.name)}" loading="lazy" />
          <div class="inst-gallery-foot">
            <span style="font-weight:600; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">${esc(item.caption || "Campus View")}</span>
            <span class="inst-gallery-cat">${esc(item.category || "Campus")}</span>
          </div>
        </article>
      `,
      )
      .join("");
  }

  function openLightbox(idx) {
    const list = visibleGalleryList.length ? visibleGalleryList : (snapshot.profile.gallery || []);
    if (!list.length) return;
    visibleGalleryList = list;
    lightboxIndex = (idx + list.length) % list.length;
    const item = list[lightboxIndex];
    const modal = document.getElementById("galleryLightbox");
    const img = document.getElementById("lightboxImg");
    const cat = document.getElementById("lightboxCat");
    const cap = document.getElementById("lightboxCaption");
    if (!modal || !img) return;
    img.src = safeUrl(item.url, "/Assets/institutions/campus-quad-hero.jpg");
    img.alt = item.caption || "Campus gallery image";
    if (cat) cat.textContent = item.category || "Campus";
    if (cap) cap.textContent = item.caption || "";
    modal.classList.remove("hidden");
  }

  function closeLightbox() {
    document.getElementById("galleryLightbox")?.classList.add("hidden");
  }

  /* ================= MEMBERS DIRECTORY (BORDERLESS ZEBRA TABLE) ================= */
  function renderMembersDirectory() {
    const wrap = document.getElementById("membersTableContainer");
    const pag = document.getElementById("membersPagination");
    const summary = document.getElementById("directoryCountSummary");
    if (!wrap) return;

    if (summary) {
      summary.textContent = dirState.loading
        ? "Loading..."
        : `Showing ${dirState.members.length} of ${dirState.total}`;
    }

    if (!dirState.members.length) {
      wrap.innerHTML = `<div style="padding:20px 0; color:var(--inst-muted); font-size:0.88rem;">No matching accounts found in this filter.</div>`;
    } else {
      wrap.innerHTML = `
        <table class="inst-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Role</th>
              <th>Programme</th>
              <th>Year</th>
            </tr>
          </thead>
          <tbody>
            ${dirState.members
              .map((m) => {
                const avatar = safeUrl(m.profileLink, "/Assets/media/defaultProfile.png");
                const roleClass = m.bucket === "staff" ? "inst-role-tag is-staff" : "inst-role-tag";
                return `
                  <tr class="is-clickable" data-profile-user="${esc(m.username)}">
                    <td>
                      <div style="display:flex; align-items:center; gap:10px;">
                        <img class="inst-row-avatar" src="${esc(avatar)}" alt="@${esc(m.username)}" loading="lazy" />
                        <span class="inst-table-primary">@${esc(m.username)}</span>
                      </div>
                    </td>
                    <td><span class="${roleClass}">${esc(m.role || "Student")}</span></td>
                    <td class="inst-table-sub">${esc(m.course || "—")}</td>
                    <td class="inst-table-sub tabular">${esc(m.year || "—")}</td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      `;
    }

    if (pag) {
      pag.innerHTML =
        dirState.totalPages > 1
          ? `
            <button type="button" id="dirPrevPage" class="inst-btn inst-btn-surface inst-btn-sm" ${dirState.page <= 1 ? "disabled" : ""}>Previous</button>
            <span class="tabular" style="font-size:0.82rem; color:var(--inst-muted);">Page ${dirState.page} of ${dirState.totalPages}</span>
            <button type="button" id="dirNextPage" class="inst-btn inst-btn-surface inst-btn-sm" ${dirState.page >= dirState.totalPages ? "disabled" : ""}>Next</button>
          `
          : "";
    }
  }

  let dirFetchAbort = null;
  async function fetchMembersDirectory(page = 1) {
    dirState.page = page;
    dirState.loading = true;
    renderMembersDirectory();
    if (dirFetchAbort) dirFetchAbort.abort();
    dirFetchAbort = new AbortController();

    const params = new URLSearchParams({
      role: dirState.role,
      course: dirState.course,
      q: dirState.q,
      page: String(page),
    });
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/members?${params.toString()}`, {
        signal: dirFetchAbort.signal,
      });
      const data = await res.json();
      if (data.ok) {
        dirState.members = data.members || [];
        dirState.total = Number(data.total || 0);
        dirState.totalPages = Number(data.totalPages || 1);
      }
    } catch (err) {
      if (err?.name !== "AbortError") showToast("Could not refresh campus directory.");
    } finally {
      dirState.loading = false;
      renderMembersDirectory();
    }
  }

  /* ================= ACADEMICS, NOTES, ARENAS & CLUBS (ALL BORDERLESS ZEBRA TABLES) ================= */
  function renderEcosystem(p) {
    const el = document.getElementById("ecosystemDynamic");
    if (!el) return;
    const aura = p.aura || {};
    const perms = snapshot.permissions || {};
    const pop = snapshot.population || {};
    const eco = snapshot.ecosystem || {};
    const blocks = [];

    const courses = Array.isArray(pop.coursesBreakdown) ? pop.coursesBreakdown : [];
    const faculties = Array.isArray(p.faculties) ? p.faculties : [];
    const maxCourse = courses.length ? Math.max(...courses.map((c) => c.count || 0), 1) : 1;

    blocks.push(`
      <div class="inst-band" style="padding-bottom:10px;">
        <div class="inst-section-head">
          <div>
            <div class="inst-kicker">Scholars &amp; Divisions</div>
            <h2 class="inst-section-title">Academics, Notes &amp; Campus Life</h2>
          </div>
          <a href="/files" class="inst-btn inst-btn-surface inst-btn-sm">Open MMUN Notes Hub</a>
        </div>
      </div>
    `);

    if (aura.showLiveStats !== false) {
      blocks.push(`
        <div class="inst-band" style="padding-top:8px;">
          <div class="inst-kicker" style="margin-bottom:6px;">Enrolled Programmes</div>
          <h3 class="inst-card-title">Top Courses on MMUN</h3>
          ${
            courses.length
              ? `
            <div class="inst-table-wrap">
              <table class="inst-table">
                <thead>
                  <tr>
                    <th>Programme</th>
                    <th style="width:36%;">Distribution</th>
                    <th>Accounts</th>
                    <th>Share</th>
                  </tr>
                </thead>
                <tbody>
                  ${courses
                    .map(
                      (c) => `
                      <tr>
                        <td><span class="inst-table-primary">${esc(c.course)}</span></td>
                        <td>
                          <div class="inst-bar-track">
                            <div class="inst-bar-fill" style="width:${Math.round(((c.count || 0) / maxCourse) * 100)}%;"></div>
                          </div>
                        </td>
                        <td class="tabular">${Number(c.count || 0)}</td>
                        <td class="tabular inst-table-sub">${Number(c.sharePct || 0)}%</td>
                      </tr>`,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
              : `<p style="margin:0; font-size:0.86rem; color:var(--inst-muted);">No course breakdown recorded yet.</p>`
          }
        </div>
      `);
    }

    blocks.push(`
      <div class="inst-band inst-band-tint">
        <div class="inst-section-head" style="margin-bottom:10px;">
          <div>
            <div class="inst-kicker">Academic Structure</div>
            <h3 class="inst-card-title" style="margin:3px 0 0;">Faculties &amp; Schools</h3>
          </div>
          ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-studio-tab="campus">Edit Divisions</button>` : ""}
        </div>
        ${
          faculties.length
            ? `
          <div class="inst-table-wrap">
            <table class="inst-table">
              <thead>
                <tr>
                  <th>Faculty / School</th>
                  <th>Flagship Programmes</th>
                </tr>
              </thead>
              <tbody>
                ${faculties
                  .map(
                    (f) => `
                    <tr>
                      <td><span class="inst-table-primary">${esc(f.name)}</span></td>
                      <td class="inst-table-sub">${esc(f.highlight || "—")}</td>
                    </tr>`,
                  )
                  .join("")}
              </tbody>
            </table>
          </div>`
            : `<p style="margin:0; font-size:0.86rem; color:var(--inst-muted);">No faculties published yet.</p>`
        }
      </div>
    `);

    if (aura.showFiles !== false) {
      const files = Array.isArray(eco.studyFiles) ? eco.studyFiles : [];
      blocks.push(`
        <div class="inst-band">
          <div class="inst-section-head" style="margin-bottom:10px;">
            <div>
              <div class="inst-kicker">Shared Repository</div>
              <h3 class="inst-card-title" style="margin:3px 0 0;">Study Notes &amp; Past Papers</h3>
            </div>
            <a href="/files" class="inst-btn inst-btn-surface inst-btn-sm">Browse All Files</a>
          </div>
          ${
            files.length
              ? `
            <div class="inst-table-wrap">
              <table class="inst-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Type</th>
                    <th>Course</th>
                    <th>Author</th>
                    <th>Downloads</th>
                  </tr>
                </thead>
                <tbody>
                  ${files
                    .map(
                      (f) => `
                      <tr class="is-clickable" data-nav-url="${esc(safeUrl(f.readablePath, "/files"))}">
                        <td>
                          <span class="inst-table-primary">${esc(f.title)}</span>
                          ${f.unitCode ? `<div class="inst-table-sub tabular">${esc(f.unitCode)}</div>` : ""}
                        </td>
                        <td><span class="inst-role-tag">${esc(f.fileTypeLabel)}</span></td>
                        <td class="inst-table-sub">${esc(f.course || "General Studies")}</td>
                        <td class="inst-table-sub">${f.owner ? `<span class="mmun-profile-link" data-profile-user="${esc(f.owner)}" style="cursor:pointer;">@${esc(f.owner)}</span>` : "—"}</td>
                        <td class="tabular">${Number(f.downloadsCount || 0)}</td>
                      </tr>`,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
              : `<p style="margin:0; font-size:0.86rem; color:var(--inst-muted);">No public notes tagged to ${esc(p.name)} yet.</p>`
          }
        </div>
      `);
    }

    if (aura.showArenas !== false) {
      const arenas = Array.isArray(eco.arenas) ? eco.arenas : [];
      const notices = Array.isArray(eco.announcements) ? eco.announcements : [];
      blocks.push(`
        <div class="inst-band inst-band-tint">
          <div class="inst-section-head" style="margin-bottom:10px;">
            <div>
              <div class="inst-kicker">Campus Events</div>
              <h3 class="inst-card-title" style="margin:3px 0 0;">Hosted Arenas</h3>
            </div>
            <a href="/arenas" class="inst-btn inst-btn-surface inst-btn-sm">Open Arenas</a>
          </div>
          ${
            arenas.length
              ? `
            <div class="inst-table-wrap">
              <table class="inst-table">
                <thead>
                  <tr>
                    <th>Arena</th>
                    <th>Category</th>
                    <th>Host</th>
                    <th>Location</th>
                  </tr>
                </thead>
                <tbody>
                  ${arenas
                    .map(
                      (a) => `
                      <tr>
                        <td><span class="inst-table-primary">${esc(a.title)}</span></td>
                        <td><span class="inst-role-tag">${esc(a.category)}</span></td>
                        <td class="inst-table-sub">${a.host ? `<span class="mmun-profile-link" data-profile-user="${esc(a.host)}" style="cursor:pointer;">@${esc(a.host)}</span>` : "—"}</td>
                        <td class="inst-table-sub">${esc(a.location || "—")}</td>
                      </tr>`,
                    )
                    .join("")}
                </tbody>
              </table>
            </div>`
              : `<p style="margin:0; font-size:0.86rem; color:var(--inst-muted);">No Campus Arenas hosted yet.</p>`
          }

          <div style="margin-top:26px;">
            <div class="inst-kicker" style="margin-bottom:4px;">Campus Wire</div>
            <h3 class="inst-card-title">Recent Notices</h3>
            ${
              notices.length
                ? `
              <div class="inst-table-wrap">
                <table class="inst-table">
                  <thead>
                    <tr>
                      <th>Notice</th>
                      <th>Type</th>
                      <th>Author</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${notices
                      .map(
                        (n) => `
                        <tr>
                          <td>
                            <span class="inst-table-primary">${esc(n.title)}</span>
                            <div class="inst-table-sub">${esc(n.body)}</div>
                          </td>
                          <td><span class="inst-role-tag">${esc(n.type || "Announcement")}</span></td>
                          <td class="inst-table-sub">${n.authorUsername ? `<span class="mmun-profile-link" data-profile-user="${esc(n.authorUsername)}" style="cursor:pointer;">@${esc(n.authorUsername)}</span>` : "—"}</td>
                          <td class="inst-table-sub tabular">${esc(formatDate(n.createdAt))}</td>
                        </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
                : `<p style="margin:0; font-size:0.86rem; color:var(--inst-muted);">No announcements posted yet.</p>`
            }
          </div>
        </div>
      `);
    }

    if (aura.showClubs !== false) {
      const clubs = Array.isArray(p.clubs) ? p.clubs : [];
      const traditions = Array.isArray(p.traditions) ? p.traditions : [];
      if (clubs.length || traditions.length) {
        blocks.push(`
          <div class="inst-band">
            ${
              clubs.length
                ? `
              <div class="inst-section-head" style="margin-bottom:10px;">
                <div>
                  <div class="inst-kicker">Student Organizations</div>
                  <h3 class="inst-card-title" style="margin:3px 0 0;">Clubs &amp; Societies</h3>
                </div>
                ${perms.canManage ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-open-studio-tab="campus">Edit Clubs</button>` : ""}
              </div>
              <div class="inst-table-wrap">
                <table class="inst-table">
                  <thead>
                    <tr>
                      <th>Organization</th>
                      <th>Category</th>
                      <th>Schedule</th>
                      <th>Lead</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${clubs
                      .map(
                        (c) => `
                        <tr ${c.leadUsername ? `class="is-clickable" data-profile-user="${esc(c.leadUsername)}"` : ""}>
                          <td><span class="inst-table-primary">${esc(c.name)}</span></td>
                          <td><span class="inst-role-tag">${esc(c.category || "Society")}</span></td>
                          <td class="inst-table-sub">${esc(c.schedule || "—")}</td>
                          <td class="inst-table-sub">${c.leadUsername ? `@${esc(c.leadUsername)}` : "—"}</td>
                        </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
                : ""
            }

            ${
              traditions.length
                ? `
              <div style="margin-top:26px;">
                <div class="inst-kicker" style="margin-bottom:4px;">Campus Culture</div>
                <h3 class="inst-card-title">Traditions &amp; Calendar</h3>
                <div class="inst-table-wrap">
                  <table class="inst-table">
                    <thead>
                      <tr>
                        <th>Tradition</th>
                        <th>Term</th>
                        <th>Description</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${traditions
                        .map(
                          (t) => `
                          <tr>
                            <td><span class="inst-table-primary">${esc(t.title)}</span></td>
                            <td><span class="inst-role-tag">${esc(t.term || "Annual")}</span></td>
                            <td class="inst-table-sub">${esc(t.description || "—")}</td>
                          </tr>`,
                        )
                        .join("")}
                    </tbody>
                  </table>
                </div>
              </div>`
                : ""
            }
          </div>
        `);
      }
    }

    el.innerHTML = blocks.join("");
  }

  /* ================= STUDIO DRAWER & LIVE PREVIEW (ONLY FOR AUTHORIZED PRESIDENT) ================= */
  const drawer = document.getElementById("presidentStudioDrawer");
  const backdrop = document.getElementById("studioBackdrop");

  function openStudio(tabName = "aura") {
    if (!snapshot?.permissions?.canManage || !drawer) return;
    draft = cloneObj(snapshot.profile);
    hydrateStudioControls();
    switchStudioTab(tabName);
    drawer.classList.remove("hidden");
    backdrop?.classList.remove("hidden");
  }

  function closeStudio(reset = false) {
    if (reset) {
      draft = cloneObj(snapshot.profile);
      applyAuraToDom(snapshot.profile);
    }
    drawer?.classList.add("hidden");
    backdrop?.classList.add("hidden");
  }

  function switchStudioTab(tabName) {
    document.querySelectorAll("[data-studio-tab]").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.studioTab === tabName);
    });
    document.querySelectorAll("[data-studio-pane]").forEach((pane) => {
      pane.classList.toggle("hidden", pane.dataset.studioPane !== tabName);
    });
  }

  function setVal(id, val) {
    const el = document.getElementById(id);
    if (el) el.value = val ?? "";
  }
  function setChecked(id, checked) {
    const el = document.getElementById(id);
    if (el) el.checked = Boolean(checked);
  }

  function hydrateStudioControls() {
    const p = draft;
    const aura = p.aura || {};
    renderPresetsGrid(aura.preset);
    setVal("auraPrimaryColor", aura.primaryColor || "#1E3A5F");
    setVal("auraAccentColor", aura.accentColor || "#B45309");
    setVal("auraSurfaceTone", aura.surfaceTone || "warm");
    setVal("auraHeroLayout", aura.heroLayout || "editorial-split");
    setVal("auraDisplayFont", aura.displayFont || "playfair");
    setVal("auraTextureStyle", aura.textureStyle || "glow-mesh");
    setVal("auraIntensity", aura.auraIntensity || "vibrant");
    setVal("auraHeroBadgeText", aura.heroBadgeText || "");
    setChecked("toggleShowLiveStats", aura.showLiveStats !== false);
    setChecked("toggleShowDirectory", aura.showDirectory !== false);
    setChecked("toggleShowFiles", aura.showFiles !== false);
    setChecked("toggleShowArenas", aura.showArenas !== false);
    setChecked("toggleShowClubs", aura.showClubs !== false);

    setVal("editShortName", p.shortName || "");
    setVal("editFoundedYear", p.foundedYear || "");
    setVal("editInstitutionType", p.institutionType || "");
    setVal("editCity", p.location?.city || "");
    setVal("editCounty", p.location?.county || "");
    setVal("editCampusAddress", p.location?.campusAddress || "");
    setVal("editMotto", p.motto || "");
    setVal("editTagline", p.tagline || "");
    setVal("editOverview", p.overview || "");
    setVal("editWebsite", p.website || "");
    setVal("editEmail", p.email || "");
    setVal("editPresTitle", p.presidentTitle || "Student Union President");
    setVal("editPresTerm", p.presidentTerm || "2025/2026");
    setVal("editOfficeLocation", p.officeLocation || "");
    setVal("proclamationBody", p.presidentMessage || "");

    renderStudioLists();
  }

  function renderPresetsGrid(activePreset) {
    const grid = document.getElementById("studioPresetGrid");
    if (!grid) return;
    grid.innerHTML = Object.entries(AURA_PRESETS)
      .map(
        ([key, cfg]) => `
        <button type="button" class="studio-preset-btn ${activePreset === key ? "is-active" : ""}" data-preset-key="${esc(key)}">
          <span class="studio-swatches">
            <span style="background:${esc(cfg.primaryColor)};"></span>
            <span style="background:${esc(cfg.accentColor)};"></span>
          </span>
          <span style="font-size:0.8rem; font-weight:600;">${esc(cfg.label)}</span>
        </button>`,
      )
      .join("");
  }

  function renderStudioLists() {
    const cabList = document.getElementById("studioCabinetList");
    if (cabList) {
      const items = draft.cabinet || [];
      cabList.innerHTML = items.length
        ? items
            .map(
              (c, idx) => `
              <div class="studio-list-row" style="background:var(--inst-surface);">
                <div><strong>${esc(c.roleTitle)}</strong> · ${esc(c.fullName)} ${c.username ? `(<span class="mmun-profile-link" data-profile-user="${esc(c.username)}" style="cursor:pointer;">@${esc(c.username)}</span>)` : ""}</div>
                <button type="button" class="inst-btn inst-btn-sm" data-rm-cabinet="${idx}">Remove</button>
              </div>`,
            )
            .join("")
        : `<span style="font-size:0.8rem; color:var(--inst-muted);">No cabinet members added yet.</span>`;
    }

    const facList = document.getElementById("studioFacultiesList");
    if (facList) {
      const items = draft.faculties || [];
      facList.innerHTML = items.length
        ? items
            .map(
              (f, idx) => `
              <div class="studio-list-row" style="background:var(--inst-surface);">
                <div><strong>${esc(f.name)}</strong></div>
                <button type="button" class="inst-btn inst-btn-sm" data-rm-faculty="${idx}">Remove</button>
              </div>`,
            )
            .join("")
        : `<span style="font-size:0.8rem; color:var(--inst-muted);">No faculties added yet.</span>`;
    }

    const clubList = document.getElementById("studioClubsList");
    if (clubList) {
      const items = draft.clubs || [];
      clubList.innerHTML = items.length
        ? items
            .map(
              (c, idx) => `
              <div class="studio-list-row" style="background:var(--inst-surface);">
                <div><strong>${esc(c.name)}</strong> · ${esc(c.category || "")}</div>
                <button type="button" class="inst-btn inst-btn-sm" data-rm-club="${idx}">Remove</button>
              </div>`,
            )
            .join("")
        : `<span style="font-size:0.8rem; color:var(--inst-muted);">No clubs added yet.</span>`;
    }

    const hlList = document.getElementById("studioHighlightsList");
    if (hlList) {
      const items = draft.highlights || [];
      hlList.innerHTML = items.length
        ? items
            .map(
              (h, idx) => `
              <div class="studio-list-row" style="background:var(--inst-surface);">
                <div><strong>${esc(h.label)}</strong>: ${esc(h.value)}</div>
                <button type="button" class="inst-btn inst-btn-sm" data-rm-hl="${idx}">Remove</button>
              </div>`,
            )
            .join("")
        : `<span style="font-size:0.8rem; color:var(--inst-muted);">No landmarks added yet.</span>`;
    }

    const galList = document.getElementById("studioGalleryList");
    if (galList) {
      const items = snapshot.profile.gallery || [];
      galList.innerHTML = items.length
        ? items
            .map((g) => {
              const canDelete = g.id && !String(g.id).startsWith("default-");
              return `
                <div class="studio-list-row">
                  <div style="display:flex; align-items:center; gap:8px; min-width:0;">
                    <img src="${esc(safeUrl(g.url))}" alt="" style="width:42px; height:28px; object-fit:cover;" />
                    <span style="white-space:nowrap; overflow:hidden; text-overflow:ellipsis; font-size:0.8rem;">${esc(g.caption || g.category)}</span>
                  </div>
                  ${canDelete ? `<button type="button" class="inst-btn inst-btn-surface inst-btn-sm" data-del-media="${esc(g.id)}">Delete</button>` : `<span style="font-size:0.72rem; color:var(--inst-muted);">Default</span>`}
                </div>`;
            })
            .join("")
        : "";
    }

    const pendingList = document.getElementById("pendingApplicationsList");
    if (pendingList) {
      const apps = snapshot.profile.pendingApplications || [];
      pendingList.innerHTML = apps.length
        ? apps
            .map(
              (a) => `
              <div style="background:var(--inst-surface); padding:12px;">
                <div style="font-weight:700;"><span class="mmun-profile-link" data-profile-user="${esc(a.username)}" style="cursor:pointer;">@${esc(a.username)}</span> · ${esc(a.roleClaim)}</div>
                <p style="margin:4px 0 8px; font-size:0.8rem; color:var(--inst-muted);">${esc(a.manifesto)}</p>
                <div style="display:flex; gap:6px;">
                  <button type="button" class="inst-btn inst-btn-primary inst-btn-sm" data-app-action="appoint" data-app-user="${esc(a.username)}" data-app-id="${esc(a.id)}">Approve &amp; Appoint</button>
                  <button type="button" class="inst-btn inst-btn-sm" data-app-action="reject" data-app-user="${esc(a.username)}" data-app-id="${esc(a.id)}">Decline</button>
                </div>
              </div>`,
            )
            .join("")
        : `<span style="font-size:0.8rem; color:var(--inst-muted);">No pending requests.</span>`;
    }
  }

  function syncDraftFromInputs() {
    const g = (id) => document.getElementById(id)?.value ?? "";
    const c = (id) => Boolean(document.getElementById(id)?.checked);
    draft.shortName = g("editShortName");
    draft.foundedYear = g("editFoundedYear");
    draft.institutionType = g("editInstitutionType");
    draft.location = {
      ...(draft.location || {}),
      city: g("editCity"),
      county: g("editCounty"),
      campusAddress: g("editCampusAddress"),
    };
    draft.motto = g("editMotto");
    draft.tagline = g("editTagline");
    draft.overview = g("editOverview");
    draft.website = g("editWebsite");
    draft.email = g("editEmail");
    draft.presidentTitle = g("editPresTitle");
    draft.presidentTerm = g("editPresTerm");
    draft.officeLocation = g("editOfficeLocation");

    draft.aura = {
      ...(draft.aura || {}),
      primaryColor: g("auraPrimaryColor"),
      accentColor: g("auraAccentColor"),
      surfaceTone: g("auraSurfaceTone"),
      heroLayout: g("auraHeroLayout"),
      displayFont: g("auraDisplayFont"),
      textureStyle: g("auraTextureStyle"),
      auraIntensity: g("auraIntensity"),
      heroBadgeText: g("auraHeroBadgeText"),
      showLiveStats: c("toggleShowLiveStats"),
      showDirectory: c("toggleShowDirectory"),
      showFiles: c("toggleShowFiles"),
      showArenas: c("toggleShowArenas"),
      showClubs: c("toggleShowClubs"),
    };
  }

  /* ================= EVENT BINDINGS ================= */
  function bindEvents() {
    document.getElementById("btnOpenStudio")?.addEventListener("click", () => openStudio("aura"));
    document.getElementById("btnCloseStudio")?.addEventListener("click", () => closeStudio(true));
    document.getElementById("btnResetPreview")?.addEventListener("click", () => {
      draft = cloneObj(snapshot.profile);
      hydrateStudioControls();
      applyAuraToDom(snapshot.profile);
      showToast("Preview reset to published aura.");
    });
    backdrop?.addEventListener("click", () => closeStudio(true));

    window.addEventListener("resize", () => requestAnimationFrame(updateTabGlider));
    if (document.fonts?.ready) {
      document.fonts.ready.then(() => requestAnimationFrame(updateTabGlider));
    }

    document.addEventListener("click", (e) => {
      const viewTabBtn = e.target.closest("[data-view-tab]");
      if (viewTabBtn) {
        switchViewTab(viewTabBtn.dataset.viewTab);
        return;
      }
      const openViewBtn = e.target.closest("[data-open-view]");
      if (openViewBtn) {
        switchViewTab(openViewBtn.dataset.openView);
        document.querySelector(".inst-room-bar")?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const navRow = e.target.closest("[data-nav-url]");
      if (navRow) {
        const dest = safeUrl(navRow.dataset.navUrl, "");
        if (dest) window.location.href = dest;
        return;
      }
      const directLb = e.target.closest("[data-open-lightbox-direct]");
      if (directLb) {
        openLightbox(Number(directLb.dataset.openLightboxDirect || 0));
        return;
      }

      const studioTabTrigger = e.target.closest("[data-open-studio-tab]");
      if (studioTabTrigger) {
        openStudio(studioTabTrigger.dataset.openStudioTab || "aura");
        return;
      }
      const tabBtn = e.target.closest("[data-studio-tab]");
      if (tabBtn) {
        switchStudioTab(tabBtn.dataset.studioTab);
        return;
      }
      const presetBtn = e.target.closest("[data-preset-key]");
      if (presetBtn) {
        const key = presetBtn.dataset.presetKey;
        const cfg = AURA_PRESETS[key];
        if (cfg) {
          draft.aura = {
            ...(draft.aura || {}),
            preset: key,
            primaryColor: cfg.primaryColor,
            accentColor: cfg.accentColor,
            surfaceTone: cfg.surfaceTone,
          };
          setVal("auraPrimaryColor", cfg.primaryColor);
          setVal("auraAccentColor", cfg.accentColor);
          setVal("auraSurfaceTone", cfg.surfaceTone);
          renderPresetsGrid(key);
          applyAuraToDom(draft);
        }
        return;
      }

      const galCat = e.target.closest("[data-gallery-cat]");
      if (galCat) {
        activeGalleryCat = galCat.dataset.galleryCat || "all";
        document.querySelectorAll("[data-gallery-cat]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.galleryCat === activeGalleryCat),
        );
        renderGallery(draft);
        return;
      }
      const lbCard = e.target.closest("[data-lightbox-idx]");
      if (lbCard) {
        openLightbox(Number(lbCard.dataset.lightboxIdx || 0));
        return;
      }

      const dirRoleBtn = e.target.closest("[data-dir-role]");
      if (dirRoleBtn) {
        dirState.role = dirRoleBtn.dataset.dirRole || "all";
        document.querySelectorAll("[data-dir-role]").forEach((b) =>
          b.classList.toggle("is-active", b.dataset.dirRole === dirState.role),
        );
        fetchMembersDirectory(1);
        return;
      }
      if (e.target.id === "dirPrevPage" && dirState.page > 1) {
        fetchMembersDirectory(dirState.page - 1);
        return;
      }
      if (e.target.id === "dirNextPage" && dirState.page < dirState.totalPages) {
        fetchMembersDirectory(dirState.page + 1);
        return;
      }

      const rmCab = e.target.closest("[data-rm-cabinet]");
      if (rmCab) {
        draft.cabinet.splice(Number(rmCab.dataset.rmCabinet), 1);
        renderStudioLists();
        applyAuraToDom(draft);
        return;
      }
      const rmFac = e.target.closest("[data-rm-faculty]");
      if (rmFac) {
        draft.faculties.splice(Number(rmFac.dataset.rmFaculty), 1);
        renderStudioLists();
        applyAuraToDom(draft);
        return;
      }
      const rmClub = e.target.closest("[data-rm-club]");
      if (rmClub) {
        draft.clubs.splice(Number(rmClub.dataset.rmClub), 1);
        renderStudioLists();
        applyAuraToDom(draft);
        return;
      }
      const rmHl = e.target.closest("[data-rm-hl]");
      if (rmHl) {
        draft.highlights.splice(Number(rmHl.dataset.rmHl), 1);
        renderStudioLists();
        applyAuraToDom(draft);
        return;
      }

      const delMedia = e.target.closest("[data-del-media]");
      if (delMedia) {
        handleDeleteMedia(delMedia.dataset.delMedia);
        return;
      }

      const appBtn = e.target.closest("[data-app-action]");
      if (appBtn) {
        handleAppointPresident({
          action: appBtn.dataset.appAction,
          username: appBtn.dataset.appUser,
          applicationId: appBtn.dataset.appId,
        });
        return;
      }
    });

    drawer?.addEventListener("input", (e) => {
      if (e.target.id === "auraPrimaryColor" || e.target.id === "auraAccentColor") {
        draft.aura.preset = "custom";
        renderPresetsGrid("custom");
      }
      syncDraftFromInputs();
      applyAuraToDom(draft);
    });
    drawer?.addEventListener("change", () => {
      syncDraftFromInputs();
      applyAuraToDom(draft);
    });

    document.getElementById("btnAddCabinet")?.addEventListener("click", () => {
      const fullName = document.getElementById("cabFullName")?.value.trim();
      const roleTitle = document.getElementById("cabRoleTitle")?.value.trim();
      if (!fullName || !roleTitle) {
        showToast("Enter both Full Name and Title for a cabinet officer.");
        return;
      }
      draft.cabinet = draft.cabinet || [];
      draft.cabinet.push({
        fullName,
        roleTitle,
        username: (document.getElementById("cabUsername")?.value || "").replace(/^@/, "").trim(),
        portfolio: document.getElementById("cabPortfolio")?.value.trim() || "",
      });
      ["cabFullName", "cabRoleTitle", "cabUsername", "cabPortfolio"].forEach((id) => setVal(id, ""));
      renderStudioLists();
      applyAuraToDom(draft);
    });

    document.getElementById("btnAddFaculty")?.addEventListener("click", () => {
      const name = document.getElementById("facName")?.value.trim();
      if (!name) return showToast("Enter a School or Faculty name.");
      draft.faculties = draft.faculties || [];
      draft.faculties.push({
        name,
        highlight: document.getElementById("facHighlight")?.value.trim() || "",
      });
      setVal("facName", "");
      setVal("facHighlight", "");
      renderStudioLists();
      applyAuraToDom(draft);
    });

    document.getElementById("btnAddClub")?.addEventListener("click", () => {
      const name = document.getElementById("clubName")?.value.trim();
      if (!name) return showToast("Enter a Club or Society name.");
      draft.clubs = draft.clubs || [];
      draft.clubs.push({
        name,
        category: document.getElementById("clubCategory")?.value.trim() || "Society",
        schedule: document.getElementById("clubSchedule")?.value.trim() || "",
        leadUsername: (document.getElementById("clubLead")?.value || "").replace(/^@/, "").trim(),
      });
      ["clubName", "clubCategory", "clubSchedule", "clubLead"].forEach((id) => setVal(id, ""));
      renderStudioLists();
      applyAuraToDom(draft);
    });

    document.getElementById("btnAddHighlight")?.addEventListener("click", () => {
      const label = document.getElementById("hlLabel")?.value.trim();
      const value = document.getElementById("hlValue")?.value.trim();
      if (!label || !value) return showToast("Enter Label and Landmark/Highlight title.");
      draft.highlights = draft.highlights || [];
      draft.highlights.push({
        label,
        value,
        detail: document.getElementById("hlDetail")?.value.trim() || "",
      });
      ["hlLabel", "hlValue", "hlDetail"].forEach((id) => setVal(id, ""));
      renderStudioLists();
      applyAuraToDom(draft);
    });

    document.getElementById("btnSaveStudio")?.addEventListener("click", saveStudioChanges);

    document.getElementById("mediaBrandForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const slot = document.getElementById("mediaBrandSlot")?.value || "cover";
      const file = document.getElementById("mediaBrandFile")?.files?.[0] || null;
      const imageUrl = document.getElementById("mediaBrandUrl")?.value.trim() || "";
      await uploadMedia({ slot, file, imageUrl });
    });

    document.getElementById("mediaGalleryForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const category = document.getElementById("mediaGalleryCat")?.value || "Campus";
      const caption = document.getElementById("mediaGalleryCaption")?.value.trim() || "";
      const file = document.getElementById("mediaGalleryFile")?.files?.[0] || null;
      const imageUrl = document.getElementById("mediaGalleryUrl")?.value.trim() || "";
      await uploadMedia({ slot: "gallery", category, caption, file, imageUrl });
    });

    document.getElementById("proclamationForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const message = document.getElementById("proclamationBody")?.value.trim() || "";
      const notifyCampus = Boolean(document.getElementById("proclamationNotify")?.checked);
      try {
        const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/proclaim`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ message, notifyCampus }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return showToast(data.error || "Could not issue proclamation.");
        snapshot.profile = data.profile;
        draft = cloneObj(data.profile);
        applyAuraToDom(snapshot.profile);
        showToast(
          notifyCampus
            ? `Proclamation issued & notified ${data.notified?.created || 0} campus accounts.`
            : "Official campus proclamation updated.",
        );
      } catch {
        showToast("Network error issuing proclamation.");
      }
    });

    document.getElementById("appointPresidentForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const username = (document.getElementById("appointUsernameInput")?.value || "").replace(/^@/, "").trim();
      if (!username) return;
      await handleAppointPresident({ action: "appoint", username });
    });

    document.getElementById("btnApplause")?.addEventListener("click", async () => {
      const btn = document.getElementById("btnApplause");
      const countEl = document.getElementById("applauseCountLabel");
      btn?.classList.remove("is-bursting");
      void btn?.offsetWidth;
      btn?.classList.add("is-bursting");
      try {
        const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/applause`, {
          method: "POST",
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return showToast(data.error || "Sign in to applaud this campus.");
        btn?.classList.toggle("is-active", Boolean(data.hasApplauded));
        if (countEl) countEl.textContent = String(data.applauseCount ?? 0);
      } catch {
        showToast("Could not update aura reaction.");
      }
    });

    document.getElementById("btnShareCampus")?.addEventListener("click", async () => {
      const url = `${window.location.origin}/institutions/${encodeURIComponent(snapshot.profile.slug)}`;
      const title = `${snapshot.profile.name} · MMUN Campus`;
      if (navigator.share) {
        try {
          await navigator.share({ title, text: snapshot.profile.tagline || title, url });
          return;
        } catch {}
      }
      try {
        await navigator.clipboard.writeText(url);
        showToast("Campus link copied to clipboard.");
      } catch {
        showToast(url);
      }
    });

    let searchTimer = null;
    document.getElementById("dirSearchInput")?.addEventListener("input", (e) => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        dirState.q = String(e.target.value || "").trim();
        dirState.fetchedOnce = true;
        fetchMembersDirectory(1);
      }, 240);
    });
    document.getElementById("dirCourseSelect")?.addEventListener("change", (e) => {
      dirState.course = String(e.target.value || "all");
      dirState.fetchedOnce = true;
      fetchMembersDirectory(1);
    });

    document.getElementById("lightboxClose")?.addEventListener("click", closeLightbox);
    document.getElementById("lightboxPrev")?.addEventListener("click", () => openLightbox(lightboxIndex - 1));
    document.getElementById("lightboxNext")?.addEventListener("click", () => openLightbox(lightboxIndex + 1));
    document.getElementById("galleryLightbox")?.addEventListener("click", (e) => {
      if (e.target.id === "galleryLightbox") closeLightbox();
    });

    document.addEventListener("keydown", (e) => {
      const lbOpen = !document.getElementById("galleryLightbox")?.classList.contains("hidden");
      if (lbOpen) {
        if (e.key === "Escape") closeLightbox();
        if (e.key === "ArrowLeft") openLightbox(lightboxIndex - 1);
        if (e.key === "ArrowRight") openLightbox(lightboxIndex + 1);
        return;
      }

      const activeTag = document.activeElement?.tagName || "";
      if (e.key === "/" && !/INPUT|TEXTAREA|SELECT/.test(activeTag)) {
        const searchInput = document.getElementById("dirSearchInput");
        if (searchInput && snapshot?.profile?.aura?.showDirectory !== false) {
          e.preventDefault();
          if (activeViewTab !== "directory") switchViewTab("directory");
          searchInput.focus();
        }
      }
    });
  }

  async function saveStudioChanges() {
    syncDraftFromInputs();
    const btn = document.getElementById("btnSaveStudio");
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/aura`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          shortName: draft.shortName,
          institutionType: draft.institutionType,
          foundedYear: draft.foundedYear,
          motto: draft.motto,
          tagline: draft.tagline,
          overview: draft.overview,
          website: draft.website,
          email: draft.email,
          officeLocation: draft.officeLocation,
          presidentTitle: draft.presidentTitle,
          presidentTerm: draft.presidentTerm,
          location: draft.location,
          aura: draft.aura,
          cabinet: draft.cabinet,
          faculties: draft.faculties,
          clubs: draft.clubs,
          highlights: draft.highlights,
          traditions: draft.traditions,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return showToast(data.error || "Could not save institution updates.");
      }
      snapshot.profile = data.profile;
      draft = cloneObj(data.profile);
      applyAuraToDom(snapshot.profile);
      renderStudioLists();
      showToast("Campus aura & details published!");
      closeStudio(false);
    } catch {
      showToast("Network error saving campus details.");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function uploadMedia({ slot, caption = "", category = "Campus", file = null, imageUrl = "" }) {
    if (!file && !imageUrl) {
      return showToast("Choose an image file or provide an HTTPS image URL.");
    }
    const fd = new FormData();
    fd.append("slot", slot);
    if (caption) fd.append("caption", caption);
    if (category) fd.append("category", category);
    if (file) fd.append("image", file);
    else fd.append("imageUrl", imageUrl);

    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/media`, {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) return showToast(data.error || "Upload failed.");
      snapshot.profile = data.profile;
      draft.crestUrl = data.profile.crestUrl;
      draft.coverUrl = data.profile.coverUrl;
      draft.gallery = data.profile.gallery;
      applyAuraToDom(draft);
      renderStudioLists();
      setVal("mediaBrandFile", "");
      setVal("mediaBrandUrl", "");
      setVal("mediaGalleryFile", "");
      setVal("mediaGalleryUrl", "");
      setVal("mediaGalleryCaption", "");
      showToast(slot === "gallery" ? "Photo added to campus gallery!" : `Updated campus ${slot}!`);
    } catch {
      showToast("Network error uploading media.");
    }
  }

  async function handleDeleteMedia(mediaId) {
    try {
      const res = await fetch(
        `/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/media/${encodeURIComponent(mediaId)}`,
        { method: "DELETE" },
      );
      const data = await res.json();
      if (!res.ok || !data.ok) return showToast(data.error || "Could not remove photo.");
      snapshot.profile = data.profile;
      draft.gallery = data.profile.gallery;
      renderGallery(snapshot.profile);
      renderOverview(draft);
      renderStudioLists();
      showToast("Photo removed from gallery.");
    } catch {
      showToast("Could not remove photo.");
    }
  }

  async function handleAppointPresident({ action, username, applicationId = "" }) {
    try {
      const res = await fetch(`/api/institutions/${encodeURIComponent(snapshot.profile.slug)}/appoint-president`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, username, applicationId }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) return showToast(data.error || "Action failed.");
      snapshot.profile = data.profile;
      draft.pendingApplications = data.profile.pendingApplications;
      draft.presidentUsername = data.profile.presidentUsername;
      renderStudioLists();
      applyAuraToDom(snapshot.profile);
      setVal("appointUsernameInput", "");
      showToast(
        action === "reject"
          ? "Application declined."
          : `@${data.appointed} appointed as Campus President & notified!`,
      );
    } catch {
      showToast("Network error updating presidency.");
    }
  }

  /* ================= BOOTSTRAP ================= */
  applyAuraToDom(snapshot.profile);
  renderMembersDirectory();
  switchViewTab("overview");
  bindEvents();

  if (SEED.openOfficeInitially && snapshot.permissions?.canManage) {
    openStudio("aura");
  }
})();
