import fs from "fs";
import mongoose from "mongoose";
import { UserStatus, followers, interests, userModel } from "../../models/models.js";
import { imagekit } from "../../multer.js";
import {
  getUserPushTokens,
  sendBatchPushNotification,
} from "../pushNotificationService.js";
import { getPublicBaseUrl } from "./chatsController.js";

const VALID_THEMES = new Set([
  "midnight-cyan",
  "plum-crimson",
  "emerald-depths",
  "solar-amber",
  "obsidian-neon",
]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function formatStory(doc, viewerName) {
  const viewers = Array.isArray(doc.viewers) ? doc.viewers : [];
  const viewerLower = String(viewerName || "").trim().toLowerCase();
  const isOwner = String(doc.username || "").trim().toLowerCase() === viewerLower;
  const viewedByMe =
    isOwner || viewers.some((v) => String(v || "").trim().toLowerCase() === viewerLower);

  return {
    id: String(doc._id),
    username: doc.username,
    authorAvatar: doc.authorAvatar || "/mediafiles/defaultProfile.png",
    text: doc.text || "",
    mediaUrl: doc.mediaUrl || "",
    bgTheme: VALID_THEMES.has(doc.bgTheme) ? doc.bgTheme : "midnight-cyan",
    viewCount: viewers.filter((v) => String(v || "").trim().toLowerCase() !== String(doc.username || "").trim().toLowerCase()).length,
    viewers: isOwner ? viewers : [],
    viewedByMe,
    isMine: isOwner,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : new Date().toISOString(),
    expiresAt: doc.expiresAt ? new Date(doc.expiresAt).toISOString() : new Date(Date.now() + 86400000).toISOString(),
  };
}

function sanitizePushMediaUrl(raw = "") {
  const clean = String(raw || "").trim();
  if (!clean || clean.startsWith("data:") || /^javascript:/i.test(clean)) return "";
  return clean;
}

async function notifyFollowersOfNewStatus(doc, author) {
  const authorName = String(author?.username || doc?.username || "").trim();
  if (!authorName) return;

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const authorRx = new RegExp(`^${esc(authorName)}$`, "i");

  const followerRows = await followers
    .find({ to: authorRx }, { _id: 0, from: 1 })
    .limit(1000)
    .lean();

  const seenNames = new Set();
  const followerNames = [];
  for (const row of followerRows) {
    const uname = String(row?.from || "").trim();
    const key = uname.toLowerCase();
    if (!uname || key === authorName.toLowerCase() || seenNames.has(key)) continue;
    seenNames.add(key);
    followerNames.push(uname);
  }
  if (!followerNames.length) return;

  const followerUsers = await userModel
    .find(
      { username: { $in: followerNames } },
      { _id: 0, fcmToken: 1, webFcmTokens: 1 },
    )
    .lean();

  const tokens = [];
  for (const u of followerUsers) {
    tokens.push(...getUserPushTokens(u));
  }
  if (!tokens.length) return;

  const baseUrl = getPublicBaseUrl();
  const redirectPath = `/chats/updates?user=${encodeURIComponent(authorName)}`;
  const redirectUrl = baseUrl ? `${baseUrl}${redirectPath}` : redirectPath;

  const rawSnippet = String(doc?.text || "").trim().replace(/\s+/g, " ");
  const message = rawSnippet
    ? rawSnippet.length > 140
      ? `${rawSnippet.slice(0, 137)}...`
      : rawSnippet
    : "Shared a new photo status — tap to view.";

  const images = [
    ...new Set(
      [
        sanitizePushMediaUrl(doc?.mediaUrl),
        sanitizePushMediaUrl(author?.profileLink || doc?.authorAvatar),
      ].filter(Boolean),
    ),
  ];

  await sendBatchPushNotification({
    type: "msg",
    tokens,
    title: `${authorName} posted a status`,
    message,
    redirectUrl,
    isHeadsUp: true,
    images,
  });
}

export async function getStatuses(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!isDbReady()) {
      return res.json({ success: true, currentUser: me, myStories: [], groups: [] });
    }

    const now = new Date();
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const meRx = new RegExp(`^${esc(me)}$`, "i");

    const [docs, interestDocs] = await Promise.all([
      UserStatus.find({ expiresAt: { $gt: now } })
        .sort({ createdAt: 1 })
        .limit(250)
        .lean(),
      interests
        .find({
          status: "interested",
          $or: [{ from: meRx }, { to: meRx }],
        })
        .select("from to")
        .lean(),
    ]);

    const contactSet = new Set();
    for (const rel of interestDocs) {
      const f = String(rel.from || "").trim();
      const t = String(rel.to || "").trim();
      if (f && f.toLowerCase() !== me.toLowerCase()) contactSet.add(f.toLowerCase());
      if (t && t.toLowerCase() !== me.toLowerCase()) contactSet.add(t.toLowerCase());
    }

    const authorNames = Array.from(new Set(docs.map((d) => String(d.username || "").trim()).filter(Boolean)));
    const userDocs = authorNames.length
      ? await userModel
          .find({ username: { $in: authorNames } })
          .select("username profileLink slogan")
          .lean()
      : [];
    const userMap = new Map(userDocs.map((u) => [String(u.username).toLowerCase(), u]));

    const grouped = new Map();
    for (const doc of docs) {
      const uname = String(doc.username || "").trim();
      if (!uname) continue;
      const key = uname.toLowerCase();
      const userInfo = userMap.get(key);
      const avatar = userInfo?.profileLink || doc.authorAvatar || "/mediafiles/defaultProfile.png";

      if (!grouped.has(key)) {
        grouped.set(key, {
          username: userInfo?.username || uname,
          avatar,
          slogan: userInfo?.slogan || "",
          isMine: key === me.toLowerCase(),
          isContact: contactSet.has(key),
          latestAt: doc.createdAt ? new Date(doc.createdAt).getTime() : 0,
          hasUnviewed: false,
          stories: [],
        });
      }

      const bucket = grouped.get(key);
      const formatted = formatStory({ ...doc, authorAvatar: avatar }, me);
      bucket.stories.push(formatted);
      const ts = doc.createdAt ? new Date(doc.createdAt).getTime() : 0;
      if (ts > bucket.latestAt) bucket.latestAt = ts;
      if (!formatted.viewedByMe) bucket.hasUnviewed = true;
    }

    let myStories = [];
    const peerGroups = [];

    for (const group of grouped.values()) {
      if (group.isMine) {
        myStories = group.stories;
      } else {
        peerGroups.push(group);
      }
    }

    peerGroups.sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      if (a.isContact !== b.isContact) return a.isContact ? -1 : 1;
      return b.latestAt - a.latestAt;
    });

    return res.json({
      success: true,
      currentUser: me,
      myStories,
      groups: peerGroups,
    });
  } catch (err) {
    console.error("getStatuses error:", err);
    return res.status(500).json({ success: false, message: "Failed to load statuses" });
  }
}

