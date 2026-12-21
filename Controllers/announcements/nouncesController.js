import mongoose from "mongoose";
import {
  Announcement,
  AnnouncementComment,
  Announcer,
  NoticsSubscription,
  Timetable,
  userModel,
} from "../../models/models.js";
import { uploadFilesToImageKit } from "../postingController.js";
import {
  buildCatchyAnnouncementCopy,
  formatRelativeTime,
  notifyAnnouncementSubscribers,
  notifyNewSubscriber,
} from "./catchyNotifier.js";
import {
  notifyNounceComment,
  notifyNounceCommentLike,
  notifyNounceCommentReply,
} from "../noticspagecontroller.js";
import { sanitizeText } from "../../middlewares/validations.js";

const VALID_NOUNCE_TYPES = new Set([
  "class",
  "reminder",
  "cat",
  "exam",
  "assignment",
  "timetable",
]);

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function formatAnnouncerDoc(doc, currentUsername = "", subscribedSet = new Set()) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const subs = Array.isArray(obj.subscribers) ? obj.subscribers : [];
  const annId = String(obj.announcerId || "");
  return {
    announcerId: annId,
    username: obj.username || "",
    role: obj.role || "Class / Community Announcer",
    dept: obj.dept || "MMUN Campus Channel",
    avatar: obj.avatar || "/Assets/media/defaultProfile.png",
    subscribers: typeof obj.subscribersCount === "number" ? obj.subscribersCount : subs.length,
    verifiedBadge: Boolean(obj.verifiedBadge),
    subscribed: subscribedSet.has(annId) || (currentUsername ? subs.includes(currentUsername) : false),
    isSelf: Boolean(currentUsername && obj.username === currentUsername),
    createdAt: obj.createdAt || null,
  };
}

export function formatAnnouncementDoc(doc, currentUsername = "", commentsCountMap = {}) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const savedBy = Array.isArray(obj.savedBy) ? obj.savedBy : [];
  const keptBy = Array.isArray(obj.keptBy) ? obj.keptBy : [];
  const idStr = String(obj._id || obj.id || "");
  return {
    id: idStr,
    type: obj.type || "class",
    title: obj.title || "",
    body: obj.body || "",
    categoryTag: obj.categoryTag || "",
    authorUsername: obj.authorUsername || "Announcer",
    authorAvatar: obj.authorAvatar || "/Assets/media/defaultProfile.png",
    announcerId: obj.announcerId || "ANN-0000",
    createdLabel: formatRelativeTime(obj.createdAt),
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    meta: obj.meta && typeof obj.meta === "object" ? obj.meta : {},
    image: obj.image || "",
    endsAt: obj.endsAt || null,
    isSaved: currentUsername ? savedBy.includes(currentUsername) : false,
    isKept: currentUsername ? keptBy.includes(currentUsername) : false,
    savedCount: savedBy.length,
    keptCount: keptBy.length,
    commentsCount: Number(commentsCountMap[idStr] || obj.commentsCount || 0),
    views: Number(obj.views || 0),
    isMine: Boolean(currentUsername && obj.authorUsername === currentUsername),
  };
}

async function getCommentsCountMap(announcementIds = []) {
  const validIds = announcementIds
    .map((id) => String(id || ""))
    .filter((id) => isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
  if (!validIds.length || !isDbReady()) return {};
  const counts = await AnnouncementComment.aggregate([
    { $match: { announcementId: { $in: validIds } } },
    { $group: { _id: "$announcementId", count: { $sum: 1 } } },
  ]);
  const map = {};
  for (const row of counts) {
    map[String(row._id)] = row.count || 0;
  }
  return map;
}

async function generateUniqueAnnouncerId() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const code = `ANN-${Math.floor(1000 + Math.random() * 8999)}`;
    const exists = await Announcer.findOne({ announcerId: code }, { _id: 1 }).lean();
    if (!exists) return code;
  }
  return `ANN-${Date.now().toString().slice(-5)}`;
}

