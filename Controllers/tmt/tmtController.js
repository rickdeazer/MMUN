import mongoose from "mongoose";
import { TmtPost, TmtRating, userModel } from "../../models/models.js";
import { sanitizeText } from "../../middlewares/validations.js";
import {
  dispatchNotic,
  formatRelativeTime,
  notifyTmtPostCreated,
  notifyTmtRated,
  notifyTmtRequest,
  notifyTmtResponse,
} from "../noticspagecontroller.js";
import {
  MAX_ACTIVE_POST_AGE_MS,
  MAX_MEETUP_AHEAD_HOURS,
  MAX_MEETUP_AHEAD_MS,
  getPersonalizedQuickOptions,
  isTmtPostLive,
  resolveMeetupTimestampStrict,
} from "./tmtOptionsHelper.js";

const VALID_MODES = new Set(["tmt", "tyt", "sit"]);

const QUICK_DESTINATIONS = new Set([
  "Dinner",
  "Lunch",
  "Breakfast",
  "Mabs",
  "Class",
  "CAT",
  "EXAM",
  "Library",
  "Student Centre",
  "Cafeteria",
  "Lecture Hall",
  "Gazebo",
  "Lab",
  "Hostel",
  "Other",
]);

const VALID_ROLES = new Set([
  "Only take me",
  "Take me and sit with me",
  "Just sit together",
  "Study together",
  "Chat & chill",
  "Lunch / snacks",
  "Other",
]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function escapeRegex(str = "") {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeMode(raw) {
  const m = String(raw || "tmt").trim().toLowerCase();
  return VALID_MODES.has(m) ? m : "tmt";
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
  const profileLink =
    String(userDoc?.profileLink || "").trim() || "/Assets/media/defaultProfile.png";

  if (dedupedUploaded.length > 0) {
    const allChoices =
      profileLink && !profileLink.includes("defaultProfile")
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
  return resolveMeetupTimestampStrict(meetupTimeStr, clientMeetupAtIso);
}

async function getRatingSummaryMap(usernames = []) {
  const cleanNames = [
    ...new Set(usernames.map((u) => String(u || "").trim()).filter(Boolean)),
  ];
  if (!cleanNames.length) return new Map();

  const rows = await TmtRating.aggregate([
    { $match: { targetUser: { $in: cleanNames } } },
    {
      $group: {
        _id: "$targetUser",
        avgRating: { $avg: "$stars" },
        ratingCount: { $sum: 1 },
      },
    },
  ]).catch(() => []);

  const map = new Map();
  for (const r of rows) {
    map.set(String(r._id), {
      avgRating: Math.round((Number(r.avgRating) || 0) * 10) / 10,
      ratingCount: Number(r.ratingCount || 0),
    });
  }
  return map;
}

function formatTmtDoc(doc, currentUsername = "", ratingMap = null) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const requests = Array.isArray(obj.requests) ? obj.requests : [];
  const isMine = Boolean(currentUsername && obj.owner === currentUsername);
  const myReq = currentUsername
    ? requests.find((r) => r.requester === currentUsername)
    : null;
  const ownerRating = ratingMap?.get(obj.owner) || { avgRating: 0, ratingCount: 0 };
  const acceptedReqs = requests.filter((r) => r.status === "accepted");

  return {
    id: String(obj._id || obj.id || ""),
    mode: normalizeMode(obj.mode),
    destination: obj.destination || "Other",
    customDestination: obj.customDestination || "",
    roleOption: obj.roleOption || "Only take me",
    customRole: obj.customRole || "",
    meetupSpot: obj.meetupSpot || "",
    meetupTime: obj.meetupTime || "",
    meetupAt: obj.meetupAt ? new Date(obj.meetupAt).toISOString() : null,
    meetupAtMs: obj.meetupAt ? new Date(obj.meetupAt).getTime() : 0,
    note: obj.note || "",
    postImage: obj.postImage || obj.ownerAvatar || "/Assets/media/defaultProfile.png",
    owner: obj.owner || "",
    ownerAvatar: obj.ownerAvatar || "/Assets/media/defaultProfile.png",
    ownerAvgRating: ownerRating.avgRating,
    ownerRatingCount: ownerRating.ratingCount,
    cancelled: Boolean(obj.cancelled),
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    postedLabel: formatRelativeTime(obj.createdAt),
    isMine,
    requestsCount: requests.length,
    acceptedCount: acceptedReqs.length,
    myRequest: myReq
      ? {
          id: String(myReq._id || ""),
          status: myReq.status || "pending",
          message: myReq.message || "",
          exactDetails:
            myReq.status === "accepted" ? myReq.exactDetails || "" : "",
        }
      : null,
    requests: isMine
      ? requests.map((r) => {
          const reqRating = ratingMap?.get(r.requester) || {
            avgRating: 0,
            ratingCount: 0,
          };
          return {
            id: String(r._id || ""),
            requester: r.requester,
            requesterAvatar: r.requesterAvatar || "/Assets/media/defaultProfile.png",
            requesterAvgRating: reqRating.avgRating,
            requesterRatingCount: reqRating.ratingCount,
            message: r.message || "",
            exactDetails: r.status === "accepted" ? r.exactDetails || "" : "",
            status: r.status || "pending",
            createdLabel: formatRelativeTime(r.createdAt),
          };
        })
      : [],
  };
}

export async function getTmtState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const modeFilter = String(req.query?.mode || "").trim().toLowerCase();
    const now = new Date();
    const staleCreatedCutoff = new Date(now.getTime() - MAX_ACTIVE_POST_AGE_MS);
    const maxFutureCutoff = new Date(now.getTime() + MAX_MEETUP_AHEAD_MS + 12 * 60 * 60 * 1000);

    const query = {
      cancelled: { $ne: true },
      meetupAt: { $gt: now, $lte: maxFutureCutoff },
      createdAt: { $gte: staleCreatedCutoff },
    };
    if (VALID_MODES.has(modeFilter)) {
      query.mode = modeFilter;
    }

    const [userDoc, postDocs] = await Promise.all([
      userModel
        .findOne(
          { username },
          {
            username: 1,
            profileLink: 1,
            gallaryLinks: 1,
            profileImages: 1,
            Role: 1,
            year: 1,
            course: 1,
            Institution: 1,
            gender: 1,
          },
        )
        .lean(),
      TmtPost.find(query)
        .sort({ meetupAt: 1, createdAt: -1 })
        .limit(90)
        .lean(),
    ]);

    const livePostDocs = postDocs.filter((d) => isTmtPostLive(d, now));
    const quickOptions = await getPersonalizedQuickOptions(userDoc || req.user);

    const people = [];
    for (const d of livePostDocs) {
      if (d.owner) people.push(d.owner);
      if (d.owner === username && Array.isArray(d.requests)) {
        for (const r of d.requests) {
          if (r?.requester) people.push(r.requester);
        }
      }
    }
    const ratingMap = await getRatingSummaryMap(people);
    const imageMeta = extractUserImages(userDoc || req.user);

    return res.json({
      success: true,
      user: {
        username,
        profileLink: imageMeta.profileLink,
        hasUploadedImages: imageMeta.hasUploadedImages,
        uploadedImages: imageMeta.uploadedImages,
      },
      quickOptions,
      posts: livePostDocs.map((d) => formatTmtDoc(d, username, ratingMap)),
    });
  } catch (err) {
    console.error("[tmtController] getTmtState error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not load TMT feed" });
  }
}

