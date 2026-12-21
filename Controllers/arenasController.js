import mongoose from "mongoose";
import { Arena, Notic, userModel } from "../models/models.js";
import { createPostHandler } from "./postingController.js";
import {
  fetchRankedArenasFeed,
  formatArenaDoc,
} from "./algorithms/posts/arenasAlgorithm.js";
import distributeAnnouncementToAll from "./notifications_pushers/notificationsDistributor.js";
import {
  notifyArenaApplicant,
  notifyArenaCreated,
  notifyArenaInspired,
  notifyArenaJoinDecision,
  notifyArenaJoinRequest,
  notifyArenaReminder,
  notifyArenaUpdated,
} from "./noticspagecontroller.js";
import { sanitizeText } from "../middlewares/validations.js";

const VALID_ORGANIZER_TYPES = new Set(["user", "club", "team", "admin"]);
const VALID_JOIN_MODES = new Set(["free", "amount", "request"]);

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function parseArenaDateTime(dateVal, timeStr = "") {
  if (!dateVal) return null;
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return null;

  const cleanTime = String(timeStr || "").trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(cleanTime);
  if (match) {
    const hours = Math.min(23, Math.max(0, Number(match[1])));
    const mins = Math.min(59, Math.max(0, Number(match[2])));
    d.setHours(hours, mins, 0, 0);
  } else {
    // Default event start to 09:00 local if only a date is supplied
    d.setHours(9, 0, 0, 0);
  }
  return d;
}

async function resolveManagerAccess(username, arena) {
  if (!arena || !username) return false;
  if (String(arena.host || "").trim() === username) return true;
  const userDoc = await userModel.findOne({ username }, { Role: 1 }).lean();
  const role = String(userDoc?.Role || "").trim();
  return role === "Founder" || role === "Admin";
}

async function buildHostPicMap(arenas = []) {
  const hosts = [
    ...new Set(
      arenas
        .map((a) => (a?.host ? String(a.host).trim() : ""))
        .filter(Boolean),
    ),
  ];
  if (!hosts.length) return {};
  const users = await userModel
    .find({ username: { $in: hosts } }, { username: 1, profileLink: 1 })
    .lean();
  const map = {};
  for (const u of users) {
    if (u.profileLink) map[u.username] = u.profileLink;
  }
  return map;
}

export async function listArenas(req, res) {
  try {
    startArenaReminderScheduler();
    const result = await fetchRankedArenasFeed({ req });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[arenasController] listArenas error:", err);
    return res.status(500).json({
      success: false,
      error: "Could not fetch arenas",
    });
  }
}