async function getUserSubscriptionIds(username) {
  if (!username || !isDbReady()) return [];
  const subs = await NoticsSubscription.find(
    { subscriberUsername: username },
    { announcerId: 1 },
  ).lean();
  return [...new Set(subs.map((s) => s.announcerId).filter(Boolean))];
}

function normalizePriority(value = "") {
  const clean = String(value || "").trim().toLowerCase();
  if (clean === "urgent") return "Urgent";
  if (clean === "important") return "Important";
  return "Normal";
}

function parseMetaInput(rawMeta, type, bodyObj = {}) {
  let meta = {};
  if (rawMeta && typeof rawMeta === "string") {
    try {
      const parsed = JSON.parse(rawMeta);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        meta = parsed;
      }
    } catch {
      meta = {};
    }
  } else if (rawMeta && typeof rawMeta === "object" && !Array.isArray(rawMeta)) {
    meta = { ...rawMeta };
  }

  const pick = (k) => String(meta[k] ?? bodyObj[k] ?? "").trim();
  const priority = normalizePriority(pick("priority"));

  if (type === "class") {
    return {
      priority,
      date: pick("date"),
      venue: pick("venue"),
      from: pick("from"),
      to: pick("to"),
      lecturer: pick("lecturer"),
      cohort: pick("cohort"),
    };
  }

  if (type === "cat" || type === "exam") {
    return {
      priority,
      date: pick("date"),
      time: pick("time") || pick("from"),
      venue: pick("venue"),
      duration: pick("duration"),
      cohort: pick("cohort"),
    };
  }

  if (type === "reminder" || type === "assignment") {
    return {
      priority,
      deadline: pick("deadline"),
      target: pick("target"),
      venue: pick("venue"),
    };
  }

  return { priority };
}

/* ── GET HANDLERS ─────────────────────────────────────────── */

export async function getNouncesState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const [announcerDoc, subDocs, itemDocs, announcerList] = await Promise.all([
      Announcer.findOne({ username }).lean(),
      NoticsSubscription.find({ subscriberUsername: username }, { announcerId: 1 }).lean(),
      Announcement.find({}).sort({ createdAt: -1, _id: -1 }).limit(80).lean(),
      Announcer.find({ isActive: true }).sort({ subscribersCount: -1, createdAt: -1 }).limit(40).lean(),
    ]);

    const subscriptions = [...new Set(subDocs.map((s) => s.announcerId).filter(Boolean))];
    const subSet = new Set(subscriptions);
    const commentsCountMap = await getCommentsCountMap(itemDocs.map((d) => d._id));
    const items = itemDocs.map((doc) => formatAnnouncementDoc(doc, username, commentsCountMap));
    const savedIds = items.filter((i) => i.isSaved).map((i) => i.id);
    const keptIds = items.filter((i) => i.isKept).map((i) => i.id);

    return res.json({
      success: true,
      announcerProfile: announcerDoc
        ? {
            announcerId: announcerDoc.announcerId,
            role: announcerDoc.role,
            dept: announcerDoc.dept,
            subscribersCount: announcerDoc.subscribersCount || 0,
            createdAt: announcerDoc.createdAt,
          }
        : null,
      subscriptions,
      savedIds,
      keptIds,
      items,
      announcers: announcerList.map((a) => formatAnnouncerDoc(a, username, subSet)),
    });
  } catch (err) {
    console.error("[nouncesController] getNouncesState error:", err);
    return res.status(500).json({ success: false, error: "Could not load Nounces state" });
  }
}

