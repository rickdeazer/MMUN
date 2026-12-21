import mongoose from "mongoose";
import fs from "fs";
import { Group, UserStatus, groupMessages, interests, userModel } from "../../models/models.js";
import { imagekit } from "../../multer.js";
import { dispatchNotic } from "../noticspagecontroller.js";

export const GROUP_THEME_PRESETS = [
  { id: "midnight-aurora", label: "Midnight Aurora", accent: "#0cc6de" },
  { id: "obsidian-emerald", label: "Obsidian Emerald", accent: "#25d366" },
  { id: "velvet-crimson", label: "Velvet Crimson", accent: "#f43f5e" },
  { id: "cosmic-cyan", label: "Cosmic Violet", accent: "#a855f7" },
  { id: "amber-dusk", label: "Amber Dusk", accent: "#f59e0b" },
];

export const GROUP_WALLPAPERS = [
  { id: "botanical", label: "Classic Berries", url: "/Assets/media/berries-8577873_1920.jpg" },
  { id: "aurora-dunes", label: "Aurora Night", url: "/Assets/groupChats.jpg" },
  { id: "deep-wave", label: "Deep Current", url: "/Assets/groupChats1.jpg" },
  { id: "campus-mist", label: "Campus Dusk", url: "/Assets/groupChats2.jpg" },
  { id: "geometric", label: "Geo Pattern", url: "/Assets/media/pattern-9225925_1920.jpg" },
  { id: "autumn", label: "Autumn Ember", url: "/Assets/media/autumn-7517221_1920.jpg" },
  { id: "sunset", label: "Horizon Glow", url: "/Assets/media/sunset-166637_1920.jpg" },
  { id: "none", label: "Clean Color", url: "none" },
];

const VALID_THEME_IDS = new Set(GROUP_THEME_PRESETS.map((t) => t.id));
const VALID_BUBBLE_STYLES = new Set(["asymmetric", "sleek", "glass"]);
const VALID_ACCENT_REGEX = /^#[0-9a-fA-F]{6}$/;