export const createArena = createPostHandler({
  model: Arena,
  folder: "/arenas",
  fileNamePrefix: "arena",
  maxFiles: 6,
  requiredFields: [
    { field: "title", label: "Arena title" },
    {
      field: "desc",
      label: "Event description",
      check: (val, body) => Boolean(String(val || body.description || "").trim()),
    },
  ],
  buildPayload: async (req, uploadedMedia) => {
    const b = req.body || {};
    const username = req.user.username.trim();
    const userDoc = await userModel
      .findOne({ username }, { profileLink: 1, Role: 1 })
      .lean();

    const rawGuests = b.specialGuests;
    const specialGuests = Array.isArray(rawGuests)
      ? rawGuests.map((g) => sanitizeText(g, 80)).filter(Boolean)
      : String(rawGuests || "")
          .split(",")
          .map((g) => sanitizeText(g, 80))
          .filter(Boolean);

    const hasSpecialGuests =
      b.hasSpecialGuests === true ||
      b.hasSpecialGuests === "true" ||
      specialGuests.length > 0;

    const parsedDate = b.date ? new Date(b.date) : null;
    const validDate =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

    let organizerType = String(b.organizerType || "user").trim().toLowerCase();
    if (!VALID_ORGANIZER_TYPES.has(organizerType)) organizerType = "user";
    if (
      organizerType === "admin" &&
      !["Admin", "Founder"].includes(String(userDoc?.Role || "").trim())
    ) {
      organizerType = "club";
    }

    const organizerName = sanitizeText(b.organizerName, 100);
    let joinMode = String(b.joinMode || "free").trim().toLowerCase();
    if (!VALID_JOIN_MODES.has(joinMode)) joinMode = "free";
    const joinFee = joinMode === "amount" ? sanitizeText(b.joinFee, 40) : "";
    const imageUrls = uploadedMedia.map((m) => m.url);

    return {
      title: sanitizeText(b.title, 140),
      desc: sanitizeText(b.desc || b.description, 2000),
      images: imageUrls,
      image: imageUrls[0] || "",
      date: validDate,
      timeFrom: sanitizeText(b.timeFrom, 20),
      timeTo: sanitizeText(b.timeTo, 20),
      venue: sanitizeText(b.venue, 140),
      targetAudience: sanitizeText(b.targetAudience, 140),
      minAttendance: sanitizeText(b.minAttendance, 40),
      joinBefore: sanitizeText(b.joinBefore, 80),
      organizerType,
      organizerName,
      joinMode,
      joinFee,
      status: "active",
      hasSpecialGuests,
      specialGuests: hasSpecialGuests ? specialGuests : [],
      host: username,
      hostPic: userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png",
      attendees: [],
      joinRequests: [],
      inspiredBy: [],
    };
  },
  afterCreate: (createdArena) => {
    distributeAnnouncementToAll(createdArena, {
      kind: "arena",
      includeCreator: true,
      cooldownMs: 0,
    });
    notifyArenaCreated(createdArena);
  },
  formatResponse: (doc, req) => formatArenaDoc(doc, req.user.username.trim()),
});

export async function searchArenas(req, res) {
  try {
    const username = req.user.username.trim();
    const { q = "" } = req.query;
    const search = String(q || "").trim();
    const query = search
      ? {
          $or: [
            { title: { $regex: escapeRegex(search), $options: "i" } },
            { desc: { $regex: escapeRegex(search), $options: "i" } },
            { venue: { $regex: escapeRegex(search), $options: "i" } },
            { host: { $regex: escapeRegex(search), $options: "i" } },
            { organizerName: { $regex: escapeRegex(search), $options: "i" } },
          ],
        }
      : {};
    const arenas = await Arena.find(query).sort({ createdAt: -1 }).limit(20).lean();
    const hostPicMap = await buildHostPicMap(arenas);
    return res.json(arenas.map((a) => formatArenaDoc(a, username, hostPicMap)));
  } catch (err) {
    console.error("[arenasController] searchArenas error:", err);
    return res.status(500).json({ error: "Search failed" });
  }
}

export async function getArenaDetail(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const arena = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $inc: { views: 1 } },
      { new: true },
    ).lean();
    if (!arena) return res.status(404).json({ error: "Arena not found" });
    const hostPicMap = await buildHostPicMap([arena]);
    const formatted = formatArenaDoc(arena, username, hostPicMap);

    const canManage = await resolveManagerAccess(username, arena);
    if (canManage) {
      const attendeesNames = Array.isArray(arena.attendees) ? arena.attendees : [];
      const users = attendeesNames.length
        ? await userModel
            .find(
              { username: { $in: attendeesNames } },
              { username: 1, profileLink: 1, Institution: 1, course: 1, year: 1 },
            )
            .lean()
        : [];
      const userMap = new Map(users.map((u) => [u.username, u]));
      formatted.attendeesRoster = attendeesNames.map((uname) => {
        const u = userMap.get(uname);
        return {
          username: uname,
          avatar: u?.profileLink || "/Assets/media/defaultProfile.png",
          institution: u?.Institution || "",
          course: u?.course || "",
          year: u?.year || "",
        };
      });
    }
    formatted.canManage = canManage;
    return res.json(formatted);
  } catch (err) {
    console.error("[arenasController] getArenaDetail error:", err);
    return res.status(500).json({ error: "Could not fetch arena" });
  }
}

