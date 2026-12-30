import mongoose from "mongoose";
import fs from "fs";
import crypto from "crypto";
import {
  CallHistory,
  Messages,
  UserStatus,
  interests,
  userModel,
} from "../../models/models.js";
import { imagekit } from "../../multer.js";
import {
  isImageKitEnvConfigured,
  isR2Configured,
  uploadToR2,
} from "../r2Storage.js";
import {
  getUserPushTokens,
  sendPushNotification,
} from "../pushNotificationService.js";
import {
  getNotifierIo,
  notifyDirectMessageNotic,
} from "../announcements/catchyNotifier.js";
import {
  issueData,
  markAsRead,
  obtainHistory,
} from "../../middlewares/giver.js";
import {
  checkOrChargeDmAccess,
  refundDmUnlockCharge,
} from "../coinsController.js";

export const activeCalls = new Map();
export const CALL_SESSION_TTL_MS = 3 * 60 * 1000;
export const CALL_ACTION_TOKEN_TTL_MS = 15 * 60 * 1000;

const ephemeralCallSecret = crypto.randomBytes(32).toString("hex");
function getCallActionSecret() {
  const base = String(process.env.JWT_SECRET || "").trim();
  if (base) {
    return crypto.createHash("sha256").update(`mmun-call-action:${base}`).digest("hex");
  }
  return ephemeralCallSecret;
}

export function findActiveCall(room = "") {
  const target = String(room || "").trim();
  if (!target) return null;
  const direct = activeCalls.get(target);
  if (direct) return direct;
  const lower = target.toLowerCase();
  for (const [key, call] of activeCalls.entries()) {
    if (String(key).toLowerCase() === lower) return call;
  }
  return null;
}

export function createCallActionToken(room = "") {
  const normalizedRoom = String(room || "").trim().toLowerCase();
  const exp = Date.now() + CALL_ACTION_TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(8).toString("hex");
  const sig = crypto
    .createHmac("sha256", getCallActionSecret())
    .update(`${normalizedRoom}|${exp}|${nonce}`)
    .digest("hex");
  return `${nonce}.${exp}.${sig}`;
}

export function verifyCallActionToken(token = "", room = "") {
  const raw = String(token || "").trim();
  const normalizedRoom = String(room || "").trim().toLowerCase();
  if (!raw || !normalizedRoom) return false;
  const parts = raw.split(".");
  if (parts.length !== 3) return false;
  const [nonce, expStr, providedSig] = parts;
  const exp = Number(expStr);
  if (!nonce || !Number.isFinite(exp) || Date.now() > exp || !providedSig) return false;
  const expectedSig = crypto
    .createHmac("sha256", getCallActionSecret())
    .update(`${normalizedRoom}|${exp}|${nonce}`)
    .digest("hex");
  return safeTimingEqual(providedSig, expectedSig);
}

setInterval(() => {
  const now = Date.now();
  for (const [roomKey, call] of activeCalls.entries()) {
    if (!call || now - call.createdAt > CALL_SESSION_TTL_MS) {
      activeCalls.delete(roomKey);
    }
  }
}, 60 * 1000).unref?.();

export const normalizeUsername = (value = "") => String(value).trim();

export const getUserRoom = (username = "") =>
  `user:${normalizeUsername(username).toLowerCase()}`;

export const getPrivateRoom = (userA = "", userB = "") =>
  [normalizeUsername(userA), normalizeUsername(userB)]
    .filter(Boolean)
    .map((name) => name.toLowerCase())
    .sort((a, b) => a.localeCompare(b))
    .join("--");

export function getPublicBaseUrl() {
  const raw = String(process.env.PRODUCTION_URL || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/$/, "");
  return raw ? `https://${raw}` : "";
}

export function getCallHistoryDurationSeconds(answeredAt) {
  if (!answeredAt) return 0;
  return Math.max(1, Math.round((Date.now() - Number(answeredAt)) / 1000));
}

export function getTargetTargetsForRoom(normalizedRoom, ...usernames) {
  const io = getNotifierIo();
  if (!io) return null;
  let emitter = io.to(normalizedRoom);
  for (const name of usernames) {
    const clean = normalizeUsername(name);
    if (clean) emitter = emitter.to(getUserRoom(clean));
  }
  return emitter;
}

