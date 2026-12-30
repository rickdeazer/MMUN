import crypto from "crypto";
import mongoose from "mongoose";
import {
  Posts,
  postComments,
  userModel,
  followers,
} from "../../../models/models.js";
import {
  applyVideoCdnUrl,
  canBackfillRemoteVideo,
  enqueuePostVideoTranscode,
} from "../../videoStreamingController.js";
import { isR2Configured } from "../../r2Storage.js";
import { serializeWeightedLikeState } from "../../../utils/weightedLikeHelper.js";

const DEFAULT_POST_LIMIT = 8;
const MAX_POST_LIMIT = 25;
const MAX_SESSION_SEEN_IDS = 600;
const MAX_HISTORY_SEEN_IDS = 180;
const MAX_REEL_WATCHED_IDS = 240;
const MAX_REEL_LIKED_IDS = 160;
const MAX_PREF_MAP_KEYS = 60;
const TRENDING_WINDOW_DAYS = 14;
const VIDEO_FILE_REGEX = /\.(mp4|webm|ogg|mov|m4v|m3u8)(\?.*)?$/i;
const STOP_WORDS = new Set([
  "this", "that", "with", "from", "have", "just", "your", "they", "what",
  "when", "where", "which", "will", "about", "there", "their", "been",
  "were", "here", "more", "some", "like", "very", "into", "than", "then",
  "also", "only", "campus", "mmun", "video", "reel", "post", "today",
]);

export function parseSeenPostIds(raw, maxCount = MAX_SESSION_SEEN_IDS) {
  if (!raw) return [];
  const arr = Array.isArray(raw)
    ? raw
    : String(raw)
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

  const unique = [];
  const seenSet = new Set();
  for (let i = Math.max(0, arr.length - maxCount); i < arr.length; i++) {
    const id = String(arr[i] || "").trim();
    if (mongoose.Types.ObjectId.isValid(id) && !seenSet.has(id)) {
      seenSet.add(id);
      unique.push(new mongoose.Types.ObjectId(id));
    }
  }
  return unique;
}

/**
 * Lightweight deterministic per-user + time-window hash (0..1)
 * so two users get distinct feed variations and reopening rotates ties.
 */