export async function getArenaAttendees(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ success: false, error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const arena = await Arena.findById(req.params.arenaId).lean();
    if (!arena) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }
    const canManage = await resolveManagerAccess(username, arena);
    if (!canManage) {
      return res.status(403).json({ success: false, error: "Only the host can view the attendee roster." });
    }

    const attendeesNames = Array.isArray(arena.attendees) ? arena.attendees : [];
    const requestNames = Array.isArray(arena.joinRequests) ? arena.joinRequests : [];
    const allNames = [...new Set([...attendeesNames, ...requestNames].filter(Boolean))];
    const users = allNames.length
      ? await userModel
          .find(
            { username: { $in: allNames } },
            { username: 1, profileLink: 1, Institution: 1, course: 1, year: 1 },
          )
          .lean()
      : [];
    const userMap = new Map(users.map((u) => [u.username, u]));

    const mapRoster = (list) =>
      list.map((uname) => {
        const u = userMap.get(uname);
        return {
          username: uname,
          avatar: u?.profileLink || "/Assets/media/defaultProfile.png",
          institution: u?.Institution || "",
          course: u?.course || "",
          year: u?.year || "",
        };
      });

    const roster = mapRoster(attendeesNames);
    const pendingRequests = mapRoster(requestNames);

    return res.json({
      success: true,
      arenaId: String(arena._id),
      title: arena.title,
      count: roster.length,
      roster,
      pendingRequests,
    });
  } catch (err) {
    console.error("[arenasController] getArenaAttendees error:", err);
    return res.status(500).json({ success: false, error: "Could not load attendees" });
  }
}

