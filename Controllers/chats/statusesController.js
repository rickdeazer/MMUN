import fs from "fs";
import mongoose from "mongoose";
import { Group, Messages, UserStatus, followers, interests, userModel } from "../../models/models.js";
import { imagekit } from "../../multer.js";
import { isR2Configured, uploadToR2 } from "../r2Storage.js";
import { dispatchNotic } from "../noticspagecontroller.js";
import { isMessageParticipant, isSafeMediaUrl } from "./chatMediaUtils.js";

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

function isUserGroupAdmin(group, userIdStr) {
  if (!group || !userIdStr) return false;
  const ownerStr = group.admin?._id
    ? group.admin._id.toString()
    : group.admin?.toString?.() || "";
  if (ownerStr && ownerStr === userIdStr) return true;
  if (Array.isArray(group.admins)) {
    return group.admins.some((a) => {
      const id = a?._id ? a._id.toString() : a?.toString?.() || "";
      return id === userIdStr;
    });
  }
  return false;
}

function formatStory(doc, viewerName, options = {}) {
  const viewers = Array.isArray(doc.viewers) ? doc.viewers : [];
  const viewerLower = String(viewerName || "").trim().toLowerCase();
  const isGroupStatus = doc.targetType === "group" && Boolean(doc.groupId);
  const postedBy = String(doc.postedBy || doc.username || "").trim();
  const isAuthor = postedBy.toLowerCase() === viewerLower || String(doc.username || "").trim().toLowerCase() === viewerLower;
  const canManage = isGroupStatus ? Boolean(options.isGroupAdmin || isAuthor) : isAuthor;
  const viewedByMe =
    isAuthor || viewers.some((v) => String(v || "").trim().toLowerCase() === viewerLower);

  return {
    id: String(doc._id),
    username: isGroupStatus ? (options.groupName || doc.groupName || "Group") : doc.username,
    postedBy,
    targetType: isGroupStatus ? "group" : "user",
    groupId: isGroupStatus ? String(doc.groupId) : null,
    groupName: isGroupStatus ? (options.groupName || doc.groupName || "Group") : "",
    authorAvatar: doc.authorAvatar || "/Assets/media/defaultProfile.png",
    text: doc.text || "",
    mediaUrl: doc.mediaUrl || "",
    bgTheme: VALID_THEMES.has(doc.bgTheme) ? doc.bgTheme : "midnight-cyan",
    viewCount: viewers.filter((v) => {
      const vl = String(v || "").trim().toLowerCase();
      return vl && vl !== postedBy.toLowerCase();
    }).length,
    viewers: canManage ? viewers : [],
    viewedByMe,
    isMine: isGroupStatus ? canManage : isAuthor,
    canDelete: canManage,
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

  const redirectPath = `/chats/updates?user=${encodeURIComponent(authorName)}`;
  const rawSnippet = String(doc?.text || "").trim().replace(/\s+/g, " ");
  const message = rawSnippet
    ? rawSnippet.length > 140
      ? `${rawSnippet.slice(0, 137)}...`
      : rawSnippet
    : "Shared a new photo status — tap to view.";

  await dispatchNotic({
    recipients: followerNames,
    group: "social",
    channel: "posts",
    catchyTag: "STATUS:",
    kindLabel: "New Status",
    actor: authorName,
    actorAvatar: sanitizePushMediaUrl(author?.profileLink || doc?.authorAvatar) || "/Assets/media/defaultProfile.png",
    headline: "posted a new status",
    body: message,
    mediaImage: sanitizePushMediaUrl(doc?.mediaUrl),
    targetType: "status",
    targetId: String(doc?._id || authorName),
    targetUrl: redirectPath,
    buttons: [{ action: "open", label: "View Status", style: "is-primary" }],
    pushTitle: `${authorName} posted a status`,
    pushBody: message,
    isHeadsUp: true,
    dedupeKey: doc?._id ? `status:${doc._id}` : null,
  });
}

async function notifyGroupMembersOfNewStatus(doc, group, author) {
  const actorName = String(author?.username || doc?.postedBy || "").trim();
  const groupIdStr = String(group?._id || doc?.groupId || "").trim();
  const groupName = String(group?.name || doc?.groupName || "Group").trim();
  if (!groupIdStr || !Array.isArray(group?.members)) return;

  const otherMemberIds = group.members.filter(
    (id) => id && id.toString() !== author?._id?.toString(),
  );
  if (!otherMemberIds.length) return;

  const members = await userModel
    .find({ _id: { $in: otherMemberIds } }, { _id: 0, username: 1 })
    .limit(500)
    .lean();
  const recipientNames = members
    .map((m) => String(m?.username || "").trim())
    .filter((n) => n && n.toLowerCase() !== actorName.toLowerCase());
  if (!recipientNames.length) return;

  const rawSnippet = String(doc?.text || "").trim().replace(/\s+/g, " ");
  const message = rawSnippet
    ? rawSnippet.length > 140
      ? `${rawSnippet.slice(0, 137)}...`
      : rawSnippet
    : "Shared a new group photo status — tap to view.";

  await dispatchNotic({
    recipients: recipientNames,
    group: "social",
    channel: "messages",
    catchyTag: "GROUP STATUS:",
    kindLabel: "Group Status",
    actor: actorName,
    actorAvatar: sanitizePushMediaUrl(group?.icon || author?.profileLink) || "/Assets/groupChats.jpg",
    headline: `posted a status for ${groupName}`,
    body: message,
    mediaImage: sanitizePushMediaUrl(doc?.mediaUrl || group?.icon),
    targetType: "group",
    targetId: groupIdStr,
    targetUrl: `/chats/updates?group=${encodeURIComponent(groupIdStr)}`,
    buttons: [{ action: "open", label: "View Status", style: "is-primary" }],
    pushTitle: `${groupName} status`,
    pushBody: `${actorName}: ${message}`,
    isHeadsUp: true,
    dedupeKey: doc?._id ? `group-status:${doc._id}` : null,
  });
}

export async function getStatuses(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, message: "Authentication required" });
    }
    if (!isDbReady()) {
      return res.json({ success: true, currentUser: me, myStories: [], groups: [], groupStatuses: [] });
    }

    const now = new Date();
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const meRx = new RegExp(`^${esc(me)}$`, "i");

    const meUser = await userModel.findOne({ username: meRx }, { _id: 1 }).lean();
    const myUserIdStr = meUser?._id ? meUser._id.toString() : "";

    const [docs, interestDocs, memberGroups] = await Promise.all([
      UserStatus.find({ expiresAt: { $gt: now } })
        .sort({ createdAt: 1 })
        .limit(400)
        .lean(),
      interests
        .find({
          status: "interested",
          $or: [{ from: meRx }, { to: meRx }],
        })
        .select("from to")
        .lean(),
      meUser?._id
        ? Group.find({ members: meUser._id })
            .select("_id name icon admin admins")
            .lean()
        : Promise.resolve([]),
    ]);

    const memberGroupMap = new Map(
      (Array.isArray(memberGroups) ? memberGroups : []).map((g) => [String(g._id), g]),
    );

    const contactSet = new Set();
    for (const rel of interestDocs) {
      const f = String(rel.from || "").trim();
      const t = String(rel.to || "").trim();
      if (f && f.toLowerCase() !== me.toLowerCase()) contactSet.add(f.toLowerCase());
      if (t && t.toLowerCase() !== me.toLowerCase()) contactSet.add(t.toLowerCase());
    }

    const userStatusDocs = docs.filter((d) => d.targetType !== "group");
    const groupStatusDocs = docs.filter((d) => d.targetType === "group" && d.groupId);

    const authorNames = Array.from(
      new Set(userStatusDocs.map((d) => String(d.username || "").trim()).filter(Boolean)),
    );
    const authorRegexes = authorNames.map((n) => new RegExp(`^${esc(n)}$`, "i"));
    const userDocs = authorRegexes.length
      ? await userModel
          .find({ username: { $in: authorRegexes } })
          .select("username profileLink slogan")
          .lean()
      : [];
    const userMap = new Map(userDocs.map((u) => [String(u.username).toLowerCase(), u]));

    const grouped = new Map();
    for (const doc of userStatusDocs) {
      const uname = String(doc.username || "").trim();
      if (!uname) continue;
      const key = uname.toLowerCase();
      const userInfo = userMap.get(key);
      const avatar = userInfo?.profileLink || doc.authorAvatar || "/Assets/media/defaultProfile.png";

      if (!grouped.has(key)) {
        grouped.set(key, {
          username: userInfo?.username || uname,
          targetType: "user",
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

    // Build group status buckets for groups the user belongs to
    const groupedByGroupId = new Map();
    for (const doc of groupStatusDocs) {
      const gId = String(doc.groupId || "").trim();
      const groupDoc = memberGroupMap.get(gId);
      if (!groupDoc) continue; // Only expose group statuses to members
      const isAdmin = isUserGroupAdmin(groupDoc, myUserIdStr);
      const avatar = groupDoc.icon || doc.authorAvatar || "/Assets/groupChats.jpg";

      if (!groupedByGroupId.has(gId)) {
        groupedByGroupId.set(gId, {
          groupId: gId,
          targetType: "group",
          username: groupDoc.name || doc.groupName || "Group",
          groupName: groupDoc.name || doc.groupName || "Group",
          avatar,
          slogan: "Group status",
          isAdmin,
          isMine: isAdmin,
          latestAt: doc.createdAt ? new Date(doc.createdAt).getTime() : 0,
          hasUnviewed: false,
          stories: [],
        });
      }

      const bucket = groupedByGroupId.get(gId);
      const formatted = formatStory(
        { ...doc, authorAvatar: avatar },
        me,
        { isGroupAdmin: isAdmin, groupName: groupDoc.name || doc.groupName || "Group" },
      );
      bucket.stories.push(formatted);
      const ts = doc.createdAt ? new Date(doc.createdAt).getTime() : 0;
      if (ts > bucket.latestAt) bucket.latestAt = ts;
      if (!formatted.viewedByMe) bucket.hasUnviewed = true;
    }

    const groupStatuses = Array.from(groupedByGroupId.values()).sort((a, b) => {
      if (a.hasUnviewed !== b.hasUnviewed) return a.hasUnviewed ? -1 : 1;
      return b.latestAt - a.latestAt;
    });

    return res.json({
      success: true,
      currentUser: me,
      myStories,
      groups: peerGroups,
      groupStatuses,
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
    const requestedGroupId = typeof req.body?.groupId === "string" ? req.body.groupId.trim() : "";

    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const author = await userModel
      .findOne({ username: new RegExp(`^${esc(me)}$`, "i") })
      .select("_id username profileLink")
      .lean();
    if (!author) {
      return res.status(401).json({ success: false, message: "User not found" });
    }

    let targetGroup = null;
    if (requestedGroupId) {
      if (!mongoose.isValidObjectId(requestedGroupId)) {
        return res.status(400).json({ success: false, message: "Invalid group ID" });
      }
      targetGroup = await Group.findById(requestedGroupId)
        .select("_id name icon admin admins members")
        .lean();
      if (!targetGroup) {
        return res.status(404).json({ success: false, message: "Group not found" });
      }
      if (!isUserGroupAdmin(targetGroup, author._id.toString())) {
        return res.status(403).json({
          success: false,
          message: "Only group admins can post a status for this group.",
        });
      }
    }

    let mediaUrl = "";
    if (req.file) {
      const folder = targetGroup ? "/group-statuses" : "/chat-statuses";
      if (isR2Configured()) {
        const uploaded = await uploadToR2({
          file: req.file.path,
          fileName: req.file.filename,
          folder,
          useUniqueFileName: true,
          contentType: req.file.mimetype || "",
        });
        mediaUrl = uploaded?.url || "";
      } else {
        fileStream = fs.createReadStream(req.file.path);
        const uploaded = await imagekit.upload({
          file: fileStream,
          fileName: req.file.filename,
          folder,
          useUniqueFileName: true,
        });
        mediaUrl = uploaded?.url || "";
      }
    } else if (typeof req.body?.mediaUrl === "string" && req.body.mediaUrl.trim()) {
      const sourceMessageId = String(req.body?.sourceMessageId || "").trim();
      if (sourceMessageId && mongoose.isValidObjectId(sourceMessageId)) {
        const srcMsg = await Messages.findById(sourceMessageId).lean();
        if (!srcMsg || !isMessageParticipant(srcMsg, me)) {
          return res.status(403).json({ success: false, message: "You do not have access to this image." });
        }
        if (srcMsg.viewOnce) {
          return res.status(403).json({ success: false, message: "View-once photos cannot be shared to a drop." });
        }
      }
      const candidate = req.body.mediaUrl.trim();
      if (!isSafeMediaUrl(candidate)) {
        return res.status(400).json({ success: false, message: "Invalid image URL for drop." });
      }
      mediaUrl = candidate;
    }

    if (!text && !mediaUrl) {
      return res.status(400).json({
        success: false,
        message: "Please write a status update or choose an image.",
      });
    }

    const doc = await UserStatus.create({
      username: author.username || me,
      postedBy: author.username || me,
      authorAvatar: targetGroup
        ? targetGroup.icon || "/Assets/groupChats.jpg"
        : author.profileLink || "/Assets/media/defaultProfile.png",
      targetType: targetGroup ? "group" : "user",
      groupId: targetGroup ? targetGroup._id : null,
      groupName: targetGroup ? targetGroup.name : "",
      text,
      mediaUrl,
      bgTheme,
      viewers: [],
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    });

    const createdObj = typeof doc.toObject === "function" ? doc.toObject() : doc;
    if (targetGroup) {
      const io = req.app?.get("io");
      if (io) {
        io.to(targetGroup._id.toString()).emit("group:status-updated", {
          groupId: targetGroup._id.toString(),
          groupName: targetGroup.name,
          postedBy: author.username,
        });
      }
      setImmediate(() => {
        notifyGroupMembersOfNewStatus(createdObj, targetGroup, author).catch((notifyErr) => {
          console.warn("[statusesController] notifyGroupMembersOfNewStatus error:", notifyErr.message);
        });
      });
    } else {
      setImmediate(() => {
        notifyFollowersOfNewStatus(createdObj, author).catch((notifyErr) => {
          console.warn("[statusesController] notifyFollowersOfNewStatus error:", notifyErr.message);
        });
      });
    }

    return res.status(201).json({
      success: true,
      status: formatStory(
        doc,
        me,
        targetGroup ? { isGroupAdmin: true, groupName: targetGroup.name } : {},
      ),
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

    const authorKey = String(doc.postedBy || doc.username || "").trim().toLowerCase();
    return res.json({
      success: true,
      viewCount: Array.isArray(doc.viewers)
        ? doc.viewers.filter((v) => String(v || "").trim().toLowerCase() !== authorKey).length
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

    let allowed = String(doc.username || "").trim().toLowerCase() === me.toLowerCase();
    if (!allowed && doc.targetType === "group" && doc.groupId) {
      const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const [meUser, targetGroup] = await Promise.all([
        userModel.findOne({ username: new RegExp(`^${esc(me)}$`, "i") }, { _id: 1 }).lean(),
        Group.findById(doc.groupId).select("admin admins").lean(),
      ]);
      if (meUser?._id && targetGroup && isUserGroupAdmin(targetGroup, meUser._id.toString())) {
        allowed = true;
      }
    }

    if (!allowed) {
      return res.status(403).json({ success: false, message: "You do not have permission to delete this status" });
    }

    await UserStatus.deleteOne({ _id: id });
    return res.json({ success: true, deletedId: id });
  } catch (err) {
    console.error("deleteStatus error:", err);
    return res.status(500).json({ success: false, message: "Failed to delete status" });
  }
}
