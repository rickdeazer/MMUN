import mongoose from "mongoose";
import { Messages, SavedChatMedia, userModel } from "../../models/models.js";
import { getNotifierIo } from "../announcements/catchyNotifier.js";
import { getUserRoom } from "./chatsController.js";
import { hasDirectMessageAccess } from "../coinsController.js";
import {
  MAX_GALLERY_IMAGES,
  MAX_SAVED_MEDIA_ITEMS,
  extractRawMediaUrl,
  isMessageParticipant,
  isSafeMediaUrl,
  mergeGalleryWithCap,
  normalizeChatUsername,
  parseGalleryLinks,
  serializeMessageForParticipant,
} from "./chatMediaUtils.js";

function findUserByUsernameCaseInsensitive(username) {
  const esc = String(username || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return userModel.findOne({ username: new RegExp(`^${esc}$`, "i") });
}

/**
 * POST /api/messages/:id/view-once
 * Atomically marks a view-once photo as opened for the intended recipient and
 * returns the real URL exactly once. Senders and third parties never receive the URL.
 */
export async function openViewOnceMessage(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const id = String(req.params.id || "").trim();
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id).lean();
    if (!msg) {
      return res.status(404).json({ ok: false, message: "Message not found" });
    }
    if (!msg.viewOnce) {
      return res.status(400).json({ ok: false, message: "This is not a view-once photo" });
    }

    const meLower = me.toLowerCase();
    const fromLower = normalizeChatUsername(msg.from).toLowerCase();
    const toLower = normalizeChatUsername(msg.to).toLowerCase();

    if (meLower === fromLower) {
      return res.status(403).json({
        ok: false,
        isSender: true,
        viewOnceOpened: Boolean(msg.viewOnceOpened),
        message: "Only the recipient can open a view-once photo.",
      });
    }
    if (meLower !== toLower) {
      return res.status(403).json({
        ok: false,
        message: "You do not have permission to view this photo.",
      });
    }

    const openedAt = new Date();
    const updated = await Messages.findOneAndUpdate(
      {
        _id: msg._id,
        viewOnce: true,
        viewOnceOpened: { $ne: true },
        to: msg.to,
      },
      {
        $set: {
          viewOnceOpened: true,
          viewOnceOpenedAt: openedAt,
          viewOnceOpenedBy: me,
        },
      },
      { new: true },
    ).lean();

    if (!updated) {
      return res.status(410).json({
        ok: false,
        alreadyOpened: true,
        message: "This view-once photo has already been opened.",
      });
    }

    const imageUrl = extractRawMediaUrl(updated);
    if (!isSafeMediaUrl(imageUrl)) {
      return res.status(404).json({
        ok: false,
        message: "This photo is no longer available.",
      });
    }

    const io = getNotifierIo();
    if (io) {
      const eventPayload = {
        _id: String(updated._id),
        from: updated.from,
        to: updated.to,
        viewOnce: true,
        viewOnceOpened: true,
        viewOnceOpenedAt: openedAt.toISOString(),
        viewOnceOpenedBy: me,
      };
      io.to(getUserRoom(updated.from))
        .to(getUserRoom(updated.to))
        .emit("message-view-once-opened", eventPayload);
    }

    res.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
    return res.json({
      ok: true,
      messageId: String(updated._id),
      imageUrl,
      openedAt: openedAt.toISOString(),
    });
  } catch (err) {
    console.error("openViewOnceMessage error:", err);
    return res.status(500).json({ ok: false, message: "Could not open view-once photo" });
  }
}

/**
 * POST /api/messages/:id/pin
 * Toggles pinned state for a DM message. Restricted strictly to the two participants.
 */
