import mongoose from "mongoose";
import { Arena, userModel } from "../../../models/models.js";

const DEFAULT_ARENA_LIMIT = 10;
const MAX_ARENA_LIMIT = 25;
const MAX_SEEN_IDS = 300;
const CANDIDATE_MULTIPLIER = 4;

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function parseSeenArenaIds(raw) {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const unique = [];
  const seenSet = new Set();
  for (let i = Math.max(0, arr.length - MAX_SEEN_IDS); i < arr.length; i++) {
    const id = String(arr[i] || "").trim();
    if (mongoose.Types.ObjectId.isValid(id) && !seenSet.has(id)) {
      seenSet.add(id);
      unique.push(new mongoose.Types.ObjectId(id));
    }
  }
  return unique;
}

export function scoreArena(doc, signals = {}, nowMs = Date.now()) {
  const ts = doc?.createdAt || doc?.date;
  const ageHours = ts
    ? Math.max(0, (nowMs - new Date(ts).getTime()) / 3600000)
    : 720;

  const freshness = 110 / Math.pow(ageHours + 2, 1.12);

  const likes = Number(signals.likes || 0);
  const attendees = Number(signals.attendees || 0);
  const views = Number(signals.views || 0);
  const engagementRaw = likes * 3 + attendees * 4 + views * 0.15;
  const engagement = Math.log1p(Math.max(0, engagementRaw)) * 11;

  const mediaBonus = signals.hasMedia ? 4 : 0;
  const sameInstitutionBonus = signals.sameInstitution ? 14 : 0;

  let upcomingBonus = 0;
  if (signals.eventDate) {
    const hoursUntil = (new Date(signals.eventDate).getTime() - nowMs) / 3600000;
    if (hoursUntil >= -2 && hoursUntil <= 168) {
      upcomingBonus = 18;
    }
  }

  const cancelledPenalty = doc?.status === "cancelled" ? -45 : 0;
  const jitter = Math.random() * 2.5;
  return freshness + engagement + mediaBonus + sameInstitutionBonus + upcomingBonus + cancelledPenalty + jitter;
}

export function applyArenaHostDiversity(sortedArenas, limit) {
  if (!Array.isArray(sortedArenas) || sortedArenas.length <= limit) {
    return (sortedArenas || []).slice(0, limit);
  }

  const remaining = sortedArenas.slice();
  const picked = [];
  let lastHost = "";
  let consecutiveSame = 0;

  while (picked.length < limit && remaining.length > 0) {
    let chosenIdx = 0;
    if (lastHost && consecutiveSame >= 1) {
      const altIdx = remaining.findIndex(
        (item) => String(item.host || "").trim() !== lastHost
      );
      if (altIdx !== -1 && altIdx < 6) {
        chosenIdx = altIdx;
      }
    }

    const [chosen] = remaining.splice(chosenIdx, 1);
    const host = String(chosen.host || "").trim();
    if (host && host === lastHost) {
      consecutiveSame += 1;
    } else {
      lastHost = host;
      consecutiveSame = 1;
    }
    picked.push(chosen);
  }

  return picked;
}

function formatArenaDoc(doc, currentUsername, hostPicMap = {}) {
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const attendees = Array.isArray(obj.attendees) ? obj.attendees : [];
  const joinRequests = Array.isArray(obj.joinRequests) ? obj.joinRequests : [];
  const inspiredBy = Array.isArray(obj.inspiredBy) ? obj.inspiredBy : [];
  const images =
    Array.isArray(obj.images) && obj.images.length
      ? obj.images.filter(Boolean)
      : obj.image
        ? [obj.image]
        : [];
  const hostName = obj.host ? String(obj.host).trim() : "";
  const updates = Array.isArray(obj.updates)
    ? obj.updates.slice(-10).map((u) => ({
        message: u.message || "",
        author: u.author || hostName,
        createdAt: u.createdAt || null,
      }))
    : [];
  const rawMode = String(obj.joinMode || "free").trim().toLowerCase();
  const joinMode = ["free", "amount", "request"].includes(rawMode) ? rawMode : "free";
  const joinFee = joinMode === "amount" ? String(obj.joinFee || "").trim() : "";

  return {
    _id: String(obj._id),
    title: obj.title || "",
    desc: obj.desc || "",
    description: obj.desc || "",
    images,
    image: images[0] || "",
    date: obj.date || null,
    timeFrom: obj.timeFrom || "",
    timeTo: obj.timeTo || "",
    venue: obj.venue || "",
    targetAudience: obj.targetAudience || "",
    minAttendance: obj.minAttendance || "",
    joinBefore: obj.joinBefore || "",
    organizerType: obj.organizerType || "user",
    organizerName: obj.organizerName || "",
    joinMode,
    joinFee,
    status: obj.status || "active",
    cancelledReason: obj.cancelledReason || "",
    updates,
    hasSpecialGuests: Boolean(obj.hasSpecialGuests),
    specialGuests: Array.isArray(obj.specialGuests) ? obj.specialGuests : [],
    host: hostName,
    hostPic: hostPicMap[hostName] || obj.hostPic || "/Assets/media/defaultProfile.png",
    isHost: Boolean(currentUsername && hostName === currentUsername),
    joinedCount: attendees.length,
    requestsCount: joinRequests.length,
    likesCount: inspiredBy.length,
    attendees: attendees.length,
    inspired: inspiredBy.length,
    hasJoined: currentUsername ? attendees.includes(currentUsername) : false,
    hasRequested: currentUsername ? joinRequests.includes(currentUsername) : false,
    hasLiked: currentUsername ? inspiredBy.includes(currentUsername) : false,
    userInspired: currentUsername ? inspiredBy.includes(currentUsername) : false,
    views: obj.views || 0,
    createdAt: obj.createdAt || null,
  };
}