export async function listNounces(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const section = String(req.query?.section || "announcements").trim().toLowerCase();
    const category = String(req.query?.category || "all").trim().toLowerCase();
    const q = String(req.query?.q || "").trim();
    const onlySubscribed = req.query?.onlySubscribed === "true";
    const limitRaw = Number(req.query?.limit || 50);
    const limit = Number.isFinite(limitRaw) ? Math.max(1, Math.min(100, Math.floor(limitRaw))) : 50;

    const query = {};

    if (section === "timetables") {
      query.type = "timetable";
    } else if (section === "saved") {
      query.savedBy = username;
      if (category !== "all" && VALID_NOUNCE_TYPES.has(category)) {
        query.type = category;
      }
    } else {
      query.type = { $ne: "timetable" };
      if (section === "kept") {
        query.keptBy = username;
      }
      if (category !== "all" && VALID_NOUNCE_TYPES.has(category)) {
        query.type = category;
      }
    }

    if (onlySubscribed) {
      const subIds = await getUserSubscriptionIds(username);
      query.announcerId = { $in: subIds };
    }

    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      query.$or = [
        { title: rx },
        { body: rx },
        { authorUsername: rx },
        { announcerId: rx },
        { categoryTag: rx },
        { "meta.venue": rx },
        { "meta.lecturer": rx },
        { "meta.cohort": rx },
        { "meta.target": rx },
      ];
    }

    const docs = await Announcement.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit)
      .lean();

    const commentsCountMap = await getCommentsCountMap(docs.map((d) => d._id));
    return res.json({
      success: true,
      items: docs.map((d) => formatAnnouncementDoc(d, username, commentsCountMap)),
    });
  } catch (err) {
    console.error("[nouncesController] listNounces error:", err);
    return res.status(500).json({ success: false, error: "Could not fetch Nounces" });
  }
}

export async function listTimetables(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const q = String(req.query?.q || "").trim();
    const query = { type: "timetable" };
    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      query.$or = [{ title: rx }, { authorUsername: rx }, { announcerId: rx }];
    }

    const docs = await Announcement.find(query)
      .sort({ createdAt: -1, _id: -1 })
      .limit(40)
      .lean();

    return res.json({
      success: true,
      timetables: docs.map((d) => formatAnnouncementDoc(d, username)),
    });
  } catch (err) {
    console.error("[nouncesController] listTimetables error:", err);
    return res.status(500).json({ success: false, error: "Could not fetch timetables" });
  }
}

export async function searchAnnouncers(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const rawQ = String(req.query?.q || "").trim().replace(/^@/, "");
    const subIds = await getUserSubscriptionIds(username);
    const subSet = new Set(subIds);

    const query = { isActive: true };
    if (rawQ) {
      const rx = new RegExp(escapeRegex(rawQ), "i");
      query.$or = [
        { username: rx },
        { announcerId: rx },
        { role: rx },
        { dept: rx },
      ];
    }

    const docs = await Announcer.find(query)
      .sort({ subscribersCount: -1, createdAt: -1 })
      .limit(30)
      .lean();

    return res.json({
      success: true,
      announcers: docs.map((d) => formatAnnouncerDoc(d, username, subSet)),
    });
  } catch (err) {
    console.error("[nouncesController] searchAnnouncers error:", err);
    return res.status(500).json({ success: false, error: "Failed to search announcers" });
  }
}

/* ── POST / DELETE HANDLERS ──────────────────────────────── */

export async function activateAnnouncer(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const existing = await Announcer.findOne({ username }).lean();
    if (existing) {
      return res.json({
        success: true,
        alreadyActive: true,
        announcerProfile: {
          announcerId: existing.announcerId,
          role: existing.role,
          dept: existing.dept,
          subscribersCount: existing.subscribersCount || 0,
          createdAt: existing.createdAt,
        },
      });
    }

    const role =
      String(req.body?.role || "").trim().slice(0, 80) ||
      "Class / Community Announcer";
    const dept =
      String(req.body?.dept || "").trim().slice(0, 80) ||
      "MMUN Campus Channel";

    const [userDoc, announcerId] = await Promise.all([
      userModel.findOne({ username }, { _id: 1, profileLink: 1 }).lean(),
      generateUniqueAnnouncerId(),
    ]);

    const created = await Announcer.create({
      userId: userDoc?._id || null,
      username,
      announcerId,
      role,
      dept,
      avatar: userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png",
      subscribers: [],
      subscribersCount: 0,
    });

    return res.status(201).json({
      success: true,
      alreadyActive: false,
      announcerProfile: {
        announcerId: created.announcerId,
        role: created.role,
        dept: created.dept,
        subscribersCount: 0,
        createdAt: created.createdAt,
      },
    });
  } catch (err) {
    console.error("[nouncesController] activateAnnouncer error:", err);
    return res.status(500).json({ success: false, error: "Could not activate Announcer ID" });
  }
}

