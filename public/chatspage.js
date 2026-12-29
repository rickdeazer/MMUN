let sendBtn = document.getElementById("SEND-BTN");
let txtInput = document.getElementById("MESSAGE-INPUT");
let userName = document.getElementById("H-USERNAME");
let chat = document.getElementById("chatBody");
let mainSection = document.getElementById("mainSection");
let bottomBar = document.getElementById("BOTTOMBAR");
let userPic = document.getElementById("HEADER-PROFILEPIC");
let headerLogo = document.getElementById("HEADER-LOGO");
const formBtn = document.getElementById("FORM-BTN");
let videoCallBtn = document.getElementById("VIDEO-CALL");
let slogan = document.querySelector(".slogan");
let fileIcon = document.getElementById("FILE-ICON");
const picBtn = document.querySelector(".media-btn:nth-child(3)");
const imageInput = document.getElementById("imageInput");
const chatsPageRoot = document.getElementById("CHATS-PAGE");

let info1 =
  chatsPageRoot?.dataset?.currentUser?.trim() ||
  JSON.parse(localStorage.getItem("mainUser"));
let info2 = JSON.parse(localStorage.getItem("chatInfo2") || "{}");
info1 = typeof info1 === "string" ? info1.trim() : info1;
if (info2 && info2.username) info2.username = info2.username.trim();

let page = io();
window.__mmunSharedSocket = page;
window.__mmunActiveChatUser = info2?.username || "";
let room = "";

function buildPrivateRoom(userA, userB) {
  return [userA, userB]
    .map((value) =>
      String(value || "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b))
    .join("--");
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

if (info1) {
  localStorage.setItem("mainUser", JSON.stringify(info1));
}

if (info1 && info2?.username) {
  room = buildPrivateRoom(info1, info2.username);
}

let ringtone = new Audio("/Assets/audio/ring1.MP3");
ringtone.loop = true;

if (info1) {
  page.emit("register", info1);
}

if (room) {
  page.emit("join-room", room);
}

headerLogo.addEventListener("click", () => {
  headerLogo.style.animation = "headerLogo";
});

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

if (info2?.username) {
  showDmUnlockReceiptIfPending(info2.username);
}

async function markAsRead() {
  if (!info1 || !info2?.username) return;
  try {
    await fetch("/markAsRead", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mainUser: info1,
        receiver: info2.username,
      }),
    });
  } catch (err) {
    console.warn("markAsRead failed", err);
  }
}

function normalizeTime(timeStr) {
  if (!timeStr) return 0;
  const cleaned = timeStr.replace(/[^0-9]/g, "");
  if (cleaned.length < 3) return 0;
  const hh = parseInt(cleaned.slice(0, -2), 10) || 0;
  const mm = parseInt(cleaned.slice(-2), 10) || 0;
  return hh * 60 + mm;
}

function formatTime(timeStr) {
  if (!timeStr) return "";
  const cleaned = timeStr.replace(/[^0-9]/g, "");
  if (cleaned.length !== 4) return timeStr;
  return cleaned.slice(0, 2) + ":" + cleaned.slice(2);
}