export async function getTmtHistory(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const now = new Date();
    const staleCreatedCutoff = new Date(now.getTime() - MAX_ACTIVE_POST_AGE_MS);

    const docs = await TmtPost.find({
      $and: [
        { $or: [{ owner: username }, { "requests.requester": username }] },
        {
          $or: [
            { cancelled: true },
            { meetupAt: { $lte: now } },
            { createdAt: { $lt: staleCreatedCutoff } },
          ],
        },
      ],
    })
      .sort({ meetupAt: -1, createdAt: -1 })
      .limit(80)
      .lean();

    const postIds = docs.map((d) => d._id);
    const myRatings = postIds.length
      ? await TmtRating.find({ postId: { $in: postIds }, rater: username }).lean()
      : [];

    const ratedLookup = new Map();
    for (const r of myRatings) {
      ratedLookup.set(`${String(r.postId)}:${r.targetUser}`, {
        stars: r.stars,
        comment: r.comment || "",
      });
    }

    const people = [];
    for (const d of docs) {
      if (d.owner) people.push(d.owner);
      for (const reqItem of d.requests || []) {
        if (reqItem?.requester) people.push(reqItem.requester);
      }
    }
    const ratingMap = await getRatingSummaryMap(people);

    const history = docs.map((d) => {
      const pid = String(d._id);
      const isMine = d.owner === username;
      const allReqs = Array.isArray(d.requests) ? d.requests : [];
      const acceptedReqs = allReqs.filter((r) => r.status === "accepted");
      const myReq = allReqs.find((r) => r.requester === username) || null;
      const meetupMs = d.meetupAt ? new Date(d.meetupAt).getTime() : 0;

      const statusLabel = d.cancelled
        ? "Cancelled"
        : acceptedReqs.length > 0
          ? "Completed"
          : "Expired";

      const formattedRequests = isMine
        ? allReqs.map((r) => ({
            id: String(r._id || ""),
            requester: r.requester,
            requesterAvatar: r.requesterAvatar || "/Assets/media/defaultProfile.png",
            message: r.message || "",
            exactDetails: r.status === "accepted" ? r.exactDetails || "" : "",
            status: r.status || "pending",
            createdLabel: formatRelativeTime(r.createdAt),
            myRatingForUser: ratedLookup.get(`${pid}:${r.requester}`) || null,
          }))
        : [];

      return {
        id: pid,
        mode: normalizeMode(d.mode),
        destination: d.destination || "Other",
        customDestination: d.customDestination || "",
        roleOption: d.roleOption || "Only take me",
        customRole: d.customRole || "",
        meetupSpot: d.meetupSpot || "",
        meetupTime: d.meetupTime || "",
        meetupAt: d.meetupAt ? new Date(d.meetupAt).toISOString() : null,
        meetupAtMs: meetupMs,
        createdAt: d.createdAt ? new Date(d.createdAt).getTime() : Date.now(),
        postedLabel: formatRelativeTime(d.createdAt),
        dateLabel: d.meetupAt
          ? new Date(d.meetupAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "",
        statusLabel,
        cancelled: Boolean(d.cancelled),
        isMine,
        owner: d.owner,
        ownerAvatar: d.ownerAvatar || "/Assets/media/defaultProfile.png",
        ownerAvgRating: ratingMap.get(d.owner)?.avgRating || 0,
        requestsCount: allReqs.length,
        joinedCount: acceptedReqs.length,
        joinedCompanions: acceptedReqs.map((r) => ({
          username: r.requester,
          avatar: r.requesterAvatar || "/Assets/media/defaultProfile.png",
          exactDetails:
            isMine || r.requester === username ? r.exactDetails || "" : "",
        })),
        requests: formattedRequests,
        myRequest: myReq
          ? {
              id: String(myReq._id || ""),
              status: myReq.status || "pending",
              message: myReq.message || "",
              exactDetails:
                myReq.status === "accepted" ? myReq.exactDetails || "" : "",
            }
          : null,
        myRatingForOwner: !isMine
          ? ratedLookup.get(`${pid}:${d.owner}`) || null
          : null,
      };
    });

    return res.json({ success: true, history });
  } catch (err) {
    console.error("[tmtController] getTmtHistory error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not load past TMT/SIT history" });
  }
}

