import mongoose from "mongoose";
import sanitize from "sanitize-html";
import { Posts, feedback, postComments, userModel } from "../models/models.js";
import { createNoticAnnouncement, notifyPostComment } from "./noticspagecontroller.js";

function cleanPlainText(val, maxLen = 1000) {
  if (val === undefined || val === null) return "";
  const cleaned = sanitize(String(val), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

function formatTimeAgo(dateVal) {
  if (!dateVal) return "Just now";
  const ts = new Date(dateVal).getTime();
  if (!Number.isFinite(ts)) return "Just now";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  const weeks = Math.floor(days / 7);
  if (weeks < 5) return `${weeks}w`;
  return new Date(ts).toLocaleDateString([], { day: "numeric", month: "short" });
}

function serializeComment(doc, postOwner, viewerUsername, authorMetaMap) {
  const from = String(doc.from || "").trim();
  const likedBy = Array.isArray(doc.likedBy) ? doc.likedBy : [];
  const meta = authorMetaMap.get(from) || {};
  const isCreator = Boolean(
    postOwner && from && from.toLowerCase() === postOwner.toLowerCase(),
  );
  const isMine = Boolean(
    viewerUsername && from && from.toLowerCase() === viewerUsername.toLowerCase(),
  );
  const isPostOwner = Boolean(
    viewerUsername && postOwner && postOwner.toLowerCase() === viewerUsername.toLowerCase(),
  );
  const creatorLiked = Boolean(
    postOwner &&
      likedBy.some((u) => String(u || "").toLowerCase() === postOwner.toLowerCase()),
  );
  const hasLiked = Boolean(
    viewerUsername &&
      likedBy.some((u) => String(u || "").toLowerCase() === viewerUsername.toLowerCase()),
  );

  return {
    _id: String(doc._id),
    id: String(doc._id),
    postId: String(doc.postId),
    parentId: doc.parentId ? String(doc.parentId) : null,
    replyToCommentId: doc.replyToCommentId ? String(doc.replyToCommentId) : null,
    replyToAuthor: String(doc.replyToAuthor || "").trim(),
    from,
    fromAvatar: meta.profileLink || "",
    fromInstitution: meta.Institution || "",
    fromRole: meta.Role || "",
    comment: String(doc.comment || ""),
    likesCount: Math.max(Number(doc.likes || 0), likedBy.length),
    hasLiked,
    creatorLiked,
    isCreator,
    isMine,
    canPin: !doc.parentId && isPostOwner,
    canEdit: isMine,
    canDelete: isMine || isPostOwner,
    isPinned: Boolean(doc.isPinned),
    isEdited: Boolean(doc.isEdited),
    time: doc.time || new Date(),
    timeAgo: formatTimeAgo(doc.time),
  };
}

async function buildAuthorMetaMap(usernames) {
  const cleanNames = [
    ...new Set((usernames || []).map((u) => String(u || "").trim()).filter(Boolean)),
  ];
  const map = new Map();
  if (!cleanNames.length) return map;

  const docs = await userModel
    .find(
      { username: { $in: cleanNames } },
      { username: 1, profileLink: 1, Institution: 1, Role: 1 },
    )
    .lean();

  for (const u of docs) {
    if (!u?.username) continue;
    map.set(String(u.username).trim(), {
      profileLink: u.profileLink || "",
      Institution: u.Institution || "",
      Role: u.Role || "",
    });
  }
  return map;
}

/**
 * GET /api/posts/:postId/comments?sort=top|newest
 */
export async function getPostComments(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();
    const sortMode = String(req.query?.sort || "top").toLowerCase() === "newest" ? "newest" : "top";

    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const [postDoc, rawComments] = await Promise.all([
      Posts.findById(postObjId, { fromName: 1, fromPic: 1, description: 1 }).lean(),
      postComments
        .find({ $or: [{ postId: postObjId }, { postId }] })
        .sort({ time: 1 })
        .lean(),
    ]);

    if (!postDoc) {
      return res.status(404).json({ success: false, error: "Post not found." });
    }

    const postOwner = String(postDoc.fromName || "").trim();
    const authors = rawComments.map((c) => c.from);
    if (postOwner) authors.push(postOwner);
    const authorMetaMap = await buildAuthorMetaMap(authors);

    const formatted = rawComments.map((doc) =>
      serializeComment(doc, postOwner, viewerUsername, authorMetaMap),
    );

    const topLevel = formatted.filter((c) => !c.parentId);
    const repliesByParent = new Map();
    for (const c of formatted) {
      if (!c.parentId) continue;
      if (!repliesByParent.has(c.parentId)) repliesByParent.set(c.parentId, []);
      repliesByParent.get(c.parentId).push(c);
    }

    // Sort replies chronologically so conversations read naturally top-to-bottom
    for (const list of repliesByParent.values()) {
      list.sort((a, b) => new Date(a.time) - new Date(b.time));
    }

    // Sort top-level comments: pinned always first, then top or newest
    topLevel.sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortMode === "newest") {
        return new Date(b.time) - new Date(a.time);
      }
      const aReplies = (repliesByParent.get(a._id) || []).length;
      const bReplies = (repliesByParent.get(b._id) || []).length;
      const aScore = a.likesCount * 2 + aReplies * 1.5 + (a.isCreator ? 1 : 0);
      const bScore = b.likesCount * 2 + bReplies * 1.5 + (b.isCreator ? 1 : 0);
      if (bScore !== aScore) return bScore - aScore;
      return new Date(b.time) - new Date(a.time);
    });

    const threads = topLevel.map((parent) => ({
      ...parent,
      replies: repliesByParent.get(parent._id) || [],
    }));

    return res.json({
      success: true,
      postId,
      postOwner,
      postOwnerAvatar: authorMetaMap.get(postOwner)?.profileLink || postDoc.fromPic || "",
      sort: sortMode,
      totalCount: formatted.length,
      threads,
    });
  } catch (err) {
    console.error("[reelsCommentsController] getPostComments error:", err);
    return res.status(500).json({ success: false, error: "Could not load comments." });
  }
}