function renderMsgBubble(msg, origin) {
  const bubble = document.createElement("div");
  bubble.className = origin === "sent" ? "SENDER-TEXT" : "RECEPIENT-TEXT";
  if (msg?._id) bubble.dataset.msgId = String(msg._id);
  const time = formatTime(msg.time);

  if (msg.msgType === "form") {
    bubble.innerHTML = `
      <strong>Form #${escapeHtml(msg.formId || "Unknown")} ${origin === "sent" ? "Sent" : "Received"} ❤️</strong><br><br>
      ${(Array.isArray(msg.questions) ? msg.questions : [])
        .map((q) => `• <b>${escapeHtml(q.question)}:</b> ${escapeHtml(q.answer || "N/A")}`)
        .join("<br>")}
      <span class="TIME">${escapeHtml(time)}</span>
    `;
  } else if (
    msg.type === "image" ||
    msg.msgType === "image" ||
    (msg.text && String(msg.text).startsWith("image-"))
  ) {
    const url = String(msg.text || "").trim().replace(/^image-/, "");
    const src = window.MMUNChatCache ? window.MMUNChatCache.getImageSrc(url) : url;
    bubble.innerHTML = `
      <img src="${escapeHtml(src)}" class="chat-img" />
      <span class="TIME">${escapeHtml(time)}</span>
    `;
    const imgEl = bubble.querySelector(".chat-img");
    if (imgEl && window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(imgEl, url);
  } else {
    bubble.innerHTML = `
      <span class="msgText">${escapeHtml(msg.text || "")}</span>
      <span class="TIME">${escapeHtml(time)}</span>
    `;
  }
  return bubble;
}

async function openChat() {
  const peer = String(info2?.username || "").trim();
  if (!peer) return;

  // Check instant local MRU cache (max 3 DMs) before touching the network
  let cachedThread = null;
  if (window.MMUNChatCache && info1) {
    try {
      cachedThread = await window.MMUNChatCache.getThread(info1, "dm", peer);
    } catch {}
  }

  if (cachedThread && Array.isArray(cachedThread.messages) && cachedThread.messages.length > 0) {
    chat.innerHTML = "";
    cachedThread.messages.forEach((msg) => {
      const origin = String(msg.from || "").trim() === info1 ? "sent" : "received";
      chat.appendChild(renderMsgBubble(msg, origin));
    });
    scrollToBottom();
    chat.style.opacity = "1";
    markAsRead();
    window.MMUNChatCache?.touchThread(info1, "dm", peer);

    // Silent incremental delta sync (only strictly newer messages)
    const cachedLatestId = String(cachedThread.latestMsgId || "").trim();
    if (cachedLatestId) {
      try {
        const dRes = await fetch("/chat/path4", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name2: peer, afterId: cachedLatestId }),
        });
        if (dRes.ok) {
          const dData = await dRes.json();
          const newer = Array.isArray(dData.messages) ? dData.messages : [];
          if (newer.length > 0) {
            newer.forEach((msg) => {
              if (msg._id && chat.querySelector(`[data-msg-id="${CSS.escape(String(msg._id))}"]`)) return;
              const origin = String(msg.from || "").trim() === info1 ? "sent" : "received";
              chat.appendChild(renderMsgBubble(msg, origin));
            });
            scrollToBottom();
            window.MMUNChatCache?.appendMessages(info1, "dm", peer, newer);
          }
        }
      } catch (err) {
        console.warn("chatspage delta sync skipped:", err);
      }
    }
    return;
  }

  try {
    const res = await fetch("/chat/path4", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name2: peer }),
    });

    if (!res.ok) throw new Error("Chat load failed");

    const data = await res.json();
    chat.innerHTML = "";

    const allMsgs = Array.isArray(data.messages) && data.messages.length
      ? data.messages.map((m) => ({
          ...m,
          origin: String(m.from || "").trim() === info1 ? "sent" : "received",
        }))
      : [
          ...(data.msgReceivedH || []).map((m) => ({ ...m, origin: "received" })),
          ...(data.msgSentH || []).map((m) => ({ ...m, origin: "sent" })),
        ].sort((a, b) => normalizeTime(a.time) - normalizeTime(b.time));

    allMsgs.forEach((msg) => {
      chat.appendChild(renderMsgBubble(msg, msg.origin));
    });
    scrollToBottom();
    chat.style.opacity = "1";

    if (window.MMUNChatCache && info1) {
      window.MMUNChatCache.saveThread(info1, "dm", peer, {
        meta: {
          username: peer,
          profileLink: info2?.profileLink || "",
          slogan: info2?.slogan || "",
        },
        messages: allMsgs,
      });
    }
  } catch (err) {
    console.error(err);
    chat.innerHTML = `
      <div style="padding:20px;text-align:center;color:#888;">
        Could not load messages
      </div>
    `;
  }

  markAsRead();
}

fileIcon.addEventListener("click", () => {
  mediaPopup.style.display =
    mediaPopup.style.display === "flex" ? "none" : "flex";
});