export async function subscribeToAnnouncer(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const rawTarget = String(
      req.body?.announcerId || req.params?.announcerId || req.body?.username || "",
    )
      .trim()
      .replace(/^@/, "");

    if (!rawTarget) {
      return res.status(400).json({ success: false, error: "Announcer ID or username is required." });
    }

    const target = await Announcer.findOne({
      $or: [
        { announcerId: new RegExp(`^${escapeRegex(rawTarget)}$`, "i") },
        { username: new RegExp(`^${escapeRegex(rawTarget)}$`, "i") },
      ],
    });

    if (!target) {
      return res.status(404).json({ success: false, error: "Announcer channel not found." });
    }

    if (target.username === username) {
      return res.status(400).json({ success: false, error: "You cannot subscribe to your own channel." });
    }

    await NoticsSubscription.updateOne(
      { subscriberUsername: username, announcerId: target.announcerId },
      {
        $setOnInsert: {
          subscriberUsername: username,
          announcerId: target.announcerId,
          announcerUsername: target.username,
        },
      },
      { upsert: true },
    );

    const updated = await Announcer.findOneAndUpdate(
      { _id: target._id },
      { $addToSet: { subscribers: username } },
      { new: true },
    );
    const count = Array.isArray(updated?.subscribers) ? updated.subscribers.length : 0;
    if (updated && updated.subscribersCount !== count) {
      await Announcer.updateOne({ _id: target._id }, { $set: { subscribersCount: count } });
    }

    const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    notifyNewSubscriber(username, target.username, target.announcerId, me?.profileLink);

    return res.json({
      success: true,
      subscribed: true,
      announcerId: target.announcerId,
      announcerUsername: target.username,
      subscribersCount: count,
    });
  } catch (err) {
    console.error("[nouncesController] subscribeToAnnouncer error:", err);
    return res.status(500).json({ success: false, error: "Could not subscribe to announcer" });
  }
}

export async function unsubscribeFromAnnouncer(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const announcerId = String(req.params?.announcerId || req.body?.announcerId || "").trim();
    if (!announcerId) {
      return res.status(400).json({ success: false, error: "Announcer ID is required." });
    }

    await NoticsSubscription.deleteOne({
      subscriberUsername: username,
      announcerId,
    });

    const updated = await Announcer.findOneAndUpdate(
      { announcerId },
      { $pull: { subscribers: username } },
      { new: true },
    );
    const count = Array.isArray(updated?.subscribers) ? updated.subscribers.length : 0;
    if (updated && updated.subscribersCount !== count) {
      await Announcer.updateOne({ _id: updated._id }, { $set: { subscribersCount: count } });
    }

    return res.json({
      success: true,
      subscribed: false,
      announcerId,
      subscribersCount: count,
    });
  } catch (err) {
    console.error("[nouncesController] unsubscribeFromAnnouncer error:", err);
    return res.status(500).json({ success: false, error: "Could not unsubscribe" });
  }
}

