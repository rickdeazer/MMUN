/*|||$=$|||*/
import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import http from "http";
import { Server } from "socket.io";
import multer from "multer";
import fs from "fs";
import axios from "axios";
import connectionDb from "./Database/database.js";
import mongoose from "mongoose";
import path from "path";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { sendPushNotification, getUserPushTokens, getFirebasePublicConfig } from "./Controllers/pushNotificationService.js";
import {
  interests,
  Messages,
  Posts,
  userModel,
  comments,
  followers,
  settings,
  postComments,
  Group,
  groupMessages,
  CallHistory,
} from "./models/models.js";
import { Router } from "./Routes/routes.js";
import { announcementRouter } from "./Routes/announcement_routes.js";
import { jobsRouter } from "./Routes/jobs_routes.js";
import { tmtRouter } from "./Routes/tmt_routes.js";
import { applyRouter } from "./Routes/mmun-apply-routes.js";
import {
  authenticate,
  authenticateOptional,
} from "./middlewares/validations.js";
import upload, { imagekit } from "./multer.js";
import { Console } from "console";
import distributeAnnouncementToAll from "./Controllers/notifications_pushers/notificationsDistributor.js";
import {
  setNotifierIo,
  notifyDirectMessageNotic,
  notifyNewDisciple,
  notifyPostComment,
  notifyPostLike,
} from "./Controllers/announcements/catchyNotifier.js";

dotenv.config();
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
setNotifierIo(io);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(cookieParser());
const PORT = Number(process.env.PORT) || 3000;
export const APP_URL = process.env.PRODUCTION_URL;
app.use(cors());
app.use("/", Router);
app.use("/", announcementRouter);
app.use("/", jobsRouter);
app.use("/", tmtRouter);
app.use("/", applyRouter);
app.set("x-powered-by", false);
app.set("env", process.env.NODE_ENV);
app.get("/firebase-messaging-sw.js", (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Service-Worker-Allowed", "/");
  res.sendFile(path.resolve(process.cwd(), "public", "firebase-messaging-sw.js"));
});
app.get("/api/push/config", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json(getFirebasePublicConfig());
});
app.get("/api/push/sw-config.js", (req, res) => {
  const cfg = getFirebasePublicConfig();
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.send(`self.__MMUN_FIREBASE_PUBLIC = ${JSON.stringify(cfg)};\n`);
});
app.use(express.static("public"));
app.use("/", express.static("html"));
app.use("/mediafiles", express.static("mediafiles"));
app.use("/uploads", express.static("uploads"));
app.set("view engine", "ejs");
connectionDb();

const normalizeUsername = (value = "") => String(value).trim();
const getUserRoom = (username = "") =>
  `user:${normalizeUsername(username).toLowerCase()}`;
const getPrivateRoom = (userA = "", userB = "") =>
  [normalizeUsername(userA), normalizeUsername(userB)]
    .filter(Boolean)
    .map((name) => name.toLowerCase())
    .sort((a, b) => a.localeCompare(b))
    .join("--");

function parseCookieHeader(cookieHeader = "") {
  const cookies = {};
  String(cookieHeader || "")
    .split(";")
    .forEach((part) => {
      const idx = part.indexOf("=");
      if (idx === -1) return;
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (key) {
        try {
          cookies[key] = decodeURIComponent(val);
        } catch {
          cookies[key] = val;
        }
      }
    });
  return cookies;
}

async function areUsersInterested(userA, userB) {
  const a = normalizeUsername(userA);
  const b = normalizeUsername(userB);
  if (!a || !b || a.toLowerCase() === b.toLowerCase()) return false;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rxA = new RegExp(`^${esc(a)}$`, "i");
  const rxB = new RegExp(`^${esc(b)}$`, "i");
  const doc = await interests
    .findOne({
      status: "interested",
      $or: [
        { from: rxA, to: rxB },
        { from: rxB, to: rxA },
      ],
    })
    .lean();
  return Boolean(doc);
}

io.use((socket, next) => {
  try {
    const cookies = parseCookieHeader(socket.handshake?.headers?.cookie || "");
    const token = cookies.token || socket.handshake?.auth?.token || "";
    if (token && process.env.JWT_SECRET) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded?.username) {
        socket.authenticatedUsername = normalizeUsername(decoded.username);
        socket.username = socket.authenticatedUsername;
      }
    }
  } catch {
    // unauthenticated socket
  }
  next();
});

const activeCalls = new Map();
const CALL_SESSION_TTL_MS = 3 * 60 * 1000;

function getPublicBaseUrl() {
  const raw = String(APP_URL || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "");
  return raw ? `https://${raw}` : "";
}

function getCallHistoryDurationSeconds(answeredAt) {
  if (!answeredAt) return 0;
  return Math.max(1, Math.round((Date.now() - Number(answeredAt)) / 1000));
}

function getTargetTargetsForRoom(normalizedRoom, ...usernames) {
  let emitter = io.to(normalizedRoom);
  for (const name of usernames) {
    const clean = normalizeUsername(name);
    if (clean) emitter = emitter.to(getUserRoom(clean));
  }
  return emitter;
}

setInterval(() => {
  const now = Date.now();
  for (const [roomKey, call] of activeCalls.entries()) {
    if (!call || now - call.createdAt > CALL_SESSION_TTL_MS) {
      activeCalls.delete(roomKey);
    }
  }
}, 60 * 1000).unref?.();

let settingsState = "";
let settingsStateF = async () => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    let data = await settings.find();
    if (data.length > 0) {
      settingsState = true;
    } else {
      settingsState = false;
    }
  } catch (err) {
    console.warn("Could not query settings:", err.message);
  }
};
settingsStateF();
setTimeout(async () => {
  if (mongoose.connection.readyState !== 1 || settingsState) {
    return;
  } else {
    try {
      await settings.create({
        totalOnline: 0,
        appState: true,
      });
    } catch (err) {
      console.warn("Could not initialize settings:", err.message);
    }
  }
}, 1000);

