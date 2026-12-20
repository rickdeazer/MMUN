import crypto from "crypto";
import mongoose from "mongoose";
import sanitize from "sanitize-html";
import { Topic, userModel } from "../models/models.js";
import { uploadFilesToImageKit } from "./postingController.js";

const ALLOWED_BLOCK_TYPES = new Set([
  "heading",
  "subheading",
  "text",
  "quote",
  "image",
  "video",
  "divider",
]);

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function sanitizePlain(val, maxLen = 4000) {
  if (val === undefined || val === null) return "";
  const cleaned = sanitize(String(val), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

function sanitizeSafeUrl(raw) {
  const str = String(raw || "").trim();
  if (!str) return "";
  if (str.startsWith("/") && !str.startsWith("//")) {
    return str.slice(0, 1000);
  }
  try {
    const parsed = new URL(str);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href.slice(0, 1000);
    }
  } catch {
    return "";
  }
  return "";
}

function slugifyTitle(title) {
  const base = sanitizePlain(title, 180)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
  return base || "campus-topic";
}

function getAppBaseUrl(req) {
  const envUrl = String(process.env.PRODUCTION_URL || process.env.APP_URL || "").trim();
  if (envUrl) {
    if (/^https?:\/\//i.test(envUrl)) return envUrl.replace(/\/+$/, "");
    return `https://${envUrl.replace(/\/+$/, "")}`;
  }
  const proto = req?.headers?.["x-forwarded-proto"] || req?.protocol || "https";
  const host = req?.headers?.["x-forwarded-host"] || req?.get?.("host") || "";
  if (host) return `${proto}://${host}`.replace(/\/+$/, "");
  return "";
}

function sanitizeTags(rawTags) {
  let list = [];
  if (Array.isArray(rawTags)) list = rawTags;
  else if (typeof rawTags === "string") list = rawTags.split(",");
  const seen = new Set();
  const out = [];
  for (const tag of list) {
    const clean = sanitizePlain(tag, 32).replace(/^#+/, "").trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

function sanitizeBlocks(rawBlocks) {
  let list = rawBlocks;
  if (typeof list === "string") {
    try {
      list = JSON.parse(list);
    } catch {
      list = [];
    }
  }
  if (!Array.isArray(list)) return [];

  const capped = list.slice(0, 60);
  const out = [];
  let lineNum = 1;

  for (const raw of capped) {
    if (!raw || typeof raw !== "object") continue;
    const type = ALLOWED_BLOCK_TYPES.has(String(raw.type || "").toLowerCase())
      ? String(raw.type).toLowerCase()
      : "text";
    const id =
      sanitizePlain(raw.id || "", 48).replace(/[^a-zA-Z0-9_-]/g, "") ||
      `blk_${crypto.randomBytes(4).toString("hex")}`;
    const content = type === "divider" ? "" : sanitizePlain(raw.content || "", 6000);
    const mediaUrl =
      type === "image" || type === "video" ? sanitizeSafeUrl(raw.mediaUrl || raw.url || "") : "";
    const caption =
      type === "image" || type === "video" || type === "quote"
        ? sanitizePlain(raw.caption || "", 300)
        : "";

    if ((type === "image" || type === "video") && !mediaUrl) continue;
    if ((type === "heading" || type === "subheading" || type === "text" || type === "quote") && !content) {
      continue;
    }

    out.push({
      id,
      lineNumber: lineNum++,
      type,
      content,
      mediaUrl,
      caption,
    });
  }
  return out;
}

function buildAutoSummary(explicitSummary, blocks) {
  const cleanExplicit = sanitizePlain(explicitSummary || "", 400);
  if (cleanExplicit) return cleanExplicit;
  const firstText = (Array.isArray(blocks) ? blocks : []).find(
    (b) => (b.type === "text" || b.type === "quote" || b.type === "subheading") && b.content,
  );
  if (firstText) return firstText.content.slice(0, 220);
  return "Read this campus discussion topic on Modern Minds Unifying Network.";
}

function countReadingMinutes(blocks) {
  const words = (Array.isArray(blocks) ? blocks : [])
    .map((b) => `${b.content || ""} ${b.caption || ""}`)
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
  return Math.max(1, Math.round(words / 180));
}

function serializeTopicSummary(doc) {
  const blocks = Array.isArray(doc.blocks) ? doc.blocks : [];
  const firstImage =
    doc.coverImage ||
    blocks.find((b) => b.type === "image" && b.mediaUrl)?.mediaUrl ||
    "";
  const hasVideo = blocks.some((b) => b.type === "video" && b.mediaUrl);
  const pathUrl = `/topics/${doc._id}/${encodeURIComponent(doc.slug || "campus-topic")}`;
  return {
    _id: String(doc._id),
    authorUsername: doc.authorUsername,
    authorAvatar: doc.authorAvatar || "/mediafiles/defaultProfile.png",
    authorCourse: doc.authorCourse || "",
    authorInstitution: doc.authorInstitution || "",
    title: doc.title,
    slug: doc.slug || "campus-topic",
    url: pathUrl,
    summary: buildAutoSummary(doc.summary, blocks),
    coverImage: firstImage,
    hasVideo,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    status: doc.status || "draft",
    publishedAt: doc.publishedAt || null,
    updatedAt: doc.updatedAt || doc.createdAt || null,
    createdAt: doc.createdAt || null,
    viewsCount: Number(doc.viewsCount || 0),
    likesCount: Number(doc.likesCount || 0),
    likedBy: Array.isArray(doc.likedBy) ? doc.likedBy : [],
    blocksCount: blocks.length,
    blocks,
    contributionsCount: Array.isArray(doc.contributions) ? doc.contributions.length : 0,
    contributions: Array.isArray(doc.contributions) ? doc.contributions : [],
    readingMinutes: countReadingMinutes(blocks),
  };
}

export async function uploadTopicMedia(req, res) {
  try {
    const file = req.file || (Array.isArray(req.files) ? req.files[0] : null);
    if (!file) {
      return res.status(400).json({ success: false, error: "No media file received." });
    }
    const mime = String(file.mimetype || "").toLowerCase();
    const isImage = mime.startsWith("image/");
    const isVideo = mime.startsWith("video/");
    if (!isImage && !isVideo) {
      return res.status(400).json({
        success: false,
        error: "Only image and video files are supported in Topics.",
      });
    }
    const maxBytes = isVideo ? 80 * 1024 * 1024 : 15 * 1024 * 1024;
    if (file.size > maxBytes) {
      return res.status(400).json({
        success: false,
        error: isVideo ? "Video must be under 80 MB." : "Image must be under 15 MB.",
      });
    }

    const uploaded = await uploadFilesToImageKit([file], {
      folder: "/topics",
      fileNamePrefix: isVideo ? "topic-vid" : "topic-img",
      maxFiles: 1,
    });
    if (!uploaded.length || !uploaded[0].url) {
      return res.status(500).json({ success: false, error: "Upload failed." });
    }
    return res.json({
      success: true,
      url: uploaded[0].url,
      mediaType: uploaded[0].mediaType,
    });
  } catch (err) {
    console.error("[topicsController] uploadTopicMedia error:", err);
    return res.status(500).json({ success: false, error: err.message || "Media upload failed." });
  }
}

async function resolveAuthorDoc(username) {
  return userModel
    .findOne({ username: new RegExp(`^${escapeRegex(username)}$`, "i") })
    .select("_id username profileLink course Institution")
    .lean();
}

export async function saveTopicDraft(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    if (!username) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    const author = await resolveAuthorDoc(username);
    if (!author) {
      return res.status(404).json({ success: false, error: "Account not found." });
    }

    const topicId = String(req.params.id || req.body?.topicId || "").trim();
    const title = sanitizePlain(req.body?.title || "", 180) || "Untitled Topic Draft";
    const blocks = sanitizeBlocks(req.body?.blocks);
    const tags = sanitizeTags(req.body?.tags);
    const coverImage = sanitizeSafeUrl(req.body?.coverImage || "");
    const summary = buildAutoSummary(req.body?.summary, blocks);
    const slug = slugifyTitle(title);

    if (topicId) {
      if (!mongoose.isValidObjectId(topicId)) {
        return res.status(400).json({ success: false, error: "Invalid topic ID." });
      }
      const existing = await Topic.findById(topicId);
      if (!existing) {
        return res.status(404).json({ success: false, error: "Topic draft not found." });
      }
      if (String(existing.authorUsername).toLowerCase() !== username.toLowerCase()) {
        return res.status(403).json({ success: false, error: "You can only edit your own topics." });
      }
      existing.title = title;
      existing.slug = slug;
      existing.summary = summary;
      existing.coverImage = coverImage || existing.coverImage || "";
      existing.tags = tags;
      existing.blocks = blocks;
      existing.authorAvatar = author.profileLink || existing.authorAvatar;
      existing.authorCourse = author.course || existing.authorCourse;
      existing.authorInstitution = author.Institution || existing.authorInstitution;
      await existing.save();
      return res.json({ success: true, topic: serializeTopicSummary(existing.toObject()) });
    }

    const created = await Topic.create({
      authorId: author._id,
      authorUsername: author.username,
      authorAvatar: author.profileLink || "/mediafiles/defaultProfile.png",
      authorCourse: author.course || "",
      authorInstitution: author.Institution || "",
      title,
      slug,
      summary,
      coverImage,
      tags,
      status: "draft",
      blocks,
    });
    return res.status(201).json({ success: true, topic: serializeTopicSummary(created.toObject()) });
  } catch (err) {
    console.error("[topicsController] saveTopicDraft error:", err);
    return res.status(500).json({ success: false, error: "Could not save topic draft." });
  }
}

export async function publishTopic(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    if (!username) {
      return res.status(401).json({ success: false, error: "Authentication required." });
    }
    const author = await resolveAuthorDoc(username);
    if (!author) {
      return res.status(404).json({ success: false, error: "Account not found." });
    }

    const topicId = String(req.params.id || req.body?.topicId || "").trim();
    const title = sanitizePlain(req.body?.title || "", 180);
    const blocks = sanitizeBlocks(req.body?.blocks);
    const tags = sanitizeTags(req.body?.tags);
    const coverImage =
      sanitizeSafeUrl(req.body?.coverImage || "") ||
      blocks.find((b) => b.type === "image" && b.mediaUrl)?.mediaUrl ||
      "";
    const summary = buildAutoSummary(req.body?.summary, blocks);

    if (!title || title.length < 3) {
      return res.status(400).json({
        success: false,
        error: "Please give your topic a title (at least 3 characters).",
      });
    }
    if (!blocks.length) {
      return res.status(400).json({
        success: false,
        error: "Add at least one text block, heading, image, or video before publishing.",
      });
    }

    const slug = slugifyTitle(title);

    if (topicId) {
      if (!mongoose.isValidObjectId(topicId)) {
        return res.status(400).json({ success: false, error: "Invalid topic ID." });
      }
      const existing = await Topic.findById(topicId);
      if (!existing) {
        return res.status(404).json({ success: false, error: "Topic not found." });
      }
      if (String(existing.authorUsername).toLowerCase() !== username.toLowerCase()) {
        return res.status(403).json({ success: false, error: "You can only publish your own topics." });
      }
      existing.title = title;
      existing.slug = slug;
      existing.summary = summary;
      existing.coverImage = coverImage;
      existing.tags = tags;
      existing.blocks = blocks;
      existing.status = "published";
      existing.publishedAt = existing.publishedAt || new Date();
      existing.authorAvatar = author.profileLink || existing.authorAvatar;
      existing.authorCourse = author.course || existing.authorCourse;
      existing.authorInstitution = author.Institution || existing.authorInstitution;
      await existing.save();
      return res.json({ success: true, topic: serializeTopicSummary(existing.toObject()) });
    }

    const created = await Topic.create({
      authorId: author._id,
      authorUsername: author.username,
      authorAvatar: author.profileLink || "/mediafiles/defaultProfile.png",
      authorCourse: author.course || "",
      authorInstitution: author.Institution || "",
      title,
      slug,
      summary,
      coverImage,
      tags,
      status: "published",
      publishedAt: new Date(),
      blocks,
    });
    return res.status(201).json({ success: true, topic: serializeTopicSummary(created.toObject()) });
  } catch (err) {
    console.error("[topicsController] publishTopic error:", err);
    return res.status(500).json({ success: false, error: "Could not publish topic." });
  }
}

export async function getTopicByIdApi(req, res) {
  try {
    const topicId = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(topicId)) {
      return res.status(400).json({ success: false, error: "Invalid topic ID." });
    }
    const doc = await Topic.findById(topicId).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "Topic not found." });
    }
    const viewer = String(req.user?.username || "").trim().toLowerCase();
    const isOwner = Boolean(viewer) && viewer === String(doc.authorUsername || "").toLowerCase();
    if (doc.status !== "published" && !isOwner) {
      return res.status(403).json({ success: false, error: "This topic is still a draft." });
    }
    return res.json({ success: true, isOwner, topic: serializeTopicSummary(doc) });
  } catch (err) {
    console.error("[topicsController] getTopicByIdApi error:", err);
    return res.status(500).json({ success: false, error: "Failed to load topic." });
  }
}

