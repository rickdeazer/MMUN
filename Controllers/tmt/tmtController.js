import mongoose from "mongoose";
import { Notic, TmtPost, userModel } from "../../models/models.js";
import {
  formatNoticDoc,
  formatRelativeTime,
  getNotifierIo,
} from "../announcements/catchyNotifier.js";

const QUICK_DESTINATIONS = new Set([
  "Dinner",
  "Lunch",
  "Breakfast",
  "Mabs",
  "Class",
  "CAT",
  "EXAM",
  "Other",
]);

const VALID_ROLES = new Set([
  "Only take me",
  "Take me and sit with me",
  "Other",
]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function extractUserImages(userDoc) {
  const fromArray = Array.isArray(userDoc?.profileImages)
    ? userDoc.profileImages
    : [];
  const fromGallery = Array.isArray(userDoc?.gallaryLinks)
    ? userDoc.gallaryLinks
    : String(userDoc?.gallaryLinks || "")
        .split(",")
        .map((s) => s.trim());

  const uploaded = [...fromArray, ...fromGallery]
    .map((u) => String(u || "").trim())
    .filter((u) => Boolean(u) && !u.includes("defaultProfile"));

  const dedupedUploaded = [...new Set(uploaded)];
  const profileLink = String(userDoc?.profileLink || "").trim() || "/mediafiles/defaultProfile.png";

  // If user has uploaded profile gallery/array images in DB, include profileLink + uploaded choices
  if (dedupedUploaded.length > 0) {
    const allChoices = profileLink && !profileLink.includes("defaultProfile")
      ? [...new Set([profileLink, ...dedupedUploaded])]
      : dedupedUploaded;
    return {
      profileLink,
      hasUploadedImages: true,
      uploadedImages: allChoices,
    };
  }

  return {
    profileLink,
    hasUploadedImages: false,
    uploadedImages: [],
  };
}

function resolveMeetupTimestamp(meetupTimeStr, clientMeetupAtIso) {
  if (clientMeetupAtIso) {
    const parsed = new Date(clientMeetupAtIso);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }

  const m = String(meetupTimeStr || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hh,
    mm,
    0,
    0,
  );
  // If user enters an early-morning or upcoming time earlier in clock-face than now (e.g. >5m ago), move to tomorrow
  if (target.getTime() <= now.getTime() - 5 * 60 * 1000) {
    target.setDate(target.getDate() + 1);
  }
  return target;
}

function formatTmtDoc(doc, currentUsername = "") {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const requests = Array.isArray(obj.requests) ? obj.requests : [];
  const isMine = Boolean(currentUsername && obj.owner === currentUsername);
  const myReq = currentUsername
    ? requests.find((r) => r.requester === currentUsername)
    : null;

  return {
    id: String(obj._id || obj.id || ""),
    mode: obj.mode === "tyt" ? "tyt" : "tmt",
    destination: obj.destination || "Other",
    customDestination: obj.customDestination || "",
    roleOption: obj.roleOption || "Only take me",
    customRole: obj.customRole || "",
    meetupSpot: obj.meetupSpot || "",
    meetupTime: obj.meetupTime || "",
    meetupAt: obj.meetupAt ? new Date(obj.meetupAt).toISOString() : null,
    meetupAtMs: obj.meetupAt ? new Date(obj.meetupAt).getTime() : 0,
    note: obj.note || "",
    postImage: obj.postImage || obj.ownerAvatar || "/mediafiles/defaultProfile.png",
    owner: obj.owner || "",
    ownerAvatar: obj.ownerAvatar || "/mediafiles/defaultProfile.png",
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    postedLabel: formatRelativeTime(obj.createdAt),
    isMine,
    requestsCount: requests.length,
    myRequest: myReq
      ? {
          id: String(myReq._id || ""),
          status: myReq.status || "pending",
          message: myReq.message || "",
        }
      : null,
    requests: isMine
      ? requests.map((r) => ({
          id: String(r._id || ""),
          requester: r.requester,
          requesterAvatar: r.requesterAvatar || "/mediafiles/defaultProfile.png",
          message: r.message || "",
          status: r.status || "pending",
          createdLabel: formatRelativeTime(r.createdAt),
        }))
      : [],
  };
}

async function emitTmtNotic({ recipient, actor, actorAvatar, headline, body, targetId }) {
  if (!recipient || recipient === actor) return;
  try {
    const doc = await Notic.create({
      recipientUsername: recipient,
      group: "social",
      channel: "notics",
      catchyTag: "TMT:",
      kindLabel: "Take Me To",
      kindMod: "is-arena",
      actor,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline,
      body: body || "",
      targetType: "tmt",
      targetId: String(targetId || ""),
      targetUrl: "/tmt",
      unread: true,
      buttons: [
        { action: "open-tmt", label: "View on TMT", style: "is-primary" },
      ],
    });
    const io = getNotifierIo();
    if (io) {
      io.to(`user:${recipient.toLowerCase()}`).emit("new_notic", formatNoticDoc(doc));
    }
  } catch (err) {
    console.warn("[tmtController] Notic warning:", err.message);
  }
}

export async function getTmtState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const modeFilter = String(req.query?.mode || "").trim().toLowerCase();
    const now = new Date();

    const query = {
      cancelled: { $ne: true },
      meetupAt: { $gt: now },
    };
    if (modeFilter === "tmt" || modeFilter === "tyt") {
      query.mode = modeFilter;
    }

    const [userDoc, postDocs] = await Promise.all([
      userModel
        .findOne(
          { username },
          { username: 1, profileLink: 1, gallaryLinks: 1, profileImages: 1 },
        )
        .lean(),
      TmtPost.find(query)
        .sort({ meetupAt: 1, createdAt: -1 })
        .limit(80)
        .lean(),
    ]);

    const imageMeta = extractUserImages(userDoc || req.user);

    return res.json({
      success: true,
      user: {
        username,
        profileLink: imageMeta.profileLink,
        hasUploadedImages: imageMeta.hasUploadedImages,
        uploadedImages: imageMeta.uploadedImages,
      },
      posts: postDocs.map((d) => formatTmtDoc(d, username)),
    });
  } catch (err) {
    console.error("[tmtController] getTmtState error:", err);
    return res.status(500).json({ success: false, error: "Could not load TMT feed" });
  }
}