io.on("connection", async (socket) => {

  if (socket.authenticatedUsername) {
    socket.join(getUserRoom(socket.authenticatedUsername));
  }

  socket.on("register", (username) => {
    const verifiedUser = socket.authenticatedUsername;
    if (verifiedUser) {
      socket.username = verifiedUser;
      socket.join(getUserRoom(verifiedUser));
    } else if (typeof username === "string" && username.trim()) {
      console.warn("Unauthenticated socket register ignored");
    } else {
      console.warn("Invalid username registration attempt");
    }
  });

  socket.on("message", async (data, ack) => {
    const verifiedFrom = socket.authenticatedUsername;
    if (!verifiedFrom) {
      socket.emit("error", { message: "Authentication required to send messages" });
      if (typeof ack === "function") ack({ ok: false, error: "Authentication required" });
      return;
    }

    if (!data?.to) {
      socket.emit("error", { message: "Missing recipient field" });
      if (typeof ack === "function") ack({ ok: false, error: "Missing recipient field" });
      console.warn("Invalid message - missing to:", data);
      return;
    }

    const from = verifiedFrom;
    const to = normalizeUsername(data.to);

    const allowed = await areUsersInterested(from, to);
    if (!allowed) {
      const denyMsg = "Messaging is only allowed when interest status is interested.";
      socket.emit("error", { message: denyMsg });
      if (typeof ack === "function") ack({ ok: false, error: denyMsg });
      return;
    }

    let newDate = new Date();
    const time =
      data.time ||
      `${newDate.getHours().toString().padStart(2, "0")}:${newDate.getMinutes().toString().padStart(2, "0")}`;
    const msgType = data.msgType || "text";
    const text = data.text || "";
    const replyTo = sanitizeReplyTo(data.replyTo);

    const messageData = {
      from,
      to,
      text,
      type: msgType,
      time,
      ...(replyTo ? { replyTo } : {}),
    };

    try {
      const savedMessage = await Messages.create(messageData);

      const response = {
        ...messageData,
        _id: savedMessage._id.toString(),
        userid: savedMessage._id.toString(),
        createdAt: savedMessage.createdAt,
      };

      io.to(getUserRoom(from))
        .to(getUserRoom(to))
        .emit("serverReply", response);

      if (typeof ack === "function") {
        ack({ ok: true, message: response });
      }

      // Send notification to receiver
      try {
        const cleanFrom = normalizeUsername(from);
        const cleanTo = normalizeUsername(to);
        const participants = await userModel
          .find(
            { username: { $in: [cleanTo, cleanFrom] } },
            { username: 1, fcmToken: 1, webFcmTokens: 1, profileLink: 1 },
          )
          .lean();
        const receiver = participants.find((u) => u.username === cleanTo);
        const sender = participants.find((u) => u.username === cleanFrom);
        notifyDirectMessageNotic(cleanFrom, cleanTo, msgType, text, sender?.profileLink);
        const receiverTokens = getUserPushTokens(receiver);
        if (receiverTokens.length) {
          const cleanImageUrl =
            msgType === "image" && text
              ? String(text).trim().replace(/^image-/, "")
              : "";
          const msgImages =
            cleanImageUrl
              ? [cleanImageUrl]
              : sender?.profileLink
                ? [sender.profileLink]
                : [];
          const msgBody =
            msgType === "image" ? `${from} sent you a photo` : `${from}: ${text}`;
          await sendPushNotification(
            "msg",
            receiverTokens,
            "New Message",
            msgBody,
            `https://${APP_URL}/chats?user=${from}`,
            true,
            msgImages,
          );
        }
      } catch (notifErr) {
        console.warn("Failed to send message notification:", notifErr.message);
      }

    } catch (err) {
      console.error("Failed to save message:", err.message, err.stack);
      if (typeof ack === "function") {
        ack({ ok: false, error: err.message });
      }
      socket.emit("error", {
        message: "Failed to send message",
        error: err.message,
      });
    }
  });

  socket.on("group-message", async (msg) => {
    if (!msg.groupId || !msg.from || !msg.username || !msg.text?.trim()) {
      socket.emit("error", { message: "Missing required fields" });
      return;
    }

    const groupId = msg.groupId.trim();

    // ────────────────────────────────────────────────
    // Use msg.from directly — it should be the ObjectId string
    // No need to query userModel again
    // ────────────────────────────────────────────────
    const fromId = msg.from.trim();

    // Optional: safety check (recommended)
    if (!mongoose.isValidObjectId(fromId)) {
      socket.emit("error", { message: "Invalid sender ID" });
      return;
    }

    let messageType = msg.type || "text";

    // form detection
    let isForm = false;
    try {
      const jsonStart = msg.text.indexOf("{");
      if (jsonStart !== -1) {
        const parsed = JSON.parse(msg.text.slice(jsonStart));
        if (parsed.title && Object.keys(parsed).length > 1) {
          isForm = true;
          messageType = "form";
        }
      }
    } catch (err) {
      // silent fail — not a form
    }

    if (msg.type === "image") {
      messageType = "image";
    }

    const messageData = {
      groupId,
      from: fromId, // ← correct field: from (ObjectId)
      username: msg.username.trim(),
      text: msg.text.trim(),
      type: messageType,
      time: new Date(),
      replyTo: msg.replyTo || null,
    };

    try {
      const savedMessage = await groupMessages.create(messageData);

      // Increment replyCount on parent message if this is a reply
      if (msg.replyTo && mongoose.isValidObjectId(msg.replyTo)) {
        await groupMessages
          .updateOne(
            {
              _id: msg.replyTo, // ← correct field is _id, not userId
              groupId, // extra safety
            },
            { $inc: { replyCount: 1 } },
          )
          .catch((err) => {
            console.warn("Could not increment replyCount:", err.message);
          });
      }

      // Prepare what to broadcast
      const broadcastMsg = {
        ...messageData,
        _id: savedMessage._id.toString(), // ← use _id (not userId)
        time: savedMessage.time.toISOString(),
        replyCount: savedMessage.replyCount || 0,
      };

      io.to(groupId).emit("group-message", broadcastMsg);

    } catch (err) {
      console.error("Failed to save group message:", err);
      socket.emit("error", { message: "Failed to send message" });
    }
  });

  socket.on("get-group-messages", async ({ groupId, limit = 50 }) => {
    if (!groupId) {
      socket.emit("error", { message: "Missing groupId" });
      return;
    }

    try {
      const messages = await groupMessages
        .find({ groupId: groupId.trim() })
        .sort({ time: -1 })
        .limit(limit)
        .lean();
      socket.emit("group-messages", messages.reverse());
    } catch (err) {
      console.error("Error loading group messages:", err);
      socket.emit("error", { message: "Could not load messages" });
    }
  });

  socket.on("join-room", (room) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;

    socket.join(normalizedRoom);
    socket.to(normalizedRoom).emit("user-joined", socket.id);
  });

socket.on("video-offer", async ({ room, offer, to, from, mediaType, isRenegotiation }) => {
  const callerName = normalizeUsername(from || socket.username);
  const calleeName = normalizeUsername(to);
  const normalizedRoom =
    String(room || "").trim() || getPrivateRoom(callerName, calleeName);

  if (!normalizedRoom || !offer) return;

  if (!socket.username && callerName) {
    socket.username = callerName;
    socket.join(getUserRoom(callerName));
  }
  socket.join(normalizedRoom);

  const callTypeNormalized = mediaType === "video" ? "video" : "voice";
  const mediaMode = mediaType === "video" ? "video" : "audio";

  // Renegotiation / fresh offer when callee joins late: update offer & relay without duplicating push/history
  const existingCall = activeCalls.get(normalizedRoom);
  if (isRenegotiation && existingCall && existingCall.status !== "ended" && existingCall.status !== "declined") {
    existingCall.offer = offer;
    existingCall.callerCandidates = [];
    getTargetTargetsForRoom(normalizedRoom, calleeName)
      .except(socket.id)
      .emit("video-offer", {
        offer,
        from: callerName,
        to: calleeName,
        room: normalizedRoom,
        mediaType: mediaMode,
        callerAvatar: existingCall.callerAvatar || "",
        isRenegotiation: true,
      });
    return;
  }

  let historyDoc = null;
  try {
    historyDoc = await CallHistory.create({
      caller: callerName,
      receiver: calleeName,
      callType: callTypeNormalized,
      direction: "outgoing",
      status: "missed",
      room: normalizedRoom,
    });
  } catch (err) {
    console.error("Failed to create call history record:", err);
  }

  let receiver = null;
  let caller = null;
  try {
    const participants = await userModel
      .find(
        { username: { $in: [calleeName, callerName] } },
        { username: 1, fcmToken: 1, webFcmTokens: 1, profileLink: 1 },
      )
      .lean();
    receiver = participants.find((u) => u.username === calleeName) || null;
    caller = participants.find((u) => u.username === callerName) || null;
  } catch (lookupErr) {
    console.warn("Failed to look up call participants:", lookupErr.message);
  }

  const actionToken = crypto.randomBytes(16).toString("hex");
  const callerAvatar = caller?.profileLink || "";

  activeCalls.set(normalizedRoom, {
    room: normalizedRoom,
    caller: callerName,
    callee: calleeName,
    callerAvatar,
    mediaType: mediaMode,
    offer,
    callerCandidates: [],
    calleeCandidates: [],
    status: "calling",
    actionToken,
    callHistoryId: historyDoc?._id || null,
    createdAt: Date.now(),
    answeredAt: null,
  });

  // Deliver offer to both the room AND the callee's personal user room (so it rings even from contact list)
  getTargetTargetsForRoom(normalizedRoom, calleeName)
    .except(socket.id)
    .emit("video-offer", {
      offer,
      from: callerName,
      to: calleeName,
      room: normalizedRoom,
      mediaType: mediaMode,
      callerAvatar,
    });

  // Send FCM CallStyle push notification with Accept, Decline, and Message URLs
  try {
    const callTokens = getUserPushTokens(receiver);
    if (callTokens.length) {
      const base = getPublicBaseUrl();
      const acceptUrl = `${base}/call/accept/${encodeURIComponent(normalizedRoom)}?user=${encodeURIComponent(callerName)}&mediaType=${encodeURIComponent(mediaMode)}`;
      const declineUrl = `${base}/call/decline/${encodeURIComponent(normalizedRoom)}?t=${encodeURIComponent(actionToken)}&user=${encodeURIComponent(callerName)}`;
      const messageUrl = `${base}/chats?user=${encodeURIComponent(callerName)}`;

      await sendPushNotification(
        "call",
        callTokens,
        callerName,
        `Incoming ${mediaMode === "video" ? "Video" : "Voice"} Call`,
        acceptUrl,
        true,
        callerAvatar ? [callerAvatar] : [],
        declineUrl,
        messageUrl,
      );
    }
  } catch (notifErr) {
    console.warn("Failed to send call notification:", notifErr.message);
  }
});

  socket.on("call-ringing", ({ room }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;
    const call = activeCalls.get(normalizedRoom);
    if (call && call.status === "calling") {
      call.status = "ringing";
    }
    if (call) {
      getTargetTargetsForRoom(normalizedRoom, call.caller)
        .except(socket.id)
        .emit("call-ringing", { room: normalizedRoom });
    }
  });

  socket.on("request-call-offer", async ({ room, action }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;
    socket.join(normalizedRoom);

    const call = activeCalls.get(normalizedRoom);
    if (
      call &&
      Date.now() - call.createdAt < CALL_SESSION_TTL_MS &&
      (call.status === "calling" || call.status === "ringing")
    ) {
      if (action === "join-call" && call.status === "calling") {
        call.status = "ringing";
        getTargetTargetsForRoom(normalizedRoom, call.caller)
          .except(socket.id)
          .emit("call-ringing", { room: normalizedRoom });
      }

      if (call.offer) {
        socket.emit("video-offer", {
          offer: call.offer,
          from: call.caller,
          to: call.callee,
          room: call.room,
          mediaType: call.mediaType,
          callerAvatar: call.callerAvatar || "",
          candidates: call.callerCandidates || [],
          replayed: true,
        });
      }

      getTargetTargetsForRoom(normalizedRoom, call.caller)
        .except(socket.id)
        .emit("callee-joined", { room: normalizedRoom, action: action || "join-call" });
      return;
    }

    let fallbackStatus = call?.status || "ended";
    if (!call) {
      try {
        const latest = await CallHistory.findOne({ room: normalizedRoom })
          .sort({ startTime: -1 })
          .lean();
        if (latest?.status) fallbackStatus = latest.status;
      } catch {
        // ignore lookup error
      }
    }
    socket.emit("call-unavailable", {
      room: normalizedRoom,
      status: fallbackStatus,
    });
  });

  socket.on("request-fresh-offer", ({ room }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;
    const call = activeCalls.get(normalizedRoom);
    if (!call || call.status === "ended" || call.status === "declined") return;
    getTargetTargetsForRoom(normalizedRoom, call.caller)
      .except(socket.id)
      .emit("request-fresh-offer", { room: normalizedRoom });
  });

  socket.on("video-answer", async ({ room, answer, mediaType }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom || !answer) return;
    socket.join(normalizedRoom);

    const call = activeCalls.get(normalizedRoom);
    if (call) {
      call.status = "answered";
      call.answeredAt = Date.now();
    }

    try {
      const filter = call?.callHistoryId
        ? { _id: call.callHistoryId }
        : { room: normalizedRoom, status: "missed" };
      await CallHistory.findOneAndUpdate(filter, { status: "answered" });
    } catch (err) {
      console.error("Failed to update call history:", err);
    }

    getTargetTargetsForRoom(normalizedRoom, call?.caller)
      .except(socket.id)
      .emit("video-answer", {
        answer,
        from: socket.id,
        room: normalizedRoom,
        mediaType: mediaType || call?.mediaType || "audio",
        candidates: call?.calleeCandidates || [],
      });
  });

  socket.on("ice-candidate", ({ room, candidate }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom || !candidate) return;

    const call = activeCalls.get(normalizedRoom);
    let peerName = "";
    if (call) {
      const sender = normalizeUsername(socket.username).toLowerCase();
      const isCaller = sender && sender === call.caller.toLowerCase();
      const bucket = isCaller ? call.callerCandidates : call.calleeCandidates;
      if (Array.isArray(bucket) && bucket.length < 60) {
        bucket.push(candidate);
      }
      peerName = isCaller ? call.callee : call.caller;
    }

    getTargetTargetsForRoom(normalizedRoom, peerName)
      .except(socket.id)
      .emit("ice-candidate", { candidate, from: socket.id, room: normalizedRoom });
  });

  socket.on("call-declined", async ({ room }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;

    const call = activeCalls.get(normalizedRoom);
    if (call) {
      call.status = "declined";
    }

    try {
      const filter = call?.callHistoryId
        ? { _id: call.callHistoryId }
        : { room: normalizedRoom, status: "missed" };
      await CallHistory.findOneAndUpdate(filter, {
        status: "declined",
        endTime: new Date(),
      });
    } catch (err) {
      console.error("Failed to update call history:", err);
    }

    getTargetTargetsForRoom(normalizedRoom, call?.caller, call?.callee)
      .except(socket.id)
      .emit("call-declined", { room: normalizedRoom });
  });

  socket.on("user-left", async ({ room }) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;

    const call = activeCalls.get(normalizedRoom);
    const wasUnanswered = call && (call.status === "calling" || call.status === "ringing");

    if (call) {
      const prevStatus = call.status;
      call.status = prevStatus === "answered" ? "ended" : "missed";
      const duration = prevStatus === "answered" ? getCallHistoryDurationSeconds(call.answeredAt) : 0;

      try {
        const filter = call.callHistoryId
          ? { _id: call.callHistoryId }
          : { room: normalizedRoom, status: prevStatus === "answered" ? "answered" : "missed" };
        await CallHistory.findOneAndUpdate(filter, {
          status: prevStatus === "answered" ? "ended" : "missed",
          endTime: new Date(),
          duration,
        });
      } catch (err) {
        console.error("Failed to update call history:", err);
      }

      if (wasUnanswered) {
        getTargetTargetsForRoom(normalizedRoom, call.caller, call.callee)
          .except(socket.id)
          .emit("call-cancelled", { room: normalizedRoom });
      }
      getTargetTargetsForRoom(normalizedRoom, call.caller, call.callee)
        .except(socket.id)
        .emit("user-left", { room: normalizedRoom });
      return;
    }

    try {
      await CallHistory.findOneAndUpdate(
        { room: normalizedRoom, status: "answered" },
        { status: "ended", endTime: new Date() },
      );
    } catch (err) {
      console.error("Failed to update call history:", err);
    }

    socket.to(normalizedRoom).emit("user-left", { room: normalizedRoom });
  });

  socket.on("form-message", async (data, ack) => {
    try {
      const from = socket.authenticatedUsername;
      const to = normalizeUsername(data?.to);
      if (!from || !to || !Array.isArray(data?.questions) || !data.questions.length) {
        if (typeof ack === "function") ack({ ok: false, error: "Invalid form payload" });
        return;
      }
      const allowed = await areUsersInterested(from, to);
      if (!allowed) {
        if (typeof ack === "function") {
          ack({ ok: false, error: "Messaging is only allowed when interest status is interested." });
        }
        return;
      }
      const formId = String(data.formId || Date.now());
      const formStatus = data.formStatus === "answers" ? "answers" : "questions";
      // Prevent duplicate DB save if /saveFormMessage already persisted this form recently
      const existing = await Messages.findOne({
        from,
        to,
        type: "form",
        formId,
        formStatus,
      }).lean();
      if (existing) {
        if (typeof ack === "function") ack({ ok: true, message: existing });
        return;
      }
      const saved = await saveAndNotifyFormMessage({ ...data, from, to, formId, formStatus });
      if (typeof ack === "function") ack({ ok: true, message: saved });
    } catch (err) {
      console.error("Socket form-message error:", err);
      if (typeof ack === "function") ack({ ok: false, error: err.message });
    }
  });

  socket.on("disconnect", async () => {
    if (socket.username) {
    
    }

    try {
      await settings.updateOne(
        {},
        { $inc: { totalOnline: -1 } },
        { upsert: true },
      );
    } catch (err) {
      console.warn("Could not update totalOnline on disconnect:", err.message);
    }
  });
});