document.addEventListener("click", (e) => {
  if (!mediaPopup.contains(e.target) && e.target !== fileIcon) {
    mediaPopup.style.display = "none";
  }
});

function scrollToBottom() {
  setTimeout(() => {
    mainSection.scrollTo({
      top: mainSection.scrollHeight,
      behavior: "smooth",
    });
  }, 50);
}

openChat();

if (info2?.username === "Admin Control") {
  sendBtn.style.display = "none";
  txtInput.style.display = "none";
  bottomBar.innerHTML = "@Admin Control- 2025: You cannot reply to this chat";
}

if (info2?.username) userName.innerHTML = escapeHtml(info2.username);
if (info2?.profileLink) {
  if (window.MMUNChatCache) {
    window.MMUNChatCache.hydrateBgEl(userPic, info2.profileLink);
  } else {
    userPic.style.background = `url(${info2.profileLink})`;
  }
  userPic.style.backgroundSize = "cover";
  userPic.style.backgroundPosition = "center";
}
if (info2?.slogan) {
  slogan.innerText = info2.slogan;
}

function submitUserProfileForm(targetUsername) {
  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/user";
  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "username";
  input.value = targetUsername || info2?.username || "";
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
}

let cpPeerStories = [];
let cpPeerAvatar = info2?.profileLink || "";
let cpStoryIdx = 0;
let cpStatusLoaded = false;
let cpStatusModal = null;

function formatCpRelTime(dateLike) {
  const ts = new Date(dateLike).getTime();
  if (Number.isNaN(ts)) return "Just now";
  const diff = Math.max(0, Date.now() - ts);
  const d = Math.floor(diff / 86400000);
  const h = Math.floor(diff / 3600000);
  const m = Math.floor(diff / 60000);
  if (d > 0) return d === 1 ? "Yesterday" : `${d}d ago`;
  if (h > 0) return `${h}h ago`;
  if (m > 0) return `${m}m ago`;
  return "Just now";
}

function applyCpStatusRing() {
  if (!userPic) return;
  const hasStories = cpPeerStories.length > 0;
  const hasUnviewed = cpPeerStories.some((s) => !s.viewedByMe);
  userPic.classList.toggle("has-active-status", hasStories);
  userPic.classList.toggle("has-unviewed-status", hasStories && hasUnviewed);
  userPic.classList.toggle("has-viewed-status", hasStories && !hasUnviewed);
  userPic.style.cursor = "pointer";
  userPic.title = hasStories ? (hasUnviewed ? "View new status" : "View status") : "View profile";
}

async function fetchPeerStatuses(force = false) {
  const target = String(info2?.username || "").trim().toLowerCase();
  if (!target) return [];
  if (cpStatusLoaded && !force) return cpPeerStories;
  try {
    const res = await fetch("/api/statuses", { credentials: "include" });
    if (!res.ok) return cpPeerStories;
    const data = await res.json().catch(() => ({}));
    const isSelf = target === String(info1 || "").trim().toLowerCase();
    if (isSelf) {
      cpPeerStories = Array.isArray(data.myStories) ? data.myStories : [];
    } else {
      const grp = (Array.isArray(data.groups) ? data.groups : []).find(
        (g) => String(g?.username || "").trim().toLowerCase() === target,
      );
      cpPeerStories = grp && Array.isArray(grp.stories) ? grp.stories : [];
      if (grp?.avatar) cpPeerAvatar = grp.avatar;
    }
    cpStatusLoaded = true;
    applyCpStatusRing();
  } catch (err) {
    console.warn("Failed to load peer status:", err);
  }
  return cpPeerStories;
}