export async function createTmtPost(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const b = req.body || {};
    const mode = normalizeMode(b.mode);

    const userDoc = await userModel
      .findOne(
        { username },
        {
          username: 1,
          profileLink: 1,
          gallaryLinks: 1,
          profileImages: 1,
          Role: 1,
          year: 1,
          course: 1,
          Institution: 1,
          gender: 1,
        },
      )
      .lean();

    const quickOptions = await getPersonalizedQuickOptions(userDoc || req.user);
    const dynamicAllowed = new Set(
      (quickOptions.all || []).map((o) => String(o.label || "").trim().toLowerCase()),
    );

    const rawDest = sanitizeText(b.destination || "", 60);
    const matchesHardcoded = QUICK_DESTINATIONS.has(rawDest);
    const matchesDynamic = rawDest && dynamicAllowed.has(rawDest.toLowerCase());
    const destination =
      rawDest === "Other"
        ? "Other"
        : matchesHardcoded || matchesDynamic
          ? rawDest
          : rawDest
            ? "Other"
            : "";
    const customDestination =
      destination === "Other"
        ? sanitizeText(b.customDestination || (rawDest === "Other" ? "" : rawDest) || "", 120)
        : sanitizeText(b.customDestination || "", 120);

    if (!destination) {
      return res.status(400).json({
        success: false,
        error:
          mode === "sit"
            ? "Pick where you are sitting first."
            : "Choose where to go first.",
      });
    }
    if (destination === "Other" && !customDestination) {
      return res.status(400).json({
        success: false,
        error:
          mode === "sit"
            ? "Type the place where you are sitting."
            : "Type your destination.",
      });
    }

    const meetupTime = sanitizeText(b.meetupTime || "", 16);
    const meetupAt = resolveMeetupTimestamp(meetupTime, b.meetupAt);
    if (!meetupTime || !meetupAt) {
      return res.status(400).json({
        success: false,
        error:
          mode === "sit"
            ? `Choose a valid upcoming time (within ${MAX_MEETUP_AHEAD_HOURS} hours).`
            : `Choose a valid upcoming meetup time (within ${MAX_MEETUP_AHEAD_HOURS} hours).`,
      });
    }
    if (meetupAt.getTime() <= Date.now() - 60 * 1000) {
      return res.status(400).json({
        success: false,
        error:
          mode === "sit"
            ? "Time must be upcoming."
            : "Meetup time must be upcoming.",
      });
    }

    const defaultRole = mode === "sit" ? "Just sit together" : "Only take me";
    const rawRole = sanitizeText(b.roleOption || defaultRole, 80);
    const roleOption = VALID_ROLES.has(rawRole) ? rawRole : defaultRole;
    const customRole =
      roleOption === "Other" ? sanitizeText(b.customRole || "", 140) : "";
    const meetupSpot = sanitizeText(b.meetupSpot || "", 120);
    const note = sanitizeText(b.note || "", 300);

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

    notifyTmtPostCreated(created);

    const ratingMap = await getRatingSummaryMap([username]);
    return res.status(201).json({
      success: true,
      post: formatTmtDoc(created, username, ratingMap),
    });
  } catch (err) {
    console.error("[tmtController] createTmtPost error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not publish post" });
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
    const message = sanitizeText(req.body?.message || "", 400);

    const post = await TmtPost.findById(id);
    if (
      !post ||
      post.cancelled ||
      new Date(post.meetupAt).getTime() <= Date.now()
    ) {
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

    const userDoc = await userModel
      .findOne({ username }, { profileLink: 1 })
      .lean();
    const avatar =
      userDoc?.profileLink ||
      req.user.profileLink ||
      "/Assets/media/defaultProfile.png";

    post.requests.unshift({
      requester: username,
      requesterAvatar: avatar,
      message,
      status: "pending",
      createdAt: new Date(),
    });
    await post.save();

    notifyTmtRequest({
      post,
      requesterUsername: username,
      requesterAvatar: avatar,
      message,
    });

    const ratingMap = await getRatingSummaryMap([post.owner, username]);
    return res.status(201).json({
      success: true,
      post: formatTmtDoc(post, username, ratingMap),
    });
  } catch (err) {
    console.error("[tmtController] requestTmtPost error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not send request" });
  }
}