function sanitizeReplyTo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const messageId = String(raw.messageId || raw._id || "").trim();
  const from = normalizeUsername(raw.from);
  const type = ["text", "image", "form"].includes(raw.type) ? raw.type : "text";
  const text = String(raw.text || "").trim().slice(0, 220);
  if (!messageId && !text) return null;
  return { messageId, from, text, type };
}

function sanitizeFormQuestions(rawQuestions = []) {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions
    .map((q) => {
      const question = String(q?.question || "").trim();
      if (!question) return null;
      const type = ["text", "number", "select"].includes(q?.type) ? q.type : "text";
      const options = Array.isArray(q?.options)
        ? q.options.map((o) => String(o || "").trim()).filter(Boolean)
        : [];
      const placeholder = String(q?.placeholder || "").trim();
      const answer = String(q?.answer || "").trim();
      return { question, type, options, placeholder, answer };
    })
    .filter(Boolean);
}

function buildFormSummaryText(formTitle, questions, formStatus) {
  const title = String(formTitle || "Question Form").trim();
  const count = Array.isArray(questions) ? questions.length : 0;
  if (formStatus === "answers") {
    return `✅ Form Answers: ${title} (${count} ${count === 1 ? "answer" : "answers"})`;
  }
  return `📋 ${title} (${count} ${count === 1 ? "question" : "questions"})`;
}

async function saveAndNotifyFormMessage(payload) {
  const from = normalizeUsername(payload.from);
  const to = normalizeUsername(payload.to);
  const cleanQuestions = sanitizeFormQuestions(payload.questions);
  if (!from || !to || !cleanQuestions.length) {
    throw new Error("Form must include a recipient and at least one question");
  }

  const now = new Date();
  const time =
    String(payload.time || "").trim() ||
    `${now.getHours().toString().padStart(2, "0")}:${now.getMinutes().toString().padStart(2, "0")}`;
  const formId = String(payload.formId || Date.now());
  const formStatus = payload.formStatus === "answers" ? "answers" : "questions";
  const formTitle = String(payload.formTitle || (formStatus === "answers" ? "Form Answers" : "Quick Question")).trim();
  const replyToFormId = payload.replyToFormId ? String(payload.replyToFormId).trim() : null;
  const replyTo = sanitizeReplyTo(payload.replyTo);
  const summaryText = buildFormSummaryText(formTitle, cleanQuestions, formStatus);

  const savedDoc = await Messages.create({
    from,
    to,
    text: summaryText,
    type: "form",
    formId,
    formTitle,
    formStatus,
    replyToFormId,
    questions: cleanQuestions,
    time,
    ...(replyTo ? { replyTo } : {}),
  });

  const response = {
    _id: savedDoc._id.toString(),
    userid: savedDoc._id.toString(),
    from,
    to,
    text: summaryText,
    type: "form",
    msgType: "form",
    formId,
    formTitle,
    formStatus,
    replyToFormId,
    questions: cleanQuestions,
    replyTo: savedDoc.replyTo || null,
    time,
    createdAt: savedDoc.createdAt,
  };

  io.to(getUserRoom(from)).to(getUserRoom(to)).emit("serverReply", response);
  io.to(getUserRoom(from)).to(getUserRoom(to)).emit("form-message", response);

  try {
    const participants = await userModel
      .find(
        { username: { $in: [to, from] } },
        { username: 1, fcmToken: 1, webFcmTokens: 1, profileLink: 1 },
      )
      .lean();
    const receiver = participants.find((u) => u.username === to);
    const sender = participants.find((u) => u.username === from);
    notifyDirectMessageNotic(from, to, "text", summaryText, sender?.profileLink);
    const receiverTokens = getUserPushTokens(receiver);
    if (receiverTokens.length) {
      await sendPushNotification(
        "msg",
        receiverTokens,
        "New Form Message",
        `${from}: ${summaryText}`,
        `https://${APP_URL}/chats?user=${from}`,
        true,
        sender?.profileLink ? [sender.profileLink] : [],
      );
    }
  } catch (notifErr) {
    console.warn("Failed to send form notification:", notifErr.message);
  }

  return response;
}