function ensureCpStatusModal() {
  if (cpStatusModal) return cpStatusModal;
  cpStatusModal = document.createElement("div");
  cpStatusModal.className = "cp-status-modal hidden";
  cpStatusModal.innerHTML = `
    <div class="cp-status-card">
      <div class="cp-status-bars" id="cpStatusBars"></div>
      <div class="cp-status-head">
        <div class="cp-status-author" id="cpStatusAuthor">
          <div class="cp-status-avatar" id="cpStatusAvatar"></div>
          <div class="cp-status-meta">
            <h4 id="cpStatusUsername"></h4>
            <span id="cpStatusTime"></span>
          </div>
        </div>
        <button type="button" class="cp-status-close" id="cpStatusClose" aria-label="Close">×</button>
      </div>
      <div class="cp-status-body">
        <button type="button" class="cp-tap-zone left" id="cpStatusPrev" aria-label="Previous"></button>
        <button type="button" class="cp-tap-zone right" id="cpStatusNext" aria-label="Next"></button>
        <img id="cpStatusImg" class="cp-status-img" style="display:none;" alt="Status media" />
        <p id="cpStatusText" class="cp-status-text"></p>
      </div>
      <div class="cp-status-foot">
        <button type="button" class="cp-status-profile-btn" id="cpStatusOpenProfile">View Profile</button>
      </div>
    </div>
  `;
  document.body.appendChild(cpStatusModal);

  const close = () => cpStatusModal.classList.add("hidden");
  cpStatusModal.addEventListener("click", (e) => {
    if (e.target === cpStatusModal) close();
  });
  cpStatusModal.querySelector("#cpStatusClose").onclick = close;
  cpStatusModal.querySelector("#cpStatusAuthor").onclick = () => submitUserProfileForm(info2?.username);
  cpStatusModal.querySelector("#cpStatusOpenProfile").onclick = () => submitUserProfileForm(info2?.username);
  cpStatusModal.querySelector("#cpStatusPrev").onclick = () => {
    if (cpStoryIdx > 0) {
      cpStoryIdx -= 1;
      renderCpStatusStory();
    } else {
      close();
    }
  };
  cpStatusModal.querySelector("#cpStatusNext").onclick = () => {
    if (cpStoryIdx < cpPeerStories.length - 1) {
      cpStoryIdx += 1;
      renderCpStatusStory();
    } else {
      close();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (cpStatusModal.classList.contains("hidden")) return;
    if (e.key === "Escape") close();
    if (e.key === "ArrowRight") cpStatusModal.querySelector("#cpStatusNext").click();
    if (e.key === "ArrowLeft") cpStatusModal.querySelector("#cpStatusPrev").click();
  });
  return cpStatusModal;
}

function renderCpStatusStory() {
  const modal = ensureCpStatusModal();
  const story = cpPeerStories[cpStoryIdx];
  if (!story) {
    modal.classList.add("hidden");
    return;
  }
  modal.querySelector("#cpStatusBars").innerHTML = cpPeerStories
    .map((_, i) => `<div class="cp-status-bar ${i < cpStoryIdx ? "is-done" : i === cpStoryIdx ? "is-active" : ""}"></div>`)
    .join("");
  const av = modal.querySelector("#cpStatusAvatar");
  const avatarUrl = cpPeerAvatar || story.authorAvatar || "";
  if (avatarUrl) {
    av.style.backgroundImage = `url('${avatarUrl}')`;
    av.textContent = "";
  } else {
    av.style.backgroundImage = "";
    av.textContent = String(info2?.username || "?").charAt(0).toUpperCase();
  }
  modal.querySelector("#cpStatusUsername").textContent = info2?.username || "User";
  modal.querySelector("#cpStatusTime").textContent = formatCpRelTime(story.createdAt);

  const img = modal.querySelector("#cpStatusImg");
  if (story.mediaUrl) {
    if (window.MMUNChatCache) window.MMUNChatCache.hydrateImageEl(img, story.mediaUrl);
    else img.src = story.mediaUrl;
    img.style.display = "block";
  } else {
    img.src = "";
    img.style.display = "none";
  }
  const txt = modal.querySelector("#cpStatusText");
  txt.textContent = String(story.text || "").trim();
  txt.style.display = txt.textContent ? "block" : "none";

  modal.classList.remove("hidden");

  if (!story.isMine && !story.viewedByMe && story.id) {
    story.viewedByMe = true;
    applyCpStatusRing();
    fetch(`/api/statuses/${encodeURIComponent(story.id)}/view`, {
      method: "POST",
      credentials: "include",
    }).catch(() => {});
  }
}