export async function respondToTmtRequest(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const { id, reqId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(reqId)) {
      return res
        .status(400)
        .json({ success: false, error: "Invalid request identifier" });
    }

    const status = String(req.body?.status || "").trim().toLowerCase();
    if (status !== "accepted" && status !== "declined") {
      return res
        .status(400)
        .json({ success: false, error: "Status must be accepted or declined" });
    }

    const exactDetails = sanitizeText(req.body?.exactDetails || "", 300);

    const username = req.user.username.trim();
    const post = await TmtPost.findById(id);
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }
    if (post.owner !== username) {
      return res
        .status(403)
        .json({ success: false, error: "Only the post owner can respond" });
    }

    if (post.mode === "sit" && status === "accepted" && !exactDetails) {
      return res.status(400).json({
        success: false,
        error:
          "Enter your exact seat or spot details so they know where to join you.",
      });
    }

    const targetReq = post.requests.id(reqId);
    if (!targetReq) {
      return res.status(404).json({ success: false, error: "Request not found" });
    }

    targetReq.status = status;
    targetReq.respondedAt = new Date();
    if (status === "accepted" && exactDetails) {
      targetReq.exactDetails = exactDetails;
    } else if (status === "declined") {
      targetReq.exactDetails = "";
    }
    await post.save();

    notifyTmtResponse({
      post,
      requesterUsername: targetReq.requester,
      responderUsername: username,
      responderAvatar: post.ownerAvatar,
      status,
      exactDetails: status === "accepted" ? targetReq.exactDetails : "",
    });

    const people = [post.owner, ...post.requests.map((r) => r.requester)];
    const ratingMap = await getRatingSummaryMap(people);

    return res.json({
      success: true,
      post: formatTmtDoc(post, username, ratingMap),
    });
  } catch (err) {
    console.error("[tmtController] respondToTmtRequest error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not update request" });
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
      return res
        .status(403)
        .json({ success: false, error: "Only the owner can cancel this post" });
    }

    post.cancelled = true;
    await post.save();

    const affectedUsers = [
      ...new Set(
        (Array.isArray(post.requests) ? post.requests : [])
          .filter((r) => r && (r.status === "pending" || r.status === "accepted") && r.requester)
          .map((r) => String(r.requester).trim())
          .filter((u) => u && u.toLowerCase() !== username.toLowerCase()),
      ),
    ];
    if (affectedUsers.length) {
      const dest = post.destination || "TMT meetup";
      dispatchNotic({
        recipients: affectedUsers,
        group: "activity",
        channel: "notics",
        catchyTag: "TMT:",
        kindLabel: "Meetup Cancelled",
        kindMod: "is-warn",
        actor: username,
        actorAvatar: req.user?.profileLink || "/Assets/media/defaultProfile.png",
        headline: `cancelled their ${dest} meetup`,
        body: `@${username} cancelled the ${dest} TMT plan you joined or requested.`,
        targetType: "tmt",
        targetId: String(post._id),
        targetUrl: "/tmt",
        pushTitle: `TMT Cancelled`,
        pushBody: `@${username} cancelled the ${dest} meetup.`,
        isHeadsUp: true,
        dedupeKey: `tmt-cancel:${post._id}`,
      }).catch(() => {});
    }

    return res.json({ success: true, id: String(post._id) });
  } catch (err) {
    console.error("[tmtController] cancelTmtPost error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not cancel post" });
  }
}