app.post(
  "/profile/update/pics",
  upload.any(),
  authenticate,
  async (req, res) => {
    try {
      let username = req.user.username?.trim();
      if (!username) {
        return res
          .status(401)
          .json({ message: "Auth Error. Account flagged." });
      }
      const user = await userModel.findOne({ username });
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      let gallery = user.gallaryLinks
        ? Array.isArray(user.gallaryLinks)
          ? [...user.gallaryLinks]
          : user.gallaryLinks.split(",").filter(Boolean)
        : [];

      const updates = {};

      for (const file of req.files || []) {
        let folder = "/profile";
        if (file.fieldname.startsWith("gallery")) {
          folder = "/gallery";
        }

        let url;
        let fileStream = null;

        try {
          fileStream = fs.createReadStream(file.path);
          const response = await imagekit.upload({
            file: fileStream,
            fileName: file.filename,
            folder: folder,
            useUniqueFileName: true,
          });

          url = response.url;
        } finally {
          fileStream?.destroy();
          if (file?.path) {
            await fs.promises.unlink(file.path).catch(() => {});
          }
        }

        if (file.fieldname.startsWith("prof")) {
          updates.profileLink = url;
        } else if (file.fieldname.startsWith("gallery_")) {
          const idx = parseInt(file.fieldname.split("_")[1], 10);
          if (!isNaN(idx)) {
            while (gallery.length <= idx) gallery.push("");
            gallery[idx] = url;
          } else {
            gallery.push(url);
          }
        } else {
          gallery.push(url);
        }
      }

      if (gallery.length > 0) {
        updates.gallaryLinks = gallery.join(",");
      }

      if (Object.keys(updates).length === 0) {
        return res.json({ message: "No files were uploaded" });
      }

      const updatedUser = await userModel.findOneAndUpdate(
        { username },
        { $set: updates },
        { new: true },
      );

      res.json({
        message: "Profile pictures updated successfully",
        profileLink: updatedUser.profileLink,
        gallaryLinks: updatedUser.gallaryLinks,
      });
    } catch (err) {
      console.error("Profile pics upload error:", err);
      res.status(500).json({ message: "Upload failed", error: err.message });
    }
  },
);

app.post("/profile/update/text", authenticate, async (req, res) => {
  try {
    const username = req.user.username;

    const allowedFields = [
      // basic profile
      "blogTitle",
      "slogan",
      "course",
      "year",
      "tribe",
      "relationship",
      "locality",
      "religion",
      "skinColor",
      "eyeColor",

      // preferences / personal
      "favoriteColor",
      "favoriteFood",
      "bestFriend",
      "favoriteMovie",
      "favoriteBook",
      "favoriteMusic",
      "hobbies",

      // about sections
      "aboutMe",
      "aboutYou",

      // social handles & links
      "instagramHandle",
      "instagramLink",
      "whatsappHandle",
      "whatsappNumber",
      "facebookHandle",
      "facebookLink",
      "whatsappDefaultMsg",

      // privacy flags (add all missing ones here)
      "tribePublic",
      "relationshipPublic",
      "localityPublic",
      "religionPublic",
      "skinColorPublic",
      "eyeColorPublic",
      "favoriteColorPublic",
      "favoriteFoodPublic",
      "bestFriendPublic",
      "favoriteMoviePublic",
      "favoriteBookPublic",
      "favoriteMusicPublic",
      "hobbiesPublic",
      "instagramPublic",
      "whatsappPublic",
      "facebookPublic",
    ];

    const body = req.body;
    const updateData = {};

    allowedFields.forEach((field) => {
      if (body[field] === undefined || body[field] === null) {
        return;
      }

      if (field.endsWith("Public")) {
        updateData[field] =
          body[field] === "true" || body[field] === true || body[field] === 1;
      } else {
        let value = String(body[field]);

        value = value.replace(
          /[\x00-\x1F\x7F-\x9F\u200B-\u200F\u202A-\u202E\u2066-\u206F\uFEFF]/g,
          "",
        );

        value = value.replace(/\\/g, "\\\\");

        value = value.trim();

        const generousMax = 2500;
        if (value.length > generousMax) {
          value = value.slice(0, generousMax);
        }

        updateData[field] = value;
      }
    });
    let date = new Date(Date.now());
    updateData.lastSeen = date;
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
    }

    const updatedDoc = await userModel.findOneAndUpdate(
      { username },
      { $set: updateData },
      { new: true, runValidators: true },
    );

    if (!updatedDoc) {
      return res.status(404).json({
        success: false,
        message: "User profile not found",
      });
    }

    res.json({
      success: true,
      message: "Profile updated successfully",
      updatedFields: updateData,
    });
  } catch (error) {
    console.error("Profile text update error:", error);
    res.status(500).json({
      success: false,
      message: "Server error during update",
      error: error.message,
    });
  }
});
app.get("/checkUsername", async (req, res) => {
  try {
    const username = typeof req.query.username === "string" ? req.query.username.trim() : "";

    if (
      !username ||
      username.length < 4 ||
      username.length > 12 ||
      !/^[a-zA-Z0-9_-]+$/.test(username)
    ) {
      return res.json({ available: false });
    }

    const existing = await userModel.findOne(
      { username: { $regex: `^${username}$`, $options: "i" } },
      { _id: 1 },
    );

    res.json({ available: !existing });
  } catch (error) {
    console.error("Username check error:", error);
    res.status(500).json({ available: false });
  }
});

app.get("/checkEmail", async (req, res) => {
  try {
    const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";

    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.json({ available: false, valid: false });
    }

    const existing = await userModel.findOne({ email }, { _id: 1 }).lean();
    res.json({ available: !existing, valid: true });
  } catch (error) {
    console.error("Email check error:", error);
    res.status(500).json({ available: false, valid: false });
  }
});
app.post("/interests/accept", authenticate, async (req, res) => {
  const to = String(req.user?.username || "").trim();
  const from = typeof req.body?.from === "string" ? req.body.from.trim() : "";
  if (!to || !from) {
    return res.status(400).json({ status: false, error: "Invalid interest participant" });
  }
  try {
      const doc = await interests.findOneAndUpdate(
        { to, from, status: "pending" },
        { $set: { status: "interested" } },
      );
      const token = await userModel.findOne({ username: from }, { fcmToken: 1, webFcmTokens: 1 }).lean();
      const acceptTokens = getUserPushTokens(token);
      if(doc && acceptTokens.length){ 
        sendPushNotification(
        "msg",
        acceptTokens, 
        `Hey ${from}.`, 
        `${to} is also interested in you`, 
        `https://${APP_URL}/interests`,
        false,
        req.user.profileLink ? [req.user.profileLink] : []
    );
      
    }
    res.json({ status: true });
  } catch (err) {
    res.json({ status: false, error: err });
  }
});

app.post("/interests/decline", authenticate, async (req, res) => {
  const to = String(req.user?.username || "").trim();
  const from = typeof req.body?.from === "string" ? req.body.from.trim() : "";
  if (!to || !from) {
    return res.status(400).json({ status: false, error: "Invalid interest participant" });
  }
  try {
    const declineDoc = await interests.findOneAndUpdate(
      { to, from, status: "pending" },
      { $set: { status: "declined" } },
    );
    const token = await userModel.findOne({ username: from }, { fcmToken: 1, webFcmTokens: 1 }).lean();
    const declineTokens = getUserPushTokens(token);
    if(declineDoc && declineTokens.length){ 
        sendPushNotification(
        "msg",
        declineTokens, 
        "MMUN", 
        `${to} declined your interest.`, 
        `https://${APP_URL}/interests`,
        false,
        req.user.profileLink ? [req.user.profileLink] : []
    );
      }
    res.json({ status: true });
  } catch (err) {
    res.json({ status: false, error: err });
  }
});

app.post("/post/comments", authenticate, async (req, res) => {
  const from = req.user.username?.trim();
  let { to, comment } = req.body;
  if (!from || !to || !comment) {
    return res.status(400).json({ message: "All fields are required" });
  }
  to = to.trim();
  const time = `${new Date().getHours()}:${new Date().getMinutes()}`;
  const userprofileFCM = await userModel.findOne({ username: to }, { fcmToken: 1, webFcmTokens: 1 }).lean();
  const commentTokens = getUserPushTokens(userprofileFCM);
  if (commentTokens.length){
    sendPushNotification(
          "msg",
          commentTokens, 
          `${from}, Commented on your profile`, 
          `${comment}`, 
          `https://${APP_URL}/modern/${from}`,
          false,
          req.user.profileLink ? [req.user.profileLink] : []
      );
  }
  const newComment = await comments.create({
    from,
    to,
    comment,
    likes: 0,
    time,
  });

  const commentdata = await userModel.findOneAndUpdate(
    { username: to },
    { $inc: { comments: 1 } },
  );
  return res.json({ success: true, comment: newComment });
});

