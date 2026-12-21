import mongoose from "mongoose";
import sanitize from "sanitize-html";
import {
  Arena,
  Group,
  JobListing,
  MabsListing,
  Messages,
  Posts,
  StudyFile,
  TmtPost,
  interests,
  postComments,
  userModel,
} from "../models/models.js";
import { buildViewerContext, canUserAccessFile } from "./files/fileHelpers.js";
import {
  dispatchNotic,
  getNotifierIo,
  notifyDirectMessageNotic,
} from "./noticspagecontroller.js";
import {
  getUserPushTokens,
  sendPushNotification,
} from "./pushNotificationService.js";

const VALID_SHARE_TYPES = new Set([
  "arena",
  "post",
  "job",
  "mabs",
  "group",
  "tmt",
  "file",
  "user",
]);

function sanitizePlain(val, maxLen = 160) {
  if (val === undefined || val === null) return "";
  const cleaned = sanitize(String(val), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

export function slugifyShareSegment(value = "", maxLen = 48) {
  const cleaned = sanitizePlain(String(value).replace(/&/g, " "), 140)
    .replace(/&[a-z0-9#]+;/gi, " ")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!cleaned) return "";
  return cleaned.slice(0, maxLen).replace(/-+$/g, "");
}

export function formatArenaDateSlug(dateVal) {
  if (!dateVal) return "upcoming";
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) {
    const fallbackSlug = slugifyShareSegment(String(dateVal), 24);
    return fallbackSlug || "upcoming";
  }
  const months = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const day = String(d.getDate()).padStart(2, "0");
  const mon = months[d.getMonth()] || "mon";
  const yr = d.getFullYear();
  return `${yr}-${mon}-${day}`;
}

export function resolveRequestOrigin(req) {
  const protoHeader = String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim();
  const hostHeader = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  if (hostHeader) {
    const protocol = protoHeader || (req.secure ? "https" : "http");
    return `${protocol}://${hostHeader}`;
  }
  const prod = String(process.env.PRODUCTION_URL || "").trim();
  if (prod) {
    return /^https?:\/\//i.test(prod) ? prod.replace(/\/+$/, "") : `https://${prod.replace(/\/+$/, "")}`;
  }
  return "";
}

export async function buildShareMetadata({
  type,
  id,
  titleHint = "",
  dateHint = "",
  origin = "",
  viewerUsername = "",
}) {
  const cleanType = String(type || "").trim().toLowerCase();
  if (!VALID_SHARE_TYPES.has(cleanType)) {
    return { ok: false, status: 400, error: "Unsupported share item type." };
  }

  if (cleanType === "user") {
    const cleanUser = sanitizePlain(id || titleHint, 40);
    if (!cleanUser) {
      return { ok: false, status: 400, error: "Username is required." };
    }
    const path = `/modern/${encodeURIComponent(cleanUser)}`;
    return {
      ok: true,
      type: "user",
      id: cleanUser,
      path,
      url: origin ? `${origin}${path}` : path,
      title: `${cleanUser} on MMUN`,
      text: `Visit @${cleanUser}'s blog on MMUN`,
    };
  }

  const cleanId = String(id || "").trim();
  if (!mongoose.isValidObjectId(cleanId)) {
    return { ok: false, status: 400, error: "Invalid item identifier." };
  }

  let path = "";
  let shareTitle = "Check this out on MMUN!";
  let shareText = "Open this link on MMUN to view the full details.";

  if (cleanType === "arena") {
    const arena = await Arena.findById(cleanId, {
      title: 1,
      date: 1,
      venue: 1,
      host: 1,
    }).lean();
    if (!arena && !titleHint) {
      return { ok: false, status: 404, error: "Arena not found." };
    }
    const title = sanitizePlain(arena?.title || titleHint || "MMUN Arena Event", 120);
    const dateSlug = formatArenaDateSlug(arena?.date || dateHint);
    const venuePart = arena?.venue ? ` at ${sanitizePlain(arena.venue, 60)}` : "";
    path = `/modern/arena/${cleanId}/${dateSlug}`;
    shareTitle = `${title} · MMUN Arena`;
    shareText = `You're invited to ${title}${venuePart} (${dateSlug}) on MMUN!`;
  } else if (cleanType === "post") {
    const post = await Posts.findById(cleanId, {
      fromName: 1,
      description: 1,
    }).lean();
    if (!post && !titleHint) {
      return { ok: false, status: 404, error: "Post not found." };
    }
    const author = sanitizePlain(post?.fromName || "MMUN Comrade", 40);
    const excerpt = sanitizePlain(post?.description || titleHint || "campus update", 64);
    const slug = slugifyShareSegment(excerpt || author, 42) || "campus-post";
    path = `/modern/post/${cleanId}/${slug}`;
    shareTitle = `${author} on MMUN`;
    shareText = excerpt ? `"${excerpt}" — by @${author}` : `Check out @${author}'s post on MMUN!`;
  } else if (cleanType === "job") {
    const job = await JobListing.findById(cleanId, {
      title: 1,
      company: 1,
      type: 1,
    }).lean();
    if (!job && !titleHint) {
      return { ok: false, status: 404, error: "Job listing not found." };
    }
    const title = sanitizePlain(job?.title || titleHint || "Campus Opportunity", 100);
    const company = sanitizePlain(job?.company || "", 60);
    const slug = slugifyShareSegment(`${title} ${company}`, 48) || "opportunity";
    path = `/modern/job/${cleanId}/${slug}`;
    shareTitle = `${title}${company ? ` · ${company}` : ""}`;
    shareText = `Check out this opportunity on MMUN Jobs: ${title}${company ? ` (${company})` : ""}.`;
  } else if (cleanType === "mabs") {
    const item = await MabsListing.findById(cleanId, {
      title: 1,
      intent: 1,
      price: 1,
    }).lean();
    if (!item && !titleHint) {
      return { ok: false, status: 404, error: "MABS listing not found." };
    }
    const title = sanitizePlain(item?.title || titleHint || "Campus Listing", 100);
    const slug = slugifyShareSegment(title, 48) || "listing";
    path = `/modern/mabs/${cleanId}/${slug}`;
    shareTitle = `${title} · MMUN MABS`;
    shareText = `${item?.intent ? `${item.intent}: ` : ""}${title} on MMUN Marketplace.`;
  } else if (cleanType === "group") {
    const group = await Group.findById(cleanId, { name: 1, description: 1 }).lean();
    if (!group && !titleHint) {
      return { ok: false, status: 404, error: "Group not found." };
    }
    const name = sanitizePlain(group?.name || titleHint || "Campus Group", 80);
    const slug = slugifyShareSegment(name, 48) || "group";
    path = `/modern/group/${cleanId}/${slug}`;
    shareTitle = `${name} · MMUN Group`;
    shareText = `Join "${name}" group chat on MMUN!`;
  } else if (cleanType === "tmt") {
    const trip = await TmtPost.findById(cleanId, {
      destination: 1,
      mode: 1,
      departAt: 1,
    }).lean();
    if (!trip && !titleHint) {
      return { ok: false, status: 404, error: "TMT post not found." };
    }
    const dest = sanitizePlain(trip?.destination || titleHint || "Campus Trip", 80);
    const slug = slugifyShareSegment(dest, 44) || "trip";
    path = `/modern/tmt/${cleanId}/${slug}`;
    shareTitle = `${dest} · MMUN Take Me To`;
    shareText = `Join this MMUN trip to ${dest}!`;
  } else if (cleanType === "file") {
    const studyFile = await StudyFile.findById(cleanId, {
      title: 1,
      slug: 1,
      unitCode: 1,
      fileTypeLabel: 1,
      owner: 1,
      visibility: 1,
      courseNormalized: 1,
      yearNormalized: 1,
    }).lean();
    if (!studyFile) {
      return { ok: false, status: 404, error: "File not found." };
    }
    if (viewerUsername) {
      const userDoc = await userModel
        .findOne({ username: viewerUsername }, { username: 1, Role: 1, course: 1, year: 1 })
        .lean();
      const viewer = buildViewerContext(userDoc, viewerUsername);
      if (!canUserAccessFile(studyFile, viewer)) {
        return { ok: false, status: 403, error: "You cannot share a restricted file from another class." };
      }
    }
    const title = sanitizePlain(studyFile.title || titleHint || "Campus Notes", 100);
    const unit = sanitizePlain(studyFile.unitCode || "", 24);
    const slug = studyFile.slug || slugifyShareSegment(`${unit} ${title}`, 56) || "study-notes";
    path = `/modern/file/${cleanId}/${slug}`;
    shareTitle = `${title}${unit ? ` (${unit})` : ""} · MMUN Files`;
    shareText = `Download ${title}${studyFile.fileTypeLabel ? ` (${studyFile.fileTypeLabel})` : ""} on MMUN Files.`;
  }

  return {
    ok: true,
    type: cleanType,
    id: cleanId,
    path,
    url: origin ? `${origin}${path}` : path,
    title: shareTitle,
    text: shareText,
  };
}

export async function getShareLinkHandler(req, res) {
  try {
    const src = req.method === "GET" ? req.query : req.body || {};
    const type = src?.type;
    const id = src?.id;
    const titleHint = src?.title || "";
    const dateHint = src?.date || "";
    const origin = resolveRequestOrigin(req);

    const payload = await buildShareMetadata({
      type,
      id,
      titleHint,
      dateHint,
      origin,
      viewerUsername: String(req.user?.username || "").trim(),
    });

    if (!payload.ok) {
      return res.status(payload.status || 400).json({
        success: false,
        error: payload.error || "Could not create share link.",
      });
    }

    return res.json({
      success: true,
      type: payload.type,
      id: payload.id,
      path: payload.path,
      url: payload.url,
      title: payload.title,
      text: payload.text,
    });
  } catch (err) {
    console.error("[shareController] getShareLinkHandler error:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to build share link.",
    });
  }
}

export async function openModernSharedItem(req, res, typeOverride = "") {
  try {
    const itemType = String(typeOverride || req.params.type || "").trim().toLowerCase();
    const cleanId = String(req.params.id || "").trim();

    if (!mongoose.isValidObjectId(cleanId)) {
      if (itemType === "arena") return res.redirect("/notics?tab=arenas");
      if (itemType === "job") return res.redirect("/jobs?tab=jobs");
      if (itemType === "mabs") return res.redirect("/jobs?tab=mabs");
      if (itemType === "group") return res.redirect("/chats?tab=communities");
      if (itemType === "tmt") return res.redirect("/tmt");
      if (itemType === "file") return res.redirect("/files");
      return res.redirect("/home");
    }

    if (itemType === "arena") {
      return res.redirect(`/notics?tab=arenas&arena=${encodeURIComponent(cleanId)}`);
    }
    if (itemType === "post") {
      return res.redirect(`/home?tab=posts&post=${encodeURIComponent(cleanId)}`);
    }
    if (itemType === "job") {
      return res.redirect(`/jobs?tab=jobs&job=${encodeURIComponent(cleanId)}`);
    }
    if (itemType === "mabs") {
      return res.redirect(`/jobs?tab=mabs&mabs=${encodeURIComponent(cleanId)}`);
    }
    if (itemType === "tmt") {
      return res.redirect(`/tmt/${encodeURIComponent(cleanId)}`);
    }
    if (itemType === "file") {
      const slugParam = slugifyShareSegment(String(req.params.slug || ""), 80);
      return res.redirect(
        slugParam
          ? `/files/${encodeURIComponent(cleanId)}/${encodeURIComponent(slugParam)}`
          : `/files/${encodeURIComponent(cleanId)}`,
      );
    }
    if (itemType === "group") {
      const username = String(req.user?.username || "").trim();
      const [user, group] = await Promise.all([
        userModel.findOne({ username }, { _id: 1, username: 1 }).lean(),
        Group.findById(cleanId),
      ]);
      if (!user) return res.redirect("/login");
      if (!group) return res.redirect("/chats?tab=communities");

      const userIdStr = user._id.toString();
      const isBanned = (group.bannedMembers || []).some(
        (b) => String(b?.user || b) === userIdStr,
      );
      if (isBanned) {
        return res.status(403).render("MMUNerror", {
          body: {
            message: `You are restricted from joining "${sanitizePlain(group.name, 80)}".`,
            redirecting: "chats",
            errorCode: "403",
            takeBack: "chats",
          },
        });
      }

      const isMember = (group.members || []).some((m) => String(m) === userIdStr);
      if (!isMember) {
        group.members.push(user._id);
        await group.save();
        await userModel.findByIdAndUpdate(user._id, {
          $addToSet: { groups: group._id },
        });
        const io = req.app?.get("io");
        if (io) {
          io.to(cleanId).emit("group:updated", {
            groupId: cleanId,
            membersCount: group.members.length,
          });
        }
      }
      return res.redirect(`/groupChats/${encodeURIComponent(cleanId)}`);
    }

    return res.redirect("/home");
  } catch (err) {
    console.error("[shareController] openModernSharedItem error:", err);
    return res.redirect("/home");
  }
}

export async function getSharedPostDetail(req, res) {
  try {
    const postId = String(req.params.postId || "").trim();
    if (!mongoose.isValidObjectId(postId)) {
      return res.status(400).json({ success: false, error: "Invalid post ID" });
    }
    const post = await Posts.findById(postId).lean();
    if (!post) {
      return res.status(404).json({ success: false, error: "Post not found" });
    }

    const [authorDoc, commentCount] = await Promise.all([
      post.fromName
        ? userModel.findOne({ username: post.fromName }, { profileLink: 1 }).lean()
        : null,
      postComments.countDocuments({ postId: post._id }).catch(() => 0),
    ]);

    const mediaLinks = Array.isArray(post.mediaLinks) && post.mediaLinks.length
      ? post.mediaLinks.filter(Boolean)
      : post.mediaLink
      ? Array.isArray(post.mediaLink)
        ? post.mediaLink.filter(Boolean)
        : [String(post.mediaLink).trim()].filter(Boolean)
      : [];

    return res.json({
      success: true,
      post: {
        ...post,
        _id: String(post._id),
        fromPic: authorDoc?.profileLink || post.fromPic || "/default-avatar.png",
        mediaLinks,
        mediaLink: mediaLinks,
        likedBy: Array.isArray(post.likedBy) ? post.likedBy : [],
        likes: Number(post.likes ?? (Array.isArray(post.likedBy) ? post.likedBy.length : 0)),
        commentCount: Number(commentCount || 0),
      },
    });
  } catch (err) {
    console.error("[shareController] getSharedPostDetail error:", err);
    return res.status(500).json({ success: false, error: "Failed to load shared post" });
  }
}

function escapeRegex(str = "") {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getShareTargetsHandler(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, users: [] });
    }

    const q = sanitizePlain(req.query?.q || "", 50);
    const meRegex = new RegExp(`^${escapeRegex(me)}$`, "i");

    // Same contact determination algorithm as chats page (middlewares/giver.js):
    // 1) Accepted mutual chat contacts have status === "interested"
    const interestDocs = await interests
      .find(
        {
          status: "interested",
          $or: [{ from: meRegex }, { to: meRegex }],
        },
        { from: 1, to: 1 },
      )
      .lean();

    const contactUsernames = [];
    const contactSetLower = new Set();
    for (const item of interestDocs) {
      const other =
        String(item.from || "").toLowerCase() === me.toLowerCase()
          ? String(item.to || "").trim()
          : String(item.from || "").trim();
      if (other && other.toLowerCase() !== me.toLowerCase() && !contactSetLower.has(other.toLowerCase())) {
        contactSetLower.add(other.toLowerCase());
        contactUsernames.push(other);
      }
    }

    if (!contactUsernames.length) {
      return res.json({ success: true, contactsOnly: true, users: [] });
    }

    const userFilter = {
      username: { $in: contactUsernames },
      deleted: { $ne: true },
    };
    if (q) {
      const qRx = new RegExp(escapeRegex(q), "i");
      userFilter.$or = [{ username: qRx }, { Institution: qRx }, { course: qRx }, { slogan: qRx }];
    }

    const [contactDocs, recentConversations] = await Promise.all([
      userModel
        .find(userFilter, {
          username: 1,
          profileLink: 1,
          Institution: 1,
          course: 1,
          slogan: 1,
        })
        .lean(),
      // 2) Aggregate direct chat Messages between me and accepted contacts (same as issueData)
      Messages.aggregate([
        {
          $match: {
            $expr: {
              $and: [
                { $in: ["$from", [me, ...contactUsernames]] },
                { $in: ["$to", [me, ...contactUsernames]] },
              ],
            },
          },
        },
        {
          $addFields: {
            contact: { $cond: [{ $eq: ["$from", me] }, "$to", "$from"] },
            createdAtSafe: { $ifNull: ["$createdAt", { $toDate: "$_id" }] },
          },
        },
        { $sort: { createdAtSafe: -1 } },
        {
          $group: {
            _id: "$contact",
            lastMessage: { $first: "$text" },
            lastMessageAt: { $first: "$createdAtSafe" },
          },
        },
        { $sort: { lastMessageAt: -1 } },
      ]),
    ]);

    const userByLower = new Map();
    for (const u of contactDocs) {
      const uname = String(u.username || "").trim();
      if (uname) userByLower.set(uname.toLowerCase(), u);
    }

    const ordered = [];
    const pushedLower = new Set();

    // Recently chatted contacts first
    for (const conv of recentConversations) {
      const key = String(conv._id || "").trim().toLowerCase();
      const doc = userByLower.get(key);
      if (!doc || pushedLower.has(key)) continue;
      pushedLower.add(key);
      ordered.push({
        username: doc.username,
        profileLink: doc.profileLink || "/Assets/media/defaultProfile.png",
        institution: doc.Institution || "",
        course: doc.course || "",
        slogan: doc.slogan || "",
        lastMessageAt: conv.lastMessageAt || null,
        hasChatted: true,
        isContact: true,
      });
    }

    // Remaining accepted chat contacts who haven't messaged yet
    contactDocs
      .slice()
      .sort((a, b) => String(a.username || "").localeCompare(String(b.username || "")))
      .forEach((doc) => {
        const key = String(doc.username || "").trim().toLowerCase();
        if (!key || pushedLower.has(key)) return;
        pushedLower.add(key);
        ordered.push({
          username: doc.username,
          profileLink: doc.profileLink || "/Assets/media/defaultProfile.png",
          institution: doc.Institution || "",
          course: doc.course || "",
          slogan: doc.slogan || "",
          lastMessageAt: null,
          hasChatted: false,
          isContact: true,
        });
      });

    return res.json({
      success: true,
      contactsOnly: true,
      users: ordered.slice(0, 60),
    });
  } catch (err) {
    console.error("[shareController] getShareTargetsHandler error:", err);
    return res.status(500).json({ success: false, users: [] });
  }
}