export async function getTmtUserTrustProfile(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const viewer = req.user.username.trim();
    const requestedName = sanitizeText(
      decodeURIComponent(String(req.params?.username || "")),
      60,
    ).replace(/^@/, "");

    if (!requestedName) {
      return res.status(400).json({ success: false, error: "Username required" });
    }

    const targetUserDoc = await userModel
      .findOne(
        { username: new RegExp(`^${escapeRegex(requestedName)}$`, "i") },
        {
          username: 1,
          profileLink: 1,
          blogTitle: 1,
          slogan: 1,
          course: 1,
          year: 1,
          aboutMe: 1,
        },
      )
      .lean();

    const targetUsername = targetUserDoc?.username || requestedName;

    const [authoredPosts, participatedPosts, ratingsDocs] = await Promise.all([
      TmtPost.find({ owner: targetUsername })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
      TmtPost.find({
        owner: { $ne: targetUsername },
        requests: {
          $elemMatch: { requester: targetUsername, status: "accepted" },
        },
      })
        .sort({ createdAt: -1 })
        .limit(30)
        .lean(),
      TmtRating.find({ targetUser: targetUsername })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
    ]);

    const raterNames = [
      ...new Set(ratingsDocs.map((r) => r.rater).filter(Boolean)),
    ];
    const raterUsers = raterNames.length
      ? await userModel
          .find(
            { username: { $in: raterNames } },
            { username: 1, profileLink: 1 },
          )
          .lean()
      : [];
    const raterAvatarMap = new Map(
      raterUsers.map((u) => [
        u.username,
        u.profileLink || "/Assets/media/defaultProfile.png",
      ]),
    );

    let totalStars = 0;
    const formattedRatings = ratingsDocs.map((r) => {
      totalStars += Number(r.stars || 0);
      return {
        id: String(r._id),
        postId: String(r.postId),
        mode: normalizeMode(r.mode),
        rater: r.rater,
        raterAvatar:
          raterAvatarMap.get(r.rater) || "/Assets/media/defaultProfile.png",
        stars: Number(r.stars || 5),
        comment: r.comment || "",
        timeLabel: formatRelativeTime(r.createdAt),
      };
    });

    const ratingCount = formattedRatings.length;
    const avgRating = ratingCount
      ? Math.round((totalStars / ratingCount) * 10) / 10
      : 0;

    // Combine authored + joined activity for full picture of user's TMT/TYT/SIT history
    const nowMs = Date.now();
    const activityMap = new Map();

    for (const p of authoredPosts) {
      const acceptedCount = (p.requests || []).filter(
        (r) => r.status === "accepted",
      ).length;
      const meetupMs = p.meetupAt ? new Date(p.meetupAt).getTime() : 0;
      const isLive = !p.cancelled && meetupMs > nowMs;
      activityMap.set(String(p._id), {
        id: String(p._id),
        roleInPost: "host",
        mode: normalizeMode(p.mode),
        destination:
          p.destination === "Other" && p.customDestination
            ? p.customDestination
            : p.destination,
        roleOption:
          p.roleOption === "Other" && p.customRole
            ? p.customRole
            : p.roleOption,
        meetupSpot: p.meetupSpot || "",
        meetupTime: p.meetupTime || "",
        meetupAtMs: meetupMs,
        createdAt: p.createdAt ? new Date(p.createdAt).getTime() : Date.now(),
        postedLabel: formatRelativeTime(p.createdAt),
        dateLabel: p.meetupAt
          ? new Date(p.meetupAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "",
        statusLabel: p.cancelled
          ? "Cancelled"
          : isLive
            ? "Active Now"
            : acceptedCount > 0
              ? "Completed"
              : "Past",
        isLive,
        joinedCount: acceptedCount,
        requestsCount: (p.requests || []).length,
        owner: p.owner,
        ownerAvatar: p.ownerAvatar || "/Assets/media/defaultProfile.png",
      });
    }

    for (const p of participatedPosts) {
      const pid = String(p._id);
      if (activityMap.has(pid)) continue;
      const meetupMs = p.meetupAt ? new Date(p.meetupAt).getTime() : 0;
      const isLive = !p.cancelled && meetupMs > nowMs;
      activityMap.set(pid, {
        id: pid,
        roleInPost: "companion",
        mode: normalizeMode(p.mode),
        destination:
          p.destination === "Other" && p.customDestination
            ? p.customDestination
            : p.destination,
        roleOption: `Joined @${p.owner}`,
        meetupSpot: p.meetupSpot || "",
        meetupTime: p.meetupTime || "",
        meetupAtMs: meetupMs,
        createdAt: p.createdAt ? new Date(p.createdAt).getTime() : Date.now(),
        postedLabel: formatRelativeTime(p.createdAt),
        dateLabel: p.meetupAt
          ? new Date(p.meetupAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
            })
          : "",
        statusLabel: p.cancelled
          ? "Cancelled"
          : isLive
            ? "Accepted · Live"
            : "Joined",
        isLive,
        joinedCount: (p.requests || []).filter((r) => r.status === "accepted")
          .length,
        requestsCount: (p.requests || []).length,
        owner: p.owner,
        ownerAvatar: p.ownerAvatar || "/Assets/media/defaultProfile.png",
      });
    }

    const activities = Array.from(activityMap.values()).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    );

    const stats = {
      total: activities.length,
      tmt: activities.filter((a) => a.mode === "tmt").length,
      tyt: activities.filter((a) => a.mode === "tyt").length,
      sit: activities.filter((a) => a.mode === "sit").length,
      completedWithCompany: activities.filter((a) => a.joinedCount > 0 || a.roleInPost === "companion").length,
      avgRating,
      ratingCount,
    };

    // Determine shared accepted posts between viewer and targetUser for trust rating eligibility
    let ratablePosts = [];
    if (viewer && targetUsername && viewer !== targetUsername) {
      const sharedDocs = await TmtPost.find({
        $or: [
          {
            owner: targetUsername,
            requests: { $elemMatch: { requester: viewer, status: "accepted" } },
          },
          {
            owner: viewer,
            requests: {
              $elemMatch: { requester: targetUsername, status: "accepted" },
            },
          },
        ],
      })
        .sort({ meetupAt: -1 })
        .limit(15)
        .lean();

      if (sharedDocs.length) {
        const sharedIds = sharedDocs.map((d) => d._id);
        const existingViewerRatings = await TmtRating.find({
          postId: { $in: sharedIds },
          rater: viewer,
          targetUser: targetUsername,
        }).lean();
        const existingMap = new Map(
          existingViewerRatings.map((r) => [String(r.postId), r]),
        );

        ratablePosts = sharedDocs.map((d) => {
          const prev = existingMap.get(String(d._id));
          return {
            postId: String(d._id),
            mode: normalizeMode(d.mode),
            destination:
              d.destination === "Other" && d.customDestination
                ? d.customDestination
                : d.destination,
            meetupTime: d.meetupTime || "",
            dateLabel: d.meetupAt
              ? new Date(d.meetupAt).toLocaleDateString("en-US", {
                  month: "short",
                  day: "numeric",
                })
              : "",
            existingStars: prev ? prev.stars : 0,
            existingComment: prev ? prev.comment : "",
          };
        });
      }
    }

    return res.json({
      success: true,
      profile: {
        username: targetUsername,
        isSelf: viewer === targetUsername,
        exists: Boolean(targetUserDoc),
        avatar:
          targetUserDoc?.profileLink ||
          authoredPosts[0]?.ownerAvatar ||
          "/Assets/media/defaultProfile.png",
        blogTitle: targetUserDoc?.blogTitle || "",
        slogan: targetUserDoc?.slogan || "",
        course: targetUserDoc?.course || "",
        year: targetUserDoc?.year || "",
        aboutMe: sanitizeText(targetUserDoc?.aboutMe || "", 200),
        blogUrl: `/modern/${encodeURIComponent(targetUsername)}`,
        stats,
        activities,
        ratings: formattedRatings,
        ratablePosts,
      },
    });
  } catch (err) {
    console.error("[tmtController] getTmtUserTrustProfile error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not load user trust profile" });
  }
}