function userPostSeed01(viewerUsername, postIdStr, nowMs = Date.now()) {
  const bucket = Math.floor(nowMs / (30 * 60 * 1000)); // rotates every 30 min
  const str = `${viewerUsername || "anon"}:${postIdStr}:${bucket}`;
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

export function scorePost(doc, signals = {}, nowMs = Date.now()) {
  const ts = doc?.date || doc?.createdAt;
  const ageHours = ts
    ? Math.max(0, (nowMs - new Date(ts).getTime()) / 3600000)
    : 720;

  // 1. Freshness gravity
  const freshness = 95 / Math.pow(ageHours + 2, 1.1);

  // 2. Engagement velocity (trending momentum, not static lifetime score)
  const likes = Number(signals.likes || 0);
  const comments = Number(signals.comments || 0);
  const velocityRaw = (likes * 3 + comments * 4.5) / Math.pow(ageHours + 2, 0.75);
  const trendingVelocity = Math.log1p(Math.max(0, velocityRaw)) * 13;

  // 3. Per-user behavioral & social affinity
  const followingBoost = signals.isFollowing ? 28 : 0;
  const creatorAffinityBoost = Math.min(24, Number(signals.creatorAffinity || 0) * 6);
  const ownFreshBoost = signals.isOwnFreshPost ? 35 : 0;

  // 4. Campus cohort & content quality signals
  const institutionBoost = signals.sameInstitution ? 11 : 0;
  const courseBoost = signals.sameCourse ? 7 : 0;
  const yearBoost = signals.sameYear ? 3 : 0;
  const mediaBonus = signals.hasMedia ? 4 : 0;

  // 5. Cross-session unseen priority (seen fallback is heavily demoted)
  const seenPenalty = signals.previouslySeen ? -55 : 0;

  // 6. Per-user + half-hour rotation tie-breaker + tiny jitter
  const userVariety = Number(signals.userVariety01 || 0) * 5.5 + Math.random() * 1.5;

  return (
    freshness +
    trendingVelocity +
    followingBoost +
    creatorAffinityBoost +
    ownFreshBoost +
    institutionBoost +
    courseBoost +
    yearBoost +
    mediaBonus +
    seenPenalty +
    userVariety
  );
}

export function applyPostDiversityAndExploration(scoredEntries, limit, nowMs = Date.now()) {
  if (!Array.isArray(scoredEntries) || scoredEntries.length === 0) return [];

  const remaining = scoredEntries.slice();
  const picked = [];
  let lastAuthor = "";
  let consecutiveSame = 0;

  while (picked.length < limit && remaining.length > 0) {
    let chosenIdx = 0;
    if (lastAuthor && consecutiveSame >= 1) {
      const altIdx = remaining.findIndex(
        (entry) => String(entry.doc.fromName || "").trim() !== lastAuthor
      );
      if (altIdx !== -1 && altIdx < 8) {
        chosenIdx = altIdx;
      }
    }

    const [chosen] = remaining.splice(chosenIdx, 1);
    const author = String(chosen.doc.fromName || "").trim();
    if (author && author === lastAuthor) {
      consecutiveSame += 1;
    } else {
      lastAuthor = author;
      consecutiveSame = 1;
    }
    picked.push(chosen);
  }

  // Exploration slot: if batch >= 6 and remaining has a fresh unseen low-exposure post
  // from an author not already in picked, swap it into slot 5 (index 4) so new posts get discovered.
  if (picked.length >= 6 && remaining.length > 0) {
    const pickedAuthors = new Set(
      picked.map((e) => String(e.doc.fromName || "").trim()).filter(Boolean)
    );
    const exploreIdx = remaining.findIndex((entry) => {
      if (entry.doc._previouslySeen) return false;
      const author = String(entry.doc.fromName || "").trim();
      if (!author || pickedAuthors.has(author)) return false;
      const ts = entry.doc.date || entry.doc.createdAt;
      const ageHours = ts ? (nowMs - new Date(ts).getTime()) / 3600000 : 999;
      const eng = Number(entry.doc.likes || 0) + (Array.isArray(entry.doc.likedBy) ? entry.doc.likedBy.length : 0);
      return ageHours <= 72 && eng <= 3;
    });
    if (exploreIdx !== -1) {
      const [exploreEntry] = remaining.splice(exploreIdx, 1);
      picked.splice(4, 1, exploreEntry);
    }
  }

  return picked.map((entry) => entry.doc);
}

function buildNotInFilter(objectIds) {
  return objectIds.length > 0 ? { _id: { $nin: objectIds } } : {};
}

export async function fetchRankedPostsFeed({
  postsModel = Posts,
  commentsModel = postComments,
  usersModel = userModel,
  followersModel = followers,
  req,
}) {
  const rawLimit = Number(req.body?.limit ?? req.query?.limit ?? DEFAULT_POST_LIMIT);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(MAX_POST_LIMIT, Math.floor(rawLimit)))
    : DEFAULT_POST_LIMIT;

  const viewerUsername = req.user?.username?.trim() || "";
  const sessionSeenObjIds = parseSeenPostIds(
    req.body?.seenIds ?? req.query?.seen,
    MAX_SESSION_SEEN_IDS
  );
  const clientHistoryObjIds = parseSeenPostIds(
    req.body?.seenHistory,
    MAX_HISTORY_SEEN_IDS
  );

  // 1. Fetch viewer profile + behavioral signals in ONE parallel batch
  const [viewerDoc, followDocs, recentLikedPosts, recentCommentDocs] = viewerUsername
    ? await Promise.all([
        usersModel
          .findOne(
            { username: viewerUsername },
            { Institution: 1, course: 1, year: 1, seenPostIds: 1 }
          )
          .lean(),
        followersModel
          .find({ from: viewerUsername }, { to: 1, _id: 0 })
          .limit(300)
          .lean(),
        postsModel
          .find({ likedBy: viewerUsername }, { fromName: 1 })
          .sort({ date: -1 })
          .limit(30)
          .lean(),
        commentsModel
          .find({ from: viewerUsername }, { to: 1 })
          .sort({ time: -1 })
          .limit(30)
          .lean(),
      ])
    : [null, [], [], []];

  const followedSet = new Set(
    (followDocs || []).map((f) => String(f.to || "").trim()).filter(Boolean)
  );

  const creatorAffinityMap = {};
  for (const p of recentLikedPosts || []) {
    const a = String(p.fromName || "").trim();
    if (a && a !== viewerUsername) {
      creatorAffinityMap[a] = (creatorAffinityMap[a] || 0) + 1;
    }
  }
  for (const c of recentCommentDocs || []) {
    const a = String(c.to || "").trim();
    if (a && a !== viewerUsername) {
      creatorAffinityMap[a] = (creatorAffinityMap[a] || 0) + 1.5;
    }
  }

  const serverHistoryObjIds = parseSeenPostIds(
    viewerDoc?.seenPostIds,
    MAX_HISTORY_SEEN_IDS
  );

  const historyIdStrSet = new Set(
    [...clientHistoryObjIds, ...serverHistoryObjIds].map((id) => String(id))
  );
  const allExcludeMap = new Map();
  for (const id of [...sessionSeenObjIds, ...clientHistoryObjIds, ...serverHistoryObjIds]) {
    allExcludeMap.set(String(id), id);
  }
  const allExcludeObjIds = [...allExcludeMap.values()];
  const unseenQuery = buildNotInFilter(allExcludeObjIds);

  // 2. Multi-channel candidate retrieval (Fresh + Following + Trending)
  const nowMs = Date.now();
  const trendingSince = new Date(nowMs - TRENDING_WINDOW_DAYS * 24 * 3600 * 1000);
  const followingList = [...followedSet];

  const [freshCandidates, followingCandidates, trendingCandidates] = await Promise.all([
    postsModel
      .find(unseenQuery)
      .sort({ date: -1, _id: -1 })
      .limit(limit * 3)
      .lean(),
    followingList.length > 0
      ? postsModel
          .find({
            ...unseenQuery,
            fromName: { $in: followingList },
          })
          .sort({ date: -1, _id: -1 })
          .limit(limit * 2)
          .lean()
      : Promise.resolve([]),
    postsModel
      .find({
        ...unseenQuery,
        date: { $gte: trendingSince },
      })
      .sort({ likes: -1, date: -1 })
      .limit(limit * 2)
      .lean(),
  ]);

  const candidateMap = new Map();
  for (const doc of [...freshCandidates, ...followingCandidates, ...trendingCandidates]) {
    const idStr = String(doc._id);
    if (!candidateMap.has(idStr)) {
      candidateMap.set(idStr, { ...doc, _previouslySeen: false });
    }
  }

  // Soft fallback if unseen pool has fewer than `limit` items left:
  // top up from previously-seen posts (still excluding active-scroll sessionSeenObjIds)
  // so small catalogs never hit a dead end, while marking them _previouslySeen = true.
  let hasFallbackMore = false;
  if (candidateMap.size < limit && historyIdStrSet.size > 0) {
    const sessionOnlyQuery = buildNotInFilter(sessionSeenObjIds);
    const fallbackDocs = await postsModel
      .find(sessionOnlyQuery)
      .sort({ date: -1, _id: -1 })
      .limit(limit * 3)
      .lean();

    for (const doc of fallbackDocs) {
      const idStr = String(doc._id);
      if (!candidateMap.has(idStr)) {
        candidateMap.set(idStr, {
          ...doc,
          _previouslySeen: historyIdStrSet.has(idStr),
        });
      }
    }
    hasFallbackMore = fallbackDocs.length > limit;
  }

  const candidates = [...candidateMap.values()];
  if (!candidates.length) {
    return {
      items: [],
      hasMore: false,
      nextCursor: null,
    };
  }

  // 3. Batch-fetch comment counts and author cohort/profile details
  const postObjIds = candidates.map((p) => p._id);
  const postStrIds = postObjIds.map((id) => String(id));
  const authorNames = [
    ...new Set(
      candidates
        .map((p) => (p.fromName ? String(p.fromName).trim() : ""))
        .filter(Boolean)
    ),
  ];

  const [commentCountsAgg, authorDocs] = await Promise.all([
    commentsModel.aggregate([
      { $match: { postId: { $in: [...postObjIds, ...postStrIds] } } },
      { $group: { _id: "$postId", count: { $sum: 1 } } },
    ]),
    authorNames.length
      ? usersModel
          .find(
            { username: { $in: authorNames } },
            { username: 1, Institution: 1, course: 1, year: 1, profileLink: 1 }
          )
          .lean()
      : Promise.resolve([]),
  ]);

  const commentCountMap = {};
  for (const row of commentCountsAgg) {
    const key = String(row._id);
    commentCountMap[key] = (commentCountMap[key] || 0) + Number(row.count || 0);
  }

  const authorMetaMap = {};
  for (const u of authorDocs) {
    const uname = String(u.username || "").trim();
    if (!uname) continue;
    authorMetaMap[uname] = {
      institution: String(u.Institution || "").trim().toLowerCase(),
      course: String(u.course || "").trim().toLowerCase(),
      year: String(u.year || "").trim().toLowerCase(),
      profileLink: u.profileLink || "",
    };
  }

  const viewerInst = String(viewerDoc?.Institution || "").trim().toLowerCase();
  const viewerCourse = String(viewerDoc?.course || "").trim().toLowerCase();
  const viewerYear = String(viewerDoc?.year || "").trim().toLowerCase();

  // 4. Score every candidate specifically for this user
  const scored = candidates.map((doc) => {
    const idStr = String(doc._id);
    const fromName = String(doc.fromName || "").trim();
    const authorMeta = authorMetaMap[fromName] || {};
    const media = Array.isArray(doc.mediaLinks) ? doc.mediaLinks.filter(Boolean) : [];
    const fallbackMedia = Array.isArray(doc.mediaLink)
      ? doc.mediaLink.filter(Boolean)
      : doc.mediaLink
        ? [doc.mediaLink]
        : [];
    const ts = doc.date || doc.createdAt;
    const ageHours = ts ? Math.max(0, (nowMs - new Date(ts).getTime()) / 3600000) : 720;

    return {
      doc,
      score: scorePost(
        doc,
        {
          likes: Math.max(
            Number(doc.likes || 0),
            Array.isArray(doc.likedBy) ? doc.likedBy.length : 0
          ),
          comments:
            commentCountMap[idStr] ||
            (Array.isArray(doc.comments) ? doc.comments.length : 0),
          hasMedia: media.length > 0 || fallbackMedia.length > 0,
          isFollowing: followedSet.has(fromName),
          creatorAffinity: creatorAffinityMap[fromName] || 0,
          isOwnFreshPost: Boolean(viewerUsername && fromName === viewerUsername && ageHours < 1),
          sameInstitution: Boolean(viewerInst && authorMeta.institution && viewerInst === authorMeta.institution),
          sameCourse: Boolean(viewerCourse && authorMeta.course && viewerCourse === authorMeta.course),
          sameYear: Boolean(viewerYear && authorMeta.year && viewerYear === authorMeta.year),
          previouslySeen: Boolean(doc._previouslySeen),
          userVariety01: userPostSeed01(viewerUsername, idStr, nowMs),
        },
        nowMs
      ),
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = applyPostDiversityAndExploration(scored, limit, nowMs);

  const hasMore = candidates.length > selected.length || hasFallbackMore;
  const items = selected.map((doc) => {
    const idStr = String(doc._id);
    const fromName = String(doc.fromName || "").trim();
    const authorMeta = authorMetaMap[fromName];
    const rawMediaLinks = Array.isArray(doc.mediaLinks)
      ? doc.mediaLinks.filter(Boolean)
      : Array.isArray(doc.mediaLink)
        ? doc.mediaLink.filter(Boolean)
        : doc.mediaLink
          ? [doc.mediaLink]
          : [];
    const mediaLinks = rawMediaLinks.map((u) => applyVideoCdnUrl(u));
    const rawTypes = Array.isArray(doc.mediaTypes) ? doc.mediaTypes : [];
    const rawPosters = Array.isArray(doc.mediaPosters) ? doc.mediaPosters : [];
    const rawHls = Array.isArray(doc.mediaHlsLinks) ? doc.mediaHlsLinks : [];
    const rawVariants = Array.isArray(doc.mediaVariantStreams) ? doc.mediaVariantStreams : [];

    const mediaPosters = mediaLinks.map((src, idx) => {
      const explicitPoster = String(rawPosters[idx] || "").trim();
      if (explicitPoster) return applyVideoCdnUrl(explicitPoster);
      const isVid = rawTypes[idx] === "video" || VIDEO_FILE_REGEX.test(String(src || ""));
      return isVid ? `/api/reels/poster?postId=${encodeURIComponent(idStr)}&index=${idx}` : "";
    });

    const mediaHlsLinks = mediaLinks.map((src, idx) => {
      const explicitHls = String(rawHls[idx] || "").trim();
      if (explicitHls) return applyVideoCdnUrl(explicitHls);
      return /\.m3u8(\?.*)?$/i.test(String(src || "")) ? src : "";
    });

    const mediaVariantStreams = rawVariants.map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      return {
        ...entry,
        hlsUrl: entry.hlsUrl ? applyVideoCdnUrl(entry.hlsUrl) : "",
        vp9Url: entry.vp9Url ? applyVideoCdnUrl(entry.vp9Url) : "",
        av1Url: entry.av1Url ? applyVideoCdnUrl(entry.av1Url) : "",
      };
    });

    const commentCount =
      commentCountMap[idStr] ?? (Array.isArray(doc.comments) ? doc.comments.length : 0);

    const { _previouslySeen, likeVotes, ...cleanDoc } = doc;
    const likeState = serializeWeightedLikeState({
      likeScores: doc.likeScores,
      likeVotes,
      legacyLikedBy: doc.likedBy,
      legacyCount: doc.likes,
      viewerUsername,
    });
    return {
      ...cleanDoc,
      fromName,
      fromPic: authorMeta?.profileLink || doc.fromPic || "/default-avatar.png",
      mediaLinks,
      mediaLink: mediaLinks,
      mediaPosters,
      mediaHlsLinks,
      mediaVariantStreams,
      likedBy: Array.isArray(doc.likedBy) ? doc.likedBy : [],
      likes: likeState.likesCount,
      likesCount: likeState.likesCount,
      likeScores: likeState.likeScores,
      userLikeScore: likeState.userLikeScore,
      dominantLikeScore: likeState.dominantLikeScore,
      dominantColor: likeState.dominantColor,
      commentCount,
      isFollowingAuthor: followedSet.has(fromName),
    };
  });

  const lastDoc = selected[selected.length - 1];
  const nextCursor = hasMore && lastDoc ? String(lastDoc._id) : null;

  return {
    items,
    hasMore,
    nextCursor,
  };
}

export async function getPostsFeed(req, res) {
  try {
    const result = await fetchRankedPostsFeed({ req });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[postsAlgorithm] Failed to fetch ranked posts:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to load posts",
    });
  }
}