app.post("/obtainComments", async (req, res) => {
  const { currentCommentUser } = req.body;
  if (!currentCommentUser)
    return res.status(400).json({ message: "User is required" });

  const userComments = await comments
    .find({ to: currentCommentUser })
    .sort({ _id: 1 });

  res.json({ success: true, comments: userComments });
});

app.post("/toggleLike", authenticate, async (req, res) => {
  const { commentId } = req.body;
  const username = req.user.username?.trim();

  if (!commentId || !username) {
    return res.status(400).json({ error: "Missing commentId or username" });
  }
  const comment = await comments.findById(commentId);
  if (!comment) return res.status(404).json({ error: "Comment not found" });
  const from = comment.from;
  const to = comment.to;
  const message = comment.comment;
  
  const likesCount = (comment.likedBy.length);
  let additionalMsg  = '';
    if (likesCount && likesCount == 1){
      additionalMsg = ' and 1 other ';
    } else if (likesCount && likesCount > 1){
      additionalMsg = ` and ${likesCount} others `}
  let validateToSend = false;
  if (comment.likedBy.includes(username)) {
    comment.likedBy = comment.likedBy.filter((u) => u !== username);
    comment.likes -= 1;
  } else {
    validateToSend = true;
    comment.likedBy.push(username);
    comment.likes += 1;
  }

  await comment.save();
  if(validateToSend){
    const profileLiker = await userModel.findOne({ username: from }, { fcmToken: 1, webFcmTokens: 1 }).lean();
    const tokens4 = getUserPushTokens(profileLiker);
    if (tokens4.length){
      sendPushNotification(
            "msg",
            tokens4, 
            `${username} ${additionalMsg}liked your comment on ${to}'s profile` , 
            `${message}`, 
            `https://${APP_URL}/modern/${username}`,
            true,
            req.user.profileLink ? [req.user.profileLink] : []
        );
    }
  }
  res.json({
    likes: comment.likes,
    liked: comment.likedBy.includes(username),
  });
});


app.post("/getFollowStatus", authenticate, async (req, res) => {
  let { to } = req.body;
  to = to.trim();
  const from = req.user.username.trim();
  const followDoc = await followers.findOne({ from, to });
  const isFollowing = !!followDoc;
  const followersCount = await followers.countDocuments({ to });

  res.json({ isFollowing, followersCount });
});

app.get("/followersCount", authenticate, async (req, res) => {
  const to = req.user.username.trim();
  const followersCount = await followers.countDocuments({ to });
  res.json({ followersCount });
});

app.post("/toggleFollow", async (req, res) => {
  let { from, to } = req.body;
  from = from.trim();
  to = to.trim();
  try {
    const existing = await followers.aggregate([
      { $match: { from, to } },
      {
        $lookup: {
          from: "users",
          localField: "to",
          foreignField: "username",
          as: "user",
        },
      },
      {
        $addFields: {
          fcmToken: "$user.fcmToken",
          webFcmTokens: "$user.webFcmTokens",
        },
      },
      {
        $project: {
          fcmToken: 1,
          webFcmTokens: 1,
          from: 1,
          to: 1,
        },
      },
    ]);
    const targetUserTokens =
      existing && existing.length > 0
        ? getUserPushTokens({
            fcmToken: existing[0].fcmToken?.[0],
            webFcmTokens: existing[0].webFcmTokens?.[0],
          })
        : [];
    const fromUser = await userModel.findOne({ username: from }, { profileLink: 1 }).lean();
    const fromImages = fromUser?.profileLink ? [fromUser.profileLink] : [];
    if (existing && existing.length > 0) {
      await followers.deleteOne({ from, to });
      if (targetUserTokens.length) {
        sendPushNotification(
          "msg",
          targetUserTokens,
          `MMUN`,
          `${from} is no longer your disciple`,
          `https://${APP_URL}/modern/${from}`,
          false,
          fromImages,
        );
      }
    } else {
      await followers.create({ from, to });
      notifyNewDisciple(from, to, fromUser?.profileLink);
      const userToken = await userModel.findOne(
        { username: to },
        { fcmToken: 1, webFcmTokens: 1 },
      ).lean();
      const followTokens = getUserPushTokens(userToken);
      if (followTokens.length) {
        sendPushNotification(
          "msg",
          followTokens,
          `MMUN `,
          `${from} has started following you.`,
          `https://${APP_URL}/modern/${from}`,
          false,
          fromImages,
        );
      }
    }

    const followersCount = await followers.countDocuments({ to });
    res.json({ followersCount });
  } catch (err) {
    console.error(err);
    res.json({ error: "Server error" });
  }
});

app.post("/viewProfile", authenticate, async (req, res) => {
  const mainUser = req.user.username;
  const { viewedUser } = req.body;

  let viewed = await userModel.findOne({ username: viewedUser });
  if (viewed.whoViewed.includes(mainUser)) {
    return res.json({
      viewsCount: viewed.viewsCount,
      hasViewed: true,
    });
  } else {
    try {
      let record = await userModel.findOneAndUpdate(
        { username: viewedUser },
        {
          $push: { whoViewed: mainUser },
          $inc: { viewsCount: 1 },
        },
        { new: true },
      );
      res.json({
        viewsCount: record.viewsCount,
        hasViewed: true,
      });
    } catch (error) {
      console.log(error);
    }
  }
});

app.get("/sysInfo", async (req, res) => {
  let data = await settings.find();
  res.json(data);
});
app.get("/versions/updates",(req,res)=>{
  res.render("versionUpdates.ejs")
})