function sanitizeWallpaperUrl(raw) {
  const val = String(raw || "").trim();
  if (!val || val === "none") return "none";
  if (val.startsWith("/Assets/") || val.startsWith("/mediafiles/") || val.startsWith("/uploads/")) return val;
  if (/^https?:\/\/[^\s<>"']+$/i.test(val)) return val;
  return "/Assets/media/berries-8577873_1920.jpg";
}

function getGroupAuthContext(group, userId) {
  const userIdStr = userId.toString();
  const ownerIdStr = group.admin?._id
    ? group.admin._id.toString()
    : group.admin?.toString?.() || "";
  const adminSet = new Set(
    [
      ownerIdStr,
      ...(Array.isArray(group.admins) ? group.admins : []).map((a) =>
        a?._id ? a._id.toString() : a?.toString?.() || "",
      ),
    ].filter(Boolean),
  );
  const memberSet = new Set(
    (Array.isArray(group.members) ? group.members : []).map((m) =>
      m?._id ? m._id.toString() : m?.toString?.() || "",
    ),
  );
  const isBanned = (Array.isArray(group.bannedMembers) ? group.bannedMembers : []).some(
    (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) === userIdStr,
  );

  return {
    userIdStr,
    ownerIdStr,
    adminSet,
    memberSet,
    isOwner: userIdStr === ownerIdStr,
    isAdmin: adminSet.has(userIdStr),
    isMember: memberSet.has(userIdStr),
    isBanned,
  };
}

function normalizeSettings(raw = {}) {
  return {
    onlyAdminsCanMessage: Boolean(raw?.onlyAdminsCanMessage),
    onlyAdminsCanEditInfo:
      raw?.onlyAdminsCanEditInfo === undefined ? true : Boolean(raw.onlyAdminsCanEditInfo),
    allowMemberInvites:
      raw?.allowMemberInvites === undefined ? true : Boolean(raw.allowMemberInvites),
  };
}

function normalizeUiTheme(raw = {}) {
  const mode = raw?.mode === "light" ? "light" : "dark";
  const preset = VALID_THEME_IDS.has(raw?.preset) ? raw.preset : "midnight-aurora";
  const opacityNum = Number(raw?.wallpaperOpacity);
  const wallpaperOpacity = Number.isFinite(opacityNum)
    ? Math.min(0.85, Math.max(0.05, opacityNum))
    : 0.35;
  const bubbleStyle = VALID_BUBBLE_STYLES.has(raw?.bubbleStyle)
    ? raw.bubbleStyle
    : "asymmetric";
  const accentColor = VALID_ACCENT_REGEX.test(String(raw?.accentColor || ""))
    ? String(raw.accentColor)
    : GROUP_THEME_PRESETS.find((p) => p.id === preset)?.accent || "#0cc6de";

  return {
    mode,
    preset,
    wallpaper: sanitizeWallpaperUrl(raw?.wallpaper || "/Assets/media/berries-8577873_1920.jpg"),
    wallpaperOpacity,
    bubbleStyle,
    accentColor,
  };
}

async function buildFormattedGroupPayload(group, currentUserId, currentUsername = "") {
  const memberIds = Array.isArray(group.members)
    ? group.members.map((m) => (m?._id ? m._id : m)).filter(Boolean)
    : [];
  const [memberDocs, viewerDoc] = await Promise.all([
    memberIds.length
      ? userModel
          .find({ _id: { $in: memberIds } })
          .select("username profileLink slogan lastSeen")
          .lean()
      : Promise.resolve([]),
    currentUsername
      ? Promise.resolve({ username: currentUsername })
      : userModel.findById(currentUserId).select("username").lean(),
  ]);

  const viewerName = String(viewerDoc?.username || "").trim();
  const viewerLower = viewerName.toLowerCase();
  const escRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const peerNames = memberDocs
    .map((m) => String(m?.username || "").trim())
    .filter((n) => n && n.toLowerCase() !== viewerLower);

  const [interestRows, memberStatusRows, groupStatusRows] = await Promise.all([
    viewerName && peerNames.length
      ? interests
          .find({
            status: "interested",
            $or: [
              {
                from: new RegExp(`^${escRx(viewerName)}$`, "i"),
                to: { $in: peerNames.map((n) => new RegExp(`^${escRx(n)}$`, "i")) },
              },
              {
                to: new RegExp(`^${escRx(viewerName)}$`, "i"),
                from: { $in: peerNames.map((n) => new RegExp(`^${escRx(n)}$`, "i")) },
              },
            ],
          })
          .select("from to")
          .lean()
      : Promise.resolve([]),
    peerNames.length
      ? UserStatus.find(
          {
            expiresAt: { $gt: new Date() },
            targetType: { $ne: "group" },
            username: { $in: peerNames.map((n) => new RegExp(`^${escRx(n)}$`, "i")) },
          },
          { username: 1, viewers: 1 },
        ).lean()
      : Promise.resolve([]),
    UserStatus.find(
      {
        expiresAt: { $gt: new Date() },
        targetType: "group",
        groupId: group._id,
      },
      { _id: 1, viewers: 1 },
    ).lean(),
  ]);

  const interestedSet = new Set();
  for (const rel of interestRows) {
    const f = String(rel?.from || "").trim().toLowerCase();
    const t = String(rel?.to || "").trim().toLowerCase();
    if (f && f !== viewerLower) interestedSet.add(f);
    if (t && t !== viewerLower) interestedSet.add(t);
  }

  const memberStatusMap = new Map();
  for (const st of memberStatusRows) {
    const key = String(st?.username || "").trim().toLowerCase();
    if (!key) continue;
    const viewed = (Array.isArray(st?.viewers) ? st.viewers : []).some(
      (v) => String(v || "").trim().toLowerCase() === viewerLower,
    );
    const prev = memberStatusMap.get(key) || { hasActive: false, hasUnviewed: false };
    prev.hasActive = true;
    if (!viewed) prev.hasUnviewed = true;
    memberStatusMap.set(key, prev);
  }

  const activeGroupStatusCount = groupStatusRows.length;
  const hasUnviewedGroupStatus = groupStatusRows.some((st) => {
    const viewers = Array.isArray(st?.viewers) ? st.viewers : [];
    return !viewers.some((v) => String(v || "").trim().toLowerCase() === viewerLower);
  });

  const auth = getGroupAuthContext(group, currentUserId);
  const roleWeight = { owner: 0, admin: 1, member: 2 };

  const formattedMembers = memberDocs
    .map((m) => {
      const idStr = m._id.toString();
      const unameLower = String(m.username || "").trim().toLowerCase();
      const stInfo = memberStatusMap.get(unameLower);
      const role =
        idStr === auth.ownerIdStr ? "owner" : auth.adminSet.has(idStr) ? "admin" : "member";
      return {
        _id: idStr,
        username: m.username,
        profileLink: m.profileLink || "/Assets/media/defaultProfile.png",
        slogan: m.slogan || "",
        lastSeen: m.lastSeen || null,
        role,
        isInterested: unameLower !== viewerLower && interestedSet.has(unameLower),
        hasActiveStatus: Boolean(stInfo?.hasActive),
        hasUnviewedStatus: Boolean(stInfo?.hasUnviewed),
      };
    })
    .sort((a, b) => {
      const rw = roleWeight[a.role] - roleWeight[b.role];
      if (rw !== 0) return rw;
      return a.username.localeCompare(b.username);
    });

  const ownerDoc = formattedMembers.find((m) => m.role === "owner");

  return {
    _id: group._id.toString(),
    name: group.name,
    icon: group.icon || "",
    description: group.description || "",
    ownerId: auth.ownerIdStr,
    ownerUsername: ownerDoc?.username || group.admin?.username || "Admin",
    isOwner: auth.isOwner,
    isAdmin: auth.isAdmin,
    isMember: auth.isMember,
    hasActiveStatus: activeGroupStatusCount > 0,
    hasUnviewedStatus: activeGroupStatusCount > 0 && hasUnviewedGroupStatus,
    activeStatusCount: activeGroupStatusCount,
    membersCount: formattedMembers.length,
    members: formattedMembers,
    bannedMembers: auth.isAdmin
      ? (group.bannedMembers || []).map((b) => ({
          userId: b.user?.toString?.() || "",
          username: b.username,
          reason: b.reason || "",
          bannedBy: b.bannedBy || "",
          bannedAt: b.bannedAt,
        }))
      : [],
    settings: normalizeSettings(group.settings),
    uiTheme: normalizeUiTheme(group.uiTheme),
    pinnedMessage: group.pinnedMessageId
      ? {
          id: group.pinnedMessageId.toString(),
          preview: group.pinnedMessagePreview || "",
          pinnedBy: group.pinnedMessageBy || "",
        }
      : null,
  };
}

async function emitSystemGroupMessage(req, groupId, actorUser, text) {
  const io = req.app?.get("io");
  const saved = await groupMessages.create({
    groupId,
    from: actorUser._id,
    username: actorUser.username,
    senderAvatar: actorUser.profileLink || "/Assets/media/defaultProfile.png",
    text,
    type: "system",
    time: new Date(),
  });
  if (io) {
    io.to(groupId.toString()).emit("group-message", {
      _id: saved._id.toString(),
      groupId: groupId.toString(),
      from: actorUser._id.toString(),
      username: actorUser.username,
      senderAvatar: saved.senderAvatar,
      text: saved.text,
      type: "system",
      time: saved.time.toISOString(),
      reactions: [],
      readBy: [],
      replyCount: 0,
    });
  }
  return saved;
}

async function emitGroupUpdated(req, group) {
  const io = req.app?.get("io");
  if (!io) return;
  io.to(group._id.toString()).emit("group:updated", {
    groupId: group._id.toString(),
    name: group.name,
    icon: group.icon || "",
    description: group.description || "",
    settings: normalizeSettings(group.settings),
    uiTheme: normalizeUiTheme(group.uiTheme),
    pinnedMessage: group.pinnedMessageId
      ? {
          id: group.pinnedMessageId.toString(),
          preview: group.pinnedMessagePreview || "",
          pinnedBy: group.pinnedMessageBy || "",
        }
      : null,
  });
}

function notifyGroupEvent({
  recipients,
  group,
  actor,
  catchyTag = "GROUP:",
  kindLabel = "Group Update",
  kindMod = "",
  headline,
  body = "",
  pushTitle = "",
  pushBody = "",
  isHeadsUp = false,
  dedupeKey = null,
}) {
  if (!group || !recipients || (Array.isArray(recipients) && !recipients.length)) return;
  const actorName = actor?.username || "MMUN";
  const groupName = group.name || "Group Chat";
  const groupIdStr = String(group._id);
  dispatchNotic({
    recipients,
    group: "social",
    channel: "messages",
    catchyTag,
    kindLabel,
    kindMod,
    actor: actorName,
    actorAvatar: actor?.profileLink || group.icon || "/Assets/media/defaultProfile.png",
    headline,
    body,
    mediaImage: group.icon || "",
    targetType: "group",
    targetId: groupIdStr,
    targetUrl: `/groupChats/${groupIdStr}`,
    buttons: [{ action: "open", label: "Open Group", style: "is-primary" }],
    pushTitle: pushTitle || `${groupName}`,
    pushBody: pushBody || `${actorName} ${headline}`,
    isHeadsUp,
    dedupeKey,
  }).catch((err) => {
    console.warn("[groupsController] dispatchNotic warning:", err.message);
  });
}

export async function getMyGroups(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.json([]);
    }
    const viewerUsername = String(req.user?.username || "").trim();
    const viewerLower = viewerUsername.toLowerCase();
    const user = await userModel
      .findOne({ username: viewerUsername }, { _id: 1 })
      .lean();
    if (!user) return res.json([]);
    const userId = user._id;

    const groups = await Group.find({ members: userId })
      .populate("admin", "username")
      .sort({ createdAt: -1 })
      .lean();

    if (!groups.length) return res.json([]);

    const groupIds = groups.map((g) => g._id);

    const [lastMsgStats, activeStatuses] = await Promise.all([
      groupMessages.aggregate([
        { $match: { groupId: { $in: groupIds } } },
        { $sort: { time: -1, _id: -1 } },
        {
          $group: {
            _id: "$groupId",
            lastMessageId: { $first: "$_id" },
            lastMessage: { $first: "$text" },
            lastMessageType: { $first: "$type" },
            lastMessageFrom: { $first: "$username" },
            lastMessageDeleted: { $first: "$deletedForEveryone" },
            lastMessageAt: { $first: "$time" },
            unreadCount: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      { $ne: ["$type", "system"] },
                      { $ne: ["$deletedForEveryone", true] },
                      { $ne: [{ $toLower: { $ifNull: ["$username", ""] } }, viewerLower] },
                      {
                        $not: {
                          $in: [
                            viewerLower,
                            {
                              $map: {
                                input: { $ifNull: ["$readBy", []] },
                                as: "r",
                                in: { $toLower: { $ifNull: ["$$r", ""] } },
                              },
                            },
                          ],
                        },
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      UserStatus.find(
        {
          expiresAt: { $gt: new Date() },
          targetType: "group",
          groupId: { $in: groupIds },
        },
        { groupId: 1, viewers: 1 },
      ).lean(),
    ]);

    const msgMap = new Map(lastMsgStats.map((row) => [String(row._id), row]));
    const statusMap = new Map();
    for (const s of activeStatuses) {
      const gId = String(s.groupId || "");
      if (!gId) continue;
      const viewers = Array.isArray(s.viewers) ? s.viewers : [];
      const viewed = viewers.some((v) => String(v || "").trim().toLowerCase() === viewerLower);
      const cur = statusMap.get(gId) || { count: 0, hasUnviewed: false };
      cur.count += 1;
      if (!viewed) cur.hasUnviewed = true;
      statusMap.set(gId, cur);
    }

    const formatted = groups
      .map((g) => {
        const gId = g._id.toString();
        const auth = getGroupAuthContext(g, userId);
        const mInfo = msgMap.get(gId);
        const stInfo = statusMap.get(gId);

        let preview = "";
        if (mInfo) {
          if (mInfo.lastMessageDeleted) preview = "Message deleted";
          else if (mInfo.lastMessageType === "image") preview = "📷 Photo";
          else if (mInfo.lastMessageType === "form") preview = "📋 Form";
          else preview = String(mInfo.lastMessage || "").trim().slice(0, 120);
        }

        const lastAt = mInfo?.lastMessageAt || g.createdAt || new Date();

        return {
          _id: gId,
          name: g.name,
          icon: g.icon,
          description: g.description || "",
          admin: g.admin?.username || "Unknown",
          membersCount: Array.isArray(g.members) ? g.members.length : 0,
          isAdmin: auth.isAdmin,
          isOwner: auth.isOwner,
          lastMessage: preview,
          lastMessageType: mInfo?.lastMessageType || "",
          lastMessageFrom: mInfo?.lastMessageFrom || "",
          lastMessageId: mInfo?.lastMessageId ? String(mInfo.lastMessageId) : "",
          lastMessageAt: lastAt ? new Date(lastAt).toISOString() : "",
          unreadCount: Number(mInfo?.unreadCount || 0),
          hasActiveStatus: Boolean(stInfo && stInfo.count > 0),
          hasUnviewedStatus: Boolean(stInfo && stInfo.hasUnviewed),
          activeStatusCount: stInfo ? stInfo.count : 0,
        };
      })
      .sort((a, b) => new Date(b.lastMessageAt || 0).getTime() - new Date(a.lastMessageAt || 0).getTime());

    return res.json(formatted);
  } catch (err) {
    console.error("[MY GROUPS ERROR]", err.message);
    return res.status(500).json({ error: "Failed to fetch your groups" });
  }
}

export async function getGroupDetails(req, res) {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }
    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1 }).lean(),
      Group.findById(groupId).populate("admin", "username"),
    ]);
    if (!actor) return res.status(401).json({ success: false, error: "User not found" });
    if (!group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    if (auth.isBanned) {
      return res.status(403).json({ success: false, error: "You are banned from this group" });
    }
    if (!auth.isMember) {
      return res.status(403).json({ success: false, error: "You are not a member of this group" });
    }

    const payload = await buildFormattedGroupPayload(group, actor._id, req.user.username);
    return res.json({ success: true, group: payload });
  } catch (err) {
    console.error("[GET GROUP DETAILS ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to load group details" });
  }
}

