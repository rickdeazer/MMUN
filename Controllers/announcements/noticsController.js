import mongoose from "mongoose";
import {
  Announcement,
  Arena,
  Notic,
  NoticPreference,
  followers,
  interests,
  userModel,
} from "../../models/models.js";
import {
  dispatchNotic,
  formatNoticDoc,
  notifyNewDisciple,
  sendPreferenceTestPush,
} from "./catchyNotifier.js";

const DEFAULT_SETTINGS = {
  master: true,
  posts: true,
  messages: true,
  arenas: true,
  nounces: true,
  notics: true,
  style: "banner-sound",
  preview: true,
  quiet: false,
  mutedMilestones: false,
};

const VALID_STYLES = new Set(["banner-sound", "banner-silent", "in-app-only"]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function formatSettingsDoc(doc) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  return {
    master: obj.master !== undefined ? Boolean(obj.master) : DEFAULT_SETTINGS.master,
    posts: obj.posts !== undefined ? Boolean(obj.posts) : DEFAULT_SETTINGS.posts,
    messages: obj.messages !== undefined ? Boolean(obj.messages) : DEFAULT_SETTINGS.messages,
    arenas: obj.arenas !== undefined ? Boolean(obj.arenas) : DEFAULT_SETTINGS.arenas,
    nounces: obj.nounces !== undefined ? Boolean(obj.nounces) : DEFAULT_SETTINGS.nounces,
    notics: obj.notics !== undefined ? Boolean(obj.notics) : DEFAULT_SETTINGS.notics,
    style: VALID_STYLES.has(obj.style) ? obj.style : DEFAULT_SETTINGS.style,
    preview: obj.preview !== undefined ? Boolean(obj.preview) : DEFAULT_SETTINGS.preview,
    quiet: obj.quiet !== undefined ? Boolean(obj.quiet) : DEFAULT_SETTINGS.quiet,
    mutedMilestones: Boolean(obj.mutedMilestones),
  };
}

/* ── GET HANDLERS ─────────────────────────────────────────── */

export async function listNotics(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const section = String(req.query?.section || "all").trim().toLowerCase();
    const limitRaw = Number(req.query?.limit || 60);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(120, Math.floor(limitRaw)))
      : 60;

    const query = { recipientUsername: username };
    if (section === "unread") {
      query.unread = true;
    } else if (section === "social" || section === "activity") {
      query.group = section;
    }

    const [docs, unreadCount, prefDoc] = await Promise.all([
      Notic.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
      Notic.countDocuments({ recipientUsername: username, unread: true }),
      NoticPreference.findOne({ username }).lean(),
    ]);

    return res.json({
      success: true,
      items: docs.map(formatNoticDoc),
      unreadCount,
      settings: formatSettingsDoc(prefDoc),
    });
  } catch (err) {
    console.error("[noticsController] listNotics error:", err);
    return res.status(500).json({ success: false, error: "Could not load notifications" });
  }
}

export async function getUnreadCount(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error("[noticsController] getUnreadCount error:", err);
    return res.status(500).json({ success: false, error: "Failed to count unread notifications" });
  }
}

export async function getNoticSettings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const prefDoc = await NoticPreference.findOne({ username }).lean();
    return res.json({
      success: true,
      settings: formatSettingsDoc(prefDoc),
    });
  } catch (err) {
    console.error("[noticsController] getNoticSettings error:", err);
    return res.status(500).json({ success: false, error: "Could not fetch settings" });
  }
}

/* ── POST / PUT / PATCH / DELETE HANDLERS ─────────────────── */

export async function setNoticReadState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }

    const username = req.user.username.trim();
    const doc = await Notic.findOne({ _id: id, recipientUsername: username });
    if (!doc) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }

    const nextUnread =
      typeof req.body?.unread === "boolean" ? req.body.unread : !doc.unread;
    doc.unread = nextUnread;
    await doc.save();

    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });

    return res.json({
      success: true,
      item: formatNoticDoc(doc),
      unreadCount,
    });
  } catch (err) {
    console.error("[noticsController] setNoticReadState error:", err);
    return res.status(500).json({ success: false, error: "Could not update read state" });
  }
}

export async function markAllNoticsRead(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const result = await Notic.updateMany(
      { recipientUsername: username, unread: true },
      { $set: { unread: false } },
    );

    return res.json({
      success: true,
      modifiedCount: result.modifiedCount || 0,
      unreadCount: 0,
    });
  } catch (err) {
    console.error("[noticsController] markAllNoticsRead error:", err);
    return res.status(500).json({ success: false, error: "Could not mark all read" });
  }
}