export async function createNounce(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const announcerDoc = await Announcer.findOne({ username }).lean();
    if (!announcerDoc) {
      return res.status(403).json({
        success: false,
        error: "Activate your Announcer ID first before publishing.",
      });
    }

    const b = req.body || {};
    const type = String(b.type || "class").trim().toLowerCase();
    if (!VALID_NOUNCE_TYPES.has(type)) {
      return res.status(400).json({ success: false, error: "Invalid announcement type." });
    }

    const title = sanitizeText(b.title || "", 160);
    const body = sanitizeText(b.body || "", 3000);

    if (title.length > 160) {
      return res.status(400).json({ success: false, error: "Title must be 160 characters or less." });
    }

    const meta = parseMetaInput(b.meta, type, b);

    let imageUrl = "";
    if (req.file) {
      const uploaded = await uploadFilesToImageKit([req.file], {
        folder: type === "timetable" ? "/timetables" : "/nounces",
        fileNamePrefix: type,
        maxFiles: 1,
      });
      imageUrl = uploaded[0]?.url || "";
    } else if (typeof b.image === "string" && b.image.trim()) {
      const candidate = b.image.trim();
      if (/^https?:\/\//i.test(candidate) || candidate.startsWith("/")) {
        imageUrl = candidate;
      } else if (/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(candidate) && candidate.length <= 2_000_000) {
        imageUrl = candidate;
      }
    }

    if (type === "timetable" && !imageUrl) {
      return res.status(400).json({
        success: false,
        error: "Please upload the timetable image.",
      });
    }

    if (type !== "timetable" && !body && !title && !imageUrl) {
      return res.status(400).json({
        success: false,
        error: "Please write a description or title to post.",
      });
    }

    const userDoc = await userModel
      .findOne({ username }, { _id: 1, profileLink: 1 })
      .lean();
    const authorAvatar =
      userDoc?.profileLink ||
      announcerDoc.avatar ||
      req.user.profileLink ||
      "/Assets/media/defaultProfile.png";

    const catchy = buildCatchyAnnouncementCopy(
      {
        type,
        title,
        body,
        meta,
        authorUsername: username,
        announcerId: announcerDoc.announcerId,
      },
      announcerDoc.role,
    );

    const endsAtRaw = meta.deadline || meta.date || b.endsAt || null;
    const parsedEnd = endsAtRaw ? new Date(endsAtRaw) : null;
    const validEndsAt =
      parsedEnd && !Number.isNaN(parsedEnd.getTime()) ? parsedEnd : null;

    const createdDoc = await Announcement.create({
      type,
      title,
      body: type === "timetable" ? "" : body,
      image: imageUrl,
      author: userDoc?._id || null,
      authorUsername: username,
      authorAvatar,
      announcerId: announcerDoc.announcerId,
      categoryTag: catchy.catchyTag,
      meta,
      endsAt: validEndsAt,
      savedBy: [],
      keptBy: [],
      notifiedAt: new Date(),
    });

    if (type === "timetable") {
      await Timetable.create({
        title: title || "Campus Timetable",
        description: body || "",
        image: imageUrl,
        runsTill: validEndsAt,
        author: userDoc?._id || null,
        authorUsername: username,
        authorAvatar,
        announcerId: announcerDoc.announcerId,
        announcementRef: createdDoc._id,
      }).catch((err) => console.warn("[nouncesController] Timetable sync warning:", err.message));
    }

    const notifyResult = await notifyAnnouncementSubscribers(createdDoc, announcerDoc);

    return res.status(201).json({
      success: true,
      item: formatAnnouncementDoc(createdDoc, username),
      notified: notifyResult,
    });
  } catch (err) {
    console.error("[nouncesController] createNounce error:", err);
    return res.status(500).json({ success: false, error: "Could not publish announcement" });
  }
}

export async function toggleSaveNounce(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid announcement ID" });
    }

    const username = req.user.username.trim();
    const shouldSave = req.method === "POST";
    const update = shouldSave
      ? { $addToSet: { savedBy: username } }
      : { $pull: { savedBy: username } };

    const updated = await Announcement.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ success: false, error: "Announcement not found" });
    }

    return res.json({
      success: true,
      id: String(updated._id),
      isSaved: (updated.savedBy || []).includes(username),
    });
  } catch (err) {
    console.error("[nouncesController] toggleSaveNounce error:", err);
    return res.status(500).json({ success: false, error: "Could not update saved state" });
  }
}

export async function toggleKeepNounce(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id || req.params.announcementId;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid announcement ID" });
    }

    const username = req.user.username.trim();
    const shouldKeep = req.method === "POST";
    const update = shouldKeep
      ? { $addToSet: { keptBy: username } }
      : { $pull: { keptBy: username } };

    const updated = await Announcement.findByIdAndUpdate(id, update, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ success: false, error: "Announcement not found" });
    }

    return res.json({
      success: true,
      id: String(updated._id),
      isKept: (updated.keptBy || []).includes(username),
    });
  } catch (err) {
    console.error("[nouncesController] toggleKeepNounce error:", err);
    return res.status(500).json({ success: false, error: "Could not update kept state" });
  }
}