/**
 * POST /api/posts/:postId/comments
 */
export async function createPostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();
    const text = cleanPlainText(req.body?.comment || "", 1000);
    const rawParentId = String(req.body?.parentId || "").trim();
    const rawReplyToId = String(req.body?.replyToCommentId || "").trim();

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }
    if (!text) {
      return res.status(400).json({ success: false, error: "Comment cannot be empty." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const postDoc = await Posts.findById(postObjId, {
      fromName: 1,
      mediaLinks: 1,
      mediaTypes: 1,
      description: 1,
    }).lean();

    if (!postDoc) {
      return res.status(404).json({ success: false, error: "Post not found." });
    }

    const postOwner = String(postDoc.fromName || "").trim();
    let resolvedParentId = null;
    let resolvedReplyToId = null;
    let replyToAuthor = "";

    const lookupTargetId = mongoose.isValidObjectId(rawReplyToId)
      ? rawReplyToId
      : mongoose.isValidObjectId(rawParentId)
        ? rawParentId
        : "";

    if (lookupTargetId) {
      const targetDoc = await postComments
        .findOne({ _id: lookupTargetId, $or: [{ postId: postObjId }, { postId }] })
        .lean();
      if (!targetDoc) {
        return res.status(404).json({ success: false, error: "Target comment not found." });
      }
      resolvedParentId = targetDoc.parentId || targetDoc._id;
      resolvedReplyToId = targetDoc._id;
      replyToAuthor = String(targetDoc.from || "").trim();
    }

    const created = await postComments.create({
      postId: postObjId,
      parentId: resolvedParentId,
      replyToCommentId: resolvedReplyToId,
      replyToAuthor,
      from: viewerUsername,
      to: postOwner,
      comment: text,
      time: new Date(),
    });

    const totalCount = await postComments.countDocuments({
      $or: [{ postId: postObjId }, { postId }],
    });

    const authorMetaMap = await buildAuthorMetaMap([viewerUsername, postOwner]);
    const serialized = serializeComment(created.toObject(), postOwner, viewerUsername, authorMetaMap);
    serialized.timeAgo = "Just now";

    setImmediate(async () => {
      try {
        if (replyToAuthor && replyToAuthor.toLowerCase() !== viewerUsername.toLowerCase()) {
          await createNoticAnnouncement({
            recipients: [replyToAuthor],
            group: "social",
            channel: "posts",
            catchyTag: "REPLY:",
            kindLabel: "Comment Reply 💬",
            actor: viewerUsername,
            actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
            headline: "replied to your comment",
            body: `↩️ "${text.slice(0, 120)}"`,
            targetType: "post",
            targetId: postId,
            targetUrl: `/modern/post/${encodeURIComponent(postId)}`,
            buttons: [{ action: "view-comment", label: "View Thread", style: "is-primary" }],
            pushTitle: `↩️ @${viewerUsername} replied to you`,
            pushBody: text.slice(0, 140),
            isHeadsUp: false,
          }).catch(() => {});
        }

        if (
          postOwner &&
          postOwner.toLowerCase() !== viewerUsername.toLowerCase() &&
          postOwner.toLowerCase() !== replyToAuthor.toLowerCase()
        ) {
          await notifyPostComment(viewerUsername, postOwner, text, postDoc, req.user?.profileLink || "");
        }
      } catch (notifyErr) {
        console.warn("[reelsCommentsController] notify warning:", notifyErr.message);
      }
    });

    return res.status(201).json({
      success: true,
      totalCount,
      comment: serialized,
    });
  } catch (err) {
    console.error("[reelsCommentsController] createPostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not post comment." });
  }
}

