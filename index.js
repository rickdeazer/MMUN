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
import { sendPushNotification, getUserPushTokens, getFirebasePublicConfig, getActivePushProjectMeta } from "./Controllers/pushNotificationService.js";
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
import { chatsRouter } from "./Routes/chatsrouter.js";
import { filesRouter } from "./Routes/files_routes.js";
import { adminRouter } from "./Routes/admin_routes.js";
import { aiNotificationsRouter } from "./Routes/ai_notifications_routes.js";
import { setUnitSchedulerIo } from "./Controllers/notifications_pushers/unitSchedulerEngine.js";
import { setSmartReminderIo } from "./Controllers/ai_notifications/smartReminderEngine.js";
import { institutionRouter } from "./Routes/institution_routes.js";
import { topicsRouter } from "./Routes/topics_routes.js";
import { profileSectionsRouter } from "./Routes/profile_sections_routes.js";
import { coinsRouter } from "./Routes/coins_routes.js";
import {
  checkOrChargeDmAccess,
  refundDmUnlockCharge,
} from "./Controllers/coinsController.js";
import { authenticate } from "./middlewares/validations.js";
import upload, { imagekit } from "./multer.js";
import { Console } from "console";
import distributeAnnouncementToAll from "./Controllers/notifications_pushers/notificationsDistributor.js";
import {
  setNotifierIo,
  dispatchNotic,
  notifyDirectMessageNotic,
  notifyNewDisciple,
  notifyPostComment,
  notifyPostLike,
} from "./Controllers/announcements/catchyNotifier.js";
import {
  MAX_GALLERY_IMAGES,
  extractRawMediaUrl,
  isSafeMediaUrl,
  mergeGalleryWithCap,
  normalizeMessageType,
  parseGalleryLinks,
  serializeMessageForParticipant,
} from "./Controllers/chats/chatMediaUtils.js";
import { notifyProfileVisited } from "./Controllers/noticspagecontroller.js";
import {
  applyWeightedLikeUpdate,
  serializeWeightedLikeState,
} from "./utils/weightedLikeHelper.js";
import {
  activeCalls,
  areUsersInterested,
  CALL_SESSION_TTL_MS,
  createCallActionToken,
  getCallHistoryDurationSeconds,
  getPrivateRoom,
  getPublicBaseUrl,
  getTargetTargetsForRoom,
  getUserRoom,
  normalizeUsername,
  sanitizeReplyTo,
  saveAndNotifyFormMessage,
} from "./Controllers/chats/chatsController.js";
import {
  enqueuePostVideoTranscode,
  extractWebpPosterFromSource,
  isImageKitConfigured,
  persistPosterAsset,
  prepareQueueCopyForUpload,
  saveLocalVideoFallback,
  serveReelWebpPoster,
} from "./Controllers/videoStreamingController.js";
import {
  diagnoseR2Config,
  getR2PublicBaseUrl,
  isR2Configured,
  uploadToR2,
} from "./Controllers/r2Storage.js";
import { recordDiagnosticLog } from "./Controllers/admin/systemDiagnosticsLogger.js";

dotenv.config();
const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });
setUnitSchedulerIo(io);
setSmartReminderIo(io);
setNotifierIo(io);
app.set("io", io);

app.use(
  express.json({
    limit: "10mb",
    verify: (req, _res, buf) => {
      if (String(req.originalUrl || "").startsWith("/api/coins/paystack/webhook")) {
        req.rawBody = Buffer.from(buf);
      }
    },
  }),
);
app.use(express.urlencoded({ limit: "10mb", extended: true }));
app.use(cookieParser());
const PORT = Number(process.env.PORT) || 3000;
export const APP_URL = process.env.PRODUCTION_URL;
app.use(cors());
app.use((req, res, next) => {
  res.locals.r2PublicOrigin = getR2PublicBaseUrl();
  next();
});
app.use("/", Router);
app.use("/", announcementRouter);
app.use("/", jobsRouter);
app.use("/", tmtRouter);
app.use("/", applyRouter);
app.use("/", chatsRouter);
app.use("/", filesRouter);
app.use("/", institutionRouter);
app.use("/", topicsRouter);
app.use("/", profileSectionsRouter);
app.use("/", coinsRouter);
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
  const r2Origin = getR2PublicBaseUrl();
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.send(
    `self.__MMUN_FIREBASE_PUBLIC = ${JSON.stringify(cfg)};\nself.__MMUN_R2_ORIGIN = ${JSON.stringify(r2Origin)};\n`,
  );
});
app.get("/vendor/hls.min.js", (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.sendFile(path.resolve(process.cwd(), "node_modules", "hls.js", "dist", "hls.min.js"));
});
app.get("/api/reels/poster", serveReelWebpPoster);
app.use(
  "/mediafiles/hls",
  express.static(path.resolve(process.cwd(), "mediafiles", "hls"), {
    acceptRanges: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".m3u8")) {
        res.setHeader("Content-Type", "application/vnd.apple.mpegurl");
        res.setHeader("Cache-Control", "public, max-age=86400");
      } else if (filePath.endsWith(".ts")) {
        res.setHeader("Content-Type", "video/mp2t");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      } else if (filePath.endsWith(".m4s") || filePath.endsWith(".mp4")) {
        res.setHeader("Content-Type", "video/mp4");
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      }
    },
  }),
);
app.use(
  "/mediafiles/reels",
  express.static(path.resolve(process.cwd(), "mediafiles", "reels"), {
    maxAge: "365d",
    immutable: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".webp")) {
        res.setHeader("Content-Type", "image/webp");
      }
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    },
  }),
);
app.use(
  "/mediafiles/videos",
  express.static(path.resolve(process.cwd(), "mediafiles", "videos"), {
    acceptRanges: true,
    maxAge: "365d",
    immutable: true,
    setHeaders: (res, filePath) => {
      if (filePath.endsWith(".webm")) res.setHeader("Content-Type", "video/webm");
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    },
  }),
);
app.use(express.static("public"));
app.use("/", express.static("html"));
app.use("/mediafiles", express.static("mediafiles"));
// Backwards-compatible fallbacks for old DB records / previously sent emails
app.get("/mediafiles/users/p5.jpg", (req, res) =>
  res.redirect(301, "/Assets/media/default-contact-avatar.jpg"),
);
app.use(
  "/mediafiles/sounds",
  express.static(path.resolve(process.cwd(), "public", "Assets", "audio")),
);
app.use(
  "/mediafiles",
  express.static(path.resolve(process.cwd(), "public", "Assets", "media")),
);
app.use("/uploads", express.static("uploads"));
app.use("/", adminRouter);
app.use("/", aiNotificationsRouter);
app.set("view engine", "ejs");
connectionDb();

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

const groupRoomPresence = new Map(); // groupId -> Map<socketId, { userId, username, avatar }>
const activeGroupCalls = new Map(); // groupId -> { groupId, callType, startedBy, startedAt, participants: Map<socketId, { socketId, userId, username, avatar, micMuted, camOff }> }

function getPresenceList(groupId) {
  const roomMap = groupRoomPresence.get(groupId);
  if (!roomMap) return [];
  const dedup = new Map();
  for (const entry of roomMap.values()) {
    if (entry?.username) {
      dedup.set(entry.username, {
        userId: entry.userId,
        username: entry.username,
        avatar: entry.avatar || "/Assets/media/defaultProfile.png",
      });
    }
  }
  return Array.from(dedup.values());
}

function serializeGroupCallState(groupId) {
  const call = activeGroupCalls.get(groupId);
  if (!call || call.participants.size === 0) {
    return {
      groupId,
      active: false,
      callType: null,
      startedBy: null,
      startedAt: null,
      participants: [],
    };
  }
  return {
    groupId,
    active: true,
    callType: call.callType,
    startedBy: call.startedBy,
    startedAt: call.startedAt,
    participants: Array.from(call.participants.values()),
  };
}

