const root = document.getElementById("CHATS-PAGE");
const currentUser = root?.dataset?.currentUser?.trim() || "";
const socket = io();
const ringtone = new Audio("/mediafiles/sounds/ring1.MP3");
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
  imageInput: document.getElementById("imageInput"),
  sidebarToggle: document.getElementById("SIDEBAR-TOGGLE-BTN"),
  imagePreviewModal: document.getElementById("imagePreviewModal"),
  previewModalImg: document.getElementById("previewModalImg"),
  sendImageConfirmBtn: document.getElementById("sendImageConfirmBtn"),
  cancelImagePreviewBtn: document.getElementById("cancelImagePreviewBtn"),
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
  msgOptEditBtn: document.getElementById("msgOptEditBtn"),
  msgOptDeleteBtn: document.getElementById("msgOptDeleteBtn"),
  msgOptDeleteConfirm: document.getElementById("msgOptDeleteConfirm"),
  msgOptConfirmYesBtn: document.getElementById("msgOptConfirmYesBtn"),
  msgOptConfirmNoBtn: document.getElementById("msgOptConfirmNoBtn"),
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

const DEFAULT_FORM_QUESTIONS = [
  { question: "What is your name?", type: "text", placeholder: "Your name..." },
  { question: "What is your age?", type: "number", placeholder: "Your age..." },
  { question: "Where do you live?", type: "text", placeholder: "Your location..." },
  { question: "Institution / Occupation?", type: "text", placeholder: "School or job..." },
  { question: "Are you single?", type: "select", options: ["Select...", "Yes", "No", "It's complicated"] },
  { question: "What are you looking for in a partner?", type: "text", placeholder: "Your answer..." },
  { question: "Your hobbies?", type: "text", placeholder: "List your hobbies..." },
  { question: "Your love language?", type: "text", placeholder: "Affection? Gifts? Time?" },
  { question: "Your religion?", type: "text", placeholder: "Religion..." },
  { question: "Anything else?", type: "text", placeholder: "Optional message..." },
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

function getMessageSnippet(data) {
  const type = data?.msgType || data?.type || "text";
  const rawText = String(data?.text || "").trim();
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
  const editedTag = data?.edited ? `<span class="msg-edited-tag">edited</span>` : "";
  const timeHtml = `<span class="TIME">${esc(data?.time || clock())}</span>`;
  const dotBtn = `<button type="button" class="msg-menu-dot" title="Message options" aria-label="Message options"><span class="material-symbols-outlined">more_horiz</span></button>`;
  return `<div class="msg-meta-row">${editedTag}${timeHtml}${dotBtn}</div>`;
}

function closeMessageOptionsMenu() {
  els.msgOptionsModal?.classList.add("hidden");
  els.msgOptDeleteConfirm?.classList.add("hidden");
  els.msgOptionsButtons?.classList.remove("hidden");
  if (els.msgOptConfirmYesBtn) {
    els.msgOptConfirmYesBtn.disabled = false;
    els.msgOptConfirmYesBtn.textContent = "Delete";
  }
  activeOptionsTarget = null;
}

function openMessageOptionsMenu(box, data, origin) {
  if (!els.msgOptionsModal || !data) return;
  activeOptionsTarget = { box, data, origin };
  const type = data.msgType || data.type || "text";
  const rawText = String(data.text || "").trim();
  const canModify = origin === "sent" && Boolean(data._id || box.dataset?.msgId);
  const canCopy = type === "text" && !rawText.startsWith("image-") && Boolean(rawText);

  if (els.msgOptionsPreview) {
    els.msgOptionsPreview.textContent = getMessageSnippet(data) || "Message";
  }
  els.msgOptCopyBtn?.classList.toggle("hidden", !canCopy);
  els.msgOptEditBtn?.classList.toggle("hidden", !canModify);
  els.msgOptDeleteBtn?.classList.toggle("hidden", !canModify);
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
    (isAnswers ? "Form Answers" : "Questions for You");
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
        <span class="material-symbols-outlined">assignment</span>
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

function replaceBubbleContent(box, data, origin) {
  box.className = bubbleClass(origin);
  box._msgData = data;
  if (data?._id) {
    box.dataset.msgId = String(data._id);
  }
  const type = data?.msgType || data?.type || "text";
  const rawText = String(data?.text || "").trim();

  if (type === "form") {
    populateFormBubble(box, data, origin);
    return box;
  }

  const quoteHtml = buildReplyQuoteHtml(data);

  if (type === "image" || rawText.startsWith("image-")) {
    const url = rawText.replace(/^image-/, "");
    box.innerHTML = `${quoteHtml}<img src="${esc(url)}" class="chat-img" alt="Shared image">${buildMetaRowHtml(data, origin)}`;
    box.querySelector(".chat-img")?.addEventListener("click", () => {
      openImageLightbox(url);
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

function openImageLightbox(url) {
  if (!els.imagePreviewModal || !els.previewModalImg) return;
  pendingImageSelection = null;
  els.previewModalImg.src = url;
  els.sendImageConfirmBtn?.classList.add("hidden");
  if (els.cancelImagePreviewBtn) els.cancelImagePreviewBtn.textContent = "Close";
  els.imagePreviewModal.classList.remove("hidden");
}

function closeImagePreviewModal() {
  els.imagePreviewModal?.classList.add("hidden");
  if (els.previewModalImg) els.previewModalImg.src = "";
  pendingImageSelection = null;
  if (els.sendImageConfirmBtn) {
    els.sendImageConfirmBtn.classList.remove("hidden");
    els.sendImageConfirmBtn.disabled = false;
    els.sendImageConfirmBtn.textContent = "Send Image";
  }
  if (els.cancelImagePreviewBtn) els.cancelImagePreviewBtn.textContent = "Cancel";
}

function openImageSendPreview(file, replaceState = null) {
  if (!file || !els.imagePreviewModal || !els.previewModalImg) return;
  pendingImageSelection = {
    file,
    replaceMessageId: replaceState?.replaceMessageId || null,
    targetBubble: replaceState?.targetBubble || null,
  };
  const reader = new FileReader();
  reader.onload = (ev) => {
    els.previewModalImg.src = ev.target?.result || "";
    if (els.sendImageConfirmBtn) {
      els.sendImageConfirmBtn.classList.remove("hidden");
      els.sendImageConfirmBtn.disabled = false;
      els.sendImageConfirmBtn.textContent = pendingImageSelection?.replaceMessageId
        ? "Update Image"
        : "Send Image";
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
              <span class="material-symbols-outlined" style="font-size:16px;">close</span>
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
  if (els.formBuilderHeading) els.formBuilderHeading.textContent = "Send Questions Form";
  if (els.formTitleInput) els.formTitleInput.value = "Get to Know You";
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
    els.formTitleInput.value = data.formTitle || (isAnswers ? "Form Answers" : "Questions for You");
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
  const formTitle = String(els.formTitleInput?.value || "").trim() || "Questions for You";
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

async function loadContacts() {
  try {
    const res = await fetch("/chats/contacts");
    contacts = await res.json();
    paintContacts();
    if (activeChat?.username && !activeChat.profileLink) {
      const matched = contacts.find(
        (c) => String(c.username || "").toLowerCase() === activeChat.username.toLowerCase(),
      );
      if (matched) {
        activeChat.profileLink = matched.profileLink || "";
        activeChat.slogan = matched.slogan || activeChat.slogan;
        if (matched.profileLink && els.profile) {
          els.profile.style.backgroundImage = `url(${matched.profileLink})`;
          els.profile.style.backgroundSize = "cover";
          els.profile.style.backgroundPosition = "center";
        }
        if (matched.slogan && els.slogan) {
          els.slogan.textContent = matched.slogan;
        }
        setAvatarBackground(els.callAvatar, matched.profileLink);
        setAvatarBackground(els.incomingAvatar, matched.profileLink);
      }
    }
  } catch (err) {
    console.error(err);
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
    document.querySelector(".noticBanner")?.classList.remove("hidden");
    return;
  }
  document.querySelector(".noticBanner")?.classList.add("hidden");
  els.contactsBody.innerHTML = "";
  list.forEach((contact) => {
    let mark = contact.read? (contact.lastMessageFrom == currentUser? "🔵" : "") : (contact.lastMessageFrom == currentUser? "🟢" : "🟡");
    const rawLast = String(contact.lastMessage || "").trim();
    const previewLast = rawLast.startsWith("image-") ? "📷 Photo" : rawLast;
    const isActiveContact = activeChat?.username && String(activeChat.username).toLowerCase() === String(contact.username || "").toLowerCase();
    const card = document.createElement("div");
    card.className = `CONTACTS${isActiveContact ? " active-chat-card" : ""}`;
    card.innerHTML = `
      <div class="CONTACTS-PROFILEPIC" style="background-image:url('${contact.profileLink || ""}'); background-size:cover; background-position:center;"></div>
      <div class="CONTACTS-INFO">
        <div class="pageTexts">
          <div class="topItems">
            <h3 class="CONTACTS-USERNAME">${esc(contact.username)}</h3>
            <span class="BADGE" style="${contact.unreadCount ? "" : "display:none;"}">${contact.unreadCount ? `${contact.unreadCount} New` : ""}</span>
          </div>
          <h4 class="${contact.unreadCount ? "newMessage" : ""}">${esc(previewLast ? `${mark} ${previewLast}`.trim() : "Start your conversation")}</h4>
        </div>
        <div class="CONTACTS-NOTE" style="${contact.slogan ? "" : "opacity:0;"}">${esc(contact.slogan || "")}</div>
      </div>
    `;

    const picEl = card.querySelector(".CONTACTS-PROFILEPIC");
    const nameEl = card.querySelector(".CONTACTS-USERNAME");
    if (picEl) {
      picEl.style.cursor = "pointer";
      picEl.addEventListener("click", (e) => {
        e.stopPropagation();
        openUserProfile(contact.username);
      });
    }
    if (nameEl) {
      nameEl.style.cursor = "pointer";
      nameEl.addEventListener("click", (e) => {
        e.stopPropagation();
        openUserProfile(contact.username);
      });
    }
    card
      .querySelector(".CONTACTS-INFO")
      .addEventListener("click", () => openChat(contact));
    els.contactsBody.appendChild(card);
  });
}

async function openChat(contact) {
  activeChat = {
    username: String(contact.username || "").trim(),
    profileLink: contact.profileLink || "",
    slogan: contact.slogan || "",
  };
  room = buildRoom(currentUser, activeChat.username);
  socket.emit("join-room", room);
  localStorage.setItem("chatInfo2", JSON.stringify(activeChat));

  els.chatView.classList.add("active");
  document.body.classList.add("chat-open");
  clearReplyTarget();
  paintContacts();
  els.username.textContent = activeChat.username;
  els.slogan.textContent = activeChat.slogan || "Start talking";
  els.profile.style.backgroundImage = activeChat.profileLink
    ? `url(${activeChat.profileLink})`
    : "";
  els.profile.style.backgroundSize = "cover";
  els.profile.style.backgroundPosition = "center";

  const admin = activeChat.username === "Admin Control";
  els.messageDiv.style.display = admin ? "none" : "flex";
  els.adminLock.classList.toggle("hidden", !admin);

  try {
    const res = await fetch("/chat/path4", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name2: activeChat.username }),
    });
    const data = await res.json();
    const all = [...(data.msgReceivedH || []), ...(data.msgSentH || [])].sort(
      (a, b) => getMessageTimestamp(a) - getMessageTimestamp(b),
    );
    els.body.innerHTML = "";
    all.forEach((msg) => {
      const origin =
        String(msg.from || "").trim() === currentUser ? "sent" : "received";
      els.body.appendChild(renderBubble(msg, origin));
    });
    scrollBottom("auto");
    markAsRead();
  } catch (err) {
    console.error(err);
  }
}

function closeChat() {
  if (callPhase !== "idle" || pc) endCall(true);
  clearReplyTarget();
  activeChat = null;
  room = "";
  els.chatView.classList.remove("active");
  document.body.classList.remove("chat-open");
  els.body.innerHTML = "";
  paintContacts();
}

function sendMessage() {
  const text = els.message.value.trim();
  if (!text || !activeChat?.username) return;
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
      }
      loadContacts();
    },
  );
}

async function uploadImage(file, replaceState = null) {
  if (!activeChat?.username || !file) return;
  const targetBubble = replaceState?.targetBubble || document.createElement("div");
  const activeReply = !replaceState?.replaceMessageId && replyingTo ? { ...replyingTo } : null;
  if (activeReply) clearReplyTarget();

  if (!replaceState?.targetBubble) {
    targetBubble.className = "SENDER-TEXT";
    targetBubble.innerHTML = `<div class="uploading-chip">Uploading image...</div>`;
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
      loadContacts();
      return;
    }

    const time = clock();
    replaceBubbleContent(
      targetBubble,
      { text: `image-${data.url}`, time, msgType: "image", ...(activeReply ? { replyTo: activeReply } : {}) },
      "sent",
    );
    socket.emit(
      "message",
      {
        from: currentUser,
        to: activeChat.username,
        text: `image-${data.url}`,
        time,
        msgType: "image",
        ...(activeReply ? { replyTo: activeReply } : {}),
      },
      (ackRes) => {
        if (ackRes?.ok && ackRes.message?._id) {
          replaceBubbleContent(targetBubble, ackRes.message, "sent");
        }
        loadContacts();
      },
    );
  } catch (err) {
    if (!replaceState?.targetBubble) {
      targetBubble.innerHTML = `<div class="upload-error">${esc(err.message || "Upload failed")}</div>`;
    } else {
      console.error("Image replace error:", err);
    }
  }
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
  els.callAvatar?.classList.remove("pulsing");
  els.callOverlay.classList.add("active");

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
      els.remoteVideo.play().catch(() => {});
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
  els.callAvatar?.classList.add("pulsing");
  setAvatarBackground(els.callAvatar, activeChat?.profileLink);
  els.callTitle.textContent = `${mode === "video" ? "Video" : "Voice"} call with ${activeChat.username}`;
  els.callStatus.textContent = "Calling...";
  els.callOverlay.classList.add("active");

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

  els.callAvatar?.classList.add("pulsing");
  setAvatarBackground(els.callAvatar, targetCall.callerAvatar || activeChat?.profileLink);
  els.callTitle.textContent = `${callMode === "video" ? "Video" : "Voice"} call with ${targetCall.from}`;
  els.callStatus.textContent = "Connecting...";
  els.callOverlay.classList.add("active");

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

  els.callAvatar?.classList.remove("pulsing");
  els.incoming.classList.remove("active");
  els.callOverlay.classList.remove("active");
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

function showLoader(show = true) {
  if (els.groupsLoader) els.groupsLoader.style.display = show ? "flex" : "none";
}

async function loadMyGroups() {
  if (!els.groupsList) return;
  showLoader(true);
  els.groupsList.innerHTML = "";
  try {
    const res = await fetch("/api/groups/my-groups", {
      credentials: "include",
    });
    const groups = await res.json();
    (groups || []).forEach((group) => {
      const item = document.createElement("div");
      item.className = "group-item";
      item.innerHTML = `<div class="group-icon" style="${group.icon?.match?.(/^https?:\/\//) ? `background-image:url('${group.icon}'); background-size:cover; background-position:center;` : ""}">${group.icon?.match?.(/^https?:\/\//) ? "" : group.icon || '<span class="material-symbols-outlined">group</span>'}</div><div class="group-info"><div class="group-name">${esc(group.name || "Unnamed")}</div><div class="group-desc">${group.membersCount || group.members?.length || "?"} members</div></div>`;
      item.addEventListener(
        "click",
        () => group._id && (window.location.href = `/groupChats/${group._id}`),
      );
      els.groupsList.appendChild(item);
    });
  } catch (err) {
    console.error(err);
  } finally {
    showLoader(false);
  }
}

async function loadCallHistory() {
  const callsTab = document.getElementById("tab-calls");
  const placeholder = callsTab?.querySelector(".calls-placeholder");

  if (!placeholder) return;

  try {
    const res = await fetch("/api/call-history", {
      credentials: "include",   // ← Important for authentication
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const calls = data.calls || [];

    if (calls.length === 0) {
      placeholder.innerHTML = `
        <h3 style="text-align: center; color: #aaa; margin: 60px 20px 20px">
          No recent calls
        </h3>
        <p style="text-align: center; color: #666; margin: 10px 20px">
          Your call history will appear here
        </p>
      `;
      return;
    }

    // Clear and prepare for calls
    placeholder.innerHTML = `
      <h3 style="text-align: center; color: #aaa; margin: 20px 20px 10px">
        Recent calls
      </h3>
    `;

    calls.forEach((call) => {
      const callItem = document.createElement("div");
      callItem.className = `call-item ${call.isMissed ? "missed" : ""}`;

      // Time calculation
      const diffMs = Date.now() - new Date(call.timestamp);
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
      const diffMinutes = Math.floor(diffMs / (1000 * 60));

      let timeString = diffDays > 0 
        ? (diffDays === 1 ? "Yesterday" : `${diffDays} days ago`)
        : diffHours > 0 
          ? `${diffHours}h ago`
          : diffMinutes > 0 
            ? `${diffMinutes}m ago` 
            : "Just now";

      // Add missed or duration info
      if (call.isMissed) {
        timeString += " • Missed";
      } else if (call.duration > 0) {
        const min = Math.floor(call.duration / 60);
        const sec = call.duration % 60;
        timeString += ` • ${min}:${sec.toString().padStart(2, "0")}`;
      }

      const icon = call.isMissed 
        ? "call_missed" 
        : call.type === "video" 
          ? "videocam" 
          : "call";

      callItem.innerHTML = `
        <div class="call-avatar" style="background: ${call.isMissed ? "#ff4444" : "#4CAF50"}"></div>
        <div class="call-info">
          <div class="call-name">${esc(call.user)} ${call.type === "video" ? "(Video)" : ""}</div>
          <div class="call-time">${timeString}</div>
        </div>
        <span class="call-type material-symbols-outlined">${icon}</span>
      `;

      // Click handler
      callItem.addEventListener("click", () => {
        const contact = contacts.find(c => c.username === call.user);
        
        openChat(contact || {
          username: call.user,
          profileLink: "",
          slogan: ""
        });
      });

      placeholder.appendChild(callItem);
    });

  } catch (err) {
    console.error("Failed to load call history:", err);
    placeholder.innerHTML = `
      <h3 style="text-align: center; color: #aaa; margin: 60px 20px 20px">
        Failed to load call history
      </h3>
    `;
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
    els.submitBtn.textContent = "Create";
  }
}

socket.on("serverReply", (data) => {
  loadContacts();
  if (!activeChat?.username) return;
  const from = String(data.from || "").trim();
  const to = String(data.to || "").trim();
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
  loadContacts();
  if (!updated?._id) return;
  const existing = findBubbleById(updated._id);
  if (!existing) return;
  const origin = String(updated.from || "").trim() === currentUser ? "sent" : "received";
  replaceBubbleContent(existing, updated, origin);
});

socket.on("message-deleted", (payload) => {
  loadContacts();
  if (!payload?._id) return;
  const existing = findBubbleById(payload._id);
  if (existing) existing.remove();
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
document.getElementById("CHAT-VIEW-IDENTITY")?.addEventListener("click", () => {
  if (activeChat?.username) openUserProfile(activeChat.username);
});
els.search?.addEventListener("input", paintContacts);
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
  closeImagePreviewModal();
  await uploadImage(
    file,
    replaceMessageId ? { replaceMessageId, targetBubble } : null,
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
    } catch {
      // ignore clipboard errors
    }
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
  if (e.key === "Escape") {
    if (els.msgOptionsModal && !els.msgOptionsModal.classList.contains("hidden")) {
      closeMessageOptionsMenu();
    }
    if (els.imagePreviewModal && !els.imagePreviewModal.classList.contains("hidden")) {
      closeImagePreviewModal();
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
      if (btn.dataset.tab === "communities") loadMyGroups();
      if (btn.dataset.tab === "calls") loadCallHistory();
    });
  });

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
});

loadContacts();
poller = setInterval(loadContacts, 2000);