export async function handleNoticAction(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }

    const action = String(req.body?.action || "").trim();
    if (!action) {
      return res.status(400).json({ success: false, error: "Action is required" });
    }

    const username = req.user.username.trim();
    const doc = await Notic.findOne({ _id: id, recipientUsername: username });
    if (!doc) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }

    doc.unread = false;
    let message = "Updated";

    if (action === "join-arena") {
      doc.joined = !doc.joined;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.joined
          ? { $addToSet: { attendees: username } }
          : { $pull: { attendees: username } };
        await Arena.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.joined ? `Joined ${doc.actor}'s Arena!` : "Left Arena.";
    } else if (action === "like-arena") {
      doc.liked = !doc.liked;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.liked
          ? { $addToSet: { inspiredBy: username } }
          : { $pull: { inspiredBy: username } };
        await Arena.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.liked ? "Liked Arena ♥" : "Unliked Arena.";
    } else if (action === "save-nounce") {
      doc.saved = !doc.saved;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.saved
          ? { $addToSet: { savedBy: username } }
          : { $pull: { savedBy: username } };
        await Announcement.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.saved ? "Saved Announcement to Nounces." : "Removed from Saved.";
    } else if (action === "keep-nounce") {
      doc.kept = !doc.kept;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.kept
          ? { $addToSet: { keptBy: username } }
          : { $pull: { keptBy: username } };
        await Announcement.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.kept ? "Kept Announcement for quick access." : "Removed from Kept.";
    } else if (action === "follow-back") {
      doc.followingBack = !doc.followingBack;
      const targetActor = doc.actor;
      if (targetActor && targetActor !== username) {
        if (doc.followingBack) {
          await followers.updateOne(
            { from: username, to: targetActor },
            { $setOnInsert: { from: username, to: targetActor } },
            { upsert: true },
          );
          const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
          notifyNewDisciple(username, targetActor, me?.profileLink);
        } else {
          await followers.deleteOne({ from: username, to: targetActor });
        }
      }
      message = doc.followingBack
        ? `You are now following @${doc.actor}!`
        : `Unfollowed @${doc.actor}.`;
    } else if (action === "like-back") {
      doc.likedBack = !doc.likedBack;
      if (doc.likedBack && doc.actor && doc.actor !== username) {
        const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
        dispatchNotic({
          recipients: [doc.actor],
          group: "social",
          channel: "posts",
          catchyTag: "FIRE_BACK:",
          kindLabel: "Fire Back 🔥",
          actor: username,
          actorAvatar: me?.profileLink || "/mediafiles/defaultProfile.png",
          headline: "sent fire back on your reaction! 🔥",
          body: `🔥 @${username} appreciated your love on their post!`,
          targetType: "profile",
          targetId: username,
          targetUrl: `/modern/${encodeURIComponent(username)}`,
          buttons: [{ action: "view-profile", label: "View Profile", style: "is-primary" }],
          pushTitle: `🔥 @${username} sent fire back!`,
          pushBody: `@${username} returned the love on MMUN!`,
          dedupeKey: `fireback:${id}:${username}`,
        }).catch(() => {});
      }
      message = doc.likedBack ? "Sent fire reaction back 🔥" : "Removed reaction.";
    } else if (action === "say-thanks") {
      doc.thanked = !doc.thanked;
      if (doc.thanked && doc.actor && doc.actor !== username) {
        const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
        dispatchNotic({
          recipients: [doc.actor],
          group: "social",
          channel: "posts",
          catchyTag: "THANKS:",
          kindLabel: "Appreciation 🙌",
          actor: username,
          actorAvatar: me?.profileLink || "/mediafiles/defaultProfile.png",
          headline: "thanked you for your insight! 🙌",
          body: `🙌 @${username} appreciated your comment.`,
          targetType: "profile",
          targetId: username,
          targetUrl: `/modern/${encodeURIComponent(username)}`,
          buttons: [{ action: "view-profile", label: "View Profile", style: "is-primary" }],
          pushTitle: `🙌 @${username} said thanks!`,
          pushBody: `@${username} appreciated your comment on MMUN.`,
          dedupeKey: `thanks:${id}:${username}`,
        }).catch(() => {});
      }
      message = doc.thanked ? `Sent appreciation to ${doc.actor}!` : "Reaction removed.";
    } else if (action === "accept-request" || action === "decline-request") {
      const accepted = action === "accept-request";
      doc.requestStatus = accepted ? "accepted" : "declined";
      if (doc.actor && doc.actor !== username) {
        await interests
          .findOneAndUpdate(
            { from: doc.actor, to: username, status: "pending" },
            { $set: { status: accepted ? "interested" : "declined" } },
          )
          .catch(() => {});
      }
      message = accepted ? `Connected with ${doc.actor}!` : "Request dismissed.";
    } else if (action === "mute-milestone") {
      doc.muted = !doc.muted;
      await NoticPreference.updateOne(
        { username },
        { $set: { mutedMilestones: doc.muted } },
        { upsert: true },
      );
      message = doc.muted ? "Milestone alerts muted." : "Milestone alerts unmuted.";
    } else {
      message = "Marked as read.";
    }

    await doc.save();

    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });

    return res.json({
      success: true,
      item: formatNoticDoc(doc),
      unreadCount,
      message,
    });
  } catch (err) {
    console.error("[noticsController] handleNoticAction error:", err);
    return res.status(500).json({ success: false, error: "Could not complete notification action" });
  }
}

export async function deleteNotic(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }
    const username = req.user.username.trim();
    const deleted = await Notic.findOneAndDelete({
      _id: id,
      recipientUsername: username,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }
    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error("[noticsController] deleteNotic error:", err);
    return res.status(500).json({ success: false, error: "Could not delete notification" });
  }
}

export async function updateNoticSettings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const b = req.body || {};
    const update = {};

    for (const key of [
      "master",
      "posts",
      "messages",
      "arenas",
      "nounces",
      "notics",
      "preview",
      "quiet",
      "mutedMilestones",
    ]) {
      if (typeof b[key] === "boolean") {
        update[key] = b[key];
      }
    }

    if (typeof b.style === "string" && VALID_STYLES.has(b.style.trim())) {
      update.style = b.style.trim();
    }

    const doc = await NoticPreference.findOneAndUpdate(
      { username },
      { $set: update, $setOnInsert: { username } },
      { new: true, upsert: true },
    ).lean();

    return res.json({
      success: true,
      settings: formatSettingsDoc(doc),
    });
  } catch (err) {
    console.error("[noticsController] updateNoticSettings error:", err);
    return res.status(500).json({ success: false, error: "Could not save notification preferences" });
  }
}

export async function testPushNotification(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const result = await sendPreferenceTestPush(username, req.body?.sample || null);
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[noticsController] testPushNotification error:", err);
    return res.status(500).json({ success: false, error: "Could not run push alert test" });
  }
}
