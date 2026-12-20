import {
  Announcement,
  JobListing,
  Posts,
  StudyFile,
  TmtPost,
  Topic,
  notics,
  userModel,
} from "../models/models.js";

const VIDEO_EXT_RE = /\.(mp4|webm|ogg|mov|m4v|mkv|m3u8)(\?.*)?$/i;

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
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

function serializeTopicCard(doc) {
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
  return {
    _id: String(doc._id),
    authorUsername: doc.authorUsername,
    authorAvatar: doc.authorAvatar || "/mediafiles/defaultProfile.png",
    authorCourse: doc.authorCourse || "",
    authorInstitution: doc.authorInstitution || "",
    title: doc.title,
    slug: doc.slug || "campus-topic",
    url: `/topics/${doc._id}/${encodeURIComponent(doc.slug || "campus-topic")}`,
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
    contributionsCount: Array.isArray(doc.contributions) ? doc.contributions.length : 0,
    readingMinutes: Math.max(1, Math.round(words / 180)),
  };
}

export async function getProfileSectionsData(req, res) {
  try {
    const rawUsername = String(req.params.username || "").trim();
    const tab = String(req.query.tab || "topics").trim().toLowerCase();
    if (!rawUsername) {
      return res.status(400).json({ success: false, error: "Username is required." });
    }
    const nameRegex = new RegExp(`^${escapeRegex(rawUsername)}$`, "i");
    const targetUser = await userModel
      .findOne({ username: nameRegex })
      .select("_id username profileLink gallaryLinks course year Institution blogTitle")
      .lean();
    if (!targetUser) {
      return res.status(404).json({ success: false, error: "User not found." });
    }

    const viewerName = String(req.user?.username || "").trim().toLowerCase();
    const isOwner = Boolean(viewerName) && viewerName === String(targetUser.username).toLowerCase();
    const exactRegex = new RegExp(`^${escapeRegex(targetUser.username)}$`, "i");

    if (tab === "counts") {
      const [topicsCount, postsDocs, jobsCount, tmtCount, filesCount, noticsCount] =
        await Promise.all([
          Topic.countDocuments(
            isOwner
              ? { authorUsername: exactRegex }
              : { authorUsername: exactRegex, status: "published" },
          ),
          Posts.find({ fromName: exactRegex }).select("mediaLinks mediaTypes").limit(120).lean(),
          JobListing.countDocuments({ owner: exactRegex }),
          TmtPost.countDocuments({ owner: exactRegex }),
          StudyFile.countDocuments({ owner: exactRegex }),
          isOwner
            ? notics.countDocuments({ recipientUsername: exactRegex })
            : Announcement.countDocuments({ authorUsername: exactRegex }),
        ]);
      let photosCount = 0;
      let reelsCount = 0;
      for (const p of postsDocs) {
        const { photos, reels } = classifyPostMedia(p);
        photosCount += photos.length;
        reelsCount += reels.length;
      }
      if (targetUser.gallaryLinks) {
        const gallery = String(targetUser.gallaryLinks)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        photosCount = Math.max(photosCount, gallery.length > 0 ? photosCount : 0);
      }
      return res.json({
        success: true,
        isOwner,
        counts: {
          topics: topicsCount,
          photos: photosCount,
          reels: reelsCount,
          jobs: jobsCount,
          tmt: tmtCount,
          files: filesCount,
          notics: noticsCount,
        },
      });
    }

    if (tab === "topics") {
      const filter = isOwner
        ? { authorUsername: exactRegex }
        : { authorUsername: exactRegex, status: "published" };
      const docs = await Topic.find(filter).sort({ publishedAt: -1, updatedAt: -1 }).limit(60).lean();
      return res.json({
        success: true,
        tab: "topics",
        isOwner,
        items: docs.map(serializeTopicCard),
      });
    }

    if (tab === "photos" || tab === "reels") {
      const postsDocs = await Posts.find({ fromName: exactRegex })
        .sort({ date: -1, _id: -1 })
        .limit(120)
        .lean();
      const photos = [];
      const reels = [];
      for (const p of postsDocs) {
        const classified = classifyPostMedia(p);
        photos.push(...classified.photos);
        reels.push(...classified.reels);
      }
      if (tab === "photos" && targetUser.gallaryLinks) {
        const gallery = String(targetUser.gallaryLinks)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        gallery.forEach((url, idx) => {
          if (!photos.some((ph) => ph.src === url)) {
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
      const docs = await JobListing.find({ owner: exactRegex })
        .select("title company type location pay deadline workMode image closed applicantsCount createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return res.json({ success: true, tab: "jobs", isOwner, items: docs });
    }

    if (tab === "tmt") {
      const docs = await TmtPost.find({ owner: exactRegex })
        .select("mode destination customDestination roleOption meetupSpot meetupTime meetupAt note postImage cancelled createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return res.json({ success: true, tab: "tmt", isOwner, items: docs });
    }

    if (tab === "files") {
      const docs = await StudyFile.find({ owner: exactRegex })
        .select("title unitCode description extension fileTypeLabel fileCategory sizeBytes fileUrl downloadsCount likesCount resourceType semester createdAt")
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();
      return res.json({ success: true, tab: "files", isOwner, items: docs });
    }

    if (tab === "notics") {
      if (isOwner) {
        const [myNotics, myAnnouncements] = await Promise.all([
          notics
            .find({ recipientUsername: exactRegex })
            .select("kindLabel catchyTag headline body actor actorAvatar targetUrl unread createdAt")
            .sort({ createdAt: -1 })
            .limit(40)
            .lean(),
          Announcement.find({ authorUsername: exactRegex })
            .select("type title body categoryTag image views createdAt")
            .sort({ createdAt: -1 })
            .limit(20)
            .lean(),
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
      const docs = await Announcement.find({ authorUsername: exactRegex })
        .select("type title body categoryTag image views createdAt")
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();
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