fetchPeerStatuses(false);

userPic.addEventListener("click", async (e) => {
  e.stopPropagation();
  const stories = await fetchPeerStatuses(true);
  if (stories && stories.length > 0) {
    const firstUnviewed = stories.findIndex((s) => !s.viewedByMe);
    cpStoryIdx = firstUnviewed >= 0 ? firstUnviewed : 0;
    renderCpStatusStory();
    return;
  }
  submitUserProfileForm(info2?.username);
});

function send() {
  const text = txtInput.value.trim();
  if (!text) return;

  txtInput.style.height = "20px";

  const now = new Date();
  const time = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;

  const bubble = document.createElement("div");
  bubble.className = "SENDER-TEXT";
  bubble.innerHTML = `
    <span class="msgText">${escapeHtml(text)}</span>
    <span class="TIME">${time}</span>
  `;

  chat.appendChild(bubble);
  scrollToBottom();

  txtInput.value = "";

  page.emit(
    "message",
    {
      from: info1,
      to: info2.username,
      text: text,
      time: time,
      msgType: "text",
    },
    (res) => {
      if (res?.ok && res.message) {
        if (res.message._id) bubble.dataset.msgId = String(res.message._id);
        window.MMUNChatCache?.upsertMessage(info1, "dm", info2.username, res.message);
      }
    },
  );
}

sendBtn.addEventListener("click", send);

txtInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    send();
  }
});

txtInput.addEventListener("input", () => {
  txtInput.style.height = "auto";
  const h = txtInput.scrollHeight;
  txtInput.style.height = Math.min(h, 95) + "px";
});

page.on("serverReply", (data) => {
  if (data.to === info1 && data.from === info2.username) {
    if (data._id && chat.querySelector(`[data-msg-id="${CSS.escape(String(data._id))}"]`)) return;
    chat.appendChild(renderMsgBubble(data, "received"));
    window.MMUNChatCache?.upsertMessage(info1, "dm", info2.username, data);
    scrollToBottom();
    markAsRead();
  }
});

const previewModal = document.createElement("div");
previewModal.id = "image-preview-modal";
previewModal.style.cssText = `
  position: fixed; inset: 0; background: rgba(0,0,0,0.85);
  display: none; flex-direction: column; align-items: center; justify-content: center; z-index: 2000;
  color: white;
`;
document.body.appendChild(previewModal);

picBtn.addEventListener("click", () => imageInput.click());

imageInput.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  imageInput.value = "";

  const reader = new FileReader();
  reader.onload = (ev) => {
    previewModal.innerHTML = `
      <img src="${ev.target.result}" style="max-width:85vw; max-height:65vh; border-radius:12px; box-shadow:0 8px 32px rgba(0,0,0,0.7);" />
      <div style="margin-top:24px; display:flex; gap:40px;">
        <button id="sendImageBtn" style="padding:12px 40px; background:#00a884; color:white; border:none; border-radius:999px; font-weight:bold; cursor:pointer;">Send</button>
        <button id="cancelImageBtn" style="padding:12px 40px; background:transparent; color:white; border:2px solid white; border-radius:999px; cursor:pointer;">Cancel</button>
      </div>
    `;
    previewModal.style.display = "flex";

    document.getElementById("sendImageBtn").onclick = async () => {
      previewModal.style.display = "none";

      const tempBubble = document.createElement("div");
      tempBubble.className = "SENDER-TEXT";
      tempBubble.innerHTML = `<div style="padding:12px 20px; background:#e0f7fa; border-radius:18px;">Uploading image...</div>`;
      chat.appendChild(tempBubble);
      scrollToBottom();

      const formData = new FormData();
      formData.append("image", file);
      formData.append("from", info1);
      formData.append("to", info2.username);

      try {
        const res = await fetch("/upload-image", {
          method: "POST",
          body: formData,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);

        const data = await res.json();
        if (!data.success) throw new Error(data.message || "Upload failed");

        const timeStr = `${new Date().getHours().toString().padStart(2, "0")}:${new Date().getMinutes().toString().padStart(2, "0")}`;

        tempBubble.innerHTML = `
          <img src="${data.url}" class="chat-img" />
          <span class="TIME">${timeStr}</span>
        `;

        page.emit(
          "message",
          {
            from: info1,
            to: info2.username,
            text: `image-${data.url}`,
            time: timeStr,
            msgType: "image",
          },
          (ack) => {
            if (ack?.ok && ack.message) {
              if (ack.message._id) tempBubble.dataset.msgId = String(ack.message._id);
              window.MMUNChatCache?.upsertMessage(info1, "dm", info2.username, ack.message);
            }
          },
        );

        scrollToBottom();
      } catch (err) {
        console.error("Image upload/send failed:", err);
        tempBubble.innerHTML = `
          <div style="padding:12px 20px; background:#ffebee; color:#c62828; border-radius:18px;">
            Failed to send • ${err.message || "Try again"}
          </div>
        `;
      }
    };

    document.getElementById("cancelImageBtn").onclick = () => {
      previewModal.style.display = "none";
    };
  };
  reader.readAsDataURL(file);
});