export async function searchUsersToAdd(req, res) {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, users: [] });
    }
    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1 }).lean(),
      Group.findById(groupId).lean(),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, users: [] });

    const auth = getGroupAuthContext(group, actor._id);
    if (!auth.isMember) return res.status(403).json({ success: false, users: [] });

    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const bannedIds = (group.bannedMembers || []).map((b) => b.user).filter(Boolean);
    const excludeIds = [...(group.members || []), ...bannedIds];

    const filter = { _id: { $nin: excludeIds } };
    if (q) {
      filter.username = { $regex: esc(q), $options: "i" };
    }

    const users = await userModel
      .find(filter)
      .select("username profileLink slogan")
      .sort({ lastSeen: -1 })
      .limit(18)
      .lean();

    return res.json({
      success: true,
      users: users.map((u) => ({
        _id: u._id.toString(),
        username: u.username,
        profileLink: u.profileLink || "/Assets/media/defaultProfile.png",
        slogan: u.slogan || "",
      })),
    });
  } catch (err) {
    console.error("[SEARCH USERS FOR GROUP ERROR]", err);
    return res.status(500).json({ success: false, users: [] });
  }
}

export async function addGroupMember(req, res) {
  const username =
    typeof req.body?.username === "string" ? req.body.username.trim() : "";
  const { groupId } = req.params;

  if (!username) {
    return res.status(400).json({ error: "Username is required" });
  }
  if (!mongoose.isValidObjectId(groupId)) {
    return res.status(400).json({ error: "Invalid group ID" });
  }

  try {
    const [actor, userToAdd, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      userModel.findOne({ username }, { _id: 1, username: 1, profileLink: 1 }),
      Group.findById(groupId),
    ]);

    if (!actor) return res.status(401).json({ error: "Authenticated user not found" });
    if (!userToAdd) return res.status(404).json({ error: "User not found" });
    if (!group) return res.status(404).json({ error: "Group not found" });

    const actorAuth = getGroupAuthContext(group, actor._id);
    const targetIdStr = userToAdd._id.toString();
    const isSelfJoin = actorAuth.userIdStr === targetIdStr;
    const targetBanned = (group.bannedMembers || []).some(
      (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) === targetIdStr,
    );

    if (targetBanned && !actorAuth.isAdmin) {
      return res.status(403).json({ error: "This user is banned from the group" });
    }

    if (!isSelfJoin && !actorAuth.isMember) {
      return res.status(403).json({ error: "Only group members can add other users" });
    }

    const settings = normalizeSettings(group.settings);
    if (!isSelfJoin && !settings.allowMemberInvites && !actorAuth.isAdmin) {
      return res.status(403).json({ error: "Only group admins can add new members" });
    }

    if (group.members.some((id) => id.toString() === targetIdStr)) {
      return res.status(400).json({ error: "User is already a member" });
    }

    if (targetBanned && actorAuth.isAdmin) {
      group.bannedMembers = group.bannedMembers.filter(
        (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) !== targetIdStr,
      );
    }

    group.members.push(userToAdd._id);
    await group.save();

    await userModel.findByIdAndUpdate(userToAdd._id, {
      $addToSet: { groups: group._id },
    });

    await emitSystemGroupMessage(
      req,
      group._id,
      actor,
      isSelfJoin ? `${actor.username} joined the group` : `${actor.username} added ${userToAdd.username}`,
    );
    await emitGroupUpdated(req, group);

    if (!isSelfJoin) {
      notifyGroupEvent({
        recipients: [userToAdd.username],
        group,
        actor,
        kindLabel: "Group Invite",
        headline: `added you to ${group.name}`,
        body: `Open ${group.name} to join the conversation.`,
        pushTitle: `Added to ${group.name}`,
        pushBody: `@${actor.username} added you to ${group.name}.`,
        isHeadsUp: true,
        dedupeKey: `group-add:${group._id}:${userToAdd._id}:${Date.now().toString().slice(0, -4)}`,
      });
    }

    return res.json({
      success: true,
      message: `${userToAdd.username} added successfully!`,
    });
  } catch (err) {
    console.error("[JOIN GROUP ERROR]", err);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function removeGroupMember(req, res) {
  try {
    const { groupId, memberId } = req.params;
    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      return res.status(400).json({ success: false, error: "Invalid ID" });
    }

    const [actor, target, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      userModel.findById(memberId, { _id: 1, username: 1 }).lean(),
      Group.findById(groupId),
    ]);

    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });
    if (!target) return res.status(404).json({ success: false, error: "Member not found" });

    const actorAuth = getGroupAuthContext(group, actor._id);
    if (!actorAuth.isAdmin) {
      return res.status(403).json({ success: false, error: "Admin privileges required" });
    }

    const targetIdStr = target._id.toString();
    if (targetIdStr === actorAuth.ownerIdStr) {
      return res.status(403).json({ success: false, error: "Cannot remove the group owner" });
    }
    if (!actorAuth.isOwner && actorAuth.adminSet.has(targetIdStr)) {
      return res.status(403).json({ success: false, error: "Only the group owner can remove another admin" });
    }

    group.members = group.members.filter((m) => m.toString() !== targetIdStr);
    group.admins = (group.admins || []).filter((a) => a.toString() !== targetIdStr);
    await group.save();

    await userModel.findByIdAndUpdate(target._id, { $pull: { groups: group._id } });
    await emitSystemGroupMessage(req, group._id, actor, `${actor.username} removed ${target.username}`);

    const io = req.app?.get("io");
    if (io) {
      io.to(group._id.toString()).emit("group:member-removed", {
        groupId: group._id.toString(),
        userId: targetIdStr,
        username: target.username,
        reason: "removed",
      });
    }
    await emitGroupUpdated(req, group);

    notifyGroupEvent({
      recipients: [target.username],
      group,
      actor,
      kindLabel: "Group Update",
      kindMod: "is-warn",
      headline: `removed you from ${group.name}`,
      body: `You were removed from ${group.name} by @${actor.username}.`,
      pushTitle: group.name,
      pushBody: `@${actor.username} removed you from ${group.name}.`,
    });

    return res.json({ success: true, message: `${target.username} removed` });
  } catch (err) {
    console.error("[REMOVE MEMBER ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to remove member" });
  }
}