export async function areUsersInterested(userA, userB) {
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

export function sanitizeReplyTo(raw) {
  if (!raw || typeof raw !== "object") return null;
  const messageId = String(raw.messageId || raw._id || "").trim();
  const from = normalizeUsername(raw.from);
  const type = ["text", "image", "form"].includes(raw.type) ? raw.type : "text";
  const text = String(raw.text || "").trim().slice(0, 220);
  if (!messageId && !text) return null;
  return { messageId, from, text, type };
}

export function sanitizeFormQuestions(rawQuestions = []) {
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

export function buildFormSummaryText(formTitle, questions, formStatus) {
  const title = String(formTitle || "Question Form").trim();
  const count = Array.isArray(questions) ? questions.length : 0;
  if (formStatus === "answers") {
    return `✅ Form Answers: ${title} (${count} ${count === 1 ? "answer" : "answers"})`;
  }
  return `📋 ${title} (${count} ${count === 1 ? "question" : "questions"})`;
}

export async function saveAndNotifyFormMessage(payload) {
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
  const formTitle = String(
    payload.formTitle || (formStatus === "answers" ? "Form Answers" : "Quick Question"),
  ).trim();
  const replyToFormId = payload.replyToFormId
    ? String(payload.replyToFormId).trim()
    : null;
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

  const io = getNotifierIo();
  if (io) {
    io.to(getUserRoom(from)).to(getUserRoom(to)).emit("serverReply", response);
    io.to(getUserRoom(from)).to(getUserRoom(to)).emit("form-message", response);
  }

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
    if (io) {
      io.to(getUserRoom(to)).emit("message-alert", {
        ...response,
        senderAvatar: sender?.profileLink || "",
      });
    }
  } catch (notifErr) {
    console.warn("Failed to send form notification:", notifErr.message);
  }

  return response;
}

export function renderChatsPage(req, res) {
  return res.render("chats", { user: req.user });
}

async function attachActiveStatusInfoToContacts(contacts, viewerUsername) {
  if (!Array.isArray(contacts) || contacts.length === 0) return contacts;
  if (mongoose.connection.readyState !== 1) return contacts;

  const contactNames = contacts
    .map((c) => normalizeUsername(c?.username))
    .filter(Boolean);
  if (!contactNames.length) return contacts;

  const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const contactRegexes = contactNames.map((n) => new RegExp(`^${escRx(n)}$`, "i"));
  const viewerLower = normalizeUsername(viewerUsername).toLowerCase();
  const activeStatuses = await UserStatus.find(
    {
      expiresAt: { $gt: new Date() },
      targetType: { $ne: "group" },
      username: { $in: contactRegexes },
    },
    { _id: 1, username: 1, viewers: 1 },
  ).lean();

  const statusMetaByUser = new Map();
  for (const s of activeStatuses) {
    const key = normalizeUsername(s?.username).toLowerCase();
    if (!key) continue;
    const viewers = Array.isArray(s?.viewers) ? s.viewers : [];
    const viewedByMe = viewers.some(
      (v) => normalizeUsername(v).toLowerCase() === viewerLower,
    );
    const current = statusMetaByUser.get(key) || {
      activeStatusCount: 0,
      hasUnviewedStatus: false,
    };
    current.activeStatusCount += 1;
    if (!viewedByMe) current.hasUnviewedStatus = true;
    statusMetaByUser.set(key, current);
  }

  return contacts.map((contact) => {
    const key = normalizeUsername(contact?.username).toLowerCase();
    const meta = statusMetaByUser.get(key);
    return {
      ...contact,
      hasActiveStatus: Boolean(meta && meta.activeStatusCount > 0),
      hasUnviewedStatus: Boolean(meta && meta.hasUnviewedStatus),
      activeStatusCount: meta ? meta.activeStatusCount : 0,
    };
  });
}

export async function getChatContacts(req, res) {
  const viewerUsername = normalizeUsername(req.user?.username);
  const originalJson = res.json.bind(res);
  res.json = async (payload) => {
    res.json = originalJson;
    if (Array.isArray(payload) && payload.length > 0 && viewerUsername) {
      try {
        const enriched = await attachActiveStatusInfoToContacts(payload, viewerUsername);
        return originalJson(enriched);
      } catch (err) {
        console.warn("[chatsController] attachActiveStatusInfoToContacts error:", err.message);
      }
    }
    return originalJson(payload);
  };
  return issueData(req, res);
}

export async function sendQuickReplyMessage(req, res) {
  try {
    const from = normalizeUsername(req.user?.username);
    const to = normalizeUsername(req.body?.to);
    const text = String(req.body?.text || "").trim().slice(0, 2000);

    if (!from) {
      return res.status(401).json({ success: false, message: "Authentication required." });
    }
    if (!to || to.toLowerCase() === from.toLowerCase()) {
      return res.status(400).json({ success: false, message: "Invalid recipient." });
    }
    if (!text) {
      return res.status(400).json({ success: false, message: "Message cannot be empty." });
    }

    const access = await checkOrChargeDmAccess(from, to);
    if (!access.allowed) {
      return res.status(access.code === "INSUFFICIENT_COINS" ? 402 : 403).json({
        success: false,
        code: access.code || "INSUFFICIENT_COINS",
        cost: access.cost || 3,
        action: "dm_unlock",
        wallet: access.wallet || null,
        message: access.message || "Messaging a new non-contact costs 3 coins.",
      });
    }

    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const replyTo = sanitizeReplyTo(req.body?.replyTo);

    let saved;
    try {
      saved = await Messages.create({
        from,
        to,
        text,
        type: "text",
        time,
        ...(replyTo ? { replyTo } : {}),
      });
    } catch (createErr) {
      await refundDmUnlockCharge(from, to, access);
      throw createErr;
    }

    const response = {
      _id: saved._id.toString(),
      userid: saved._id.toString(),
      from,
      to,
      text,
      type: "text",
      msgType: "text",
      time,
      ...(replyTo ? { replyTo } : {}),
      createdAt: saved.createdAt,
    };

    const io = getNotifierIo();
    if (io) {
      io.to(getUserRoom(from)).to(getUserRoom(to)).emit("serverReply", response);
    }

    setImmediate(async () => {
      try {
        const participants = await userModel
          .find(
            { username: { $in: [to, from] } },
            { username: 1, fcmToken: 1, webFcmTokens: 1, profileLink: 1 },
          )
          .lean();
        const receiver = participants.find((u) => u.username === to);
        const sender = participants.find((u) => u.username === from);
        if (io) {
          io.to(getUserRoom(to)).emit("message-alert", {
            ...response,
            senderAvatar: sender?.profileLink || "",
          });
        }
        notifyDirectMessageNotic(from, to, "text", text, sender?.profileLink);
      } catch (notifErr) {
        console.warn("[chatsController] quick-reply notify error:", notifErr.message);
      }
    });

    return res.status(201).json({ success: true, message: response });
  } catch (err) {
    console.error("sendQuickReplyMessage error:", err);
    return res.status(500).json({ success: false, message: "Could not send reply." });
  }
}

export function getMainChatUser(req, res) {
  return res.status(200).json({ userDetails: req.user });
}

export function markMessagesAsRead(req, res) {
  return markAsRead(req, res);
}

export function getChatHistory(req, res) {
  return obtainHistory(req, res);
}

export async function uploadChatImage(req, res) {
  if (!req.file) {
    return res
      .status(400)
      .json({ success: false, message: "No file uploaded" });
  }

  let fileStream = null;
  try {
    let url = "";
    if (isR2Configured()) {
      const result = await uploadToR2({
        file: req.file.path,
        fileName: req.file.filename,
        folder: "/chat-images",
        useUniqueFileName: true,
        contentType: req.file.mimetype || "",
      });
      url = result.url;
    } else if (isImageKitEnvConfigured()) {
      fileStream = fs.createReadStream(req.file.path);
      const result = await imagekit.upload({
        file: fileStream,
        fileName: req.file.filename,
        folder: "/chat-images",
        useUniqueFileName: true,
      });
      url = result.url;
    } else {
      throw new Error("No media storage provider is configured.");
    }

    return res.json({ success: true, url });
  } catch (err) {
    console.error("Chat image upload error:", err);
    return res
      .status(500)
      .json({ success: false, message: err.message || "Upload failed" });
  } finally {
    fileStream?.destroy();
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
}

export async function saveFormMessage(req, res) {
  try {
    const from = normalizeUsername(req.user?.username);
    const to = normalizeUsername(req.body?.to);
    if (!from || !to) {
      return res.status(400).json({ success: false, message: "Missing recipient" });
    }
    const access = await checkOrChargeDmAccess(from, to);
    if (!access.allowed) {
      return res.status(access.code === "INSUFFICIENT_COINS" ? 402 : 403).json({
        success: false,
        code: access.code || "INSUFFICIENT_COINS",
        cost: access.cost || 3,
        action: "dm_unlock",
        wallet: access.wallet || null,
        message: access.message || "Messaging a new non-contact costs 3 coins.",
      });
    }
    let response;
    try {
      response = await saveAndNotifyFormMessage({
        ...req.body,
        from,
        to,
      });
    } catch (saveErr) {
      await refundDmUnlockCharge(from, to, access);
      throw saveErr;
    }
    return res.json({ success: true, message: response, wallet: access.wallet || null });
  } catch (err) {
    console.error("saveFormMessage error:", err);
    return res
      .status(400)
      .json({ success: false, message: err.message || "Failed to save form" });
  }
}

export async function editMessage(req, res) {
  try {
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const actor = normalizeUsername(req.user?.username);
    if (normalizeUsername(msg.from) !== actor) {
      return res
        .status(403)
        .json({ success: false, message: "You can only edit your own messages" });
    }

    if (msg.viewOnce) {
      return res
        .status(403)
        .json({ success: false, message: "View-once photos cannot be edited" });
    }

    if (msg.type === "form") {
      const nextQuestions = sanitizeFormQuestions(req.body?.questions);
      if (!nextQuestions.length) {
        return res.status(400).json({
          success: false,
          message: "Form must contain at least one question",
        });
      }
      const nextTitle =
        typeof req.body?.formTitle === "string" && req.body.formTitle.trim()
          ? req.body.formTitle.trim()
          : msg.formTitle || "Quick Question";
      msg.formTitle = nextTitle;
      msg.questions = nextQuestions;
      msg.text = buildFormSummaryText(nextTitle, nextQuestions, msg.formStatus);
    } else if (msg.type === "image" || msg.type === "gif") {
      const rawText = String(req.body?.text || req.body?.imageUrl || "").trim();
      const rawUrl = rawText.startsWith("image-")
        ? rawText.slice(6).trim()
        : rawText.startsWith("gif-")
          ? rawText.slice(4).trim()
          : rawText;
      if (!rawUrl || (!rawUrl.startsWith("/") && !/^https?:\/\//i.test(rawUrl)) || rawUrl.startsWith("//")) {
        return res
          .status(400)
          .json({ success: false, message: "Valid image URL is required" });
      }
      msg.text = msg.type === "gif" ? rawUrl : `image-${rawUrl}`;
    } else {
      const nextText = String(req.body?.text || "").trim();
      if (!nextText) {
        return res
          .status(400)
          .json({ success: false, message: "Message text cannot be empty" });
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

    const io = getNotifierIo();
    if (io) {
      io.to(getUserRoom(msg.from))
        .to(getUserRoom(msg.to))
        .emit("message-edited", formatted);
    }
    return res.json({ success: true, message: formatted });
  } catch (err) {
    console.error("Edit message error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to edit message" });
  }
}

export async function deleteMessage(req, res) {
  try {
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id);
    if (!msg) {
      return res.status(404).json({ success: false, message: "Message not found" });
    }

    const actor = normalizeUsername(req.user?.username);
    if (normalizeUsername(msg.from) !== actor) {
      return res
        .status(403)
        .json({ success: false, message: "You can only delete your own messages" });
    }

    await Messages.deleteOne({ _id: msg._id });
    const payload = {
      _id: msg._id.toString(),
      from: msg.from,
      to: msg.to,
    };
    const io = getNotifierIo();
    if (io) {
      io.to(getUserRoom(msg.from))
        .to(getUserRoom(msg.to))
        .emit("message-deleted", payload);
    }
    return res.json({ success: true, ...payload });
  } catch (err) {
    console.error("Delete message error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to delete message" });
  }
}

export async function getCallHistory(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json({ calls: [] });
    }
    const username = req.user.username;
    const rawLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, rawLimit))
      : 50;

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
      userDocs.map((u) => [
        String(u.username || "").toLowerCase(),
        u.profileLink || "",
      ]),
    );

    const formattedCalls = calls.map((call) => {
      const isOutgoing =
        normalizeUsername(call.caller).toLowerCase() === normalizedUser;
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

    return res.json({ calls: formattedCalls });
  } catch (err) {
    console.error("Failed to fetch call history:", err);
    return res.status(500).json({ error: "Failed to fetch call history" });
  }
}

