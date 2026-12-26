// controllers/feedController.js
import mongoose from "mongoose";
import { userModel } from "../models/models.js";
import { serializeWeightedLikeState } from "../utils/weightedLikeHelper.js";

const PAGE_SIZE = 20;
const SAME_INSTITUTION_QUOTA = 14; // ~70% prioritized from the viewer's own institution
const SAME_RANDOM_SAMPLE = 2;
const OTHER_RANDOM_SAMPLE = 3;
const GLOBAL_RANDOM_SAMPLE = 5;
const MAX_SEEN_IDS = 300;

const USER_INST_CACHE_TTL_MS = 5 * 60 * 1000;
const USER_INST_CACHE_MAX = 5000;
const userInstitutionCache = new Map();

function getCachedInstitution(username) {
  const entry = userInstitutionCache.get(username);
  if (!entry) return undefined;
  if (Date.now() > entry.expiresAt) {
    userInstitutionCache.delete(username);
    return undefined;
  }
  return entry.institution;
}

function setCachedInstitution(username, institution) {
  if (!username) return;
  if (userInstitutionCache.size >= USER_INST_CACHE_MAX) {
    const oldestKey = userInstitutionCache.keys().next().value;
    if (oldestKey !== undefined) userInstitutionCache.delete(oldestKey);
  }
  userInstitutionCache.set(username, {
    institution: typeof institution === "string" ? institution.trim() : "",
    expiresAt: Date.now() + USER_INST_CACHE_TTL_MS,
  });
}

// Fisher-Yates in-place shuffle — O(n), uniform distribution
function shuffleArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Interleaves prioritized same-institution users with other institutions (~2-3:1 rhythm)
function interleaveFeeds(primary, secondary) {
  const result = [];
  let i = 0;
  let j = 0;
  const step = secondary.length > 0
    ? Math.max(2, Math.min(4, Math.round(primary.length / secondary.length)))
    : primary.length;

  while (i < primary.length || j < secondary.length) {
    for (let k = 0; k < step && i < primary.length; k++) {
      result.push(primary[i++]);
    }
    if (j < secondary.length) {
      result.push(secondary[j++]);
    }
  }
  return result;
}

function parseSingleCursor(raw) {
  if (!raw || raw === "DONE") return { done: raw === "DONE", score: null, id: null };
  const idx = String(raw).lastIndexOf("_");
  if (idx <= 0) return { done: false, score: null, id: null };
  const score = parseFloat(raw.slice(0, idx));
  const id = raw.slice(idx + 1);
  if (!Number.isFinite(score) || !mongoose.Types.ObjectId.isValid(id)) {
    return { done: false, score: null, id: null };
  }
  return { done: false, score, id };
}

function parseDualCursor(cursor) {
  if (!cursor) {
    return {
      same: { done: false, score: null, id: null },
      other: { done: false, score: null, id: null },
    };
  }
  const str = String(cursor);
  if (!str.startsWith("s:")) {
    // Fallback if a legacy single cursor arrives
    return {
      same: { done: true, score: null, id: null },
      other: parseSingleCursor(str),
    };
  }
  const sep = str.indexOf("|o:");
  if (sep === -1) {
    return {
      same: parseSingleCursor(str.slice(2)),
      other: { done: false, score: null, id: null },
    };
  }
  return {
    same: parseSingleCursor(str.slice(2, sep)),
    other: parseSingleCursor(str.slice(sep + 3)),
  };
}

function buildCursorStage(parsed) {
  if (parsed.score === null || parsed.id === null) return [];
  const objId = new mongoose.Types.ObjectId(parsed.id);
  return [
    {
      $match: {
        $or: [
          { feedScore: { $lt: parsed.score } },
          { feedScore: parsed.score, _id: { $lt: objId } },
        ],
      },
    },
  ];
}

function formatCursorPart(doc) {
  if (!doc || !doc._id || doc.feedScore === undefined || doc.feedScore === null) {
    return null;
  }
  return `${doc.feedScore}_${doc._id}`;
}