export { formatArenaDoc };

export async function fetchRankedArenasFeed({
  arenaModel = Arena,
  usersModel = userModel,
  req,
}) {
  const username = req.user?.username?.trim() || "";
  const { filter = "all", q = "" } = req.query || {};
  const rawLimit = Number(req.query?.limit ?? DEFAULT_ARENA_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(MAX_ARENA_LIMIT, Math.floor(rawLimit)))
    : DEFAULT_ARENA_LIMIT;

  const query = {};
  if (filter === "saved") {
    query.inspiredBy = username;
  } else if (filter === "attending") {
    query.attendees = username;
  } else if (filter === "hosting") {
    query.host = username;
  }

  const search = String(q || "").trim();
  if (search) {
    const rx = new RegExp(escapeRegex(search), "i");
    query.$or = [
      { title: rx },
      { desc: rx },
      { venue: rx },
      { host: rx },
      { organizerName: rx },
      { targetAudience: rx },
      { specialGuests: rx },
    ];
  }

  const seenObjectIds = parseSeenArenaIds(req.query?.seen);
  if (seenObjectIds.length > 0) {
    query._id = { $nin: seenObjectIds };
  }

  const candidateLimit = Math.max(limit + 1, limit * CANDIDATE_MULTIPLIER);
  const candidates = await arenaModel
    .find(query)
    .sort({ createdAt: -1, _id: -1 })
    .limit(candidateLimit)
    .lean();

  if (!candidates.length) {
    return {
      arenas: [],
      hasMore: false,
      nextCursor: null,
    };
  }

  const hostNames = [
    ...new Set(
      candidates
        .map((a) => (a.host ? String(a.host).trim() : ""))
        .filter(Boolean)
    ),
  ];
  const lookupNames = username
    ? [...new Set([...hostNames, username])]
    : hostNames;

  const users = lookupNames.length
    ? await usersModel
        .find(
          { username: { $in: lookupNames } },
          { username: 1, profileLink: 1, Institution: 1 }
        )
        .lean()
    : [];

  const hostPicMap = {};
  const hostInstMap = {};
  let viewerInst = "";
  for (const u of users) {
    const uname = String(u.username || "").trim();
    const inst = String(u.Institution || "").trim().toLowerCase();
    if (uname === username) viewerInst = inst;
    if (u.profileLink) hostPicMap[uname] = u.profileLink;
    if (inst) hostInstMap[uname] = inst;
  }

  const nowMs = Date.now();
  const scored = candidates.map((doc) => {
    const hostName = String(doc.host || "").trim();
    const hostInst = hostInstMap[hostName] || "";
    return {
      doc,
      score: scoreArena(
        doc,
        {
          likes: Array.isArray(doc.inspiredBy) ? doc.inspiredBy.length : 0,
          attendees: Array.isArray(doc.attendees) ? doc.attendees.length : 0,
          views: Number(doc.views || 0),
          hasMedia: Boolean(
            (Array.isArray(doc.images) && doc.images.length > 0) || doc.image
          ),
          sameInstitution: Boolean(viewerInst && hostInst && viewerInst === hostInst),
          eventDate: doc.date || null,
        },
        nowMs
      ),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = applyArenaHostDiversity(
    scored.map((entry) => entry.doc),
    limit
  );

  const hasMore = candidates.length > selected.length;
  const arenas = selected.map((doc) => formatArenaDoc(doc, username, hostPicMap));
  const lastDoc = selected[selected.length - 1];
  const nextCursor = hasMore && lastDoc ? String(lastDoc._id) : null;

  return {
    arenas,
    hasMore,
    nextCursor,
  };
}

export async function getArenasFeed(req, res) {
  try {
    const result = await fetchRankedArenasFeed({ req });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[arenasAlgorithm] Get Arenas Error:", err);
    return res.status(500).json({
      success: false,
      error: "Could not fetch arenas",
    });
  }
}
