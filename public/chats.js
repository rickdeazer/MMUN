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
  picBtn: document.getElementById("PIC-BTN"),
  imageInput: document.getElementById("imageInput"),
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

function renderBubble(data, origin) {
  const box = document.createElement("div");
  box.className = bubbleClass(origin);
  const type = data.msgType || data.type || "text";

  if (type === "image" || String(data.text || "").startsWith("image-")) {
    const url = type === "image" ? data.text : String(data.text).slice(6);
    box.innerHTML = `<img src="${url}" class="chat-img" alt="Shared image"><span class="TIME">${data.time || clock()}</span>`;
    return box;
  }

  box.innerHTML = `<span class="msgText">${esc(data.text || "")}</span><span class="TIME">${data.time || clock()}</span>`;
  return box;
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
    const card = document.createElement("div");
    card.className = "CONTACTS";
    card.innerHTML = `
      <div class="CONTACTS-PROFILEPIC" style="background-image:url('${contact.profileLink || ""}'); background-size:cover; background-position:center;"></div>
      <div class="CONTACTS-INFO">
        <div class="pageTexts">
          <div class="topItems">
            <h3 class="CONTACTS-USERNAME">${esc(contact.username)}</h3>
            <span class="BADGE" style="${contact.unreadCount ? "" : "display:none;"}">${contact.unreadCount ? `${contact.unreadCount} New` : ""}</span>
          </div>
          <h4 class="${contact.unreadCount ? "newMessage" : ""}">${esc(mark + " " + contact.lastMessage || "Start your conversation")}</h4>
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
      (a, b) =>
        Number(String(a.time || "").replace(":", "")) -
        Number(String(b.time || "").replace(":", "")),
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
  activeChat = null;
  room = "";
  els.chatView.classList.remove("active");
  document.body.classList.remove("chat-open");
  els.body.innerHTML = "";
}

function sendMessage() {
  const text = els.message.value.trim();
  if (!text || !activeChat?.username) return;
  const time = clock();
  els.body.appendChild(renderBubble({ text, time, msgType: "text" }, "sent"));
  scrollBottom();
  els.message.value = "";
  els.message.style.height = "38px";
  socket.emit("message", {
    from: currentUser,
    to: activeChat.username,
    text,
    time,
    msgType: "text",
  });
}

async function uploadImage(file) {
  if (!activeChat?.username) return;
  const status = document.createElement("div");
  status.className = "SENDER-TEXT";
  status.innerHTML = `<div class="uploading-chip">Uploading image...</div>`;
  els.body.appendChild(status);
  scrollBottom();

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
    const time = clock();
    status.innerHTML = `<img src="${data.url}" class="chat-img" alt="Uploaded image"><span class="TIME">${time}</span>`;
    socket.emit("message", {
      from: currentUser,
      to: activeChat.username,
      text: `image-${data.url}`,
      time,
      msgType: "image",
    });
  } catch (err) {
    status.innerHTML = `<div class="upload-error">${esc(err.message || "Upload failed")}</div>`;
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
  els.body.appendChild(renderBubble(data, "received"));
  scrollBottom();
  markAsRead();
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
els.picBtn?.addEventListener("click", () => els.imageInput.click());
els.imageInput?.addEventListener("change", (e) => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (file) uploadImage(file);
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

  handleDeepLinkCall();
});

loadContacts();
poller = setInterval(loadContacts, 2000);
