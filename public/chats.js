const root = document.getElementById("CHATS-PAGE");
const currentUser = root?.dataset?.currentUser?.trim() || "";
const socket = io();
window.__mmunSharedSocket = socket;
const ringtone = new Audio("/Assets/audio/ring1.MP3");
ringtone.loop = true;

const els = {
  contactsBody: document.getElementById("CONTACTS-BODY"),
  search: document.getElementById("CONTACTS-SEARCH"),
  chatView: document.getElementById("CHAT-VIEW"),
  back: document.getElementById("CHAT-BACK-BTN"),
  username: document.getElementById("CHAT-VIEW-USERNAME"),
  slogan: document.getElementById("CHAT-VIEW-SLOGAN"),
  profile: document.getElementById("CHAT-VIEW-PROFILEPIC"),
  scroll: document.getElementById("CHAT-SCROLL-REGION"),
  body: document.getElementById("chatBody"),
  message: document.getElementById("MESSAGE-INPUT"),
  send: document.getElementById("SEND-BTN"),
  fileIcon: document.getElementById("FILE-ICON"),
  mediaPopup: document.getElementById("mediaPopup"),
  formBtn: document.getElementById("FORM-BTN"),
  picBtn: document.getElementById("PIC-BTN"),
  gifBtn: document.getElementById("GIF-BTN"),
  imageInput: document.getElementById("imageInput"),
  sidebarToggle: document.getElementById("SIDEBAR-TOGGLE-BTN"),
  dmPinnedBar: document.getElementById("dmPinnedBar"),
  dmPinnedJumpBtn: document.getElementById("dmPinnedJumpBtn"),
  dmPinnedSnippet: document.getElementById("dmPinnedSnippet"),
  dmPinnedUnpinBtn: document.getElementById("dmPinnedUnpinBtn"),
  imagePreviewModal: document.getElementById("imagePreviewModal"),
  previewModalImg: document.getElementById("previewModalImg"),
  previewViewOnceNote: document.getElementById("previewViewOnceNote"),
  toggleViewOnceBtn: document.getElementById("toggleViewOnceBtn"),
  sendImageConfirmBtn: document.getElementById("sendImageConfirmBtn"),
  downloadLightboxBtn: document.getElementById("downloadLightboxBtn"),
  cancelImagePreviewBtn: document.getElementById("cancelImagePreviewBtn"),
  gifPickerModal: document.getElementById("gifPickerModal"),
  closeGifPickerBtn: document.getElementById("closeGifPickerBtn"),
  gifSearchInput: document.getElementById("gifSearchInput"),
  gifSearchBtn: document.getElementById("gifSearchBtn"),
  gifPickerStatus: document.getElementById("gifPickerStatus"),
  gifResultsGrid: document.getElementById("gifResultsGrid"),
  gifUploadLocalBtn: document.getElementById("gifUploadLocalBtn"),
  gifLoadMoreBtn: document.getElementById("gifLoadMoreBtn"),
  formBuilderModal: document.getElementById("formBuilderModal"),
  formBuilderHeading: document.getElementById("formBuilderHeading"),
  formTitleInput: document.getElementById("formTitleInput"),
  formBuilderQuestions: document.getElementById("formBuilderQuestions"),
  newQuestionTextInput: document.getElementById("newQuestionTextInput"),
  newQuestionTypeSelect: document.getElementById("newQuestionTypeSelect"),
  addQuestionBtn: document.getElementById("addQuestionBtn"),
  cancelFormBuilderBtn: document.getElementById("cancelFormBuilderBtn"),
  submitFormBuilderBtn: document.getElementById("submitFormBuilderBtn"),
  closeFormBuilderBtn: document.getElementById("closeFormBuilderBtn"),
  replyPreviewBar: document.getElementById("REPLY-PREVIEW-BAR"),
  replyPreviewAuthor: document.getElementById("REPLY-PREVIEW-AUTHOR"),
  replyPreviewSnippet: document.getElementById("REPLY-PREVIEW-SNIPPET"),
  cancelReplyBtn: document.getElementById("CANCEL-REPLY-BTN"),
  msgOptionsModal: document.getElementById("msgOptionsModal"),
  msgOptionsPreview: document.getElementById("msgOptionsPreview"),
  msgOptionsButtons: document.getElementById("msgOptionsButtons"),
  msgOptReplyBtn: document.getElementById("msgOptReplyBtn"),
  msgOptCopyBtn: document.getElementById("msgOptCopyBtn"),
  msgOptDownloadBtn: document.getElementById("msgOptDownloadBtn"),
  msgOptEditBtn: document.getElementById("msgOptEditBtn"),
  msgOptDeleteBtn: document.getElementById("msgOptDeleteBtn"),
  msgOptMoreToggleBtn: document.getElementById("msgOptMoreToggleBtn"),
  msgOptMoreChevron: document.getElementById("msgOptMoreChevron"),
  msgOptMoreSubmenu: document.getElementById("msgOptMoreSubmenu"),
  msgOptSaveBtn: document.getElementById("msgOptSaveBtn"),
  msgOptPinBtn: document.getElementById("msgOptPinBtn"),
  msgOptPinLabel: document.getElementById("msgOptPinLabel"),
  msgOptCreateDropBtn: document.getElementById("msgOptCreateDropBtn"),
  msgOptAddGalleryBtn: document.getElementById("msgOptAddGalleryBtn"),
  msgOptDeleteConfirm: document.getElementById("msgOptDeleteConfirm"),
  msgOptConfirmYesBtn: document.getElementById("msgOptConfirmYesBtn"),
  msgOptConfirmNoBtn: document.getElementById("msgOptConfirmNoBtn"),
  chatToast: document.getElementById("chatToast"),
  voiceCall: document.getElementById("VOICE-CALL"),
  videoCall: document.getElementById("VIDEO-CALL"),
  adminLock: document.querySelector(".admin-lock"),
  messageDiv: document.getElementById("MESSAGE-DIV"),
  callOverlay: document.getElementById("CALL-OVERLAY"),
  callAvatar: document.getElementById("CALL-AVATAR"),
  callTitle: document.getElementById("CALL-TITLE"),
  callStatus: document.getElementById("CALL-STATUS"),
  callTimer: document.getElementById("CALL-TIMER"),
  callVideoStage: document.getElementById("CALL-VIDEO-STAGE"),
  permissionHint: document.getElementById("CALL-PERMISSION-HINT"),
  enableMediaBtn: document.getElementById("CALL-ENABLE-MEDIA-BTN"),
  remoteAudio: document.getElementById("remoteAudio"),
  remoteVideo: document.getElementById("remoteVideo"),
  localVideo: document.getElementById("localVideo"),
  toggleCam: document.getElementById("toggleCam"),
  toggleMic: document.getElementById("toggleMic"),
  hangup: document.getElementById("hangup"),
  incoming: document.getElementById("incomingCallPopup"),
  incomingAvatar: document.getElementById("incomingCallAvatar"),
  incomingBadge: document.getElementById("incomingCallBadge"),
  incomingText: document.getElementById("incomingCallText"),
  acceptCall: document.getElementById("acceptCallBtn"),
  declineCall: document.getElementById("declineCallBtn"),
  modal: document.getElementById("create-group-modal"),
  nameInput: document.getElementById("group-name-input"),
  fileInput: document.getElementById("group-icon-file"),
  previewImg: document.getElementById("preview-img"),
  placeholderIcon:
    document.querySelector("#icon-preview .placeholder-icon") ||
    document.querySelector(".placeholder-icon"),
  cancelBtn: document.getElementById("create-group-cancel"),
  submitBtn: document.getElementById("create-group-submit"),
  fab: document.getElementById("fab-new-group"),
  groupsList: document.getElementById("groups-list"),
  groupsLoader: document.getElementById("groups-loader"),
  groupsUnreadBadge: document.getElementById("groups-unread-badge"),
  conferenceCountTag: document.getElementById("conference-count-tag"),
  refreshGroupsBtn: document.getElementById("refresh-groups-btn"),
  openCreateGroupBtn: document.getElementById("open-create-group-btn"),
  createGroupCloseX: document.getElementById("create-group-close-x"),
  updatesList: document.getElementById("updates-list"),
  refreshUpdatesBtn: document.getElementById("refresh-updates-btn"),
  toggleStatusComposerBtn: document.getElementById("toggle-status-composer-btn"),
  statusComposerDrawer: document.getElementById("status-composer-drawer"),
  statusPostAsBar: document.getElementById("status-post-as-bar"),
  statusComposerPreview: document.getElementById("status-composer-preview"),
  statusTextInput: document.getElementById("status-text-input"),
  statusThemeSwatches: document.getElementById("status-theme-swatches"),
  statusMediaInput: document.getElementById("status-media-input"),
  statusMediaPreviewWrap: document.getElementById("status-media-preview-wrap"),
  statusMediaPreviewImg: document.getElementById("status-media-preview-img"),
  statusMediaClearBtn: document.getElementById("status-media-clear-btn"),
  statusPostSubmitBtn: document.getElementById("status-post-submit-btn"),
  statusComposerError: document.getElementById("status-composer-error"),
  statusViewerModal: document.getElementById("status-viewer-modal"),
  statusViewerStage: document.getElementById("status-viewer-stage"),
  statusViewerBars: document.getElementById("status-viewer-bars"),
  statusViewerAuthor: document.getElementById("status-viewer-author"),
  statusViewerAvatar: document.getElementById("status-viewer-avatar"),
  statusViewerUsername: document.getElementById("status-viewer-username"),
  statusViewerTime: document.getElementById("status-viewer-time"),
  statusViewerDeleteBtn: document.getElementById("status-viewer-delete-btn"),
  statusViewerCloseBtn: document.getElementById("status-viewer-close-btn"),
  statusViewerPrevZone: document.getElementById("status-viewer-prev-zone"),
  statusViewerNextZone: document.getElementById("status-viewer-next-zone"),
  statusViewerImg: document.getElementById("status-viewer-img"),
  statusViewerText: document.getElementById("status-viewer-text"),
  statusViewerViewsChip: document.getElementById("status-viewer-views-chip"),
  statusViewerViewsCount: document.getElementById("status-viewer-views-count"),
  statusViewerReplyBtn: document.getElementById("status-viewer-reply-btn"),
  callsList: document.getElementById("calls-list"),
  callsSummaryText: document.getElementById("calls-summary-text"),
  refreshCallsBtn: document.getElementById("refresh-calls-btn"),
  callsMissedBadge: document.getElementById("calls-missed-badge"),
};

const ICE_CONFIG = {
  iceServers: [
    { urls: "stun:stun.relay.metered.ca:80" },
    {
      urls: "turn:global.relay.metered.ca:80",
      username: "ed8ade22a5f3311aa8b5224c",
      credential: "ryeeze5nrrlbGFt0",
    },
    {
      urls: "turn:global.relay.metered.ca:80?transport=tcp",
      username: "ed8ade22a5f3311aa8b5224c",
      credential: "ryeeze5nrrlbGFt0",
    },
    {
      urls: "turn:global.relay.metered.ca:443",
      username: "ed8ade22a5f3311aa8b5224c",
      credential: "ryeeze5nrrlbGFt0",
    },
    {
      urls: "turns:global.relay.metered.ca:443?transport=tcp",
      username: "ed8ade22a5f3311aa8b5224c",
      credential: "ryeeze5nrrlbGFt0",
    },
  ],
};

let contacts = [];
let activeChat = null;
let room = "";
let poller;
let pc = null;
let localStream = null;
let remoteStream = null;
let pendingCall = null;
let callMode = "audio";
let callPhase = "idle"; // idle | calling | ringing | incoming | accepting | connecting | connected | ending
let autoAcceptPendingRoom = "";
let pendingPermissionAction = null;
let offerWaiters = [];
let pendingIceCandidates = [];
let callTimeout = null;
let callTimerInterval = null;
let callConnectedAt = null;
let toneCtx = null;
let toneLoopTimer = null;
const CALL_TIMEOUT_MS = 45000;
let pendingImageSelection = null; // { file, replaceMessageId, targetBubble }
let formBuilderDraft = [];
let editingFormTarget = null; // { messageId, bubble, formStatus }
let replyingTo = null; // { messageId, from, text, type }
let activeOptionsTarget = null; // { box, data, origin }
const STATUS_THEME_NAMES = new Set([
  "midnight-cyan",
  "plum-crimson",
  "emerald-depths",
  "solar-amber",
  "obsidian-neon",
]);
let statusesState = {
  currentUser,
  myStories: [],
  groups: [],
  groupStatuses: [],
  loaded: false,
  lastFetchedAt: 0,
  postTargetGroupId: "",
  selectedTheme: "midnight-cyan",
  selectedFile: null,
  posting: false,
  loading: false,
  viewerGroups: [],
  viewerGroupIdx: -1,
  viewerStoryIdx: 0,
  deleteArmed: false,
};
let statusesFetchPromise = null;
let statusDeleteArmTimer = null;
let myGroupsCache = [];
let callsCache = [];
let callsFilter = "all";

const DEFAULT_FORM_QUESTIONS = [
  { question: "How are you doing today?", type: "text", placeholder: "Type your answer..." },
];

function registerSocketSession() {
  if (!currentUser) return;
  socket.emit("register", currentUser);
  if (room) socket.emit("join-room", room);
  if (autoAcceptPendingRoom) {
    socket.emit("request-call-offer", { room: autoAcceptPendingRoom, action: "accept" });
  }
}

if (currentUser) {
  localStorage.setItem("mainUser", JSON.stringify(currentUser));
  registerSocketSession();
}
socket.on("connect", registerSocketSession);

const esc = (v) =>
  String(v || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
const clock = () =>
  `${String(new Date().getHours()).padStart(2, "0")}:${String(new Date().getMinutes()).padStart(2, "0")}`;
const bubbleClass = (origin) =>
  origin === "sent" ? "SENDER-TEXT" : "RECEPIENT-TEXT";
const buildRoom = (a, b) =>
  [a, b]
    .map((v) =>
      String(v || "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean)
    .sort((x, y) => x.localeCompare(y))
    .join("--");

function scrollBottom(behavior = "smooth") {
  els.scroll?.scrollTo({ top: els.scroll.scrollHeight, behavior });
}

function getMessageTimestamp(msg) {
  if (msg?.createdAt) {
    const ts = Date.parse(msg.createdAt);
    if (!Number.isNaN(ts)) return ts;
  }
  const id = String(msg?._id || "");
  if (/^[a-f\d]{24}$/i.test(id)) {
    return parseInt(id.slice(0, 8), 16) * 1000;
  }
  const parts = String(msg?.time || "").split(":");
  if (parts.length === 2) {
    return Number(parts[0]) * 60 + Number(parts[1]);
  }
  return 0;
}

function findBubbleById(id) {
  if (!id || !els.body) return null;
  const target = String(id);
  return Array.from(els.body.children).find((el) => el.dataset?.msgId === target) || null;
}

function applySidebarCollapsed(collapsed) {
  if (!root || !els.sidebarToggle) return;
  root.classList.toggle("sidebar-collapsed", Boolean(collapsed));
  const icon = els.sidebarToggle.querySelector(".material-symbols-outlined");
  if (icon) icon.textContent = collapsed ? "chevron_right" : "chevron_left";
  const label = collapsed ? "Show contacts" : "Hide contacts";
  els.sidebarToggle.title = label;
  els.sidebarToggle.setAttribute("aria-label", label);
  els.sidebarToggle.setAttribute("aria-expanded", String(!collapsed));
  try {
    localStorage.setItem("mmunChatsSidebarCollapsed", collapsed ? "1" : "0");
  } catch {
    // ignore storage errors
  }
}

let dmPinnedMessages = [];
let activeLightboxUrl = "";
let activeLightboxIsViewOnce = false;
let pendingImageViewOnce = false;
let pendingDropMediaUrl = "";
let pendingDropSourceMsgId = "";
let gifState = { query: "", nextPos: "", loading: false };
let chatToastTimer = null;

function showChatToast(message, isError = false) {
  const el = els.chatToast;
  if (!el) return;
  el.textContent = String(message || "");
  el.classList.toggle("is-error", Boolean(isError));
  el.classList.remove("hidden");
  clearTimeout(chatToastTimer);
  chatToastTimer = setTimeout(() => el.classList.add("hidden"), 2900);
}

function extractClientMediaUrl(data) {
  if (!data || data.viewOnce) return "";
  if (data.image && typeof data.image === "string") return data.image.trim();
  const rawText = String(data.text || "").trim();
  if (rawText.startsWith("image-")) return rawText.slice(6).trim();
  if (rawText.startsWith("gif-")) return rawText.slice(4).trim();
  const type = String(data.msgType || data.type || "text").toLowerCase();
  if (type === "image" || type === "gif") return rawText;
  return "";
}

function isSafeClientUrl(url) {
  const value = String(url || "").trim();
  if (!value) return false;
  if (value.startsWith("/")) return !value.startsWith("//");
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function triggerMediaDownload(rawUrl, fallbackName = "mmun-photo") {
  if (!isSafeClientUrl(rawUrl)) return;
  try {
    const resp = await fetch(rawUrl, { mode: "cors" });
    if (!resp.ok) throw new Error("Download fetch failed");
    const blob = await resp.blob();
    const ext = (blob.type || "").includes("gif")
      ? ".gif"
      : (blob.type || "").includes("png")
        ? ".png"
        : (blob.type || "").includes("webp")
          ? ".webp"
          : ".jpg";
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objUrl;
    a.download = `${fallbackName}${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    showChatToast("Download started");
  } catch {
    const a = document.createElement("a");
    a.href = rawUrl;
    a.download = fallbackName;
    a.rel = "noopener noreferrer";
    document.body.appendChild(a);
    a.click();
    a.remove();
    showChatToast("Opening image to save");
  }
}

function renderPinnedBar() {
  if (!els.dmPinnedBar || !els.dmPinnedSnippet) return;
  const top = dmPinnedMessages[0];
  if (!top || !activeChat?.username) {
    els.dmPinnedBar.classList.add("hidden");
    return;
  }
  const countPrefix = dmPinnedMessages.length > 1 ? `[${dmPinnedMessages.length}] ` : "";
  els.dmPinnedSnippet.textContent = `${countPrefix}${getMessageSnippet(top) || "Message"}`;
  els.dmPinnedBar.classList.remove("hidden");
}

async function loadPinnedMessages(peer) {
  if (!peer) {
    dmPinnedMessages = [];
    renderPinnedBar();
    return;
  }
  try {
    const res = await fetch(`/api/messages/pinned?peer=${encodeURIComponent(peer)}`, {
      credentials: "include",
    });
    if (!res.ok) {
      dmPinnedMessages = [];
      renderPinnedBar();
      return;
    }
    const json = await res.json();
    if (activeChat?.username !== peer) return;
    dmPinnedMessages = Array.isArray(json?.pinned) ? json.pinned : [];
    renderPinnedBar();
  } catch {
    dmPinnedMessages = [];
    renderPinnedBar();
  }
}

function getMessageSnippet(data) {
  const type = data?.msgType || data?.type || "text";
  const rawText = String(data?.text || "").trim();
  if (data?.viewOnce) return data.viewOnceOpened ? "Opened view-once photo" : "View once photo";
  if (type === "gif") return "GIF";
  if (type === "image" || rawText.startsWith("image-")) return "📷 Photo";
  if (type === "form") return data?.formTitle ? `📋 ${data.formTitle}` : (rawText || "📋 Question Form");
  return rawText;
}

function setReplyTarget(data, origin) {
  if (!data) return;
  const senderName =
    String(data.from || "").trim() ||
    (origin === "sent" ? currentUser : activeChat?.username || "User");
  replyingTo = {
    messageId: data._id ? String(data._id) : "",
    from: senderName,
    text: getMessageSnippet(data),
    type: data.msgType || data.type || (String(data.text || "").startsWith("image-") ? "image" : "text"),
  };
  if (els.replyPreviewAuthor) els.replyPreviewAuthor.textContent = `Replying to ${senderName}`;
  if (els.replyPreviewSnippet) els.replyPreviewSnippet.textContent = replyingTo.text || "Message";
  els.replyPreviewBar?.classList.remove("hidden");
  els.message?.focus();
}

function clearReplyTarget() {
  replyingTo = null;
  els.replyPreviewBar?.classList.add("hidden");
  if (els.replyPreviewAuthor) els.replyPreviewAuthor.textContent = "";
  if (els.replyPreviewSnippet) els.replyPreviewSnippet.textContent = "";
}

function scrollToMessageId(id) {
  const target = findBubbleById(id);
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.classList.add("msg-highlight");
  setTimeout(() => target.classList.remove("msg-highlight"), 1400);
}

function buildReplyQuoteHtml(data) {
  const reply = data?.replyTo;
  if (!reply || (!reply.text && !reply.from)) return "";
  return `
    <div class="msg-reply-quote" data-reply-id="${esc(reply.messageId || "")}" title="Jump to replied message">
      <span class="msg-reply-quote-author">${esc(reply.from || "Message")}</span>
      <span class="msg-reply-quote-text">${esc(reply.text || "")}</span>
    </div>
  `;
}

function buildMetaRowHtml(data, _origin) {
  const pinTag = data?.pinned
    ? `<span class="material-symbols-outlined mmun-svg-icon msg-pin-tag" style="--mmun-icon:url(/Assets/navbutton-svgs/push_pin.svg)" data-icon="push_pin" title="Pinned" aria-label="Pinned"></span>`
    : "";
  const editedTag = data?.edited ? `<span class="msg-edited-tag">edited</span>` : "";
  const timeHtml = `<span class="TIME">${esc(data?.time || clock())}</span>`;
  const dotBtn = `<button type="button" class="msg-menu-dot" title="Message options" aria-label="Message options"><span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/more_horiz.svg)" data-icon="more_horiz" aria-hidden="true"></span></button>`;
  return `<div class="msg-meta-row">${pinTag}${editedTag}${timeHtml}${dotBtn}</div>`;
}

function setMoreSubmenuExpanded(expanded) {
  els.msgOptMoreSubmenu?.classList.toggle("hidden", !expanded);
  els.msgOptMoreToggleBtn?.setAttribute("aria-expanded", expanded ? "true" : "false");
  if (els.msgOptMoreChevron) {
    const iconName = expanded ? "keyboard_arrow_up" : "keyboard_arrow_down";
    els.msgOptMoreChevron.dataset.icon = iconName;
    els.msgOptMoreChevron.style.setProperty("--mmun-icon", `url(/Assets/navbutton-svgs/${iconName}.svg)`);
  }
}

function closeMessageOptionsMenu() {
  els.msgOptionsModal?.classList.add("hidden");
  els.msgOptDeleteConfirm?.classList.add("hidden");
  els.msgOptionsButtons?.classList.remove("hidden");
  setMoreSubmenuExpanded(false);
  if (els.msgOptConfirmYesBtn) {
    els.msgOptConfirmYesBtn.disabled = false;
    els.msgOptConfirmYesBtn.textContent = "Delete";
  }
  activeOptionsTarget = null;
}

function openMessageOptionsMenu(box, data, origin) {
  if (!els.msgOptionsModal || !data) return;
  activeOptionsTarget = { box, data, origin };
  const type = String(data.msgType || data.type || "text").toLowerCase();
  const rawText = String(data.text || "").trim();
  const isViewOnce = Boolean(data.viewOnce);
  const mediaUrl = isViewOnce ? "" : extractClientMediaUrl(data);
  const isSavableMedia = !isViewOnce && (type === "image" || type === "gif" || rawText.startsWith("image-")) && Boolean(mediaUrl);
  const hasMsgId = Boolean(data._id || box.dataset?.msgId);
  const canModify = origin === "sent" && hasMsgId;
  const canEdit = canModify && !isViewOnce;
  const canCopy = !isViewOnce && type === "text" && !rawText.startsWith("image-") && Boolean(rawText);

  if (els.msgOptionsPreview) {
    els.msgOptionsPreview.textContent = getMessageSnippet(data) || "Message";
  }
  els.msgOptCopyBtn?.classList.toggle("hidden", !canCopy);
  els.msgOptDownloadBtn?.classList.toggle("hidden", !isSavableMedia);
  els.msgOptEditBtn?.classList.toggle("hidden", !canEdit);
  els.msgOptDeleteBtn?.classList.toggle("hidden", !canModify);

  // Inside "More" submenu (never expose Save/Add-to-Gallery/Create-Drop on view-once photos)
  els.msgOptSaveBtn?.classList.toggle("hidden", !isSavableMedia || !hasMsgId);
  els.msgOptPinBtn?.classList.toggle("hidden", !hasMsgId);
  if (els.msgOptPinLabel) els.msgOptPinLabel.textContent = data.pinned ? "Unpin" : "Pin";
  els.msgOptCreateDropBtn?.classList.toggle("hidden", !isSavableMedia);
  els.msgOptAddGalleryBtn?.classList.toggle("hidden", !isSavableMedia || !hasMsgId);
  els.msgOptMoreToggleBtn?.classList.toggle("hidden", !hasMsgId && !isSavableMedia);

  setMoreSubmenuExpanded(false);
  els.msgOptDeleteConfirm?.classList.add("hidden");
  els.msgOptionsButtons?.classList.remove("hidden");
  els.msgOptionsModal.classList.remove("hidden");
}

function bindMessageInteractions(box, data, origin) {
  const quoteEl = box.querySelector(".msg-reply-quote");
  if (quoteEl) {
    quoteEl.addEventListener("click", (e) => {
      e.stopPropagation();
      const targetId = quoteEl.dataset.replyId;
      if (targetId) scrollToMessageId(targetId);
    });
  }

  const dotBtn = box.querySelector(".msg-menu-dot");
  dotBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    openMessageOptionsMenu(box, box._msgData || data, origin);
  });

  if (box.dataset.longPressBound === "1") return;
  box.dataset.longPressBound = "1";

  let pressTimer = null;
  let startX = 0;
  let startY = 0;

  const cancelPress = () => {
    if (pressTimer) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  };

  box.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    if (e.target.closest("input, textarea, select, button, a")) return;
    startX = e.clientX;
    startY = e.clientY;
    cancelPress();
    pressTimer = setTimeout(() => {
      pressTimer = null;
      openMessageOptionsMenu(box, box._msgData || data, origin);
    }, 420);
  });

  box.addEventListener("pointermove", (e) => {
    if (!pressTimer) return;
    if (Math.hypot(e.clientX - startX, e.clientY - startY) > 8) {
      cancelPress();
    }
  });

  box.addEventListener("pointerup", cancelPress);
  box.addEventListener("pointercancel", cancelPress);
  box.addEventListener("pointerleave", cancelPress);

  box.addEventListener("contextmenu", (e) => {
    if (e.target.closest("input, textarea")) return;
    e.preventDefault();
    cancelPress();
    openMessageOptionsMenu(box, box._msgData || data, origin);
  });
}