export async function togglePinMessage(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const id = String(req.params.id || "").trim();
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ ok: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(id);
    if (!msg) {
      return res.status(404).json({ ok: false, message: "Message not found" });
    }
    if (!isMessageParticipant(msg, me)) {
      return res.status(403).json({
        ok: false,
        message: "You can only pin messages in your own conversations.",
      });
    }

    const desired =
      typeof req.body?.pinned === "boolean" ? req.body.pinned : !Boolean(msg.pinned);
    msg.pinned = desired;
    msg.pinnedBy = desired ? me : "";
    msg.pinnedAt = desired ? new Date() : null;
    await msg.save();

    const safeMessage = serializeMessageForParticipant(msg);
    const io = getNotifierIo();
    if (io) {
      io.to(getUserRoom(msg.from))
        .to(getUserRoom(msg.to))
        .emit("message-pinned", {
          _id: safeMessage._id,
          from: safeMessage.from,
          to: safeMessage.to,
          pinned: safeMessage.pinned,
          pinnedBy: safeMessage.pinnedBy,
          pinnedAt: safeMessage.pinnedAt,
          message: safeMessage,
        });
    }

    return res.json({
      ok: true,
      pinned: safeMessage.pinned,
      message: safeMessage,
    });
  } catch (err) {
    console.error("togglePinMessage error:", err);
    return res.status(500).json({ ok: false, message: "Failed to update pin status" });
  }
}

/**
 * GET /api/messages/pinned?peer=<username>
 * Returns pinned messages strictly between the authenticated user and `peer`.
 */
export async function getPinnedMessages(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const peer = normalizeChatUsername(req.query?.peer);
    if (!me || !peer) {
      return res.status(400).json({ ok: false, message: "Missing peer username", pinned: [] });
    }

    const allowed = await hasDirectMessageAccess(me, peer);
    if (!allowed) {
      return res.status(403).json({ ok: false, message: "Access denied", pinned: [] });
    }

    const docs = await Messages.find({
      $or: [
        { from: me, to: peer },
        { from: peer, to: me },
      ],
      pinned: true,
    })
      .sort({ pinnedAt: -1, createdAt: -1 })
      .limit(20)
      .lean();

    return res.json({
      ok: true,
      pinned: docs.map((d) => serializeMessageForParticipant(d)),
    });
  } catch (err) {
    console.error("getPinnedMessages error:", err);
    return res.status(500).json({ ok: false, message: "Failed to load pinned messages", pinned: [] });
  }
}

/**
 * POST /api/messages/save-media
 * Saves a non-view-once image/GIF from one of the user's own DMs into SavedChatMedia.
 */
export async function saveMediaToAccount(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const messageId = String(req.body?.messageId || "").trim();
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(messageId)) {
      return res.status(400).json({ ok: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(messageId).lean();
    if (!msg) {
      return res.status(404).json({ ok: false, message: "Message not found" });
    }
    if (!isMessageParticipant(msg, me)) {
      return res.status(403).json({ ok: false, message: "You do not have access to this message." });
    }
    if (msg.viewOnce) {
      return res.status(403).json({ ok: false, message: "View-once photos cannot be saved." });
    }
    if (msg.type !== "image" && msg.type !== "gif") {
      return res.status(400).json({ ok: false, message: "Only images and GIFs can be saved." });
    }

    const url = extractRawMediaUrl(msg);
    if (!isSafeMediaUrl(url)) {
      return res.status(400).json({ ok: false, message: "Invalid media URL." });
    }

    const existing = await SavedChatMedia.findOne({ username: me, url }).lean();
    if (existing) {
      return res.json({ ok: true, alreadySaved: true, item: existing });
    }

    const item = await SavedChatMedia.create({
      username: me,
      messageId: String(msg._id),
      url,
      mediaType: msg.type === "gif" ? "gif" : "image",
      fromUser: normalizeChatUsername(msg.from),
      caption: "",
    });

    // Enforce bounded saved media list per user
    const overflow = await SavedChatMedia.find({ username: me })
      .sort({ createdAt: -1 })
      .skip(MAX_SAVED_MEDIA_ITEMS)
      .select("_id")
      .lean();
    if (overflow.length > 0) {
      await SavedChatMedia.deleteMany({ _id: { $in: overflow.map((o) => o._id) } });
    }

    return res.status(201).json({ ok: true, alreadySaved: false, item });
  } catch (err) {
    if (err?.code === 11000) {
      return res.json({ ok: true, alreadySaved: true });
    }
    console.error("saveMediaToAccount error:", err);
    return res.status(500).json({ ok: false, message: "Failed to save media" });
  }
}

/**
 * GET /api/profile/saved-media
 * Returns ONLY the authenticated user's saved chat media items.
 */
export async function getMySavedMedia(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required", items: [] });
    }

    const items = await SavedChatMedia.find({ username: me })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();

    return res.json({ ok: true, items });
  } catch (err) {
    console.error("getMySavedMedia error:", err);
    return res.status(500).json({ ok: false, message: "Failed to load saved items", items: [] });
  }
}