export async function banGroupMember(req, res) {
  try {
    const { groupId, memberId } = req.params;
    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      return res.status(400).json({ success: false, error: "Invalid ID" });
    }

    const reason = typeof req.body?.reason === "string" ? req.body.reason.trim().slice(0, 240) : "";

    const [actor, target, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      userModel.findById(memberId, { _id: 1, username: 1 }).lean(),
      Group.findById(groupId),
    ]);

    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });
    if (!target) return res.status(404).json({ success: false, error: "User not found" });

    const actorAuth = getGroupAuthContext(group, actor._id);
    if (!actorAuth.isAdmin) {
      return res.status(403).json({ success: false, error: "Admin privileges required" });
    }

    const targetIdStr = target._id.toString();
    if (targetIdStr === actorAuth.ownerIdStr) {
      return res.status(403).json({ success: false, error: "Cannot ban the group owner" });
    }
    if (!actorAuth.isOwner && actorAuth.adminSet.has(targetIdStr)) {
      return res.status(403).json({ success: false, error: "Only the group owner can ban another admin" });
    }

    group.members = group.members.filter((m) => m.toString() !== targetIdStr);
    group.admins = (group.admins || []).filter((a) => a.toString() !== targetIdStr);
    group.bannedMembers = (group.bannedMembers || []).filter(
      (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) !== targetIdStr,
    );
    group.bannedMembers.push({
      user: target._id,
      username: target.username,
      reason,
      bannedBy: actor.username,
      bannedAt: new Date(),
    });
    await group.save();

    await userModel.findByIdAndUpdate(target._id, { $pull: { groups: group._id } });
    await emitSystemGroupMessage(
      req,
      group._id,
      actor,
      `${actor.username} banned ${target.username}${reason ? ` (${reason})` : ""}`,
    );

    const io = req.app?.get("io");
    if (io) {
      io.to(group._id.toString()).emit("group:member-removed", {
        groupId: group._id.toString(),
        userId: targetIdStr,
        username: target.username,
        reason: "banned",
        banReason: reason,
      });
    }
    await emitGroupUpdated(req, group);

    notifyGroupEvent({
      recipients: [target.username],
      group,
      actor,
      kindLabel: "Group Update",
      kindMod: "is-warn",
      headline: `banned you from ${group.name}`,
      body: reason ? `Reason: ${reason}` : `You were banned from ${group.name} by @${actor.username}.`,
      pushTitle: group.name,
      pushBody: reason
        ? `@${actor.username} banned you from ${group.name}: ${reason}`
        : `@${actor.username} banned you from ${group.name}.`,
    });

    return res.json({ success: true, message: `${target.username} banned from group` });
  } catch (err) {
    console.error("[BAN MEMBER ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to ban member" });
  }
}