function beginEditMessage(box) {
  const data = box._msgData;
  const msgId = box.dataset?.msgId;
  if (!data || !msgId) return;
  const type = data.msgType || data.type || "text";
  const rawText = String(data.text || "").trim();

  if (type === "form") {
    openFormBuilderForEdit(box, data);
    return;
  }

  if (type === "image" || rawText.startsWith("image-")) {
    pendingImageSelection = { file: null, replaceMessageId: msgId, targetBubble: box };
    els.imageInput?.click();
    return;
  }

  if (box.querySelector(".msg-inline-edit")) return;
  const msgTextEl = box.querySelector(".msgText");
  if (!msgTextEl) return;

  const editor = document.createElement("div");
  editor.className = "msg-inline-edit";
  editor.innerHTML = `
    <textarea class="msg-inline-textarea" rows="2"></textarea>
    <div class="msg-inline-edit-actions">
      <button type="button" class="msg-confirm-btn no">Cancel</button>
      <button type="button" class="msg-confirm-btn yes" style="background:#00a884;">Save</button>
    </div>
  `;
  const textarea = editor.querySelector(".msg-inline-textarea");
  textarea.value = rawText;
  msgTextEl.replaceWith(editor);
  textarea.focus();
  textarea.setSelectionRange(textarea.value.length, textarea.value.length);

  editor.querySelector(".msg-confirm-btn.no").addEventListener("click", () => {
    replaceBubbleContent(box, data, "sent");
  });

  editor.querySelector(".msg-confirm-btn.yes").addEventListener("click", async (e) => {
    const saveBtn = e.currentTarget;
    const nextText = textarea.value.trim();
    if (!nextText) return;
    if (nextText === rawText) {
      replaceBubbleContent(box, data, "sent");
      return;
    }
    saveBtn.disabled = true;
    saveBtn.textContent = "Saving...";
    try {
      const res = await fetch(`/api/messages/${encodeURIComponent(msgId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ text: nextText }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Failed to update message");
      }
      replaceBubbleContent(box, result.message, "sent");
      loadContacts();
    } catch (err) {
      saveBtn.disabled = false;
      saveBtn.textContent = "Save";
      console.error("Edit message failed:", err);
    }
  });
}

function populateFormBubble(box, data, origin) {
  const questions = Array.isArray(data.questions) ? data.questions : [];
  const isAnswers = data.formStatus === "answers";
  const isReceivedQuestions = origin === "received" && !isAnswers;
  const title =
    data.formTitle ||
    (isAnswers ? "Form Answers" : "Quick Question");
  const badgeText = isAnswers
    ? `${questions.length} ${questions.length === 1 ? "Answer" : "Answers"}`
    : `${questions.length} ${questions.length === 1 ? "Question" : "Questions"}`;

  const card = document.createElement("div");
  card.className = "chat-form-card";

  const itemsHtml = questions
    .map((q, idx) => {
      const qText = esc(q.question || `Question ${idx + 1}`);
      if (isReceivedQuestions) {
        const qType = q.type || "text";
        const opts = Array.isArray(q.options) && q.options.length
          ? q.options
          : ["Select...", "Yes", "No", "Maybe"];
        const inputHtml =
          qType === "select"
            ? `<select class="chat-form-answer-input" data-q-idx="${idx}">
                ${opts.map((opt) => `<option value="${esc(opt)}" ${q.answer === opt ? "selected" : ""}>${esc(opt)}</option>`).join("")}
              </select>`
            : `<input type="${qType === "number" ? "number" : "text"}" class="chat-form-answer-input" data-q-idx="${idx}" placeholder="${esc(q.placeholder || "Type your answer...")}" value="${esc(q.answer || "")}" />`;
        return `
          <div class="chat-form-q-item">
            <label class="chat-form-q-label">${idx + 1}. ${qText}</label>
            ${inputHtml}
          </div>
        `;
      }

      const answerDisplay = q.answer
        ? esc(q.answer)
        : isAnswers
          ? "No answer"
          : "Awaiting answer";
      return `
        <div class="chat-form-q-item">
          <div class="chat-form-q-label">${idx + 1}. ${qText}</div>
          ${q.answer || isAnswers ? `<div class="chat-form-answer-read">${answerDisplay}</div>` : ""}
        </div>
      `;
    })
    .join("");

  card.innerHTML = `
    <div class="chat-form-card-header">
      <h4 class="chat-form-card-title">
        <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/folder_open.svg)" data-icon="assignment" aria-hidden="true"></span>
        <span>${esc(title)}</span>
      </h4>
      <span class="chat-form-badge ${isAnswers ? "answered" : ""}">${esc(badgeText)}</span>
    </div>
    <div class="chat-form-scroll-body">${itemsHtml}</div>
    ${
      isReceivedQuestions
        ? `<div class="chat-form-card-footer">
            <button type="button" class="chat-form-submit-btn">Send Answers Back</button>
          </div>`
        : ""
    }
  `;

  if (isReceivedQuestions) {
    const submitBtn = card.querySelector(".chat-form-submit-btn");
    submitBtn?.addEventListener("click", async () => {
      if (!activeChat?.username) return;
      const inputs = card.querySelectorAll(".chat-form-answer-input");
      const answeredQuestions = questions.map((q, idx) => {
        const val = String(inputs[idx]?.value || "").trim();
        return {
          question: q.question,
          type: q.type || "text",
          options: Array.isArray(q.options) ? q.options : [],
          placeholder: q.placeholder || "",
          answer: val && val !== "Select..." ? val : "No answer",
        };
      });

      submitBtn.disabled = true;
      submitBtn.textContent = "Sending Answers...";
      const time = clock();

      try {
        const res = await fetch("/saveFormMessage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            to: activeChat.username,
            formId: String(Date.now()),
            replyToFormId: data.formId || null,
            formTitle: title,
            formStatus: "answers",
            questions: answeredQuestions,
            time,
          }),
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          throw new Error(result.message || "Failed to send answers");
        }
        const savedMsg = result.message;
        if (savedMsg && !findBubbleById(savedMsg._id)) {
          els.body.appendChild(renderBubble(savedMsg, "sent"));
          scrollBottom();
        }
        if (savedMsg && window.MMUNChatCache && activeChat?.username) {
          window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, savedMsg);
        }
        loadContacts();
        submitBtn.textContent = "Answers Sent ✓ (Send Update)";
      } catch (err) {
        console.error("Send form answers failed:", err);
        submitBtn.textContent = "Retry Send Answers";
      } finally {
        submitBtn.disabled = false;
      }
    });
  }

  box.innerHTML = "";
  const quoteHtml = buildReplyQuoteHtml(data);
  if (quoteHtml) box.insertAdjacentHTML("beforeend", quoteHtml);
  box.appendChild(card);
  box.insertAdjacentHTML("beforeend", buildMetaRowHtml(data, origin));
  bindMessageInteractions(box, data, origin);
}

async function openViewOnceFromBubble(box, data) {
  const msgId = String(data?._id || box?.dataset?.msgId || "").trim();
  if (!msgId || data?.viewOnceOpened) return;
  const btn = box.querySelector(".view-once-card");
  if (btn) btn.disabled = true;
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(msgId)}/view-once`, {
      method: "POST",
      credentials: "include",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok || !json.imageUrl) {
      if (json.alreadyOpened) {
        const nextData = { ...data, viewOnce: true, viewOnceOpened: true };
        replaceBubbleContent(box, nextData, "received");
        if (window.MMUNChatCache && currentUser && activeChat?.username) {
          window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, nextData);
        }
      }
      showChatToast(json.message || "Could not open view-once photo", true);
      if (btn && !json.alreadyOpened) btn.disabled = false;
      return;
    }

    const updated = {
      ...data,
      text: "",
      image: "",
      viewOnce: true,
      viewOnceOpened: true,
      viewOnceOpenedAt: json.openedAt || new Date().toISOString(),
    };
    replaceBubbleContent(box, updated, "received");
    if (window.MMUNChatCache && currentUser && activeChat?.username) {
      window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, updated);
    }
    openImageLightbox(json.imageUrl, { viewOnce: true });
  } catch {
    showChatToast("Network error opening photo", true);
    if (btn) btn.disabled = false;
  }
}

function attachChatImageFallback(imgEl, remoteUrl, wrapEl) {
  if (!imgEl || !remoteUrl) return;
  imgEl.addEventListener("error", () => {
    if (imgEl.dataset.retriedOnce !== "1" && imgEl.src !== remoteUrl) {
      imgEl.dataset.retriedOnce = "1";
      imgEl.src = remoteUrl;
      return;
    }
    if (!wrapEl || wrapEl.querySelector(".chat-img-fallback")) return;
    imgEl.style.display = "none";
    const fb = document.createElement("div");
    fb.className = "chat-img-fallback";
    fb.innerHTML = `<span>Image couldn't load</span><button type="button" class="chat-img-retry-btn">Retry</button>`;
    fb.querySelector(".chat-img-retry-btn")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fb.remove();
      imgEl.style.display = "";
      imgEl.dataset.retriedOnce = "1";
      const sep = remoteUrl.includes("?") ? "&" : "?";
      imgEl.src = `${remoteUrl}${sep}_r=${Date.now()}`;
    });
    imgEl.insertAdjacentElement("afterend", fb);
  });
}

function updateBubbleMetaInPlace(box, data, origin) {
  if (!box || !data) return;
  box._msgData = data;
  if (data._id) box.dataset.msgId = String(data._id);
  const oldMeta = box.querySelector(".msg-meta-row");
  if (oldMeta) {
    oldMeta.outerHTML = buildMetaRowHtml(data, origin);
    const dotBtn = box.querySelector(".msg-menu-dot");
    dotBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      openMessageOptionsMenu(box, box._msgData || data, origin);
    });
  }
}

function replaceBubbleContent(box, data, origin) {
  box.className = bubbleClass(origin);
  box._msgData = data;
  if (data?._id) {
    box.dataset.msgId = String(data._id);
  }
  const type = String(data?.msgType || data?.type || "text").toLowerCase();
  const rawText = String(data?.text || "").trim();

  if (type === "form") {
    populateFormBubble(box, data, origin);
    return box;
  }

  const quoteHtml = buildReplyQuoteHtml(data);

  if (data?.viewOnce) {
    const opened = Boolean(data.viewOnceOpened);
    const isSender = origin === "sent";
    const title = opened ? "Opened" : "Photo";
    const sub = opened
      ? "View-once photo"
      : isSender
        ? "View once · Sent"
        : "Tap to view once";
    const disabledAttr = opened || isSender ? "disabled" : "";
    box.innerHTML = `${quoteHtml}<button type="button" class="view-once-card ${opened ? "is-opened" : ""}" ${disabledAttr}><span class="vo-badge-num">1</span><span class="view-once-text"><span class="view-once-title">${esc(title)}</span><span class="view-once-sub">${esc(sub)}</span></span></button>${buildMetaRowHtml(data, origin)}`;
    if (!opened && !isSender) {
      box.querySelector(".view-once-card")?.addEventListener("click", (e) => {
        e.stopPropagation();
        openViewOnceFromBubble(box, box._msgData || data);
      });
    }
    bindMessageInteractions(box, data, origin);
    return box;
  }

  if (type === "gif") {
    const url = extractClientMediaUrl(data);
    const initialSrc = isSafeClientUrl(url) ? url : "";
    box.innerHTML = `${quoteHtml}<div class="chat-gif-wrap"><img src="${esc(initialSrc)}" class="chat-img chat-gif" alt="GIF" loading="lazy"><span class="chat-gif-badge">GIF</span></div>${buildMetaRowHtml(data, origin)}`;
    const imgEl = box.querySelector(".chat-img");
    attachChatImageFallback(imgEl, url, box);
    imgEl?.addEventListener("click", () => {
      if (isSafeClientUrl(url)) openImageLightbox(url, { viewOnce: false });
    });
    bindMessageInteractions(box, data, origin);
    return box;
  }

  if (type === "image" || rawText.startsWith("image-")) {
    const url = rawText.replace(/^image-/, "");
    const initialSrc = window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(url) : url;
    box.innerHTML = `${quoteHtml}<img src="${esc(initialSrc)}" class="chat-img" alt="Shared image">${buildMetaRowHtml(data, origin)}`;
    const imgEl = box.querySelector(".chat-img");
    attachChatImageFallback(imgEl, url, box);
    if (imgEl && window.MMUNChatCache && initialSrc === url) {
      window.MMUNChatCache.hydrateImageEl(imgEl, url);
    }
    imgEl?.addEventListener("click", () => {
      openImageLightbox(window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(url) : url, { viewOnce: false });
    });
    bindMessageInteractions(box, data, origin);
    return box;
  }

  box.innerHTML = `${quoteHtml}<span class="msgText">${esc(data?.text || "")}</span>${buildMetaRowHtml(data, origin)}`;
  bindMessageInteractions(box, data, origin);
  return box;
}

function renderBubble(data, origin) {
  const box = document.createElement("div");
  return replaceBubbleContent(box, data, origin);
}

function syncViewOnceToggleUI() {
  if (!els.toggleViewOnceBtn) return;
  els.toggleViewOnceBtn.classList.toggle("is-active", pendingImageViewOnce);
  els.toggleViewOnceBtn.setAttribute("aria-pressed", pendingImageViewOnce ? "true" : "false");
  els.previewViewOnceNote?.classList.toggle("hidden", !pendingImageViewOnce);
}

function openImageLightbox(url, opts = {}) {
  if (!els.imagePreviewModal || !els.previewModalImg) return;
  pendingImageSelection = null;
  activeLightboxUrl = String(url || "");
  activeLightboxIsViewOnce = Boolean(opts.viewOnce);
  els.previewModalImg.src = activeLightboxUrl;
  els.previewModalImg.oncontextmenu = activeLightboxIsViewOnce ? (e) => e.preventDefault() : null;
  els.sendImageConfirmBtn?.classList.add("hidden");
  els.toggleViewOnceBtn?.classList.add("hidden");
  els.previewViewOnceNote?.classList.toggle("hidden", !activeLightboxIsViewOnce);
  els.downloadLightboxBtn?.classList.toggle("hidden", activeLightboxIsViewOnce || !isSafeClientUrl(activeLightboxUrl));
  if (els.cancelImagePreviewBtn) els.cancelImagePreviewBtn.textContent = "Close";
  els.imagePreviewModal.classList.remove("hidden");
}

function closeImagePreviewModal() {
  els.imagePreviewModal?.classList.add("hidden");
  if (els.previewModalImg) {
    els.previewModalImg.src = "";
    els.previewModalImg.oncontextmenu = null;
  }
  pendingImageSelection = null;
  pendingImageViewOnce = false;
  activeLightboxUrl = "";
  activeLightboxIsViewOnce = false;
  els.toggleViewOnceBtn?.classList.add("hidden");
  els.previewViewOnceNote?.classList.add("hidden");
  els.downloadLightboxBtn?.classList.add("hidden");
  if (els.sendImageConfirmBtn) {
    els.sendImageConfirmBtn.classList.remove("hidden");
    els.sendImageConfirmBtn.disabled = false;
    els.sendImageConfirmBtn.textContent = "Send Image";
  }
  if (els.cancelImagePreviewBtn) els.cancelImagePreviewBtn.textContent = "Cancel";
}

function openImageSendPreview(file, replaceState = null) {
  if (!file || !els.imagePreviewModal || !els.previewModalImg) return;
  const isReplace = Boolean(replaceState?.replaceMessageId);
  pendingImageSelection = {
    file,
    replaceMessageId: replaceState?.replaceMessageId || null,
    targetBubble: replaceState?.targetBubble || null,
  };
  pendingImageViewOnce = false;
  activeLightboxUrl = "";
  activeLightboxIsViewOnce = false;
  els.downloadLightboxBtn?.classList.add("hidden");
  els.toggleViewOnceBtn?.classList.toggle("hidden", isReplace);
  syncViewOnceToggleUI();
  const reader = new FileReader();
  reader.onload = (ev) => {
    els.previewModalImg.src = ev.target?.result || "";
    if (els.sendImageConfirmBtn) {
      els.sendImageConfirmBtn.classList.remove("hidden");
      els.sendImageConfirmBtn.disabled = false;
      els.sendImageConfirmBtn.textContent = isReplace ? "Update Image" : "Send Image";
    }
    if (els.cancelImagePreviewBtn) els.cancelImagePreviewBtn.textContent = "Cancel";
    els.imagePreviewModal.classList.remove("hidden");
  };
  reader.readAsDataURL(file);
}

function renderFormBuilderList() {
  if (!els.formBuilderQuestions) return;
  const isEditingAnswers = editingFormTarget?.formStatus === "answers";
  els.formBuilderQuestions.innerHTML = "";

  formBuilderDraft.forEach((q, idx) => {
    const row = document.createElement("div");
    row.className = "builder-q-row";
    row.style.flexWrap = isEditingAnswers ? "wrap" : "nowrap";
    row.innerHTML = `
      <span class="builder-q-num">${idx + 1}.</span>
      <input type="text" class="builder-q-input" value="${esc(q.question)}" placeholder="Question..." ${isEditingAnswers ? "readonly" : ""} />
      ${
        isEditingAnswers
          ? `<input type="text" class="builder-q-input builder-a-input" style="flex-basis:100%;margin-left:28px;" value="${esc(q.answer || "")}" placeholder="Your answer..." />`
          : `<select class="builder-q-type" aria-label="Question type">
              <option value="text" ${q.type === "text" ? "selected" : ""}>Text</option>
              <option value="number" ${q.type === "number" ? "selected" : ""}>Number</option>
              <option value="select" ${q.type === "select" ? "selected" : ""}>Yes / No</option>
            </select>
            <button type="button" class="builder-q-remove" title="Remove question" aria-label="Remove question">
              <span class="material-symbols-outlined mmun-svg-icon" style="font-size:16px;--mmun-icon:url(/Assets/navbutton-svgs/close.svg)" data-icon="close" aria-hidden="true"></span>
            </button>`
      }
    `;

    const qInput = row.querySelector(".builder-q-input");
    qInput?.addEventListener("input", () => {
      formBuilderDraft[idx].question = qInput.value;
    });

    if (isEditingAnswers) {
      const aInput = row.querySelector(".builder-a-input");
      aInput?.addEventListener("input", () => {
        formBuilderDraft[idx].answer = aInput.value;
      });
    } else {
      const typeSelect = row.querySelector(".builder-q-type");
      typeSelect?.addEventListener("change", () => {
        formBuilderDraft[idx].type = typeSelect.value;
        formBuilderDraft[idx].options =
          typeSelect.value === "select" ? ["Select...", "Yes", "No", "It's complicated"] : [];
      });
      row.querySelector(".builder-q-remove")?.addEventListener("click", () => {
        formBuilderDraft.splice(idx, 1);
        renderFormBuilderList();
      });
    }

    els.formBuilderQuestions.appendChild(row);
  });
}

function openFormBuilderForNew() {
  if (!activeChat?.username || !els.formBuilderModal) return;
  editingFormTarget = null;
  formBuilderDraft = DEFAULT_FORM_QUESTIONS.map((q) => ({
    ...q,
    options: Array.isArray(q.options) ? [...q.options] : [],
    answer: "",
  }));
  if (els.formBuilderHeading) els.formBuilderHeading.textContent = "Send Question Form";
  if (els.formTitleInput) els.formTitleInput.value = "Quick Question";
  if (els.submitFormBuilderBtn) {
    els.submitFormBuilderBtn.disabled = false;
    els.submitFormBuilderBtn.textContent = "Send Form";
  }
  const addRow = els.formBuilderModal.querySelector(".form-builder-add-row");
  if (addRow) addRow.style.display = "flex";
  renderFormBuilderList();
  els.formBuilderModal.classList.remove("hidden");
}

