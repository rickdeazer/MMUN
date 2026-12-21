(function initMMUNFilesPage() {
  const root = document.getElementById("notesHubPage");
  if (!root) return;

  const THEMES = ["colorful-light", "colorful-dark", "simple-light", "simple-dark"];
  const FILES_THEME_KEY = "mmun_files_theme";
  const MAX_FILE_BYTES = 15 * 1024 * 1024;
  const DOWNLOAD_NOTICE_KEY = "mmun_files_download_alert_seen";
  const BLOCKED_EXTENSIONS = new Set([
    "apk", "aab", "xapk", "apkm", "apks",
    "exe", "msi", "msp", "bat", "cmd", "com", "scr", "pif",
    "sh", "bash", "zsh", "ps1", "psm1", "vbs", "vbe",
    "js", "jse", "mjs", "cjs", "wsf", "wsh", "hta",
    "jar", "war", "ear", "dex", "so", "dll", "sys",
    "dmg", "pkg", "app", "deb", "rpm", "appimage", "bin", "run",
    "html", "htm", "xhtml", "svg", "svgz",
    "php", "phtml", "phar", "asp", "aspx", "jsp", "py", "rb", "pl",
    "reg", "lnk", "iso", "img",
  ]);

  const state = {
    currentUser: root.dataset.currentUser || "",
    autoIdentity: root.dataset.autoIdentity || "",
    hasCourse: root.dataset.hasCourse === "1",
    hasYear: root.dataset.hasYear === "1",
    tab: root.dataset.initialTab || "all",
    focusFileId: root.dataset.focusFile || "",
    q: "",
    time: "all",
    course: "all",
    type: "all",
    source: "all",
    sort: "newest",
    page: 1,
    hasMore: false,
    loading: false,
    files: [],
    expandedIds: new Set(),
    openCommentIds: new Set(),
    commentsByFile: new Map(), // fileId -> { loading, error, sort, items: [] }
    replyTargetByFile: new Map(), // fileId -> { commentId, rootId, author }
    editingCommentByFile: new Map(), // fileId -> commentId
    expandedReplyThreads: new Set(), // rootCommentId
    collapsedReplyThreads: new Set(), // rootCommentId
    suggestions: [],
    activeSuggestIdx: -1,
    pendingDeleteId: "",
    pendingDeleteComment: null, // { fileId, commentId, hasReplies }
    pendingDownloadFile: null,
    activePreviewFile: null,
  };

  let suggestTimer = null;
  let suggestAbort = null;
  let listAbort = null;
  let toastTimer = null;

  // Elements
  const feedEl = document.getElementById("notesFeedList");
  const sharedBannerEl = document.getElementById("sharedFileNotice");
  const loadMoreWrap = document.getElementById("loadMoreWrap");
  const loadMoreBtn = document.getElementById("loadMoreBtn");
  const tabsBar = document.getElementById("notesTabsBar");

  const searchInput = document.getElementById("notesSearchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  const suggestionsMenu = document.getElementById("notesSuggestionsMenu");
  const toggleFiltersBtn = document.getElementById("toggleFiltersBtn");
  const timeStrip = document.getElementById("notesTimeStrip");
  const filterTimeSelect = document.getElementById("filterTimeSelect");
  const filterDrawer = document.getElementById("notesFilterDrawer");
  const filterFormatSelect = document.getElementById("filterFormatSelect");
  const filterSourceSelect = document.getElementById("filterSourceSelect");
  const filterCourseSelect = document.getElementById("filterCourseSelect");
  const sortFilesSelect = document.getElementById("sortFilesSelect");

  const openUploadBtn = document.getElementById("openUploadDrawerBtn");
  const closeUploadBtn = document.getElementById("closeUploadDrawerBtn");
  const cancelComposerBtn = document.getElementById("cancelComposerBtn");
  const composerDrawer = document.getElementById("noteComposerDrawer");
  const composerForm = document.getElementById("noteComposerForm");
  const composerHeading = document.getElementById("composerHeading");
  const composerSubheading = document.getElementById("composerSubheading");
  const editingFileIdInput = document.getElementById("editingFileId");
  const fileDropGroup = document.getElementById("fileDropGroup");
  const dropZone = document.getElementById("noteDropZone");
  const fileInput = document.getElementById("noteFileInput");
  const selectedFileNameEl = document.getElementById("selectedFileName");
  const selectedFileMetaEl = document.getElementById("selectedFileMeta");
  const titleInput = document.getElementById("noteTitleInput");
  const unitInput = document.getElementById("noteUnitInput");
  const resourceTypeSelect = document.getElementById("noteResourceTypeSelect");
  const visibilitySelect = document.getElementById("noteVisibilitySelect");
  const descInput = document.getElementById("noteDescInput");
  const tagsInput = document.getElementById("noteTagsInput");
  const composerFeedback = document.getElementById("composerFeedback");
  const submitNoteBtn = document.getElementById("submitNoteBtn");

  const previewModal = document.getElementById("filePreviewModal");
  const previewTitle = document.getElementById("previewModalTitle");
  const previewSub = document.getElementById("previewModalSub");
  const previewDownloadLink = document.getElementById("previewDownloadLink");
  const previewFrame = document.getElementById("filePreviewFrame");
  const closePreviewBtn = document.getElementById("closePreviewBtn");

  const firstDownloadModal = document.getElementById("firstDownloadAlertModal");
  const firstDownloadMeta = document.getElementById("firstDownloadMeta");
  const cancelFirstDownloadBtn = document.getElementById("cancelFirstDownloadBtn");
  const proceedFirstDownloadBtn = document.getElementById("proceedFirstDownloadBtn");

  const confirmPopover = document.getElementById("deleteConfirmPopover");
  const confirmMessageEl = document.getElementById("deleteConfirmMessage");
  const cancelDeleteBtn = document.getElementById("cancelDeleteBtn");
  const confirmDeleteBtn = document.getElementById("confirmDeleteBtn");
  const toastEl = document.getElementById("notesToast");
  const themeToggleBtn = document.getElementById("themeToggleBtn");

  const defaultDropMeta = selectedFileMetaEl ? selectedFileMetaEl.textContent : "";

  function esc(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeAvatarUrl(raw) {
    const str = String(raw || "").trim();
    if (!str) return "/Assets/media/defaultProfile.png";
    if (str.startsWith("/") && !str.startsWith("//")) return str;
    if (/^https?:\/\//i.test(str)) return str;
    return "/Assets/media/defaultProfile.png";
  }

  function findBlockedExtension(fileName) {
    const parts = String(fileName || "").trim().toLowerCase().split(".").filter(Boolean);
    for (let i = 1; i < parts.length; i += 1) {
      const seg = parts[i].replace(/[^a-z0-9]/g, "");
      if (BLOCKED_EXTENSIONS.has(seg)) return seg;
    }
    return "";
  }

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    if (n < 1024) return `${n} B`;
    const kb = n / 1024;
    if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
    return `${(kb / 1024).toFixed(1)} MB`;
  }

  function shortScopeLabel(file) {
    if (file.visibility === "course_year") return "My class";
    if (file.visibility === "course") return "Course";
    return "Public";
  }

  function hasSeenDownloadNotice() {
    try {
      return localStorage.getItem(DOWNLOAD_NOTICE_KEY) === "1";
    } catch {
      return false;
    }
  }

  function markDownloadNoticeSeen() {
    try {
      localStorage.setItem(DOWNLOAD_NOTICE_KEY, "1");
    } catch {
      // Ignore storage errors
    }
  }

  function showToast(msg, isError = false) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.toggle("is-error", Boolean(isError));
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.add("hidden");
    }, 2800);
  }

  async function copyPlainText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fallback below
      }
    }
    try {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;left:-9999px;top:-9999px;opacity:0;";
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  const THEME_META = {
    "colorful-light": { label: "Colorful Light", headerColor: "#1D4ED8" },
    "colorful-dark": { label: "Colorful Dark", headerColor: "#0B1E5B" },
    "simple-light": { label: "Only Light", headerColor: "#ffffff" },
    "simple-dark": { label: "Only Dark", headerColor: "#0e0e11" },
  };

  function applyTheme(name, announce = false, persist = false) {
    const target = THEMES.includes(name) ? name : "colorful-light";
    document.documentElement.classList.remove(
      "colorful-dark",
      "colorful-light",
      "simple-dark",
      "simple-light",
      "purple-dark",
      "purple-light",
      "light-mode",
    );
    document.documentElement.classList.add(target);
    const meta = THEME_META[target] || THEME_META["colorful-light"];
    if (themeToggleBtn) {
      themeToggleBtn.title = `Theme: ${meta.label} (tap to switch)`;
      themeToggleBtn.setAttribute("aria-label", `Theme: ${meta.label}. Switch theme`);
    }
    if (typeof window.setAndroidHeaderColor === "function") {
      window.setAndroidHeaderColor(meta.headerColor);
    }
    if (persist) {
      try {
        localStorage.setItem(FILES_THEME_KEY, target);
      } catch {
        // Ignore storage failures
      }
    }
    if (announce) {
      showToast(`Theme: ${meta.label}`);
    }
  }

  function initTheme() {
    let saved = "colorful-light";
    try {
      const stored = localStorage.getItem(FILES_THEME_KEY);
      if (stored && THEMES.includes(stored)) saved = stored;
    } catch {
      // Keep default light theme
    }
    applyTheme(saved, false, false);
  }

  function sourceCrestSvg(sourceType) {
    if (sourceType === "lecturer") {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>';
    }
    if (sourceType === "official") {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/></svg>';
    }
    if (sourceType === "class_rep") {
      return '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>';
    }
    return "";
  }

  /* ====================== RENDER: DEEP THREADED COMMENTS ====================== */
  function renderSingleCommentHtml(fileId, c, isReply) {
    const editingId = state.editingCommentByFile.get(fileId) || "";
    const isEditing = editingId === c.id;
    const roleClass = `is-${esc(c.sourceType || "student")}`;
    const likesCount = Number(c.likesCount || 0);

    const roleBadgeHtml =
      c.sourceType && c.sourceType !== "student"
        ? `<span class="cmt-role-badge ${roleClass}">${sourceCrestSvg(c.sourceType)}${esc(c.sourceLabel)}</span>`
        : "";
    const uploaderBadgeHtml = c.isUploader
      ? '<span class="cmt-uploader-mark">· Author</span>'
      : "";
    const mentionHtml =
      isReply && c.replyToAuthor
        ? `<span class="cmt-mention mmun-profile-link" data-profile-user="${esc(c.replyToAuthor)}" style="cursor:pointer;">@${esc(c.replyToAuthor)}</span>`
        : "";

    const bodyBlock = isEditing
      ? `<form class="cmt-edit-form" data-cmt-edit-form="${esc(fileId)}" data-comment-id="${esc(c.id)}">
          <textarea class="cmt-edit-input" rows="2" maxlength="600" required>${esc(c.text)}</textarea>
          <div class="cmt-edit-actions">
            <button type="button" class="notes-ghost-btn notes-btn-xs" data-action="cancel-edit-comment" data-id="${esc(fileId)}">Cancel</button>
            <button type="submit" class="notes-primary-btn notes-btn-xs">Save</button>
          </div>
        </form>`
      : `<p class="note-comment-text">${mentionHtml}${esc(c.text)}</p>
        <div class="note-comment-foot">
          <button type="button" class="cmt-foot-btn ${c.isLiked ? "is-liked" : ""}" data-action="like-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}" aria-pressed="${c.isLiked ? "true" : "false"}">
            <svg viewBox="0 0 24 24" width="12" height="12" fill="${c.isLiked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
            <span>${likesCount ? likesCount : "Like"}</span>
          </button>
          <button type="button" class="cmt-foot-btn" data-action="reply-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">Reply</button>
        </div>`;

    return `<div class="note-comment-item ${roleClass} ${isReply ? "is-reply" : ""} ${c.isPinned ? "is-pinned" : ""}" data-comment-id="${esc(c.id)}">
      <img class="note-comment-avatar" src="${esc(safeAvatarUrl(c.authorAvatar))}" alt="" loading="lazy" data-profile-user="${esc(c.author)}" />
      <div class="note-comment-content">
        ${
          c.isPinned
            ? `<div class="cmt-pin-flag"><svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="M16 3H8v2l2 2v5l-3 3v2h4v4l1 1 1-1v-4h4v-2l-3-3V7l2-2V3z"/></svg>Pinned</div>`
            : ""
        }
        <div class="note-comment-head">
          <button type="button" class="note-owner-btn" data-profile-user="${esc(c.author)}">@${esc(c.author)}</button>
          ${roleBadgeHtml}
          ${uploaderBadgeHtml}
          <span class="cmt-time">· ${esc(c.timeLabel)}${c.isEdited ? " (edited)" : ""}</span>
        </div>
        ${bodyBlock}
      </div>
      <div class="cmt-more-wrap">
        <button type="button" class="cmt-more-btn" data-action="comment-more" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}" aria-label="Comment options" aria-expanded="false" title="Options">
          <svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>
          </svg>
        </button>
        <div class="cmt-more-menu hidden" role="menu">
          <button type="button" role="menuitem" data-action="reply-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">Reply</button>
          <button type="button" role="menuitem" data-action="like-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">${c.isLiked ? "Unlike" : "Like"}</button>
          <button type="button" role="menuitem" data-action="copy-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">Copy text</button>
          ${
            c.canPin
              ? `<button type="button" role="menuitem" data-action="pin-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">${c.isPinned ? "Unpin" : "Pin to top"}</button>`
              : ""
          }
          ${
            c.canEdit
              ? `<button type="button" role="menuitem" data-action="edit-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">Edit</button>`
              : ""
          }
          <button type="button" role="menuitem" data-profile-user="${esc(c.author)}">Visit blog</button>
          ${
            c.canDelete
              ? `<button type="button" role="menuitem" class="is-danger" data-action="ask-delete-comment" data-id="${esc(fileId)}" data-comment-id="${esc(c.id)}">Delete</button>`
              : ""
          }
        </div>
      </div>
    </div>`;
  }

  function renderEcosystemLoader(extraClass = "") {
    const cls = extraClass ? `loads ${extraClass}` : "loads";
    return `<div class="${cls}" role="status" aria-label="Loading"><div class="loadB"></div></div>`;
  }

  function renderCommentsHtml(fileId) {
    const bucket = state.commentsByFile.get(fileId) || { loading: false, error: "", sort: "top", items: [] };
    const sortMode = bucket.sort || "top";
    const items = Array.isArray(bucket.items) ? bucket.items : [];
    const replyTarget = state.replyTargetByFile.get(fileId) || null;

    let bodyHtml = "";
    if (bucket.loading) {
      bodyHtml = renderEcosystemLoader("notes-comments-loader");
    } else if (bucket.error) {
      bodyHtml = `<p class="note-comments-hint">${esc(bucket.error)}</p>`;
    } else if (!items.length) {
      bodyHtml = '<p class="note-comments-hint">No comments yet. Ask a question or share a quick note tip.</p>';
    } else {
      const roots = [];
      const repliesMap = new Map();
      const idsSet = new Set(items.map((it) => it.id));
      for (const it of items) {
        if (it.parentId && idsSet.has(it.parentId)) {
          if (!repliesMap.has(it.parentId)) repliesMap.set(it.parentId, []);
          repliesMap.get(it.parentId).push(it);
        } else {
          roots.push(it);
        }
      }

      roots.sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        if (sortMode === "newest") return (b.createdAtMs || 0) - (a.createdAtMs || 0);
        if (sortMode === "oldest") return (a.createdAtMs || 0) - (b.createdAtMs || 0);
        // "top": lecturer/official highlight + likes + recency
        const likeDiff = Number(b.likesCount || 0) - Number(a.likesCount || 0);
        if (likeDiff !== 0) return likeDiff;
        const rank = (s) => (s === "lecturer" ? 3 : s === "official" ? 2 : s === "class_rep" ? 1 : 0);
        const rankDiff = rank(b.sourceType) - rank(a.sourceType);
        if (rankDiff !== 0) return rankDiff;
        return (a.createdAtMs || 0) - (b.createdAtMs || 0);
      });

      bodyHtml = roots
        .map((root) => {
          const replies = (repliesMap.get(root.id) || []).slice().sort((a, b) => (a.createdAtMs || 0) - (b.createdAtMs || 0));
          const hasReplies = replies.length > 0;
          const isOpen =
            hasReplies &&
            !state.collapsedReplyThreads.has(root.id) &&
            (replies.length <= 2 || state.expandedReplyThreads.has(root.id));
          const replyWord = replies.length === 1 ? "reply" : "replies";
          return `<div class="note-thread" data-thread-root="${esc(root.id)}">
            ${renderSingleCommentHtml(fileId, root, false)}
            ${
              hasReplies
                ? `<button type="button" class="note-replies-toggle" data-action="toggle-replies" data-id="${esc(fileId)}" data-comment-id="${esc(root.id)}" aria-expanded="${isOpen ? "true" : "false"}">
                    ${isOpen ? `Hide ${replyWord}` : `View ${replies.length} ${replyWord}`}
                  </button>`
                : ""
            }
            ${
              isOpen
                ? `<div class="note-replies-wrap">${replies.map((r) => renderSingleCommentHtml(fileId, r, true)).join("")}</div>`
                : ""
            }
          </div>`;
        })
        .join("");
    }

    const replyBannerHtml = replyTarget
      ? `<div class="note-reply-banner">
          <span>Replying to <strong>@${esc(replyTarget.author)}</strong></span>
          <button type="button" class="note-reply-cancel" data-action="cancel-reply" data-id="${esc(fileId)}" aria-label="Cancel reply">✕</button>
        </div>`
      : "";

    return `<div class="note-comments">
      <div class="note-comments-bar">
        <span class="note-comments-title">${items.length === 1 ? "1 comment" : `${items.length} comments`}</span>
        <div class="note-comments-bar-right">
          ${
            items.length > 1
              ? `<div class="note-comments-sort" role="group" aria-label="Sort comments">
                  <button type="button" class="cmt-sort-btn ${sortMode === "top" ? "is-active" : ""}" data-action="sort-comments" data-id="${esc(fileId)}" data-sort="top">Top</button>
                  <button type="button" class="cmt-sort-btn ${sortMode === "newest" ? "is-active" : ""}" data-action="sort-comments" data-id="${esc(fileId)}" data-sort="newest">Newest</button>
                  <button type="button" class="cmt-sort-btn ${sortMode === "oldest" ? "is-active" : ""}" data-action="sort-comments" data-id="${esc(fileId)}" data-sort="oldest">Oldest</button>
                </div>`
              : ""
          }
          <button type="button" class="cmt-close-btn" data-action="toggle-comments" data-id="${esc(fileId)}" title="Close comments" aria-label="Close comments">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      </div>
      <div class="note-comments-list">${bodyHtml}</div>
      ${replyBannerHtml}
      <form class="note-comment-form" data-comment-form="${esc(fileId)}">
        <input type="text" class="note-comment-input" name="text" maxlength="600" placeholder="${replyTarget ? `Reply to @${esc(replyTarget.author)}...` : "Add a comment or question..."}" autocomplete="off" required />
        <button type="submit" class="notes-primary-btn notes-btn-xs">${replyTarget ? "Reply" : "Post"}</button>
      </form>
    </div>`;
  }

  /* ====================== RENDER: THIN FILE ROW ====================== */
  function renderRowHtml(file) {
    const isExpanded = state.expandedIds.has(file.id);
    const commentsOpen = state.openCommentIds.has(file.id);
    const isFocused = state.focusFileId && state.focusFileId === file.id;
    const cat = esc(file.fileCategory || "other");
    const sourceClass = `source-${esc(file.sourceType || "student")}`;
    const fullUrl = file.readableUrl || `${window.location.origin}${file.readablePath}`;
    const thanksCount = Number(file.likesCount || 0);
    const commentsCount = Number(file.commentsCount || 0);

    const tagsHtml =
      Array.isArray(file.tags) && file.tags.length
        ? `<div class="note-tags">${file.tags
            .map(
              (t) =>
                `<button type="button" class="note-tag-link" data-tag-query="${esc(t)}">#${esc(t)}</button>`,
            )
            .join("")}</div>`
        : "";

    const ownerMenuHtml = file.canManage
      ? `<div class="note-more-wrap">
          <button type="button" class="notes-icon-btn" data-action="more" data-id="${esc(file.id)}" aria-label="More options" aria-expanded="false">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true">
              <circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/>
            </svg>
          </button>
          <div class="note-more-menu hidden" role="menu">
            <button type="button" role="menuitem" data-action="edit" data-id="${esc(file.id)}">Edit details</button>
            <button type="button" role="menuitem" class="is-danger" data-action="ask-delete" data-id="${esc(file.id)}">Delete file</button>
          </div>
        </div>`
      : "";

    const detailsHtml = isExpanded
      ? `<div class="note-details">
          ${file.description ? `<p class="note-description">${esc(file.description)}</p>` : ""}
          ${tagsHtml}
          <dl class="note-specs">
            ${file.unitCode ? `<div class="note-spec"><dt>Unit code</dt><dd class="note-meta-mono">${esc(file.unitCode)}</dd></div>` : ""}
            <div class="note-spec">
              <dt>File type</dt>
              <dd>${esc(file.resourceTypeLabel || "Class notes")}</dd>
            </div>
            <div class="note-spec">
              <dt>Visible to</dt>
              <dd>${esc(file.visibilityLabel)}</dd>
            </div>
            <div class="note-spec">
              <dt>Size &amp; format</dt>
              <dd class="note-meta-mono">${esc(file.sizeLabel)} · ${esc(file.fileTypeLabel)}</dd>
            </div>
            <div class="note-spec">
              <dt>Uploaded</dt>
              <dd>${esc(file.uploadedExact || file.uploadedLabel)}</dd>
            </div>
            <div class="note-spec">
              <dt>Original file</dt>
              <dd class="note-meta-mono">${esc(file.originalFileName)}</dd>
            </div>
            <div class="note-spec">
              <dt>Activity</dt>
              <dd><span data-dl-count="${esc(file.id)}">${Number(file.downloadsCount || 0)}</span> downloads · <span data-save-count="${esc(file.id)}">${Number(file.savesCount || 0)}</span> saved</dd>
            </div>
            <div class="note-spec note-spec-full">
              <dt>Readable link</dt>
              <dd><button type="button" class="note-url-copy" data-action="copy-link" data-id="${esc(file.id)}">${esc(fullUrl)}</button></dd>
            </div>
          </dl>
          <div class="note-detail-actions">
            <a href="${esc(file.downloadPath)}" download="${esc(file.safeFileName)}" rel="noopener" class="note-action-btn is-active" data-action="download" data-id="${esc(file.id)}">
              <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>
              Download
            </a>
            ${
              file.canPreview
                ? `<button type="button" class="note-action-btn" data-action="preview" data-id="${esc(file.id)}">Preview</button>`
                : ""
            }
            <button type="button" class="note-action-btn ${file.isSaved ? "is-active" : ""}" data-action="save" data-id="${esc(file.id)}">
              ${file.isSaved ? "Saved" : "Save"}
            </button>
            <button type="button" class="note-action-btn" data-action="copy-link" data-id="${esc(file.id)}">
              Copy link
            </button>
            <button type="button" class="note-action-btn" data-action="share" data-id="${esc(file.id)}">
              Share
            </button>
            ${ownerMenuHtml}
          </div>
        </div>`
      : "";

    const commentsHtml = commentsOpen ? renderCommentsHtml(file.id) : "";

    return `<article class="note-row ${sourceClass} ${isExpanded ? "is-expanded" : ""} ${isFocused ? "is-shared-focus" : ""}" data-file-id="${esc(file.id)}">
      <div class="note-row-bar">
        <div class="note-ext-avatar cat-${cat}" title="${esc(file.fileTypeLabel)} file" aria-hidden="true">${esc(file.fileTypeLabel)}</div>

        <div class="note-row-body">
          <button type="button" class="note-title-btn" data-action="toggle" data-id="${esc(file.id)}" aria-expanded="${isExpanded ? "true" : "false"}" title="${esc(file.title)}">${esc(file.title)}</button>
          <div class="note-meta-line">
            <button type="button" class="note-owner-btn" data-profile-user="${esc(file.owner)}" title="@${esc(file.owner)}">@${esc(file.owner)}</button>
            <span class="note-role-tag">${sourceCrestSvg(file.sourceType)}${esc(file.sourceLabel)}</span>
            <button type="button" class="note-chip-btn ${file.isLiked ? "is-thanked" : ""}" data-action="like" data-id="${esc(file.id)}" aria-pressed="${file.isLiked ? "true" : "false"}">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="${file.isLiked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>
              <span>Thanks${thanksCount ? ` ${thanksCount}` : ""}</span>
            </button>
            <button type="button" class="note-chip-btn ${commentsOpen ? "is-open" : ""}" data-action="toggle-comments" data-id="${esc(file.id)}" aria-expanded="${commentsOpen ? "true" : "false"}" aria-label="Comments">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              ${commentsCount ? `<span>${commentsCount}</span>` : ""}
            </button>
            <a href="${esc(file.downloadPath)}" download="${esc(file.safeFileName)}" rel="noopener" class="note-chip-btn is-download" data-action="download" data-id="${esc(file.id)}" aria-label="Download ${esc(file.title)}" title="Download (${esc(file.sizeLabel)})">
              <svg viewBox="0 0 24 24" width="13.5" height="13.5" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>
            </a>
            <button type="button" class="note-chip-btn note-expand-chevron" data-action="toggle" data-id="${esc(file.id)}" aria-expanded="${isExpanded ? "true" : "false"}" aria-label="${isExpanded ? "Hide details" : "Show details"}" title="${isExpanded ? "Hide details" : "More details"}">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
            </button>
          </div>
        </div>
      </div>

      ${detailsHtml}
      ${commentsHtml}
    </article>`;
  }

  /* ====================== RENDER: MY UPLOADS TABLE ====================== */
  function renderManageTableHtml() {
    const rowsHtml = state.files
      .map((file) => {
        const cat = esc(file.fileCategory || "other");
        return `<tr data-file-id="${esc(file.id)}">
          <td>
            <div class="notes-table-file">
              <span class="note-ext-avatar is-mini cat-${cat}" aria-hidden="true">${esc(file.fileTypeLabel)}</span>
              <div class="notes-table-title-wrap">
                <button type="button" class="notes-table-title-btn" data-action="inspect-from-table" data-id="${esc(file.id)}" title="${esc(file.title)}">${esc(file.title)}</button>
                <span class="notes-table-sub">${esc([file.unitCode, file.originalFileName].filter(Boolean).join(" · "))}</span>
              </div>
            </div>
          </td>
          <td>${esc(shortScopeLabel(file))}</td>
          <td class="notes-table-num">${esc(file.sizeLabel)}</td>
          <td class="notes-table-num" data-dl-count="${esc(file.id)}">${Number(file.downloadsCount || 0)}</td>
          <td class="notes-table-num">${Number(file.likesCount || 0)}</td>
          <td class="notes-table-num">${Number(file.commentsCount || 0)}</td>
          <td class="notes-table-num">${esc(file.uploadedLabel)}</td>
          <td>
            <div class="notes-table-actions">
              <button type="button" class="notes-icon-btn" data-action="edit" data-id="${esc(file.id)}" title="Edit details" aria-label="Edit ${esc(file.title)}">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>
              </button>
              <button type="button" class="notes-icon-btn" data-action="copy-link" data-id="${esc(file.id)}" title="Copy readable link" aria-label="Copy link">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              </button>
              <a href="${esc(file.downloadPath)}" download="${esc(file.safeFileName)}" rel="noopener" class="notes-icon-btn" data-action="download" data-id="${esc(file.id)}" title="Download" aria-label="Download">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/><path d="M4 20h16"/></svg>
              </a>
              <button type="button" class="notes-icon-btn is-danger" data-action="ask-delete" data-id="${esc(file.id)}" title="Delete file" aria-label="Delete ${esc(file.title)}">
                <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>
              </button>
            </div>
          </td>
        </tr>`;
      })
      .join("");

    return `<div class="notes-table-wrap">
      <div class="notes-table-scroll">
        <table class="notes-manage-table" aria-label="Manage my uploaded files">
          <thead>
            <tr>
              <th>File</th>
              <th>Scope</th>
              <th>Size</th>
              <th>Downloads</th>
              <th>Thanks</th>
              <th>Comments</th>
              <th>Uploaded</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    </div>`;
  }

  function renderFeed(needsProfileCourse = false) {
    if (!feedEl) return;
    if (state.loading && state.files.length === 0) {
      feedEl.innerHTML = renderEcosystemLoader("notes-feed-loader");
      return;
    }

    if (state.files.length === 0) {
      let heading = "No notes here yet";
      let body = "Share lecture slides, handouts, or revision notes with your class.";
      if (needsProfileCourse) {
        heading = "Add your course & year";
        body = "Update your profile with your course and year of study to see private classmate notes here.";
      } else if (hasActiveFilters()) {
        heading = "No matching files";
        body = "Try another keyword, time range, course, or clear your active filters.";
      } else if (state.tab === "saved") {
        heading = "Nothing saved yet";
        body = "Expand any file row and tap Save to keep it handy for revision.";
      } else if (state.tab === "lecturers") {
        heading = "No lecturer uploads yet";
        body = "Verified lecturer and official files visible to your course will appear here.";
      } else if (state.tab === "mine") {
        heading = "You haven't shared any files yet";
        body = "Files you upload will appear in this table so you can track downloads, edit metadata, or delete them.";
      }
      feedEl.innerHTML = `<div class="notes-empty">
        <h3>${esc(heading)}</h3>
        <p>${esc(body)}</p>
        ${
          needsProfileCourse
            ? '<a href="/userProfile" class="notes-primary-btn">Update profile</a>'
            : hasActiveFilters()
              ? '<button type="button" class="notes-ghost-btn" id="resetFiltersEmptyBtn">Clear search &amp; filters</button>'
              : '<button type="button" class="notes-primary-btn" id="uploadEmptyBtn">Share notes</button>'
        }
      </div>`;
      loadMoreWrap?.classList.add("hidden");
      return;
    }

    feedEl.innerHTML =
      state.tab === "mine" ? renderManageTableHtml() : state.files.map(renderRowHtml).join("");
    loadMoreWrap?.classList.toggle("hidden", !state.hasMore);
  }

  function updateTabCounts(counts) {
    if (!counts) return;
    document.querySelectorAll("[data-count-for]").forEach((el) => {
      const key = el.getAttribute("data-count-for");
      const val = counts[key];
      el.textContent = typeof val === "number" && val > 0 ? String(val) : "";
    });
  }

  function syncActiveTabUI() {
    tabsBar?.querySelectorAll(".notes-tab").forEach((btn) => {
      const active = btn.dataset.tab === state.tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
  }

  function hasActiveFilters() {
    return Boolean(
      state.q ||
        state.time !== "all" ||
        state.course !== "all" ||
        state.type !== "all" ||
        state.source !== "all",
    );
  }

  function syncTimeFilterUI() {
    timeStrip?.querySelectorAll("[data-time-filter]").forEach((btn) => {
      const active = btn.dataset.timeFilter === state.time;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (filterTimeSelect) {
      filterTimeSelect.value = state.time;
      filterTimeSelect.classList.toggle("is-active", state.time !== "all");
    }
  }

  function syncCourseOptions(courses) {
    if (!filterCourseSelect || !Array.isArray(courses)) return;
    const current = state.course;
    const list = courses.slice();
    if (current && current !== "all" && !list.some((c) => c.toLowerCase() === current.toLowerCase())) {
      list.unshift(current);
    }
    filterCourseSelect.innerHTML =
      '<option value="all">All</option>' +
      list.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join("");
    filterCourseSelect.value = current || "all";
  }

  function syncFilterIndicator() {
    const active =
      state.type !== "all" ||
      state.source !== "all" ||
      state.course !== "all" ||
      state.sort !== "newest";
    toggleFiltersBtn?.classList.toggle("has-active", active);
  }

  /* ====================== DATA LOADING ====================== */
  async function fetchFiles(append = false) {
    if (listAbort) listAbort.abort();
    listAbort = new AbortController();

    state.loading = true;
    if (!append) {
      state.page = 1;
      state.files = [];
      renderFeed();
    }

    const params = new URLSearchParams({
      tab: state.tab,
      time: state.time,
      course: state.course,
      type: state.type,
      source: state.source,
      sort: state.sort,
      page: String(state.page),
      limit: "24",
    });
    if (state.q) params.set("q", state.q);

    try {
      const res = await fetch(`/api/files?${params.toString()}`, {
        credentials: "same-origin",
        signal: listAbort.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        throw new Error(data.error || "Could not load notes.");
      }

      const incoming = Array.isArray(data.files) ? data.files : [];
      if (append) {
        const seen = new Set(state.files.map((f) => f.id));
        incoming.forEach((f) => {
          if (!seen.has(f.id)) state.files.push(f);
        });
      } else {
        state.files = incoming;
      }
      state.hasMore = Boolean(data.hasMore);
      state.loading = false;
      updateTabCounts(data.counts);
      if (Array.isArray(data.availableCourses)) {
        syncCourseOptions(data.availableCourses);
      }
      renderFeed(Boolean(data.needsProfileCourse));
    } catch (err) {
      if (err?.name === "AbortError") return;
      state.loading = false;
      feedEl.innerHTML = `<div class="notes-empty"><h3>Something went wrong</h3><p>${esc(err.message || "Could not load files.")}</p><button type="button" class="notes-ghost-btn" id="retryLoadBtn">Try again</button></div>`;
    }
  }

  async function loadFocusedSharedFile(fileId) {
    if (!fileId) return;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`, {
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.file) {
        sharedBannerEl.classList.remove("hidden");
        sharedBannerEl.classList.add("is-error");
        sharedBannerEl.innerHTML = `<span>${esc(data.error || "This shared file is unavailable or restricted to another class.")}</span><button type="button" class="notes-ghost-btn notes-btn-xs" id="dismissSharedBtn">Dismiss</button>`;
        return;
      }

      const file = data.file;
      if (state.tab === "mine") {
        state.tab = "all";
        syncActiveTabUI();
      }
      state.focusFileId = file.id;
      state.expandedIds.add(file.id);
      const existingIdx = state.files.findIndex((f) => f.id === file.id);
      if (existingIdx >= 0) {
        state.files[existingIdx] = file;
      } else {
        state.files.unshift(file);
      }

      sharedBannerEl.classList.remove("hidden", "is-error");
      sharedBannerEl.innerHTML = `<span>Viewing: <strong>${esc(file.title)}</strong></span><button type="button" class="notes-ghost-btn notes-btn-xs" id="dismissSharedBtn">Done</button>`;
      renderFeed();

      const row = feedEl.querySelector(`[data-file-id="${CSS.escape(file.id)}"]`);
      row?.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      // Non-fatal
    }
  }

  /* ====================== COMMENTS ====================== */
  function findCommentInBucket(fileId, commentId) {
    const bucket = state.commentsByFile.get(fileId);
    if (!bucket || !Array.isArray(bucket.items)) return null;
    return bucket.items.find((c) => c.id === commentId) || null;
  }

  async function loadComments(fileId) {
    const prev = state.commentsByFile.get(fileId);
    state.commentsByFile.set(fileId, { loading: true, error: "", sort: prev?.sort || "top", items: [] });
    renderFeed();
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/comments`, {
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not load comments.");
      }
      const items = Array.isArray(data.comments) ? data.comments : [];
      state.commentsByFile.set(fileId, { loading: false, error: "", sort: prev?.sort || "top", items });
      const file = state.files.find((f) => f.id === fileId);
      if (file) file.commentsCount = items.length;
      renderFeed();
    } catch (err) {
      state.commentsByFile.set(fileId, {
        loading: false,
        error: err?.message || "Could not load comments.",
        sort: prev?.sort || "top",
        items: [],
      });
      renderFeed();
    }
  }

  function toggleComments(fileId) {
    if (state.openCommentIds.has(fileId)) {
      state.openCommentIds.delete(fileId);
      state.replyTargetByFile.delete(fileId);
      state.editingCommentByFile.delete(fileId);
      renderFeed();
      return;
    }
    state.openCommentIds.add(fileId);
    if (!state.commentsByFile.has(fileId)) {
      loadComments(fileId);
    } else {
      renderFeed();
    }
  }

  async function submitComment(fileId, formEl) {
    const input = formEl.querySelector(".note-comment-input");
    const btn = formEl.querySelector("button[type='submit']");
    const text = String(input?.value || "").trim();
    if (!text) return;
    const replyTarget = state.replyTargetByFile.get(fileId) || null;
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(fileId)}/comments`, {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          parentId: replyTarget ? replyTarget.commentId : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.comment) {
        throw new Error(data.error || "Could not post comment.");
      }
      const bucket = state.commentsByFile.get(fileId) || { loading: false, error: "", sort: "top", items: [] };
      bucket.items.push(data.comment);
      state.commentsByFile.set(fileId, bucket);
      if (data.comment.parentId) {
        state.expandedReplyThreads.add(data.comment.parentId);
        state.collapsedReplyThreads.delete(data.comment.parentId);
      }
      state.replyTargetByFile.delete(fileId);
      const file = state.files.find((f) => f.id === fileId);
      if (file) file.commentsCount = Number(data.commentsCount ?? bucket.items.length);
      renderFeed();
      const nextInput = feedEl.querySelector(`[data-comment-form="${CSS.escape(fileId)}"] .note-comment-input`);
      nextInput?.focus();
    } catch (err) {
      showToast(err?.message || "Failed to post comment.", true);
      if (btn) btn.disabled = false;
    }
  }

  async function saveEditedComment(fileId, commentId, formEl) {
    const textarea = formEl.querySelector(".cmt-edit-input");
    const btn = formEl.querySelector("button[type='submit']");
    const text = String(textarea?.value || "").trim();
    if (!text) return;
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(
        `/api/files/${encodeURIComponent(fileId)}/comments/${encodeURIComponent(commentId)}`,
        {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.comment) {
        throw new Error(data.error || "Could not update comment.");
      }
      const bucket = state.commentsByFile.get(fileId);
      if (bucket) {
        const idx = bucket.items.findIndex((c) => c.id === commentId);
        if (idx >= 0) bucket.items[idx] = data.comment;
      }
      state.editingCommentByFile.delete(fileId);
      renderFeed();
      showToast("Comment updated.");
    } catch (err) {
      showToast(err?.message || "Update failed.", true);
      if (btn) btn.disabled = false;
    }
  }

  async function toggleLikeComment(fileId, commentId) {
    try {
      const res = await fetch(
        `/api/files/${encodeURIComponent(fileId)}/comments/${encodeURIComponent(commentId)}/like`,
        { method: "POST", credentials: "same-origin" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "Failed");
      const target = findCommentInBucket(fileId, commentId);
      if (target) {
        target.isLiked = Boolean(data.isLiked);
        target.likesCount = Number(data.likesCount || 0);
      }
      renderFeed();
    } catch {
      showToast("Could not update like.", true);
    }
  }

  async function togglePinComment(fileId, commentId) {
    try {
      const res = await fetch(
        `/api/files/${encodeURIComponent(fileId)}/comments/${encodeURIComponent(commentId)}/pin`,
        { method: "POST", credentials: "same-origin" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "Could not pin comment.");
      const bucket = state.commentsByFile.get(fileId);
      if (bucket) {
        bucket.items.forEach((c) => {
          c.isPinned = c.id === commentId ? Boolean(data.isPinned) : false;
        });
      }
      renderFeed();
      showToast(data.isPinned ? "Comment pinned to top." : "Comment unpinned.");
    } catch (err) {
      showToast(err?.message || "Pin action failed.", true);
    }
  }

  async function deleteComment(fileId, commentId) {
    try {
      const res = await fetch(
        `/api/files/${encodeURIComponent(fileId)}/comments/${encodeURIComponent(commentId)}`,
        { method: "DELETE", credentials: "same-origin" },
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not delete comment.");
      }
      const bucket = state.commentsByFile.get(fileId);
      if (bucket) {
        bucket.items = bucket.items.filter((c) => c.id !== commentId && c.parentId !== commentId);
      }
      if (state.replyTargetByFile.get(fileId)?.commentId === commentId) {
        state.replyTargetByFile.delete(fileId);
      }
      if (state.editingCommentByFile.get(fileId) === commentId) {
        state.editingCommentByFile.delete(fileId);
      }
      const file = state.files.find((f) => f.id === fileId);
      if (file) file.commentsCount = Number(data.commentsCount ?? (bucket ? bucket.items.length : 0));
      renderFeed();
      showToast("Comment deleted.");
    } catch (err) {
      showToast(err?.message || "Delete failed.", true);
    }
  }

  /* ====================== PREDICTIVE SEARCH ====================== */
  function hideSuggestions() {
    suggestionsMenu?.classList.add("hidden");
    searchInput?.setAttribute("aria-expanded", "false");
    state.activeSuggestIdx = -1;
  }

  function renderSuggestions() {
    if (!suggestionsMenu) return;
    if (!state.suggestions.length) {
      hideSuggestions();
      return;
    }
    suggestionsMenu.innerHTML = state.suggestions
      .map((item, idx) => {
        const active = idx === state.activeSuggestIdx ? "is-highlighted" : "";
        return `<button type="button" role="option" class="notes-suggest-item ${active}" data-suggest-idx="${idx}">
          <span class="notes-suggest-main">
            <span class="notes-suggest-label">${esc(item.label)}</span>
            <span class="notes-suggest-meta">${esc(item.meta || "")}</span>
          </span>
          <span class="notes-suggest-kind">${esc(item.kind || "")}</span>
        </button>`;
      })
      .join("");
    suggestionsMenu.classList.remove("hidden");
    searchInput?.setAttribute("aria-expanded", "true");
  }

  async function requestSuggestions(term) {
    if (suggestAbort) suggestAbort.abort();
    suggestAbort = new AbortController();
    try {
      const res = await fetch(`/api/files/suggest?q=${encodeURIComponent(term)}`, {
        credentials: "same-origin",
        signal: suggestAbort.signal,
      });
      if (!res.ok) return;
      const data = await res.json();
      state.suggestions = Array.isArray(data.suggestions) ? data.suggestions : [];
      state.activeSuggestIdx = -1;
      renderSuggestions();
    } catch {
      // Ignore abort
    }
  }

  function applySuggestion(item) {
    if (!item) return;
    hideSuggestions();
    if (item.kind === "file" && item.id) {
      loadFocusedSharedFile(item.id);
      return;
    }
    searchInput.value = item.value;
    state.q = item.value.trim();
    clearSearchBtn.classList.toggle("hidden", !state.q);
    fetchFiles(false);
  }

  /* ====================== COMPOSER (SHARE + EDIT) ====================== */
  function setComposerError(msg) {
    if (!msg) {
      composerFeedback.textContent = "";
      composerFeedback.classList.add("hidden");
      return;
    }
    composerFeedback.textContent = msg;
    composerFeedback.classList.remove("hidden");
  }

  function restoreDefaultSubheading() {
    if (state.autoIdentity) {
      composerSubheading.innerHTML = `Using your profile: <strong>${esc(state.autoIdentity)}</strong>`;
    } else {
      composerSubheading.innerHTML =
        'Add your course &amp; year in your <a href="/userProfile" class="notes-inline-link">profile</a> before sharing course notes.';
    }
  }

  function openUploadComposer() {
    editingFileIdInput.value = "";
    composerForm.reset();
    fileDropGroup.classList.remove("hidden");
    selectedFileNameEl.textContent = "Choose a document or drop it here";
    selectedFileMetaEl.textContent = defaultDropMeta;
    if (resourceTypeSelect) resourceTypeSelect.value = "class_notes";
    visibilitySelect.value = state.hasCourse && state.hasYear ? "course_year" : "course";
    composerHeading.textContent = "Share notes";
    restoreDefaultSubheading();
    submitNoteBtn.textContent = "Share notes";
    setComposerError("");
    composerDrawer.classList.remove("hidden");
    openUploadBtn.setAttribute("aria-expanded", "true");
    composerDrawer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function openEditComposer(file) {
    editingFileIdInput.value = file.id;
    fileDropGroup.classList.add("hidden");
    titleInput.value = file.title || "";
    unitInput.value = file.unitCode || "";
    if (resourceTypeSelect) resourceTypeSelect.value = file.resourceType || "class_notes";
    visibilitySelect.value = file.visibility || "course_year";
    descInput.value = file.description || "";
    tagsInput.value = Array.isArray(file.tags) ? file.tags.join(", ") : "";
    composerHeading.textContent = "Edit note details";
    composerSubheading.textContent = `Updating "${file.originalFileName}"`;
    submitNoteBtn.textContent = "Save changes";
    setComposerError("");
    composerDrawer.classList.remove("hidden");
    openUploadBtn.setAttribute("aria-expanded", "true");
    composerDrawer.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function closeComposer() {
    composerDrawer.classList.add("hidden");
    openUploadBtn.setAttribute("aria-expanded", "false");
    setComposerError("");
  }

  function handleSelectedFile(fileObj) {
    if (!fileObj) return;
    const blocked = findBlockedExtension(fileObj.name);
    if (blocked) {
      fileInput.value = "";
      selectedFileNameEl.textContent = "Choose a document or drop it here";
      selectedFileMetaEl.textContent = defaultDropMeta;
      setComposerError(`.${blocked.toUpperCase()} files are blocked for safety. Choose a study document instead.`);
      return;
    }
    if (fileObj.size > MAX_FILE_BYTES) {
      fileInput.value = "";
      selectedFileNameEl.textContent = "Choose a document or drop it here";
      selectedFileMetaEl.textContent = defaultDropMeta;
      setComposerError("File is too large. Maximum allowed size is 15 MB.");
      return;
    }
    selectedFileNameEl.textContent = fileObj.name;
    selectedFileMetaEl.textContent = `${formatBytes(fileObj.size)} · Ready to share`;
    if (!titleInput.value.trim()) {
      titleInput.value = fileObj.name
        .replace(/\.[^.]+$/, "")
        .replace(/[_-]+/g, " ")
        .trim()
        .slice(0, 140);
    }
    setComposerError("");
  }

  async function handleComposerSubmit(e) {
    e.preventDefault();
    setComposerError("");

    const editId = editingFileIdInput.value.trim();
    const title = titleInput.value.trim();
    const visibility = visibilitySelect.value;

    if (!title) {
      setComposerError("Please enter a title for these notes.");
      titleInput.focus();
      return;
    }
    if (!editId && !state.hasCourse) {
      setComposerError("Add your course in your profile first so we can attach it automatically.");
      return;
    }
    if (!editId && visibility === "course_year" && !state.hasYear) {
      setComposerError("Add your year of study in your profile, or choose Entire course visibility.");
      return;
    }

    submitNoteBtn.disabled = true;

    try {
      if (editId) {
        const res = await fetch(`/api/files/${encodeURIComponent(editId)}`, {
          method: "PATCH",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            unitCode: unitInput.value.trim(),
            resourceType: resourceTypeSelect ? resourceTypeSelect.value : "class_notes",
            visibility,
            description: descInput.value.trim(),
            tags: tagsInput.value.trim(),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Could not save changes.");
        }
        const idx = state.files.findIndex((f) => f.id === editId);
        if (idx >= 0) state.files[idx] = data.file;
        state.expandedIds.add(editId);
        closeComposer();
        renderFeed();
        showToast("Note details updated.");
        return;
      }

      const fileObj = fileInput.files && fileInput.files[0];
      if (!fileObj) {
        setComposerError("Please select a document file to share.");
        submitNoteBtn.disabled = false;
        return;
      }
      const blocked = findBlockedExtension(fileObj.name);
      if (blocked) {
        setComposerError(`.${blocked.toUpperCase()} files are blocked for security reasons.`);
        submitNoteBtn.disabled = false;
        return;
      }
      if (fileObj.size > MAX_FILE_BYTES) {
        setComposerError("File exceeds the 15 MB upload limit.");
        submitNoteBtn.disabled = false;
        return;
      }

      const fd = new FormData();
      fd.append("file", fileObj);
      fd.append("title", title);
      fd.append("unitCode", unitInput.value.trim());
      fd.append("resourceType", resourceTypeSelect ? resourceTypeSelect.value : "class_notes");
      fd.append("visibility", visibility);
      fd.append("description", descInput.value.trim());
      fd.append("tags", tagsInput.value.trim());

      let data;
      if (typeof window.uploadWithProgress === "function") {
        const result = await window.uploadWithProgress({
          url: "/api/files",
          method: "POST",
          body: fd,
          label: "Sharing notes...",
          processingLabel: "Saving readable link...",
        });
        data = result.data;
      } else {
        const res = await fetch("/api/files", {
          method: "POST",
          credentials: "same-origin",
          body: fd,
        });
        data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          throw new Error(data.error || "Upload failed.");
        }
      }

      if (data?.file) {
        state.focusFileId = data.file.id;
        closeComposer();
        await fetchFiles(false);
        showToast("Notes shared! Readable link is ready.");
      }
    } catch (err) {
      setComposerError(err?.message || "Could not finish request.");
    } finally {
      submitNoteBtn.disabled = false;
    }
  }

  /* ====================== ACTIONS ====================== */
  function closeAllMenus() {
    document.querySelectorAll(".note-more-menu:not(.hidden), .cmt-more-menu:not(.hidden)").forEach((m) =>
      m.classList.add("hidden"),
    );
    document
      .querySelectorAll('[data-action="more"][aria-expanded="true"], [data-action="comment-more"][aria-expanded="true"]')
      .forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  function closeDeletePopover() {
    state.pendingDeleteId = "";
    state.pendingDeleteComment = null;
    confirmPopover?.classList.add("hidden");
  }

  function positionPopoverNear(anchorEl) {
    confirmPopover.classList.remove("hidden");
    const rect = anchorEl.getBoundingClientRect();
    const popW = 228;
    const popH = 88;
    const margin = 10;
    let left = rect.right - popW;
    if (left < margin) left = margin;
    if (left + popW > window.innerWidth - margin) left = window.innerWidth - popW - margin;
    let top = rect.top - popH - 8;
    if (top < margin) top = rect.bottom + 8;
    confirmPopover.style.left = `${Math.round(left)}px`;
    confirmPopover.style.top = `${Math.round(top)}px`;
  }

  function openDeletePopover(fileId, anchorEl) {
    state.pendingDeleteComment = null;
    state.pendingDeleteId = fileId;
    if (confirmMessageEl) confirmMessageEl.textContent = "Delete this file permanently?";
    closeAllMenus();
    positionPopoverNear(anchorEl);
  }

  function openCommentDeletePopover(fileId, commentId, hasReplies, anchorEl) {
    state.pendingDeleteId = "";
    state.pendingDeleteComment = { fileId, commentId, hasReplies };
    if (confirmMessageEl) {
      confirmMessageEl.textContent = hasReplies
        ? "Delete this comment and its replies?"
        : "Delete this comment?";
    }
    closeAllMenus();
    positionPopoverNear(anchorEl);
  }

  async function confirmDelete() {
    if (state.pendingDeleteComment) {
      const { fileId, commentId } = state.pendingDeleteComment;
      confirmDeleteBtn.disabled = true;
      try {
        closeDeletePopover();
        await deleteComment(fileId, commentId);
      } finally {
        confirmDeleteBtn.disabled = false;
      }
      return;
    }

    const id = state.pendingDeleteId;
    if (!id) return;
    confirmDeleteBtn.disabled = true;
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Could not delete file.");
      }
      state.files = state.files.filter((f) => f.id !== id);
      state.expandedIds.delete(id);
      state.openCommentIds.delete(id);
      state.commentsByFile.delete(id);
      closeDeletePopover();
      renderFeed();
      showToast("File deleted.");
      fetchFiles(false);
    } catch (err) {
      showToast(err?.message || "Delete failed.", true);
    } finally {
      confirmDeleteBtn.disabled = false;
    }
  }

  function openPreview(file) {
    if (!file.canPreview || !file.previewPath) return;
    state.activePreviewFile = file;
    previewTitle.textContent = file.title;
    previewSub.textContent = `${file.fileTypeLabel} · ${file.sizeLabel} · @${file.owner}`;
    previewDownloadLink.href = file.downloadPath;
    previewDownloadLink.setAttribute("download", file.safeFileName || "document");
    previewFrame.src = file.previewPath;
    previewModal.classList.remove("hidden");
  }

  function closePreview() {
    state.activePreviewFile = null;
    previewModal.classList.add("hidden");
    previewFrame.src = "about:blank";
  }

  function openFirstDownloadAlert(file) {
    state.pendingDownloadFile = file;
    if (firstDownloadMeta) {
      firstDownloadMeta.textContent = `${file.safeFileName} · ${file.sizeLabel} · ${file.sourceLabel} (@${file.owner})`;
    }
    firstDownloadModal?.classList.remove("hidden");
  }

  function closeFirstDownloadAlert() {
    state.pendingDownloadFile = null;
    firstDownloadModal?.classList.add("hidden");
  }

  function executeSafeDownload(file, programmatic = false, event = null) {
    const absUrl = `${window.location.origin}${file.downloadPath}`;
    file.downloadsCount = Number(file.downloadsCount || 0) + 1;
    document.querySelectorAll(`[data-dl-count="${CSS.escape(file.id)}"]`).forEach((el) => {
      el.textContent = String(file.downloadsCount);
    });

    if (window.AndroidInterface && typeof window.AndroidInterface.downloadFile === "function") {
      if (event) event.preventDefault();
      window.AndroidInterface.downloadFile(absUrl, file.safeFileName, file.mimeType);
      showToast(`Downloading ${file.safeFileName}...`);
      return;
    }
    if (programmatic) {
      const a = document.createElement("a");
      a.href = file.downloadPath;
      a.setAttribute("download", file.safeFileName || "document");
      a.rel = "noopener";
      a.style.display = "none";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
    showToast(`Downloading ${file.safeFileName}...`);
  }

  function triggerSafeDownload(file, event) {
    if (!hasSeenDownloadNotice() && firstDownloadModal) {
      if (event) event.preventDefault();
      openFirstDownloadAlert(file);
      return;
    }
    executeSafeDownload(file, false, event);
  }

  async function toggleSave(file) {
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(file.id)}/save`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "Failed");
      file.isSaved = Boolean(data.isSaved);
      file.savesCount = Number(data.savesCount || 0);
      if (state.tab === "saved" && !file.isSaved) {
        state.files = state.files.filter((f) => f.id !== file.id);
      }
      renderFeed();
      showToast(file.isSaved ? "Saved to your revision list." : "Removed from saved.");
    } catch {
      showToast("Could not update saved list.", true);
    }
  }

  async function toggleLike(file) {
    try {
      const res = await fetch(`/api/files/${encodeURIComponent(file.id)}/like`, {
        method: "POST",
        credentials: "same-origin",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || "Failed");
      file.isLiked = Boolean(data.isLiked);
      file.likesCount = Number(data.likesCount || 0);
      renderFeed();
    } catch {
      showToast("Could not send thanks.", true);
    }
  }

  async function shareFile(file, btnEl) {
    if (window.MMUNShare && typeof window.MMUNShare.shareItem === "function") {
      await window.MMUNShare.shareItem({
        type: "file",
        id: file.id,
        title: file.title,
        text: `Download ${file.title} (${file.fileTypeLabel}) on MMUN Files`,
        triggerEl: btnEl,
      });
      return;
    }
    const url = file.readableUrl || `${window.location.origin}${file.readablePath}`;
    const ok = await copyPlainText(url);
    showToast(ok ? "Readable link copied!" : url);
  }

  /* ====================== EVENT BINDINGS ====================== */
  tabsBar?.addEventListener("click", (e) => {
    const btn = e.target.closest(".notes-tab");
    if (!btn || !btn.dataset.tab || btn.dataset.tab === state.tab) return;
    state.tab = btn.dataset.tab;
    state.focusFileId = "";
    closeAllMenus();
    closeDeletePopover();
    syncActiveTabUI();
    fetchFiles(false);
  });

  searchInput?.addEventListener("input", () => {
    const val = searchInput.value;
    clearSearchBtn.classList.toggle("hidden", !val.trim());
    clearTimeout(suggestTimer);
    suggestTimer = setTimeout(() => {
      requestSuggestions(val.trim());
    }, 170);
  });

  searchInput?.addEventListener("focus", () => {
    requestSuggestions(searchInput.value.trim());
  });

  searchInput?.addEventListener("keydown", (e) => {
    const open = !suggestionsMenu.classList.contains("hidden") && state.suggestions.length > 0;
    if (e.key === "ArrowDown" && open) {
      e.preventDefault();
      state.activeSuggestIdx = (state.activeSuggestIdx + 1) % state.suggestions.length;
      renderSuggestions();
    } else if (e.key === "ArrowUp" && open) {
      e.preventDefault();
      state.activeSuggestIdx =
        state.activeSuggestIdx <= 0 ? state.suggestions.length - 1 : state.activeSuggestIdx - 1;
      renderSuggestions();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (open && state.activeSuggestIdx >= 0) {
        applySuggestion(state.suggestions[state.activeSuggestIdx]);
      } else {
        hideSuggestions();
        state.q = searchInput.value.trim();
        fetchFiles(false);
      }
    } else if (e.key === "Escape") {
      hideSuggestions();
    }
  });

  suggestionsMenu?.addEventListener("mousedown", (e) => {
    const btn = e.target.closest("[data-suggest-idx]");
    if (!btn) return;
    e.preventDefault();
    applySuggestion(state.suggestions[Number(btn.dataset.suggestIdx)]);
  });

  clearSearchBtn?.addEventListener("click", () => {
    searchInput.value = "";
    state.q = "";
    clearSearchBtn.classList.add("hidden");
    hideSuggestions();
    fetchFiles(false);
  });

  timeStrip?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-time-filter]");
    if (!btn) return;
    const picked = btn.dataset.timeFilter || "all";
    state.time = state.time === picked ? "all" : picked;
    syncTimeFilterUI();
    fetchFiles(false);
  });

  filterTimeSelect?.addEventListener("change", () => {
    state.time = filterTimeSelect.value || "all";
    syncTimeFilterUI();
    fetchFiles(false);
  });

  toggleFiltersBtn?.addEventListener("click", () => {
    const hidden = filterDrawer.classList.toggle("hidden");
    toggleFiltersBtn.setAttribute("aria-expanded", hidden ? "false" : "true");
  });

  filterFormatSelect?.addEventListener("change", () => {
    state.type = filterFormatSelect.value;
    syncFilterIndicator();
    fetchFiles(false);
  });

  filterSourceSelect?.addEventListener("change", () => {
    state.source = filterSourceSelect.value;
    syncFilterIndicator();
    fetchFiles(false);
  });

  filterCourseSelect?.addEventListener("change", () => {
    state.course = filterCourseSelect.value || "all";
    syncFilterIndicator();
    fetchFiles(false);
  });

  sortFilesSelect?.addEventListener("change", () => {
    state.sort = sortFilesSelect.value;
    syncFilterIndicator();
    fetchFiles(false);
  });

  openUploadBtn?.addEventListener("click", () => {
    if (composerDrawer.classList.contains("hidden") || editingFileIdInput.value) {
      openUploadComposer();
    } else {
      closeComposer();
    }
  });
  closeUploadBtn?.addEventListener("click", closeComposer);
  cancelComposerBtn?.addEventListener("click", closeComposer);
  composerForm?.addEventListener("submit", handleComposerSubmit);

  fileInput?.addEventListener("change", () => {
    if (fileInput.files && fileInput.files[0]) {
      handleSelectedFile(fileInput.files[0]);
    }
  });

  if (dropZone) {
    ["dragenter", "dragover"].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      dropZone.addEventListener(evt, (e) => {
        e.preventDefault();
        dropZone.classList.remove("is-dragover");
      });
    });
    dropZone.addEventListener("drop", (e) => {
      const dropped = e.dataTransfer?.files?.[0];
      if (dropped) {
        try {
          const dt = new DataTransfer();
          dt.items.add(dropped);
          fileInput.files = dt.files;
        } catch {
          // Ignore on restricted WebViews
        }
        handleSelectedFile(dropped);
      }
    });
  }

  feedEl?.addEventListener("submit", (e) => {
    const editForm = e.target.closest("[data-cmt-edit-form]");
    if (editForm) {
      e.preventDefault();
      const fileId = editForm.getAttribute("data-cmt-edit-form");
      const commentId = editForm.getAttribute("data-comment-id");
      if (fileId && commentId) saveEditedComment(fileId, commentId, editForm);
      return;
    }
    const form = e.target.closest("[data-comment-form]");
    if (!form) return;
    e.preventDefault();
    const fileId = form.getAttribute("data-comment-form");
    if (fileId) submitComment(fileId, form);
  });

  feedEl?.addEventListener("click", async (e) => {
    if (e.target.id === "uploadEmptyBtn") {
      openUploadComposer();
      return;
    }
    if (e.target.id === "retryLoadBtn") {
      fetchFiles(false);
      return;
    }
    if (e.target.id === "resetFiltersEmptyBtn") {
      searchInput.value = "";
      state.q = "";
      state.time = "all";
      state.course = "all";
      state.type = "all";
      state.source = "all";
      state.sort = "newest";
      if (filterFormatSelect) filterFormatSelect.value = "all";
      if (filterSourceSelect) filterSourceSelect.value = "all";
      if (filterCourseSelect) filterCourseSelect.value = "all";
      if (sortFilesSelect) sortFilesSelect.value = "newest";
      clearSearchBtn.classList.add("hidden");
      syncTimeFilterUI();
      syncFilterIndicator();
      fetchFiles(false);
      return;
    }

    const tagBtn = e.target.closest("[data-tag-query]");
    if (tagBtn) {
      const term = tagBtn.dataset.tagQuery || "";
      searchInput.value = term;
      state.q = term;
      clearSearchBtn.classList.toggle("hidden", !term);
      fetchFiles(false);
      return;
    }

    const actionEl = e.target.closest("[data-action]");
    if (!actionEl) return;
    const action = actionEl.dataset.action;
    const id = actionEl.dataset.id;

    const commentId = actionEl.dataset.commentId;
    if (action === "comment-more") {
      e.stopPropagation();
      const wrap = actionEl.closest(".cmt-more-wrap");
      const menu = wrap?.querySelector(".cmt-more-menu");
      const wasHidden = menu?.classList.contains("hidden");
      closeAllMenus();
      if (menu && wasHidden) {
        menu.classList.remove("hidden");
        actionEl.setAttribute("aria-expanded", "true");
      }
      return;
    }
    if (action === "reply-comment" && id && commentId) {
      closeAllMenus();
      const target = findCommentInBucket(id, commentId);
      if (target) {
        state.replyTargetByFile.set(id, {
          commentId: target.id,
          rootId: target.parentId || target.id,
          author: target.author,
        });
        state.editingCommentByFile.delete(id);
        renderFeed();
        const input = feedEl.querySelector(`[data-comment-form="${CSS.escape(id)}"] .note-comment-input`);
        input?.focus();
      }
      return;
    }
    if (action === "cancel-reply" && id) {
      state.replyTargetByFile.delete(id);
      renderFeed();
      return;
    }
    if (action === "like-comment" && id && commentId) {
      closeAllMenus();
      toggleLikeComment(id, commentId);
      return;
    }
    if (action === "pin-comment" && id && commentId) {
      closeAllMenus();
      togglePinComment(id, commentId);
      return;
    }
    if (action === "copy-comment" && id && commentId) {
      closeAllMenus();
      const target = findCommentInBucket(id, commentId);
      if (target?.text) {
        const ok = await copyPlainText(target.text);
        showToast(ok ? "Comment copied." : target.text);
      }
      return;
    }
    if (action === "edit-comment" && id && commentId) {
      closeAllMenus();
      state.editingCommentByFile.set(id, commentId);
      renderFeed();
      const ta = feedEl.querySelector(`[data-cmt-edit-form="${CSS.escape(id)}"] .cmt-edit-input`);
      if (ta) {
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
      }
      return;
    }
    if (action === "cancel-edit-comment" && id) {
      state.editingCommentByFile.delete(id);
      renderFeed();
      return;
    }
    if (action === "toggle-replies" && id && commentId) {
      const bucket = state.commentsByFile.get(id);
      const count = (bucket?.items || []).filter((c) => c.parentId === commentId).length;
      const currentlyOpen =
        !state.collapsedReplyThreads.has(commentId) &&
        (count <= 2 || state.expandedReplyThreads.has(commentId));
      if (currentlyOpen) {
        state.collapsedReplyThreads.add(commentId);
        state.expandedReplyThreads.delete(commentId);
      } else {
        state.collapsedReplyThreads.delete(commentId);
        state.expandedReplyThreads.add(commentId);
      }
      renderFeed();
      return;
    }
    if (action === "sort-comments" && id) {
      const sortMode = actionEl.dataset.sort || "top";
      const bucket = state.commentsByFile.get(id);
      if (bucket) {
        bucket.sort = sortMode;
        renderFeed();
      }
      return;
    }
    if (action === "ask-delete-comment" && id && commentId) {
      e.stopPropagation();
      const bucket = state.commentsByFile.get(id);
      const hasReplies = (bucket?.items || []).some((c) => c.parentId === commentId);
      openCommentDeletePopover(id, commentId, hasReplies, actionEl);
      return;
    }
    if (action === "delete-comment" && id && commentId) {
      deleteComment(id, commentId);
      return;
    }

    const file = state.files.find((f) => f.id === id);
    if (!file) return;

    if (action === "toggle") {
      closeAllMenus();
      if (state.expandedIds.has(id)) state.expandedIds.delete(id);
      else state.expandedIds.add(id);
      renderFeed();
    } else if (action === "toggle-comments") {
      closeAllMenus();
      toggleComments(id);
    } else if (action === "inspect-from-table") {
      state.tab = "all";
      state.focusFileId = file.id;
      state.expandedIds.add(file.id);
      syncActiveTabUI();
      await fetchFiles(false);
      await loadFocusedSharedFile(file.id);
    } else if (action === "download") {
      triggerSafeDownload(file, e);
    } else if (action === "preview") {
      openPreview(file);
    } else if (action === "save") {
      toggleSave(file);
    } else if (action === "like") {
      toggleLike(file);
    } else if (action === "share") {
      shareFile(file, actionEl);
    } else if (action === "copy-link") {
      closeAllMenus();
      const url = file.readableUrl || `${window.location.origin}${file.readablePath}`;
      const ok = await copyPlainText(url);
      showToast(ok ? `Copied ${file.readablePath}` : url);
    } else if (action === "more") {
      e.stopPropagation();
      const wrap = actionEl.closest(".note-more-wrap");
      const menu = wrap?.querySelector(".note-more-menu");
      const wasHidden = menu?.classList.contains("hidden");
      closeAllMenus();
      if (menu && wasHidden) {
        menu.classList.remove("hidden");
        actionEl.setAttribute("aria-expanded", "true");
      }
    } else if (action === "edit") {
      closeAllMenus();
      openEditComposer(file);
    } else if (action === "ask-delete") {
      e.stopPropagation();
      openDeletePopover(id, actionEl);
    }
  });

  sharedBannerEl?.addEventListener("click", (e) => {
    if (e.target.id === "dismissSharedBtn") {
      sharedBannerEl.classList.add("hidden");
      state.focusFileId = "";
      if (window.location.pathname !== "/files") {
        window.history.replaceState({}, "", "/files");
      }
      renderFeed();
    }
  });

  loadMoreBtn?.addEventListener("click", () => {
    if (state.loading || !state.hasMore) return;
    state.page += 1;
    fetchFiles(true);
  });

  closePreviewBtn?.addEventListener("click", closePreview);
  previewModal?.addEventListener("click", (e) => {
    if (e.target === previewModal) closePreview();
  });
  previewDownloadLink?.addEventListener("click", (e) => {
    if (state.activePreviewFile) {
      triggerSafeDownload(state.activePreviewFile, e);
    }
  });

  cancelFirstDownloadBtn?.addEventListener("click", closeFirstDownloadAlert);
  firstDownloadModal?.addEventListener("click", (e) => {
    if (e.target === firstDownloadModal) closeFirstDownloadAlert();
  });
  proceedFirstDownloadBtn?.addEventListener("click", () => {
    const targetFile = state.pendingDownloadFile;
    markDownloadNoticeSeen();
    closeFirstDownloadAlert();
    if (targetFile) {
      executeSafeDownload(targetFile, true, null);
    }
  });

  cancelDeleteBtn?.addEventListener("click", closeDeletePopover);
  confirmDeleteBtn?.addEventListener("click", confirmDelete);

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#notesSearchBox")) hideSuggestions();
    if (!e.target.closest(".note-more-wrap") && !e.target.closest(".cmt-more-wrap")) closeAllMenus();
    if (
      !e.target.closest("#deleteConfirmPopover") &&
      !e.target.closest('[data-action="ask-delete"]') &&
      !e.target.closest('[data-action="ask-delete-comment"]')
    ) {
      closeDeletePopover();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      hideSuggestions();
      closeAllMenus();
      closeDeletePopover();
      if (firstDownloadModal && !firstDownloadModal.classList.contains("hidden")) closeFirstDownloadAlert();
      if (!previewModal.classList.contains("hidden")) closePreview();
    }
  });

  themeToggleBtn?.addEventListener("click", () => {
    const current = THEMES.find((t) => document.documentElement.classList.contains(t)) || THEMES[0];
    const next = THEMES[(THEMES.indexOf(current) + 1) % THEMES.length];
    applyTheme(next, true, true);
  });

  // Boot
  initTheme();
  syncActiveTabUI();
  syncTimeFilterUI();
  syncFilterIndicator();
  fetchFiles(false).then(() => {
    if (state.focusFileId) {
      loadFocusedSharedFile(state.focusFileId);
    }
  });
})();