export async function unbanGroupMember(req, res) {
  try {
    const { groupId, memberId } = req.params;
    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      return res.status(400).json({ success: false, error: "Invalid ID" });
    }

    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      Group.findById(groupId),
    ]);

    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const actorAuth = getGroupAuthContext(group, actor._id);
    if (!actorAuth.isAdmin) {
      return res.status(403).json({ success: false, error: "Admin privileges required" });
    }

    const targetEntry = (group.bannedMembers || []).find(
      (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) === memberId,
    );
    if (!targetEntry) {
      return res.status(404).json({ success: false, error: "User is not banned" });
    }

    group.bannedMembers = group.bannedMembers.filter(
      (b) => (b.user?._id ? b.user._id.toString() : b.user?.toString?.()) !== memberId,
    );

    if (req.body?.readd === true || req.body?.readd === "true") {
      if (!group.members.some((m) => m.toString() === memberId)) {
        group.members.push(new mongoose.Types.ObjectId(memberId));
        await userModel.findByIdAndUpdate(memberId, { $addToSet: { groups: group._id } });
      }
    }

    await group.save();
    await emitGroupUpdated(req, group);

    const wasReadded = req.body?.readd === true || req.body?.readd === "true";
    notifyGroupEvent({
      recipients: [targetEntry.username],
      group,
      actor,
      kindLabel: "Group Update",
      headline: wasReadded ? `unbanned and re-added you to ${group.name}` : `lifted your ban in ${group.name}`,
      body: wasReadded ? `Welcome back to ${group.name}.` : `You can now rejoin ${group.name}.`,
      pushTitle: group.name,
      pushBody: wasReadded
        ? `@${actor.username} unbanned and re-added you to ${group.name}.`
        : `@${actor.username} unbanned you from ${group.name}.`,
    });

    return res.json({ success: true, message: `${targetEntry.username} unbanned` });
  } catch (err) {
    console.error("[UNBAN MEMBER ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to unban member" });
  }
}