function openFormBuilderForEdit(box, data) {
  if (!els.formBuilderModal) return;
  editingFormTarget = {
    messageId: box.dataset.msgId,
    bubble: box,
    formStatus: data.formStatus || "questions",
  };
  formBuilderDraft = (Array.isArray(data.questions) ? data.questions : []).map((q) => ({
    question: q.question || "",
    type: q.type || "text",
    options: Array.isArray(q.options) ? [...q.options] : [],
    placeholder: q.placeholder || "",
    answer: q.answer || "",
  }));
  const isAnswers = editingFormTarget.formStatus === "answers";
  if (els.formBuilderHeading) {
    els.formBuilderHeading.textContent = isAnswers ? "Edit Your Answers" : "Edit Questions Form";
  }
  if (els.formTitleInput) {
    els.formTitleInput.value = data.formTitle || (isAnswers ? "Form Answers" : "Quick Question");
  }
  if (els.submitFormBuilderBtn) {
    els.submitFormBuilderBtn.disabled = false;
    els.submitFormBuilderBtn.textContent = "Save Changes";
  }
  const addRow = els.formBuilderModal.querySelector(".form-builder-add-row");
  if (addRow) addRow.style.display = isAnswers ? "none" : "flex";
  renderFormBuilderList();
  els.formBuilderModal.classList.remove("hidden");
}

function closeFormBuilderModal() {
  els.formBuilderModal?.classList.add("hidden");
  editingFormTarget = null;
  if (els.newQuestionTextInput) els.newQuestionTextInput.value = "";
}

async function submitFormBuilder() {
  if (!activeChat?.username) return;
  const cleaned = formBuilderDraft
    .map((q) => ({
      question: String(q.question || "").trim(),
      type: ["text", "number", "select"].includes(q.type) ? q.type : "text",
      options:
        q.type === "select"
          ? (Array.isArray(q.options) && q.options.length ? q.options : ["Select...", "Yes", "No", "It's complicated"])
          : [],
      placeholder: q.placeholder || "",
      answer: String(q.answer || "").trim(),
    }))
    .filter((q) => q.question);

  if (!cleaned.length) return;
  const formTitle = String(els.formTitleInput?.value || "").trim() || "Quick Question";
  const btn = els.submitFormBuilderBtn;
  if (btn) {
    btn.disabled = true;
    btn.textContent = editingFormTarget ? "Saving..." : "Sending...";
  }

  try {
    if (editingFormTarget?.messageId) {
      const res = await fetch(`/api/messages/${encodeURIComponent(editingFormTarget.messageId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ formTitle, questions: cleaned }),
      });
      const result = await res.json();
      if (!res.ok || !result.success) {
        throw new Error(result.message || "Failed to update form");
      }
      if (editingFormTarget.bubble) {
        replaceBubbleContent(editingFormTarget.bubble, result.message, "sent");
      }
      closeFormBuilderModal();
      loadContacts();
      return;
    }

    const time = clock();
    const activeReply = replyingTo ? { ...replyingTo } : null;
    clearReplyTarget();
    const res = await fetch("/saveFormMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        to: activeChat.username,
        formId: String(Date.now()),
        formTitle,
        formStatus: "questions",
        questions: cleaned,
        ...(activeReply ? { replyTo: activeReply } : {}),
        time,
      }),
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.message || "Failed to send form");
    }
    const savedMsg = result.message;
    if (savedMsg && !findBubbleById(savedMsg._id)) {
      els.body.appendChild(renderBubble(savedMsg, "sent"));
      scrollBottom();
    }
    closeFormBuilderModal();
    loadContacts();
  } catch (err) {
    console.error("Submit form error:", err);
  } finally {
    if (btn) {
      btn.disabled = false;
      btn.textContent = editingFormTarget ? "Save Changes" : "Send Form";
    }
  }
}

async function markAsRead() {
  if (!activeChat?.username) return;
  try {
    await fetch("/markAsRead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mainUser: currentUser,
        receiver: activeChat.username,
      }),
    });
  } catch (err) {
    console.warn(err);
  }
}

const dmOnlineUsersSet = new Set();
const dmTypingTimers = new Map();
let dmLocalTypingTimer = null;
let dmLocalTypingSentTo = "";
let dmLocalTypingLastSentAt = 0;

const CHAT_PAGE_SIZE = 30;
const chatHistoryState = {
  loading: false,
  hasMore: false,
  oldestId: "",
  requestToken: 0,
};

function isUserOnline(username) {
  return dmOnlineUsersSet.has(String(username || "").trim().toLowerCase());
}

function isUserTyping(username) {
  return dmTypingTimers.has(String(username || "").trim().toLowerCase());
}

function getContactPreviewText(contact) {
  const mark = contact.read
    ? contact.lastMessageFrom == currentUser
      ? "🔵"
      : ""
    : contact.lastMessageFrom == currentUser
      ? "🟢"
      : "🟡";
  const rawLast = String(contact.lastMessage || "").trim();
  const previewLast = rawLast.startsWith("image-") ? "📷 Photo" : rawLast;
  return previewLast ? `${mark} ${previewLast}`.trim() : "Start your conversation";
}

function updateActiveChatHeaderPresence() {
  if (!activeChat?.username || !els.slogan) return;
  const typing = isUserTyping(activeChat.username);
  const online = isUserOnline(activeChat.username);
  els.slogan.classList.toggle("is-typing", typing);
  els.slogan.classList.toggle("is-online", !typing && online);
  if (typing) {
    els.slogan.textContent = "typing...";
  } else if (online) {
    els.slogan.textContent = "Online";
  } else {
    els.slogan.textContent = activeChat.slogan || "Start talking";
  }
}

function updateContactCardPresence(username) {
  const key = String(username || "").trim().toLowerCase();
  if (!key || !els.contactsBody) return;
  const online = dmOnlineUsersSet.has(key);
  const typing = dmTypingTimers.has(key);
  const card = els.contactsBody.querySelector(`.CONTACTS[data-username="${CSS.escape(key)}"]`);
  if (!card) return;
  card.classList.toggle("is-online", online);
  const h4 = card.querySelector(".pageTexts h4");
  if (!h4) return;
  h4.classList.toggle("is-typing", typing);
  if (typing) {
    h4.textContent = "typing...";
  } else {
    const matched = (Array.isArray(contacts) ? contacts : []).find(
      (c) => String(c.username || "").trim().toLowerCase() === key,
    );
    if (matched) {
      h4.textContent = getContactPreviewText(matched);
    }
  }
}

function refreshAllPresenceUI() {
  if (els.contactsBody) {
    els.contactsBody.querySelectorAll(".CONTACTS[data-username]").forEach((card) => {
      const key = card.dataset.username;
      if (key) updateContactCardPresence(key);
    });
  }
  updateActiveChatHeaderPresence();
}

function syncContactsPresence() {
  if (!socket || !Array.isArray(contacts) || !contacts.length) return;
  const names = contacts.map((c) => c?.username).filter(Boolean);
  if (!names.length) return;
  socket.emit("dm:get-presence", names, (res) => {
    const onlineList = Array.isArray(res?.online) ? res.online : [];
    const requestedKeys = new Set(names.map((n) => String(n).trim().toLowerCase()));
    requestedKeys.forEach((k) => dmOnlineUsersSet.delete(k));
    onlineList.forEach((n) => {
      const key = String(n || "").trim().toLowerCase();
      if (key) dmOnlineUsersSet.add(key);
    });
    refreshAllPresenceUI();
  });
}

function stopLocalTyping() {
  if (dmLocalTypingTimer) {
    clearTimeout(dmLocalTypingTimer);
    dmLocalTypingTimer = null;
  }
  if (dmLocalTypingSentTo) {
    const target = dmLocalTypingSentTo;
    dmLocalTypingSentTo = "";
    dmLocalTypingLastSentAt = 0;
    socket?.emit("dm:typing", { to: target, isTyping: false });
  }
}

function notifyLocalTyping() {
  const target = String(activeChat?.username || "").trim();
  if (!target || !socket) return;
  const now = Date.now();
  if (dmLocalTypingSentTo !== target || now - dmLocalTypingLastSentAt > 1800) {
    dmLocalTypingSentTo = target;
    dmLocalTypingLastSentAt = now;
    socket.emit("dm:typing", { to: target, isTyping: true });
  }
  if (dmLocalTypingTimer) clearTimeout(dmLocalTypingTimer);
  dmLocalTypingTimer = setTimeout(() => {
    stopLocalTyping();
  }, 2200);
}

function renderHistoryStatusChip(text = "") {
  if (!els.body) return;
  let chip = els.body.querySelector(".dm-history-status");
  if (!text) {
    chip?.remove();
    return;
  }
  if (!chip) {
    chip = document.createElement("div");
    chip.className = "dm-history-status";
    els.body.prepend(chip);
  }
  chip.textContent = text;
}

let isLoadingContacts = false;
let contactsBackoffUntil = 0;

async function loadContacts(force = false) {
  if (isLoadingContacts) return;
  if (!force && document.hidden) return;
  if (!force && Date.now() < contactsBackoffUntil) return;
  isLoadingContacts = true;
  try {
    const res = await fetch("/chats/contacts", { credentials: "same-origin" });
    if (res.status === 429) {
      const retryAfterSec = Number(res.headers.get("Retry-After")) || 15;
      contactsBackoffUntil = Date.now() + Math.min(60, Math.max(5, retryAfterSec)) * 1000;
      console.warn(`[chats] contacts rate-limited; backing off ${retryAfterSec}s`);
      return;
    }
    if (!res.ok) {
      console.warn(`[chats] contacts fetch skipped (HTTP ${res.status})`);
      return;
    }
    const payload = await res.json();
    if (!Array.isArray(payload)) {
      console.warn("[chats] unexpected non-array contacts response; preserving existing list");
      return;
    }
    contactsBackoffUntil = 0;
    contacts = payload;
    if (window.MMUNChatCache && currentUser) {
      window.MMUNChatCache.saveMeta(`contacts:${currentUser.toLowerCase()}`, contacts);
      window.MMUNChatCache.cacheImages(
        contacts.map((c) => c?.profileLink).filter(Boolean),
      );
    }
    paintContacts();
    syncContactsPresence();
    if (activeChat?.username) {
      const matched = contacts.find(
        (c) => String(c.username || "").toLowerCase() === activeChat.username.toLowerCase(),
      );
      if (matched) {
        activeChat.hasActiveStatus = Boolean(matched.hasActiveStatus);
        activeChat.hasUnviewedStatus = Boolean(matched.hasUnviewedStatus);
        if (els.profile) {
          els.profile.classList.toggle("has-active-status", Boolean(matched.hasActiveStatus));
          els.profile.classList.toggle("has-unviewed-status", Boolean(matched.hasActiveStatus && matched.hasUnviewedStatus));
          els.profile.classList.toggle("has-viewed-status", Boolean(matched.hasActiveStatus && !matched.hasUnviewedStatus));
          els.profile.style.cursor = "pointer";
          els.profile.title = matched.hasActiveStatus
            ? matched.hasUnviewedStatus
              ? "View new status"
              : "View status"
            : "View status / profile";
        }
        if (!activeChat.profileLink) {
          activeChat.profileLink = matched.profileLink || "";
          activeChat.slogan = matched.slogan || activeChat.slogan;
          if (matched.profileLink && els.profile) {
            if (window.MMUNChatCache) {
              window.MMUNChatCache.hydrateBgEl(els.profile, matched.profileLink);
            } else {
              els.profile.style.backgroundImage = `url(${matched.profileLink})`;
            }
            els.profile.style.backgroundSize = "cover";
            els.profile.style.backgroundPosition = "center";
          }
          setAvatarBackground(els.callAvatar, matched.profileLink);
          setAvatarBackground(els.incomingAvatar, matched.profileLink);
        }
      }
      updateActiveChatHeaderPresence();
    }
  } catch (err) {
    console.error(err);
  } finally {
    isLoadingContacts = false;
  }
}

function paintContacts() {
  const query = els.search?.value?.trim().toLowerCase() || "";
  const list = query
    ? contacts.filter((c) =>
        [c.username, c.slogan, c.lastMessage].some((v) =>
          String(v || "")
            .toLowerCase()
            .includes(query),
        ),
      )
    : contacts;

  if (!list.length) {
    els.contactsBody.innerHTML = "";
    const banner = document.querySelector(".noticBanner");
    if (banner) banner.classList.toggle("hidden", Boolean(query) || contacts.length > 0);
    return;
  }
  document.querySelector(".noticBanner")?.classList.add("hidden");
  els.contactsBody.innerHTML = "";
  list.forEach((contact) => {
    const contactKey = String(contact.username || "").trim().toLowerCase();
    const isOnline = dmOnlineUsersSet.has(contactKey);
    const isTyping = dmTypingTimers.has(contactKey);
    const previewText = isTyping ? "typing..." : getContactPreviewText(contact);
    const isActiveContact = activeChat?.username && activeChat.username.toLowerCase() === contactKey;
    const hasActiveStatus = Boolean(contact.hasActiveStatus);
    const statusRingClass = hasActiveStatus
      ? contact.hasUnviewedStatus
        ? " has-active-status has-unviewed-status"
        : " has-active-status has-viewed-status"
      : "";
    const statusTitle = hasActiveStatus
      ? contact.hasUnviewedStatus
        ? "View new status"
        : "View status"
      : "View profile";
    const card = document.createElement("div");
    card.className = `CONTACTS${isActiveContact ? " active-chat-card" : ""}${isOnline ? " is-online" : ""}`;
    card.dataset.username = contactKey;
    card.innerHTML = `
      <div class="CONTACTS-PROFILEPIC${statusRingClass}" title="${esc(statusTitle)}" style="background-image:url('${esc(contact.profileLink || "")}'); background-size:cover; background-position:center;"><span class="dm-online-dot" aria-hidden="true"></span></div>
      <div class="CONTACTS-INFO">
        <div class="pageTexts">
          <div class="topItems">
            <h3 class="CONTACTS-USERNAME">${esc(contact.username)}</h3>
            <span class="BADGE" style="${contact.unreadCount ? "" : "display:none;"}">${contact.unreadCount ? `${contact.unreadCount} New` : ""}</span>
          </div>
          <h4 class="${contact.unreadCount ? "newMessage" : ""}${isTyping ? " is-typing" : ""}">${esc(previewText)}</h4>
        </div>
        <div class="CONTACTS-NOTE" style="${contact.slogan ? "" : "opacity:0;"}">${esc(contact.slogan || "")}</div>
      </div>
    `;

    const picEl = card.querySelector(".CONTACTS-PROFILEPIC");
    if (picEl) {
      if (contact.profileLink && window.MMUNChatCache) {
        window.MMUNChatCache.hydrateBgEl(picEl, contact.profileLink);
      }
      picEl.style.cursor = "pointer";
      picEl.addEventListener("click", (e) => {
        e.stopPropagation();
        openContactStatus(contact.username);
      });
    }
    card
      .querySelector(".CONTACTS-INFO")
      .addEventListener("click", () => openChat(contact));
    els.contactsBody.appendChild(card);
  });
}

function showDmUnlockReceiptIfPending(targetUsername) {
  const banner = document.getElementById("dmUnlockReceipt");
  if (!banner || !targetUsername) return;
  let raw = "";
  try {
    raw = sessionStorage.getItem("mmun_dm_unlock_receipt_v1") || "";
  } catch {
    return;
  }
  if (!raw) return;
  let receipt = null;
  try {
    receipt = JSON.parse(raw);
  } catch {
    try { sessionStorage.removeItem("mmun_dm_unlock_receipt_v1"); } catch {}
    return;
  }
  const receiptUser = String(receipt?.targetUser || "").trim().toLowerCase();
  const activeUser = String(targetUsername || "").trim().toLowerCase();
  const isFresh = Number(receipt?.ts || 0) > 0 && Date.now() - Number(receipt.ts) < 10 * 60 * 1000;
  if (!isFresh) {
    try { sessionStorage.removeItem("mmun_dm_unlock_receipt_v1"); } catch {}
    return;
  }
  if (receiptUser && activeUser && receiptUser !== activeUser) return;
  try { sessionStorage.removeItem("mmun_dm_unlock_receipt_v1"); } catch {}

  const cost = Math.max(0, Math.round(Number(receipt?.cost || 0)));
  const remaining = Math.max(0, Math.round(Number(receipt?.remaining || 0)));
  if (cost <= 0) return;
  const coinWord = cost === 1 ? "coin" : "coins";
  const textSpan = document.createElement("span");
  textSpan.textContent = `${cost} ${coinWord} used to initialize this chat · ${remaining} left`;
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "dm-unlock-receipt-close";
  closeBtn.setAttribute("aria-label", "Dismiss");
  closeBtn.textContent = "×";
  banner.replaceChildren(textSpan, closeBtn);
  banner.classList.remove("is-hiding");
  banner.hidden = false;

  const dismiss = () => {
    banner.classList.add("is-hiding");
    setTimeout(() => { banner.hidden = true; }, 260);
  };
  closeBtn.addEventListener("click", dismiss, { once: true });
  setTimeout(dismiss, 9000);
}

async function openChat(contact) {
  activeChat = {
    username: String(contact.username || "").trim(),
    profileLink: contact.profileLink || "",
    slogan: contact.slogan || "",
    hasActiveStatus: Boolean(contact.hasActiveStatus),
    hasUnviewedStatus: Boolean(contact.hasUnviewedStatus),
  };
  const chatUsername = activeChat.username;
  window.__mmunActiveChatUser = chatUsername;
  room = buildRoom(currentUser, chatUsername);
  socket.emit("join-room", room);
  localStorage.setItem("chatInfo2", JSON.stringify(activeChat));

  els.chatView.classList.add("active");
  document.body.classList.add("chat-open");
  clearReplyTarget();
  showDmUnlockReceiptIfPending(chatUsername);
  paintContacts();
  els.username.textContent = chatUsername;
  updateActiveChatHeaderPresence();
  if (activeChat.profileLink && window.MMUNChatCache) {
    window.MMUNChatCache.hydrateBgEl(els.profile, activeChat.profileLink);
  } else {
    els.profile.style.backgroundImage = activeChat.profileLink
      ? `url(${activeChat.profileLink})`
      : "";
  }
  els.profile.style.backgroundSize = "cover";
  els.profile.style.backgroundPosition = "center";
  els.profile.classList.toggle("has-active-status", activeChat.hasActiveStatus);
  els.profile.classList.toggle("has-unviewed-status", activeChat.hasActiveStatus && activeChat.hasUnviewedStatus);
  els.profile.classList.toggle("has-viewed-status", activeChat.hasActiveStatus && !activeChat.hasUnviewedStatus);
  els.profile.style.cursor = "pointer";
  els.profile.title = activeChat.hasActiveStatus
    ? activeChat.hasUnviewedStatus
      ? "View new status"
      : "View status"
    : "View status / profile";

  const admin = chatUsername === "Admin Control";
  els.messageDiv.style.display = admin ? "none" : "flex";
  els.adminLock.classList.toggle("hidden", !admin);

  const reqToken = ++chatHistoryState.requestToken;
  chatHistoryState.loading = true;
  chatHistoryState.hasMore = false;
  chatHistoryState.oldestId = "";
  stopLocalTyping();
  els.body.innerHTML = "";
  dmPinnedMessages = [];
  renderPinnedBar();
  loadPinnedMessages(chatUsername);

  // Check instant local MRU cache (max 3 DMs) before touching the network
  let cachedThread = null;
  if (window.MMUNChatCache && currentUser) {
    try {
      cachedThread = await window.MMUNChatCache.getThread(currentUser, "dm", chatUsername);
    } catch {}
  }
  if (reqToken !== chatHistoryState.requestToken || activeChat?.username !== chatUsername) return;

  if (cachedThread && Array.isArray(cachedThread.messages) && cachedThread.messages.length > 0) {
    cachedThread.messages.forEach((msg) => {
      const origin = String(msg.from || "").trim() === currentUser ? "sent" : "received";
      els.body.appendChild(renderBubble(msg, origin));
    });
    chatHistoryState.hasMore = Boolean(cachedThread.hasMore);
    chatHistoryState.oldestId = String(cachedThread.oldestId || cachedThread.messages[0]?._id || "");
    if (chatHistoryState.hasMore) {
      renderHistoryStatusChip("Scroll up for older messages");
    }
    scrollBottom("auto");
    markAsRead();
    chatHistoryState.loading = false;
    window.MMUNChatCache?.touchThread(currentUser, "dm", chatUsername);

    // Zero full refetch! Only fetch strictly newer delta if contact list indicates a newer message ID
    const knownLatestId = String(contact.lastMessageId || "").trim();
    const cachedLatestId = String(cachedThread.latestMsgId || "").trim();
    if (knownLatestId && cachedLatestId && knownLatestId !== cachedLatestId) {
      try {
        const dRes = await fetch("/chat/path4", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name2: chatUsername, afterId: cachedLatestId }),
        });
        const dData = await dRes.json();
        if (reqToken !== chatHistoryState.requestToken || activeChat?.username !== chatUsername) return;
        const newer = Array.isArray(dData.messages) ? dData.messages : [];
        if (newer.length > 0) {
          newer.forEach((msg) => {
            if (msg._id && findBubbleById(msg._id)) return;
            const origin = String(msg.from || "").trim() === currentUser ? "sent" : "received";
            els.body.appendChild(renderBubble(msg, origin));
          });
          scrollBottom("auto");
          markAsRead();
          window.MMUNChatCache?.appendMessages(currentUser, "dm", chatUsername, newer);
        }
      } catch (err) {
        console.warn("DM delta sync skipped:", err);
      }
    }
    return;
  }

  renderHistoryStatusChip("Loading messages...");

  try {
    const res = await fetch("/chat/path4", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name2: chatUsername, limit: CHAT_PAGE_SIZE }),
    });
    const data = await res.json();
    if (reqToken !== chatHistoryState.requestToken || !activeChat?.username) return;
    const all = Array.isArray(data.messages)
      ? data.messages
      : [...(data.msgReceivedH || []), ...(data.msgSentH || [])].sort(
          (a, b) => getMessageTimestamp(a) - getMessageTimestamp(b),
        );
    els.body.innerHTML = "";
    all.forEach((msg) => {
      const origin =
        String(msg.from || "").trim() === currentUser ? "sent" : "received";
      els.body.appendChild(renderBubble(msg, origin));
    });
    chatHistoryState.hasMore = Boolean(data.hasMore);
    chatHistoryState.oldestId = String(data.oldestId || (all[0]?._id || ""));
    if (chatHistoryState.hasMore) {
      renderHistoryStatusChip("Scroll up for older messages");
    }
    scrollBottom("auto");
    markAsRead();
    if (window.MMUNChatCache && currentUser) {
      window.MMUNChatCache.saveThread(currentUser, "dm", chatUsername, {
        meta: {
          username: chatUsername,
          profileLink: activeChat.profileLink || "",
          slogan: activeChat.slogan || "",
        },
        messages: all,
        hasMore: chatHistoryState.hasMore,
        oldestId: chatHistoryState.oldestId,
      });
    }
  } catch (err) {
    console.error(err);
    if (reqToken === chatHistoryState.requestToken) {
      renderHistoryStatusChip("Could not load messages");
    }
  } finally {
    if (reqToken === chatHistoryState.requestToken) {
      chatHistoryState.loading = false;
    }
  }
}

async function loadOlderMessages() {
  if (
    chatHistoryState.loading ||
    !chatHistoryState.hasMore ||
    !chatHistoryState.oldestId ||
    !activeChat?.username ||
    !els.scroll ||
    !els.body
  ) {
    return;
  }
  const reqToken = chatHistoryState.requestToken;
  const chatUser = activeChat.username;
  chatHistoryState.loading = true;
  renderHistoryStatusChip("Loading older messages...");
  const prevScrollHeight = els.scroll.scrollHeight;
  const prevScrollTop = els.scroll.scrollTop;

  try {
    const res = await fetch("/chat/path4", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name2: chatUser,
        limit: CHAT_PAGE_SIZE,
        beforeId: chatHistoryState.oldestId,
      }),
    });
    const data = await res.json();
    if (reqToken !== chatHistoryState.requestToken || activeChat?.username !== chatUser) return;

    const batch = Array.isArray(data.messages)
      ? data.messages
      : [...(data.msgReceivedH || []), ...(data.msgSentH || [])].sort(
          (a, b) => getMessageTimestamp(a) - getMessageTimestamp(b),
        );

    const frag = document.createDocumentFragment();
    let added = 0;
    batch.forEach((msg) => {
      if (msg._id && findBubbleById(msg._id)) return;
      const origin =
        String(msg.from || "").trim() === currentUser ? "sent" : "received";
      frag.appendChild(renderBubble(msg, origin));
      added += 1;
    });

    const chip = els.body.querySelector(".dm-history-status");
    if (added > 0) {
      if (chip && chip.nextSibling) {
        els.body.insertBefore(frag, chip.nextSibling);
      } else {
        els.body.prepend(frag);
      }
      const heightDiff = els.scroll.scrollHeight - prevScrollHeight;
      els.scroll.scrollTop = prevScrollTop + heightDiff;
    }

    chatHistoryState.hasMore = Boolean(data.hasMore && batch.length > 0);
    if (data.oldestId) {
      chatHistoryState.oldestId = String(data.oldestId);
    } else if (batch[0]?._id) {
      chatHistoryState.oldestId = String(batch[0]._id);
    }
    renderHistoryStatusChip(chatHistoryState.hasMore ? "Scroll up for older messages" : "");
  } catch (err) {
    console.error("Failed loading older messages:", err);
    if (reqToken === chatHistoryState.requestToken) {
      renderHistoryStatusChip("Scroll up to retry older messages");
    }
  } finally {
    if (reqToken === chatHistoryState.requestToken) {
      chatHistoryState.loading = false;
    }
  }
}

function closeChat() {
  if (callPhase !== "idle" || pc) endCall(true);
  stopLocalTyping();
  clearReplyTarget();
  chatHistoryState.requestToken += 1;
  chatHistoryState.loading = false;
  chatHistoryState.hasMore = false;
  chatHistoryState.oldestId = "";
  activeChat = null;
  window.__mmunActiveChatUser = "";
  room = "";
  els.chatView.classList.remove("active");
  document.body.classList.remove("chat-open");
  els.body.innerHTML = "";
  dmPinnedMessages = [];
  renderPinnedBar();
  paintContacts();
}

function sendMessage() {
  const text = els.message.value.trim();
  if (!text || !activeChat?.username) return;
  stopLocalTyping();
  const time = clock();
  const activeReply = replyingTo ? { ...replyingTo } : null;
  clearReplyTarget();
  const bubble = renderBubble(
    { text, time, msgType: "text", ...(activeReply ? { replyTo: activeReply } : {}) },
    "sent",
  );
  els.body.appendChild(bubble);
  scrollBottom();
  els.message.value = "";
  els.message.style.height = "38px";
  socket.emit(
    "message",
    {
      from: currentUser,
      to: activeChat.username,
      text,
      time,
      msgType: "text",
      ...(activeReply ? { replyTo: activeReply } : {}),
    },
    (res) => {
      if (res?.ok && res.message?._id) {
        replaceBubbleContent(bubble, res.message, "sent");
        if (window.MMUNChatCache && activeChat?.username) {
          window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, res.message);
        }
      } else if (res && res.ok === false) {
        bubble.remove();
        els.message.value = text;
        if (res.code === "INSUFFICIENT_COINS" && window.MMUNCoinsGate) {
          window.MMUNCoinsGate.showInsufficientCoins({
            cost: res.cost || 3,
            action: "dm_unlock",
            wallet: res.wallet || null,
            message: res.message || res.error,
          });
        }
      }
      loadContacts();
    },
  );
}

async function uploadImage(file, replaceState = null, opts = {}) {
  if (!activeChat?.username || !file) return;
  const isViewOnce = !replaceState?.replaceMessageId && Boolean(opts.viewOnce);
  const targetBubble = replaceState?.targetBubble || document.createElement("div");
  const activeReply = !replaceState?.replaceMessageId && replyingTo ? { ...replyingTo } : null;
  if (activeReply) clearReplyTarget();

  if (!replaceState?.targetBubble) {
    targetBubble.className = "SENDER-TEXT";
    targetBubble.innerHTML = `<div class="uploading-chip">${isViewOnce ? "Sending view-once photo..." : "Uploading image..."}</div>`;
    els.body.appendChild(targetBubble);
    scrollBottom();
  }

  const formData = new FormData();
  formData.append("image", file);
  formData.append("from", currentUser);
  formData.append("to", activeChat.username);

  try {
    const res = await fetch("/upload-image", {
      method: "POST",
      body: formData,
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.message || "Upload failed");

    // Seed sender's local blob under the remote URL so sender sees their own photo instantly
    // without triggering duplicate/rate-limited CDN re-downloads. Never cache view-once photos!
    if (!isViewOnce && window.MMUNChatCache?.seedImageBlob) {
      window.MMUNChatCache.seedImageBlob(data.url, file);
    }

    if (replaceState?.replaceMessageId) {
      const editRes = await fetch(`/api/messages/${encodeURIComponent(replaceState.replaceMessageId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ text: `image-${data.url}` }),
      });
      const editJson = await editRes.json();
      if (!editRes.ok || !editJson.success) {
        throw new Error(editJson.message || "Failed to update image");
      }
      replaceBubbleContent(targetBubble, editJson.message, "sent");
      if (window.MMUNChatCache && activeChat?.username) {
        window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, editJson.message);
      }
      loadContacts();
      return;
    }

    const time = clock();
    const optimisticMsg = isViewOnce
      ? { text: "", time, msgType: "image", type: "image", viewOnce: true, viewOnceOpened: false, ...(activeReply ? { replyTo: activeReply } : {}) }
      : { text: `image-${data.url}`, time, msgType: "image", type: "image", viewOnce: false, ...(activeReply ? { replyTo: activeReply } : {}) };
    replaceBubbleContent(targetBubble, optimisticMsg, "sent");

    socket.emit(
      "message",
      {
        from: currentUser,
        to: activeChat.username,
        text: `image-${data.url}`,
        time,
        msgType: "image",
        viewOnce: isViewOnce,
        ...(activeReply ? { replyTo: activeReply } : {}),
      },
      (ackRes) => {
        if (ackRes?.ok && ackRes.message?._id) {
          // Update metadata/ID in place so the already-rendered <img> is never destroyed & refetched
          if (isViewOnce) {
            replaceBubbleContent(targetBubble, ackRes.message, "sent");
          } else {
            updateBubbleMetaInPlace(targetBubble, ackRes.message, "sent");
          }
          if (window.MMUNChatCache && activeChat?.username) {
            window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, ackRes.message);
          }
        } else if (ackRes && ackRes.ok === false) {
          targetBubble.remove();
          if (ackRes.code === "INSUFFICIENT_COINS" && window.MMUNCoinsGate) {
            window.MMUNCoinsGate.showInsufficientCoins({
              cost: ackRes.cost || 3,
              action: "dm_unlock",
              wallet: ackRes.wallet || null,
              message: ackRes.message || ackRes.error,
            });
          } else {
            showChatToast(ackRes.error || "Could not send photo", true);
          }
        }
        loadContacts();
      },
    );
  } catch (err) {
    if (!replaceState?.targetBubble) {
      targetBubble.innerHTML = `<div class="upload-error">${esc(err.message || "Upload failed")}</div>`;
    } else {
      console.error("Image replace error:", err);
      showChatToast(err.message || "Failed to update image", true);
    }
  }
}