export async function createStatus(req, res) {
  let fileStream = null;
  try {
    const me = String(req.user?.username || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!isDbReady()) {
      return res.status(503).json({ success: false, message: "Database temporarily unavailable" });
    }

    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const text = rawText.slice(0, 500);
    const requestedTheme = typeof req.body?.bgTheme === "string" ? req.body.bgTheme.trim() : "";
    const bgTheme = VALID_THEMES.has(requestedTheme) ? requestedTheme : "midnight-cyan";

    let mediaUrl = "";
    if (req.file) {
      fileStream = fs.createReadStream(req.file.path);
      const uploaded = await imagekit.upload({
        file: fileStream,
        fileName: req.file.filename,
        folder: "/chat-statuses",
        useUniqueFileName: true,
      });
      mediaUrl = uploaded?.url || "";
    }

    if (!text && !mediaUrl) {
      return res.status(400).json({
        success: false,
        message: "Please write a status update or choose an image.",
      });
    }

    const author = await userModel.findOne({ username: me }).select("username profileLink").lean();
    const doc = await UserStatus.create({
      username: author?.username || me,
      authorAvatar: author?.profileLink || "/mediafiles/defaultProfile.png",
      text,
      mediaUrl,
      bgTheme,
      viewers: [],
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const createdObj = typeof doc.toObject === "function" ? doc.toObject() : doc;
    setImmediate(() => {
      notifyFollowersOfNewStatus(createdObj, author).catch((notifyErr) => {
        console.warn("[statusesController] notifyFollowersOfNewStatus error:", notifyErr.message);
      });
    });

    return res.status(201).json({
      success: true,
      status: formatStory(doc, me),
    });
  } catch (err) {
    console.error("createStatus error:", err);
    return res.status(500).json({ success: false, message: err.message || "Failed to post status" });
  } finally {
    fileStream?.destroy();
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
}

export async function markStatusViewed(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    const id = String(req.params.id || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid status id" });
    }
    if (!isDbReady()) {
      return res.json({ success: true });
    }

    const doc = await UserStatus.findByIdAndUpdate(
      id,
      { $addToSet: { viewers: me } },
      { new: true },
    ).lean();

    if (!doc) {
      return res.status(404).json({ success: false, message: "Status not found" });
    }

    return res.json({
      success: true,
      viewCount: Array.isArray(doc.viewers)
        ? doc.viewers.filter((v) => String(v || "").toLowerCase() !== String(doc.username || "").toLowerCase()).length
        : 0,
    });
  } catch (err) {
    console.error("markStatusViewed error:", err);
    return res.status(500).json({ success: false, message: "Failed to mark status viewed" });
  }
}

export async function deleteStatus(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    const id = String(req.params.id || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, message: "Invalid status id" });
    }
    if (!isDbReady()) {
      return res.status(503).json({ success: false, message: "Database temporarily unavailable" });
    }

    const doc = await UserStatus.findById(id);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Status not found" });
    }
    if (String(doc.username || "").trim().toLowerCase() !== me.toLowerCase()) {
      return res.status(403).json({ success: false, message: "You can only delete your own status" });
    }

    await UserStatus.deleteOne({ _id: id });
    return res.json({ success: true, deletedId: id });
  } catch (err) {
    console.error("deleteStatus error:", err);
    return res.status(500).json({ success: false, message: "Failed to delete status" });
  }
}