export async function updateArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ success: false, error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const arena = await Arena.findById(req.params.arenaId);
    if (!arena) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }

    const canManage = await resolveManagerAccess(username, arena);
    if (!canManage) {
      return res.status(403).json({ success: false, error: "Only the host can edit this arena." });
    }

    const b = req.body || {};
    const prevStatus = arena.status || "active";
    const changes = [];

    if (typeof b.title === "string" && b.title.trim()) {
      const cleanTitle = sanitizeText(b.title, 140);
      if (cleanTitle !== arena.title) {
        arena.title = cleanTitle;
        changes.push("title");
      }
    }
    if (typeof b.desc === "string" || typeof b.description === "string") {
      const cleanDesc = sanitizeText(b.desc ?? b.description, 2000);
      if (cleanDesc) arena.desc = cleanDesc;
    }
    if (typeof b.venue === "string") {
      const cleanVenue = sanitizeText(b.venue, 140);
      if (cleanVenue !== arena.venue) {
        arena.venue = cleanVenue;
        changes.push(`venue (${cleanVenue || "TBD"})`);
      }
    }
    if (b.date !== undefined) {
      const parsedDate = b.date ? new Date(b.date) : null;
      if (parsedDate && !Number.isNaN(parsedDate.getTime())) {
        const oldIso = arena.date ? arena.date.toISOString().slice(0, 10) : "";
        const newIso = parsedDate.toISOString().slice(0, 10);
        if (oldIso !== newIso) {
          arena.date = parsedDate;
          arena.reminderNearSentAt = null;
          arena.reminderDaySentAt = null;
          changes.push(`date (${newIso})`);
        }
      }
    }
    if (typeof b.timeFrom === "string") {
      const cleanFrom = sanitizeText(b.timeFrom, 20);
      if (cleanFrom !== arena.timeFrom) {
        arena.timeFrom = cleanFrom;
        changes.push("start time");
      }
    }
    if (typeof b.timeTo === "string") {
      arena.timeTo = sanitizeText(b.timeTo, 20);
    }
    if (typeof b.targetAudience === "string") {
      arena.targetAudience = sanitizeText(b.targetAudience, 140);
    }
    if (typeof b.minAttendance === "string") {
      arena.minAttendance = sanitizeText(b.minAttendance, 40);
    }
    if (typeof b.joinBefore === "string") {
      arena.joinBefore = sanitizeText(b.joinBefore, 80);
    }
    if (typeof b.organizerType === "string") {
      const t = b.organizerType.trim().toLowerCase();
      if (VALID_ORGANIZER_TYPES.has(t)) {
        if (t === "admin") {
          const uDoc = await userModel.findOne({ username }, { Role: 1 }).lean();
          arena.organizerType = ["Admin", "Founder"].includes(uDoc?.Role) ? "admin" : "club";
        } else {
          arena.organizerType = t;
        }
      }
    }
    if (typeof b.organizerName === "string") {
      arena.organizerName = sanitizeText(b.organizerName, 100);
    }
    if (typeof b.joinMode === "string") {
      const nextMode = b.joinMode.trim().toLowerCase();
      if (VALID_JOIN_MODES.has(nextMode)) {
        arena.joinMode = nextMode;
        if (nextMode !== "amount") arena.joinFee = "";
      }
    }
    if (typeof b.joinFee === "string" && arena.joinMode === "amount") {
      arena.joinFee = sanitizeText(b.joinFee, 40);
    }
    if (typeof b.status === "string") {
      const nextStatus = b.status.trim().toLowerCase();
      if (nextStatus === "cancelled" || nextStatus === "active") {
        arena.status = nextStatus;
        if (nextStatus === "cancelled") {
          arena.cancelledReason = sanitizeText(b.cancelledReason || "", 240);
        } else {
          arena.cancelledReason = "";
        }
      }
    }

    const statusChanged = arena.status !== prevStatus;
    let notifySummary = "";
    if (statusChanged && arena.status === "cancelled") {
      notifySummary = arena.cancelledReason
        ? `Cancelled: ${arena.cancelledReason}`
        : `This event has been cancelled by @${username}.`;
      arena.updates.push({
        message: notifySummary,
        author: username,
        createdAt: new Date(),
      });
    } else if (statusChanged && arena.status === "active") {
      notifySummary = `Good news — "${arena.title}" has been reopened!`;
      arena.updates.push({
        message: notifySummary,
        author: username,
        createdAt: new Date(),
      });
    } else if (changes.length > 0) {
      notifySummary = `Updated ${changes.join(", ")}.`;
      arena.updates.push({
        message: notifySummary,
        author: username,
        createdAt: new Date(),
      });
    }

    await arena.save();
    const hostPicMap = await buildHostPicMap([arena]);

    let notified = null;
    if (notifySummary) {
      notified = await notifyArenaUpdated({
        arena,
        actorUsername: username,
        summary: notifySummary,
        status: arena.status === "cancelled" ? "cancelled" : "updated",
      });
    }

    return res.json({
      success: true,
      arena: formatArenaDoc(arena, username, hostPicMap),
      notified,
    });
  } catch (err) {
    console.error("[arenasController] updateArena error:", err);
    return res.status(500).json({ success: false, error: "Could not update arena" });
  }
}

export async function postArenaAnnouncement(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ success: false, error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const message = sanitizeText(req.body?.message, 500);
    if (!message) {
      return res.status(400).json({ success: false, error: "Update message is required." });
    }

    const arena = await Arena.findById(req.params.arenaId);
    if (!arena) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }
    const canManage = await resolveManagerAccess(username, arena);
    if (!canManage) {
      return res.status(403).json({ success: false, error: "Only the host can post attendee updates." });
    }

    arena.updates.push({
      message,
      author: username,
      createdAt: new Date(),
    });
    if (arena.updates.length > 30) {
      arena.updates = arena.updates.slice(-30);
    }
    await arena.save();

    const notifyResult = await notifyArenaUpdated({
      arena,
      actorUsername: username,
      summary: message,
      status: "blast",
    });

    const hostPicMap = await buildHostPicMap([arena]);
    return res.json({
      success: true,
      arena: formatArenaDoc(arena, username, hostPicMap),
      notified: notifyResult,
    });
  } catch (err) {
    console.error("[arenasController] postArenaAnnouncement error:", err);
    return res.status(500).json({ success: false, error: "Could not broadcast update" });
  }
}