function sendGifMessage(gifUrl) {
  if (!activeChat?.username || !isSafeClientUrl(gifUrl)) return;
  stopLocalTyping();
  const time = clock();
  const activeReply = replyingTo ? { ...replyingTo } : null;
  clearReplyTarget();
  const optimistic = {
    text: gifUrl,
    time,
    msgType: "gif",
    type: "gif",
    ...(activeReply ? { replyTo: activeReply } : {}),
  };
  const bubble = renderBubble(optimistic, "sent");
  els.body.appendChild(bubble);
  scrollBottom();

  socket.emit(
    "message",
    {
      from: currentUser,
      to: activeChat.username,
      text: gifUrl,
      time,
      msgType: "gif",
      ...(activeReply ? { replyTo: activeReply } : {}),
    },
    (res) => {
      if (res?.ok && res.message?._id) {
        updateBubbleMetaInPlace(bubble, res.message, "sent");
        if (window.MMUNChatCache && activeChat?.username) {
          window.MMUNChatCache.upsertMessage(currentUser, "dm", activeChat.username, res.message);
        }
      } else if (res && res.ok === false) {
        bubble.remove();
        showChatToast(res.error || "Could not send GIF", true);
      }
      loadContacts();
    },
  );
}

async function fetchGifResults(reset = true) {
  if (!els.gifResultsGrid || gifState.loading) return;
  gifState.loading = true;
  if (reset) {
    gifState.nextPos = "";
    els.gifResultsGrid.innerHTML = "";
  }
  if (els.gifPickerStatus) {
    els.gifPickerStatus.textContent = "Loading GIFs...";
    els.gifPickerStatus.classList.remove("hidden");
  }
  try {
    const params = new URLSearchParams({ limit: "20" });
    if (gifState.query) params.set("q", gifState.query);
    if (!reset && gifState.nextPos) params.set("pos", gifState.nextPos);
    const res = await fetch(`/api/gifs?${params.toString()}`, { credentials: "include" });
    const json = await res.json().catch(() => ({}));
    if (!json.configured) {
      if (els.gifPickerStatus) {
        els.gifPickerStatus.textContent = json.message || "GIF search isn't configured yet. You can still upload any .gif file from your device.";
        els.gifPickerStatus.classList.remove("hidden");
      }
      els.gifLoadMoreBtn?.classList.add("hidden");
      return;
    }
    const items = Array.isArray(json.items) ? json.items : [];
    if (reset && items.length === 0) {
      if (els.gifPickerStatus) {
        els.gifPickerStatus.textContent = json.message || "No GIFs found. Try another search or upload a .gif file.";
        els.gifPickerStatus.classList.remove("hidden");
      }
      els.gifLoadMoreBtn?.classList.add("hidden");
      return;
    }
    els.gifPickerStatus?.classList.add("hidden");
    const frag = document.createDocumentFragment();
    items.forEach((item) => {
      if (!isSafeClientUrl(item.url)) return;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "gif-tile";
      btn.title = item.title || "Send GIF";
      btn.innerHTML = `<img src="${esc(item.previewUrl || item.url)}" alt="${esc(item.title || "GIF")}" loading="lazy">`;
      btn.addEventListener("click", () => {
        closeGifPicker();
        sendGifMessage(item.url);
      });
      frag.appendChild(btn);
    });
    els.gifResultsGrid.appendChild(frag);
    gifState.nextPos = String(json.nextPos || "");
    els.gifLoadMoreBtn?.classList.toggle("hidden", !gifState.nextPos);
  } catch {
    if (els.gifPickerStatus) {
      els.gifPickerStatus.textContent = "Couldn't load GIFs right now. Try again or upload a .gif file.";
      els.gifPickerStatus.classList.remove("hidden");
    }
  } finally {
    gifState.loading = false;
  }
}

function openGifPicker() {
  if (!els.gifPickerModal) return;
  els.gifPickerModal.classList.remove("hidden");
  if (els.gifSearchInput) {
    els.gifSearchInput.value = gifState.query;
    setTimeout(() => els.gifSearchInput?.focus(), 40);
  }
  if (!els.gifResultsGrid?.children.length) {
    fetchGifResults(true);
  }
}

function closeGifPicker() {
  els.gifPickerModal?.classList.add("hidden");
}

function setAvatarBackground(el, url) {
  if (!el) return;
  const clean = String(url || "").trim();
  if (clean) {
    el.style.backgroundImage = `url('${clean.replace(/'/g, "\\'")}')`;
    el.style.backgroundSize = "cover";
    el.style.backgroundPosition = "center";
  } else {
    el.style.backgroundImage = "";
  }
}

function stopToneLoop() {
  if (toneLoopTimer) {
    clearInterval(toneLoopTimer);
    toneLoopTimer = null;
  }
}

function playSingleToneBurst(freqs, durationSec, gainValue) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    if (!toneCtx) toneCtx = new AudioCtx();
    if (toneCtx.state === "suspended") {
      toneCtx.resume().catch(() => {});
    }
    const now = toneCtx.currentTime;
    const gain = toneCtx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.04);
    gain.gain.setValueAtTime(gainValue, now + Math.max(0.08, durationSec - 0.06));
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);
    gain.connect(toneCtx.destination);

    freqs.forEach((hz) => {
      const osc = toneCtx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, now);
      osc.connect(gain);
      osc.start(now);
      osc.stop(now + durationSec);
    });
  } catch {
    // Ignore autoplay-blocked audio context errors
  }
}

function startToneLoop(kind) {
  stopToneLoop();
  if (kind === "ringback") {
    playSingleToneBurst([440, 480], 1.1, 0.04);
    toneLoopTimer = setInterval(() => {
      if (callPhase === "calling" || callPhase === "ringing") {
        playSingleToneBurst([440, 480], 1.1, 0.04);
      } else {
        stopToneLoop();
      }
    }, 3400);
  } else if (kind === "incoming-fallback") {
    playSingleToneBurst([523.25, 659.25], 0.55, 0.07);
    toneLoopTimer = setInterval(() => {
      if (callPhase === "incoming") {
        playSingleToneBurst([523.25, 659.25], 0.55, 0.07);
      } else {
        stopToneLoop();
      }
    }, 2000);
  }
}

function startIncomingRingtone() {
  stopIncomingRingtone();
  ringtone.currentTime = 0;
  ringtone.play().catch(() => {
    startToneLoop("incoming-fallback");
  });
}

function stopIncomingRingtone() {
  try {
    ringtone.pause();
    ringtone.currentTime = 0;
  } catch {
    // ignore
  }
  stopToneLoop();
}

function startCallTimer() {
  if (callTimerInterval) return;
  callConnectedAt = Date.now();
  els.callAvatar?.classList.remove("pulsing");
  if (els.callTimer) {
    els.callTimer.textContent = "00:00";
    els.callTimer.classList.remove("hidden");
  }
  callTimerInterval = setInterval(() => {
    if (!callConnectedAt || !els.callTimer) return;
    const elapsed = Math.max(0, Math.floor((Date.now() - callConnectedAt) / 1000));
    const mins = String(Math.floor(elapsed / 60)).padStart(2, "0");
    const secs = String(elapsed % 60).padStart(2, "0");
    els.callTimer.textContent = `${mins}:${secs}`;
  }, 1000);
}

function stopCallTimer() {
  if (callTimerInterval) {
    clearInterval(callTimerInterval);
    callTimerInterval = null;
  }
  callConnectedAt = null;
  if (els.callTimer) {
    els.callTimer.textContent = "00:00";
    els.callTimer.classList.add("hidden");
  }
}

function resolveOfferWaiters(offerObj) {
  if (!offerWaiters.length) return;
  const list = [...offerWaiters];
  offerWaiters = [];
  list.forEach((fn) => fn(offerObj));
}

function waitForOffer(targetRoom, timeoutMs = 9000) {
  if (pendingCall?.offer && pendingCall.room === targetRoom) {
    return Promise.resolve(pendingCall.offer);
  }
  return new Promise((resolve) => {
    let settled = false;
    const onOffer = (offerObj) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      clearTimeout(retryTimer);
      resolve(offerObj);
    };
    offerWaiters.push(onOffer);

    const retryTimer = setTimeout(() => {
      if (!settled && targetRoom) {
        socket.emit("request-call-offer", { room: targetRoom, action: "accept" });
        socket.emit("request-fresh-offer", { room: targetRoom });
      }
    }, 2200);

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      offerWaiters = offerWaiters.filter((fn) => fn !== onOffer);
      resolve(null);
    }, timeoutMs);
  });
}

function syncMediaControlsUI(mode) {
  const micTrack = localStream?.getAudioTracks?.()[0];
  const camTrack = localStream?.getVideoTracks?.()[0];
  if (els.toggleMic) {
    const micOn = micTrack ? micTrack.enabled : true;
    els.toggleMic.classList.toggle("muted", !micOn);
    const icon = els.toggleMic.querySelector(".material-symbols-outlined");
    if (icon) icon.textContent = micOn ? "mic" : "mic_off";
  }
  if (els.toggleCam) {
    els.toggleCam.classList.toggle("hidden", mode !== "video");
    const camOn = camTrack ? camTrack.enabled : true;
    els.toggleCam.classList.toggle("muted", !camOn);
    const icon = els.toggleCam.querySelector(".material-symbols-outlined");
    if (icon) icon.textContent = camOn ? "videocam" : "videocam_off";
  }
}

function requestAndroidMediaPermissions(mode) {
  const bridge = window.AndroidInterface;
  if (!bridge) return false;
  try {
    if (typeof bridge.requestMediaPermissions === "function") {
      bridge.requestMediaPermissions(mode === "video" ? "video" : "audio");
      return true;
    }
    if (typeof bridge.requestCallPermissions === "function") {
      bridge.requestCallPermissions(mode === "video" ? "video" : "audio");
      return true;
    }
    if (typeof bridge.requestAudioAndCameraPermission === "function") {
      bridge.requestAudioAndCameraPermission();
      return true;
    }
    if (typeof bridge.requestPermissions === "function") {
      bridge.requestPermissions(mode === "video" ? "camera,microphone" : "microphone");
      return true;
    }
  } catch (err) {
    console.warn("Android permission bridge call failed:", err);
  }
  return false;
}

async function getMediaPermissionStates(mode) {
  const states = { mic: "prompt", cam: mode === "video" ? "prompt" : "granted" };
  if (!navigator.permissions?.query) return states;
  try {
    const micPerm = await navigator.permissions.query({ name: "microphone" });
    states.mic = micPerm.state;
  } catch {
    // Safari / WebView may not support querying microphone permission
  }
  if (mode === "video") {
    try {
      const camPerm = await navigator.permissions.query({ name: "camera" });
      states.cam = camPerm.state;
    } catch {
      // ignore unsupported camera permission query
    }
  }
  return states;
}

function syncCallOverlayMode(mode) {
  els.callOverlay?.classList.toggle("video-mode", mode === "video");
}

function hideCallPermissionPrompt() {
  pendingPermissionAction = null;
  if (els.permissionHint) {
    els.permissionHint.textContent = "";
    els.permissionHint.classList.add("hidden");
  }
  els.enableMediaBtn?.classList.add("hidden");
}

async function showCallPermissionPrompt(actionType, mode, err) {
  pendingPermissionAction = { type: actionType, mode };
  syncCallOverlayMode(mode);
  els.callAvatar?.classList.remove("pulsing", "hidden");
  els.callOverlay.classList.add("active");
  window.MMUNAndroid?.updateBorderRadius(false, 300);
  window.MMUNAndroid?.setSwipeRefreshEnabled(false);

  const needText = mode === "video" ? "Camera & microphone" : "Microphone";
  const states = await getMediaPermissionStates(mode);
  const isBlocked = states.mic === "denied" || (mode === "video" && states.cam === "denied");
  const isUnsupported = err?.code === "INSECURE_OR_UNSUPPORTED";

  if (isUnsupported) {
    els.callStatus.textContent = "Media access unavailable here";
    if (els.permissionHint) {
      els.permissionHint.textContent =
        "Calls require HTTPS and camera/microphone support in your browser or app.";
      els.permissionHint.classList.remove("hidden");
    }
    if (els.enableMediaBtn) {
      els.enableMediaBtn.textContent = "Try Again";
      els.enableMediaBtn.classList.remove("hidden");
    }
    return;
  }

  if (isBlocked) {
    els.callStatus.textContent = `${needText} blocked`;
    if (els.permissionHint) {
      els.permissionHint.textContent = window.AndroidInterface
        ? `Allow ${needText.toLowerCase()} in Android App Settings > MMUN > Permissions, then tap Request & Retry.`
        : `Allow ${needText.toLowerCase()} in your browser/site permissions, then tap Request & Retry.`;
      els.permissionHint.classList.remove("hidden");
    }
    if (els.enableMediaBtn) {
      els.enableMediaBtn.textContent = "Request & Retry";
      els.enableMediaBtn.classList.remove("hidden");
    }
    return;
  }

  els.callStatus.textContent = `${needText} permission needed`;
  if (els.permissionHint) {
    els.permissionHint.textContent = `Tap below to allow ${needText.toLowerCase()} access for this call.`;
    els.permissionHint.classList.remove("hidden");
  }
  if (els.enableMediaBtn) {
    els.enableMediaBtn.textContent =
      actionType === "accept"
        ? `Allow ${mode === "video" ? "Camera & Mic" : "Mic"} & Join`
        : `Allow ${mode === "video" ? "Camera & Mic" : "Mic"} & Call`;
    els.enableMediaBtn.classList.remove("hidden");
  }
}

async function ensureLocalStream(mode) {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
    const unsupportedErr = new Error("getUserMedia unavailable");
    unsupportedErr.code = "INSECURE_OR_UNSUPPORTED";
    unsupportedErr.name = "NotAllowedError";
    throw unsupportedErr;
  }
  requestAndroidMediaPermissions(mode);
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  localStream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: mode === "video",
  });
  hideCallPermissionPrompt();
  syncCallOverlayMode(mode);
  els.localVideo.srcObject = mode === "video" ? localStream : null;
  els.callVideoStage?.classList.toggle("hidden", mode !== "video");
  els.localVideo.classList.toggle("hidden", mode !== "video");
  els.remoteVideo.classList.toggle("hidden", mode !== "video");
  syncMediaControlsUI(mode);
}