async function resolveGroupMemberAccess(groupId, username) {
  if (!mongoose.isValidObjectId(groupId) || !username) return null;
  const [user, group] = await Promise.all([
    userModel
      .findOne({ username }, { _id: 1, username: 1, profileLink: 1 })
      .lean(),
    Group.findById(groupId).lean(),
  ]);
  if (!user || !group) return null;
  const userIdStr = user._id.toString();
  const ownerIdStr = group.admin ? group.admin.toString() : "";
  const adminIds = new Set([
    ownerIdStr,
    ...(Array.isArray(group.admins) ? group.admins.map((a) => a.toString()) : []),
  ]);
  const memberIds = new Set(
    (Array.isArray(group.members) ? group.members : []).map((m) => m.toString()),
  );
  const isBanned = (Array.isArray(group.bannedMembers) ? group.bannedMembers : []).some(
    (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) === userIdStr,
  );
  return {
    user,
    group,
    userIdStr,
    isOwner: userIdStr === ownerIdStr,
    isAdmin: adminIds.has(userIdStr),
    isMember: memberIds.has(userIdStr),
    isBanned,
  };
}

async function leaveAllGroupCallRooms(socket, targetGroupId = null) {
  const entries = targetGroupId
    ? [[targetGroupId, activeGroupCalls.get(targetGroupId)]]
    : Array.from(activeGroupCalls.entries());

  for (const [gId, call] of entries) {
    if (!call || !call.participants.has(socket.id)) continue;
    const leavingPeer = call.participants.get(socket.id);
    call.participants.delete(socket.id);

    socket.to(gId).emit("group-call:peer-left", {
      groupId: gId,
      socketId: socket.id,
      username: leavingPeer?.username || socket.authenticatedUsername || "",
    });

    if (call.participants.size === 0) {
      const endedType = call.callType === "video" ? "video" : "voice";
      activeGroupCalls.delete(gId);
      io.to(gId).emit("group-call:state", serializeGroupCallState(gId));
      io.to(gId).emit("group-call:ended", { groupId: gId });

      if (leavingPeer?.userId && mongoose.isValidObjectId(gId)) {
        try {
          const sysMsg = await groupMessages.create({
            groupId: gId,
            from: leavingPeer.userId,
            username: leavingPeer.username || "Group",
            senderAvatar: leavingPeer.avatar || "/Assets/media/defaultProfile.png",
            text: `Group ${endedType} call ended`,
            type: "system",
            time: new Date(),
          });
          io.to(gId).emit("group-message", {
            _id: sysMsg._id.toString(),
            groupId: gId,
            from: leavingPeer.userId.toString(),
            username: sysMsg.username,
            senderAvatar: sysMsg.senderAvatar,
            text: sysMsg.text,
            type: "system",
            time: sysMsg.time.toISOString(),
            reactions: [],
            readBy: [],
            replyCount: 0,
          });
        } catch (err) {
          console.warn("Could not log ended group call:", err.message);
        }
      }
    } else {
      io.to(gId).emit("group-call:state", serializeGroupCallState(gId));
    }
  }
}

function removeSocketFromPresence(socket) {
  for (const [gId, roomMap] of groupRoomPresence.entries()) {
    if (roomMap.delete(socket.id)) {
      if (roomMap.size === 0) {
        groupRoomPresence.delete(gId);
      }
      io.to(gId).emit("group:presence", {
        groupId: gId,
        online: getPresenceList(gId),
      });
    }
  }
}

const dmOnlineUsers = new Map(); // usernameLower -> { username, sockets: Set<string> }

function markDmUserOnline(username, socketId) {
  const clean = normalizeUsername(username);
  const key = clean.toLowerCase();
  if (!key || !socketId) return;
  let entry = dmOnlineUsers.get(key);
  const wasOffline = !entry || entry.sockets.size === 0;
  if (!entry) {
    entry = { username: clean, sockets: new Set() };
    dmOnlineUsers.set(key, entry);
  }
  entry.username = clean;
  entry.sockets.add(socketId);
  if (wasOffline) {
    io.emit("dm:presence", { username: clean, online: true });
  }
}

function markDmSocketOffline(username, socketId) {
  const clean = normalizeUsername(username);
  const key = clean.toLowerCase();
  if (!key || !socketId) return;
  const entry = dmOnlineUsers.get(key);
  if (!entry) return;
  entry.sockets.delete(socketId);
  if (entry.sockets.size === 0) {
    dmOnlineUsers.delete(key);
    io.emit("dm:presence", { username: entry.username || clean, online: false });
  }
}