export async function deleteArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ success: false, error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const arena = await Arena.findById(req.params.arenaId).lean();
    if (!arena) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }

    const canManage = await resolveManagerAccess(username, arena);
    if (!canManage) {
      return res.status(403).json({ success: false, error: "Only the host can delete this arena." });
    }

    await Promise.all([
      Arena.deleteOne({ _id: arena._id }),
      Notic.deleteMany({ targetType: "arena", targetId: String(arena._id) }).catch(() => {}),
    ]);

    return res.json({ success: true, arenaId: String(arena._id) });
  } catch (err) {
    console.error("[arenasController] deleteArena error:", err);
    return res.status(500).json({ success: false, error: "Could not delete arena" });
  }
}

export async function joinArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const existing = await Arena.findById(req.params.arenaId, {
      status: 1,
      joinMode: 1,
      attendees: 1,
      host: 1,
    }).lean();
    if (!existing) return res.status(404).json({ error: "Arena not found" });
    if (existing.status === "cancelled") {
      return res.status(400).json({ error: "This Arena event was cancelled by the host." });
    }

    const alreadyJoined = Array.isArray(existing.attendees) && existing.attendees.includes(username);
    if (existing.joinMode === "request" && !alreadyJoined && existing.host !== username) {
      const updatedReq = await Arena.findByIdAndUpdate(
        req.params.arenaId,
        { $addToSet: { joinRequests: username } },
        { new: true },
      ).lean();
      if (!updatedReq) return res.status(404).json({ error: "Arena not found" });

      notifyArenaJoinRequest({
        arena: updatedReq,
        applicantUsername: username,
        applicantAvatar: req.user.profileLink || "",
      });

      return res.json({
        message: "Join request sent",
        joined: false,
        requested: true,
        joinedCount: (updatedReq.attendees || []).length,
        requestsCount: (updatedReq.joinRequests || []).length,
      });
    }

    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      {
        $addToSet: { attendees: username },
        $pull: { joinRequests: username },
      },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });

    notifyArenaApplicant({
      arena: updated,
      applicantUsername: username,
      applicantAvatar: req.user.profileLink || "",
    });

    return res.json({
      message: "Joined",
      joined: true,
      requested: false,
      joinedCount: (updated.attendees || []).length,
      requestsCount: (updated.joinRequests || []).length,
    });
  } catch (err) {
    console.error("[arenasController] joinArena error:", err);
    return res.status(500).json({ error: "Could not join arena" });
  }
}

export async function leaveArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $pull: { attendees: username, joinRequests: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    return res.json({
      message: "Left",
      joined: false,
      requested: false,
      joinedCount: (updated.attendees || []).length,
      requestsCount: (updated.joinRequests || []).length,
    });
  } catch (err) {
    console.error("[arenasController] leaveArena error:", err);
    return res.status(500).json({ error: "Could not leave arena" });
  }
}

export async function respondArenaJoinRequest(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ success: false, error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const targetUser = sanitizeText(req.params.targetUser || "", 80);
    const decision = String(req.body?.decision || "").trim().toLowerCase();
    if (!targetUser || !["approve", "decline"].includes(decision)) {
      return res.status(400).json({ success: false, error: "Invalid request decision." });
    }

    const arena = await Arena.findById(req.params.arenaId);
    if (!arena) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }
    const canManage = await resolveManagerAccess(username, arena);
    if (!canManage) {
      return res.status(403).json({ success: false, error: "Only the host can manage join requests." });
    }

    const updateOp =
      decision === "approve"
        ? { $pull: { joinRequests: targetUser }, $addToSet: { attendees: targetUser } }
        : { $pull: { joinRequests: targetUser } };

    const updated = await Arena.findByIdAndUpdate(req.params.arenaId, updateOp, { new: true }).lean();
    if (!updated) {
      return res.status(404).json({ success: false, error: "Arena not found" });
    }

    await notifyArenaJoinDecision({
      arena: updated,
      targetUsername: targetUser,
      approved: decision === "approve",
    });

    return res.json({
      success: true,
      decision,
      targetUser,
      joinedCount: (updated.attendees || []).length,
      requestsCount: (updated.joinRequests || []).length,
    });
  } catch (err) {
    console.error("[arenasController] respondArenaJoinRequest error:", err);
    return res.status(500).json({ success: false, error: "Could not process join request" });
  }
}