export async function toggleGroupAdminRole(req, res) {
  try {
    const { groupId, memberId } = req.params;
    if (!mongoose.isValidObjectId(groupId) || !mongoose.isValidObjectId(memberId)) {
      return res.status(400).json({ success: false, error: "Invalid ID" });
    }

    const [actor, target, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      userModel.findById(memberId, { _id: 1, username: 1 }).lean(),
      Group.findById(groupId),
    ]);

    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });
    if (!target) return res.status(404).json({ success: false, error: "Member not found" });

    const actorAuth = getGroupAuthContext(group, actor._id);
    if (!actorAuth.isAdmin) {
      return res.status(403).json({ success: false, error: "Admin privileges required" });
    }

    const targetIdStr = target._id.toString();
    if (targetIdStr === actorAuth.ownerIdStr) {
      return res.status(400).json({ success: false, error: "Owner role cannot be modified" });
    }
    if (!actorAuth.memberSet.has(targetIdStr)) {
      return res.status(400).json({ success: false, error: "User is not a group member" });
    }

    const currentlyAdmin = actorAuth.adminSet.has(targetIdStr);
    if (currentlyAdmin && !actorAuth.isOwner) {
      return res.status(403).json({ success: false, error: "Only the group owner can dismiss an admin" });
    }

    if (currentlyAdmin) {
      group.admins = (group.admins || []).filter((a) => a.toString() !== targetIdStr);
    } else {
      group.admins = Array.isArray(group.admins) ? group.admins : [];
      if (!group.admins.some((a) => a.toString() === targetIdStr)) {
        group.admins.push(target._id);
      }
    }

    await group.save();
    await emitSystemGroupMessage(
      req,
      group._id,
      actor,
      currentlyAdmin
        ? `${actor.username} removed ${target.username}'s admin role`
        : `${actor.username} promoted ${target.username} to Group Admin`,
    );
    await emitGroupUpdated(req, group);

    notifyGroupEvent({
      recipients: [target.username],
      group,
      actor,
      kindLabel: currentlyAdmin ? "Role Updated" : "Promoted to Admin",
      kindMod: currentlyAdmin ? "" : "is-admin",
      headline: currentlyAdmin
        ? `removed your admin role in ${group.name}`
        : `promoted you to Admin in ${group.name}`,
      body: currentlyAdmin
        ? `You are now a regular member of ${group.name}.`
        : `You can now help manage members and settings in ${group.name}.`,
      pushTitle: group.name,
      pushBody: currentlyAdmin
        ? `@${actor.username} removed your admin role in ${group.name}.`
        : `@${actor.username} promoted you to Admin in ${group.name}!`,
      isHeadsUp: !currentlyAdmin,
    });

    return res.json({
      success: true,
      role: currentlyAdmin ? "member" : "admin",
    });
  } catch (err) {
    console.error("[TOGGLE ROLE ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to update role" });
  }
}

export async function renderGroupChatsPage(req, res) {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).send("Database offline");
    }
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(400).send("Invalid group ID");
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 })
      .lean();
    if (!user) return res.status(404).send("User not found");

    const group = await Group.findById(req.params.groupId).populate("admin", "username");
    if (!group) return res.status(404).send("Group not found");

    const auth = getGroupAuthContext(group, user._id);
    if (auth.isBanned) {
      return res.status(403).send(`
        <!DOCTYPE html>
        <html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0">
        <title>Access Restricted</title>
        <style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#070e0e;color:#f8fafc;font-family:system-ui,sans-serif;padding:24px;}
        .card{max-width:400px;padding:28px;border-radius:18px;background:radial-gradient(circle at top,rgba(65,10,18,.88),rgba(4,16,18,.98));border:1px solid rgba(244,63,94,.4);text-align:center;}
        a{display:inline-block;margin-top:16px;padding:10px 20px;border-radius:12px;background:#0cc6de;color:#031518;text-decoration:none;font-weight:700;}</style>
        </head><body><div class="card"><h2>Access Restricted</h2><p>You have been banned from <strong>${group.name.replace(/</g, "&lt;")}</strong>.</p><a href="/chats">Back to Groups</a></div></body></html>
      `);
    }

    if (!auth.isMember) {
      return res.redirect("/chats");
    }

    const formattedGroup = await buildFormattedGroupPayload(group, user._id, user.username);

    return res.render("groupChats", {
      group: formattedGroup,
      groupName: formattedGroup.name,
      groupIcon: formattedGroup.icon,
      groupDescription: formattedGroup.description || "Campus group conversation",
      members: formattedGroup.members,
      admin: group.admin,
      currentUserId: user._id.toString(),
      groupId: formattedGroup._id,
      currentUsername: user.username,
      currentUserAvatar: user.profileLink || "/Assets/media/defaultProfile.png",
      wallpapers: GROUP_WALLPAPERS,
      themePresets: GROUP_THEME_PRESETS,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).send("Server error");
  }
}

export async function createGroup(req, res) {
  try {
    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1 })
      .lean();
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
      admins: [userId],
      members: [userId],
    });

    await userModel
      .findByIdAndUpdate(userId, {
        $addToSet: { groups: group._id },
      })
      .catch(() => {});

    return res.status(201).json(group);
  } catch (err) {
    console.error("Group creation error:", err);
    return res.status(500).json({ error: "Server error while creating group" });
  }
}