export async function markPostsSeen(req, res) {
  try {
    const username = req.user?.username?.trim();
    if (!username) {
      return res.status(401).json({ success: false, error: "Unauthorized" });
    }

    const rawIds = Array.isArray(req.body?.postIds) ? req.body.postIds : [];
    const validIds = [];
    const uniqueSet = new Set();
    for (const raw of rawIds.slice(0, 40)) {
      const id = String(raw || "").trim();
      if (mongoose.Types.ObjectId.isValid(id) && !uniqueSet.has(id)) {
        uniqueSet.add(id);
        validIds.push(id);
      }
    }

    if (!validIds.length) {
      return res.json({ success: true, recorded: 0 });
    }

    await userModel.updateOne(
      { username },
      {
        $push: {
          seenPostIds: {
            $each: validIds,
            $slice: -MAX_HISTORY_SEEN_IDS,
          },
        },
      }
    );

    return res.json({ success: true, recorded: validIds.length });
  } catch (err) {
    console.error("[postsAlgorithm] Failed to record seen posts:", err);
    return res.status(500).json({ success: false, error: "Could not record seen posts" });
  }
}

function deriveUiSealKey(username, weekOffset = 0) {
  const secret = String(process.env.JWT_SECRET || "").trim();
  const cleanUser = String(username || "").trim();
  if (!secret || !cleanUser) return null;
  const weekBucket = Math.floor(Date.now() / (7 * 24 * 3600 * 1000)) + weekOffset;
  return crypto
    .createHmac("sha256", secret)
    .update(`mmun:ui-surface:v1:${cleanUser}:${weekBucket}`)
    .digest();
}