export async function createTmtPost(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const b = req.body || {};
    const mode = String(b.mode || "tmt").trim().toLowerCase() === "tyt" ? "tyt" : "tmt";

    const rawDest = String(b.destination || "").trim();
    const destination = QUICK_DESTINATIONS.has(rawDest) ? rawDest : rawDest ? "Other" : "";
    const customDestination =
      destination === "Other"
        ? String(b.customDestination || rawDest || "").trim()
        : String(b.customDestination || "").trim();

    if (!destination) {
      return res.status(400).json({
        success: false,
        error: "Choose where to go first.",
      });
    }
    if (destination === "Other" && !customDestination) {
      return res.status(400).json({
        success: false,
        error: "Type your destination.",
      });
    }

    const meetupTime = String(b.meetupTime || "").trim();
    const meetupAt = resolveMeetupTimestamp(meetupTime, b.meetupAt);
    if (!meetupTime || !meetupAt) {
      return res.status(400).json({
        success: false,
        error: "Choose a valid meetup time.",
      });
    }
    if (meetupAt.getTime() <= Date.now() - 60 * 1000) {
      return res.status(400).json({
        success: false,
        error: "Meetup time must be upcoming.",
      });
    }

    const rawRole = String(b.roleOption || "Only take me").trim();
    const roleOption = VALID_ROLES.has(rawRole) ? rawRole : "Only take me";
    const customRole = roleOption === "Other" ? String(b.customRole || "").trim() : "";
    const meetupSpot = String(b.meetupSpot || "").trim().slice(0, 120);
    const note = String(b.note || "").trim().slice(0, 300);

    const userDoc = await userModel
      .findOne(
        { username },
        { username: 1, profileLink: 1, gallaryLinks: 1, profileImages: 1 },
      )
      .lean();

    const imageMeta = extractUserImages(userDoc || req.user);
    const requestedImage = String(b.postImage || "").trim();

    let postImage = imageMeta.profileLink;
    if (
      imageMeta.hasUploadedImages &&
      requestedImage &&
      imageMeta.uploadedImages.includes(requestedImage)
    ) {
      postImage = requestedImage;
    }

    const created = await TmtPost.create({
      mode,
      destination,
      customDestination,
      roleOption,
      customRole,
      meetupSpot,
      meetupTime,
      meetupAt,
      note,
      postImage,
      owner: username,
      ownerAvatar: imageMeta.profileLink,
    });

    return res.status(201).json({
      success: true,
      post: formatTmtDoc(created, username),
    });
  } catch (err) {
    console.error("[tmtController] createTmtPost error:", err);
    return res.status(500).json({ success: false, error: "Could not publish post" });
  }
}