export async function inspireArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $addToSet: { inspiredBy: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });

    notifyArenaInspired({
      arena: updated,
      actorUsername: username,
      actorAvatar: req.user.profileLink || "",
    });

    return res.json({
      message: "Inspired",
      liked: true,
      likesCount: (updated.inspiredBy || []).length,
    });
  } catch (err) {
    console.error("[arenasController] inspireArena error:", err);
    return res.status(500).json({ error: "Could not inspire" });
  }
}

export async function uninspireArena(req, res) {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $pull: { inspiredBy: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    return res.json({
      message: "Uninspired",
      liked: false,
      likesCount: (updated.inspiredBy || []).length,
    });
  } catch (err) {
    console.error("[arenasController] uninspireArena error:", err);
    return res.status(500).json({ error: "Could not un-inspire" });
  }
}

/* ── Automated Event Reminder Scheduler (24h Before & Day-Of) ── */
let reminderTimerStarted = false;
let reminderSweepRunning = false;

export async function runDueArenaReminders() {
  if (mongoose.connection.readyState !== 1 || reminderSweepRunning) return;
  reminderSweepRunning = true;
  try {
    const now = Date.now();
    const windowStart = new Date(now - 24 * 60 * 60 * 1000);
    const windowEnd = new Date(now + 28 * 60 * 60 * 1000);

    const candidates = await Arena.find({
      status: { $ne: "cancelled" },
      date: { $gte: windowStart, $lte: windowEnd },
      $or: [{ reminderNearSentAt: null }, { reminderDaySentAt: null }],
    })
      .limit(50)
      .lean();

    for (const arena of candidates) {
      const eventStart = parseArenaDateTime(arena.date, arena.timeFrom);
      if (!eventStart) continue;

      const diffMs = eventStart.getTime() - now;
      const diffHours = diffMs / 3600000;

      // Day-of / Starting soon (from 4 hours before up to 2 hours after start)
      if (!arena.reminderDaySentAt && diffHours <= 4 && diffHours >= -2) {
        const claimed = await Arena.findOneAndUpdate(
          { _id: arena._id, reminderDaySentAt: null },
          { $set: { reminderDaySentAt: new Date() } },
          { new: true },
        ).lean();
        if (claimed) {
          await notifyArenaReminder({ arena: claimed, stage: "day_of" });
        }
        continue;
      }

      // Upcoming 24h reminder (between 4h and 26h before event start)
      if (!arena.reminderNearSentAt && diffHours > 4 && diffHours <= 26) {
        const claimed = await Arena.findOneAndUpdate(
          { _id: arena._id, reminderNearSentAt: null },
          { $set: { reminderNearSentAt: new Date() } },
          { new: true },
        ).lean();
        if (claimed) {
          await notifyArenaReminder({ arena: claimed, stage: "24h" });
        }
      }
    }
  } catch (err) {
    console.warn("[arenasController] runDueArenaReminders warning:", err.message);
  } finally {
    reminderSweepRunning = false;
  }
}

export function startArenaReminderScheduler() {
  if (reminderTimerStarted) return;
  reminderTimerStarted = true;
  setTimeout(() => {
    runDueArenaReminders().catch(() => {});
  }, 12000);
  const timer = setInterval(() => {
    runDueArenaReminders().catch(() => {});
  }, 5 * 60 * 1000);
  if (typeof timer.unref === "function") timer.unref();
}