export async function rateTmtCompanion(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid post id" });
    }

    const rater = req.user.username.trim();
    const targetUser = sanitizeText(req.body?.targetUser || "", 60).replace(
      /^@/,
      "",
    );
    const stars = Math.round(Number(req.body?.stars || 0));
    const comment = sanitizeText(req.body?.comment || "", 320);

    if (!targetUser || targetUser === rater) {
      return res
        .status(400)
        .json({ success: false, error: "Choose a valid companion to rate." });
    }
    if (!Number.isFinite(stars) || stars < 1 || stars > 5) {
      return res
        .status(400)
        .json({ success: false, error: "Rating must be between 1 and 5 stars." });
    }

    const post = await TmtPost.findById(id).lean();
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }

    const reqs = Array.isArray(post.requests) ? post.requests : [];
    const raterWasOwnerWithAcceptedTarget =
      post.owner === rater &&
      reqs.some((r) => r.requester === targetUser && r.status === "accepted");
    const targetWasOwnerWithAcceptedRater =
      post.owner === targetUser &&
      reqs.some((r) => r.requester === rater && r.status === "accepted");

    if (!raterWasOwnerWithAcceptedTarget && !targetWasOwnerWithAcceptedRater) {
      return res.status(403).json({
        success: false,
        error: "You can only rate companions from an accepted TMT, TYT, or SIT.",
      });
    }

    const saved = await TmtRating.findOneAndUpdate(
      { postId: post._id, rater, targetUser },
      {
        $set: {
          mode: normalizeMode(post.mode),
          stars,
          comment,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();

    const raterDoc = await userModel
      .findOne({ username: rater }, { profileLink: 1 })
      .lean();

    notifyTmtRated({
      post,
      targetUser,
      raterUsername: rater,
      raterAvatar: raterDoc?.profileLink || req.user.profileLink || "",
      stars,
      comment,
    });

    return res.status(201).json({
      success: true,
      rating: {
        id: String(saved._id),
        postId: String(saved.postId),
        targetUser: saved.targetUser,
        rater: saved.rater,
        stars: saved.stars,
        comment: saved.comment || "",
      },
    });
  } catch (err) {
    console.error("[tmtController] rateTmtCompanion error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not save rating" });
  }
}
