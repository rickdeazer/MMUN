import mongoose from "mongoose";
import {
  Announcement,
  JobListing,
  Posts,
  StudyFile,
  TmtPost,
  Topic,
  TopicAddition,
  notics,
  userModel,
} from "../models/models.js";

const VIDEO_EXT_RE = /\.(mp4|webm|ogg|mov|m4v|mkv|m3u8)(\?.*)?$/i;
const DEFAULT_AVATAR = "/Assets/media/chalk-4829602_1280.jpg";

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeAvatar(url) {
  const clean = String(url || "").trim();
  if (!clean || clean === "/Assets/media/defaultProfile.png") return DEFAULT_AVATAR;
  return clean;
}

function parseGalleryLinks(raw) {
  if (!raw) return [];
  return String(raw)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function classifyPostMedia(post) {
  const links = Array.isArray(post.mediaLinks) ? post.mediaLinks.filter(Boolean) : [];
  const types = Array.isArray(post.mediaTypes) ? post.mediaTypes : [];
  const posters = Array.isArray(post.mediaPosters) ? post.mediaPosters : [];
  const hlsLinks = Array.isArray(post.mediaHlsLinks) ? post.mediaHlsLinks : [];
  const photos = [];
  const reels = [];

  links.forEach((src, index) => {
    const explicit = String(types[index] || "").toLowerCase();
    const isVideo = explicit.startsWith("video") || VIDEO_EXT_RE.test(src);
    if (isVideo) {
      reels.push({
        postId: String(post._id),
        mediaIndex: index,
        src,
        hlsUrl: String(hlsLinks[index] || "").trim(),
        poster:
          String(posters[index] || "").trim() ||
          `/api/reels/poster?postId=${encodeURIComponent(post._id)}&index=${index}`,
        description: post.description || "",
        likes: Number(post.likes || 0),
        date: post.date || post.createdAt || null,
      });
    } else {
      photos.push({
        postId: String(post._id),
        mediaIndex: index,
        src,
        description: post.description || "",
        likes: Number(post.likes || 0),
        date: post.date || post.createdAt || null,
      });
    }
  });
  return { photos, reels };
}

function serializeTopicCard(doc, liveAvatar = DEFAULT_AVATAR) {
  const blocks = Array.isArray(doc.blocks) ? doc.blocks : [];
  const firstImage =
    doc.coverImage ||
    blocks.find((b) => b.type === "image" && b.mediaUrl)?.mediaUrl ||
    "";
  const hasVideo = blocks.some((b) => b.type === "video" && b.mediaUrl);
  const words = blocks
    .map((b) => `${b.content || ""} ${b.caption || ""}`)
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  const firstText = blocks.find(
    (b) => (b.type === "text" || b.type === "quote" || b.type === "subheading") && b.content,
  );
  const slug = doc.slug || "campus-topic";
  return {
    _id: String(doc._id),
    authorUsername: doc.authorUsername,
    authorAvatar: liveAvatar || normalizeAvatar(doc.authorAvatar),
    authorCourse: doc.authorCourse || "",
    authorInstitution: doc.authorInstitution || "",
    title: doc.title,
    slug,
    url: `/modern-topic/${doc._id}/${encodeURIComponent(slug)}`,
    summary: doc.summary || (firstText ? firstText.content.slice(0, 220) : ""),
    coverImage: firstImage,
    hasVideo,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    status: doc.status || "draft",
    publishedAt: doc.publishedAt || null,
    updatedAt: doc.updatedAt || doc.createdAt || null,
    createdAt: doc.createdAt || null,
    viewsCount: Number(doc.viewsCount || 0),
    likesCount: Number(doc.likesCount || 0),
    blocksCount: blocks.length,
    contributionsCount: Number(doc.additionsCount || 0),
    readingMinutes: Math.max(1, Math.round(words / 180)),
  };
}

// Fast indexed exact match; optional case-insensitive fallback only when explicitly requested
async function findFastByField(Model, field, exactValue, options = {}) {
  const {
    extraFilter = {},
    select = "",
    sort = null,
    limit = 60,
    maxTimeMs = 3000,
    fallbackMaxTimeMs = 1500,
    allowCaseFallback = true,
  } = options;
  let q = Model.find({ [field]: exactValue, ...extraFilter });
  if (select) q = q.select(select);
  if (sort) q = q.sort(sort);
  if (limit) q = q.limit(limit);
  let docs = await q.maxTimeMS(maxTimeMs).lean();
  if (!docs.length && exactValue && allowCaseFallback) {
    const rx = new RegExp(`^\\s*${escapeRegex(exactValue)}\\s*$`, "i");
    let fq = Model.find({ [field]: rx, ...extraFilter });
    if (select) fq = fq.select(select);
    if (sort) fq = fq.sort(sort);
    if (limit) fq = fq.limit(limit);
    docs = await fq.maxTimeMS(fallbackMaxTimeMs).lean().catch(() => []);
  }
  return docs;
}

function settledVal(res, fallback) {
  return res && res.status === "fulfilled" ? res.value : fallback;
}

async function computeProfileCounts(targetUser, uname, isOwner) {
  const topicFilter = isOwner ? { authorUsername: uname } : { authorUsername: uname, status: "published" };
  const results = await Promise.allSettled([
    Topic.countDocuments(topicFilter).maxTimeMS(2500),
    TopicAddition.countDocuments({ authorUsername: uname }).maxTimeMS(2500),
    Posts.find({ fromName: uname })
      .select("mediaLinks mediaTypes")
      .sort({ date: -1, _id: -1 })
      .limit(120)
      .maxTimeMS(2500)
      .lean(),
    JobListing.countDocuments({ owner: uname }).maxTimeMS(2500),
    TmtPost.countDocuments({ owner: uname }).maxTimeMS(2500),
    StudyFile.countDocuments({ owner: uname }).maxTimeMS(2500),
    isOwner
      ? notics.countDocuments({ recipientUsername: uname }).maxTimeMS(2500)
      : Promise.resolve(0),
    Announcement.countDocuments({ authorUsername: uname }).maxTimeMS(2500),
  ]);

  const topicsCount = settledVal(results[0], 0);
  const discussionsCount = settledVal(results[1], 0);
  const postsDocs = settledVal(results[2], []);
  const jobsCount = settledVal(results[3], 0);
  const tmtCount = settledVal(results[4], 0);
  const filesCount = settledVal(results[5], 0);
  const myNoticsCount = settledVal(results[6], 0);
  const announcementsCount = settledVal(results[7], 0);

  const photoSet = new Set();
  let reelsCount = 0;
  for (const p of Array.isArray(postsDocs) ? postsDocs : []) {
    const { photos, reels } = classifyPostMedia(p);
    for (const ph of photos) photoSet.add(ph.src);
    reelsCount += reels.length;
  }
  for (const gUrl of parseGalleryLinks(targetUser.gallaryLinks)) {
    photoSet.add(gUrl);
  }

  return {
    topics: topicsCount,
    discussions: discussionsCount,
    photos: photoSet.size,
    reels: reelsCount,
    jobs: jobsCount,
    tmt: tmtCount,
    files: filesCount,
    notics: isOwner ? myNoticsCount + announcementsCount : announcementsCount,
  };
}

export async function getProfileSectionsData(req, res) {
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, error: "Database is reconnecting. Please tap Retry." });
    }
    const rawUsername = String(req.params.username || "").trim();
    const tab = String(req.query.tab || "topics").trim().toLowerCase();
    const includeCounts = String(req.query.includeCounts || "") === "1";
    if (!rawUsername) {
      return res.status(400).json({ success: false, error: "Username is required." });
    }

    // Exact indexed username lookup first, case-insensitive fallback if needed
    let targetUser = await userModel
      .findOne({ username: rawUsername })
      .select("_id username profileLink gallaryLinks course year Institution blogTitle")
      .maxTimeMS(2500)
      .lean();
    if (!targetUser) {
      targetUser = await userModel
        .findOne({ username: new RegExp(`^${escapeRegex(rawUsername)}$`, "i") })
        .select("_id username profileLink gallaryLinks course year Institution blogTitle")
        .maxTimeMS(1500)
        .lean();
    }
    if (!targetUser) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    const uname = String(targetUser.username || "").trim();
    const liveAvatar = normalizeAvatar(targetUser.profileLink);
    const viewerName = String(req.user?.username || "").trim().toLowerCase();
    const isOwner = Boolean(viewerName) && viewerName === uname.toLowerCase();

    if (tab === "counts") {
      const counts = await computeProfileCounts(targetUser, uname, isOwner).catch(() => null);
      return res.json({ success: true, isOwner, counts: counts || {} });
    }

    if (tab === "topics") {
      const extraFilter = isOwner ? {} : { status: "published" };
      const [docs, counts] = await Promise.all([
        findFastByField(Topic, "authorUsername", uname, {
          extraFilter,
          select: "-contributions -likedBy -sectionLikes",
          // Matches topic_author_status_updated index { authorUsername: 1, status: 1, updatedAt: -1 }
          sort: { updatedAt: -1, _id: -1 },
          limit: 60,
          maxTimeMs: 3000,
        }),
        includeCounts
          ? computeProfileCounts(targetUser, uname, isOwner).catch(() => null)
          : Promise.resolve(null),
      ]);
      docs.sort((a, b) => {
        const ta = new Date(a.publishedAt || a.updatedAt || a.createdAt || 0).getTime();
        const tb = new Date(b.publishedAt || b.updatedAt || b.createdAt || 0).getTime();
        return tb - ta;
      });
      const payload = {
        success: true,
        tab: "topics",
        isOwner,
        items: docs.map((d) => serializeTopicCard(d, liveAvatar)),
      };
      if (counts) payload.counts = counts;
      return res.json(payload);
    }

    if (tab === "discussions") {
      const additions = await findFastByField(TopicAddition, "authorUsername", uname, {
        select: "_id topicId sectionNumber body imageUrl likesCount repliesCount parentAdditionId createdAt",
        sort: { createdAt: -1 },
        limit: 60,
      });
      const topicIds = [...new Set(additions.map((a) => String(a.topicId || "")).filter(Boolean))];
      const topicsDocs = topicIds.length
        ? await Topic.find({ _id: { $in: topicIds } })
            .select("_id title slug coverImage status authorUsername")
            .maxTimeMS(3500)
            .lean()
        : [];
      const topicMap = new Map(topicsDocs.map((t) => [String(t._id), t]));

      const items = additions
        .map((a) => {
          const t = topicMap.get(String(a.topicId));
          if (!t || (t.status !== "published" && !isOwner)) return null;
          const secNum = Math.max(1, Number(a.sectionNumber || 1));
          const slug = t.slug || "campus-topic";
          return {
            _id: String(a._id),
            topicId: String(t._id),
            topicTitle: t.title || "Campus Topic",
            topicAuthor: t.authorUsername || "",
            coverImage: t.coverImage || "",
            sectionNumber: secNum,
            isReply: Boolean(a.parentAdditionId),
            body: a.body || "",
            imageUrl: a.imageUrl || "",
            likesCount: Number(a.likesCount || 0),
            repliesCount: Number(a.repliesCount || 0),
            targetUrl: `/modern-topic/${t._id}/${encodeURIComponent(slug)}#line-${secNum}`,
            createdAt: a.createdAt || null,
          };
        })
        .filter(Boolean);

      return res.json({ success: true, tab: "discussions", isOwner, items });
    }

    if (tab === "photos" || tab === "reels") {
      const postsDocs = await findFastByField(Posts, "fromName", uname, {
        select: "_id mediaLinks mediaTypes mediaPosters mediaHlsLinks description likes date createdAt",
        sort: { date: -1, _id: -1 },
        limit: 120,
      });
      const photos = [];
      const reels = [];
      const seenPhotoUrls = new Set();

      for (const p of postsDocs) {
        const classified = classifyPostMedia(p);
        for (const ph of classified.photos) {
          if (!seenPhotoUrls.has(ph.src)) {
            seenPhotoUrls.add(ph.src);
            photos.push(ph);
          }
        }
        reels.push(...classified.reels);
      }

      if (tab === "photos") {
        parseGalleryLinks(targetUser.gallaryLinks).forEach((url, idx) => {
          if (!seenPhotoUrls.has(url)) {
            seenPhotoUrls.add(url);
            photos.push({
              postId: "",
              mediaIndex: idx,
              src: url,
              description: "Profile gallery photo",
              likes: 0,
              date: null,
              isGallery: true,
            });
          }
        });
      }

      return res.json({
        success: true,
        tab,
        isOwner,
        items: tab === "photos" ? photos : reels,
      });
    }

    if (tab === "jobs") {
      const docs = await findFastByField(JobListing, "owner", uname, {
        select: "title company type location pay deadline workMode image closed applicantsCount createdAt",
        sort: { createdAt: -1 },
        limit: 50,
      });
      return res.json({ success: true, tab: "jobs", isOwner, items: docs });
    }

    if (tab === "tmt") {
      const docs = await findFastByField(TmtPost, "owner", uname, {
        select: "mode destination customDestination roleOption meetupSpot meetupTime meetupAt note postImage cancelled createdAt",
        sort: { createdAt: -1 },
        limit: 50,
      });
      return res.json({ success: true, tab: "tmt", isOwner, items: docs });
    }

    if (tab === "files") {
      const docs = await findFastByField(StudyFile, "owner", uname, {
        select: "title unitCode description extension fileTypeLabel fileCategory sizeBytes fileUrl downloadsCount likesCount resourceType semester createdAt",
        sort: { createdAt: -1 },
        limit: 50,
      });
      return res.json({ success: true, tab: "files", isOwner, items: docs });
    }

    if (tab === "notics") {
      if (isOwner) {
        const [myNotics, myAnnouncements] = await Promise.all([
          findFastByField(notics, "recipientUsername", uname, {
            select: "kindLabel catchyTag headline body actor actorAvatar targetUrl unread createdAt",
            sort: { createdAt: -1 },
            limit: 40,
          }),
          findFastByField(Announcement, "authorUsername", uname, {
            select: "type title body categoryTag image views createdAt",
            sort: { createdAt: -1 },
            limit: 20,
          }),
        ]);
        const items = [
          ...myAnnouncements.map((a) => ({
            _id: String(a._id),
            source: "announcement",
            label: (a.categoryTag || a.type || "Notice").toUpperCase(),
            headline: a.title || "Campus announcement",
            body: a.body || "",
            targetUrl: "/nounces",
            createdAt: a.createdAt,
            unread: false,
          })),
          ...myNotics.map((n) => ({
            _id: String(n._id),
            source: "notic",
            label: n.kindLabel || n.catchyTag || "Notic",
            headline: `${n.actor ? `@${n.actor} ` : ""}${n.headline || ""}`.trim(),
            body: n.body || "",
            targetUrl: n.targetUrl || "/notics",
            createdAt: n.createdAt,
            unread: Boolean(n.unread),
          })),
        ].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        return res.json({ success: true, tab: "notics", isOwner, items });
      }
      const docs = await findFastByField(Announcement, "authorUsername", uname, {
        select: "type title body categoryTag image views createdAt",
        sort: { createdAt: -1 },
        limit: 30,
      });
      return res.json({
        success: true,
        tab: "notics",
        isOwner,
        items: docs.map((a) => ({
          _id: String(a._id),
          source: "announcement",
          label: (a.categoryTag || a.type || "Notice").toUpperCase(),
          headline: a.title || "Campus announcement",
          body: a.body || "",
          targetUrl: "/nounces",
          createdAt: a.createdAt,
          unread: false,
        })),
      });
    }

    return res.status(400).json({ success: false, error: "Unknown profile tab." });
  } catch (err) {
    console.error("[profileSectionsController] getProfileSectionsData error:", err);
    return res.status(500).json({ success: false, error: "Failed to load profile section." });
  }
}
