import mongoose from "mongoose";
import sanitize from "sanitize-html";
import {
  Arena,
  Group,
  JobListing,
  MabsListing,
  Posts,
  StudyFile,
  TmtPost,
  postComments,
  userModel,
} from "../models/models.js";
import { buildViewerContext, canUserAccessFile } from "./files/fileHelpers.js";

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