/**
 * POST /api/posts/:postId/comments/:commentId/like
 */
export async function toggleLikePostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const [postDoc, commentDoc] = await Promise.all([
      Posts.findById(postObjId, { fromName: 1 }).lean(),
      postComments.findOne({ _id: commentId, $or: [{ postId: postObjId }, { postId }] }),
    ]);

    if (!postDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }

    const likedBy = Array.isArray(commentDoc.likedBy) ? [...commentDoc.likedBy] : [];
    const alreadyLiked = likedBy.includes(viewerUsername);
    const nextLikedBy = alreadyLiked
      ? likedBy.filter((u) => u !== viewerUsername)
      : [...likedBy, viewerUsername];

    commentDoc.likedBy = nextLikedBy;
    commentDoc.likes = nextLikedBy.length;
    await commentDoc.save();

    const postOwner = String(postDoc.fromName || "").trim();
    const creatorLiked = Boolean(
      postOwner &&
        nextLikedBy.some((u) => String(u || "").toLowerCase() === postOwner.toLowerCase()),
    );

    if (
      !alreadyLiked &&
      commentDoc.from &&
      String(commentDoc.from).toLowerCase() !== viewerUsername.toLowerCase()
    ) {
      createNoticAnnouncement({
        async: true,
        recipients: [commentDoc.from],
        group: "social",
        channel: "posts",
        catchyTag: "LIKE:",
        kindLabel: "Comment Like",
        actor: viewerUsername,
        actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
        headline: "liked your comment",
        body: String(commentDoc.comment || "").slice(0, 140),
        targetType: "post",
        targetId: postId,
        targetUrl: `/modern/post/${encodeURIComponent(postId)}`,
        pushTitle: `@${viewerUsername} liked your comment`,
        pushBody: String(commentDoc.comment || "").slice(0, 120),
        isHeadsUp: false,
        dedupeKey: `comment-like:${commentId}:${viewerUsername}`,
      });
    }

    return res.json({
      success: true,
      commentId,
      liked: !alreadyLiked,
      likesCount: nextLikedBy.length,
      creatorLiked,
    });
  } catch (err) {
    console.error("[reelsCommentsController] toggleLikePostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not update comment like." });
  }
}

/**
 * POST /api/posts/:postId/comments/:commentId/pin
 */
export async function togglePinPostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const [postDoc, commentDoc] = await Promise.all([
      Posts.findById(postObjId, { fromName: 1 }).lean(),
      postComments.findOne({ _id: commentId, $or: [{ postId: postObjId }, { postId }] }),
    ]);

    if (!postDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }
    if (String(postDoc.fromName || "").trim().toLowerCase() !== viewerUsername.toLowerCase()) {
      return res.status(403).json({ success: false, error: "Only the post creator can pin comments." });
    }
    if (commentDoc.parentId) {
      return res.status(400).json({ success: false, error: "Only top-level comments can be pinned." });
    }

    const nextPinned = !commentDoc.isPinned;
    if (nextPinned) {
      await postComments.updateMany(
        { $or: [{ postId: postObjId }, { postId }], isPinned: true },
        { $set: { isPinned: false } },
      );
    }
    commentDoc.isPinned = nextPinned;
    await commentDoc.save();

    if (
      nextPinned &&
      commentDoc.from &&
      String(commentDoc.from).toLowerCase() !== viewerUsername.toLowerCase()
    ) {
      createNoticAnnouncement({
        async: true,
        recipients: [commentDoc.from],
        group: "social",
        channel: "posts",
        catchyTag: "PIN:",
        kindLabel: "Comment Pinned",
        actor: viewerUsername,
        actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
        headline: "pinned your comment",
        body: String(commentDoc.comment || "").slice(0, 140),
        targetType: "post",
        targetId: postId,
        targetUrl: `/modern/post/${encodeURIComponent(postId)}`,
        pushTitle: `@${viewerUsername} pinned your comment`,
        pushBody: String(commentDoc.comment || "").slice(0, 120),
        isHeadsUp: false,
        dedupeKey: `comment-pin:${commentId}`,
      });
    }

    return res.json({ success: true, commentId, isPinned: nextPinned });
  } catch (err) {
    console.error("[reelsCommentsController] togglePinPostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not pin comment." });
  }
}