export async function deleteTopic(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId)) {
      return res.status(400).json({ success: false, error: "Invalid topic ID." });
    }
    const existing = await Topic.findById(topicId);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Topic not found." });
    }
    if (String(existing.authorUsername).toLowerCase() !== username.toLowerCase()) {
      return res.status(403).json({ success: false, error: "You can only delete your own topics." });
    }
    await Topic.deleteOne({ _id: existing._id });
    return res.json({ success: true, topicId });
  } catch (err) {
    console.error("[topicsController] deleteTopic error:", err);
    return res.status(500).json({ success: false, error: "Could not delete topic." });
  }
}

export async function toggleLikeTopic(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId)) {
      return res.status(400).json({ success: false, error: "Invalid topic ID." });
    }
    const topic = await Topic.findById(topicId);
    if (!topic || topic.status !== "published") {
      return res.status(404).json({ success: false, error: "Published topic not found." });
    }
    const list = Array.isArray(topic.likedBy) ? [...topic.likedBy] : [];
    const idx = list.findIndex((u) => String(u).toLowerCase() === username.toLowerCase());
    let liked = false;
    if (idx !== -1) {
      list.splice(idx, 1);
      liked = false;
    } else {
      list.push(username);
      liked = true;
    }
    topic.likedBy = list;
    topic.likesCount = list.length;
    await topic.save();
    return res.json({ success: true, liked, likesCount: topic.likesCount });
  } catch (err) {
    console.error("[topicsController] toggleLikeTopic error:", err);
    return res.status(500).json({ success: false, error: "Could not update like." });
  }
}