export async function updateGroupDescription(req, res) {
  try {
    if (!mongoose.isValidObjectId(req.params.groupId)) {
      return res.status(400).json({ error: "Invalid group ID" });
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1, username: 1 })
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });

    const { description } = req.body;
    if (typeof description !== "string" || !description.trim()) {
      return res.status(400).json({ error: "Description required" });
    }

    const group = await Group.findById(req.params.groupId);
    if (!group) return res.status(404).json({ error: "Group not found" });

    const auth = getGroupAuthContext(group, user._id);
    const settings = normalizeSettings(group.settings);
    if (!auth.isMember || (settings.onlyAdminsCanEditInfo && !auth.isAdmin)) {
      return res.status(403).json({ error: "Only admin can edit description" });
    }

    group.description = description.trim().slice(0, 300);
    await group.save();
    await emitGroupUpdated(req, group);

    return res.json({ success: true, description: group.description });
  } catch (err) {
    console.error("DESC UPDATE ERROR:", err);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function updateGroupInfo(req, res) {
  let fileStream = null;
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }

    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      Group.findById(groupId),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    const settings = normalizeSettings(group.settings);
    if (!auth.isMember || (settings.onlyAdminsCanEditInfo && !auth.isAdmin)) {
      return res.status(403).json({ success: false, error: "Only admins can edit group details" });
    }

    let changedSummary = [];
    if (typeof req.body?.name === "string" && req.body.name.trim()) {
      const nextName = req.body.name.trim().slice(0, 60);
      if (nextName !== group.name) {
        group.name = nextName;
        changedSummary.push(`group name to "${nextName}"`);
      }
    }
    if (typeof req.body?.description === "string") {
      const nextDesc = req.body.description.trim().slice(0, 300);
      if (nextDesc !== (group.description || "")) {
        group.description = nextDesc;
        changedSummary.push("group description");
      }
    }

    if (req.file) {
      fileStream = fs.createReadStream(req.file.path);
      const ext = req.file.mimetype?.split("/")[1] || "png";
      const uploaded = await imagekit.upload({
        file: fileStream,
        fileName: `group-icon-${group._id}-${Date.now()}.${ext}`,
        folder: "/groups",
        useUniqueFileName: true,
      });
      if (uploaded?.url) {
        group.icon = uploaded.url;
        changedSummary.push("group icon");
      }
    }

    await group.save();
    if (changedSummary.length) {
      await emitSystemGroupMessage(
        req,
        group._id,
        actor,
        `${actor.username} updated the ${changedSummary.join(" & ")}`,
      );
    }
    await emitGroupUpdated(req, group);

    return res.json({
      success: true,
      name: group.name,
      description: group.description,
      icon: group.icon,
    });
  } catch (err) {
    console.error("[UPDATE GROUP INFO ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to update group info" });
  } finally {
    fileStream?.destroy();
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
}

export async function updateGroupSettings(req, res) {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }
    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      Group.findById(groupId),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    if (!auth.isAdmin) {
      return res.status(403).json({ success: false, error: "Only group admins can change settings" });
    }

    const current = normalizeSettings(group.settings);
    const nextSettings = {
      onlyAdminsCanMessage:
        req.body?.onlyAdminsCanMessage !== undefined
          ? Boolean(req.body.onlyAdminsCanMessage)
          : current.onlyAdminsCanMessage,
      onlyAdminsCanEditInfo:
        req.body?.onlyAdminsCanEditInfo !== undefined
          ? Boolean(req.body.onlyAdminsCanEditInfo)
          : current.onlyAdminsCanEditInfo,
      allowMemberInvites:
        req.body?.allowMemberInvites !== undefined
          ? Boolean(req.body.allowMemberInvites)
          : current.allowMemberInvites,
    };

    group.settings = nextSettings;
    await group.save();
    await emitGroupUpdated(req, group);

    return res.json({ success: true, settings: nextSettings });
  } catch (err) {
    console.error("[UPDATE GROUP SETTINGS ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to save settings" });
  }
}

export async function updateGroupTheme(req, res) {
  let fileStream = null;
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }
    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      Group.findById(groupId),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    const settings = normalizeSettings(group.settings);
    if (!auth.isMember || (settings.onlyAdminsCanEditInfo && !auth.isAdmin)) {
      return res.status(403).json({
        success: false,
        error: "Only admins can push a group-wide theme right now",
      });
    }

    let uploadedWallpaper = null;
    if (req.file) {
      fileStream = fs.createReadStream(req.file.path);
      const ext = req.file.mimetype?.split("/")[1] || "jpg";
      const uploaded = await imagekit.upload({
        file: fileStream,
        fileName: `group-bg-${group._id}-${Date.now()}.${ext}`,
        folder: "/group-wallpapers",
        useUniqueFileName: true,
      });
      uploadedWallpaper = uploaded?.url || null;
    }

    const current = normalizeUiTheme(group.uiTheme);
    const nextTheme = normalizeUiTheme({
      mode: req.body?.mode ?? current.mode,
      preset: req.body?.preset ?? current.preset,
      wallpaper: uploadedWallpaper ?? req.body?.wallpaper ?? current.wallpaper,
      wallpaperOpacity: req.body?.wallpaperOpacity ?? current.wallpaperOpacity,
      bubbleStyle: req.body?.bubbleStyle ?? current.bubbleStyle,
      accentColor: req.body?.accentColor ?? current.accentColor,
    });

    group.uiTheme = nextTheme;
    await group.save();
    await emitSystemGroupMessage(
      req,
      group._id,
      actor,
      `${actor.username} updated the group chat theme`,
    );
    await emitGroupUpdated(req, group);

    return res.json({ success: true, uiTheme: nextTheme });
  } catch (err) {
    console.error("[UPDATE GROUP THEME ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to update group theme" });
  } finally {
    fileStream?.destroy();
    if (req.file?.path) {
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  }
}

