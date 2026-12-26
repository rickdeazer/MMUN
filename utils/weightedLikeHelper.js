export const ALLOWED_LIKE_SCORES = [5, 1, 3];

export function normalizeLikeScore(raw) {
  const n = Number(raw);
  if (n === 5 || n === 1 || n === 3) return n;
  return null;
}

export function scoreToIndex(score) {
  if (score === 5) return 0;
  if (score === 1) return 1;
  if (score === 3) return 2;
  return -1;
}

export function scoreToColor(score) {
  if (score === 5) return "green";
  if (score === 3) return "blue";
  return "red";
}

export function normalizeLikeScoresArray(rawScores, legacyCount = 0) {
  if (Array.isArray(rawScores) && rawScores.length === 3) {
    const s5 = Math.max(0, Math.round(Number(rawScores[0]) || 0));
    const s1 = Math.max(0, Math.round(Number(rawScores[1]) || 0));
    const s3 = Math.max(0, Math.round(Number(rawScores[2]) || 0));
    if (s5 > 0 || s1 > 0 || s3 > 0) return [s5, s1, s3];
  }
  const fallback = Math.max(0, Math.round(Number(legacyCount) || 0));
  return [0, fallback, 0];
}

export function computeTotalLikes(scores) {
  const [s5, s1, s3] = normalizeLikeScoresArray(scores);
  return s5 + s1 + s3;
}

export function computeDominantLikeScore(scores) {
  const [s5, s1, s3] = normalizeLikeScoresArray(scores);
  const c5 = s5 / 5;
  const c1 = s1 / 1;
  const c3 = s3 / 3;
  if (c5 === 0 && c1 === 0 && c3 === 0) return 1;
  if (c5 > c1 && c5 >= c3) return 5;
  if (c3 > c1 && c3 > c5) return 3;
  return 1;
}

function cleanVoteList(rawVotes) {
  if (!Array.isArray(rawVotes)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of rawVotes) {
    const u = String(entry?.u || "").trim();
    const s = normalizeLikeScore(entry?.s);
    if (!u || !s || seen.has(u)) continue;
    seen.add(u);
    out.push({ u, s });
  }
  return out;
}

function recomputeBuckets(votes, existingScores, legacyCount) {
  if (votes.length > 0) {
    let s5 = 0;
    let s1 = 0;
    let s3 = 0;
    for (const v of votes) {
      if (v.s === 5) s5 += 5;
      else if (v.s === 3) s3 += 3;
      else s1 += 1;
    }
    return [s5, s1, s3];
  }
  return normalizeLikeScoresArray(existingScores, legacyCount);
}

export function serializeWeightedLikeState({
  likeScores,
  likeVotes,
  legacyLikedBy,
  legacyCount = 0,
  viewerUsername = "",
}) {
  const viewer = String(viewerUsername || "").trim();
  const votes = cleanVoteList(likeVotes);
  const voteEntry = viewer ? votes.find((v) => v.u === viewer) : null;
  const legacyLiked =
    Boolean(viewer) &&
    Array.isArray(legacyLikedBy) &&
    legacyLikedBy.some((u) => String(u || "").trim() === viewer);

  const hasStructuredScores =
    Array.isArray(likeScores) &&
    likeScores.length === 3 &&
    likeScores.some((n) => Number(n) > 0);

  const scores = hasStructuredScores
    ? normalizeLikeScoresArray(likeScores)
    : votes.length > 0
      ? recomputeBuckets(votes, likeScores, legacyCount)
      : normalizeLikeScoresArray(
          likeScores,
          Math.max(Number(legacyCount) || 0, Array.isArray(legacyLikedBy) ? legacyLikedBy.filter((u) => u && u !== "Person").length : 0),
        );

  const userLikeScore = voteEntry ? voteEntry.s : legacyLiked ? 1 : 0;
  const liked = userLikeScore > 0;
  const likesCount = computeTotalLikes(scores);
  const dominantLikeScore = computeDominantLikeScore(scores);

  return {
    liked,
    userLikeScore,
    likeScores: scores,
    likesCount,
    dominantLikeScore,
    dominantColor: scoreToColor(dominantLikeScore),
  };
}

export function applyWeightedLikeUpdate({
  likeScores,
  likeVotes,
  legacyLikedBy,
  legacyCount = 0,
  username,
  action,
  score,
}) {
  const user = String(username || "").trim();
  if (!user) throw new Error("Username is required");

  const votes = cleanVoteList(likeVotes);
  const cleanLegacy = Array.isArray(legacyLikedBy)
    ? legacyLikedBy.filter((u) => typeof u === "string" && u.trim() && u !== "Person")
    : [];

  const hasStructuredScores =
    Array.isArray(likeScores) &&
    likeScores.length === 3 &&
    likeScores.some((n) => Number(n) > 0);

  let scores = hasStructuredScores
    ? normalizeLikeScoresArray(likeScores)
    : votes.length > 0
      ? recomputeBuckets(votes, null, 0)
      : normalizeLikeScoresArray(likeScores, Math.max(Number(legacyCount) || 0, cleanLegacy.length));

  const existingIdx = votes.findIndex((v) => v.u === user);
  const legacyHadUser = cleanLegacy.includes(user);
  const prevScore = existingIdx !== -1 ? votes[existingIdx].s : legacyHadUser ? 1 : 0;

  const requestedScore = normalizeLikeScore(score);
  const normalizedAction = String(action || "").trim().toLowerCase();

  let targetScore = prevScore;
  let isFreshLike = false;

  if (normalizedAction === "unlike") {
    targetScore = 0;
  } else if (normalizedAction === "set" && requestedScore) {
    targetScore = requestedScore;
    isFreshLike = prevScore === 0;
  } else if (requestedScore && !normalizedAction) {
    targetScore = requestedScore;
    isFreshLike = prevScore === 0;
  } else {
    // Legacy toggle fallback
    if (prevScore > 0) {
      targetScore = 0;
    } else {
      targetScore = 1;
      isFreshLike = true;
    }
  }

  // Subtract previous bucket safely
  if (prevScore > 0) {
    const prevIdx = scoreToIndex(prevScore);
    if (prevIdx >= 0) {
      scores[prevIdx] = Math.max(0, scores[prevIdx] - prevScore);
    }
  }

  // Add new bucket safely
  if (targetScore > 0) {
    const nextIdx = scoreToIndex(targetScore);
    if (nextIdx >= 0) {
      scores[nextIdx] = Math.max(0, scores[nextIdx] + targetScore);
    }
  }

  // Keep vote list synced without duplicates
  const nextVotes = votes.filter((v) => v.u !== user);
  if (targetScore > 0) {
    nextVotes.push({ u: user, s: targetScore });
  }

  // Keep legacy likedBy / likedArray synced for notifications, feed rankings, and older views
  const nextLegacy = cleanLegacy.filter((u) => u !== user);
  if (targetScore > 0) {
    nextLegacy.push(user);
  }

  const likesCount = computeTotalLikes(scores);
  const dominantLikeScore = computeDominantLikeScore(scores);

  return {
    liked: targetScore > 0,
    isFreshLike,
    userLikeScore: targetScore,
    prevLikeScore: prevScore,
    likeScores: scores,
    likesCount,
    dominantLikeScore,
    dominantColor: scoreToColor(dominantLikeScore),
    likeVotes: nextVotes,
    likedBy: nextLegacy,
  };
}