app.post("/deleteComment", authenticate, async (req, res) => {
  try {
    let { commentId } = req.body;

    let comment = await comments.findById(commentId);

    if (!comment) return res.status(404).json({ error: "Comment not found" });

    if (comment.from !== req.user.username) {
      return res.status(403).json({ error: "Not allowed" });
    }

    await comments.findByIdAndDelete(commentId);

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/posts", upload.array("media[]"), authenticate, async (req, res) => {
  const uploadedFiles = req.files || [];
  try {
    const { description } = req.body;
    const mediaLinks = [];
    const mediaTypes = [];

    for (const file of uploadedFiles) {
      let fileStream = null;
      try {
        fileStream = fs.createReadStream(file.path);
        const response = await imagekit.upload({
          file: fileStream,
          fileName: file.filename,
          folder: file.fieldname.startsWith("prof")
            ? "/uploads/profile"
            : "/uploads/gallery",
        });

        mediaLinks.push(response.url);
        mediaTypes.push(file.mimetype.startsWith("video") ? "video" : "image");
      } finally {
        fileStream?.destroy();
        if (file?.path) {
          await fs.promises.unlink(file.path).catch(() => {});
        }
      }
    }

    const newPost = await Posts.create({
      fromName: req.user.username,
      fromPic: req.user.profileLink || "/mediafiles/defaultProfile.png",
      description,
      mediaLinks,
      mediaTypes,
      date: new Date(),
      likes: 0,
      likedBy: [],
      comments: [],
    });
    distributeAnnouncementToAll(newPost);
    res.json(newPost);
  } catch (err) {
    await Promise.all(
      uploadedFiles.map((f) =>
        f?.path ? fs.promises.unlink(f.path).catch(() => {}) : Promise.resolve(),
      ),
    );
    console.error("ImageKit upload error:", err);
    res.status(500).json({ error: "Failed to create post" });
  }
});

const renderPosts = async (username, res) => {
  try {
    const allPosts = await Posts.find({ fromName: username }).sort({
      createdAt: -1,
    });

    const normalizedPosts = allPosts.map((post) => {
      return {
        ...post.toObject(),
        mediaLink: Array.isArray(post.mediaLink)
          ? post.mediaLink
          : post.mediaLink
            ? [post.mediaLink]
            : [],
      };
    });

    res.json(normalizedPosts);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch posts" });
  }
};

app.get("/posts/data/:username", authenticate, async (req, res) => {
  let username = req.params.username;
  if (username === "false") {
    try {
      const allPosts = await Posts.find({}).sort({ createdAt: -1 });

      const normalizedPosts = allPosts.map((post) => {
        return {
          ...post.toObject(),
          mediaLink: Array.isArray(post.mediaLink)
            ? post.mediaLink
            : post.mediaLink
              ? [post.mediaLink]
              : [],
        };
      });

      res.json(normalizedPosts);
    } catch (err) {
      console.error(err);
      res.status(500).json({ message: "Failed to fetch posts" });
    }
  } else if (username === "vidualPosts") {
    username = req.user.username;
    renderPosts(username, res);
  } else {
    renderPosts(username, res);
  }
});

app.post("/post/commentsP",authenticate, async (req, res) => {
  const { postId, to, comment, time } = req.body;
  const from = req.user.username?.trim();
  const newComment = new postComments({
    postId,
    from,
    to,
    comment,
    time: time ? new Date(time) : Date.now(),
  });

  const savedComment = await newComment.save();
  const [userpostFCM, commentedPost] = await Promise.all([
    userModel.findOne({ username: to }, { fcmToken: 1, webFcmTokens: 1 }).lean(),
    mongoose.isValidObjectId(postId)
      ? Posts.findById(postId, { mediaLinks: 1, mediaTypes: 1, description: 1 }).lean()
      : null,
  ]);
  notifyPostComment(from, to, comment, commentedPost, req.user.profileLink);
  const commentPostTokens = getUserPushTokens(userpostFCM);
  if (commentPostTokens.length){
    const postMedia = Array.isArray(commentedPost?.mediaLinks)
      ? commentedPost.mediaLinks.filter((u, i) => u && commentedPost.mediaTypes?.[i] !== "video")
      : [];
    const notifImages = postMedia.length
      ? postMedia
      : (req.user.profileLink ? [req.user.profileLink] : []);
    sendPushNotification(
          "msg",
          commentPostTokens, 
          `New insight on your post from ${from}`, 
          `${comment}`, 
          `https://${APP_URL}/modern/${from}`,
          false,
          notifImages
      );
  }
  res.status(201).json(savedComment);
});

app.post("/post/commentsP", async (req, res) => {
  const { postId, from, to, comment, time } = req.body;
  const newComment = new postComments({
    postId,
    from,
    to,
    comment,
    time: time ? new Date(time) : Date.now(),
  });

  const savedComment = await newComment.save();
  res.status(201).json(savedComment);
});

app.post("/obtain/commentsP", async (req, res) => {
  const { postId, username } = req.body;

  try {
    const comments = await postComments
      .find({ postId })
      .sort({ time: 1 })
      .lean();

    const enriched = comments.map((c) => ({
      ...c,
      likesCount: c.likes || 0,
      hasLiked: username ? c.likedBy.includes(username) : false,
    }));

    res.json({ commentsData: enriched });
  } catch (err) {
    res.status(500).json({ error: "Failed to load comments" });
  }
});

app.get("/champions/data", async (req, res) => {
  try {
    const champions = await userModel
      .find({})
      .sort({ viewsCount: -1 })
      .select("username comments viewsCount");

    res.json({ champions });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Failed to fetch champions" });
  }
});

app.post("/posts/:postId/like", authenticate, async (req, res) => {
  const { postId } = req.params;
  const username = req.user.username?.trim();

  if (!username) {
    return res.status(400).json({ error: "Username is required" });
  }

  try {
    const post = await Posts.findById(postId);
    if (!post) {
      return res.status(404).json({ error: "Post not found" });
    }

    const alreadyLiked = post.likedBy.includes(username);

    if (alreadyLiked) {
      post.likedBy = post.likedBy.filter((u) => u !== username);
    } else {
      post.likedBy.push(username);
    }

    post.likes = post.likedBy.length;

    await post.save();

    if (!alreadyLiked && post.fromName && post.fromName !== username) {
      notifyPostLike(username, post.fromName, post, req.user.profileLink);
    }

    res.json({
      liked: !alreadyLiked,
      likesCount: post.likes,
    });
  } catch (err) {
    console.error("Like toggle error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/posts/:postId/likes",authenticate, async (req, res) => {
  const post = await Posts.findById(req.params.postId).select("likes likedBy");
  if (!post) return res.status(404).json({});
  let username = req.user?.username.trim();
  res.json({
    likes: post.likes || 0,
    hasLiked: post.likedBy?.includes(username || "") || false,
  });
});

app.post("/comments/:commentId/like",authenticate, async (req, res) => {
  const { commentId } = req.params;
  const username = req.user.username?.trim();

  if (!username) {
    return res.status(400).json({ error: "Username required" });
  }

  try {
    const comment = await postComments.findById(commentId);
    if (!comment) {
      return res.status(404).json({ error: "Comment not found" });
    }
    const likesCount = (comment.likedBy.length);
    let additionalMsg  = '';
    if (likesCount && likesCount == 1){
      additionalMsg = ' and 1 other ';
    } else if (likesCount && likesCount > 1){
      additionalMsg = ` and ${likesCount} others `}
    const alreadyLiked = comment.likedBy.includes(username);
    const to = comment.to;
    const from = comment.from;
    if (alreadyLiked) {
      comment.likedBy = comment.likedBy.filter((u) => u !== username);
    } else {
      comment.likedBy.push(username);
    }

    comment.likes = comment.likedBy.length;

    await comment.save();
    if(!alreadyLiked){
      const [savecommentuser, parentPost] = await Promise.all([
        userModel.findOne({ username: from }, { fcmToken: 1, webFcmTokens: 1 }).lean(),
        comment.postId
          ? Posts.findById(comment.postId, { mediaLinks: 1, mediaTypes: 1 }).lean()
          : null,
      ]);
      const tokens3 = getUserPushTokens(savecommentuser);
      const message = comment.comment;
      if (tokens3.length){
        const postMedia = Array.isArray(parentPost?.mediaLinks)
          ? parentPost.mediaLinks.filter((u, i) => u && parentPost.mediaTypes?.[i] !== "video")
          : [];
        const notifImages = postMedia.length
          ? postMedia
          : (req.user.profileLink ? [req.user.profileLink] : []);
        sendPushNotification(
              "msg",
              tokens3, 
              `${username} ${additionalMsg}liked your comment on ${to}'s post` , 
              `${message}`, 
              `https://${APP_URL}/modern/${username}`,
              false,
              notifImages
          );
      }
    }

    res.json({
      liked: !alreadyLiked,
      likesCount: comment.likes,
    });
  } catch (err) {
    console.error("Comment like error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/api/groups/my-groups", authenticate, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    const user = await userModel.findOne({ username: req.user.username }, { _id: 1 }).lean();
    if (!user) return res.json([]);
    const userId = user._id;

    const groups = await Group.find({ members: userId })
      .populate("admin", "username")
      .sort({ createdAt: -1 })
      .lean();

    const formatted = groups.map((g) => {
      const adminId = g.admin?._id ? g.admin._id.toString() : g.admin?.toString?.() || "";
      return {
        _id: g._id.toString(),
        name: g.name,
        icon: g.icon,
        description: g.description || "",
        admin: g.admin?.username || "Unknown",
        membersCount: Array.isArray(g.members) ? g.members.length : 0,
        isAdmin: adminId === userId.toString(),
      };
    });

    res.json(formatted);
  } catch (err) {
    console.error("[MY GROUPS ERROR]", err.message);
    res.status(500).json({ error: "Failed to fetch your groups" });
  }
});

app.post("/api/groups/join/:groupId", authenticate, async (req, res) => {
  const { username } = req.body;
  const { groupId } = req.params;

  if (!username) return res.status(400).json({ error: "Username is required" });
  if (!mongoose.isValidObjectId(groupId))
    return res.status(400).json({ error: "Invalid group ID" });

  try {
    const userToAdd = await userModel.findOne({ username });
    if (!userToAdd) return res.status(404).json({ error: "User not found" });

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).json({ error: "Group not found" });

    const userIdStr = userToAdd._id.toString();
    if (group.members.some((id) => id.toString() === userIdStr)) {
      return res.status(400).json({ error: "User is already a member" });
    }

    group.members.push(userToAdd._id);
    await group.save();

    await userModel.findByIdAndUpdate(userToAdd._id, {
      $push: { groups: group._id },
    });

    res.json({ message: `${username} added successfully!` });
  } catch (err) {
    console.error("[JOIN GROUP ERROR]", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/groupChats/:groupId", authenticate, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).send("Database offline");
    }
    const user = await userModel.findOne({ username: req.user.username }, { _id: 1 }).lean();
    if (!user) return res.status(404).send("User not found");
    const userId = user._id;
    const group = await Group.findById(req.params.groupId)
      .populate("members", "username")
      .populate("admin", "username");

    if (!group) return res.status(404).send("Group not found");

    const members = group.members.map((m) => m.username);

    res.render("groupChats", {
      groupName: group.name,
      groupIcon: group.icon,
      groupDescription: group.description || "No description",
      members: await userModel.find({ _id: { $in: group.members } }).lean(),
      admin: group.admin,
      currentUserId: userId.toString(),
      groupId: group._id.toString(),
      currentUsername: req.user.username,
    });
  } catch (err) {
    console.error(err);
    res.status(500).send("Server error");
  }
});

app.post(
  "/groups/create",
  authenticate,
  upload.single("icon"),
  async (req, res) => {
    try {
      const user = await userModel.findOne({ username: req.user.username }, { _id: 1 }).lean();
      if (!user) {
        if (req.file?.path) {
          await fs.promises.unlink(req.file.path).catch(() => {});
        }
        return res.status(404).json({ error: "User not found" });
      }
      const userId = user._id;

      const name = req.body?.name?.trim();
      const description = req.body?.description?.trim() || "";
      const iconUrl = req.body?.iconUrl?.trim();

      if (!name) {
        if (req.file?.path) {
          await fs.promises.unlink(req.file.path).catch(() => {});
        }
        return res.status(400).json({ error: "Group name is required" });
      }

      let finalIcon = iconUrl || null;

      if (req.file) {
        let fileStream = null;
        try {
          fileStream = fs.createReadStream(req.file.path);
          const ext = req.file.mimetype?.split("/")[1] || "png";
          const uploadResult = await imagekit.upload({
            file: fileStream,
            fileName: `${name.replace(/\s+/g, "-")}-${Date.now()}.${ext}`,
            folder: "/groups",
          });

          finalIcon = uploadResult.url;
        } catch (err) {
          console.error("ImageKit upload error:", err);
        } finally {
          fileStream?.destroy();
          if (req.file?.path) {
            await fs.promises.unlink(req.file.path).catch(() => {});
          }
        }
      }

      const group = await Group.create({
        name,
        description,
        icon: finalIcon,
        admin: userId,
        members: [userId],
      });

      await userModel.findByIdAndUpdate(userId, {
        $addToSet: { groups: group._id },
      }).catch(() => {});

      res.status(201).json(group);
    } catch (err) {
      console.error("Group creation error:", err);
      res.status(500).json({ error: "Server error while creating group" });
    }
  },
);

app.put("/api/groups/:groupId/description", authenticate, async (req, res) => {
  let arr1 = await userModel.find({ username: req.user.username });
  let userId = arr1[0]._id;

  try {
    const { description } = req.body;

    if (!description || !description.trim()) {
      return res.status(400).json({ error: "Description required" });
    }

    const group = await Group.findById(req.params.groupId).populate("admin");

    if (!group) return res.status(404).json({ error: "Group not found" });

    if (group.admin._id.toString() !== userId.toString()) {
      return res.status(403).json({ error: "Only admin can edit description" });
    }

    group.description = description.trim();
    await group.save();

    res.json({ success: true, description: group.description });
  } catch (err) {
    console.error("DESC UPDATE ERROR:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.post("/api/groups/:id/leave", authenticate, async (req, res) => {
  try {
    const groupId = req.params.id;
    let arr1 = await userModel.find({ username: req.user.username });
    let userId = arr1[0]._id;

    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ error: "Invalid group ID" });
    }

    const group = await Group.findById(groupId);
    if (!group) {
      return res.status(404).json({ error: "Group not found" });
    }

    const userIdStr = userId.toString();

    if (
      group.members.length === 1 &&
      group.members[0].toString() === userIdStr
    ) {
      return res.status(400).json({
        error: "You are the only member. Delete the group instead.",
      });
    }

    if (!group.members.some((id) => id.toString() === userIdStr)) {
      return res
        .status(400)
        .json({ error: "You're not a member of this group" });
    }

    group.members = group.members.filter((id) => id.toString() !== userIdStr);

    let adminTransferred = false;
    if (group.admin.toString() === userIdStr) {
      if (group.members.length > 0) {
        group.admin = group.members[0];
        adminTransferred = true;
      } else {
        await Group.findByIdAndDelete(groupId);
        return res.json({
          success: true,
          message: "Group deleted as last member left",
        });
      }
    }

    await group.save();

    await userModel.findByIdAndUpdate(userId, {
      $pull: { groups: groupId },
    });
    res.json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    console.error("[LEAVE GROUP ERROR]", error);
    res.status(500).json({ error: "Server error" });
  }
});

app.get(
  "/groups/join/:groupId/:groupName",
  authenticateOptional,
  async (req, res) => {
    const { groupId } = req.params;

    try {
      if (!req.user) {
        req.session = req.session || {};
        req.session.pendingGroupJoin = groupId;
        return res.redirect("/login");
      }

      const user = await userModel.findOne({ username: req.user.username });
      if (!user) return res.status(404).send("User not found");

      const group = await Group.findById(groupId);
      if (!group) return res.status(404).send("Group not found");

      const userIdStr = user._id.toString();
      if (!group.members.some((id) => id.toString() === userIdStr)) {
        group.members.push(user._id);
        await group.save();

        await userModel.findByIdAndUpdate(user._id, {
          $push: { groups: group._id },
        });
      }

      res.redirect(`/groupChats/${groupId}`);
    } catch (err) {
      console.error("[JOIN LINK ERROR]", err);
      res.status(500).send("Failed to join group");
    }
  },
);
app.post("/upload-image", upload.single("image"), async (req, res) => {
  if (!req.file)
    return res
      .status(400)
      .json({ success: false, message: "No file uploaded" });

  let fileStream = null;
  try {
    fileStream = fs.createReadStream(req.file.path);
    const result = await imagekit.upload({
      file: fileStream,
      fileName: req.file.filename,
      folder: "/chat-images",
      useUniqueFileName: true,
    });

    res.json({ success: true, url: result.url });
  } catch (err) {
    console.error("ImageKit upload error:", err);
    res
      .status(500)
      .json({ success: false, message: err.message || "Upload failed" });
  } finally {
    fileStream?.destroy();
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
});

app.post("/saveFormMessage", authenticate, async (req, res) => {
  try {
    const from = normalizeUsername(req.user.username);
    const to = normalizeUsername(req.body?.to);
    if (!from || !to) {
      return res.status(400).json({ success: false, message: "Missing recipient" });
    }
    const allowed = await areUsersInterested(from, to);
    if (!allowed) {
      return res.status(403).json({
        success: false,
        message: "Messaging is only allowed when interest status is interested.",
      });
    }
    const response = await saveAndNotifyFormMessage({
      ...req.body,
      from,
      to,
    });
    return res.json({ success: true, message: response });
  } catch (err) {
    console.error("saveFormMessage error:", err);
    return res.status(400).json({ success: false, message: err.message || "Failed to save form" });
  }
});

app.patch("/api/messages/:id", authenticate, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const actor = normalizeUsername(req.user.username);
    if (normalizeUsername(msg.from) !== actor) {
      return res.status(403).json({ success: false, message: "You can only edit your own messages" });
    }

    if (msg.type === "form") {
      const nextQuestions = sanitizeFormQuestions(req.body?.questions);
      if (!nextQuestions.length) {
        return res.status(400).json({ success: false, message: "Form must contain at least one question" });
      }
      const nextTitle =
        typeof req.body?.formTitle === "string" && req.body.formTitle.trim()
          ? req.body.formTitle.trim()
          : msg.formTitle || "Quick Question";
      msg.formTitle = nextTitle;
      msg.questions = nextQuestions;
      msg.text = buildFormSummaryText(nextTitle, nextQuestions, msg.formStatus);
    } else if (msg.type === "image") {
      const rawText = String(req.body?.text || req.body?.imageUrl || "").trim();
      if (!rawText) {
        return res.status(400).json({ success: false, message: "Image URL is required" });
      }
      msg.text = rawText.startsWith("image-") ? rawText : `image-${rawText}`;
    } else {
      const nextText = String(req.body?.text || "").trim();
      if (!nextText) {
        return res.status(400).json({ success: false, message: "Message text cannot be empty" });
      }
      msg.text = nextText;
    }

    msg.edited = true;
    msg.editedAt = new Date();
    await msg.save();

    const formatted = {
      _id: msg._id.toString(),
      from: msg.from,
      to: msg.to,
      text: msg.text,
      type: msg.type,
      msgType: msg.type,
      formId: msg.formId || null,
      formTitle: msg.formTitle || "",
      formStatus: msg.formStatus || null,
      replyToFormId: msg.replyToFormId || null,
      questions: msg.questions || [],
      replyTo: msg.replyTo || null,
      edited: true,
      editedAt: msg.editedAt,
      time: msg.time,
      createdAt: msg.createdAt,
    };

    io.to(getUserRoom(msg.from)).to(getUserRoom(msg.to)).emit("message-edited", formatted);
    return res.json({ success: true, message: formatted });
  } catch (err) {
    console.error("Edit message error:", err);
    return res.status(500).json({ success: false, message: "Failed to edit message" });
  }
});

app.delete("/api/messages/:id", authenticate, async (req, res) => {
  try {
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const actor = normalizeUsername(req.user.username);
    if (normalizeUsername(msg.from) !== actor) {
      return res.status(403).json({ success: false, message: "You can only delete your own messages" });
    }

    await Messages.deleteOne({ _id: msg._id });
    const payload = {
      _id: msg._id.toString(),
      from: msg.from,
      to: msg.to,
    };
    io.to(getUserRoom(msg.from)).to(getUserRoom(msg.to)).emit("message-deleted", payload);
    return res.json({ success: true, ...payload });
  } catch (err) {
    console.error("Delete message error:", err);
    return res.status(500).json({ success: false, message: "Failed to delete message" });
  }
});

// Get call history for a user
app.get("/api/call-history", authenticate, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ calls: [] });
    }
    const username = req.user.username;
    const limit = parseInt(req.query.limit) || 50;

    // Get both incoming and outgoing calls for the user
    const calls = await CallHistory.find({
      $or: [{ caller: username }, { receiver: username }],
    })
      .sort({ startTime: -1 })
      .limit(limit)
      .lean();

    const normalizedUser = normalizeUsername(username).toLowerCase();
    const otherUsers = [
      ...new Set(
        calls
          .map((c) =>
            normalizeUsername(c.caller).toLowerCase() === normalizedUser
              ? c.receiver
              : c.caller,
          )
          .filter(Boolean),
      ),
    ];
    const userDocs = otherUsers.length
      ? await userModel
          .find({ username: { $in: otherUsers } }, { username: 1, profileLink: 1 })
          .lean()
      : [];
    const avatarMap = new Map(
      userDocs.map((u) => [String(u.username || "").toLowerCase(), u.profileLink || ""]),
    );

    // Format calls for frontend
    const formattedCalls = calls.map((call) => {
      const isOutgoing = normalizeUsername(call.caller).toLowerCase() === normalizedUser;
      const otherUser = isOutgoing ? call.receiver : call.caller;

      return {
        id: call._id,
        user: otherUser,
        avatar: avatarMap.get(String(otherUser || "").toLowerCase()) || "",
        type: call.callType,
        direction: call.direction,
        status: call.status,
        duration: call.duration,
        timestamp: call.startTime,
        isMissed: call.status === "missed" && !isOutgoing,
        isOutgoing,
      };
    });

    res.json({ calls: formattedCalls });
  } catch (err) {
    console.error("Failed to fetch call history:", err);
    res.status(500).json({ error: "Failed to fetch call history" });
  }
});

