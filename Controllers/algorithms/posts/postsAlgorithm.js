import mongoose from "mongoose";
import {
  Posts,
  postComments,
  userModel,
  followers,
} from "../../../models/models.js";

const DEFAULT_POST_LIMIT = 8;
const MAX_POST_LIMIT = 25;
const MAX_SESSION_SEEN_IDS = 600;
const MAX_HISTORY_SEEN_IDS = 180;
const TRENDING_WINDOW_DAYS = 14;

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
    const mediaLinks = Array.isArray(doc.mediaLinks)
      ? doc.mediaLinks.filter(Boolean)
      : Array.isArray(doc.mediaLink)
        ? doc.mediaLink.filter(Boolean)
        : doc.mediaLink
          ? [doc.mediaLink]
          : [];
    const commentCount =
      commentCountMap[idStr] ?? (Array.isArray(doc.comments) ? doc.comments.length : 0);

    const { _previouslySeen, ...cleanDoc } = doc;
    return {
      ...cleanDoc,
      fromName,
      fromPic: authorMeta?.profileLink || doc.fromPic || "/default-avatar.png",
      mediaLinks,
      mediaLink: mediaLinks,
      likedBy: Array.isArray(doc.likedBy) ? doc.likedBy : [],
      likes: Number(doc.likes ?? (Array.isArray(doc.likedBy) ? doc.likedBy.length : 0)),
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
