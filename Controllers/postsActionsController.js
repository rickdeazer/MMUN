import mongoose from "mongoose";
import sanitize from "sanitize-html";
import { Posts, feedback, postComments, userModel } from "../models/models.js";
import { dispatchNotic } from "./noticspagecontroller.js";

function sanitizePlain(val, maxLen = 2000) {
  if (val === undefined || val === null) return "";
  const cleaned = sanitize(String(val), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

export async function getSavedPostIds(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    if (!username) return res.json({ success: true, savedIds: [] });

    const userDoc = await userModel
      .findOne({ username }, { savedPosts: 1 })
      .lean();
    const savedIds = Array.isArray(userDoc?.savedPosts)
      ? userDoc.savedPosts.map((id) => String(id))
      : [];

    return res.json({ success: true, savedIds });
  } catch (err) {
    console.error("[postsActionsController] getSavedPostIds error:", err);
    return res.status(500).json({ success: false, savedIds: [] });
  }
}

export async function toggleSavePost(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const postId = String(req.params.postId || "").trim();
    if (!username || !mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }

    const userDoc = await userModel
      .findOne({ username }, { savedPosts: 1 })
      .lean();
    if (!userDoc) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    const currentSaved = Array.isArray(userDoc.savedPosts)
      ? userDoc.savedPosts.map((id) => String(id))
      : [];
    const alreadySaved = currentSaved.includes(postId);

    if (alreadySaved) {
      await userModel.updateOne({ username }, { $pull: { savedPosts: postId } });
    } else {
      await userModel.updateOne(
        { username },
        { $addToSet: { savedPosts: postId } },
      );
    }

    return res.json({ success: true, saved: !alreadySaved });
  } catch (err) {
    console.error("[postsActionsController] toggleSavePost error:", err);
    return res.status(500).json({ success: false, error: "Could not save post." });
  }
}

export async function updatePostCaption(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const postId = String(req.params.postId || "").trim();
    if (!username || !mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }

    const post = await Posts.findById(postId);
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found." });
    }

    if (String(post.fromName || "").trim().toLowerCase() !== username.toLowerCase()) {
      return res.status(403).json({
        success: false,
        error: "You can only edit your own posts.",
      });
    }

    const nextDesc = sanitizePlain(req.body?.description ?? "", 2500);
    const hasMedia = Array.isArray(post.mediaLinks) && post.mediaLinks.length > 0;
    if (!nextDesc && !hasMedia) {
      return res.status(400).json({
        success: false,
        error: "Text-only posts cannot have an empty caption.",
      });
    }

    post.description = nextDesc;
    await post.save();

    return res.json({ success: true, description: post.description });
  } catch (err) {
    console.error("[postsActionsController] updatePostCaption error:", err);
    return res.status(500).json({ success: false, error: "Failed to update post." });
  }
}

export async function deleteUserPost(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const postId = String(req.params.postId || "").trim();
    if (!username || !mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }

    const post = await Posts.findById(postId);
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found." });
    }

    if (String(post.fromName || "").trim().toLowerCase() !== username.toLowerCase()) {
      return res.status(403).json({
        success: false,
        error: "You can only delete your own posts.",
      });
    }

    await Promise.all([
      Posts.deleteOne({ _id: post._id }),
      postComments.deleteMany({ postId: post._id }).catch(() => {}),
    ]);

    return res.json({ success: true, postId });
  } catch (err) {
    console.error("[postsActionsController] deleteUserPost error:", err);
    return res.status(500).json({ success: false, error: "Failed to delete post." });
  }
}

export async function reportPost(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const postId = String(req.params.postId || "").trim();
    if (!username || !mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID." });
    }

    const post = await Posts.findById(postId, { fromName: 1, description: 1 }).lean();
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found." });
    }

    const reason = sanitizePlain(req.body?.reason || "Inappropriate content", 200) || "Inappropriate content";
    const reportPageKey = `post-report:${postId}`;

    const existing = await feedback.findOne({ username, page: reportPageKey }).lean();
    if (existing) {
      return res.json({
        success: true,
        alreadyReported: true,
        message: "You already reported this post.",
      });
    }

    await feedback.create({
      page: reportPageKey,
      vote: "false",
      ownOopinion: `Author: ${post.fromName || "unknown"} | Reason: ${reason}`,
      username,
    });

    userModel
      .find({ Role: /^(admin|founder)$/i }, { _id: 0, username: 1 })
      .limit(20)
      .lean()
      .then((admins) => {
        const names = admins.map((a) => a.username).filter(Boolean);
        if (!names.length) return;
        dispatchNotic({
          recipients: names,
          group: "activity",
          channel: "notics",
          catchyTag: "REPORT:",
          kindLabel: "Post Reported",
          kindMod: "is-warn",
          actor: username,
          actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
          headline: `reported a post by @${post.fromName || "unknown"}`,
          body: `Reason: ${reason}`,
          targetType: "post",
          targetId: postId,
          targetUrl: "/admin",
          pushTitle: "Post Report Submitted",
          pushBody: `@${username} reported a post by @${post.fromName || "unknown"}: ${reason}`,
          isHeadsUp: true,
          dedupeKey: `post-report:${postId}:${username}`,
        }).catch(() => {});
      })
      .catch(() => {});

    return res.json({
      success: true,
      message: "Report submitted for review.",
    });
  } catch (err) {
    console.error("[postsActionsController] reportPost error:", err);
    return res.status(500).json({ success: false, error: "Failed to submit report." });
  }
}