// Direct Android/Web Push Call Accept Route
app.get("/call/accept/:room", authenticate, async (req, res) => {
  const normalizedRoom = String(req.params.room || "").trim();
  const queryUser = normalizeUsername(req.query.user || "");
  const queryMedia = req.query.mediaType === "video" ? "video" : "audio";
  const currentUsername = normalizeUsername(req.user?.username || "");

  const call = activeCalls.get(normalizedRoom);
  let caller = call?.caller || queryUser;
  let mediaType = call?.mediaType || queryMedia;

  if (!caller && normalizedRoom.includes("--")) {
    const parts = normalizedRoom.split("--");
    caller = parts.find((p) => p.toLowerCase() !== currentUsername.toLowerCase()) || parts[0] || "";
  }

  if (
    call &&
    (call.status === "ended" ||
      call.status === "declined" ||
      call.status === "missed" ||
      Date.now() - call.createdAt > CALL_SESSION_TTL_MS)
  ) {
    return res.redirect(
      `/chats?user=${encodeURIComponent(caller)}&callStatus=missed`,
    );
  }

  if (!call) {
    try {
      const latest = await CallHistory.findOne({ room: normalizedRoom })
        .sort({ startTime: -1 })
        .lean();
      if (latest) {
        if (!caller) caller = latest.caller;
        if (!req.query.mediaType) {
          mediaType = latest.callType === "video" ? "video" : "audio";
        }
        const ageMs = Date.now() - new Date(latest.startTime).getTime();
        if (latest.status !== "missed" || ageMs > CALL_SESSION_TTL_MS) {
          return res.redirect(
            `/chats?user=${encodeURIComponent(caller)}&callStatus=missed`,
          );
        }
      }
    } catch {
      // ignore lookup error and continue to chats
    }
  }

  return res.redirect(
    `/chats?user=${encodeURIComponent(caller)}&room=${encodeURIComponent(normalizedRoom)}&mediaType=${encodeURIComponent(mediaType)}&action=accept`,
  );
});