export async function acceptCall(req, res) {
  const normalizedRoom = String(req.params.room || "").trim();
  const queryUser = normalizeUsername(req.query.user || "");
  const queryMedia = req.query.mediaType === "video" ? "video" : "audio";
  const currentUsername = normalizeUsername(req.user?.username || "");

  const call = findActiveCall(normalizedRoom);
  let caller = call?.caller || queryUser;
  let mediaType = call?.mediaType || queryMedia;

  if (!caller && normalizedRoom.includes("--")) {
    const parts = normalizedRoom.split("--");
    caller =
      parts.find((p) => p.toLowerCase() !== currentUsername.toLowerCase()) ||
      parts[0] ||
      "";
  }

  const targetAcceptPath = `/chats?user=${encodeURIComponent(caller)}&room=${encodeURIComponent(normalizedRoom)}&mediaType=${encodeURIComponent(mediaType)}&action=accept`;
  if (!req.user) {
    return res.redirect(`/login?next=${encodeURIComponent(targetAcceptPath)}`);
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

  return res.redirect(targetAcceptPath);
}

function escapeHtml(raw = "") {
  return String(raw)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeTimingEqual(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (!strA || !strB || strA.length !== strB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(strA, "utf8"), Buffer.from(strB, "utf8"));
  } catch {
    return false;
  }
}

export async function declineCall(req, res) {
  const normalizedRoom = String(req.params.room || "").trim();
  const tokenParam = String(req.query.t || req.body?.t || "").trim();
  const call = findActiveCall(normalizedRoom);
  const currentUsername = normalizeUsername(req.user?.username || "").toLowerCase();

  const isParticipantBySession = Boolean(
    currentUsername &&
      ((call &&
        (call.caller.toLowerCase() === currentUsername ||
          call.callee.toLowerCase() === currentUsername)) ||
        normalizedRoom.toLowerCase().split("--").includes(currentUsername)),
  );
  const isAuthorizedByToken = Boolean(
    tokenParam &&
      ((call?.actionToken && safeTimingEqual(tokenParam, call.actionToken)) ||
        verifyCallActionToken(tokenParam, normalizedRoom)),
  );

  if (!isParticipantBySession && !isAuthorizedByToken) {
    if (req.headers.accept?.includes("application/json") || req.method === "POST") {
      return res
        .status(403)
        .json({ success: false, error: "Unauthorized call action" });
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

  getTargetTargetsForRoom(normalizedRoom, call?.caller, call?.callee)?.emit(
    "call-declined",
    {
      room: normalizedRoom,
    },
  );

  if (req.headers.accept?.includes("application/json") || req.method === "POST") {
    return res.json({
      success: true,
      status: "declined",
      message: "Call was declined",
      room: normalizedRoom,
    });
  }

  if (req.user) {
    return res.redirect("/chats?callStatus=declined");
  }

  return res.status(200).send(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Call Declined</title></head><body style="background:#070e0e;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:24px;"><div><h2 style="margin:0 0 8px;">Call was declined</h2><p style="color:#9ca3af;margin:0 0 18px;">The caller has been notified.</p><a href="/chats" style="color:#00a884;font-weight:600;">Return to Chats</a></div><script>try{window.close();}catch(e){}</script></body></html>`,
  );
}

export async function messageFromCall(req, res) {
  const normalizedRoom = String(req.params.room || "").trim();
  const tokenParam = String(req.query.t || req.body?.t || "").trim();
  const queryUser = normalizeUsername(req.query.user || req.body?.user || "");
  const replyText = String(req.query.text ?? req.body?.text ?? "").trim().slice(0, 2000);
  const call = findActiveCall(normalizedRoom);
  const currentUsername = normalizeUsername(req.user?.username || "");
  const currentLower = currentUsername.toLowerCase();
  const wantsJson = Boolean(req.headers.accept?.includes("application/json") || req.method === "POST");

  const isParticipantBySession = Boolean(
    currentLower &&
      ((call &&
        (call.caller.toLowerCase() === currentLower ||
          call.callee.toLowerCase() === currentLower)) ||
        normalizedRoom.toLowerCase().split("--").includes(currentLower)),
  );
  const isAuthorizedByToken = Boolean(
    tokenParam &&
      ((call?.actionToken && safeTimingEqual(tokenParam, call.actionToken)) ||
        verifyCallActionToken(tokenParam, normalizedRoom)),
  );

  if (!isParticipantBySession && !isAuthorizedByToken) {
    if (wantsJson) {
      return res
        .status(403)
        .json({ success: false, error: "Unauthorized call message action" });
    }
    return res.redirect("/chats");
  }

  let sender = "";
  let recipient = "";
  if (call) {
    if (currentLower && call.caller.toLowerCase() === currentLower) {
      sender = call.caller;
      recipient = call.callee;
    } else {
      sender = call.callee;
      recipient = call.caller;
    }
  } else {
    try {
      const latest = await CallHistory.findOne({ room: normalizedRoom })
        .sort({ startTime: -1 })
        .lean();
      if (latest) {
        if (currentLower && latest.caller.toLowerCase() === currentLower) {
          sender = latest.caller;
          recipient = latest.receiver;
        } else {
          sender = latest.receiver;
          recipient = latest.caller;
        }
      }
    } catch {
      // Fallback below
    }
    if (!sender || !recipient) {
      const parts = normalizedRoom.split("--").filter(Boolean);
      if (currentUsername && parts.length === 2) {
        sender = currentUsername;
        recipient =
          parts.find((p) => p.toLowerCase() !== currentLower) || queryUser;
      } else if (queryUser) {
        recipient = queryUser;
        sender = currentUsername || parts.find((p) => p.toLowerCase() !== queryUser.toLowerCase()) || "";
      }
    }
  }

  if (!sender || !recipient || sender.toLowerCase() === recipient.toLowerCase()) {
    if (wantsJson) {
      return res.status(400).json({ success: false, error: "Could not resolve call participants" });
    }
    return res.redirect("/chats");
  }

  // If user tapped "Message" without inline text, open their conversation directly
  if (!replyText) {
    if (wantsJson) {
      return res.status(400).json({ success: false, error: "Message text cannot be empty" });
    }
    return res.redirect(`/chats?user=${encodeURIComponent(recipient)}`);
  }

  // Mark the incoming call as declined when sending an inline reply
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
    console.error("Failed to update call history on call reply:", err);
  }
  getTargetTargetsForRoom(normalizedRoom, call?.caller || sender, call?.callee || recipient)?.emit(
    "call-declined",
    { room: normalizedRoom },
  );

  // Persist and deliver the reply message
  let responsePayload = null;
  try {
    const now = new Date();
    const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const saved = await Messages.create({
      from: sender,
      to: recipient,
      text: replyText,
      type: "text",
      time,
    });
    responsePayload = {
      _id: saved._id.toString(),
      userid: saved._id.toString(),
      from: sender,
      to: recipient,
      text: replyText,
      type: "text",
      msgType: "text",
      time,
      createdAt: saved.createdAt,
    };

    const io = getNotifierIo();
    if (io) {
      io.to(getUserRoom(sender)).to(getUserRoom(recipient)).emit("serverReply", responsePayload);
    }

    setImmediate(async () => {
      try {
        const participants = await userModel
          .find(
            { username: { $in: [recipient, sender] } },
            { username: 1, fcmToken: 1, webFcmTokens: 1, profileLink: 1 },
          )
          .lean();
        const receiverDoc = participants.find((u) => u.username === recipient);
        const senderDoc = participants.find((u) => u.username === sender);
        if (io) {
          io.to(getUserRoom(recipient)).emit("message-alert", {
            ...responsePayload,
            senderAvatar: senderDoc?.profileLink || "",
          });
        }
        notifyDirectMessageNotic(sender, recipient, "text", replyText, senderDoc?.profileLink);
      } catch (notifErr) {
        console.warn("[chatsController] call-reply notify error:", notifErr.message);
      }
    });
  } catch (err) {
    console.error("Failed to send message from call notification:", err);
    if (wantsJson) {
      return res.status(500).json({ success: false, error: "Failed to deliver message" });
    }
    return res.redirect(`/chats?user=${encodeURIComponent(recipient)}`);
  }

  if (wantsJson) {
    return res.json({
      success: true,
      status: "sent",
      callStatus: "declined",
      message: "Message sent and call was declined",
      room: normalizedRoom,
      to: recipient,
      reply: responsePayload,
    });
  }

  if (req.user) {
    return res.redirect(`/chats?user=${encodeURIComponent(recipient)}&callStatus=declined`);
  }

  return res.status(200).send(
    `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Message Sent</title></head><body style="background:#070e0e;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;padding:24px;"><div><h2 style="margin:0 0 8px;">Message Sent</h2><p style="color:#9ca3af;margin:0 0 12px;">Call was declined and your reply to ${escapeHtml(recipient)} was sent:</p><p style="background:rgba(255,255,255,0.08);padding:10px 14px;border-radius:10px;max-width:340px;margin:0 auto 18px;word-break:break-word;">${escapeHtml(replyText)}</p><a href="/chats?user=${encodeURIComponent(recipient)}" style="color:#00a884;font-weight:600;">Open Chats</a></div><script>try{window.close();}catch(e){}</script></body></html>`,
  );
}