function createPeerConnection(mode) {
  callMode = mode;
  if (pc) {
    try {
      pc.close();
    } catch {
      // ignore
    }
    pc = null;
  }
  if (remoteStream) remoteStream.getTracks().forEach((t) => t.stop());
  remoteStream = new MediaStream();
  pc = new RTCPeerConnection(ICE_CONFIG);

  pc.ontrack = (e) => {
    if (callTimeout) clearTimeout(callTimeout);
    stopToneLoop();
    const tracks = e.streams?.[0] ? e.streams[0].getTracks() : (e.track ? [e.track] : []);
    tracks.forEach((track) => {
      if (!remoteStream.getTracks().find((t) => t.id === track.id)) {
        remoteStream.addTrack(track);
      }
    });
    els.remoteAudio.srcObject = remoteStream;
    els.remoteAudio.play().catch(() => {});
    if (mode === "video") {
      els.remoteVideo.srcObject = remoteStream;
      els.remoteVideo.onplaying = () => {
        els.callAvatar?.classList.add("hidden");
      };
      els.remoteVideo.play().catch(() => {});
      if (e.track?.kind === "video" || remoteStream.getVideoTracks().length > 0) {
        els.callAvatar?.classList.add("hidden");
      }
    }
    callPhase = "connected";
    els.callStatus.textContent = "Connected";
    startCallTimer();
  };

  pc.onicecandidate = (e) => {
    if (e.candidate && room) {
      socket.emit("ice-candidate", { room, candidate: e.candidate });
    }
  };

  pc.onconnectionstatechange = () => {
    if (!pc) return;
    switch (pc.connectionState) {
      case "connected":
        if (callTimeout) clearTimeout(callTimeout);
        stopToneLoop();
        callPhase = "connected";
        els.callStatus.textContent = "Connected";
        if (callMode === "video") {
          els.callAvatar?.classList.add("hidden");
        }
        startCallTimer();
        break;
      case "disconnected":
        els.callStatus.textContent = "Reconnecting...";
        break;
      case "failed":
        els.callStatus.textContent = "Connection lost - reconnecting...";
        if (typeof pc.restartIce === "function") {
          try {
            pc.restartIce();
          } catch {
            // ignore
          }
        }
        setTimeout(() => {
          if (pc && pc.connectionState === "failed") endCall(true);
        }, 5000);
        break;
      case "closed":
        els.callStatus.textContent = "Call ended";
        break;
    }
  };

  pc.oniceconnectionstatechange = () => {
    if (!pc) return;
    switch (pc.iceConnectionState) {
      case "connected":
      case "completed":
        if (callTimeout) clearTimeout(callTimeout);
        stopToneLoop();
        callPhase = "connected";
        els.callStatus.textContent = "Connected";
        startCallTimer();
        break;
      case "checking":
        if (callPhase !== "connected") {
          els.callStatus.textContent = "Connecting...";
        }
        break;
      case "disconnected":
        els.callStatus.textContent = "Network unstable";
        break;
      case "failed":
        els.callStatus.textContent = "Network connection failed";
        break;
    }
  };

  pc.onicecandidateerror = (event) => {
    console.warn("ICE candidate error:", event.errorCode, event.errorText);
  };
}

async function flushPendingIceCandidates() {
  if (!pc || !pc.remoteDescription || !pendingIceCandidates.length) return;
  const queued = [...pendingIceCandidates];
  pendingIceCandidates = [];

  for (const candidate of queued) {
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (err) {
      console.warn("Failed to apply queued ICE candidate", err);
    }
  }
}

async function startCall(mode) {
  if (!activeChat?.username || !room || callPhase !== "idle") return;
  await attemptCall(mode);
}

async function attemptCall(mode) {
  callPhase = "calling";
  callMode = mode;
  pendingIceCandidates = [];
  hideCallPermissionPrompt();
  syncCallOverlayMode(mode);
  els.callAvatar?.classList.remove("hidden");
  els.callAvatar?.classList.add("pulsing");
  setAvatarBackground(els.callAvatar, activeChat?.profileLink);
  els.callTitle.textContent = `${mode === "video" ? "Video" : "Voice"} call with ${activeChat.username}`;
  els.callStatus.textContent = "Calling...";
  els.callOverlay.classList.add("active");
  window.MMUNAndroid?.updateBorderRadius(false, 300);
  window.MMUNAndroid?.setSwipeRefreshEnabled(false);

  try {
    if (callTimeout) clearTimeout(callTimeout);

    await ensureLocalStream(mode);
    createPeerConnection(mode);
    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    socket.emit("join-room", room);
    socket.emit("video-offer", {
      room,
      offer,
      to: activeChat.username,
      from: currentUser,
      mediaType: mode,
    });
    startToneLoop("ringback");

    callTimeout = setTimeout(() => {
      if (callPhase === "calling" || callPhase === "ringing") {
        stopToneLoop();
        els.callStatus.textContent = "No answer";
        setTimeout(() => endCall(true), 1400);
      }
    }, CALL_TIMEOUT_MS);
  } catch (err) {
    console.error("Call start error:", err);
    stopToneLoop();
    if (
      err.name === "NotAllowedError" ||
      err.name === "PermissionDeniedError" ||
      err.code === "INSECURE_OR_UNSUPPORTED"
    ) {
      await showCallPermissionPrompt("outgoing", mode, err);
      return;
    }
    if (err.name === "NotFoundError") {
      els.callStatus.textContent = "No camera/microphone found";
    } else if (err.name === "NotReadableError") {
      els.callStatus.textContent = "Device already in use";
    } else {
      els.callStatus.textContent = "Failed to start call";
    }
    setTimeout(() => endCall(false), 1800);
  }
}

async function acceptPendingCall() {
  if (!pendingCall) return;

  stopIncomingRingtone();
  els.incoming.classList.remove("active");
  hideCallPermissionPrompt();

  const targetCall = { ...pendingCall };
  room = targetCall.room;
  callMode = targetCall.mediaType || "audio";
  callPhase = "accepting";
  autoAcceptPendingRoom = "";

  els.callAvatar?.classList.remove("hidden");
  els.callAvatar?.classList.add("pulsing");
  syncCallOverlayMode(callMode);
  setAvatarBackground(els.callAvatar, targetCall.callerAvatar || activeChat?.profileLink);
  els.callTitle.textContent = `${callMode === "video" ? "Video" : "Voice"} call with ${targetCall.from}`;
  els.callStatus.textContent = "Connecting...";
  els.callOverlay.classList.add("active");
  window.MMUNAndroid?.updateBorderRadius(false, 300);
  window.MMUNAndroid?.setSwipeRefreshEnabled(false);

  try {
    await ensureLocalStream(callMode);
  } catch (err) {
    console.error("Media permission error on accept:", err);
    if (
      err.name === "NotAllowedError" ||
      err.name === "PermissionDeniedError" ||
      err.code === "INSECURE_OR_UNSUPPORTED"
    ) {
      await showCallPermissionPrompt("accept", callMode, err);
      return;
    }
    els.callStatus.textContent =
      err.name === "NotFoundError"
        ? "No camera/microphone found"
        : "Device unavailable for call";
    setTimeout(() => endCall(true), 1800);
    return;
  }

  try {
    createPeerConnection(callMode);
    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

    let offerToUse = pendingCall?.offer || targetCall.offer;
    if (!offerToUse) {
      els.callStatus.textContent = "Waiting for caller...";
      socket.emit("request-call-offer", { room, action: "accept" });
      offerToUse = await waitForOffer(room, 9000);
      if (!offerToUse) {
        els.callStatus.textContent = "Call ended before connecting";
        setTimeout(() => endCall(false), 1500);
        return;
      }
    }

    await pc.setRemoteDescription(new RTCSessionDescription(offerToUse));
    await flushPendingIceCandidates();

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);

    callPhase = "connecting";
    els.callStatus.textContent = "Connecting...";

    socket.emit("join-room", room);
    socket.emit("video-answer", {
      room,
      answer,
      mediaType: callMode,
    });

    pendingCall = null;
  } catch (err) {
    console.error("Accept call error:", err);
    els.callStatus.textContent = "Failed to connect call";
    setTimeout(() => endCall(true), 1800);
  }
}

function endCall(emitLeave = true) {
  if (callPhase === "ending") return;
  callPhase = "ending";
  const roomToLeave = room || pendingCall?.room || "";

  if (callTimeout) {
    clearTimeout(callTimeout);
    callTimeout = null;
  }
  stopCallTimer();
  stopIncomingRingtone();
  resolveOfferWaiters(null);
  hideCallPermissionPrompt();

  els.callAvatar?.classList.remove("pulsing", "hidden");
  els.incoming.classList.remove("active");
  els.callOverlay.classList.remove("active", "video-mode");
  window.MMUNAndroid?.updateBorderRadius(true, 500);
  window.MMUNAndroid?.setSwipeRefreshEnabled(true);
  els.callVideoStage?.classList.add("hidden");

  if (pc) {
    try {
      pc.close();
    } catch {
      // ignore
    }
    pc = null;
  }

  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }

  if (remoteStream) {
    remoteStream.getTracks().forEach((t) => t.stop());
    remoteStream = null;
  }

  pendingCall = null;
  autoAcceptPendingRoom = "";
  pendingIceCandidates = [];
  els.localVideo.srcObject = null;
  els.remoteVideo.srcObject = null;
  els.remoteAudio.srcObject = null;

  if (emitLeave && roomToLeave) {
    socket.emit("user-left", { room: roomToLeave });
  }
  callPhase = "idle";
  loadCallHistory().catch(() => {});
}

async function handleDeepLinkCall() {
  const urlParams = new URLSearchParams(window.location.search);

  const userFromUrl = urlParams.get("user")?.trim() || "";
  const roomFromUrl = urlParams.get("room")?.trim() || "";
  const mediaTypeFromUrl = urlParams.get("mediaType") === "video" ? "video" : "audio";
  const action = urlParams.get("action")?.trim() || "";
  const callStatus = urlParams.get("callStatus")?.trim() || "";

  if (!userFromUrl && !roomFromUrl && !callStatus) return;

  window.history.replaceState({}, document.title, "/chats");

  if (userFromUrl) {
    const existing = contacts.find(
      (c) => String(c.username || "").toLowerCase() === userFromUrl.toLowerCase(),
    );
    await openChat(
      existing || {
        username: userFromUrl,
        profileLink: "",
        slogan: "",
      },
    );
  }

  if (callStatus === "missed" || callStatus === "declined") {
    const notice = document.createElement("div");
    notice.className = "chat-state";
    notice.style.cssText =
      "text-align:center;color:#ffb4a2;background:rgba(198,40,40,0.18);margin:8px auto;max-width:260px;font-size:0.82rem;";
    notice.textContent =
      callStatus === "declined"
        ? "Call declined"
        : `Missed call${userFromUrl ? ` from ${userFromUrl}` : ""}`;
    els.body?.appendChild(notice);
    scrollBottom();
    return;
  }

  if (!roomFromUrl || (action !== "join-call" && action !== "accept")) return;

  room = roomFromUrl;
  callMode = mediaTypeFromUrl;

  pendingCall = {
    offer: null,
    from: userFromUrl || "Caller",
    room: roomFromUrl,
    mediaType: mediaTypeFromUrl,
    callerAvatar: activeChat?.profileLink || "",
  };

  socket.emit("join-room", roomFromUrl);
  socket.emit("request-call-offer", { room: roomFromUrl, action });

  if (action === "accept") {
    autoAcceptPendingRoom = roomFromUrl;
    await acceptPendingCall();
    return;
  }

  callPhase = "incoming";
  startIncomingRingtone();
  setAvatarBackground(els.incomingAvatar, activeChat?.profileLink);
  if (els.incomingBadge) {
    els.incomingBadge.textContent =
      mediaTypeFromUrl === "video" ? "Incoming Video Call" : "Incoming Voice Call";
  }
  els.incomingText.textContent = userFromUrl || "Incoming call";
  els.incoming.classList.add("active");
}

function openUserProfile(username) {
  const target = String(username || "").trim();
  if (!target) return;
  if (typeof window.openMMUNProfile === "function") {
    window.openMMUNProfile(target);
    return;
  }
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/user";
  form.innerHTML = `<input type="hidden" name="username" value="${esc(target)}">`;
  document.body.appendChild(form);
  form.submit();
}

function formatRelativeStamp(dateLike) {
  if (!dateLike) return "";
  const ts = new Date(dateLike).getTime();
  if (Number.isNaN(ts)) return "";
  const diffMs = Math.max(0, Date.now() - ts);
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffMinutes = Math.floor(diffMs / (1000 * 60));
  if (diffDays > 0) return diffDays === 1 ? "Yesterday" : `${diffDays}d ago`;
  if (diffHours > 0) return `${diffHours}h ago`;
  if (diffMinutes > 0) return `${diffMinutes}m ago`;
  return "Just now";
}

function getSafeAvatarUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url || url.endsWith("/defaultProfile.png") || url === "/Assets/media/defaultProfile.png") {
    return "";
  }
  return url;
}

function getMoodClass(theme) {
  return STATUS_THEME_NAMES.has(theme) ? `theme-${theme}` : "theme-midnight-cyan";
}

function showStatusComposerError(message) {
  if (!els.statusComposerError) return;
  if (!message) {
    els.statusComposerError.textContent = "";
    els.statusComposerError.classList.add("hidden");
    return;
  }
  els.statusComposerError.textContent = message;
  els.statusComposerError.classList.remove("hidden");
}

function resetStatusComposer(collapseDrawer = false) {
  if (els.statusTextInput) els.statusTextInput.value = "";
  statusesState.selectedFile = null;
  pendingDropMediaUrl = "";
  pendingDropSourceMsgId = "";
  if (els.statusMediaInput) els.statusMediaInput.value = "";
  if (els.statusMediaPreviewImg) els.statusMediaPreviewImg.src = "";
  els.statusMediaPreviewWrap?.classList.add("hidden");
  showStatusComposerError("");
  if (collapseDrawer) {
    els.statusComposerDrawer?.classList.add("hidden");
  }
}

function renderStatusPostAsBar() {
  const bar = els.statusPostAsBar;
  if (!bar) return;
  const adminGroups = (Array.isArray(myGroupsCache) ? myGroupsCache : []).filter((g) => Boolean(g?.isAdmin && g?._id));
  if (!adminGroups.length) {
    statusesState.postTargetGroupId = "";
    bar.innerHTML = "";
    bar.classList.add("hidden");
    return;
  }
  if (
    statusesState.postTargetGroupId &&
    !adminGroups.some((g) => String(g._id) === String(statusesState.postTargetGroupId))
  ) {
    statusesState.postTargetGroupId = "";
  }
  bar.classList.remove("hidden");
  bar.innerHTML = `
    <span class="status-post-as-label">Post as:</span>
    <button type="button" class="status-post-as-chip ${!statusesState.postTargetGroupId ? "active" : ""}" data-target-group="">
      <span class="material-symbols-outlined mmun-svg-icon" style="font-size:14px;--mmun-icon:url(/Assets/navbutton-svgs/person.svg)" data-icon="person" aria-hidden="true"></span>
      <span>My Status</span>
    </button>
    ${adminGroups
      .map(
        (g) => `
      <button type="button" class="status-post-as-chip ${String(statusesState.postTargetGroupId) === String(g._id) ? "active" : ""}" data-target-group="${esc(g._id)}">
        <span class="material-symbols-outlined mmun-svg-icon" style="font-size:14px;--mmun-icon:url(/Assets/navbutton-svgs/groups.svg)" data-icon="groups" aria-hidden="true"></span>
        <span>${esc(g.name || "Group")}</span>
      </button>`,
      )
      .join("")}
  `;
  bar.querySelectorAll(".status-post-as-chip").forEach((btn) => {
    btn.addEventListener("click", () => {
      statusesState.postTargetGroupId = btn.dataset.targetGroup || "";
      renderStatusPostAsBar();
    });
  });
}

function openStatusComposer(targetGroupId = "") {
  if (!els.statusComposerDrawer) return;
  if (targetGroupId !== null && targetGroupId !== undefined) {
    statusesState.postTargetGroupId = String(targetGroupId || "");
  }
  renderStatusPostAsBar();
  els.statusComposerDrawer.classList.remove("hidden");
  showStatusComposerError("");
  els.statusTextInput?.focus();
}

function toggleStatusComposer() {
  if (!els.statusComposerDrawer) return;
  const willOpen = els.statusComposerDrawer.classList.contains("hidden");
  if (willOpen) renderStatusPostAsBar();
  els.statusComposerDrawer.classList.toggle("hidden", !willOpen);
  if (willOpen) {
    showStatusComposerError("");
    els.statusTextInput?.focus();
  }
}

function setStatusComposerTheme(theme) {
  const safeTheme = STATUS_THEME_NAMES.has(theme) ? theme : "midnight-cyan";
  statusesState.selectedTheme = safeTheme;
  if (els.statusComposerPreview) {
    els.statusComposerPreview.className = `status-composer-stage theme-${safeTheme}`;
  }
  els.statusThemeSwatches?.querySelectorAll("[data-bg-theme]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.bgTheme === safeTheme);
  });
}

function syncStatusDeleteArm(armed) {
  statusesState.deleteArmed = Boolean(armed);
  if (statusDeleteArmTimer) {
    clearTimeout(statusDeleteArmTimer);
    statusDeleteArmTimer = null;
  }
  if (!els.statusViewerDeleteBtn) return;
  const icon = els.statusViewerDeleteBtn.querySelector(".material-symbols-outlined");
  if (armed) {
    if (icon) icon.textContent = "delete_forever";
    els.statusViewerDeleteBtn.title = "Tap again to delete";
    els.statusViewerDeleteBtn.setAttribute("aria-label", "Confirm delete status");
    statusDeleteArmTimer = setTimeout(() => {
      syncStatusDeleteArm(false);
    }, 3200);
  } else {
    if (icon) icon.textContent = "delete";
    els.statusViewerDeleteBtn.title = "Delete status";
    els.statusViewerDeleteBtn.setAttribute("aria-label", "Delete status");
  }
}

function closeStatusViewer() {
  syncStatusDeleteArm(false);
  statusesState.viewerGroups = [];
  statusesState.viewerGroupIdx = -1;
  statusesState.viewerStoryIdx = 0;
  els.statusViewerModal?.classList.add("hidden");
  if (els.statusViewerImg) els.statusViewerImg.src = "";
}

function markViewedInState(story) {
  if (!story || story.isMine || story.viewedByMe) return;
  story.viewedByMe = true;
  const group = statusesState.viewerGroups[statusesState.viewerGroupIdx];
  if (group && Array.isArray(group.stories)) {
    group.hasUnviewed = group.stories.some((s) => !s.viewedByMe);
  }
  if (group?.targetType === "group" && group.groupId) {
    const masterG = statusesState.groupStatuses.find(
      (g) => String(g.groupId || "") === String(group.groupId),
    );
    if (masterG) {
      const targetStory = masterG.stories?.find((s) => s.id === story.id);
      if (targetStory) targetStory.viewedByMe = true;
      masterG.hasUnviewed = Boolean(masterG.stories?.some((s) => !s.viewedByMe));
    }
    const gItem = myGroupsCache.find((g) => String(g._id) === String(group.groupId));
    if (gItem) {
      gItem.hasUnviewedStatus = Boolean(masterG?.hasUnviewed);
      renderMyGroupsList();
    }
  } else {
    const masterGroup = statusesState.groups.find(
      (g) => String(g.username || "").toLowerCase() === String(group?.username || "").toLowerCase(),
    );
    if (masterGroup) {
      const targetStory = masterGroup.stories?.find((s) => s.id === story.id);
      if (targetStory) targetStory.viewedByMe = true;
      masterGroup.hasUnviewed = Boolean(masterGroup.stories?.some((s) => !s.viewedByMe));
    }
  }
  renderUpdatesList();
  fetch(`/api/statuses/${encodeURIComponent(story.id)}/view`, {
    method: "POST",
    credentials: "include",
  }).catch(() => {});
}

function renderStatusViewer() {
  const group = statusesState.viewerGroups[statusesState.viewerGroupIdx];
  const story = group?.stories?.[statusesState.viewerStoryIdx];
  if (!group || !story) {
    closeStatusViewer();
    return;
  }

  syncStatusDeleteArm(false);

  if (els.statusViewerStage) {
    els.statusViewerStage.className = `status-viewer-card ${getMoodClass(story.bgTheme)}`;
  }

  if (els.statusViewerBars) {
    els.statusViewerBars.innerHTML = group.stories
      .map((_, idx) => {
        const cls =
          idx < statusesState.viewerStoryIdx
            ? "is-done"
            : idx === statusesState.viewerStoryIdx
              ? "is-active"
              : "";
        return `<div class="status-viewer-bar ${cls}"></div>`;
      })
      .join("");
  }

  const isGroupStory = story.targetType === "group" || group.targetType === "group";
  const avatar = getSafeAvatarUrl(
    isGroupStory ? (group.groupIcon || group.avatar || story.authorAvatar) : (story.authorAvatar || group.avatar),
  );
  const displayName = isGroupStory
    ? (group.groupName || story.groupName || group.username || "Group")
    : story.isMine
      ? "My Status"
      : group.username || "Campus Peer";
  const initial = esc((displayName || "M").charAt(0).toUpperCase());

  if (els.statusViewerAvatar) {
    if (avatar && window.MMUNChatCache) {
      window.MMUNChatCache.hydrateBgEl(els.statusViewerAvatar, avatar);
    } else {
      els.statusViewerAvatar.style.backgroundImage = avatar ? `url('${avatar}')` : "";
    }
    els.statusViewerAvatar.textContent = avatar ? "" : initial;
  }
  if (els.statusViewerUsername) {
    els.statusViewerUsername.innerHTML = isGroupStory
      ? `${esc(displayName)} <span class="status-group-tag">Group</span>`
      : esc(displayName);
  }
  if (els.statusViewerTime) {
    const rel = formatRelativeStamp(story.createdAt) || "Just now";
    els.statusViewerTime.textContent =
      isGroupStory && story.postedBy ? `${rel} • by @${story.postedBy}` : rel;
  }

  if (els.statusViewerImg) {
    if (story.mediaUrl) {
      if (window.MMUNChatCache) {
        window.MMUNChatCache.hydrateImageEl(els.statusViewerImg, story.mediaUrl);
      } else {
        els.statusViewerImg.src = story.mediaUrl;
      }
      els.statusViewerImg.classList.remove("hidden");
    } else {
      els.statusViewerImg.src = "";
      els.statusViewerImg.classList.add("hidden");
    }
  }

  if (els.statusViewerText) {
    const caption = String(story.text || "").trim();
    els.statusViewerText.textContent = caption;
    els.statusViewerText.classList.toggle("hidden", !caption);
  }

  const canDelete = Boolean(story.canDelete || story.isMine);
  els.statusViewerDeleteBtn?.classList.toggle("hidden", !canDelete);

  if (story.isMine || isGroupStory && canDelete) {
    els.statusViewerViewsChip?.classList.remove("hidden");
    if (els.statusViewerViewsCount) {
      const views = Number(story.viewCount || 0);
      els.statusViewerViewsCount.textContent = `${views} view${views === 1 ? "" : "s"}`;
    }
  } else {
    els.statusViewerViewsChip?.classList.add("hidden");
  }

  if (els.statusViewerReplyBtn) {
    const icon = els.statusViewerReplyBtn.querySelector(".material-symbols-outlined");
    const label = els.statusViewerReplyBtn.querySelector("span:last-child");
    if (isGroupStory) {
      els.statusViewerReplyBtn.classList.remove("hidden");
      if (icon) icon.textContent = "groups";
      if (label) label.textContent = "Open Group";
    } else if (!story.isMine) {
      els.statusViewerReplyBtn.classList.remove("hidden");
      if (icon) icon.textContent = "chat";
      if (label) label.textContent = "Message";
    } else {
      els.statusViewerReplyBtn.classList.add("hidden");
    }
  }

  els.statusViewerModal?.classList.remove("hidden");
  markViewedInState(story);
}