export async function deleteNounce(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid announcement ID" });
    }

    const username = req.user.username.trim();
    const doc = await Announcement.findById(id);
    if (!doc) {
      return res.status(404).json({ success: false, error: "Announcement not found" });
    }

    if (doc.authorUsername !== username) {
      return res.status(403).json({ success: false, error: "You can only delete your own notices." });
    }

    await Promise.all([
      Announcement.deleteOne({ _id: doc._id }),
      AnnouncementComment.deleteMany({ announcementId: doc._id }),
      Timetable.deleteMany({ announcementRef: doc._id }),
    ]);

    return res.json({ success: true, id: String(doc._id) });
  } catch (err) {
    console.error("[nouncesController] deleteNounce error:", err);
    return res.status(500).json({ success: false, error: "Could not delete announcement" });
  }
}

/* ── COMMENT SYSTEM (Comments, Replies, Likes, Delete) ──── */

function formatCommentDoc(doc, currentUsername = "", avatarMap = {}) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const likedBy = Array.isArray(obj.likedBy) ? obj.likedBy : [];
  const author = String(obj.authorUsername || "").trim();
  return {
    id: String(obj._id || obj.id || ""),
    announcementId: String(obj.announcementId || ""),
    parentId: obj.parentId ? String(obj.parentId) : null,
    authorUsername: author || "Student",
    authorAvatar: avatarMap[author] || obj.authorAvatar || "/Assets/media/defaultProfile.png",
    body: obj.body || "",
    likesCount: likedBy.length,
    hasLiked: currentUsername ? likedBy.includes(currentUsername) : false,
    isMine: Boolean(currentUsername && author === currentUsername),
    createdLabel: formatRelativeTime(obj.createdAt),
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    replies: [],
  };
}

export async function listNounceComments(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid announcement ID" });
    }

    const username = req.user.username.trim();
    const docs = await AnnouncementComment.find({ announcementId: id })
      .sort({ createdAt: 1, _id: 1 })
      .limit(200)
      .lean();

    const authors = [...new Set(docs.map((d) => String(d.authorUsername || "").trim()).filter(Boolean))];
    const users = authors.length
      ? await userModel.find({ username: { $in: authors } }, { username: 1, profileLink: 1 }).lean()
      : [];
    const avatarMap = {};
    for (const u of users) {
      if (u.profileLink) avatarMap[u.username] = u.profileLink;
    }

    const formatted = docs.map((d) => formatCommentDoc(d, username, avatarMap));
    const byId = new Map(formatted.map((c) => [c.id, c]));
    const roots = [];

    for (const c of formatted) {
      if (c.parentId && byId.has(c.parentId)) {
        // Attach nested reply to top-level parent so thread stays legible on mobile
        let rootTarget = byId.get(c.parentId);
        if (rootTarget.parentId && byId.has(rootTarget.parentId)) {
          c.replyToUsername = rootTarget.authorUsername;
          rootTarget = byId.get(rootTarget.parentId);
        }
        rootTarget.replies.push(c);
      } else {
        roots.push(c);
      }
    }

    return res.json({
      success: true,
      announcementId: id,
      totalCount: formatted.length,
      comments: roots,
    });
  } catch (err) {
    console.error("[nouncesController] listNounceComments error:", err);
    return res.status(500).json({ success: false, error: "Could not load comments" });
  }
}