export async function addTopicContribution(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId)) {
      return res.status(400).json({ success: false, error: "Invalid topic ID." });
    }
    const topic = await Topic.findById(topicId);
    if (!topic || topic.status !== "published") {
      return res.status(404).json({ success: false, error: "Published topic not found." });
    }

    const body = sanitizePlain(req.body?.body || "", 2000);
    if (!body || body.length < 2) {
      return res.status(400).json({
        success: false,
        error: "Please write your view or opinion before submitting.",
      });
    }

    let refLineNumber = null;
    if (req.body?.refLineNumber !== undefined && req.body?.refLineNumber !== "") {
      const parsed = Number.parseInt(String(req.body.refLineNumber), 10);
      if (Number.isFinite(parsed) && parsed >= 1 && parsed <= Math.max(1, topic.blocks.length)) {
        refLineNumber = parsed;
      }
    }

    let imageUrl = "";
    const uploadedFile = req.file || (Array.isArray(req.files) ? req.files[0] : null);
    if (uploadedFile) {
      const mime = String(uploadedFile.mimetype || "").toLowerCase();
      if (!mime.startsWith("image/")) {
        return res.status(400).json({
          success: false,
          error: "Only image attachments are supported when adding to a topic.",
        });
      }
      const uploaded = await uploadFilesToImageKit([uploadedFile], {
        folder: "/topics/contributions",
        fileNamePrefix: "topic-contrib",
        maxFiles: 1,
      });
      imageUrl = uploaded[0]?.url || "";
    } else if (req.body?.imageUrl) {
      imageUrl = sanitizeSafeUrl(req.body.imageUrl);
    }

    const contributor = await resolveAuthorDoc(username);
    const contribObj = {
      authorUsername: contributor?.username || username,
      authorAvatar: contributor?.profileLink || "/mediafiles/defaultProfile.png",
      refLineNumber,
      body,
      imageUrl,
      createdAt: new Date(),
    };
    topic.contributions.push(contribObj);
    await topic.save();
    const savedContrib = topic.contributions[topic.contributions.length - 1];
    return res.status(201).json({
      success: true,
      contribution: savedContrib,
      contributionsCount: topic.contributions.length,
    });
  } catch (err) {
    console.error("[topicsController] addTopicContribution error:", err);
    return res.status(500).json({ success: false, error: "Could not add to topic." });
  }
}