function openStatusViewer(groupsList, groupIndex = 0, storyIndex = null) {
  const validGroups = (Array.isArray(groupsList) ? groupsList : []).filter(
    (g) => Array.isArray(g?.stories) && g.stories.length > 0,
  );
  if (!validGroups.length || groupIndex < 0 || groupIndex >= validGroups.length) return;
  const chosenGroup = validGroups[groupIndex];
  let resolvedStoryIdx = 0;
  if (typeof storyIndex === "number" && storyIndex >= 0 && storyIndex < chosenGroup.stories.length) {
    resolvedStoryIdx = storyIndex;
  } else {
    const firstUnviewed = chosenGroup.stories.findIndex((s) => !s.viewedByMe);
    resolvedStoryIdx = firstUnviewed >= 0 ? firstUnviewed : 0;
  }
  statusesState.viewerGroups = validGroups;
  statusesState.viewerGroupIdx = groupIndex;
  statusesState.viewerStoryIdx = resolvedStoryIdx;
  renderStatusViewer();
}

async function fetchStatusesSnapshot(force = false) {
  const isFresh = statusesState.loaded && Date.now() - statusesState.lastFetchedAt < 15000;
  if (!force && isFresh) {
    return statusesState;
  }
  if (statusesFetchPromise && !force) {
    return statusesFetchPromise;
  }
  statusesFetchPromise = (async () => {
    try {
      const res = await fetch("/api/statuses", { credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json().catch(() => ({}));
      if (data.currentUser) statusesState.currentUser = data.currentUser;
      statusesState.myStories = Array.isArray(data.myStories) ? data.myStories : [];
      statusesState.groups = Array.isArray(data.groups) ? data.groups : [];
      statusesState.groupStatuses = Array.isArray(data.groupStatuses) ? data.groupStatuses : [];
      statusesState.loaded = true;
      statusesState.lastFetchedAt = Date.now();
    } catch (err) {
      console.error("Failed to fetch statuses snapshot:", err);
    } finally {
      statusesFetchPromise = null;
    }
    return statusesState;
  })();
  return statusesFetchPromise;
}

async function openContactStatus(username) {
  const rawName = String(username || "").trim();
  const target = rawName.toLowerCase();
  if (!target) return;

  const isSelf = target === String(currentUser || "").trim().toLowerCase();
  const findGroupIdx = () =>
    (Array.isArray(statusesState.groups) ? statusesState.groups : []).findIndex(
      (g) => String(g?.username || "").trim().toLowerCase() === target && Array.isArray(g.stories) && g.stories.length > 0,
    );

  if (isSelf) {
    if (!statusesState.myStories.length) {
      await fetchStatusesSnapshot(false);
    }
    if (statusesState.myStories.length > 0) {
      const myDisplayName = statusesState.currentUser || currentUser || rawName;
      openStatusViewer(
        [
          {
            username: myDisplayName,
            avatar: statusesState.myStories[0]?.authorAvatar || "/Assets/media/defaultProfile.png",
            isMine: true,
            hasUnviewed: false,
            stories: statusesState.myStories,
          },
        ],
        0,
        0,
      );
      return;
    }
    openUserProfile(rawName);
    return;
  }

  let idx = findGroupIdx();
  if (idx < 0) {
    await fetchStatusesSnapshot(true);
    idx = findGroupIdx();
  }
  if (idx >= 0) {
    openStatusViewer(statusesState.groups, idx);
    return;
  }
  openUserProfile(rawName);
}

async function openGroupStatus(groupId) {
  const gid = String(groupId || "").trim();
  if (!gid) return;
  const findIdx = () =>
    (Array.isArray(statusesState.groupStatuses) ? statusesState.groupStatuses : []).findIndex(
      (g) => String(g?.groupId || "") === gid && Array.isArray(g.stories) && g.stories.length > 0,
    );

  let idx = findIdx();
  if (idx < 0) {
    await fetchStatusesSnapshot(true);
    idx = findIdx();
  }
  if (idx >= 0) {
    openStatusViewer(statusesState.groupStatuses, idx);
    return;
  }
  window.location.href = `/groupChats/${encodeURIComponent(gid)}`;
}

function stepStatusViewer(delta) {
  if (!statusesState.viewerGroups.length || statusesState.viewerGroupIdx < 0) return;
  const curGroup = statusesState.viewerGroups[statusesState.viewerGroupIdx];
  if (!curGroup) {
    closeStatusViewer();
    return;
  }

  const nextStoryIdx = statusesState.viewerStoryIdx + delta;
  if (nextStoryIdx >= 0 && nextStoryIdx < curGroup.stories.length) {
    statusesState.viewerStoryIdx = nextStoryIdx;
    renderStatusViewer();
    return;
  }

  const nextGroupIdx = statusesState.viewerGroupIdx + (delta > 0 ? 1 : -1);
  if (nextGroupIdx >= 0 && nextGroupIdx < statusesState.viewerGroups.length) {
    const targetGroup = statusesState.viewerGroups[nextGroupIdx];
    statusesState.viewerGroupIdx = nextGroupIdx;
    statusesState.viewerStoryIdx = delta > 0 ? 0 : Math.max(0, targetGroup.stories.length - 1);
    renderStatusViewer();
    return;
  }

  closeStatusViewer();
}

async function deleteActiveViewedStatus() {
  const group = statusesState.viewerGroups[statusesState.viewerGroupIdx];
  const story = group?.stories?.[statusesState.viewerStoryIdx];
  if (!story || !(story.canDelete || story.isMine)) return;
  if (!statusesState.deleteArmed) {
    syncStatusDeleteArm(true);
    return;
  }
  syncStatusDeleteArm(false);
  try {
    if (els.statusViewerDeleteBtn) els.statusViewerDeleteBtn.disabled = true;
    const res = await fetch(`/api/statuses/${encodeURIComponent(story.id)}`, {
      method: "DELETE",
      credentials: "include",
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || "Could not delete status");
    }
    if (story.targetType === "group" && story.groupId) {
      const masterG = statusesState.groupStatuses.find(
        (g) => String(g.groupId || "") === String(story.groupId),
      );
      if (masterG) {
        masterG.stories = (masterG.stories || []).filter((s) => s.id !== story.id);
        if (!masterG.stories.length) {
          statusesState.groupStatuses = statusesState.groupStatuses.filter(
            (g) => String(g.groupId || "") !== String(story.groupId),
          );
        }
      }
      loadMyGroups();
    } else {
      statusesState.myStories = statusesState.myStories.filter((s) => s.id !== story.id);
    }
    group.stories = group.stories.filter((s) => s.id !== story.id);
    if (!group.stories.length) {
      closeStatusViewer();
    } else {
      statusesState.viewerStoryIdx = Math.min(
        statusesState.viewerStoryIdx,
        group.stories.length - 1,
      );
      renderStatusViewer();
    }
    renderUpdatesList();
  } catch (err) {
    console.error("Delete status error:", err);
  } finally {
    if (els.statusViewerDeleteBtn) els.statusViewerDeleteBtn.disabled = false;
  }
}

async function submitNewStatus() {
  if (statusesState.posting) return;
  const text = String(els.statusTextInput?.value || "").trim();
  const file = statusesState.selectedFile;

  if (!text && !file && !pendingDropMediaUrl) {
    showStatusComposerError("Write a status or attach a photo first.");
    return;
  }

  showStatusComposerError("");
  statusesState.posting = true;
  if (els.statusPostSubmitBtn) {
    els.statusPostSubmitBtn.disabled = true;
    const label = els.statusPostSubmitBtn.querySelector("span:last-child");
    if (label) label.textContent = "Posting...";
  }

  try {
    const formData = new FormData();
    formData.append("text", text);
    formData.append("bgTheme", statusesState.selectedTheme || "midnight-cyan");
    if (statusesState.postTargetGroupId) {
      formData.append("groupId", statusesState.postTargetGroupId);
    }
    if (file) {
      formData.append("media", file);
    } else if (pendingDropMediaUrl) {
      formData.append("mediaUrl", pendingDropMediaUrl);
      if (pendingDropSourceMsgId) formData.append("sourceMessageId", pendingDropSourceMsgId);
    }

    const res = await fetch("/api/statuses", {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.success) {
      throw new Error(json.message || "Could not publish status");
    }
    const postedToGroup = Boolean(statusesState.postTargetGroupId);
    statusesState.postTargetGroupId = "";
    resetStatusComposer(true);
    await loadUpdates(true);
    if (postedToGroup) {
      loadMyGroups();
    }
  } catch (err) {
    showStatusComposerError(err.message || "Could not publish status.");
  } finally {
    statusesState.posting = false;
    if (els.statusPostSubmitBtn) {
      els.statusPostSubmitBtn.disabled = false;
      const label = els.statusPostSubmitBtn.querySelector("span:last-child");
      if (label) label.textContent = "Post";
    }
  }
}

function renderUpdatesList() {
  const container = els.updatesList;
  if (!container) return;

  if (statusesState.loading && !statusesState.myStories.length && !statusesState.groups.length) {
    container.innerHTML = `<div class="deck-loader"><div class="deck-loader-spinner"></div></div>`;
    return;
  }

  const query = els.search?.value?.trim().toLowerCase() || "";
  const myStories = Array.isArray(statusesState.myStories) ? statusesState.myStories : [];
  const filteredGroupStatuses = (Array.isArray(statusesState.groupStatuses) ? statusesState.groupStatuses : []).filter(
    (gs) => {
      if (!query) return true;
      if (String(gs.groupName || "").toLowerCase().includes(query)) return true;
      return (gs.stories || []).some((s) =>
        String(s.text || "").toLowerCase().includes(query) ||
        String(s.postedBy || "").toLowerCase().includes(query),
      );
    },
  );
  const filteredGroups = (Array.isArray(statusesState.groups) ? statusesState.groups : []).filter(
    (group) => {
      if (!query) return true;
      if (String(group.username || "").toLowerCase().includes(query)) return true;
      return (group.stories || []).some((s) =>
        String(s.text || "").toLowerCase().includes(query),
      );
    },
  );

  container.innerHTML = "";

  // Own status dock
  const myDisplayName = statusesState.currentUser || currentUser || "You";
  const myInitial = esc(myDisplayName.charAt(0).toUpperCase());
  const latestMine = myStories.length ? myStories[myStories.length - 1] : null;
  const matchedMe = contacts.find(
    (c) => String(c.username || "").toLowerCase() === myDisplayName.toLowerCase(),
  );
  const myAvatar = getSafeAvatarUrl(latestMine?.authorAvatar || matchedMe?.profileLink);

  const myDock = document.createElement("div");
  myDock.className = "my-status-dock";
  const mySnippet = latestMine
    ? `${myStories.length > 1 ? `${myStories.length} drops • ` : ""}${latestMine.text || (latestMine.mediaUrl ? "Photo drop" : "Active 24h status")}`
    : "Tap to share a 24h vibe, snap, or update";

  myDock.innerHTML = `
    <div class="status-ring-wrap ${latestMine ? "has-unviewed" : ""}">
      <div class="status-ring-avatar" style="${myAvatar ? `background-image:url('${esc(myAvatar)}')` : ""}">
        ${myAvatar ? "" : myInitial}
      </div>
      <span class="status-plus-pip" title="Add another status">+</span>
    </div>
    <div class="status-peer-info">
      <div class="status-peer-top">
        <span class="status-author-tag">My Status</span>
        <span class="status-time-stamp">${latestMine ? esc(formatRelativeStamp(latestMine.createdAt) || "Active") : "Create"}</span>
      </div>
      <div class="status-snippet">${esc(mySnippet)}</div>
    </div>
    ${
      latestMine?.mediaUrl
        ? `<img class="status-story-thumb" src="${esc(latestMine.mediaUrl)}" alt="My status preview" />`
        : latestMine
          ? `<div class="status-mood-badge ${getMoodClass(latestMine.bgTheme)}">Aa</div>`
          : `<span class="material-symbols-outlined mmun-svg-icon" style="color:rgb(14,193,217);--mmun-icon:url(/Assets/navbutton-svgs/auto_awesome.svg)" data-icon="auto_awesome" aria-hidden="true"></span>`
    }
  `;

  myDock.querySelector(".status-plus-pip")?.addEventListener("click", (e) => {
    e.stopPropagation();
    openStatusComposer();
  });

  myDock.addEventListener("click", () => {
    if (!myStories.length) {
      openStatusComposer();
      return;
    }
    openStatusViewer(
      [
        {
          username: myDisplayName,
          avatar: myAvatar || "/Assets/media/defaultProfile.png",
          isMine: true,
          hasUnviewed: false,
          stories: myStories,
        },
      ],
      0,
      0,
    );
  });

  container.appendChild(myDock);

  // Group statuses section
  if (filteredGroupStatuses.length > 0) {
    const gLabel = document.createElement("div");
    gLabel.className = "status-section-label";
    const gUnviewed = filteredGroupStatuses.filter((g) => g.hasUnviewed).length;
    gLabel.textContent = gUnviewed > 0 ? `Group Drops (${gUnviewed} new)` : `Group Drops (${filteredGroupStatuses.length})`;
    container.appendChild(gLabel);

    filteredGroupStatuses.forEach((gs, idx) => {
      const stories = Array.isArray(gs.stories) ? gs.stories : [];
      const latest = stories[stories.length - 1];
      if (!latest) return;

      const card = document.createElement("div");
      card.className = "status-peer-card";
      const avatar = getSafeAvatarUrl(gs.groupIcon || gs.avatar);
      const initial = esc((gs.groupName || "G").charAt(0).toUpperCase());
      const preview = latest.text || (latest.mediaUrl ? "📷 Photo snap" : "Group update");
      const snippetLine = latest.postedBy
        ? `@${latest.postedBy}: ${preview}`
        : preview;

      card.innerHTML = `
        <div class="status-ring-wrap ${gs.hasUnviewed ? "has-unviewed" : "has-viewed"}">
          <div class="status-ring-avatar" style="${avatar ? `background-image:url('${esc(avatar)}')` : ""}">
            ${avatar ? "" : initial}
          </div>
        </div>
        <div class="status-peer-info">
          <div class="status-peer-top">
            <span class="status-author-tag">${esc(gs.groupName || "Group")}<span class="status-group-tag">Group</span></span>
            <span class="status-time-stamp">${esc(formatRelativeStamp(latest.createdAt) || "Just now")}</span>
          </div>
          <div class="status-snippet">${esc(snippetLine)}</div>
        </div>
        ${
          latest.mediaUrl
            ? `<img class="status-story-thumb" src="${esc(latest.mediaUrl)}" alt="${esc(gs.groupName)} status" />`
            : `<div class="status-mood-badge ${getMoodClass(latest.bgTheme)}">Aa</div>`
        }
      `;
      card.addEventListener("click", () => {
        openStatusViewer(filteredGroupStatuses, idx);
      });
      container.appendChild(card);
    });
  }

  if (!filteredGroups.length && !filteredGroupStatuses.length) {
    const empty = document.createElement("div");
    empty.className = "deck-empty-card";
    empty.innerHTML = `
      <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/refresh.svg)" data-icon="update" aria-hidden="true"></span>
      <h3>${query ? "No matching statuses" : "No peer statuses yet"}</h3>
      <p>${
        query
          ? `Nothing matches "${esc(query)}" in active 24h updates.`
          : "Statuses posted by campus contacts and groups disappear automatically after 24 hours."
      }</p>
    `;
    container.appendChild(empty);
    return;
  }

  if (!filteredGroups.length) return;

  const label = document.createElement("div");
  label.className = "status-section-label";
  const unviewedTotal = filteredGroups.filter((g) => g.hasUnviewed).length;
  label.textContent =
    unviewedTotal > 0
      ? `Fresh Drops (${unviewedTotal} new)`
      : `Campus Drops (${filteredGroups.length})`;
  container.appendChild(label);

  filteredGroups.forEach((group, idx) => {
    const stories = Array.isArray(group.stories) ? group.stories : [];
    const latest = stories[stories.length - 1];
    if (!latest) return;

    const card = document.createElement("div");
    card.className = "status-peer-card";
    const avatar = getSafeAvatarUrl(group.avatar || latest.authorAvatar);
    const initial = esc((group.username || "?").charAt(0).toUpperCase());
    const storyPreview = latest.text || (latest.mediaUrl ? "📷 Photo snap" : "Active update");
    const snippetLine = stories.length > 1 ? `${stories.length} updates • ${storyPreview}` : storyPreview;

    card.innerHTML = `
      <div class="status-ring-wrap ${group.hasUnviewed ? "has-unviewed" : "has-viewed"}">
        <div class="status-ring-avatar" style="${avatar ? `background-image:url('${esc(avatar)}')` : ""}">
          ${avatar ? "" : initial}
        </div>
      </div>
      <div class="status-peer-info">
        <div class="status-peer-top">
          <span class="status-author-tag">${esc(group.username || "Peer")}</span>
          <span class="status-time-stamp">${esc(formatRelativeStamp(latest.createdAt) || "Just now")}</span>
        </div>
        <div class="status-snippet">${esc(snippetLine)}</div>
      </div>
      ${
        latest.mediaUrl
          ? `<img class="status-story-thumb" src="${esc(latest.mediaUrl)}" alt="${esc(group.username)}'s status" />`
          : `<div class="status-mood-badge ${getMoodClass(latest.bgTheme)}">Aa</div>`
      }
    `;

    card.addEventListener("click", () => {
      openStatusViewer(filteredGroups, idx);
    });

    container.appendChild(card);
  });
}

async function loadUpdates(force = false) {
  if (!els.updatesList) return fetchStatusesSnapshot(force);
  statusesState.loading = true;
  if (!statusesState.myStories.length && !statusesState.groups.length && !statusesState.groupStatuses.length) {
    renderUpdatesList();
  }
  try {
    await fetchStatusesSnapshot(force);
  } finally {
    statusesState.loading = false;
    renderUpdatesList();
  }
}

function showLoader(show = true) {
  if (els.groupsLoader) els.groupsLoader.style.display = show ? "flex" : "none";
}

function updateGroupsUnreadBadge() {
  const totalUnread = (Array.isArray(myGroupsCache) ? myGroupsCache : []).reduce(
    (sum, g) => sum + Math.max(0, Number(g?.unreadCount || 0)),
    0,
  );
  if (!els.groupsUnreadBadge) return;
  if (totalUnread > 0) {
    els.groupsUnreadBadge.textContent = totalUnread > 99 ? "99+" : String(totalUnread);
    els.groupsUnreadBadge.classList.remove("hidden");
  } else {
    els.groupsUnreadBadge.classList.add("hidden");
  }
}

function formatGroupPreviewText(group) {
  const raw = String(group?.lastMessage || "").trim();
  const type = String(group?.lastMessageType || "text").toLowerCase();
  const sender = String(group?.lastMessageFrom || "").trim();
  if (!raw && !sender) {
    return group?.description || "Tap to start chatting";
  }
  let body = raw;
  if (type === "image" || raw.startsWith("image-")) {
    body = "📷 Photo";
  } else if (!body) {
    body = "New message";
  }
  if (!sender || type === "system") return body;
  const isMe = sender.toLowerCase() === String(currentUser || "").trim().toLowerCase();
  return `${isMe ? "You" : sender}: ${body}`;
}

function buildGroupIconHtml(group) {
  const icon = String(group.icon || "").trim();
  const isImage = /^https?:\/\//i.test(icon) || icon.startsWith("/");
  const hasActiveStatus = Boolean(group.hasActiveStatus);
  const ringCls = hasActiveStatus
    ? group.hasUnviewedStatus
      ? " has-active-status has-unviewed-status"
      : " has-active-status has-viewed-status"
    : "";
  const title = hasActiveStatus
    ? group.hasUnviewedStatus
      ? "View new group status"
      : "View group status"
    : group.name || "Group";
  return `
    <div class="conf-room-emblem-wrap">
      <div class="conf-room-emblem${ringCls}" data-group-avatar-id="${esc(group._id || "")}" title="${esc(title)}" style="${isImage ? `background-image:url('${esc(icon)}');` : ""}">${isImage ? "" : esc(icon) || '<span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/groups.svg)" data-icon="groups" aria-hidden="true"></span>'}</div>
      ${group.isAdmin ? `<button type="button" class="group-status-plus-pip" data-group-add-status="${esc(group._id || "")}" title="Post group status" aria-label="Post group status">+</button>` : ""}
    </div>
  `;
}

function renderMyGroupsList() {
  updateGroupsUnreadBadge();
  renderStatusPostAsBar();
  if (!els.groupsList) return;

  const safeList = Array.isArray(myGroupsCache) ? myGroupsCache : [];
  if (els.conferenceCountTag) {
    els.conferenceCountTag.textContent = String(safeList.length);
  }

  const query = els.search?.value?.trim().toLowerCase() || "";
  const filteredMy = safeList.filter(
    (g) =>
      !query ||
      [g.name, g.description, g.admin, g.lastMessage].some((v) =>
        String(v || "").toLowerCase().includes(query),
      ),
  );

  els.groupsList.innerHTML = "";
  if (!filteredMy.length) {
    const empty = document.createElement("div");
    empty.className = "deck-empty-card";
    empty.innerHTML = `
      <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/groups.svg)" data-icon="groups" aria-hidden="true"></span>
      <h3>${query ? "No matching groups" : "No Groups yet"}</h3>
      <p>${
        query
          ? `No group matched "${esc(query)}".`
          : "Create a group to collaborate with classmates, clubs, or study squads."
      }</p>
      <button type="button" class="chats-deck-cta-btn" id="empty-create-group-btn">
        <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/groups.svg)" data-icon="group_add" aria-hidden="true"></span>
        <span>New Group</span>
      </button>
    `;
    empty.querySelector("#empty-create-group-btn")?.addEventListener("click", () => {
      els.modal?.classList.remove("hidden");
      els.nameInput?.focus();
    });
    els.groupsList.appendChild(empty);
    return;
  }

  filteredMy.forEach((group) => {
    const unread = Math.max(0, Number(group.unreadCount || 0));
    const item = document.createElement("div");
    item.className = `conf-room-card${unread > 0 ? " has-unread" : ""}`;
    item.dataset.groupId = String(group._id || "");

    const memberCount = group.membersCount || group.members?.length || 1;
    const memberLabel = `${memberCount} member${memberCount === 1 ? "" : "s"}`;
    const previewText = formatGroupPreviewText(group);
    const timeLabel = group.lastMessageAt ? formatRelativeStamp(group.lastMessageAt) : "";

    item.innerHTML = `
      ${buildGroupIconHtml(group)}
      <div class="conf-room-info">
        <div class="conf-room-top">
          <div class="conf-room-title">${esc(group.name || "Unnamed Group")}</div>
          ${timeLabel ? `<span class="conf-room-time${unread > 0 ? " is-unread" : ""}">${esc(timeLabel)}</span>` : ""}
        </div>
        <div class="conf-room-preview${unread > 0 ? " is-unread" : ""}">${esc(previewText)}</div>
        <div class="conf-room-meta">
          <span>${esc(memberLabel)}</span>
          ${unread > 0 ? `<span class="conf-room-unread-badge">${unread > 99 ? "99+" : unread}</span>` : ""}
        </div>
      </div>
      <div class="conf-room-actions">
        <button type="button" class="conf-invite-btn" title="Copy invite link" aria-label="Copy invite link">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/link.svg)" data-icon="link" aria-hidden="true"></span>
        </button>
        <span class="material-symbols-outlined mmun-svg-icon" style="color:rgb(14,193,217);--mmun-icon:url(/Assets/navbutton-svgs/chevron_right.svg)" data-icon="chevron_right" aria-hidden="true"></span>
      </div>
    `;

    const avatarEl = item.querySelector("[data-group-avatar-id]");
    if (avatarEl) {
      const iconUrl = String(group.icon || "").trim();
      if ((/^https?:\/\//i.test(iconUrl) || iconUrl.startsWith("/")) && window.MMUNChatCache) {
        window.MMUNChatCache.hydrateBgEl(avatarEl, iconUrl);
      }
      if (group.hasActiveStatus) {
        avatarEl.addEventListener("click", (e) => {
          e.stopPropagation();
          openGroupStatus(group._id);
        });
      }
    }

    item.querySelector("[data-group-add-status]")?.addEventListener("click", (e) => {
      e.stopPropagation();
      const updatesTabBtn = document.querySelector('.nav-item[data-tab="updates"]');
      if (updatesTabBtn) updatesTabBtn.click();
      openStatusComposer(group._id);
    });

    const copyBtn = item.querySelector(".conf-invite-btn");
    copyBtn?.addEventListener("click", async (e) => {
      e.stopPropagation();
      if (!group._id) return;
      const iconEl = copyBtn.querySelector(".material-symbols-outlined");
      if (window.MMUNShare) {
        await window.MMUNShare.shareItem({
          type: "group",
          id: group._id,
          title: group.name || "Group",
          text: `Join "${group.name || "this group"}" on MMUN Groups`,
          triggerEl: copyBtn,
          onDone: () => {
            if (iconEl) {
              iconEl.textContent = "check";
              setTimeout(() => {
                iconEl.textContent = "link";
              }, 1600);
            }
          },
        });
        return;
      }
      const slug = encodeURIComponent(
        String(group.name || "group")
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-+|-+$/g, "") || "group",
      );
      const inviteUrl = `${window.location.origin}/modern/group/${encodeURIComponent(group._id)}/${slug}`;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(inviteUrl);
          if (iconEl) iconEl.textContent = "check";
          setTimeout(() => {
            if (iconEl) iconEl.textContent = "link";
          }, 1600);
        }
      } catch {}
    });

    item.addEventListener("click", () => {
      if (!group._id) return;
      group.unreadCount = 0;
      updateGroupsUnreadBadge();
      if (window.MMUNChatCache && currentUser) {
        window.MMUNChatCache.saveMeta(`groups:${currentUser.toLowerCase()}`, myGroupsCache);
      }
      window.location.href = `/groupChats/${group._id}`;
    });
    els.groupsList.appendChild(item);
  });
}

async function loadMyGroups(silent = false) {
  if (!silent) showLoader(true);
  try {
    const res = await fetch("/api/groups/my-groups", { credentials: "include" });
    const myGroups = res.ok ? await res.json().catch(() => []) : [];
    myGroupsCache = Array.isArray(myGroups) ? myGroups : [];
    if (window.MMUNChatCache && currentUser) {
      window.MMUNChatCache.saveMeta(`groups:${currentUser.toLowerCase()}`, myGroupsCache);
      window.MMUNChatCache.cacheImages(
        myGroupsCache.map((g) => g?.icon).filter((u) => /^https?:\/\//i.test(String(u || "")) || String(u || "").startsWith("/")),
      );
    }
    renderMyGroupsList();
  } catch (err) {
    console.error(err);
  } finally {
    if (!silent) showLoader(false);
  }
}

function updateMissedCallsBadge(calls) {
  const missedCount = (calls || []).filter((c) => c.isMissed).length;
  if (els.callsMissedBadge) {
    if (missedCount > 0) {
      els.callsMissedBadge.textContent = missedCount > 99 ? "99+" : String(missedCount);
      els.callsMissedBadge.classList.remove("hidden");
    } else {
      els.callsMissedBadge.classList.add("hidden");
    }
  }
  if (els.callsSummaryText) {
    const total = (calls || []).length;
    if (missedCount > 0) {
      els.callsSummaryText.textContent = `${missedCount} missed • ${total} total`;
    } else if (total > 0) {
      els.callsSummaryText.textContent = `${total} recent call${total === 1 ? "" : "s"}`;
    } else {
      els.callsSummaryText.textContent = "Voice & video history";
    }
  }
}

function renderCallHistoryList() {
  const placeholder = els.callsList;
  if (!placeholder) return;

  const query = els.search?.value?.trim().toLowerCase() || "";
  const filtered = callsCache.filter((call) => {
    if (callsFilter === "missed" && !call.isMissed && !(call.status === "declined" && !call.isOutgoing)) {
      return false;
    }
    if (callsFilter === "video" && call.type !== "video") {
      return false;
    }
    if (query && !String(call.user || "").toLowerCase().includes(query)) {
      return false;
    }
    return true;
  });

  if (!filtered.length) {
    const emptyIcon =
      callsFilter === "missed" ? "call_missed" : callsFilter === "video" ? "videocam" : "call";
    const emptyTitle =
      callsFilter === "missed"
        ? "No missed calls"
        : callsFilter === "video"
          ? "No video calls"
          : "No recent calls";
    const emptyBody =
      callsFilter === "missed"
        ? "Missed incoming calls will show up here."
        : callsFilter === "video"
          ? "Your campus video calls will appear here."
          : "Your voice and video call history will appear here.";

    placeholder.innerHTML = `
      <div class="deck-empty-card">
        <span class="material-symbols-outlined">${emptyIcon}</span>
        <h3>${emptyTitle}</h3>
        <p>${emptyBody}</p>
      </div>
    `;
    return;
  }

  placeholder.innerHTML = "";

  filtered.forEach((call) => {
    const isDeclined = call.status === "declined";
    const callItem = document.createElement("div");
    callItem.className = `call-log-card ${call.isMissed ? "is-missed" : isDeclined ? "is-declined" : ""}`;

    let timeString = formatRelativeStamp(call.timestamp) || "Recent";
    let statusLabel = call.isOutgoing ? "Outgoing" : "Incoming";
    let dirIcon = call.isOutgoing ? "call_made" : "call_received";

    if (call.isMissed) {
      statusLabel = "Missed";
      dirIcon = "call_missed";
    } else if (isDeclined) {
      statusLabel = "Declined";
      dirIcon = "phone_disabled";
    } else if (call.duration > 0) {
      const min = Math.floor(call.duration / 60);
      const sec = call.duration % 60;
      timeString += ` • ${min}:${sec.toString().padStart(2, "0")}`;
    }

    const matchedContact = contacts.find(
      (c) => String(c.username || "").toLowerCase() === String(call.user || "").toLowerCase(),
    );
    const avatarUrl = getSafeAvatarUrl(call.avatar || matchedContact?.profileLink);
    const initial = esc((call.user || "?").charAt(0).toUpperCase());

    callItem.innerHTML = `
      <div class="call-log-avatar" style="${avatarUrl ? `background-image:url('${esc(avatarUrl)}');` : ""}">${avatarUrl ? "" : initial}</div>
      <div class="call-log-info">
        <div class="call-log-name">${esc(call.user || "Unknown")}${call.type === "video" ? " • Video" : ""}</div>
        <div class="call-log-meta">
          <span class="material-symbols-outlined call-log-dir-icon">${dirIcon}</span>
          <span>${statusLabel} • ${esc(timeString)}</span>
        </div>
      </div>
      <div class="call-log-actions">
        <button type="button" class="call-log-btn" data-call-mode="audio" title="Voice call" aria-label="Voice call">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/call.svg)" data-icon="call" aria-hidden="true"></span>
        </button>
        <button type="button" class="call-log-btn" data-call-mode="video" title="Video call" aria-label="Video call">
          <span class="material-symbols-outlined mmun-svg-icon" style="--mmun-icon:url(/Assets/navbutton-svgs/smart_display.svg)" data-icon="videocam" aria-hidden="true"></span>
        </button>
      </div>
    `;

    const contactPayload = matchedContact || {
      username: call.user,
      profileLink: avatarUrl,
      slogan: "",
    };

    callItem.addEventListener("click", () => {
      openChat(contactPayload);
    });

    callItem.querySelectorAll(".call-log-btn").forEach((btn) => {
      btn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const mode = btn.dataset.callMode === "video" ? "video" : "audio";
        await openChat(contactPayload);
        startCall(mode);
      });
    });

    placeholder.appendChild(callItem);
  });
}