export async function createNounceComment(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const announcementId = req.params.id;
    if (!isValidObjectId(announcementId)) {
      return res.status(400).json({ success: false, error: "Invalid announcement ID" });
    }

    const username = req.user.username.trim();
    const body = sanitizeText(req.body?.body || "", 1000);
    if (!body) {
      return res.status(400).json({ success: false, error: "Comment cannot be empty." });
    }

    const parentIdRaw = String(req.body?.parentId || "").trim();
    const parentId = parentIdRaw && isValidObjectId(parentIdRaw) ? parentIdRaw : null;

    const [announcement, userDoc, parentComment] = await Promise.all([
      Announcement.findById(announcementId).lean(),
      userModel.findOne({ username }, { profileLink: 1 }).lean(),
      parentId ? AnnouncementComment.findOne({ _id: parentId, announcementId }).lean() : Promise.resolve(null),
    ]);

    if (!announcement) {
      return res.status(404).json({ success: false, error: "Announcement not found" });
    }
    if (parentId && !parentComment) {
      return res.status(404).json({ success: false, error: "Parent comment not found" });
    }

    const avatar = userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png";
    const created = await AnnouncementComment.create({
      announcementId,
      parentId: parentComment ? parentComment._id : null,
      authorUsername: username,
      authorAvatar: avatar,
      body,
      likedBy: [],
      likesCount: 0,
    });

    const totalCount = await AnnouncementComment.countDocuments({ announcementId });

    if (parentComment) {
      notifyNounceCommentReply({
        announcement,
        parentComment,
        reply: created,
        actorUsername: username,
        actorAvatar: avatar,
      });
    } else {
      notifyNounceComment({
        announcement,
        comment: created,
        actorUsername: username,
        actorAvatar: avatar,
      });
    }

    return res.status(201).json({
      success: true,
      comment: formatCommentDoc(created, username, { [username]: avatar }),
      totalCount,
    });
  } catch (err) {
    console.error("[nouncesController] createNounceComment error:", err);
    return res.status(500).json({ success: false, error: "Could not post comment" });
  }
}

export async function toggleLikeNounceComment(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const commentId = req.params.commentId;
    if (!isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid comment ID" });
    }

    const username = req.user.username.trim();
    const existing = await AnnouncementComment.findById(commentId);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Comment not found" });
    }

    const alreadyLiked = (existing.likedBy || []).includes(username);
    if (alreadyLiked) {
      existing.likedBy = existing.likedBy.filter((u) => u !== username);
    } else {
      existing.likedBy.push(username);
    }
    existing.likesCount = existing.likedBy.length;
    await existing.save();

    if (!alreadyLiked) {
      const [announcement, me] = await Promise.all([
        Announcement.findById(existing.announcementId, { title: 1, body: 1 }).lean(),
        userModel.findOne({ username }, { profileLink: 1 }).lean(),
      ]);
      notifyNounceCommentLike({
        announcement,
        comment: existing,
        actorUsername: username,
        actorAvatar: me?.profileLink || "",
      });
    }

    return res.json({
      success: true,
      id: String(existing._id),
      hasLiked: !alreadyLiked,
      likesCount: existing.likesCount,
    });
  } catch (err) {
    console.error("[nouncesController] toggleLikeNounceComment error:", err);
    return res.status(500).json({ success: false, error: "Could not update comment like" });
  }
}

export async function deleteNounceComment(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const commentId = req.params.commentId;
    if (!isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid comment ID" });
    }

    const username = req.user.username.trim();
    const comment = await AnnouncementComment.findById(commentId).lean();
    if (!comment) {
      return res.status(404).json({ success: false, error: "Comment not found" });
    }

    const [announcement, me] = await Promise.all([
      Announcement.findById(comment.announcementId, { authorUsername: 1 }).lean(),
      userModel.findOne({ username }, { Role: 1 }).lean(),
    ]);
    const isAdmin = ["Founder", "Admin"].includes(String(me?.Role || "").trim());
    const canDelete =
      comment.authorUsername === username ||
      announcement?.authorUsername === username ||
      isAdmin;

    if (!canDelete) {
      return res.status(403).json({ success: false, error: "You cannot delete this comment." });
    }

    await AnnouncementComment.deleteMany({
      $or: [{ _id: comment._id }, { parentId: comment._id }],
    });
    const totalCount = await AnnouncementComment.countDocuments({
      announcementId: comment.announcementId,
    });

    return res.json({
      success: true,
      id: String(comment._id),
      announcementId: String(comment.announcementId),
      totalCount,
    });
  } catch (err) {
    console.error("[nouncesController] deleteNounceComment error:", err);
    return res.status(500).json({ success: false, error: "Could not delete comment" });
  }
}