// Direct Android/Web Push Call Decline Route (supports both background fetch and browser navigation)
async function handleCallDeclineHttp(req, res) {
  const normalizedRoom = String(req.params.room || "").trim();
  const tokenParam = String(req.query.t || req.body?.t || "").trim();
  const call = activeCalls.get(normalizedRoom);
  const currentUsername = normalizeUsername(req.user?.username || "").toLowerCase();

  const isParticipantBySession = Boolean(
    currentUsername &&
      ((call &&
        (call.caller.toLowerCase() === currentUsername ||
          call.callee.toLowerCase() === currentUsername)) ||
        normalizedRoom.toLowerCase().split("--").includes(currentUsername)),
  );
  const isAuthorizedByToken = Boolean(
    tokenParam && call?.actionToken && tokenParam === call.actionToken,
  );

  if (!isParticipantBySession && !isAuthorizedByToken) {
    if (req.headers.accept?.includes("application/json") || req.method === "POST") {
      return res.status(403).json({ success: false, error: "Unauthorized call action" });
    }
    return res.redirect("/chats");
  }

  if (call) {
    call.status = "declined";
  }

  try {
    const filter = call?.callHistoryId
      ? { _id: call.callHistoryId }
      : { room: normalizedRoom, status: "missed" };
    await CallHistory.findOneAndUpdate(filter, {
      status: "declined",
      endTime: new Date(),
    });
  } catch (err) {
    console.error("Failed to update call history on HTTP decline:", err);
  }

  getTargetTargetsForRoom(normalizedRoom, call?.caller, call?.callee).emit("call-declined", {
    room: normalizedRoom,
  });

  if (req.headers.accept?.includes("application/json") || req.method === "POST") {
    return res.json({ success: true, status: "declined", room: normalizedRoom });
  }

  if (req.user) {
    return res.redirect("/chats?callStatus=declined");
  }

  return res.status(200).send(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Call Declined</title></head><body style="background:#070e0e;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;"><div><h2>Call Declined</h2><p><a href="/chats" style="color:#00a884;">Return to Chats</a></p></div><script>try{window.close();}catch(e){}</script></body></html>`,
  );
}

app.get("/call/decline/:room", authenticateOptional, handleCallDeclineHttp);
app.post("/call/decline/:room", authenticateOptional, handleCallDeclineHttp);

app.get('/.well-known/assetlinks.json', (req, res) => {
  const assetLinks = [
    {
      "relation": ["delegate_permission/common.handle_all_urls"],
      "target": {
        "namespace": "android_app",
        "package_name": "com.moispace.mmun",
        "sha256_cert_fingerprints": [
          "AB:84:FF:D1:F7:04:6C:C1:89:95:70:B2:B7:2C:59:4B:F3:EB:5E:27:57:41:6A:C7:35:03:B0:93:24:11:FF:83"
        ]
      }
    }
  ];

  res.setHeader('Content-Type', 'application/json');
  res.status(200).send(JSON.stringify(assetLinks));
});
app.get("/privacyPolicy",(req,res)=>{
  res.render("privacyPolicy");
});
app.get("/about", (req, res) => {
  res.render("about");
});

 
app.post("/fcmTokenUpdater", authenticate, async (req, res) => {
  const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const platform = typeof req.body?.platform === "string" ? req.body.platform.trim().slice(0, 32) : "android-app";
  const standalone = Boolean(req.body?.standalone);
  const username = req.user.username.trim();
  const now = new Date();

  if (!rawToken || rawToken === "null" || rawToken === "undefined") {
    return res.status(400).json({ success: false, message: "Invalid FCM token" });
  }

  try {
    const isWebToken = platform === "ios-pwa" || platform === "web" || platform.startsWith("web-");
    if (!isWebToken) {
      await userModel.findOneAndUpdate(
        { username },
        {
          $set: { fcmToken: rawToken, lastSeen: now },
        }
      );
      return res.json({ success: true, platform: "android-app" });
    }

    const user = await userModel.findOne({ username }, { fcmToken: 1, webFcmTokens: 1, pushDevices: 1 }).lean();
    const existingWeb = Array.isArray(user?.webFcmTokens) ? user.webFcmTokens.filter((t) => t && t !== rawToken) : [];
    const nextWeb = [rawToken, ...existingWeb].slice(0, 6);

    const existingDevices = Array.isArray(user?.pushDevices)
      ? user.pushDevices.filter((d) => d && d.token && d.token !== rawToken && nextWeb.includes(d.token))
      : [];
    const nextDevices = [{ token: rawToken, platform, standalone, updatedAt: now }, ...existingDevices].slice(0, 6);

    const updateSet = {
      webFcmTokens: nextWeb,
      pushDevices: nextDevices,
      lastSeen: now,
    };
    if (!user?.fcmToken) {
      updateSet.fcmToken = rawToken;
    }

    await userModel.findOneAndUpdate({ username }, { $set: updateSet });
    return res.json({ success: true, platform, totalWebDevices: nextWeb.length });
  } catch (error) {
    console.error("FCM token update error:", error);
    return res.status(500).json({ success: false });
  }
});

app.post("/api/push/unsubscribe", authenticate, async (req, res) => {
  const rawToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const username = req.user.username.trim();
  if (!rawToken) return res.json({ success: true });

  try {
    const user = await userModel.findOne({ username }, { fcmToken: 1 }).lean();
    const updateOps = {
      $pull: {
        webFcmTokens: rawToken,
        pushDevices: { token: rawToken },
      },
    };
    if (user?.fcmToken === rawToken) {
      updateOps.$set = { fcmToken: null };
    }
    await userModel.updateOne({ username }, updateOps);
    res.json({ success: true });
  } catch (error) {
    console.error("FCM unsubscribe error:", error);
    res.status(500).json({ success: false });
  }
});
app.patch("/updateYear", authenticate, async (req, res) => {
  const { year } = req.body;
  const username = req.user.username;
  try {
    const user = await userModel.findOne({ username });
    if (!user ) {
      return res.status(403).json({ success: false });
    }

    const indexes = user.updatesIndexes?.length ? [...user.updatesIndexes] : ["0","0","0","0"];
    indexes[3] = "1";

    await userModel.findOneAndUpdate(
      { username },
      { $set: { year, updatesIndexes: indexes } },
      { upsert: true }
    );

    res.json({ success: true });

  } catch (error) {
    console.error("Year update error:", error);
    res.status(500).json({ success: false });
  }
});

app.use((err, req, res, next) => {
  if (
    err.name === "MongooseError" ||
    err.name === "MongoNetworkError" ||
    (err.message && err.message.includes("buffering timed out"))
  ) {
    console.warn("[AI Studio] Database offline — returning mock empty response");
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
    }
    return res
      .status(500)
      .json({ error: "Service temporarily unavailable (database offline)" });
  }
  next(err);
});

server.listen(PORT,"0.0.0.0", () => {
  console.log(`Server Started on http://localhost:${PORT}`);
});