/**
 * PATCH /api/posts/:postId/comments/:commentId
 */
export async function editPostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();
    const text = cleanPlainText(req.body?.comment || "", 1000);

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }
    if (!text) {
      return res.status(400).json({ success: false, error: "Comment cannot be empty." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const commentDoc = await postComments.findOne({
      _id: commentId,
      $or: [{ postId: postObjId }, { postId }],
    });

    if (!commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }
    if (String(commentDoc.from || "").trim().toLowerCase() !== viewerUsername.toLowerCase()) {
      return res.status(403).json({ success: false, error: "You can only edit your own comments." });
    }

    commentDoc.comment = text;
    commentDoc.isEdited = true;
    commentDoc.editedAt = new Date();
    await commentDoc.save();

    return res.json({
      success: true,
      commentId,
      comment: commentDoc.comment,
      isEdited: true,
    });
  } catch (err) {
    console.error("[reelsCommentsController] editPostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not update comment." });
  }
}

/**
 * DELETE /api/posts/:postId/comments/:commentId
 */
export async function deletePostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const postObjId = new mongoose.Types.ObjectId(postId);
    const [postDoc, commentDoc] = await Promise.all([
      Posts.findById(postObjId, { fromName: 1 }).lean(),
      postComments.findOne({ _id: commentId, $or: [{ postId: postObjId }, { postId }] }).lean(),
    ]);

    if (!commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }

    const isCommentOwner =
      String(commentDoc.from || "").trim().toLowerCase() === viewerUsername.toLowerCase();
    const isPostOwner =
      postDoc &&
      String(postDoc.fromName || "").trim().toLowerCase() === viewerUsername.toLowerCase();

    if (!isCommentOwner && !isPostOwner) {
      return res.status(403).json({ success: false, error: "Not authorized to delete this comment." });
    }

    await postComments.deleteMany({
      $or: [{ _id: commentDoc._id }, { parentId: commentDoc._id }],
    });

    const totalCount = await postComments.countDocuments({
      $or: [{ postId: postObjId }, { postId }],
    });

    return res.json({ success: true, commentId, totalCount });
  } catch (err) {
    console.error("[reelsCommentsController] deletePostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not delete comment." });
  }
}

/**
 * POST /api/posts/:postId/comments/:commentId/report
 */
export async function reportPostComment(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    const viewerUsername = String(req.user?.username || "").trim();

    if (!viewerUsername) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    if (!mongoose.isValidObjectId(postId) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const commentDoc = await postComments.findById(commentId, { from: 1, comment: 1 }).lean();
    if (!commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }

    const reportKey = `comment-report:${commentId}`;
    const existing = await feedback.findOne({ username: viewerUsername, page: reportKey }).lean();
    if (existing) {
      return res.json({
        success: true,
        alreadyReported: true,
        message: "Comment already reported.",
      });
    }

    const reason = cleanPlainText(req.body?.reason || "Inappropriate comment", 200) || "Inappropriate comment";
    await feedback.create({
      page: reportKey,
      vote: "false",
      ownOopinion: `Post: ${postId} | Author: ${commentDoc.from || "unknown"} | Reason: ${reason} | Text: ${String(commentDoc.comment || "").slice(0, 120)}`,
      username: viewerUsername,
    });

    userModel
      .find({ Role: /^(admin|founder)$/i }, { _id: 0, username: 1 })
      .limit(20)
      .lean()
      .then((admins) => {
        const names = admins.map((a) => a.username).filter(Boolean);
        if (!names.length) return;
        createNoticAnnouncement({
          async: true,
          recipients: names,
          group: "activity",
          channel: "notics",
          catchyTag: "REPORT:",
          kindLabel: "Comment Reported",
          kindMod: "is-warn",
          actor: viewerUsername,
          actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
          headline: `reported a comment by @${commentDoc.from || "unknown"}`,
          body: `Reason: ${reason}`,
          targetType: "post",
          targetId: postId,
          targetUrl: "/admin",
          pushTitle: "Comment Report Submitted",
          pushBody: `@${viewerUsername} reported a comment by @${commentDoc.from || "unknown"}: ${reason}`,
          isHeadsUp: true,
          dedupeKey: `comment-report:${commentId}:${viewerUsername}`,
        });
      })
      .catch(() => {});

    return res.json({ success: true, message: "Comment reported for review." });
  } catch (err) {
    console.error("[reelsCommentsController] reportPostComment error:", err);
    return res.status(500).json({ success: false, error: "Could not report comment." });
  }
}