formBtn.addEventListener("click", () => {
  const formId = Date.now();

  const bubble = document.createElement("div");
  bubble.className = "SENDER-TEXT";
  bubble.innerHTML = `
    <div class="editable-form">
      <div class="form-header">Form #${formId} (Edit & Submit Your Answers)</div>
      <div class="questions-container" id="questions-${formId}"></div>
      <div class="form-actions">
        <button type="button" class="add-question-btn">+ Add Question</button>
        <button type="button" class="send-form-btn">Submit</button>
        <button type="button" class="cancel-form-btn">Cancel</button>
      </div>
    </div>
  `;

  chat.appendChild(bubble);
  scrollToBottom();

  const questionsContainer = bubble.querySelector(`#questions-${formId}`);

  const defaultQuestions = [
    {
      question: "What is your name?",
      type: "text",
      placeholder: "Your name...",
    },
    {
      question: "What is your age?",
      type: "number",
      placeholder: "Your age...",
    },
    {
      question: "Where do you live?",
      type: "text",
      placeholder: "Your location...",
    },
    {
      question: "Institution / Occupation?",
      type: "text",
      placeholder: "School or job...",
    },
    {
      question: "Are you single?",
      type: "select",
      options: ["Select...", "Yes", "No", "It's complicated"],
    },
    {
      question: "What are you looking for in a partner?",
      type: "text",
      placeholder: "Your answer...",
    },
    {
      question: "Your hobbies?",
      type: "text",
      placeholder: "List your hobbies...",
    },
    {
      question: "Your love language?",
      type: "text",
      placeholder: "Affection? Gifts? Time?",
    },
    { question: "Your religion?", type: "text", placeholder: "Religion..." },
    {
      question: "Anything else?",
      type: "text",
      placeholder: "Optional message...",
    },
  ];

  function renderQuestions() {
    questionsContainer.innerHTML = "";
    defaultQuestions.forEach((q, idx) => {
      const wrapper = document.createElement("div");
      wrapper.className = "question-wrapper";
      wrapper.innerHTML = `
        <label>${q.question}</label>
        ${
          q.type === "select"
            ? `<select class="question">${q.options.map((opt) => `<option>${opt}</option>`).join("")}</select>`
            : `<input type="${q.type}" class="question" placeholder="${q.placeholder || ""}" />`
        }
        <button class="delete-q-btn" data-idx="${idx}">🗑️</button>
      `;
      questionsContainer.appendChild(wrapper);

      wrapper.querySelector(".delete-q-btn").onclick = () => {
        defaultQuestions.splice(idx, 1);
        renderQuestions();
      };
    });
  }

  renderQuestions();

  bubble.querySelector(".add-question-btn").onclick = () => {
    const newQ = prompt("Enter new question text:");
    if (newQ) {
      defaultQuestions.push({
        question: newQ,
        type: "text",
        placeholder: "Your answer...",
      });
      renderQuestions();
    }
  };

  bubble.querySelector(".cancel-form-btn").onclick = () => bubble.remove();

  bubble.querySelector(".send-form-btn").onclick = async (e) => {
    e.preventDefault();

    const questions = defaultQuestions.map((q, i) => {
      const input = questionsContainer.querySelectorAll(".question")[i];
      return {
        question: q.question,
        answer: input.value.trim() || "No answer",
      };
    });

    const now = new Date();
    const time = `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;

    const formData = {
      from: info1,
      to: info2.username,
      msgType: "form",
      formId,
      questions,
      time,
    };

    try {
      await fetch("/saveFormMessage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });

      page.emit("form-message", formData);

      bubble.innerHTML = `
        <strong>Form #${formId} Sent ❤️</strong><br><br>
        ${formData.questions.map((q) => `• <b>${q.question}:</b> ${q.answer}`).join("<br>")}
        <span class="TIME">${time}</span>
      `;
      scrollToBottom();
    } catch (err) {
      console.error(err);
      bubble.innerHTML +=
        '<br><span style="color:#e74c3c">Failed to send</span>';
    }
  };
});

page.on("form-message", (data) => {
  if (data.to === info1 && data.from === info2.username) {
    const bubble = document.createElement("div");
    bubble.className = "RECEPIENT-TEXT";
    bubble.innerHTML = `
      <strong>Form #${data.formId || "Unknown"} Received ❤️</strong><br><br>
      ${data.questions.map((q) => `• <b>${q.question}:</b> ${q.answer || "N/A"}`).join("<br>")}
      <span class="TIME">${data.time}</span>
    `;
    chat.appendChild(bubble);
    scrollToBottom();
    markAsRead();
  }
});

let pc = null;
let localStream = null;
let remoteStream = null;
let pendingOffer = null;

const statusEl = document.getElementById("statusEl");
const localVideo = document.getElementById("localVideo");
const remoteVideo = document.getElementById("remoteVideo");
const toggleCamBtn = document.getElementById("toggleCam");
const toggleMicBtn = document.getElementById("toggleMic");
const hangupBtn = document.getElementById("hangup");
const videoCallPopup = document.getElementById("videoCallPopup");
const acceptCallBtn = document.getElementById("acceptCallBtn");
const declineCallBtn = document.getElementById("declineCallBtn");
const video2Page = document.getElementById("video2Page");
const chatsPage = document.getElementById("CHATS-PAGE");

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

async function ensureLocalStream() {
  try {
    if (localStream) localStream.getTracks().forEach((t) => t.stop());
    localStream = await navigator.mediaDevices.getUserMedia({
      video: true,
      audio: true,
    });
    localVideo.srcObject = localStream;
    localVideo.muted = true;
    await localVideo.play();
    return true;
  } catch (err) {
    console.error("media error", err);
    statusEl.textContent = "Camera/mic access denied ❌";
    return false;
  }
}

function createPeerConnection() {
  pc = new RTCPeerConnection(ICE_CONFIG);

  pc.ontrack = (e) => {
    if (!remoteStream) remoteStream = new MediaStream();
    e.streams[0].getTracks().forEach((t) => remoteStream.addTrack(t));
    remoteVideo.srcObject = remoteStream;
    remoteVideo.play().catch(() => {});
    statusEl.textContent = "Connected 🎥";
  };

  pc.onicecandidate = (e) => {
    if (e.candidate)
      page.emit("ice-candidate", { room, candidate: e.candidate });
  };

  pc.oniceconnectionstatechange = () => {
    if (
      pc.iceConnectionState === "disconnected" ||
      pc.iceConnectionState === "failed"
    ) {
      statusEl.textContent = "Connection lost 🔌";
    }
  };
}

toggleCamBtn.onclick = () => {
  if (localStream) {
    const vt = localStream.getVideoTracks()[0];
    if (vt) {
      vt.enabled = !vt.enabled;
      toggleCamBtn.style.opacity = vt.enabled ? "1" : "0.5";
    }
  }
};

toggleMicBtn.onclick = () => {
  if (localStream) {
    const at = localStream.getAudioTracks()[0];
    if (at) {
      at.enabled = !at.enabled;
      toggleMicBtn.style.opacity = at.enabled ? "1" : "0.5";
    }
  }
};

hangupBtn.onclick = () => {
  if (pc) pc.close();
  pc = null;
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  if (remoteStream) remoteStream.getTracks().forEach((t) => t.stop());
  localStream = remoteStream = null;
  localVideo.srcObject = remoteVideo.srcObject = null;
  statusEl.textContent = "Call ended ❌";
  page.emit("user-left", { room });
  video2Page.classList.remove("active");
  setTimeout(() => {
    video2Page.style.display = "none";
    chatsPage.style.display = "flex";
  }, 300);
};

videoCallBtn.addEventListener("click", async () => {
  if (!info2?.username) return;
  if (!(await ensureLocalStream())) return;

  createPeerConnection();
  localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

  const offer = await pc.createOffer();
  await pc.setLocalDescription(offer);
  page.emit("video-offer", { room, offer, to: info2.username, from: info1 });

  video2Page.classList.add("active");
  chatsPage.style.display = "none";
  statusEl.textContent = "Calling... 📞";
});

const voiceCallBtn = document.getElementById("VOICE-CALL");
voiceCallBtn?.addEventListener("click", async () => {
  if (!info2?.username) return;

  try {
    if (localStream) localStream.getTracks().forEach((t) => t.stop());
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true });

    createPeerConnection();
    localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    page.emit("audio-call", { room, offer, to: info2.username, from: info1 });

    statusEl.textContent = "Audio call connecting... 📞";
  } catch (err) {
    console.error("Audio call error:", err);
    alert("Microphone access denied or unavailable");
  }
});

page.on("video-offer", ({ offer, to, from }) => {
  if (to === info1) {
    pendingOffer = offer;
    ringtone.currentTime = 0;
    ringtone.play();
    videoCallPopup.style.display = "flex";
    videoCallPopup
      .querySelector("p")
      ?.setAttribute("innerText", `📞 ${from} is calling...`);
    statusEl.textContent = "Incoming call... 📞";
  }
});

acceptCallBtn.addEventListener("click", async () => {
  ringtone.pause();
  videoCallPopup.style.display = "none";
  if (!pendingOffer) return;

  if (!(await ensureLocalStream())) return;

  createPeerConnection();
  localStream.getTracks().forEach((t) => pc.addTrack(t, localStream));

  await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer));
  const answer = await pc.createAnswer();
  await pc.setLocalDescription(answer);
  page.emit("video-answer", { room, answer });

  pendingOffer = null;
  video2Page.classList.add("active");
  video2Page.style.display = "flex";
  chatsPage.style.display = "none";
  statusEl.textContent = "Connected 🎥";
});

declineCallBtn.addEventListener("click", () => {
  videoCallPopup.style.display = "none";
  ringtone.pause();
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  localStream = null;
  pendingOffer = null;
  page.emit("call-declined", { to: info2.username });
  statusEl.textContent = "Call declined ❌";
});

page.on("video-answer", async ({ answer }) => {
  if (pc) await pc.setRemoteDescription(new RTCSessionDescription(answer));
  statusEl.textContent = "Connected 🎥";
});

page.on("ice-candidate", async ({ candidate }) => {
  if (candidate && pc) await pc.addIceCandidate(new RTCIceCandidate(candidate));
});

page.on("user-left", () => {
  ringtone.pause();
  if (pc) pc.close();
  pc = null;
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  localStream = null;
  statusEl.textContent = "Caller left 👋";
  video2Page.classList.remove("active");
  video2Page.style.display = "none";
  chatsPage.style.display = "flex";
  setTimeout(() => {
    video2Page.classList.remove("active");
  }, 100);
});

page.on("call-declined", () => {
  ringtone.pause();
  if (pc) pc.close();
  pc = null;
  if (localStream) localStream.getTracks().forEach((t) => t.stop());
  localStream = null;
  statusEl.textContent = "Call was declined ❌";
  video2Page.classList.remove("active");
  video2Page.style.display = "none";
  chatsPage.style.display = "flex";
});