let settingsState = "";
let settingsStateF = async () => {
  if (mongoose.connection.readyState !== 1) return;
  try {
    let data = await settings.find().limit(1).lean();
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
    markDmUserOnline(socket.authenticatedUsername, socket.id);
  }

  socket.on("register", (username) => {
    const verifiedUser = socket.authenticatedUsername;
    if (verifiedUser) {
      socket.username = verifiedUser;
      socket.join(getUserRoom(verifiedUser));
      markDmUserOnline(verifiedUser, socket.id);
    } else if (typeof username === "string" && username.trim()) {
      console.warn("Unauthenticated socket register ignored");
    } else {
      console.warn("Invalid username registration attempt");
    }
  });

  socket.on("dm:get-presence", (usernames, ack) => {
    const list = Array.isArray(usernames) ? usernames : [];
    const online = [];
    const seen = new Set();
    for (const raw of list) {
      const key = normalizeUsername(raw).toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = dmOnlineUsers.get(key);
      if (entry && entry.sockets.size > 0) {
        online.push(entry.username);
      }
    }
    if (typeof ack === "function") ack({ online });
  });

  socket.on("dm:typing", ({ to, isTyping } = {}) => {
    const verifiedFrom = socket.authenticatedUsername;
    const cleanTo = normalizeUsername(to);
    if (!verifiedFrom || !cleanTo) return;
    if (cleanTo.toLowerCase() === verifiedFrom.toLowerCase()) return;
    io.to(getUserRoom(cleanTo)).emit("dm:typing", {
      from: verifiedFrom,
      isTyping: Boolean(isTyping),
    });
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

    const access = await checkOrChargeDmAccess(from, to);
    if (!access.allowed) {
      const denyPayload = {
        ok: false,
        code: access.code || "INSUFFICIENT_COINS",
        cost: access.cost || 3,
        action: "dm_unlock",
        wallet: access.wallet || null,
        error: access.message || "Messaging a new non-contact costs 3 coins.",
        message: access.message || "Messaging a new non-contact costs 3 coins.",
      };
      socket.emit("error", denyPayload);
      socket.emit("coins:required", denyPayload);
      if (typeof ack === "function") ack(denyPayload);
      return;
    }

    let newDate = new Date();
    const time =
      data.time ||
      `${newDate.getHours().toString().padStart(2, "0")}:${newDate.getMinutes().toString().padStart(2, "0")}`;
    const msgType = normalizeMessageType(data.msgType || data.type || "text");
    const viewOnce = msgType === "image" && Boolean(data.viewOnce);
    const rawText = String(data.text || "").trim();
    const replyTo = sanitizeReplyTo(data.replyTo);

    if (msgType === "image" || msgType === "gif") {
      const candidateUrl = extractRawMediaUrl({ type: msgType, text: rawText });
      if (!isSafeMediaUrl(candidateUrl)) {
        const errPayload = { ok: false, error: "Invalid media URL" };
        socket.emit("error", { message: errPayload.error });
        if (typeof ack === "function") ack(errPayload);
        return;
      }
    }

    const storedText =
      msgType === "image"
        ? rawText.startsWith("image-")
          ? rawText
          : `image-${rawText}`
        : msgType === "gif"
          ? extractRawMediaUrl({ type: "gif", text: rawText })
          : rawText;

    const messageData = {
      from,
      to,
      text: storedText,
      type: msgType,
      time,
      viewOnce,
      viewOnceOpened: false,
      viewOnceOpenedAt: null,
      viewOnceOpenedBy: "",
      ...(replyTo ? { replyTo } : {}),
    };

    try {
      const savedMessage = await Messages.create(messageData);

      const response = serializeMessageForParticipant({
        ...messageData,
        _id: savedMessage._id.toString(),
        userid: savedMessage._id.toString(),
        createdAt: savedMessage.createdAt,
      });

      io.to(getUserRoom(from))
        .to(getUserRoom(to))
        .emit("serverReply", response);

      if (typeof ack === "function") {
        ack({
          ok: true,
          message: response,
          chargeType: access.chargeType || "existing_contact",
          coinCost: access.coinCost || 0,
          wallet: access.wallet || null,
        });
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
        const sender = participants.find((u) => u.username === cleanFrom);
        io.to(getUserRoom(cleanTo)).emit("message-alert", {
          ...response,
          senderAvatar: sender?.profileLink || "",
        });
        const notifText = viewOnce
          ? "View once photo"
          : msgType === "gif"
            ? "Sent a GIF"
            : storedText;
        notifyDirectMessageNotic(cleanFrom, cleanTo, msgType, notifText, sender?.profileLink);
      } catch (notifErr) {
        console.warn("Failed to send message notification:", notifErr.message);
      }

    } catch (err) {
      await refundDmUnlockCharge(from, to, access);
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

  socket.on("group-message", async (msg, ack) => {
    const verifiedUsername = socket.authenticatedUsername;
    if (!verifiedUsername) {
      socket.emit("error", { message: "Authentication required" });
      if (typeof ack === "function") ack({ ok: false, error: "Authentication required" });
      return;
    }

    const groupId = String(msg?.groupId || "").trim();
    const rawText = String(msg?.text || "").trim();
    if (!groupId || !rawText) {
      socket.emit("error", { message: "Missing required fields" });
      if (typeof ack === "function") ack({ ok: false, error: "Missing required fields" });
      return;
    }

    try {
      const access = await resolveGroupMemberAccess(groupId, verifiedUsername);
      if (!access || access.isBanned || !access.isMember) {
        const deny = "You do not have permission to message this group";
        socket.emit("error", { message: deny });
        if (typeof ack === "function") ack({ ok: false, error: deny });
        return;
      }

      if (access.group.settings?.onlyAdminsCanMessage && !access.isAdmin) {
        const deny = "Only group admins can send messages right now";
        socket.emit("error", { message: deny });
        if (typeof ack === "function") ack({ ok: false, error: deny });
        return;
      }

      let messageType = msg.type === "image" ? "image" : "text";
      if (messageType !== "image") {
        try {
          const jsonStart = rawText.indexOf("{");
          if (jsonStart !== -1) {
            const parsed = JSON.parse(rawText.slice(jsonStart));
            if (parsed.title && Object.keys(parsed).length > 1) {
              messageType = "form";
            }
          }
        } catch {
          // not a form payload
        }
      }

      let replyTo = null;
      let replyToUsername = null;
      let replyToPreview = null;
      let replyToType = null;

      if (msg.replyTo && mongoose.isValidObjectId(msg.replyTo)) {
        const parentMsg = await groupMessages
          .findOne({ _id: msg.replyTo, groupId })
          .lean();
        if (parentMsg) {
          replyTo = parentMsg._id;
          replyToUsername = parentMsg.username;
          replyToType = parentMsg.type;
          replyToPreview = parentMsg.deletedForEveryone
            ? "[Message deleted]"
            : parentMsg.type === "image"
              ? parentMsg.text
              : String(parentMsg.text || "").slice(0, 130);
        }
      }

      const senderAvatar = access.user.profileLink || "/Assets/media/defaultProfile.png";
      const messageData = {
        groupId,
        from: access.user._id,
        username: access.user.username,
        senderAvatar,
        text: rawText.slice(0, 4000),
        type: messageType,
        time: new Date(),
        replyTo,
        replyToUsername,
        replyToPreview,
        reactions: [],
        edited: false,
        deletedForEveryone: false,
        readBy: [access.user.username],
      };

      const savedMessage = await groupMessages.create(messageData);

      if (replyTo) {
        await groupMessages
          .updateOne({ _id: replyTo, groupId }, { $inc: { replyCount: 1 } })
          .catch(() => {});
      }

      const broadcastMsg = {
        ...messageData,
        _id: savedMessage._id.toString(),
        from: access.user._id.toString(),
        groupId,
        replyTo: replyTo ? replyTo.toString() : null,
        replyToType,
        time: savedMessage.time.toISOString(),
        replyCount: savedMessage.replyCount || 0,
      };

      io.to(groupId).emit("group-message", broadcastMsg);
      if (typeof ack === "function") ack({ ok: true, message: broadcastMsg });

      // Notify members' personal rooms so the Groups tab updates preview & unread count live
      try {
        const onlineNames = new Set(getPresenceList(groupId).map((u) => u.username));
        const allMemberIds = Array.isArray(access.group.members) ? access.group.members : [];
        if (allMemberIds.length) {
          const members = await userModel
            .find(
              { _id: { $in: allMemberIds } },
              { username: 1, fcmToken: 1, webFcmTokens: 1 },
            )
            .lean();
          const listPreview =
            messageType === "image"
              ? "📷 Photo"
              : messageType === "form"
                ? "📋 Form"
                : rawText.slice(0, 120);
          const listUpdatePayload = {
            groupId,
            groupName: access.group.name || "Group Chat",
            lastMessageId: broadcastMsg._id,
            lastMessage: listPreview,
            lastMessageType: messageType,
            lastMessageFrom: access.user.username,
            lastMessageAt: broadcastMsg.time,
          };
          const offlineTokens = [];
          members.forEach((m) => {
            if (!m?.username) return;
            io.to(getUserRoom(m.username)).emit("group:list-update", {
              ...listUpdatePayload,
              incrementUnread: m.username.toLowerCase() !== access.user.username.toLowerCase() && !onlineNames.has(m.username),
            });
            if (m._id.toString() !== access.userIdStr && !onlineNames.has(m.username)) {
              offlineTokens.push(...getUserPushTokens(m));
            }
          });
          if (offlineTokens.length) {
            const base = getPublicBaseUrl();
            const notifBody =
              messageType === "image"
                ? `${access.user.username} shared a photo`
                : `${access.user.username}: ${rawText.slice(0, 120)}`;
            const imgs =
              messageType === "image"
                ? [rawText]
                : access.group.icon
                  ? [access.group.icon]
                  : [];
            sendPushNotification(
              "msg",
              offlineTokens,
              access.group.name || "Group Chat",
              notifBody,
              `${base}/groupChats/${groupId}`,
              true,
              imgs,
            ).catch(() => {});
          }
        }
      } catch {
        // non-blocking push notification
      }
    } catch (err) {
      console.error("Failed to save group message:", err);
      socket.emit("error", { message: "Failed to send message" });
      if (typeof ack === "function") ack({ ok: false, error: "Failed to send message" });
    }
  });

  socket.on("get-group-messages", async ({ groupId, limit = 100, afterId = "" }) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId) {
      socket.emit("error", { message: "Missing groupId" });
      return;
    }

    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) {
        socket.emit("error", { message: "Access denied to group messages" });
        return;
      }

      const cleanAfterId = String(afterId || "").trim();
      if (cleanAfterId && mongoose.isValidObjectId(cleanAfterId)) {
        const afterObjId = new mongoose.Types.ObjectId(cleanAfterId);
        const anchor = await groupMessages.findOne({ _id: afterObjId, groupId: cleanGroupId }).select("time").lean();
        const deltaFilter = anchor?.time
          ? {
              groupId: cleanGroupId,
              $or: [
                { time: { $gt: anchor.time } },
                { time: anchor.time, _id: { $gt: afterObjId } },
              ],
            }
          : { groupId: cleanGroupId, _id: { $gt: afterObjId } };
        const deltaDocs = await groupMessages.find(deltaFilter).sort({ time: 1, _id: 1 }).limit(120).lean();
        const serializedDelta = deltaDocs.map((m) => ({
          ...m,
          _id: m._id.toString(),
          groupId: m.groupId.toString(),
          from: m.from.toString(),
          replyTo: m.replyTo ? m.replyTo.toString() : null,
          reactions: Array.isArray(m.reactions) ? m.reactions : [],
          readBy: Array.isArray(m.readBy) ? m.readBy : [],
        }));
        socket.emit("group-messages-delta", { groupId: cleanGroupId, messages: serializedDelta });
        return;
      }

      const cappedLimit = Math.min(Math.max(Number(limit) || 100, 1), 200);
      const messages = await groupMessages
        .find({ groupId: cleanGroupId })
        .sort({ time: -1 })
        .limit(cappedLimit)
        .lean();

      const serialized = messages.reverse().map((m) => ({
        ...m,
        _id: m._id.toString(),
        groupId: m.groupId.toString(),
        from: m.from.toString(),
        replyTo: m.replyTo ? m.replyTo.toString() : null,
        reactions: Array.isArray(m.reactions) ? m.reactions : [],
        readBy: Array.isArray(m.readBy) ? m.readBy : [],
      }));

      socket.emit("group-messages", serialized);
    } catch (err) {
      console.error("Error loading group messages:", err);
      socket.emit("error", { message: "Could not load messages" });
    }
  });

  socket.on("group:typing", ({ groupId, isTyping }) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId || !socket.authenticatedUsername) return;
    socket.to(cleanGroupId).emit("group:typing", {
      groupId: cleanGroupId,
      username: socket.authenticatedUsername,
      isTyping: Boolean(isTyping),
    });
  });

  socket.on("group:edit-message", async ({ groupId, messageId, text }, ack) => {
    const cleanGroupId = String(groupId || "").trim();
    const cleanText = String(text || "").trim().slice(0, 4000);
    if (!cleanGroupId || !mongoose.isValidObjectId(messageId) || !cleanText) {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid message edit" });
      return;
    }
    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) {
        if (typeof ack === "function") ack({ ok: false, error: "Unauthorized" });
        return;
      }
      const msg = await groupMessages.findOne({ _id: messageId, groupId: cleanGroupId });
      if (!msg || msg.deletedForEveryone || msg.type !== "text") {
        if (typeof ack === "function") ack({ ok: false, error: "Message cannot be edited" });
        return;
      }
      if (msg.from.toString() !== access.userIdStr) {
        if (typeof ack === "function") ack({ ok: false, error: "You can only edit your own messages" });
        return;
      }
      msg.text = cleanText;
      msg.edited = true;
      msg.editedAt = new Date();
      await msg.save();

      io.to(cleanGroupId).emit("group:message-edited", {
        groupId: cleanGroupId,
        messageId,
        text: msg.text,
        editedAt: msg.editedAt.toISOString(),
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      console.error("Edit group message error:", err);
      if (typeof ack === "function") ack({ ok: false, error: "Server error" });
    }
  });

  socket.on("group:delete-message", async ({ groupId, messageId }, ack) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId || !mongoose.isValidObjectId(messageId)) {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid message" });
      return;
    }
    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) {
        if (typeof ack === "function") ack({ ok: false, error: "Unauthorized" });
        return;
      }
      const msg = await groupMessages.findOne({ _id: messageId, groupId: cleanGroupId });
      if (!msg) {
        if (typeof ack === "function") ack({ ok: false, error: "Message not found" });
        return;
      }
      const isAuthor = msg.from.toString() === access.userIdStr;
      if (!isAuthor && !access.isAdmin) {
        if (typeof ack === "function") ack({ ok: false, error: "Only the author or an admin can delete this message" });
        return;
      }

      msg.deletedForEveryone = true;
      msg.text = "[Message deleted]";
      msg.type = "text";
      msg.reactions = [];
      await msg.save();

      if (
        access.group.pinnedMessageId &&
        access.group.pinnedMessageId.toString() === messageId
      ) {
        await Group.updateOne(
          { _id: cleanGroupId },
          { $set: { pinnedMessageId: null, pinnedMessagePreview: "", pinnedMessageBy: "" } },
        );
        io.to(cleanGroupId).emit("group:updated", {
          groupId: cleanGroupId,
          pinnedMessage: null,
        });
      }

      io.to(cleanGroupId).emit("group:message-deleted", {
        groupId: cleanGroupId,
        messageId,
        deletedBy: access.user.username,
      });
      if (typeof ack === "function") ack({ ok: true });
    } catch (err) {
      console.error("Delete group message error:", err);
      if (typeof ack === "function") ack({ ok: false, error: "Server error" });
    }
  });

  socket.on("group:react-message", async ({ groupId, messageId, emoji }) => {
    const cleanGroupId = String(groupId || "").trim();
    const cleanEmoji = String(emoji || "").trim().slice(0, 12);
    if (!cleanGroupId || !mongoose.isValidObjectId(messageId) || !cleanEmoji) return;

    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) return;

      const msg = await groupMessages.findOne({ _id: messageId, groupId: cleanGroupId });
      if (!msg || msg.deletedForEveryone) return;

      const username = access.user.username;
      const list = Array.isArray(msg.reactions) ? [...msg.reactions] : [];
      const existingIdx = list.findIndex((r) => r.emoji === cleanEmoji);

      if (existingIdx !== -1) {
        const users = Array.isArray(list[existingIdx].users) ? [...list[existingIdx].users] : [];
        if (users.includes(username)) {
          const nextUsers = users.filter((u) => u !== username);
          if (nextUsers.length === 0) {
            list.splice(existingIdx, 1);
          } else {
            list[existingIdx] = { emoji: cleanEmoji, users: nextUsers };
          }
        } else {
          list[existingIdx] = { emoji: cleanEmoji, users: [...users, username] };
        }
      } else {
        list.push({ emoji: cleanEmoji, users: [username] });
      }

      msg.reactions = list;
      await msg.save();

      io.to(cleanGroupId).emit("group:message-reacted", {
        groupId: cleanGroupId,
        messageId,
        reactions: list,
      });
    } catch (err) {
      console.error("Reaction error:", err);
    }
  });

  socket.on("group:mark-read", async ({ groupId, messageIds, markAll = false }) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId || !socket.authenticatedUsername) return;
    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) return;

      const validIds = Array.isArray(messageIds)
        ? messageIds.filter((id) => mongoose.isValidObjectId(id)).slice(0, 120)
        : [];
      if (markAll) {
        await groupMessages.updateMany(
          {
            groupId: cleanGroupId,
            type: { $ne: "system" },
            deletedForEveryone: { $ne: true },
            username: { $ne: access.user.username },
            readBy: { $ne: access.user.username },
          },
          { $addToSet: { readBy: access.user.username } },
        );
      } else if (validIds.length) {
        await groupMessages.updateMany(
          { _id: { $in: validIds }, groupId: cleanGroupId },
          { $addToSet: { readBy: access.user.username } },
        );
      } else {
        return;
      }

      io.to(cleanGroupId).emit("group:messages-read", {
        groupId: cleanGroupId,
        username: access.user.username,
        messageIds: validIds,
        markAll: Boolean(markAll),
      });
    } catch {
      // non-fatal read receipt error
    }
  });

  socket.on("group-call:start", async ({ groupId, callType }, ack) => {
    const cleanGroupId = String(groupId || "").trim();
    const normalizedType = callType === "video" ? "video" : "voice";
    if (!cleanGroupId || !socket.authenticatedUsername) {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid call start request" });
      return;
    }
    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) {
        if (typeof ack === "function") ack({ ok: false, error: "Access denied" });
        return;
      }

      socket.join(cleanGroupId);
      let call = activeGroupCalls.get(cleanGroupId);
      const isBrandNewCall = !call || call.participants.size === 0;
      if (isBrandNewCall) {
        call = {
          groupId: cleanGroupId,
          callType: normalizedType,
          startedBy: access.user.username,
          startedAt: Date.now(),
          participants: new Map(),
        };
        activeGroupCalls.set(cleanGroupId, call);
      }

      const existingPeers = Array.from(call.participants.values()).filter(
        (p) => p.socketId !== socket.id,
      );
      const selfPeer = {
        socketId: socket.id,
        userId: access.userIdStr,
        username: access.user.username,
        avatar: access.user.profileLink || "/Assets/media/defaultProfile.png",
        micMuted: false,
        camOff: normalizedType !== "video",
      };
      call.participants.set(socket.id, selfPeer);

      socket.emit("group-call:existing-peers", {
        groupId: cleanGroupId,
        callType: call.callType,
        peers: existingPeers,
      });
      socket.to(cleanGroupId).emit("group-call:peer-joined", {
        groupId: cleanGroupId,
        peer: selfPeer,
      });
      io.to(cleanGroupId).emit("group-call:state", serializeGroupCallState(cleanGroupId));

      if (isBrandNewCall) {
        try {
          const sysMsg = await groupMessages.create({
            groupId: cleanGroupId,
            from: access.user._id,
            username: access.user.username,
            senderAvatar: selfPeer.avatar,
            text: `${access.user.username} started a group ${normalizedType} call`,
            type: "system",
            time: new Date(),
          });
          io.to(cleanGroupId).emit("group-message", {
            _id: sysMsg._id.toString(),
            groupId: cleanGroupId,
            from: access.userIdStr,
            username: sysMsg.username,
            senderAvatar: sysMsg.senderAvatar,
            text: sysMsg.text,
            type: "system",
            time: sysMsg.time.toISOString(),
            reactions: [],
            readBy: [],
            replyCount: 0,
          });

          const otherIds = (access.group.members || []).filter(
            (id) => id.toString() !== access.userIdStr,
          );
          if (otherIds.length) {
            const members = await userModel
              .find({ _id: { $in: otherIds } }, { fcmToken: 1, webFcmTokens: 1 })
              .lean();
            const tokens = [];
            members.forEach((m) => tokens.push(...getUserPushTokens(m)));
            if (tokens.length) {
              const base = getPublicBaseUrl();
              sendPushNotification(
                "msg",
                tokens,
                access.group.name || "Group Call",
                `${access.user.username} started a group ${normalizedType} call — tap to join`,
                `${base}/groupChats/${cleanGroupId}?joinCall=${normalizedType}`,
                true,
                access.group.icon ? [access.group.icon] : [],
              ).catch(() => {});
            }
          }
        } catch (err) {
          console.warn("Could not notify group call start:", err.message);
        }
      }

      if (typeof ack === "function") {
        ack({ ok: true, state: serializeGroupCallState(cleanGroupId) });
      }
    } catch (err) {
      console.error("group-call:start error:", err);
      if (typeof ack === "function") ack({ ok: false, error: "Could not start call" });
    }
  });

  socket.on("group-call:join", async ({ groupId, callType }, ack) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId || !socket.authenticatedUsername) return;
    try {
      const access = await resolveGroupMemberAccess(
        cleanGroupId,
        socket.authenticatedUsername,
      );
      if (!access || access.isBanned || !access.isMember) {
        if (typeof ack === "function") ack({ ok: false, error: "Access denied" });
        return;
      }

      socket.join(cleanGroupId);
      let call = activeGroupCalls.get(cleanGroupId);
      if (!call) {
        const normalizedType = callType === "video" ? "video" : "voice";
        call = {
          groupId: cleanGroupId,
          callType: normalizedType,
          startedBy: access.user.username,
          startedAt: Date.now(),
          participants: new Map(),
        };
        activeGroupCalls.set(cleanGroupId, call);
      }

      const existingPeers = Array.from(call.participants.values()).filter(
        (p) => p.socketId !== socket.id,
      );
      const selfPeer = {
        socketId: socket.id,
        userId: access.userIdStr,
        username: access.user.username,
        avatar: access.user.profileLink || "/Assets/media/defaultProfile.png",
        micMuted: false,
        camOff: call.callType !== "video",
      };
      call.participants.set(socket.id, selfPeer);

      socket.emit("group-call:existing-peers", {
        groupId: cleanGroupId,
        callType: call.callType,
        peers: existingPeers,
      });
      socket.to(cleanGroupId).emit("group-call:peer-joined", {
        groupId: cleanGroupId,
        peer: selfPeer,
      });
      io.to(cleanGroupId).emit("group-call:state", serializeGroupCallState(cleanGroupId));
      if (typeof ack === "function") {
        ack({ ok: true, state: serializeGroupCallState(cleanGroupId) });
      }
    } catch (err) {
      console.error("group-call:join error:", err);
      if (typeof ack === "function") ack({ ok: false, error: "Could not join call" });
    }
  });

  socket.on("group-call:signal", ({ groupId, targetSocketId, offer, answer, candidate }) => {
    const cleanGroupId = String(groupId || "").trim();
    const targetId = String(targetSocketId || "").trim();
    if (!cleanGroupId || !targetId) return;
    const call = activeGroupCalls.get(cleanGroupId);
    const senderPeer = call?.participants?.get(socket.id);
    if (!call || !senderPeer) return;

    io.to(targetId).emit("group-call:signal", {
      groupId: cleanGroupId,
      fromSocketId: socket.id,
      fromUsername: senderPeer.username,
      fromAvatar: senderPeer.avatar,
      offer: offer || null,
      answer: answer || null,
      candidate: candidate || null,
    });
  });

  socket.on("group-call:media-state", ({ groupId, micMuted, camOff }) => {
    const cleanGroupId = String(groupId || "").trim();
    const call = activeGroupCalls.get(cleanGroupId);
    if (!call || !call.participants.has(socket.id)) return;
    const peer = call.participants.get(socket.id);
    peer.micMuted = Boolean(micMuted);
    peer.camOff = Boolean(camOff);
    io.to(cleanGroupId).emit("group-call:media-state", {
      groupId: cleanGroupId,
      socketId: socket.id,
      username: peer.username,
      micMuted: peer.micMuted,
      camOff: peer.camOff,
    });
  });

  socket.on("group-call:leave", async ({ groupId }) => {
    const cleanGroupId = String(groupId || "").trim();
    if (!cleanGroupId) return;
    await leaveAllGroupCallRooms(socket, cleanGroupId);
  });

  socket.on("join-room", async (room) => {
    const normalizedRoom = String(room || "").trim();
    if (!normalizedRoom) return;

    if (mongoose.isValidObjectId(normalizedRoom) && socket.authenticatedUsername) {
      try {
        const access = await resolveGroupMemberAccess(
          normalizedRoom,
          socket.authenticatedUsername,
        );
        if (!access || access.isBanned || !access.isMember) {
          socket.emit("error", { message: "Cannot join restricted group room" });
          return;
        }
        socket.join(normalizedRoom);
        if (!groupRoomPresence.has(normalizedRoom)) {
          groupRoomPresence.set(normalizedRoom, new Map());
        }
        groupRoomPresence.get(normalizedRoom).set(socket.id, {
          userId: access.userIdStr,
          username: access.user.username,
          avatar: access.user.profileLink || "/Assets/media/defaultProfile.png",
        });
        io.to(normalizedRoom).emit("group:presence", {
          groupId: normalizedRoom,
          online: getPresenceList(normalizedRoom),
        });
        const callState = serializeGroupCallState(normalizedRoom);
        if (callState.active) {
          socket.emit("group-call:state", callState);
        }
      } catch {
        socket.join(normalizedRoom);
      }
      return;
    }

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

  const actionToken = createCallActionToken(normalizedRoom);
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
      const messageUrl = `${base}/call/message/${encodeURIComponent(normalizedRoom)}?t=${encodeURIComponent(actionToken)}&user=${encodeURIComponent(callerName)}`;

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

    if (call?.callee) {
      io.to(getUserRoom(call.callee))
        .except(socket.id)
        .emit("call-answered-elsewhere", { room: normalizedRoom });
    }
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
    removeSocketFromPresence(socket);
    if (socket.authenticatedUsername) {
      markDmSocketOffline(socket.authenticatedUsername, socket.id);
    }
    await leaveAllGroupCallRooms(socket);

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

      const existingGallery = parseGalleryLinks(user.gallaryLinks);
      const hasKeepGalleryPayload = typeof req.body?.keepGalleryUrls === "string";
      let keptGallery = existingGallery;

      if (hasKeepGalleryPayload) {
        try {
          const parsedKeep = JSON.parse(req.body.keepGalleryUrls);
          if (Array.isArray(parsedKeep)) {
            const existingSet = new Set(existingGallery);
            keptGallery = parseGalleryLinks(parsedKeep).filter((u) => existingSet.has(u));
          }
        } catch {
          return res.status(400).json({ message: "Invalid gallery selection payload" });
        }
      }

      const incomingFiles = Array.isArray(req.files) ? req.files : [];
      const incomingGalleryFiles = incomingFiles.filter(
        (f) => f.fieldname && !f.fieldname.startsWith("prof"),
      );

      if (keptGallery.length + incomingGalleryFiles.length > MAX_GALLERY_IMAGES) {
        for (const f of incomingFiles) {
          if (f?.path) await fs.promises.unlink(f.path).catch(() => {});
        }
        return res.status(400).json({
          message: `You can have at most ${MAX_GALLERY_IMAGES} gallery photos. You selected ${keptGallery.length + incomingGalleryFiles.length}.`,
        });
      }

      const updates = {};
      const uploadedGalleryUrls = [];

      for (const file of incomingFiles) {
        const isProfilePic = String(file.fieldname || "").startsWith("prof");
        const folder = isProfilePic ? "/profile" : "/gallery";

        let url;
        let fileStream = null;

        try {
          fileStream = fs.createReadStream(file.path);
          const response = isR2Configured()
            ? await uploadToR2({
                file: fileStream,
                fileName: file.filename,
                folder: folder === "/gallery" ? "/uploads/gallery" : "/uploads/profile",
                useUniqueFileName: true,
                contentType: file.mimetype || "",
              })
            : await imagekit.upload({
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

        if (isProfilePic) {
          updates.profileLink = url;
        } else if (url) {
          uploadedGalleryUrls.push(url);
        }
      }

      if (hasKeepGalleryPayload || uploadedGalleryUrls.length > 0) {
        const merged = mergeGalleryWithCap(keptGallery, uploadedGalleryUrls, MAX_GALLERY_IMAGES);
        if (!merged.ok) {
          return res.status(400).json({ message: merged.error });
        }
        updates.gallaryLinks = merged.urls.join(",");
      }

      if (Object.keys(updates).length === 0) {
        return res.json({ message: "No changes were made" });
      }

      const updatedUser = await userModel.findOneAndUpdate(
        { username },
        { $set: updates },
        { new: true },
      );

      res.json({
        message: "Profile pictures updated successfully",
        profileLink: updatedUser.profileLink,
        gallaryLinks: updatedUser.gallaryLinks || "",
        galleryCount: parseGalleryLinks(updatedUser.gallaryLinks).length,
        galleryMax: MAX_GALLERY_IMAGES,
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
      if (doc) {
        dispatchNotic({
          recipients: [from],
          group: "social",
          channel: "notics",
          catchyTag: "SPARK:",
          kindLabel: "Interest Accepted",
          actor: to,
          actorAvatar: req.user.profileLink || "/Assets/media/defaultProfile.png",
          headline: "accepted your interest spark!",
          body: `${to} is also interested in you. Open Interests or start a chat!`,
          targetType: "interest",
          targetId: to,
          targetUrl: "/interests",
          pushTitle: `Hey ${from}.`,
          pushBody: `${to} is also interested in you`,
          isHeadsUp: true,
          dedupeKey: `interest-accept:${to}:${from}`,
        }).catch(() => {});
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
    if (declineDoc) {
      dispatchNotic({
        recipients: [from],
        group: "social",
        channel: "notics",
        catchyTag: "SPARK:",
        kindLabel: "Interest Update",
        actor: to,
        actorAvatar: req.user.profileLink || "/Assets/media/defaultProfile.png",
        headline: "declined your interest.",
        body: `${to} declined your interest request.`,
        targetType: "interest",
        targetId: to,
        targetUrl: "/interests",
        pushTitle: "MMUN",
        pushBody: `${to} declined your interest.`,
        dedupeKey: `interest-decline:${to}:${from}`,
      }).catch(() => {});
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
  dispatchNotic({
    recipients: [to],
    group: "social",
    channel: "notics",
    catchyTag: "COMMENT:",
    kindLabel: "Profile Comment",
    actor: from,
    actorAvatar: req.user.profileLink || "/Assets/media/defaultProfile.png",
    headline: "commented on your profile",
    body: String(comment).slice(0, 160),
    targetType: "profile",
    targetId: from,
    targetUrl: `/modern/${encodeURIComponent(from)}`,
    pushTitle: `${from} commented on your profile`,
    pushBody: String(comment).slice(0, 140),
  }).catch(() => {});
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
  try {
    const currentCommentUser = String(req.body?.currentCommentUser || "").trim();
    if (!currentCommentUser)
      return res.status(400).json({ message: "User is required" });

    const userComments = await comments
      .find({ to: currentCommentUser })
      .sort({ _id: 1 })
      .limit(200)
      .maxTimeMS(3500)
      .lean();

    return res.json({ success: true, comments: userComments });
  } catch (err) {
    console.error("[obtainComments] error:", err?.message || err);
    return res.status(500).json({ success: false, comments: [], error: "Could not load comments." });
  }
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
  if (validateToSend && from) {
    dispatchNotic({
      recipients: [from],
      group: "social",
      channel: "notics",
      catchyTag: "LIKE:",
      kindLabel: "Comment Like",
      actor: username,
      actorAvatar: req.user.profileLink || "/Assets/media/defaultProfile.png",
      headline: `${additionalMsg}liked your comment on ${to}'s profile`,
      body: String(message || "").slice(0, 140),
      targetType: "profile",
      targetId: username,
      targetUrl: `/modern/${encodeURIComponent(username)}`,
      pushTitle: `${username} ${additionalMsg}liked your comment on ${to}'s profile`,
      pushBody: String(message || "").slice(0, 140),
      isHeadsUp: true,
      dedupeKey: `profile-comment-like:${comment._id}:${username}`,
    }).catch(() => {});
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
    const fromUser = await userModel.findOne({ username: from }, { profileLink: 1 }).lean();
    if (existing && existing.length > 0) {
      await followers.deleteOne({ from, to });
      dispatchNotic({
        recipients: [to],
        group: "social",
        channel: "notics",
        catchyTag: "DISCIPLE:",
        kindLabel: "Follower Update",
        actor: from,
        actorAvatar: fromUser?.profileLink || "/Assets/media/defaultProfile.png",
        headline: "is no longer your disciple",
        body: `@${from} unfollowed your profile.`,
        targetType: "profile",
        targetId: from,
        targetUrl: `/modern/${encodeURIComponent(from)}`,
        pushTitle: "MMUN",
        pushBody: `${from} is no longer your disciple`,
      }).catch(() => {});
    } else {
      await followers.create({ from, to });
      notifyNewDisciple(from, to, fromUser?.profileLink);
    }

    const followersCount = await followers.countDocuments({ to });
    res.json({ followersCount });
  } catch (err) {
    console.error(err);
    res.json({ error: "Server error" });
  }
});

app.post("/viewProfile", authenticate, async (req, res) => {
  try {
    const mainUser = String(req.user?.username || "").trim();
    const viewedUser = String(req.body?.viewedUser || "").trim();
    if (!mainUser || !viewedUser) {
      return res.status(400).json({ error: "Missing username" });
    }
    if (mainUser.toLowerCase() === viewedUser.toLowerCase()) {
      return res.json({ viewsCount: null, hasViewed: true, self: true });
    }

    const viewed = await userModel.findOne({ username: viewedUser });
    if (!viewed) {
      return res.status(404).json({ error: "User not found" });
    }

    // Always notify the profile owner (deduped once per visitor per day inside notifyProfileVisited)
    notifyProfileVisited(mainUser, viewed.username, req.user?.profileLink || "").catch(() => {});

    const whoList = Array.isArray(viewed.whoViewed) ? viewed.whoViewed : [];
    if (whoList.includes(mainUser)) {
      return res.json({
        viewsCount: viewed.viewsCount || 0,
        hasViewed: true,
      });
    }

    const record = await userModel.findOneAndUpdate(
      { username: viewed.username },
      {
        $addToSet: { whoViewed: mainUser },
        $inc: { viewsCount: 1 },
      },
      { new: true },
    );
    return res.json({
      viewsCount: record?.viewsCount || 0,
      hasViewed: true,
    });
  } catch (error) {
    console.error("[viewProfile] error:", error);
    return res.status(500).json({ error: "Could not record profile view" });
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
  const pendingTranscodes = [];
  try {
    const { description } = req.body;
    const mediaLinks = [];
    const mediaTypes = [];
    const mediaPosters = [];
    const tempJobId = new mongoose.Types.ObjectId();

    for (let idx = 0; idx < uploadedFiles.length; idx += 1) {
      const file = uploadedFiles[idx];
      const isVideo = Boolean(file?.mimetype?.startsWith("video"));
      let fileStream = null;
      let queuedCopyPath = "";
      let posterTempPath = "";
      let tempRawR2Key = "";
      const postIdStr = String(tempJobId);
      const r2HlsPrefix = `uploads/hls/${postIdStr}_${idx}`;
      const posterR2Key = `uploads/posters/${postIdStr}_${idx}.webp`;

      try {
        if (isVideo && file?.path) {
          queuedCopyPath = await prepareQueueCopyForUpload(file.path, postIdStr, idx).catch(() => "");
          try {
            posterTempPath = `${file.path}.poster.webp`;
            await extractWebpPosterFromSource(file.path, posterTempPath);
            const posterUrl = await persistPosterAsset(posterTempPath, `${postIdStr}_${idx}`, {
              r2Key: posterR2Key,
              deleteLocal: isR2Configured(),
            });
            mediaPosters[idx] = posterUrl;
          } catch {
            mediaPosters[idx] = "";
          }
        }

        if (isR2Configured()) {
          fileStream = fs.createReadStream(file.path);
          const response = await uploadToR2({
            file: fileStream,
            fileName: file.filename,
            folder: isVideo
              ? "/uploads/tmp-raw"
              : file.fieldname.startsWith("prof")
                ? "/uploads/profile"
                : "/uploads/gallery",
            useUniqueFileName: true,
            contentType: file.mimetype || "",
          });
          mediaLinks.push(response.url);
          if (isVideo) {
            tempRawR2Key = response.key || response.fileId || "";
          }
        } else if (isImageKitConfigured()) {
          recordDiagnosticLog({
            level: "warn",
            category: "fallback",
            event: "r2_fallback_imagekit_post",
            message: `Post upload fell back to ImageKit because R2 is not ready. ${diagnoseR2Config().summary}`,
            details: { ...diagnoseR2Config(), fallbackTarget: "imagekit", route: "POST /posts" },
            dedupeKey: "r2_fallback_imagekit_post",
          });
          fileStream = fs.createReadStream(file.path);
          const response = await imagekit.upload({
            file: fileStream,
            fileName: file.filename,
            folder: file.fieldname.startsWith("prof")
              ? "/uploads/profile"
              : "/uploads/gallery",
          });
          mediaLinks.push(response.url);
        } else {
          recordDiagnosticLog({
            level: "warn",
            category: "fallback",
            event: "r2_fallback_local_post",
            message: `Post upload fell back to local disk (R2 & ImageKit unavailable). ${diagnoseR2Config().summary}`,
            details: { ...diagnoseR2Config(), fallbackTarget: "local_disk", route: "POST /posts" },
            dedupeKey: "r2_fallback_local_post",
          });
          const savedLocal = await saveLocalVideoFallback(file.path, file.filename || `post-${Date.now()}`);
          mediaLinks.push(savedLocal.url);
        }

        mediaTypes.push(isVideo ? "video" : "image");
        if (isVideo && queuedCopyPath) {
          pendingTranscodes.push({
            mediaIndex: idx,
            inputSource: queuedCopyPath,
            cleanupPaths: [queuedCopyPath],
            r2KeyPrefix: r2HlsPrefix,
            posterR2Key,
            tempRawR2Key,
          });
        }
      } finally {
        fileStream?.destroy();
        if (posterTempPath) {
          await fs.promises.unlink(posterTempPath).catch(() => {});
        }
        if (file?.path) {
          await fs.promises.unlink(file.path).catch(() => {});
        }
      }
    }

    const newPost = await Posts.create({
      _id: tempJobId,
      fromName: req.user.username,
      fromPic: req.user.profileLink || "/Assets/media/defaultProfile.png",
      description,
      mediaLinks,
      mediaTypes,
      mediaPosters,
      date: new Date(),
      likes: 0,
      likedBy: [],
      comments: [],
    });

    for (const task of pendingTranscodes) {
      enqueuePostVideoTranscode({
        postId: String(newPost._id),
        mediaIndex: task.mediaIndex,
        inputSource: task.inputSource,
        cleanupPaths: task.cleanupPaths,
        r2KeyPrefix: task.r2KeyPrefix,
        posterR2Key: task.posterR2Key,
        tempRawR2Key: task.tempRawR2Key,
        replaceMediaLinkOnSuccess: true,
      });
    }

    distributeAnnouncementToAll(newPost);
    res.json(newPost);
  } catch (err) {
    await Promise.all([
      ...uploadedFiles.map((f) =>
        f?.path ? fs.promises.unlink(f.path).catch(() => {}) : Promise.resolve(),
      ),
      ...pendingTranscodes.flatMap((t) =>
        (t.cleanupPaths || []).map((p) => (p ? fs.promises.unlink(p).catch(() => {}) : Promise.resolve())),
      ),
    ]);
    console.error("ImageKit upload error:", err);
    recordDiagnosticLog({
      level: "error",
      category: "upload",
      event: "post_upload_error",
      message: err?.message || "Failed to create post",
      details: { errorName: err?.name || "Error", route: "POST /posts" },
    });
    res.status(500).json({ error: "Failed to create post" });
  }
});

const renderPosts = async (username, res, viewerUsername = "") => {
  const reqStartMs = Date.now();
  const cleanUsername = String(username || "").trim();
  console.log("[PROFILE-DIAG][BE] HIT posts", {
    cleanUsername,
    viewer: viewerUsername || "anon",
    readyState: mongoose.connection.readyState,
  });
  try {
    if (!cleanUsername) {
      return res.json([]);
    }
    const primaryStart = Date.now();
    let allPosts = await Posts.find({ fromName: cleanUsername })
      .sort({
        date: -1,
        _id: -1,
      })
      .limit(120)
      .maxTimeMS(4000)
      .lean();
    const primaryMs = Date.now() - primaryStart;
    let fallbackMs = 0;
    let fallbackUsed = false;
    if (!allPosts.length) {
      fallbackUsed = true;
      const fallbackStart = Date.now();
      const escaped = cleanUsername.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      allPosts = await Posts.find({
        fromName: new RegExp(`^\\s*${escaped}\\s*$`, "i"),
      })
        .sort({
          date: -1,
          _id: -1,
        })
        .limit(120)
        .maxTimeMS(2000)
        .lean()
        .catch((err) => {
          console.error("[PROFILE-DIAG][BE] posts_fallback_err", { cleanUsername, err: err?.message || String(err) });
          return [];
        });
      fallbackMs = Date.now() - fallbackStart;
    }

    const normalizedPosts = allPosts.map((obj) => {
      const { likeVotes, ...cleanObj } = obj;
      const likeState = serializeWeightedLikeState({
        likeScores: obj.likeScores,
        likeVotes,
        legacyLikedBy: obj.likedBy,
        legacyCount: obj.likes,
        viewerUsername,
      });
      return {
        ...cleanObj,
        likes: likeState.likesCount,
        likesCount: likeState.likesCount,
        likeScores: likeState.likeScores,
        userLikeScore: likeState.userLikeScore,
        dominantLikeScore: likeState.dominantLikeScore,
        dominantColor: likeState.dominantColor,
        mediaLink: Array.isArray(obj.mediaLink)
          ? obj.mediaLink
          : obj.mediaLink
            ? [obj.mediaLink]
            : [],
      };
    });

    console.log("[PROFILE-DIAG][BE] DONE posts", {
      cleanUsername,
      primaryMs,
      fallbackUsed,
      fallbackMs,
      docCount: normalizedPosts.length,
      totalMs: Date.now() - reqStartMs,
    });
    res.json(normalizedPosts);
  } catch (err) {
    console.error("[PROFILE-DIAG][BE] ERROR posts", {
      cleanUsername,
      totalMs: Date.now() - reqStartMs,
      errName: err?.name,
      errMessage: err?.message || String(err),
    });
    res.status(500).json({ message: "Failed to fetch posts" });
  }
};

app.get("/posts/data/:username", authenticate, async (req, res) => {
  let username = req.params.username;
  const viewerUsername = req.user?.username?.trim() || "";
  if (username === "false") {
    try {
      const allPosts = await Posts.find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .maxTimeMS(4000)
        .lean();

      const normalizedPosts = allPosts.map((obj) => {
        const { likeVotes, ...cleanObj } = obj;
        const likeState = serializeWeightedLikeState({
          likeScores: obj.likeScores,
          likeVotes,
          legacyLikedBy: obj.likedBy,
          legacyCount: obj.likes,
          viewerUsername,
        });
        return {
          ...cleanObj,
          likes: likeState.likesCount,
          likesCount: likeState.likesCount,
          likeScores: likeState.likeScores,
          userLikeScore: likeState.userLikeScore,
          dominantLikeScore: likeState.dominantLikeScore,
          dominantColor: likeState.dominantColor,
          mediaLink: Array.isArray(obj.mediaLink)
            ? obj.mediaLink
            : obj.mediaLink
              ? [obj.mediaLink]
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
    renderPosts(username, res, viewerUsername);
  } else {
    renderPosts(username, res, viewerUsername);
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
  const commentedPost = mongoose.isValidObjectId(postId)
    ? await Posts.findById(postId, { mediaLinks: 1, mediaTypes: 1, description: 1 }).lean()
    : null;
  notifyPostComment(from, to, comment, commentedPost, req.user.profileLink);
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
      .limit(200)
      .maxTimeMS(3500)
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
      .limit(100)
      .select("username comments viewsCount")
      .maxTimeMS(3500)
      .lean();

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

    const result = applyWeightedLikeUpdate({
      likeScores: post.likeScores,
      likeVotes: post.likeVotes,
      legacyLikedBy: post.likedBy,
      legacyCount: post.likes,
      username,
      action: req.body?.action,
      score: req.body?.score,
    });

    post.likeScores = result.likeScores;
    post.likeVotes = result.likeVotes;
    post.likedBy = result.likedBy;
    post.likes = result.likesCount;

    await post.save();

    if (result.isFreshLike && post.fromName && post.fromName !== username) {
      notifyPostLike(username, post.fromName, post, req.user.profileLink);
    }

    res.json({
      liked: result.liked,
      userLikeScore: result.userLikeScore,
      likeScores: result.likeScores,
      likesCount: result.likesCount,
      dominantLikeScore: result.dominantLikeScore,
      dominantColor: result.dominantColor,
    });
  } catch (err) {
    console.error("Like toggle error:", err);
    res.status(500).json({ error: "Server error" });
  }
});

app.get("/posts/:postId/likes", authenticate, async (req, res) => {
  const post = await Posts.findById(req.params.postId).select("likes likedBy likeScores likeVotes");
  if (!post) return res.status(404).json({});
  const username = req.user?.username?.trim() || "";
  const state = serializeWeightedLikeState({
    likeScores: post.likeScores,
    likeVotes: post.likeVotes,
    legacyLikedBy: post.likedBy,
    legacyCount: post.likes,
    viewerUsername: username,
  });
  res.json({
    likes: state.likesCount,
    likesCount: state.likesCount,
    hasLiked: state.liked,
    userLikeScore: state.userLikeScore,
    likeScores: state.likeScores,
    dominantLikeScore: state.dominantLikeScore,
    dominantColor: state.dominantColor,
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
    if (!alreadyLiked && from) {
      const parentPost = comment.postId
        ? await Posts.findById(comment.postId, { mediaLinks: 1, mediaTypes: 1 }).lean()
        : null;
      const postMedia = Array.isArray(parentPost?.mediaLinks)
        ? parentPost.mediaLinks.filter((u, i) => u && parentPost.mediaTypes?.[i] !== "video")
        : [];
      dispatchNotic({
        recipients: [from],
        group: "social",
        channel: "posts",
        catchyTag: "LIKE:",
        kindLabel: "Comment Like",
        actor: username,
        actorAvatar: req.user.profileLink || "/Assets/media/defaultProfile.png",
        headline: `${additionalMsg}liked your comment on ${to}'s post`,
        body: String(comment.comment || "").slice(0, 140),
        mediaImage: postMedia[0] || "",
        targetType: "post",
        targetId: String(comment.postId || ""),
        targetUrl: `/modern/${encodeURIComponent(username)}`,
        pushTitle: `${username} ${additionalMsg}liked your comment on ${to}'s post`,
        pushBody: String(comment.comment || "").slice(0, 140),
        dedupeKey: `post-comment-like:${comment._id}:${username}`,
      }).catch(() => {});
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

// Chats, messages, calls, and groups HTTP routes are handled in Routes/chatsrouter.js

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
  const previousToken = typeof req.body?.previousToken === "string" ? req.body.previousToken.trim() : "";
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
      console.log(`[PUSH] Saved android-app fcmToken for @${username} (len=${rawToken.length})`);
      return res.json({ success: true, platform: "android-app" });
    }

    const user = await userModel.findOne({ username }, { fcmToken: 1, webFcmTokens: 1, pushDevices: 1 }).lean();
    const { projectId, senderId } = getActivePushProjectMeta();
    const isSameWebPlatform = (p) => {
      const clean = String(p || "web").trim();
      return clean === "ios-pwa" || clean === "web" || clean.startsWith("web-");
    };

    const rawDevices = Array.isArray(user?.pushDevices) ? user.pushDevices : [];
    const dropWebTokens = new Set([rawToken]);
    if (previousToken && previousToken !== rawToken) {
      const matchedPrevDevice = rawDevices.find((d) => d && d.token === previousToken);
      if (!matchedPrevDevice || isSameWebPlatform(matchedPrevDevice.platform)) {
        dropWebTokens.add(previousToken);
      }
    }

    const existingDevices = rawDevices.filter((d) => {
      if (!d || !d.token || dropWebTokens.has(d.token)) return false;
      if (projectId && d.projectId && d.projectId !== projectId) return false;
      return true;
    });
    const nextDevices = [
      {
        token: rawToken,
        platform,
        standalone,
        projectId,
        senderId,
        updatedAt: now,
      },
      ...existingDevices,
    ].slice(0, 6);

    const droppedByProject = new Set(
      rawDevices
        .filter((d) => d && d.token && projectId && d.projectId && d.projectId !== projectId)
        .map((d) => d.token)
    );
    const existingWeb = Array.isArray(user?.webFcmTokens)
      ? user.webFcmTokens.filter((t) => t && !dropWebTokens.has(t) && !droppedByProject.has(t))
      : [];
    const nextWeb = [rawToken, ...existingWeb].slice(0, 6);
    const nextWebSet = new Set(nextWeb);
    const alignedDevices = nextDevices.filter((d) => d && nextWebSet.has(d.token));

    await userModel.findOneAndUpdate(
      { username },
      {
        $set: {
          webFcmTokens: nextWeb,
          pushDevices: alignedDevices,
          lastSeen: now,
        },
      }
    );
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
    recordDiagnosticLog({
      level: "error",
      category: "system",
      event: "db_offline_error",
      message: err?.message || "Database unavailable",
      details: { method: req.method, path: req.path, errorName: err?.name || "MongooseError" },
      dedupeKey: `db_offline:${req.path}`,
    });
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
    }
    return res
      .status(500)
      .json({ error: "Service temporarily unavailable (database offline)" });
  }
  recordDiagnosticLog({
    level: "error",
    category: "system",
    event: "express_unhandled_error",
    message: err?.message || "Unhandled Express route error",
    details: { method: req.method, path: req.path, errorName: err?.name || "Error" },
    dedupeKey: `express_err:${req.method}:${req.path}:${err?.name || "Error"}`,
  });
  next(err);
});

if (!process.__mmunDiagListenersBound) {
  process.__mmunDiagListenersBound = true;
  process.on("unhandledRejection", (reason) => {
    const msg = reason instanceof Error ? reason.message : String(reason || "Unknown rejection");
    const errName = reason instanceof Error ? reason.name : "UnhandledRejection";
    recordDiagnosticLog({
      level: "fatal",
      category: "fatal",
      event: "unhandled_rejection",
      message: msg,
      details: { errorName: errName, source: "process" },
      dedupeKey: `unhandled_rejection:${errName}:${msg.slice(0, 80)}`,
    });
  });
  process.on("uncaughtExceptionMonitor", (err) => {
    recordDiagnosticLog({
      level: "fatal",
      category: "fatal",
      event: "uncaught_exception",
      message: err?.message || "Uncaught exception",
      details: { errorName: err?.name || "Error", source: "process" },
    });
  });
}

server.listen(PORT,"0.0.0.0", () => {
  console.log(`Server Started on http://localhost:${PORT}`);
  const r2Diag = diagnoseR2Config();
  recordDiagnosticLog({
    level: r2Diag.configured ? "info" : "warn",
    category: "r2",
    event: "r2_readiness_startup",
    message: r2Diag.summary,
    details: r2Diag,
  });
});