/**
 * DELETE /api/profile/saved-media/:itemId
 * Removes a saved item owned strictly by the authenticated user.
 */
export async function removeSavedMedia(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const itemId = String(req.params.itemId || "").trim();
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(itemId)) {
      return res.status(400).json({ ok: false, message: "Invalid item id" });
    }

    const deleted = await SavedChatMedia.findOneAndDelete({
      _id: itemId,
      username: me,
    }).lean();

    if (!deleted) {
      return res.status(404).json({ ok: false, message: "Saved item not found" });
    }

    return res.json({ ok: true, itemId });
  } catch (err) {
    console.error("removeSavedMedia error:", err);
    return res.status(500).json({ ok: false, message: "Failed to remove saved item" });
  }
}

/**
 * POST /api/messages/add-to-gallery
 * Adds a non-view-once image from the user's DM into their profile gallery (`gallaryLinks`),
 * respecting the 12-photo cap.
 */
export async function addMessageImageToGallery(req, res) {
  try {
    const me = normalizeChatUsername(req.user?.username);
    const messageId = String(req.body?.messageId || "").trim();
    if (!me) {
      return res.status(401).json({ ok: false, message: "Authentication required" });
    }
    if (!mongoose.isValidObjectId(messageId)) {
      return res.status(400).json({ ok: false, message: "Invalid message id" });
    }

    const msg = await Messages.findById(messageId).lean();
    if (!msg) {
      return res.status(404).json({ ok: false, message: "Message not found" });
    }
    if (!isMessageParticipant(msg, me)) {
      return res.status(403).json({ ok: false, message: "You do not have access to this message." });
    }
    if (msg.viewOnce) {
      return res.status(403).json({ ok: false, message: "View-once photos cannot be added to your gallery." });
    }
    if (msg.type !== "image" && msg.type !== "gif") {
      return res.status(400).json({ ok: false, message: "Only images and GIFs can be added to your gallery." });
    }

    const url = extractRawMediaUrl(msg);
    if (!isSafeMediaUrl(url)) {
      return res.status(400).json({ ok: false, message: "Invalid media URL." });
    }

    const user = await findUserByUsernameCaseInsensitive(me);
    if (!user) {
      return res.status(404).json({ ok: false, message: "User not found" });
    }

    const current = parseGalleryLinks(user.gallaryLinks);
    if (current.includes(url)) {
      return res.json({
        ok: true,
        alreadyInGallery: true,
        count: current.length,
        max: MAX_GALLERY_IMAGES,
        gallaryLinks: current.join(","),
      });
    }

    const merged = mergeGalleryWithCap(current, [url], MAX_GALLERY_IMAGES);
    if (!merged.ok) {
      return res.status(400).json({
        ok: false,
        message: `Gallery is full (${MAX_GALLERY_IMAGES}/${MAX_GALLERY_IMAGES}). Remove a photo on your Edit Profile page first.`,
        count: current.length,
        max: MAX_GALLERY_IMAGES,
      });
    }

    user.gallaryLinks = merged.urls.join(",");
    await user.save();

    return res.json({
      ok: true,
      alreadyInGallery: false,
      count: merged.urls.length,
      max: MAX_GALLERY_IMAGES,
      gallaryLinks: user.gallaryLinks,
    });
  } catch (err) {
    console.error("addMessageImageToGallery error:", err);
    return res.status(500).json({ ok: false, message: "Failed to add photo to gallery" });
  }
}