function decryptSealedPayload(username, encodedBlob) {
  if (typeof encodedBlob !== "string" || !encodedBlob || encodedBlob.length > 24000) {
    return null;
  }
  let raw;
  try {
    raw = Buffer.from(encodedBlob, "base64");
  } catch {
    return null;
  }
  if (!raw || raw.length < 28 || raw.length > 16384) return null;

  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const ciphertext = raw.subarray(12, raw.length - 16);

  for (const offset of [0, -1]) {
    const key = deriveUiSealKey(username, offset);
    if (!key) continue;
    try {
      const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
      decipher.setAuthTag(tag);
      const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
      const parsed = JSON.parse(plain);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed;
      }
    } catch {
      // Try prior week bucket before rejecting
    }
  }
  return null;
}

function extractReelTopics(description) {
  const text = String(description || "").toLowerCase();
  if (!text) return [];
  const topics = new Set();
  const hashtagMatches = text.match(/#[a-z0-9_]{2,32}/g) || [];
  for (const h of hashtagMatches) {
    topics.add(h);
  }
  const words = text.replace(/https?:\/\/\S+/g, " ").match(/[a-z][a-z0-9_]{3,24}/g) || [];
  for (const w of words) {
    if (!STOP_WORDS.has(w)) {
      topics.add(w);
    }
    if (topics.size >= 14) break;
  }
  return [...topics];
}

function mapToPlainObject(maybeMap) {
  if (!maybeMap) return {};
  if (maybeMap instanceof Map) {
    return Object.fromEntries(maybeMap.entries());
  }
  if (typeof maybeMap === "object" && !Array.isArray(maybeMap)) {
    return { ...maybeMap };
  }
  return {};
}

function trimTopScoredEntries(scoreObj, maxEntries = MAX_PREF_MAP_KEYS) {
  const entries = Object.entries(scoreObj || {})
    .filter(([k, v]) => k && Number.isFinite(Number(v)) && Math.abs(Number(v)) >= 0.05)
    .sort((a, b) => Math.abs(Number(b[1])) - Math.abs(Number(a[1])))
    .slice(0, maxEntries);
  return Object.fromEntries(entries.map(([k, v]) => [k, Math.round(Number(v) * 100) / 100]));
}

export async function getUiLayoutSeed(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const key = deriveUiSealKey(username, 0);
    if (!key) {
      return res.status(401).json({ ok: false });
    }
    res.setHeader("Cache-Control", "no-store");
    return res.json({ k: key.toString("base64") });
  } catch (err) {
    console.error("[postsAlgorithm] Failed to issue UI layout seed:", err);
    return res.status(500).json({ ok: false });
  }
}