export async function pinGroupMessage(req, res) {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }
    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 }).lean(),
      Group.findById(groupId),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    if (!auth.isAdmin) {
      return res.status(403).json({ success: false, error: "Only admins can pin messages" });
    }

    const { messageId } = req.body || {};
    if (!messageId) {
      group.pinnedMessageId = null;
      group.pinnedMessagePreview = "";
      group.pinnedMessageBy = "";
      await group.save();
      await emitGroupUpdated(req, group);
      return res.json({ success: true, pinnedMessage: null });
    }

    if (!mongoose.isValidObjectId(messageId)) {
      return res.status(400).json({ success: false, error: "Invalid message ID" });
    }

    const msg = await groupMessages.findOne({ _id: messageId, groupId: group._id }).lean();
    if (!msg) {
      return res.status(404).json({ success: false, error: "Message not found in this group" });
    }

    const preview =
      msg.type === "image"
        ? `📷 Photo from ${msg.username}`
        : String(msg.text || "").slice(0, 160);

    group.pinnedMessageId = msg._id;
    group.pinnedMessagePreview = preview;
    group.pinnedMessageBy = actor.username;
    await group.save();
    await emitSystemGroupMessage(req, group._id, actor, `${actor.username} pinned a message`);
    await emitGroupUpdated(req, group);

    const pinMemberIds = (group.members || []).filter((m) => m.toString() !== actor._id.toString());
    if (pinMemberIds.length) {
      userModel
        .find({ _id: { $in: pinMemberIds } }, { _id: 0, username: 1 })
        .limit(400)
        .lean()
        .then((docs) => {
          const names = docs.map((d) => d.username).filter(Boolean);
          if (!names.length) return;
          notifyGroupEvent({
            recipients: names,
            group,
            actor,
            kindLabel: "Pinned Message",
            headline: `pinned a message in ${group.name}`,
            body: preview,
            pushTitle: `📌 ${group.name}`,
            pushBody: `@${actor.username} pinned: ${preview.slice(0, 110)}`,
            dedupeKey: `group-pin:${group._id}:${msg._id}`,
          });
        })
        .catch(() => {});
    }

    return res.json({
      success: true,
      pinnedMessage: {
        id: msg._id.toString(),
        preview,
        pinnedBy: actor.username,
      },
    });
  } catch (err) {
    console.error("[PIN MESSAGE ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to pin message" });
  }
}

export async function leaveGroup(req, res) {
  try {
    const groupId = req.params.id;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ error: "Invalid group ID" });
    }

    const user = await userModel
      .findOne({ username: req.user.username }, { _id: 1, username: 1, profileLink: 1 })
      .lean();
    if (!user) return res.status(404).json({ error: "User not found" });
    const userId = user._id;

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
    group.admins = (group.admins || []).filter((id) => id.toString() !== userIdStr);

    if (group.admin?.toString() === userIdStr) {
      if (group.members.length > 0) {
        const nextOwner = group.admins?.[0] || group.members[0];
        group.admin = nextOwner;
        if (!group.admins.some((a) => a.toString() === nextOwner.toString())) {
          group.admins.push(nextOwner);
        }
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
    await emitSystemGroupMessage(req, group._id, user, `${user.username} left the group`);
    await emitGroupUpdated(req, group);

    return res.json({
      success: true,
      message: "You have left the group",
    });
  } catch (error) {
    console.error("[LEAVE GROUP ERROR]", error);
    return res.status(500).json({ error: "Server error" });
  }
}

export async function deleteGroup(req, res) {
  try {
    const { groupId } = req.params;
    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).json({ success: false, error: "Invalid group ID" });
    }

    const [actor, group] = await Promise.all([
      userModel.findOne({ username: req.user.username }, { _id: 1 }).lean(),
      Group.findById(groupId),
    ]);
    if (!actor || !group) return res.status(404).json({ success: false, error: "Group not found" });

    const auth = getGroupAuthContext(group, actor._id);
    if (!auth.isOwner) {
      return res.status(403).json({ success: false, error: "Only the group owner can delete this group" });
    }

    const io = req.app?.get("io");
    if (io) {
      io.to(groupId).emit("group:deleted", { groupId });
    }

    await Promise.all([
      groupMessages.deleteMany({ groupId: group._id }),
      userModel.updateMany({ _id: { $in: group.members } }, { $pull: { groups: group._id } }),
      Group.findByIdAndDelete(group._id),
    ]);

    return res.json({ success: true, message: "Group deleted" });
  } catch (err) {
    console.error("[DELETE GROUP ERROR]", err);
    return res.status(500).json({ success: false, error: "Failed to delete group" });
  }
}

export async function joinGroupViaLink(req, res) {
  const { groupId } = req.params;

  try {
    if (!req.user) {
      req.session = req.session || {};
      req.session.pendingGroupJoin = groupId;
      return res.redirect("/login");
    }

    if (!mongoose.isValidObjectId(groupId)) {
      return res.status(400).send("Invalid group ID");
    }

    const user = await userModel.findOne({ username: req.user.username });
    if (!user) return res.status(404).send("User not found");

    const group = await Group.findById(groupId);
    if (!group) return res.status(404).send("Group not found");

    const auth = getGroupAuthContext(group, user._id);
    if (auth.isBanned) {
      return res.status(403).send("You are banned from joining this group.");
    }

    const userIdStr = user._id.toString();
    if (!group.members.some((id) => id.toString() === userIdStr)) {
      group.members.push(user._id);
      await group.save();

      await userModel.findByIdAndUpdate(user._id, {
        $addToSet: { groups: group._id },
      });
      await emitSystemGroupMessage(req, group._id, user, `${user.username} joined via invite link`);
      await emitGroupUpdated(req, group);

      const adminIds = [group.admin, ...(Array.isArray(group.admins) ? group.admins : [])].filter(
        (id) => id && id.toString() !== userIdStr,
      );
      if (adminIds.length) {
        userModel
          .find({ _id: { $in: adminIds } }, { _id: 0, username: 1 })
          .lean()
          .then((docs) => {
            const names = docs.map((d) => d.username).filter(Boolean);
            if (!names.length) return;
            notifyGroupEvent({
              recipients: names,
              group,
              actor: user,
              kindLabel: "New Member",
              headline: `joined ${group.name} via invite link`,
              body: `@${user.username} is now a member of ${group.name}.`,
              pushTitle: group.name,
              pushBody: `@${user.username} joined ${group.name} via invite link.`,
              dedupeKey: `group-join:${group._id}:${user._id}`,
            });
          })
          .catch(() => {});
      }
    }

    return res.redirect(`/groupChats/${groupId}`);
  } catch (err) {
    console.error("[JOIN LINK ERROR]", err);
    return res.status(500).send("Failed to join group");
  }
}