export async function requestTmtPost(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid post id" });
    }

    const username = req.user.username.trim();
    const message = String(req.body?.message || "").trim().slice(0, 400);

    const post = await TmtPost.findById(id);
    if (!post || post.cancelled || new Date(post.meetupAt).getTime() <= Date.now()) {
      return res.status(410).json({
        success: false,
        error: "This post has already expired or closed.",
      });
    }

    if (post.owner === username) {
      return res.status(400).json({
        success: false,
        error: "You cannot request your own post.",
      });
    }

    const existing = post.requests.find((r) => r.requester === username);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: "You already sent a request for this post.",
      });
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const avatar = userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png";

    post.requests.unshift({
      requester: username,
      requesterAvatar: avatar,
      message,
      status: "pending",
      createdAt: new Date(),
    });
    await post.save();

    const destLabel = post.destination === "Other" && post.customDestination
      ? post.customDestination
      : post.destination;

    emitTmtNotic({
      recipient: post.owner,
      actor: username,
      actorAvatar: avatar,
      headline:
        post.mode === "tyt"
          ? `wants you to take them to ${destLabel}`
          : `offered to take you to ${destLabel}`,
      body: message || `Meetup at ${post.meetupTime}${post.meetupSpot ? ` · ${post.meetupSpot}` : ""}`,
      targetId: post._id,
    });

    return res.status(201).json({
      success: true,
      post: formatTmtDoc(post, username),
    });
  } catch (err) {
    console.error("[tmtController] requestTmtPost error:", err);
    return res.status(500).json({ success: false, error: "Could not send request" });
  }
}

export async function respondToTmtRequest(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const { id, reqId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(reqId)) {
      return res.status(400).json({ success: false, error: "Invalid request identifier" });
    }

    const status = String(req.body?.status || "").trim().toLowerCase();
    if (status !== "accepted" && status !== "declined") {
      return res.status(400).json({ success: false, error: "Status must be accepted or declined" });
    }

    const username = req.user.username.trim();
    const post = await TmtPost.findById(id);
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }
    if (post.owner !== username) {
      return res.status(403).json({ success: false, error: "Only the post owner can respond" });
    }

    const targetReq = post.requests.id(reqId);
    if (!targetReq) {
      return res.status(404).json({ success: false, error: "Request not found" });
    }

    targetReq.status = status;
    await post.save();

    const destLabel = post.destination === "Other" && post.customDestination
      ? post.customDestination
      : post.destination;

    emitTmtNotic({
      recipient: targetReq.requester,
      actor: username,
      actorAvatar: post.ownerAvatar,
      headline:
        status === "accepted"
          ? `accepted your ${destLabel} request`
          : `declined your ${destLabel} request`,
      body:
        status === "accepted"
          ? `Meet at ${post.meetupTime}${post.meetupSpot ? ` · ${post.meetupSpot}` : ""}`
          : "",
      targetId: post._id,
    });

    return res.json({
      success: true,
      post: formatTmtDoc(post, username),
    });
  } catch (err) {
    console.error("[tmtController] respondToTmtRequest error:", err);
    return res.status(500).json({ success: false, error: "Could not update request" });
  }
}

export async function cancelTmtPost(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid post id" });
    }

    const username = req.user.username.trim();
    const post = await TmtPost.findById(id);
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }
    if (post.owner !== username) {
      return res.status(403).json({ success: false, error: "Only the owner can cancel this post" });
    }

    // Soft-cancel: keep in DB as requested, exclude from FYP
    post.cancelled = true;
    await post.save();

    return res.json({ success: true, id: String(post._id) });
  } catch (err) {
    console.error("[tmtController] cancelTmtPost error:", err);
    return res.status(500).json({ success: false, error: "Could not cancel post" });
  }
}