export async function deleteTopicContribution(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    const contribId = String(req.params.contribId || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId) || !mongoose.isValidObjectId(contribId)) {
      return res.status(400).json({ success: false, error: "Invalid request." });
    }
    const topic = await Topic.findById(topicId);
    if (!topic) {
      return res.status(404).json({ success: false, error: "Topic not found." });
    }
    const entry = topic.contributions.id(contribId);
    if (!entry) {
      return res.status(404).json({ success: false, error: "Contribution not found." });
    }
    const isTopicOwner =
      String(topic.authorUsername || "").toLowerCase() === username.toLowerCase();
    const isContribAuthor =
      String(entry.authorUsername || "").toLowerCase() === username.toLowerCase();
    if (!isTopicOwner && !isContribAuthor) {
      return res.status(403).json({ success: false, error: "Not authorized to remove this addition." });
    }
    entry.deleteOne();
    await topic.save();
    return res.json({ success: true, contribId, contributionsCount: topic.contributions.length });
  } catch (err) {
    console.error("[topicsController] deleteTopicContribution error:", err);
    return res.status(500).json({ success: false, error: "Could not delete contribution." });
  }
}

export async function renderTopicPublicPage(req, res) {
  try {
    const topicId = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(topicId)) {
      return res.status(404).render("MMUNerror", {
        body: { message: "Topic not found.", redirecting: "topics", errorCode: "404" },
      });
    }
    const doc = await Topic.findById(topicId).lean();
    if (!doc) {
      return res.status(404).render("MMUNerror", {
        body: { message: "This campus topic does not exist.", redirecting: "topics", errorCode: "404" },
      });
    }

    const viewerUsername = String(req.user?.username || "").trim();
    const isOwner =
      Boolean(viewerUsername) &&
      viewerUsername.toLowerCase() === String(doc.authorUsername || "").toLowerCase();

    if (doc.status !== "published" && !isOwner) {
      return res.status(404).render("MMUNerror", {
        body: {
          message: "This topic is still a private draft.",
          redirecting: "topics",
          errorCode: "404",
        },
      });
    }

    if (doc.status === "published") {
      Topic.updateOne({ _id: doc._id }, { $inc: { viewsCount: 1 } }).catch(() => {});
    }

    const topic = serializeTopicSummary(doc);
    const baseUrl = getAppBaseUrl(req);
    const canonicalUrl = `${baseUrl}/topics/${topic._id}/${encodeURIComponent(topic.slug)}`;
    const ogImage = topic.coverImage
      ? /^https?:\/\//i.test(topic.coverImage)
        ? topic.coverImage
        : `${baseUrl}${topic.coverImage}`
      : `${baseUrl}/android-chrome-512x512.png`;

    const metaTitle = `${topic.title} — @${topic.authorUsername} | MMUN Topics`.slice(0, 68);
    const metaDescription = String(topic.summary || "").replace(/\s+/g, " ").trim().slice(0, 158);
    const jsonLd = {
      "@context": "https://schema.org",
      "@type": "Article",
      headline: topic.title,
      description: metaDescription,
      image: ogImage ? [ogImage] : undefined,
      author: {
        "@type": "Person",
        name: topic.authorUsername,
        url: `${baseUrl}/modern/${encodeURIComponent(topic.authorUsername)}`,
      },
      publisher: {
        "@type": "Organization",
        name: "Modern Minds Unifying Network (MMUN)",
        url: baseUrl || undefined,
      },
      datePublished: topic.publishedAt
        ? new Date(topic.publishedAt).toISOString()
        : new Date(topic.createdAt || Date.now()).toISOString(),
      dateModified: new Date(topic.updatedAt || topic.publishedAt || Date.now()).toISOString(),
      mainEntityOfPage: {
        "@type": "WebPage",
        "@id": canonicalUrl,
      },
      keywords: Array.isArray(topic.tags) && topic.tags.length ? topic.tags.join(", ") : "campus, students, discussion",
      commentCount: topic.contributionsCount,
    };

    const contributionsByLine = {};
    for (const c of topic.contributions || []) {
      const key = c.refLineNumber ? String(c.refLineNumber) : "general";
      if (!contributionsByLine[key]) contributionsByLine[key] = [];
      contributionsByLine[key].push(c);
    }

    const relatedTopics = await Topic.find({
      status: "published",
      _id: { $ne: doc._id },
    })
      .sort({ publishedAt: -1 })
      .limit(4)
      .lean();

    return res.render("topicDetail", {
      topic,
      relatedTopics: relatedTopics.map(serializeTopicSummary),
      contributionsByLine,
      viewerUsername,
      isOwner,
      isLiked:
        Boolean(viewerUsername) &&
        (topic.likedBy || []).some((u) => String(u).toLowerCase() === viewerUsername.toLowerCase()),
      seo: {
        title: metaTitle,
        description: metaDescription,
        canonicalUrl,
        ogImage,
        jsonLd: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      },
    });
  } catch (err) {
    console.error("[topicsController] renderTopicPublicPage error:", err);
    return res.status(500).send("Could not load topic.");
  }
}