export async function getHomeFeed(req, res) {
  const userRole = req.user?.Role || "Student";
  const { campus, course, year } = req.query;
  const { cursor, seenIds } = req.body || {};
  const explicitCampus = typeof campus === "string" ? campus.trim() : "";
  const username = req.user.username?.trim();

  const rawSeenList = seenIds
    ? (Array.isArray(seenIds) ? seenIds : String(seenIds).split(",")).filter(Boolean)
    : [];
  const seenList = rawSeenList.slice(-MAX_SEEN_IDS);

  const baseMatch = {
    profileLink: {
      $exists: true,
      $nin: ["/mediafiles/defaultProfileCHANGELATER.png", null, ""],
      $not: /ik\.imagekit\.io\/amanikbt1/,
    },
    Role: userRole,
    username: {
      $nin: [...seenList, username],
    },
  };

  if (course && course !== "All") baseMatch.course = course;
  if (year && year !== "All") baseMatch.year = year;

  const projectStage = {
    $project: {
      password:            0,
      phone:               0,
      email:               0,
      resetTokenHash:      0,
      resetTokenExpiresAt: 0,
      createdAt:           0,
      whoViewed:           0,
      Role:                0,
      aboutMe:             0,
      aboutYou:            0,
      birthDay:            0,
      birthMonth:          0,
      birthYear:           0,
      facebookPublic:      0,
      favoriteBookPublic:  0,
      favoriteColorPublic: 0,
      favoriteFoodPublic:  0,
      favoriteMoviePublic: 0,
      favoriteMusicPublic: 0,
      fcmToken:            0,
      webFcmTokens:        0,
      pushDevices:         0,
      gender:              0,
      groups:              0,
      hobbiesPublic:       0,
      instagramHandle:     0,
      instagramLink:       0,
      instagramPublic:     0,
      locality:            0,
      localityPublic:      0,
      relationship:        0,
      relationshipPublic:  0,
      religion:            0,
      religionPublic:      0,
      tribePublic:         0,
      whatsappDefaultMsg:  0,
      whatsappNumber:      0,
      whatsappPublic:      0,
      likedArray:          0,
      likeVotes:           0,
    },
  };

  const likedStage = {
    $addFields: {
      liked: { $in: [username, { $ifNull: ["$likedArray", []] }] },
      _viewerLikeVote: {
        $filter: {
          input: { $ifNull: ["$likeVotes", []] },
          as: "v",
          cond: { $eq: ["$$v.u", username] },
        },
      },
    },
  };

  function finalizeUserLikeFields(users) {
    return (users || []).map((u) => {
      const voteEntry = Array.isArray(u._viewerLikeVote) && u._viewerLikeVote[0] ? u._viewerLikeVote[0] : null;
      const state = serializeWeightedLikeState({
        likeScores: u.likeScores,
        likeVotes: voteEntry ? [voteEntry] : [],
        legacyLikedBy: u.liked ? [username] : [],
        legacyCount: u.likesCount,
        viewerUsername: username,
      });
      const { _viewerLikeVote, likeVotes, likedArray, ...rest } = u;
      return {
        ...rest,
        liked: state.liked,
        userLikeScore: state.userLikeScore,
        likeScores: state.likeScores,
        likesCount: state.likesCount,
        dominantLikeScore: state.dominantLikeScore,
        dominantColor: state.dominantColor,
      };
    });
  }

  try {
    const hasExplicitCampus = Boolean(explicitCampus && explicitCampus !== "All");

    // ── Path A: Explicit campus filter selected (single indexed scan) ──
    if (hasExplicitCampus) {
      const filteredMatch = { ...baseMatch, Institution: explicitCampus };
      const parsed = parseSingleCursor(cursor);

      const [rawFeed, randomDocs, currentUser] = await Promise.all([
        userModel.aggregate([
          { $match: filteredMatch },
          { $sort: { feedScore: -1, _id: -1 } },
          ...buildCursorStage(parsed),
          { $limit: PAGE_SIZE + 1 },
          likedStage,
          projectStage,
        ]),
        userModel.aggregate([
          { $match: filteredMatch },
          { $sample: { size: GLOBAL_RANDOM_SAMPLE } },
          likedStage,
          projectStage,
        ]),
        userModel
          .findOne({ username }, { updatesIndexes: 1, Role: 1 })
          .lean(),
      ]);

      const hasNextPage = rawFeed.length > PAGE_SIZE;
      const page = rawFeed.slice(0, PAGE_SIZE);
      const lastItem = page[page.length - 1];
      const nextCursor = hasNextPage ? formatCursorPart(lastItem) : null;

      const pageIdSet = new Set(page.map((u) => String(u._id)));
      const freshRandoms = randomDocs.filter((u) => !pageIdSet.has(String(u._id)));
      const merged = finalizeUserLikeFields(shuffleArray([...page, ...freshRandoms]));

      return res.json({
        data: merged,
        pagination: {
          nextCursor,
          hasNextPage,
          pageSize: page.length,
        },
        updates: {
          updates: currentUser?.updatesIndexes ?? "null",
          Role: currentUser?.Role ?? "null",
        },
      });
    }

    // ── Path B: Default FYP — resolve viewer's Institution (cached O(1) after 1st call) ──
    let userInstitution = getCachedInstitution(username);
    let prefetchedUser = null;

    if (userInstitution === undefined) {
      prefetchedUser = await userModel
        .findOne({ username }, { Institution: 1, updatesIndexes: 1, Role: 1 })
        .lean();
      userInstitution = typeof prefetchedUser?.Institution === "string"
        ? prefetchedUser.Institution.trim()
        : "";
      setCachedInstitution(username, userInstitution);
    }

    // Fallback to fast single-stream feed if viewer has no Institution recorded
    if (!userInstitution) {
      const parsed = parseSingleCursor(cursor);
      const [rawFeed, randomDocs, currentUser] = await Promise.all([
        userModel.aggregate([
          { $match: baseMatch },
          { $sort: { feedScore: -1, _id: -1 } },
          ...buildCursorStage(parsed),
          { $limit: PAGE_SIZE + 1 },
          likedStage,
          projectStage,
        ]),
        userModel.aggregate([
          { $match: baseMatch },
          { $sample: { size: GLOBAL_RANDOM_SAMPLE } },
          likedStage,
          projectStage,
        ]),
        prefetchedUser
          ? Promise.resolve(prefetchedUser)
          : userModel.findOne({ username }, { updatesIndexes: 1, Role: 1 }).lean(),
      ]);

      const hasNextPage = rawFeed.length > PAGE_SIZE;
      const page = rawFeed.slice(0, PAGE_SIZE);
      const lastItem = page[page.length - 1];
      const nextCursor = hasNextPage ? formatCursorPart(lastItem) : null;

      const pageIdSet = new Set(page.map((u) => String(u._id)));
      const freshRandoms = randomDocs.filter((u) => !pageIdSet.has(String(u._id)));
      const merged = shuffleArray([...page, ...freshRandoms]);

      return res.json({
        data: merged,
        pagination: {
          nextCursor,
          hasNextPage,
          pageSize: page.length,
        },
        updates: {
          updates: currentUser?.updatesIndexes ?? "null",
          Role: currentUser?.Role ?? "null",
        },
      });
    }

    // ── Path C: Smart Dual-Stream FYP (Prioritize same institution + mixed others) ──
    const dual = parseDualCursor(cursor);
    const sameMatch = { ...baseMatch, Institution: userInstitution };
    const otherMatch = { ...baseMatch, Institution: { $ne: userInstitution } };

    const [sameRaw, otherRaw, sameRandoms, otherRandoms, currentUser] = await Promise.all([
      dual.same.done
        ? Promise.resolve([])
        : userModel.aggregate([
            { $match: sameMatch },
            { $sort: { feedScore: -1, _id: -1 } },
            ...buildCursorStage(dual.same),
            { $limit: SAME_INSTITUTION_QUOTA + 1 },
            likedStage,
            projectStage,
          ]),

      dual.other.done
        ? Promise.resolve([])
        : userModel.aggregate([
            { $match: otherMatch },
            { $sort: { feedScore: -1, _id: -1 } },
            ...buildCursorStage(dual.other),
            { $limit: PAGE_SIZE + 1 },
            likedStage,
            projectStage,
          ]),

      dual.same.done
        ? Promise.resolve([])
        : userModel.aggregate([
            { $match: sameMatch },
            { $sample: { size: SAME_RANDOM_SAMPLE } },
            likedStage,
            projectStage,
          ]),

      dual.other.done
        ? Promise.resolve([])
        : userModel.aggregate([
            { $match: otherMatch },
            { $sample: { size: OTHER_RANDOM_SAMPLE } },
            likedStage,
            projectStage,
          ]),

      prefetchedUser
        ? Promise.resolve(prefetchedUser)
        : userModel.findOne({ username }, { updatesIndexes: 1, Role: 1 }).lean(),
    ]);

    const hasMoreSame = !dual.same.done && sameRaw.length > SAME_INSTITUTION_QUOTA;
    const samePage = sameRaw.slice(0, SAME_INSTITUTION_QUOTA);

    // Fill remaining slots cleanly from other institutions if same-campus supply is smaller than quota
    const otherNeeded = Math.max(PAGE_SIZE - SAME_INSTITUTION_QUOTA, PAGE_SIZE - samePage.length);
    const hasMoreOther = !dual.other.done && otherRaw.length > otherNeeded;
    const otherPage = otherRaw.slice(0, otherNeeded);

    const nextSameToken = hasMoreSame ? formatCursorPart(samePage[samePage.length - 1]) || "DONE" : "DONE";
    const nextOtherToken = hasMoreOther ? formatCursorPart(otherPage[otherPage.length - 1]) || "DONE" : "DONE";
    const hasNextPage = hasMoreSame || hasMoreOther;
    const nextCursor = hasNextPage ? `s:${nextSameToken}|o:${nextOtherToken}` : null;

    // Deduplicate across both ranked pages and random discovery samples in O(n)
    const seenDocIds = new Set();
    const samePool = [];
    const otherPool = [];

    for (const doc of samePage) {
      const idStr = String(doc._id);
      if (!seenDocIds.has(idStr)) {
        seenDocIds.add(idStr);
        samePool.push(doc);
      }
    }
    for (const doc of sameRandoms) {
      const idStr = String(doc._id);
      if (!seenDocIds.has(idStr)) {
        seenDocIds.add(idStr);
        samePool.push(doc);
      }
    }

    for (const doc of otherPage) {
      const idStr = String(doc._id);
      if (!seenDocIds.has(idStr)) {
        seenDocIds.add(idStr);
        otherPool.push(doc);
      }
    }
    for (const doc of otherRandoms) {
      const idStr = String(doc._id);
      if (!seenDocIds.has(idStr)) {
        seenDocIds.add(idStr);
        otherPool.push(doc);
      }
    }

    shuffleArray(samePool);
    shuffleArray(otherPool);
    const merged = finalizeUserLikeFields(interleaveFeeds(samePool, otherPool));

    return res.json({
      data: merged,
      pagination: {
        nextCursor,
        hasNextPage,
        pageSize: samePage.length + otherPage.length,
      },
      updates: {
        updates: currentUser?.updatesIndexes ?? "null",
        Role: currentUser?.Role ?? "null",
      },
    });
  } catch (error) {
    console.error("Homepage aggregate error:", error);
    return res.status(500).json({ success: false });
  }
}