export async function syncUiLayoutPreferences(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    if (!username) {
      return res.status(401).json({ ok: false });
    }

    let bodyObj = req.body;
    if (typeof bodyObj === "string") {
      try {
        bodyObj = JSON.parse(bodyObj);
      } catch {
        return res.status(400).json({ ok: false });
      }
    }
    if (!bodyObj || typeof bodyObj !== "object" || Number(bodyObj.v) !== 1) {
      return res.status(400).json({ ok: false });
    }

    const decoded = decryptSealedPayload(username, bodyObj.b);
    if (!decoded) {
      return res.status(400).json({ ok: false });
    }

    const rawWatched = Array.isArray(decoded.w) ? decoded.w.slice(0, 50) : [];
    const rawLikes = Array.isArray(decoded.l) ? decoded.l.slice(0, 50) : [];

    const watchedUpdates = [];
    const likeUpdates = [];
    const postIdSet = new Set();

    for (const entry of rawWatched) {
      if (!entry || typeof entry !== "object") continue;
      const id = String(entry.i || "").trim();
      if (!mongoose.Types.ObjectId.isValid(id)) continue;
      const secs = Number(entry.s);
      const safeSecs = Number.isFinite(secs) ? Math.max(0, Math.min(3600, secs)) : 0;
      const completed = Boolean(entry.c);
      watchedUpdates.push({ id, secs: safeSecs, completed });
      postIdSet.add(id);
    }

    for (const entry of rawLikes) {
      if (!entry || typeof entry !== "object") continue;
      const id = String(entry.i || "").trim();
      if (!mongoose.Types.ObjectId.isValid(id)) continue;
      const val = Number(entry.v) === 1 ? 1 : 0;
      likeUpdates.push({ id, liked: val === 1 });
      postIdSet.add(id);
    }

    if (!postIdSet.size) {
      return res.json({ ok: true, applied: 0 });
    }

    const validObjIds = [...postIdSet].map((id) => new mongoose.Types.ObjectId(id));
    const [viewerDoc, referencedPosts] = await Promise.all([
      userModel
        .findOne(
          { username },
          { reelPreferences: 1, seenPostIds: 1 }
        )
        .lean(),
      Posts.find(
        { _id: { $in: validObjIds } },
        { fromName: 1, description: 1 }
      ).lean(),
    ]);

    if (!viewerDoc) {
      return res.status(404).json({ ok: false });
    }

    const postMetaMap = new Map();
    for (const p of referencedPosts) {
      postMetaMap.set(String(p._id), {
        author: String(p.fromName || "").trim(),
        topics: extractReelTopics(p.description),
      });
    }

    const existingPrefs = viewerDoc.reelPreferences || {};
    const watchedList = Array.isArray(existingPrefs.watchedIds)
      ? existingPrefs.watchedIds.map((x) => String(x)).filter(Boolean)
      : [];
    const likedSet = new Set(
      Array.isArray(existingPrefs.likedIds)
        ? existingPrefs.likedIds.map((x) => String(x)).filter(Boolean)
        : []
    );
    const creatorScores = mapToPlainObject(existingPrefs.creatorScores);
    const tagScores = mapToPlainObject(existingPrefs.tagScores);
    let totalWatchedSeconds = Number(existingPrefs.totalWatchedSeconds || 0) || 0;

    const watchedSet = new Set(watchedList);
    const newlySeenIds = [];

    for (const item of watchedUpdates) {
      const meta = postMetaMap.get(item.id);
      if (!meta) continue;
      totalWatchedSeconds += item.secs;

      if (item.secs >= 2 || item.completed) {
        if (watchedSet.has(item.id)) {
          const idx = watchedList.indexOf(item.id);
          if (idx !== -1) watchedList.splice(idx, 1);
        } else {
          watchedSet.add(item.id);
        }
        watchedList.push(item.id);
        newlySeenIds.push(item.id);
      }

      const watchWeight = item.completed || item.secs >= 15
        ? 1.5
        : item.secs >= 4
          ? 0.7
          : item.secs < 1.5
            ? -0.25
            : 0.25;

      if (meta.author && meta.author !== username) {
        const nextC = (Number(creatorScores[meta.author]) || 0) + watchWeight;
        creatorScores[meta.author] = Math.max(-10, Math.min(40, nextC));
      }
      for (const topic of meta.topics) {
        const nextT = (Number(tagScores[topic]) || 0) + watchWeight * 0.6;
        tagScores[topic] = Math.max(-10, Math.min(30, nextT));
      }
    }

    for (const item of likeUpdates) {
      const meta = postMetaMap.get(item.id);
      if (!meta) continue;
      if (item.liked) {
        likedSet.delete(item.id);
        likedSet.add(item.id);
      } else {
        likedSet.delete(item.id);
      }
      const likeWeight = item.liked ? 2.5 : -1.2;
      if (meta.author && meta.author !== username) {
        const nextC = (Number(creatorScores[meta.author]) || 0) + likeWeight;
        creatorScores[meta.author] = Math.max(-10, Math.min(40, nextC));
      }
      for (const topic of meta.topics) {
        const nextT = (Number(tagScores[topic]) || 0) + likeWeight * 0.7;
        tagScores[topic] = Math.max(-10, Math.min(30, nextT));
      }
    }

    const nextWatchedIds = watchedList.slice(-MAX_REEL_WATCHED_IDS);
    const nextLikedIds = [...likedSet].slice(-MAX_REEL_LIKED_IDS);

    const updateDoc = {
      $set: {
        "reelPreferences.watchedIds": nextWatchedIds,
        "reelPreferences.likedIds": nextLikedIds,
        "reelPreferences.creatorScores": trimTopScoredEntries(creatorScores, MAX_PREF_MAP_KEYS),
        "reelPreferences.tagScores": trimTopScoredEntries(tagScores, MAX_PREF_MAP_KEYS),
        "reelPreferences.totalWatchedSeconds": Math.round(totalWatchedSeconds),
        "reelPreferences.updatedAt": new Date(),
      },
    };

    if (newlySeenIds.length) {
      updateDoc.$push = {
        seenPostIds: {
          $each: [...new Set(newlySeenIds)].slice(0, 40),
          $slice: -MAX_HISTORY_SEEN_IDS,
        },
      };
    }

    await userModel.updateOne({ username }, updateDoc);
    return res.json({ ok: true, applied: watchedUpdates.length + likeUpdates.length });
  } catch (err) {
    console.error("[postsAlgorithm] Failed to sync UI layout preferences:", err);
    return res.status(500).json({ ok: false });
  }
}