async function loadCallHistory() {
  if (!els.callsList) return;

  try {
    const res = await fetch("/api/call-history", {
      credentials: "include",
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    callsCache = Array.isArray(data.calls) ? data.calls : [];
    updateMissedCallsBadge(callsCache);
    renderCallHistoryList();
  } catch (err) {
    console.error("Failed to load call history:", err);
    if (!callsCache.length) {
      renderCallHistoryList();
    }
  }
}

function formatDuration(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins > 0) {
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  }
  return `${secs}s`;
}

async function createNewGroup() {
  const name = els.nameInput?.value?.trim();
  if (!name) return;
  const formData = new FormData();
  formData.append("name", name);
  if (els.fileInput?.files?.[0])
    formData.append("icon", els.fileInput.files[0]);

  try {
    els.submitBtn.disabled = true;
    els.submitBtn.textContent = "Creating...";
    const res = await fetch("/groups/create", {
      method: "POST",
      credentials: "include",
      body: formData,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    els.modal?.classList.add("hidden");
    if (els.nameInput) els.nameInput.value = "";
    if (els.fileInput) els.fileInput.value = "";
    if (els.previewImg) els.previewImg.classList.add("hidden");
    els.placeholderIcon?.classList.remove("hidden");
    loadMyGroups();
  } catch (err) {
    console.error(err);
  } finally {
    els.submitBtn.disabled = false;
    els.submitBtn.textContent = "Create Group";
  }
}

socket.on("connect", () => {
  syncContactsPresence();
});

socket.on("dm:presence", ({ username, online } = {}) => {
  const key = String(username || "").trim().toLowerCase();
  if (!key) return;
  if (online) dmOnlineUsersSet.add(key);
  else dmOnlineUsersSet.delete(key);
  updateContactCardPresence(key);
  if (activeChat?.username && activeChat.username.toLowerCase() === key) {
    updateActiveChatHeaderPresence();
  }
});

socket.on("dm:typing", ({ from, isTyping } = {}) => {
  const key = String(from || "").trim().toLowerCase();
  if (!key || key === currentUser.toLowerCase()) return;
  const existingTimer = dmTypingTimers.get(key);
  if (existingTimer) {
    clearTimeout(existingTimer);
    dmTypingTimers.delete(key);
  }
  if (isTyping) {
    const t = setTimeout(() => {
      dmTypingTimers.delete(key);
      updateContactCardPresence(key);
      if (activeChat?.username && activeChat.username.toLowerCase() === key) {
        updateActiveChatHeaderPresence();
      }
    }, 3500);
    dmTypingTimers.set(key, t);
  }
  updateContactCardPresence(key);
  if (activeChat?.username && activeChat.username.toLowerCase() === key) {
    updateActiveChatHeaderPresence();
  }
});

socket.on("serverReply", (data) => {
  const fromKey = String(data.from || "").trim().toLowerCase();
  if (fromKey && dmTypingTimers.has(fromKey)) {
    clearTimeout(dmTypingTimers.get(fromKey));
    dmTypingTimers.delete(fromKey);
    updateContactCardPresence(fromKey);
    if (activeChat?.username && activeChat.username.toLowerCase() === fromKey) {
      updateActiveChatHeaderPresence();
    }
  }
  const from = String(data.from || "").trim();
  const to = String(data.to || "").trim();
  const peer = from === currentUser ? to : from;
  if (window.MMUNChatCache && currentUser && peer) {
    window.MMUNChatCache.upsertMessage(currentUser, "dm", peer, data);
  }
  loadContacts();
  if (!activeChat?.username) return;
  if (from === currentUser) return;
  if (
    !(
      (from === activeChat.username && to === currentUser) ||
      (from === currentUser && to === activeChat.username)
    )
  )
    return;
  if (data._id && findBubbleById(data._id)) return;
  els.body.appendChild(renderBubble(data, "received"));
  scrollBottom();
  markAsRead();
});

socket.on("form-message", (data) => {
  if (window.MMUNChatCache && currentUser && data) {
    const peer = String(data.from || "").trim() === currentUser ? data.to : data.from;
    if (peer) window.MMUNChatCache.upsertMessage(currentUser, "dm", peer, data);
  }
  loadContacts();
  if (!activeChat?.username || !data) return;
  const from = String(data.from || "").trim();
  const to = String(data.to || "").trim();
  if (from === currentUser) return;
  if (!(from === activeChat.username && to === currentUser)) return;
  if (data._id && findBubbleById(data._id)) return;
  els.body.appendChild(renderBubble(data, "received"));
  scrollBottom();
  markAsRead();
});

socket.on("message-edited", (updated) => {
  if (window.MMUNChatCache && currentUser && updated?._id) {
    const peer = String(updated.from || "").trim() === currentUser ? updated.to : updated.from;
    if (peer) window.MMUNChatCache.upsertMessage(currentUser, "dm", peer, updated);
  }
  loadContacts();
  if (!updated?._id) return;
  const existing = findBubbleById(updated._id);
  if (!existing) return;
  const origin = String(updated.from || "").trim() === currentUser ? "sent" : "received";
  replaceBubbleContent(existing, updated, origin);
});

socket.on("message-deleted", (payload) => {
  if (window.MMUNChatCache && currentUser && payload?._id) {
    const peer = activeChat?.username || payload.to || payload.from;
    if (peer) window.MMUNChatCache.removeMessage(currentUser, "dm", peer, payload._id);
  }
  loadContacts();
  if (!payload?._id) return;
  const existing = findBubbleById(payload._id);
  if (existing) existing.remove();
  dmPinnedMessages = dmPinnedMessages.filter((m) => String(m._id) !== String(payload._id));
  renderPinnedBar();
});

socket.on("message-pinned", (payload) => {
  if (!payload?._id) return;
  const msg = payload.message || { _id: payload._id, pinned: payload.pinned, pinnedBy: payload.pinnedBy, pinnedAt: payload.pinnedAt };
  const existing = findBubbleById(payload._id);
  if (existing) {
    const origin = String(existing._msgData?.from || payload.from || "").trim() === currentUser ? "sent" : "received";
    const merged = { ...(existing._msgData || {}), pinned: Boolean(payload.pinned), pinnedBy: payload.pinnedBy || "", pinnedAt: payload.pinnedAt || null };
    updateBubbleMetaInPlace(existing, merged, origin);
  }
  const activePeer = String(activeChat?.username || "").toLowerCase();
  const fromLower = String(payload.from || "").toLowerCase();
  const toLower = String(payload.to || "").toLowerCase();
  if (activePeer && (activePeer === fromLower || activePeer === toLower)) {
    if (payload.pinned) {
      dmPinnedMessages = [msg, ...dmPinnedMessages.filter((m) => String(m._id) !== String(payload._id))];
    } else {
      dmPinnedMessages = dmPinnedMessages.filter((m) => String(m._id) !== String(payload._id));
    }
    renderPinnedBar();
  }
});

socket.on("message-view-once-opened", (payload) => {
  if (!payload?._id) return;
  const peer = String(payload.from || "").trim() === currentUser ? payload.to : payload.from;
  const existing = findBubbleById(payload._id);
  if (existing) {
    const origin = String(existing._msgData?.from || payload.from || "").trim() === currentUser ? "sent" : "received";
    const merged = {
      ...(existing._msgData || {}),
      text: "",
      image: "",
      viewOnce: true,
      viewOnceOpened: true,
      viewOnceOpenedAt: payload.viewOnceOpenedAt || new Date().toISOString(),
    };
    replaceBubbleContent(existing, merged, origin);
    if (window.MMUNChatCache && currentUser && peer) {
      window.MMUNChatCache.upsertMessage(currentUser, "dm", peer, merged);
    }
  }
  loadContacts();
});

socket.on("group:list-update", (payload) => {
  if (!payload?.groupId) return;
  const gid = String(payload.groupId);
  const idx = myGroupsCache.findIndex((g) => String(g._id) === gid);
  if (idx < 0) {
    loadMyGroups(true);
    return;
  }
  const existing = myGroupsCache[idx];
  existing.lastMessageId = payload.lastMessageId || existing.lastMessageId;
  existing.lastMessage = payload.lastMessage !== undefined ? payload.lastMessage : existing.lastMessage;
  existing.lastMessageType = payload.lastMessageType || existing.lastMessageType;
  existing.lastMessageFrom = payload.lastMessageFrom || existing.lastMessageFrom;
  existing.lastMessageAt = payload.lastMessageAt || new Date().toISOString();
  if (payload.incrementUnread) {
    existing.unreadCount = Math.max(0, Number(existing.unreadCount || 0)) + 1;
  }
  myGroupsCache.sort((a, b) => {
    const ta = new Date(a.lastMessageAt || 0).getTime() || 0;
    const tb = new Date(b.lastMessageAt || 0).getTime() || 0;
    return tb - ta;
  });
  if (window.MMUNChatCache && currentUser) {
    window.MMUNChatCache.saveMeta(`groups:${currentUser.toLowerCase()}`, myGroupsCache);
  }
  renderMyGroupsList();
});

socket.on("group:status-updated", () => {
  loadMyGroups(true);
  fetchStatusesSnapshot(true).then(() => {
    if (document.getElementById("tab-updates")?.classList.contains("active")) {
      renderUpdatesList();
    }
  });
});

socket.on("call-ringing", ({ room: ringingRoom }) => {
  if (ringingRoom && room && ringingRoom !== room) return;
  if (callPhase === "calling") {
    callPhase = "ringing";
    els.callStatus.textContent = "Ringing...";
  }
});

socket.on("callee-joined", async ({ room: joinedRoom, action }) => {
  if (!room || joinedRoom !== room) return;
  if (callPhase === "calling") {
    callPhase = "ringing";
    els.callStatus.textContent = action === "accept" ? "Connecting..." : "Ringing...";
  }
});

socket.on("request-fresh-offer", async ({ room: reqRoom }) => {
  if (!pc || !room || reqRoom !== room) return;
  if (callPhase !== "calling" && callPhase !== "ringing") return;
  try {
    const freshOffer = await pc.createOffer({ iceRestart: true });
    await pc.setLocalDescription(freshOffer);
    socket.emit("video-offer", {
      room,
      offer: freshOffer,
      to: activeChat?.username || "",
      from: currentUser,
      mediaType: callMode,
      isRenegotiation: true,
    });
  } catch (err) {
    console.warn("Failed to create fresh offer:", err);
  }
});

socket.on("call-unavailable", ({ room: unavailRoom, status }) => {
  if (unavailRoom && room && unavailRoom !== room) return;
  stopIncomingRingtone();
  els.incoming.classList.remove("active");
  if (els.callOverlay.classList.contains("active")) {
    els.callStatus.textContent =
      status === "declined" ? "Call declined" : "Call ended";
    setTimeout(() => endCall(false), 1400);
  } else {
    pendingCall = null;
    autoAcceptPendingRoom = "";
    callPhase = "idle";
    loadCallHistory().catch(() => {});
  }
});

socket.on("video-offer", async ({ offer, to, from, room: incomingRoom, mediaType, callerAvatar, candidates, isRenegotiation }) => {
  if (to && currentUser && to.toLowerCase() !== currentUser.toLowerCase()) return;

  const roomToUse = incomingRoom || buildRoom(currentUser, from);
  const modeToUse = mediaType === "video" ? "video" : "audio";

  if (Array.isArray(candidates) && candidates.length) {
    pendingIceCandidates.push(...candidates);
  }

  // If we're already accepting or waiting for a deep-linked offer for this room, hand off immediately
  if (
    offer &&
    (autoAcceptPendingRoom === roomToUse ||
      (callPhase === "accepting" && room === roomToUse) ||
      (isRenegotiation && pc && room === roomToUse))
  ) {
    if (isRenegotiation && pc && callPhase === "connecting") {
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIceCandidates();
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit("video-answer", { room: roomToUse, answer, mediaType: modeToUse });
      } catch (err) {
        console.warn("Renegotiation answer error:", err);
      }
      return;
    }

    pendingCall = {
      offer,
      from,
      room: roomToUse,
      mediaType: modeToUse,
      callerAvatar: callerAvatar || "",
    };
    resolveOfferWaiters(offer);
    if (autoAcceptPendingRoom === roomToUse && callPhase !== "accepting" && callPhase !== "connecting") {
      await acceptPendingCall();
    }
    return;
  }

  // Ignore duplicate offer for the same active incoming popup
  if (pendingCall && pendingCall.room === roomToUse && pendingCall.offer?.sdp === offer?.sdp) {
    return;
  }

  pendingCall = {
    offer,
    from,
    room: roomToUse,
    mediaType: modeToUse,
    callerAvatar: callerAvatar || "",
  };
  resolveOfferWaiters(offer);

  if (callPhase === "idle" || callPhase === "incoming") {
    callPhase = "incoming";
    socket.emit("join-room", roomToUse);
    socket.emit("call-ringing", { room: roomToUse });

    startIncomingRingtone();
    const matchedContact = contacts.find(
      (c) => String(c.username || "").toLowerCase() === String(from || "").toLowerCase(),
    );
    setAvatarBackground(els.incomingAvatar, callerAvatar || matchedContact?.profileLink);
    if (els.incomingBadge) {
      els.incomingBadge.textContent =
        modeToUse === "video" ? "Incoming Video Call" : "Incoming Voice Call";
    }
    els.incomingText.textContent = from;
    els.incoming.classList.add("active");

    if (!activeChat || activeChat.username.toLowerCase() !== String(from || "").toLowerCase()) {
      openChat(matchedContact || { username: from, profileLink: callerAvatar || "" });
    }
  }
});

socket.on("video-answer", async ({ answer, candidates }) => {
  if (Array.isArray(candidates) && candidates.length) {
    pendingIceCandidates.push(...candidates);
  }
  if (pc && answer) {
    try {
      stopToneLoop();
      if (callTimeout) clearTimeout(callTimeout);
      callPhase = "connecting";
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      await flushPendingIceCandidates();
      els.callStatus.textContent = "Connecting...";
    } catch (err) {
      console.error("Failed to set remote description:", err);
      els.callStatus.textContent = "Connection error - retrying...";
    }
  }
});

socket.on("ice-candidate", async ({ candidate }) => {
  if (!candidate) return;
  if (!pc || !pc.remoteDescription) {
    pendingIceCandidates.push(candidate);
    return;
  }

  try {
    await pc.addIceCandidate(new RTCIceCandidate(candidate));
  } catch (err) {
    if (!err.message.includes("Duplicate")) {
      console.warn("Failed to add ICE candidate", err);
      pendingIceCandidates.push(candidate);
    }
  }
});

socket.on("call-declined", ({ room: declinedRoom } = {}) => {
  if (declinedRoom && room && declinedRoom !== room && pendingCall?.room !== declinedRoom) return;
  if (callTimeout) clearTimeout(callTimeout);
  stopToneLoop();
  stopIncomingRingtone();
  els.callStatus.textContent = "Call declined";
  setTimeout(() => endCall(false), 1200);
});

socket.on("call-cancelled", ({ room: cancelledRoom } = {}) => {
  if (cancelledRoom && room && cancelledRoom !== room && pendingCall?.room !== cancelledRoom) return;
  if (callTimeout) clearTimeout(callTimeout);
  stopToneLoop();
  stopIncomingRingtone();
  if (els.callOverlay.classList.contains("active")) {
    els.callStatus.textContent = "Caller hung up";
    setTimeout(() => endCall(false), 1200);
  } else {
    endCall(false);
    setTimeout(() => loadCallHistory().catch(() => {}), 400);
  }
});

socket.on("user-left", ({ room: leftRoom } = {}) => {
  if (leftRoom && room && leftRoom !== room && pendingCall?.room !== leftRoom) return;
  if (callTimeout) clearTimeout(callTimeout);
  stopToneLoop();
  stopIncomingRingtone();
  els.callStatus.textContent = "Call ended";
  setTimeout(() => endCall(false), 1200);
});

// Handle network changes
window.addEventListener("online", () => {
  if (pc && pc.connectionState === "failed") {
    els.callStatus.textContent = "Network restored, checking connection...";
  }
});

window.addEventListener("offline", () => {
  if (els.callOverlay.classList.contains("active")) {
    els.callStatus.textContent = "No network connection";
  }
});

els.send?.addEventListener("click", sendMessage);
els.back?.addEventListener("click", closeChat);
els.profile?.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!activeChat?.username) return;
  openContactStatus(activeChat.username);
});
els.search?.addEventListener("input", () => {
  paintContacts();
  if (document.getElementById("tab-updates")?.classList.contains("active")) {
    renderUpdatesList();
  } else if (document.getElementById("tab-communities")?.classList.contains("active")) {
    loadMyGroups();
  } else if (document.getElementById("tab-calls")?.classList.contains("active")) {
    renderCallHistoryList();
  }
});
if (window.MMUNSearchSuggest && els.search) {
  window.MMUNSearchSuggest.attach({
    input: els.search,
    getSuggestions: () =>
      (Array.isArray(contacts) ? contacts : []).map((c) => ({
        label: c.username,
        value: c.username,
        meta: c.unread > 0 ? `${c.unread} unread` : c.slogan || "Chat",
        icon: "chat",
      })),
    onSelect: () => paintContacts(),
  });
}
els.voiceCall?.addEventListener("click", () => startCall("audio"));
els.videoCall?.addEventListener("click", () => startCall("video"));
els.fileIcon?.addEventListener("click", () =>
  els.mediaPopup.classList.toggle("active"),
);
els.formBtn?.addEventListener("click", () => {
  els.mediaPopup?.classList.remove("active");
  openFormBuilderForNew();
});
els.picBtn?.addEventListener("click", () => {
  els.mediaPopup?.classList.remove("active");
  pendingImageSelection = null;
  els.imageInput?.click();
});
els.gifBtn?.addEventListener("click", () => {
  els.mediaPopup?.classList.remove("active");
  openGifPicker();
});
els.closeGifPickerBtn?.addEventListener("click", closeGifPicker);
els.gifPickerModal?.addEventListener("click", (e) => {
  if (e.target === els.gifPickerModal) closeGifPicker();
});
els.gifSearchBtn?.addEventListener("click", () => {
  gifState.query = String(els.gifSearchInput?.value || "").trim();
  fetchGifResults(true);
});
els.gifSearchInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    gifState.query = String(els.gifSearchInput?.value || "").trim();
    fetchGifResults(true);
  }
});
els.gifLoadMoreBtn?.addEventListener("click", () => fetchGifResults(false));
els.gifUploadLocalBtn?.addEventListener("click", () => {
  closeGifPicker();
  pendingImageSelection = null;
  if (els.imageInput) {
    els.imageInput.accept = "image/gif,image/*";
    els.imageInput.click();
    setTimeout(() => { if (els.imageInput) els.imageInput.accept = "image/*"; }, 400);
  }
});
els.dmPinnedJumpBtn?.addEventListener("click", () => {
  const top = dmPinnedMessages[0];
  if (top?._id) scrollToMessageId(top._id);
});
els.dmPinnedUnpinBtn?.addEventListener("click", async () => {
  const top = dmPinnedMessages[0];
  if (!top?._id) return;
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(top._id)}/pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ pinned: false }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      showChatToast(json.message || "Could not unpin message", true);
      return;
    }
    dmPinnedMessages = dmPinnedMessages.filter((m) => String(m._id) !== String(top._id));
    renderPinnedBar();
    showChatToast("Message unpinned");
  } catch {
    showChatToast("Failed to unpin message", true);
  }
});
els.toggleViewOnceBtn?.addEventListener("click", () => {
  pendingImageViewOnce = !pendingImageViewOnce;
  syncViewOnceToggleUI();
});
els.downloadLightboxBtn?.addEventListener("click", () => {
  if (!activeLightboxIsViewOnce && activeLightboxUrl) {
    triggerMediaDownload(activeLightboxUrl);
  }
});
els.imageInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) {
    pendingImageSelection = null;
    return;
  }
  const replaceState =
    pendingImageSelection?.replaceMessageId ? { ...pendingImageSelection } : null;
  openImageSendPreview(file, replaceState);
});
els.sendImageConfirmBtn?.addEventListener("click", async () => {
  if (!pendingImageSelection?.file) return;
  const { file, replaceMessageId, targetBubble } = pendingImageSelection;
  const sendAsViewOnce = !replaceMessageId && pendingImageViewOnce;
  closeImagePreviewModal();
  await uploadImage(
    file,
    replaceMessageId ? { replaceMessageId, targetBubble } : null,
    { viewOnce: sendAsViewOnce },
  );
});
els.cancelImagePreviewBtn?.addEventListener("click", closeImagePreviewModal);
els.imagePreviewModal?.addEventListener("click", (e) => {
  if (e.target === els.imagePreviewModal) closeImagePreviewModal();
});
els.addQuestionBtn?.addEventListener("click", () => {
  const qText = String(els.newQuestionTextInput?.value || "").trim();
  if (!qText) return;
  const qType = els.newQuestionTypeSelect?.value || "text";
  formBuilderDraft.push({
    question: qText,
    type: qType,
    options: qType === "select" ? ["Select...", "Yes", "No", "It's complicated"] : [],
    placeholder: "Your answer...",
    answer: "",
  });
  els.newQuestionTextInput.value = "";
  renderFormBuilderList();
  if (els.formBuilderQuestions) {
    els.formBuilderQuestions.scrollTop = els.formBuilderQuestions.scrollHeight;
  }
});
els.newQuestionTextInput?.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    els.addQuestionBtn?.click();
  }
});
els.submitFormBuilderBtn?.addEventListener("click", submitFormBuilder);
els.cancelFormBuilderBtn?.addEventListener("click", closeFormBuilderModal);
els.closeFormBuilderBtn?.addEventListener("click", closeFormBuilderModal);
els.formBuilderModal?.addEventListener("click", (e) => {
  if (e.target === els.formBuilderModal) closeFormBuilderModal();
});
els.sidebarToggle?.addEventListener("click", () => {
  const nextCollapsed = !root?.classList.contains("sidebar-collapsed");
  applySidebarCollapsed(nextCollapsed);
});
els.cancelReplyBtn?.addEventListener("click", clearReplyTarget);
els.msgOptionsModal?.addEventListener("click", (e) => {
  if (e.target === els.msgOptionsModal) closeMessageOptionsMenu();
});
els.msgOptReplyBtn?.addEventListener("click", () => {
  if (!activeOptionsTarget) return;
  const { data, origin } = activeOptionsTarget;
  closeMessageOptionsMenu();
  setReplyTarget(data, origin);
});
els.msgOptCopyBtn?.addEventListener("click", async () => {
  const txt = String(activeOptionsTarget?.data?.text || "").trim();
  closeMessageOptionsMenu();
  if (txt && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(txt);
      showChatToast("Copied to clipboard");
    } catch {
      showChatToast("Could not copy text", true);
    }
  }
});
els.msgOptDownloadBtn?.addEventListener("click", () => {
  const data = activeOptionsTarget?.data;
  if (!data || data.viewOnce) return;
  const url = extractClientMediaUrl(data);
  closeMessageOptionsMenu();
  if (url) triggerMediaDownload(url);
});
els.msgOptMoreToggleBtn?.addEventListener("click", () => {
  const isExpanded = els.msgOptMoreToggleBtn.getAttribute("aria-expanded") === "true";
  setMoreSubmenuExpanded(!isExpanded);
});
els.msgOptSaveBtn?.addEventListener("click", async () => {
  const data = activeOptionsTarget?.data;
  const msgId = String(data?._id || activeOptionsTarget?.box?.dataset?.msgId || "").trim();
  closeMessageOptionsMenu();
  if (!msgId || data?.viewOnce) return;
  try {
    const res = await fetch("/api/messages/save-media", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ messageId: msgId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      showChatToast(json.message || "Could not save item", true);
      return;
    }
    showChatToast(json.alreadySaved ? "Already in your Saved items" : "Saved to your profile");
  } catch {
    showChatToast("Failed to save item", true);
  }
});
els.msgOptPinBtn?.addEventListener("click", async () => {
  const target = activeOptionsTarget;
  const msgId = String(target?.data?._id || target?.box?.dataset?.msgId || "").trim();
  const nextPinned = !Boolean(target?.data?.pinned);
  closeMessageOptionsMenu();
  if (!msgId) return;
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(msgId)}/pin`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ pinned: nextPinned }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      showChatToast(json.message || "Could not update pin", true);
      return;
    }
    showChatToast(nextPinned ? "Message pinned" : "Message unpinned");
  } catch {
    showChatToast("Failed to update pin", true);
  }
});
els.msgOptCreateDropBtn?.addEventListener("click", () => {
  const data = activeOptionsTarget?.data;
  const msgId = String(data?._id || activeOptionsTarget?.box?.dataset?.msgId || "").trim();
  if (!data || data.viewOnce) return;
  const url = extractClientMediaUrl(data);
  closeMessageOptionsMenu();
  if (!isSafeClientUrl(url)) return;
  const params = new URLSearchParams({ dropMedia: url });
  if (msgId) params.set("srcMsg", msgId);
  window.location.href = `/chats/updates?${params.toString()}`;
});
els.msgOptAddGalleryBtn?.addEventListener("click", async () => {
  const data = activeOptionsTarget?.data;
  const msgId = String(data?._id || activeOptionsTarget?.box?.dataset?.msgId || "").trim();
  closeMessageOptionsMenu();
  if (!msgId || data?.viewOnce) return;
  try {
    const res = await fetch("/api/messages/add-to-gallery", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ messageId: msgId }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok) {
      showChatToast(json.message || "Could not add to gallery", true);
      return;
    }
    showChatToast(
      json.alreadyInGallery
        ? `Already in gallery (${json.count}/${json.max})`
        : `Added to gallery (${json.count}/${json.max})`,
    );
  } catch {
    showChatToast("Failed to add photo to gallery", true);
  }
});
els.msgOptEditBtn?.addEventListener("click", () => {
  const box = activeOptionsTarget?.box;
  closeMessageOptionsMenu();
  if (box) beginEditMessage(box);
});
els.msgOptDeleteBtn?.addEventListener("click", () => {
  els.msgOptionsButtons?.classList.add("hidden");
  els.msgOptDeleteConfirm?.classList.remove("hidden");
});
els.msgOptConfirmNoBtn?.addEventListener("click", () => {
  els.msgOptDeleteConfirm?.classList.add("hidden");
  els.msgOptionsButtons?.classList.remove("hidden");
});
els.msgOptConfirmYesBtn?.addEventListener("click", async () => {
  const target = activeOptionsTarget;
  const msgId = target?.box?.dataset?.msgId || target?.data?._id;
  if (!msgId) return;
  if (els.msgOptConfirmYesBtn) {
    els.msgOptConfirmYesBtn.disabled = true;
    els.msgOptConfirmYesBtn.textContent = "Deleting...";
  }
  try {
    const res = await fetch(`/api/messages/${encodeURIComponent(msgId)}`, {
      method: "DELETE",
      credentials: "include",
    });
    const result = await res.json();
    if (!res.ok || !result.success) {
      throw new Error(result.message || "Failed to delete");
    }
    target.box?.remove();
    if (window.MMUNChatCache && currentUser && activeChat?.username) {
      window.MMUNChatCache.removeMessage(currentUser, "dm", activeChat.username, msgId);
    }
    closeMessageOptionsMenu();
    loadContacts();
  } catch (err) {
    console.error("Delete message failed:", err);
    if (els.msgOptConfirmYesBtn) {
      els.msgOptConfirmYesBtn.disabled = false;
      els.msgOptConfirmYesBtn.textContent = "Delete";
    }
  }
});
document.addEventListener("keydown", (e) => {
  if (els.statusViewerModal && !els.statusViewerModal.classList.contains("hidden")) {
    if (e.key === "Escape") {
      closeStatusViewer();
      return;
    }
    if (e.key === "ArrowRight") {
      stepStatusViewer(1);
      return;
    }
    if (e.key === "ArrowLeft") {
      stepStatusViewer(-1);
      return;
    }
  }
  if (e.key === "Escape") {
    if (els.modal && !els.modal.classList.contains("hidden")) {
      els.modal.classList.add("hidden");
    }
    if (els.msgOptionsModal && !els.msgOptionsModal.classList.contains("hidden")) {
      closeMessageOptionsMenu();
    }
    if (els.imagePreviewModal && !els.imagePreviewModal.classList.contains("hidden")) {
      closeImagePreviewModal();
    }
    if (els.gifPickerModal && !els.gifPickerModal.classList.contains("hidden")) {
      closeGifPicker();
    }
    if (els.formBuilderModal && !els.formBuilderModal.classList.contains("hidden")) {
      closeFormBuilderModal();
    }
  }
});
els.message?.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    sendMessage();
  }
});
els.message?.addEventListener("input", () => {
  els.message.style.height = "auto";
  els.message.style.height = `${Math.min(els.message.scrollHeight, 95)}px`;
  if (els.message.value.trim()) {
    notifyLocalTyping();
  } else {
    stopLocalTyping();
  }
});
els.scroll?.addEventListener("scroll", () => {
  if (els.scroll.scrollTop < 120) {
    loadOlderMessages();
  }
});
els.acceptCall?.addEventListener("click", () => {
  acceptPendingCall();
});
els.enableMediaBtn?.addEventListener("click", () => {
  const action = pendingPermissionAction;
  const mode = action?.mode || callMode || "audio";
  if (els.permissionHint) els.permissionHint.classList.add("hidden");
  els.enableMediaBtn?.classList.add("hidden");
  els.callStatus.textContent = "Requesting permission...";
  if (action?.type === "outgoing") {
    attemptCall(mode);
  } else {
    acceptPendingCall();
  }
});
els.declineCall?.addEventListener("click", () => {
  const declineRoom = pendingCall?.room || room;
  stopIncomingRingtone();
  els.incoming.classList.remove("active");
  if (declineRoom) {
    socket.emit("call-declined", { room: declineRoom });
  }
  pendingCall = null;
  autoAcceptPendingRoom = "";
  callPhase = "idle";
  setTimeout(() => loadCallHistory().catch(() => {}), 400);
});
els.hangup?.addEventListener("click", () => endCall(true));
els.toggleMic?.addEventListener("click", () => {
  const track = localStream?.getAudioTracks?.()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  syncMediaControlsUI(callMode);
});
els.toggleCam?.addEventListener("click", () => {
  const track = localStream?.getVideoTracks?.()[0];
  if (!track) return;
  track.enabled = !track.enabled;
  syncMediaControlsUI(callMode);
});

document.addEventListener("click", (e) => {
  if (
    els.mediaPopup &&
    els.fileIcon &&
    !els.mediaPopup.contains(e.target) &&
    e.target !== els.fileIcon
  ) {
    els.mediaPopup.classList.remove("active");
  }
});

document.addEventListener("DOMContentLoaded", () => {
  document.querySelectorAll(".nav-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      document
        .querySelectorAll(".nav-item")
        .forEach((b) => b.classList.remove("active"));
      document
        .querySelectorAll(".tab-content")
        .forEach((tab) => tab.classList.remove("active"));
      btn.classList.add("active");
      document
        .getElementById(`tab-${btn.dataset.tab}`)
        ?.classList.add("active");
      if (els.fab)
        els.fab.style.display =
          btn.dataset.tab === "communities" ? "flex" : "none";
      if (btn.dataset.tab === "updates") loadUpdates();
      if (btn.dataset.tab === "communities") loadMyGroups();
      if (btn.dataset.tab === "calls") loadCallHistory();
    });
  });

  document.querySelectorAll("[data-calls-filter]").forEach((pill) => {
    pill.addEventListener("click", () => {
      document.querySelectorAll("[data-calls-filter]").forEach((p) => p.classList.remove("active"));
      pill.classList.add("active");
      callsFilter = pill.dataset.callsFilter || "all";
      renderCallHistoryList();
    });
  });

  els.refreshUpdatesBtn?.addEventListener("click", loadUpdates);
  els.toggleStatusComposerBtn?.addEventListener("click", toggleStatusComposer);
  els.statusThemeSwatches?.querySelectorAll("[data-bg-theme]").forEach((btn) => {
    btn.addEventListener("click", () => {
      setStatusComposerTheme(btn.dataset.bgTheme);
    });
  });
  els.statusMediaInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    statusesState.selectedFile = file;
    const reader = new FileReader();
    reader.onload = () => {
      if (els.statusMediaPreviewImg) els.statusMediaPreviewImg.src = reader.result;
      els.statusMediaPreviewWrap?.classList.remove("hidden");
    };
    reader.readAsDataURL(file);
  });
  els.statusMediaClearBtn?.addEventListener("click", () => {
    statusesState.selectedFile = null;
    if (els.statusMediaInput) els.statusMediaInput.value = "";
    if (els.statusMediaPreviewImg) els.statusMediaPreviewImg.src = "";
    els.statusMediaPreviewWrap?.classList.add("hidden");
  });
  els.statusPostSubmitBtn?.addEventListener("click", submitNewStatus);

  els.statusViewerCloseBtn?.addEventListener("click", closeStatusViewer);
  els.statusViewerModal?.addEventListener("click", (e) => {
    if (e.target === els.statusViewerModal) closeStatusViewer();
  });
  els.statusViewerPrevZone?.addEventListener("click", () => stepStatusViewer(-1));
  els.statusViewerNextZone?.addEventListener("click", () => stepStatusViewer(1));
  els.statusViewerDeleteBtn?.addEventListener("click", deleteActiveViewedStatus);
  els.statusViewerAuthor?.addEventListener("click", () => {
    const group = statusesState.viewerGroups[statusesState.viewerGroupIdx];
    if (group?.targetType === "group" && group.groupId) {
      window.location.href = `/groupChats/${encodeURIComponent(group.groupId)}`;
      return;
    }
    if (group?.username) openUserProfile(group.username);
  });
  els.statusViewerReplyBtn?.addEventListener("click", () => {
    const group = statusesState.viewerGroups[statusesState.viewerGroupIdx];
    if (group?.targetType === "group" && group.groupId) {
      closeStatusViewer();
      window.location.href = `/groupChats/${encodeURIComponent(group.groupId)}`;
      return;
    }
    if (!group?.username) return;
    const matched = contacts.find(
      (c) => String(c.username || "").toLowerCase() === String(group.username).toLowerCase(),
    );
    closeStatusViewer();
    openChat(
      matched || {
        username: group.username,
        profileLink: group.avatar || "",
        slogan: group.slogan || "",
      },
    );
  });

  els.refreshGroupsBtn?.addEventListener("click", () => loadMyGroups(false));
  els.openCreateGroupBtn?.addEventListener("click", () => {
    els.modal?.classList.remove("hidden");
    els.nameInput?.focus();
  });
  els.createGroupCloseX?.addEventListener("click", () =>
    els.modal?.classList.add("hidden"),
  );

  els.refreshCallsBtn?.addEventListener("click", loadCallHistory);

  els.fab?.addEventListener("click", () => {
    els.modal?.classList.remove("hidden");
    els.nameInput?.focus();
  });

  els.cancelBtn?.addEventListener("click", () =>
    els.modal?.classList.add("hidden"),
  );
  els.submitBtn?.addEventListener("click", createNewGroup);
  els.modal?.addEventListener("click", (e) => {
    if (e.target === els.modal) els.modal.classList.add("hidden");
  });
  els.fileInput?.addEventListener("change", (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      els.previewImg.src = reader.result;
      els.previewImg.classList.remove("hidden");
      els.placeholderIcon?.classList.add("hidden");
    };
    reader.readAsDataURL(file);
  });

  try {
    if (localStorage.getItem("mmunChatsSidebarCollapsed") === "1") {
      applySidebarCollapsed(true);
    }
  } catch {
    // ignore storage errors
  }

  handleDeepLinkCall();

  try {
    const cleanPath = String(window.location.pathname || "").toLowerCase().replace(/\/+$/, "");
    const pathTabMap = {
      "/chats/messages": "chats",
      "/chats/updates": "updates",
      "/chats/groups": "communities",
      "/chats/calls": "calls",
    };
    const urlParams = new URLSearchParams(window.location.search);
    const dropMediaParam = String(urlParams.get("dropMedia") || "").trim();
    const dropSrcMsgParam = String(urlParams.get("srcMsg") || "").trim();
    const requestedTab = pathTabMap[cleanPath] || urlParams.get("tab");
    const hasCallIntent = urlParams.get("room") || urlParams.get("action") || urlParams.get("user") || urlParams.get("callStatus");
    if (!hasCallIntent && requestedTab && ["chats", "updates", "communities", "calls"].includes(requestedTab)) {
      const targetTabBtn = document.querySelector(`.nav-item[data-tab="${requestedTab}"]`);
      if (targetTabBtn) {
        targetTabBtn.click();
      }
      if (dropMediaParam && isSafeClientUrl(dropMediaParam)) {
        pendingDropMediaUrl = dropMediaParam;
        pendingDropSourceMsgId = dropSrcMsgParam;
        statusesState.selectedFile = null;
        if (els.statusMediaPreviewImg) els.statusMediaPreviewImg.src = dropMediaParam;
        els.statusMediaPreviewWrap?.classList.remove("hidden");
        setTimeout(() => openStatusComposer(""), 120);
      }
      if (window.location.search) {
        window.history.replaceState({}, "", cleanPath || "/chats");
      }
    }
  } catch {
    // ignore invalid query strings
  }

  loadCallHistory();

  // Warm cached lists immediately for zero-flicker paint
  if (window.MMUNChatCache && currentUser) {
    window.MMUNChatCache.getMeta(`contacts:${currentUser.toLowerCase()}`).then((cachedContacts) => {
      if (!contacts.length && Array.isArray(cachedContacts) && cachedContacts.length) {
        contacts = cachedContacts;
        paintContacts();
      }
    });
    window.MMUNChatCache.getMeta(`groups:${currentUser.toLowerCase()}`).then((cachedGroups) => {
      if (!myGroupsCache.length && Array.isArray(cachedGroups) && cachedGroups.length) {
        myGroupsCache = cachedGroups;
        renderMyGroupsList();
      }
    });
  }
  loadMyGroups(true);
  fetchStatusesSnapshot(false);
});

loadContacts(true);
poller = setInterval(() => loadContacts(false), 15000);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) loadContacts(false);
});