export async function renderTopicsDirectory(req, res) {
  try {
    const query = sanitizePlain(req.query.q || "", 80);
    const filter = { status: "published" };
    if (query) {
      const rx = new RegExp(escapeRegex(query), "i");
      filter.$or = [{ title: rx }, { summary: rx }, { authorUsername: rx }, { tags: rx }];
    }
    const docs = await Topic.find(filter)
      .sort({ publishedAt: -1, updatedAt: -1 })
      .limit(48)
      .lean();
    const baseUrl = getAppBaseUrl(req);
    const canonicalUrl = `${baseUrl}/topics`;
    return res.render("topicsDirectory", {
      topics: docs.map(serializeTopicSummary),
      query,
      viewerUsername: String(req.user?.username || "").trim(),
      seo: {
        title: "Campus Topics & Student Blogs | MMUN",
        description:
          "Read magazine-style discussions, perspectives, and campus voices written by students across universities on MMUN Topics.",
        canonicalUrl,
        ogImage: `${baseUrl}/android-chrome-512x512.png`,
      },
    });
  } catch (err) {
    console.error("[topicsController] renderTopicsDirectory error:", err);
    return res.status(500).send("Could not load topics directory.");
  }
}

export async function serveTopicsSitemap(req, res) {
  try {
    const baseUrl = getAppBaseUrl(req);
    const docs = await Topic.find({ status: "published" })
      .select("_id slug updatedAt publishedAt")
      .sort({ publishedAt: -1 })
      .limit(1000)
      .lean();

    const urls = [
      `  <url>\n    <loc>${escapeXml(`${baseUrl}/topics`)}</loc>\n    <changefreq>daily</changefreq>\n    <priority>0.9</priority>\n  </url>`,
      ...docs.map((d) => {
        const loc = `${baseUrl}/topics/${d._id}/${encodeURIComponent(d.slug || "campus-topic")}`;
        const lastmod = new Date(d.updatedAt || d.publishedAt || Date.now()).toISOString();
        return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${lastmod}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.8</priority>\n  </url>`;
      }),
    ];

    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=1800");
    return res.send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`,
    );
  } catch (err) {
    console.error("[topicsController] serveTopicsSitemap error:", err);
    return res.status(500).send("");
  }
}