export async function fetchRankedReelsFeed({
  postsModel = Posts,
  commentsModel = postComments,
  usersModel = userModel,
  followersModel = followers,
  req,
}) {
  const rawLimit = Number(req.body?.limit ?? req.query?.limit ?? 8);
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(MAX_POST_LIMIT, Math.floor(rawLimit)))
    : 8;
  const tab = String(req.body?.tab || req.query?.tab || "explore").trim().toLowerCase();

  const viewerUsername = req.user?.username?.trim() || "";
  const sessionSeenObjIds = parseSeenPostIds(
    req.body?.seenIds ?? req.query?.seen,
    MAX_SESSION_SEEN_IDS
  );

  const [viewerDoc, followDocs, recentLikedPosts, recentCommentDocs] = viewerUsername
    ? await Promise.all([
        usersModel
          .findOne(
            { username: viewerUsername },
            { Institution: 1, course: 1, year: 1, seenPostIds: 1, reelPreferences: 1 }
          )
          .lean(),
        followersModel
          .find({ from: viewerUsername }, { to: 1, _id: 0 })
          .limit(300)
          .lean(),
        postsModel
          .find({ likedBy: viewerUsername }, { fromName: 1, description: 1 })
          .sort({ date: -1 })
          .limit(30)
          .lean(),
        commentsModel
          .find({ from: viewerUsername }, { to: 1 })
          .sort({ time: -1 })
          .limit(30)
          .lean(),
      ])
    : [null, [], [], []];

  const followedSet = new Set(
    (followDocs || []).map((f) => String(f.to || "").trim()).filter(Boolean)
  );

  const prefs = viewerDoc?.reelPreferences || {};
  const prefCreatorScores = mapToPlainObject(prefs.creatorScores);
  const prefTagScores = mapToPlainObject(prefs.tagScores);

  const creatorAffinityMap = { ...prefCreatorScores };
  const tagAffinityMap = { ...prefTagScores };

  for (const p of recentLikedPosts || []) {
    const a = String(p.fromName || "").trim();
    if (a && a !== viewerUsername) {
      creatorAffinityMap[a] = (Number(creatorAffinityMap[a]) || 0) + 1;
    }
    for (const topic of extractReelTopics(p.description)) {
      tagAffinityMap[topic] = (Number(tagAffinityMap[topic]) || 0) + 0.5;
    }
  }
  for (const c of recentCommentDocs || []) {
    const a = String(c.to || "").trim();
    if (a && a !== viewerUsername) {
      creatorAffinityMap[a] = (Number(creatorAffinityMap[a]) || 0) + 1.4;
    }
  }

  const watchedIdStrSet = new Set([
    ...parseSeenPostIds(prefs.watchedIds, MAX_REEL_WATCHED_IDS).map((id) => String(id)),
    ...parseSeenPostIds(viewerDoc?.seenPostIds, MAX_HISTORY_SEEN_IDS).map((id) => String(id)),
  ]);
  const likedIdStrSet = new Set(
    parseSeenPostIds(prefs.likedIds, MAX_REEL_LIKED_IDS).map((id) => String(id))
  );

  const videoFilter = {
    $or: [
      { mediaTypes: "video" },
      { mediaLinks: { $elemMatch: { $regex: VIDEO_FILE_REGEX } } },
    ],
  };

  if (tab === "following") {
    const allowedAuthors = [...followedSet, ...(viewerUsername ? [viewerUsername] : [])];
    if (!allowedAuthors.length) {
      return { items: [], hasMore: false, nextCursor: null };
    }
    videoFilter.fromName = { $in: allowedAuthors };
  }

  const sessionExcludeFilter = buildNotInFilter(sessionSeenObjIds);
  const allWatchedExcludeIds = [
    ...sessionSeenObjIds,
    ...parseSeenPostIds([...watchedIdStrSet], MAX_REEL_WATCHED_IDS),
  ];
  const unseenQuery = {
    ...videoFilter,
    ...buildNotInFilter(allWatchedExcludeIds),
  };

  const nowMs = Date.now();
  const trendingSince = new Date(nowMs - TRENDING_WINDOW_DAYS * 24 * 3600 * 1000);
  const preferredCreators = Object.entries(creatorAffinityMap)
    .filter(([, score]) => Number(score) > 0.5)
    .sort((a, b) => Number(b[1]) - Number(a[1]))
    .slice(0, 20)
    .map(([name]) => name);

  const [freshReels, preferredReels, trendingReels] = await Promise.all([
    postsModel.find(unseenQuery).sort({ date: -1, _id: -1 }).limit(limit * 3).lean(),
    preferredCreators.length
      ? postsModel
          .find({ ...unseenQuery, fromName: { $in: preferredCreators } })
          .sort({ date: -1, _id: -1 })
          .limit(limit * 2)
          .lean()
      : Promise.resolve([]),
    postsModel
      .find({ ...unseenQuery, date: { $gte: trendingSince } })
      .sort({ likes: -1, date: -1 })
      .limit(limit * 2)
      .lean(),
  ]);

  const candidateMap = new Map();
  for (const doc of [...preferredReels, ...freshReels, ...trendingReels]) {
    const idStr = String(doc._id);
    if (!candidateMap.has(idStr)) {
      candidateMap.set(idStr, { ...doc, _previouslySeen: false });
    }
  }

  let hasFallbackMore = false;
  if (candidateMap.size < limit && watchedIdStrSet.size > 0) {
    const fallbackDocs = await postsModel
      .find({ ...videoFilter, ...sessionExcludeFilter })
      .sort({ date: -1, _id: -1 })
      .limit(limit * 3)
      .lean();
    for (const doc of fallbackDocs) {
      const idStr = String(doc._id);
      if (!candidateMap.has(idStr)) {
        candidateMap.set(idStr, {
          ...doc,
          _previouslySeen: watchedIdStrSet.has(idStr),
        });
      }
    }
    hasFallbackMore = fallbackDocs.length > limit;
  }

  const candidates = [...candidateMap.values()];
  if (!candidates.length) {
    return { items: [], hasMore: false, nextCursor: null };
  }

  const postObjIds = candidates.map((p) => p._id);
  const postStrIds = postObjIds.map((id) => String(id));
  const authorNames = [
    ...new Set(candidates.map((p) => String(p.fromName || "").trim()).filter(Boolean)),
  ];

  const [commentCountsAgg, authorDocs] = await Promise.all([
    commentsModel.aggregate([
      { $match: { postId: { $in: [...postObjIds, ...postStrIds] } } },
      { $group: { _id: "$postId", count: { $sum: 1 } } },
    ]),
    authorNames.length
      ? usersModel
          .find(
            { username: { $in: authorNames } },
            { username: 1, Institution: 1, course: 1, year: 1, profileLink: 1 }
          )
          .lean()
      : Promise.resolve([]),
  ]);

  const commentCountMap = {};
  for (const row of commentCountsAgg) {
    const key = String(row._id);
    commentCountMap[key] = (commentCountMap[key] || 0) + Number(row.count || 0);
  }

  const authorMetaMap = {};
  for (const u of authorDocs) {
    const uname = String(u.username || "").trim();
    if (!uname) continue;
    authorMetaMap[uname] = {
      institution: String(u.Institution || "").trim().toLowerCase(),
      course: String(u.course || "").trim().toLowerCase(),
      year: String(u.year || "").trim().toLowerCase(),
      profileLink: u.profileLink || "",
    };
  }

  const viewerInst = String(viewerDoc?.Institution || "").trim().toLowerCase();
  const viewerCourse = String(viewerDoc?.course || "").trim().toLowerCase();
  const viewerYear = String(viewerDoc?.year || "").trim().toLowerCase();

  const scored = candidates.map((doc) => {
    const idStr = String(doc._id);
    const fromName = String(doc.fromName || "").trim();
    const authorMeta = authorMetaMap[fromName] || {};
    const ts = doc.date || doc.createdAt;
    const ageHours = ts ? Math.max(0, (nowMs - new Date(ts).getTime()) / 3600000) : 720;

    let topicAffinity = 0;
    for (const topic of extractReelTopics(doc.description)) {
      topicAffinity += Number(tagAffinityMap[topic] || 0);
    }
    const topicBoost = Math.max(-10, Math.min(24, topicAffinity * 2.4));

    const baseScore = scorePost(
      doc,
      {
        likes: Math.max(
          Number(doc.likes || 0),
          Array.isArray(doc.likedBy) ? doc.likedBy.length : 0
        ),
        comments:
          commentCountMap[idStr] ||
          (Array.isArray(doc.comments) ? doc.comments.length : 0),
        hasMedia: true,
        isFollowing: followedSet.has(fromName),
        creatorAffinity: Number(creatorAffinityMap[fromName] || 0),
        isOwnFreshPost: Boolean(viewerUsername && fromName === viewerUsername && ageHours < 2),
        sameInstitution: Boolean(viewerInst && authorMeta.institution && viewerInst === authorMeta.institution),
        sameCourse: Boolean(viewerCourse && authorMeta.course && viewerCourse === authorMeta.course),
        sameYear: Boolean(viewerYear && authorMeta.year && viewerYear === authorMeta.year),
        previouslySeen: Boolean(doc._previouslySeen),
        userVariety01: userPostSeed01(viewerUsername, idStr, nowMs),
      },
      nowMs
    );

    const likedRewatchPenalty = likedIdStrSet.has(idStr) && doc._previouslySeen ? -12 : 0;

    return {
      doc,
      score: baseScore + topicBoost + likedRewatchPenalty,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const selected = applyPostDiversityAndExploration(scored, limit, nowMs);
  const hasMore = candidates.length > selected.length || hasFallbackMore;

  let backfillDispatched = 0;
  const items = selected.map((doc) => {
    const idStr = String(doc._id);
    const fromName = String(doc.fromName || "").trim();
    const authorMeta = authorMetaMap[fromName];
    const rawMediaLinks = Array.isArray(doc.mediaLinks)
      ? doc.mediaLinks.filter(Boolean)
      : Array.isArray(doc.mediaLink)
        ? doc.mediaLink.filter(Boolean)
        : doc.mediaLink
          ? [doc.mediaLink]
          : [];
    const mediaLinks = rawMediaLinks.map((u) => applyVideoCdnUrl(u));
    const rawTypes = Array.isArray(doc.mediaTypes) ? doc.mediaTypes : [];
    const rawPosters = Array.isArray(doc.mediaPosters) ? doc.mediaPosters : [];
    const rawHls = Array.isArray(doc.mediaHlsLinks) ? doc.mediaHlsLinks : [];
    const rawVariants = Array.isArray(doc.mediaVariantStreams) ? doc.mediaVariantStreams : [];

    const mediaPosters = mediaLinks.map((src, idx) => {
      const explicitPoster = String(rawPosters[idx] || "").trim();
      if (explicitPoster) return applyVideoCdnUrl(explicitPoster);
      const isVid = rawTypes[idx] === "video" || VIDEO_FILE_REGEX.test(String(src || ""));
      return isVid ? `/api/reels/poster?postId=${encodeURIComponent(idStr)}&index=${idx}` : "";
    });

    const mediaHlsLinks = mediaLinks.map((src, idx) => {
      const explicitHls = String(rawHls[idx] || "").trim();
      if (explicitHls) return applyVideoCdnUrl(explicitHls);
      if (/\.m3u8(\?.*)?$/i.test(String(src || ""))) return src;
      const isVid = rawTypes[idx] === "video" || VIDEO_FILE_REGEX.test(String(src || ""));
      if (
        isVid &&
        isR2Configured() &&
        backfillDispatched < 1 &&
        rawMediaLinks[idx] &&
        canBackfillRemoteVideo(rawMediaLinks[idx], idStr, idx)
      ) {
        backfillDispatched += 1;
        enqueuePostVideoTranscode({
          postId: idStr,
          mediaIndex: idx,
          inputSource: rawMediaLinks[idx],
        });
      }
      return "";
    });

    const mediaVariantStreams = rawVariants.map((entry) => {
      if (!entry || typeof entry !== "object") return null;
      return {
        ...entry,
        hlsUrl: entry.hlsUrl ? applyVideoCdnUrl(entry.hlsUrl) : "",
        vp9Url: entry.vp9Url ? applyVideoCdnUrl(entry.vp9Url) : "",
        av1Url: entry.av1Url ? applyVideoCdnUrl(entry.av1Url) : "",
      };
    });

    const commentCount =
      commentCountMap[idStr] ?? (Array.isArray(doc.comments) ? doc.comments.length : 0);

    const { _previouslySeen, likeVotes, ...cleanDoc } = doc;
    const likeState = serializeWeightedLikeState({
      likeScores: doc.likeScores,
      likeVotes,
      legacyLikedBy: doc.likedBy,
      legacyCount: doc.likes,
      viewerUsername,
    });
    return {
      ...cleanDoc,
      fromName,
      fromPic: authorMeta?.profileLink || doc.fromPic || "/default-avatar.png",
      mediaLinks,
      mediaLink: mediaLinks,
      mediaPosters,
      mediaHlsLinks,
      mediaVariantStreams,
      likedBy: Array.isArray(doc.likedBy) ? doc.likedBy : [],
      likes: likeState.likesCount,
      likesCount: likeState.likesCount,
      likeScores: likeState.likeScores,
      userLikeScore: likeState.userLikeScore,
      dominantLikeScore: likeState.dominantLikeScore,
      dominantColor: likeState.dominantColor,
      commentCount,
      isFollowingAuthor: followedSet.has(fromName),
    };
  });

  const lastDoc = selected[selected.length - 1];
  const nextCursor = hasMore && lastDoc ? String(lastDoc._id) : null;

  return { items, hasMore, nextCursor };
}

export async function getReelsFeed(req, res) {
  try {
    const result = await fetchRankedReelsFeed({ req });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[postsAlgorithm] Failed to fetch ranked reels:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to load reels",
    });
  }
}