export async function sendInAppShareHandler(req, res) {
  try {
    const me = String(req.user?.username || "").trim();
    if (!me) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }

    const rawRecipients = Array.isArray(req.body?.recipients)
      ? req.body.recipients
      : req.body?.recipient
        ? [req.body.recipient]
        : [];
    const cleanRecipients = [
      ...new Set(
        rawRecipients
          .map((u) => sanitizePlain(u, 45))
          .filter((u) => u && u.toLowerCase() !== me.toLowerCase()),
      ),
    ].slice(0, 10);

    if (!cleanRecipients.length) {
      return res.status(400).json({
        success: false,
        error: "Select at least one MMUN user to share with.",
      });
    }

    const origin = resolveRequestOrigin(req);
    const linkInfo = await buildShareMetadata({
      type: req.body?.type,
      id: req.body?.id,
      titleHint: req.body?.title || "",
      dateHint: req.body?.date || "",
      origin,
      viewerUsername: me,
    });

    if (!linkInfo.ok) {
      return res.status(linkInfo.status || 400).json({
        success: false,
        error: linkInfo.error || "Could not resolve shared item.",
      });
    }

    const note = sanitizePlain(req.body?.note || "", 260);
    const [senderDoc, recipientDocs, interestDocs] = await Promise.all([
      userModel.findOne({ username: me }, { username: 1, profileLink: 1 }).lean(),
      userModel
        .find(
          { username: { $in: cleanRecipients }, deleted: { $ne: true } },
          { username: 1, fcmToken: 1, webFcmTokens: 1 },
        )
        .lean(),
      interests
        .find(
          {
            status: "interested",
            $or: [
              { from: me, to: { $in: cleanRecipients } },
              { to: me, from: { $in: cleanRecipients } },
            ],
          },
          { from: 1, to: 1 },
        )
        .lean(),
    ]);

    if (!recipientDocs.length) {
      return res.status(404).json({
        success: false,
        error: "Selected users were not found.",
      });
    }

    const mutualSet = new Set();
    for (const row of interestDocs) {
      const other =
        String(row.from || "").toLowerCase() === me.toLowerCase()
          ? String(row.to || "").trim()
          : String(row.from || "").trim();
      if (other) mutualSet.add(other.toLowerCase());
    }

    const senderPic = senderDoc?.profileLink || "/Assets/media/defaultProfile.png";
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
    const chatMessageBody = [
      note,
      linkInfo.title,
      linkInfo.url,
    ]
      .filter(Boolean)
      .join("\n");

    const allowedTargetTypes = new Set([
      "arena",
      "nounce",
      "timetable",
      "post",
      "profile",
      "chat",
      "notics",
      "interest",
      "tmt",
      "job",
      "mabs",
      "application",
    ]);
    const mappedTargetType =
      linkInfo.type === "user"
        ? "profile"
        : linkInfo.type === "group"
          ? "chat"
          : allowedTargetTypes.has(linkInfo.type)
            ? linkInfo.type
            : "notics";

    const io = getNotifierIo();
    const delivered = [];

    for (const targetDoc of recipientDocs) {
      const targetName = String(targetDoc.username || "").trim();
      if (!targetName) continue;

      if (mutualSet.has(targetName.toLowerCase())) {
        const savedMsg = await Messages.create({
          from: me,
          to: targetName,
          text: chatMessageBody,
          type: "text",
          time: hhmm,
        });

        if (io) {
          const replyPayload = {
            from: me,
            to: targetName,
            text: chatMessageBody,
            type: "text",
            time: hhmm,
            _id: savedMsg._id.toString(),
            userid: savedMsg._id.toString(),
            createdAt: savedMsg.createdAt,
          };
          io.to(`user:${me.toLowerCase()}`)
            .to(`user:${targetName.toLowerCase()}`)
            .emit("serverReply", replyPayload);
        }

        notifyDirectMessageNotic(me, targetName, "text", chatMessageBody, senderPic);

        const receiverTokens = getUserPushTokens(targetDoc);
        if (receiverTokens.length) {
          const base = origin || `https://${process.env.PRODUCTION_URL || ""}`;
          sendPushNotification(
            "msg",
            receiverTokens,
            `${me} shared with you`,
            note || linkInfo.title,
            `${base}/chats?user=${encodeURIComponent(me)}`,
            true,
            senderPic ? [senderPic] : [],
          ).catch(() => {});
        }
      } else {
        await dispatchNotic({
          recipients: [targetName],
          group: "social",
          channel: "posts",
          catchyTag: "SHARED",
          kindLabel: "Shared Item",
          actor: me,
          actorAvatar: senderPic,
          headline: "shared a post with you",
          body: note ? `"${note}" — ${linkInfo.text}` : linkInfo.text,
          targetType: mappedTargetType,
          targetId: String(linkInfo.id || ""),
          targetUrl: linkInfo.path || "/home",
          pushTitle: `@${me} shared on MMUN`,
          pushBody: note || linkInfo.title,
          isHeadsUp: true,
        });
      }

      delivered.push(targetName);
    }

    return res.json({
      success: true,
      sentCount: delivered.length,
      recipients: delivered,
      url: linkInfo.url,
    });
  } catch (err) {
    console.error("[shareController] sendInAppShareHandler error:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to send share.",
    });
  }
}
