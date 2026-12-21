import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import sanitize from "sanitize-html";
import { Topic, TopicAddition, followers, userModel } from "../models/models.js";
import { uploadFilesToImageKit } from "./postingController.js";
import { isR2Configured } from "./r2Storage.js";
import { createNoticAnnouncement } from "./noticspagecontroller.js";

const DEFAULT_AVATAR = "/Assets/media/chalk-4829602_1280.jpg";
const TOPIC_BASE_PATH = "/modern-topic";
const GUEST_COOKIE_NAME = "mmun_tvid";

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

function topicUrlFor(doc) {
  return `${TOPIC_BASE_PATH}/${doc._id}/${encodeURIComponent(doc.slug || "campus-topic")}`;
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

function normalizeAvatarUrl(url) {
  const clean = sanitizeSafeUrl(url);
  if (!clean || clean === "/Assets/media/defaultProfile.png") return DEFAULT_AVATAR;
  return clean;
}

async function hydrateAvatarsByUsername(usernames) {
  const uniqueLower = [
    ...new Set(
      (usernames || [])
        .map((u) => String(u || "").trim())
        .filter(Boolean)
        .map((u) => u.toLowerCase()),
    ),
  ];
  const map = new Map();
  if (uniqueLower.length) {
    const regexes = uniqueLower.map((u) => new RegExp(`^${escapeRegex(u)}$`, "i"));
    const users = await userModel
      .find({ username: { $in: regexes } })
      .select("username profileLink")
      .lean();
    for (const u of users) {
      const link = normalizeAvatarUrl(u.profileLink);
      if (link && link !== DEFAULT_AVATAR) {
        map.set(String(u.username || "").toLowerCase(), link);
      }
    }
  }
  return (username, fallback = "") => {
    const key = String(username || "").trim().toLowerCase();
    return map.get(key) || normalizeAvatarUrl(fallback);
  };
}

/**
 * Merges headings AND subheadings with their immediately following paragraph (`text`)
 * into a single numbered section item so the following paragraph shares the title's number.
 */
export function buildMergedSections(blocks) {
  const list = Array.isArray(blocks) ? blocks : [];
  const sections = [];
  let i = 0;
  let sectionNum = 1;

  while (i < list.length) {
    const cur = list[i];
    const next = list[i + 1];
    const isTitle = cur.type === "heading" || cur.type === "subheading";
    const nextIsParagraph = Boolean(next && next.type === "text");

    if (isTitle && nextIsParagraph) {
      sections.push({
        sectionNumber: sectionNum++,
        sectionId: String(cur.id || `sec_${sectionNum}`),
        primaryType: cur.type,
        headingBlock: cur,
        bodyBlock: next,
        primaryBlock: cur,
        label: cur.content ? String(cur.content).slice(0, 60) : "Section",
        mergedLineNumbers: [cur.lineNumber, next.lineNumber].filter(Boolean),
        mergedBlockIds: [cur.id, next.id].filter(Boolean),
      });
      i += 2;
      continue;
    }

    const fallbackLabel =
      cur.content ||
      cur.caption ||
      (cur.type === "image" ? "Image" : cur.type === "video" ? "Video" : "Section");
    sections.push({
      sectionNumber: sectionNum++,
      sectionId: String(cur.id || `sec_${sectionNum}`),
      primaryType: cur.type,
      headingBlock: null,
      bodyBlock: null,
      primaryBlock: cur,
      label: String(fallbackLabel).slice(0, 60),
      mergedLineNumbers: [cur.lineNumber].filter(Boolean),
      mergedBlockIds: [cur.id].filter(Boolean),
    });
    i += 1;
  }

  return sections;
}

function resolveSectionFromRef(sections, { sectionId = "", lineNumber = null } = {}) {
  const sid = String(sectionId || "").trim();
  if (sid) {
    const exact = sections.find(
      (s) => s.sectionId === sid || s.mergedBlockIds.includes(sid),
    );
    if (exact) return exact;
  }
  const ln = Number.parseInt(String(lineNumber ?? ""), 10);
  if (Number.isFinite(ln) && ln >= 1) {
    const byNum = sections.find((s) => s.sectionNumber === ln);
    if (byNum) return byNum;
    const byMergedLine = sections.find((s) => s.mergedLineNumbers.includes(ln));
    if (byMergedLine) return byMergedLine;
  }
  return null;
}

function getSectionLikesPlainMap(topicDoc) {
  const raw = topicDoc?.sectionLikes;
  if (!raw) return {};
  if (raw instanceof Map) {
    const obj = {};
    for (const [k, v] of raw.entries()) obj[k] = v;
    return obj;
  }
  return typeof raw === "object" ? raw : {};
}

function getViewerLikeKey(req, res, { createGuest = false } = {}) {
  const username = String(req.user?.username || "").trim().toLowerCase();
  if (username) return `u:${username}`;

  let guestId = String(req.cookies?.[GUEST_COOKIE_NAME] || "").trim();
  if (!/^[a-f0-9]{16,40}$/i.test(guestId)) {
    guestId = "";
  }
  if (!guestId && createGuest && res && typeof res.cookie === "function") {
    guestId = crypto.randomBytes(12).toString("hex");
    res.cookie(GUEST_COOKIE_NAME, guestId, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 365 * 24 * 60 * 60 * 1000,
    });
  }
  return guestId ? `g:${guestId}` : "";
}

async function storeUploadedFile(file, { folder = "/topics", prefix = "topic" } = {}) {
  if (!file) return null;
  const hasLegacyIk =
    Boolean(process.env.publicKey) &&
    Boolean(process.env.privateKey) &&
    Boolean(process.env.urlEndpoint);

  if (isR2Configured() || hasLegacyIk) {
    try {
      const uploaded = await uploadFilesToImageKit([file], {
        folder,
        fileNamePrefix: prefix,
        maxFiles: 1,
      });
      if (uploaded?.[0]?.url) {
        return { url: uploaded[0].url, mediaType: uploaded[0].mediaType };
      }
    } catch (err) {
      console.warn("[topicsController] Cloud upload failed, falling back to local mediafiles:", err.message);
    }
  }

  // Reliable local fallback served automatically via /mediafiles
  try {
    const relFolder = String(folder || "/topics").replace(/^\/+|\/+$/g, "").replace(/[^a-zA-Z0-9/_-]/g, "");
    const targetDir = path.resolve(process.cwd(), "mediafiles", "topic-uploads", relFolder);
    await fs.promises.mkdir(targetDir, { recursive: true });
    const ext = path.extname(file.originalname || file.filename || "").toLowerCase() || ".bin";
    const safeExt = /^[.a-z0-9]{1,8}$/i.test(ext) ? ext : ".bin";
    const destName = `${prefix}-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${safeExt}`;
    const destPath = path.join(targetDir, destName);
    await fs.promises.copyFile(file.path, destPath);
    const mime = String(file.mimetype || "").toLowerCase();
    return {
      url: `/mediafiles/topic-uploads/${relFolder}/${destName}`,
      mediaType: mime.startsWith("video/") ? "video" : "image",
    };
  } finally {
    if (file?.path) {
      fs.promises.unlink(file.path).catch(() => {});
    }
  }
}

/**
 * Automatically migrates any legacy embedded topic.contributions into standalone TopicAddition docs
 * once per topic (idempotent via legacyContribId).
 */
async function migrateLegacyContributionsIfNeeded(topicDoc) {
  if (!topicDoc || !Array.isArray(topicDoc.contributions) || !topicDoc.contributions.length) {
    return;
  }
  const sections = buildMergedSections(topicDoc.blocks || []);
  const fallbackSection = sections[0] || { sectionId: "general", sectionNumber: 1 };

  let inserted = 0;
  for (const c of topicDoc.contributions) {
    const legacyId = c._id ? String(c._id) : "";
    if (!legacyId) continue;
    const exists = await TopicAddition.exists({ topicId: topicDoc._id, legacyContribId: legacyId });
    if (exists) continue;
    const sec =
      (c.refLineNumber && resolveSectionFromRef(sections, { lineNumber: c.refLineNumber })) ||
      fallbackSection;
    await TopicAddition.create({
      topicId: topicDoc._id,
      sectionId: sec.sectionId,
      sectionNumber: sec.sectionNumber,
      parentAdditionId: null,
      depth: 0,
      authorUsername: c.authorUsername || "student",
      authorAvatar: normalizeAvatarUrl(c.authorAvatar),
      body: sanitizePlain(c.body || "", 2000) || "(addition)",
      imageUrl: sanitizeSafeUrl(c.imageUrl || ""),
      likesCount: 0,
      likedBy: [],
      repliesCount: 0,
      legacyContribId: legacyId,
      createdAt: c.createdAt || new Date(),
    });
    inserted += 1;
  }

  const total = await TopicAddition.countDocuments({ topicId: topicDoc._id });
  await Topic.updateOne(
    { _id: topicDoc._id },
    { $set: { additionsCount: total, contributions: [] } },
  ).catch(() => {});
  if (inserted > 0) {
    topicDoc.additionsCount = total;
    topicDoc.contributions = [];
  }
}

function serializeTopicSummary(doc, liveAvatarGetter = null) {
  const blocks = Array.isArray(doc.blocks) ? doc.blocks : [];
  const firstImage =
    doc.coverImage ||
    blocks.find((b) => b.type === "image" && b.mediaUrl)?.mediaUrl ||
    "";
  const hasVideo = blocks.some((b) => b.type === "video" && b.mediaUrl);
  const avatar = liveAvatarGetter
    ? liveAvatarGetter(doc.authorUsername, doc.authorAvatar)
    : normalizeAvatarUrl(doc.authorAvatar);
  const additionsCount = Number(
    doc.additionsCount !== undefined
      ? doc.additionsCount
      : Array.isArray(doc.contributions)
        ? doc.contributions.length
        : 0,
  );
  return {
    _id: String(doc._id),
    authorUsername: doc.authorUsername,
    authorAvatar: avatar,
    authorCourse: doc.authorCourse || "",
    authorInstitution: doc.authorInstitution || "",
    title: doc.title,
    slug: doc.slug || "campus-topic",
    url: topicUrlFor(doc),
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
    additionsCount,
    contributionsCount: additionsCount,
    readingMinutes: countReadingMinutes(blocks),
  };
}

function buildAdditionTree(flatDocs, { getAvatar, viewerLower = "", isTopicOwner = false }) {
  const nodesById = new Map();
  for (const doc of flatDocs) {
    const id = String(doc._id);
    const likedBy = Array.isArray(doc.likedBy) ? doc.likedBy : [];
    const isLiked =
      Boolean(viewerLower) && likedBy.some((u) => String(u).toLowerCase() === viewerLower);
    nodesById.set(id, {
      _id: id,
      topicId: String(doc.topicId),
      sectionId: doc.sectionId,
      sectionNumber: doc.sectionNumber || null,
      parentAdditionId: doc.parentAdditionId ? String(doc.parentAdditionId) : null,
      depth: Math.min(2, Math.max(0, Number(doc.depth || 0))),
      authorUsername: doc.authorUsername,
      authorAvatar: getAvatar(doc.authorUsername, doc.authorAvatar),
      body: doc.body,
      imageUrl: doc.imageUrl || "",
      likesCount: Number(doc.likesCount || likedBy.length || 0),
      isLiked,
      repliesCount: 0,
      canDelete:
        isTopicOwner ||
        (Boolean(viewerLower) && viewerLower === String(doc.authorUsername || "").toLowerCase()),
      createdAt: doc.createdAt || null,
      replies: [],
    });
  }

  const roots = [];
  for (const node of nodesById.values()) {
    if (node.parentAdditionId && nodesById.has(node.parentAdditionId)) {
      const parent = nodesById.get(node.parentAdditionId);
      parent.replies.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortOldest = (a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
  const sortNewest = (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0);

  function countDescendants(node) {
    node.replies.sort(sortOldest);
    let total = 0;
    for (const child of node.replies) {
      total += 1 + countDescendants(child);
    }
    node.repliesCount = total;
    return total;
  }

  roots.sort(sortNewest);
  roots.forEach(countDescendants);
  return roots;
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

    const uploaded = await storeUploadedFile(file, {
      folder: "/topics",
      prefix: isVideo ? "topic-vid" : "topic-img",
    });
    if (!uploaded?.url) {
      return res.status(500).json({ success: false, error: "Upload failed." });
    }
    return res.json({
      success: true,
      url: uploaded.url,
      mediaType: uploaded.mediaType,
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
      existing.authorAvatar = normalizeAvatarUrl(author.profileLink || existing.authorAvatar);
      existing.authorCourse = author.course || existing.authorCourse;
      existing.authorInstitution = author.Institution || existing.authorInstitution;
      await existing.save();
      return res.json({ success: true, topic: serializeTopicSummary(existing.toObject()) });
    }

    const created = await Topic.create({
      authorId: author._id,
      authorUsername: author.username,
      authorAvatar: normalizeAvatarUrl(author.profileLink),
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
      const wasPublished = existing.status === "published";
      existing.title = title;
      existing.slug = slug;
      existing.summary = summary;
      existing.coverImage = coverImage;
      existing.tags = tags;
      existing.blocks = blocks;
      existing.status = "published";
      existing.publishedAt = existing.publishedAt || new Date();
      existing.authorAvatar = normalizeAvatarUrl(author.profileLink || existing.authorAvatar);
      existing.authorCourse = author.course || existing.authorCourse;
      existing.authorInstitution = author.Institution || existing.authorInstitution;
      await existing.save();
      const serializedExisting = serializeTopicSummary(existing.toObject());
      if (!wasPublished) notifyTopicPublished(author, serializedExisting);
      return res.json({ success: true, topic: serializedExisting });
    }

    const created = await Topic.create({
      authorId: author._id,
      authorUsername: author.username,
      authorAvatar: normalizeAvatarUrl(author.profileLink),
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
    const serializedCreated = serializeTopicSummary(created.toObject());
    notifyTopicPublished(author, serializedCreated);
    return res.status(201).json({ success: true, topic: serializedCreated });
  } catch (err) {
    console.error("[topicsController] publishTopic error:", err);
    return res.status(500).json({ success: false, error: "Could not publish topic." });
  }
}

function notifyTopicPublished(author, topic) {
  if (!author?.username || !topic?._id) return;
  setImmediate(async () => {
    try {
      const followerRows = await followers
        .find({ to: new RegExp(`^${escapeRegex(author.username)}$`, "i") }, { from: 1 })
        .limit(400)
        .lean();
      let recipients = [
        ...new Set(followerRows.map((r) => String(r.from || "").trim()).filter(Boolean)),
      ].filter((u) => u.toLowerCase() !== String(author.username).toLowerCase());

      if (!recipients.length) {
        const peerQuery = { username: { $ne: author.username } };
        if (author.Institution) peerQuery.Institution = author.Institution;
        const peers = await userModel
          .find(peerQuery, { username: 1 })
          .sort({ lastSeen: -1, updatedAt: -1 })
          .limit(120)
          .lean();
        recipients = peers.map((p) => String(p.username || "").trim()).filter(Boolean);
      }
      if (!recipients.length) return;

      const cleanTitle = String(topic.title || "New Campus Topic").slice(0, 80);
      const snippet = String(topic.summary || "Read & react to any section.").slice(0, 120);

      await createNoticAnnouncement({
        recipients,
        group: "social",
        channel: "posts",
        catchyTag: "TOPIC:",
        kindLabel: "New Topic",
        kindMod: "",
        actor: author.username,
        actorAvatar: normalizeAvatarUrl(author.profileLink),
        headline: `published a topic: "${cleanTitle}"`,
        body: snippet,
        mediaImage: topic.coverImage || "",
        targetType: "topic",
        targetId: String(topic._id),
        targetUrl: topic.url || `${TOPIC_BASE_PATH}/${topic._id}`,
        buttons: [{ action: "view-topic", label: "Read Topic", style: "is-primary" }],
        pushTitle: `@${author.username} published a Topic`,
        pushBody: `${cleanTitle} — ${snippet}`,
        isHeadsUp: false,
        dedupeKey: `topic-pub:${topic._id}`,
      });
    } catch (err) {
      console.warn("[topicsController] notifyTopicPublished warning:", err.message);
    }
  });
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
    const getAvatar = await hydrateAvatarsByUsername([doc.authorUsername]);
    return res.json({ success: true, isOwner, topic: serializeTopicSummary(doc, getAvatar) });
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
    await Promise.all([
      TopicAddition.deleteMany({ topicId: existing._id }),
      Topic.deleteOne({ _id: existing._id }),
    ]);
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
    const hasLike = list.some((u) => String(u).toLowerCase() === username.toLowerCase());
    let liked = false;
    let nextList = list;
    if (hasLike) {
      nextList = list.filter((u) => String(u).toLowerCase() !== username.toLowerCase());
      liked = false;
    } else {
      nextList = [...list, username];
      liked = true;
    }
    topic.likedBy = nextList;
    topic.likesCount = nextList.length;
    await topic.save();

    if (liked && String(topic.authorUsername || "").toLowerCase() !== username.toLowerCase()) {
      const pathUrl = topicUrlFor(topic);
      const cleanTitle = String(topic.title || "your topic").slice(0, 72);
      const getAvatar = await hydrateAvatarsByUsername([username]);
      createNoticAnnouncement({
        async: true,
        recipients: [topic.authorUsername],
        group: "social",
        channel: "posts",
        catchyTag: "TOPIC_LIKE:",
        kindLabel: "Topic Love",
        actor: username,
        actorAvatar: getAvatar(username, req.user?.profileLink),
        headline: `liked your topic "${cleanTitle}"`,
        body: `${topic.likesCount} ${topic.likesCount === 1 ? "reader likes" : "readers like"} this topic.`,
        mediaImage: topic.coverImage || "",
        targetType: "topic",
        targetId: String(topic._id),
        targetUrl: pathUrl,
        buttons: [{ action: "view-topic", label: "View Topic", style: "is-primary" }],
        pushTitle: `@${username} liked your Topic`,
        pushBody: `"${cleanTitle}"`,
        isHeadsUp: true,
        dedupeKey: `topic-like:${topic._id}:${username}`,
      });
    }

    return res.json({ success: true, liked, likesCount: topic.likesCount });
  } catch (err) {
    console.error("[topicsController] toggleLikeTopic error:", err);
    return res.status(500).json({ success: false, error: "Could not update like." });
  }
}

/**
 * Guest-capable per-section like toggle!
 * Logged-in users are keyed as `u:<username>`; guests get a persistent HTTP-only cookie `g:<token>`.
 */
export async function toggleSectionLike(req, res) {
  try {
    const topicId = String(req.params.id || "").trim();
    const rawSectionId = sanitizePlain(req.params.sectionId || "", 64);
    if (!mongoose.isValidObjectId(topicId) || !rawSectionId) {
      return res.status(400).json({ success: false, error: "Invalid section reference." });
    }
    const topic = await Topic.findById(topicId);
    if (!topic || topic.status !== "published") {
      return res.status(404).json({ success: false, error: "Published topic not found." });
    }

    const sections = buildMergedSections(topic.blocks || []);
    const section = resolveSectionFromRef(sections, { sectionId: rawSectionId });
    if (!section) {
      return res.status(404).json({ success: false, error: "Section not found." });
    }

    const likeKey = getViewerLikeKey(req, res, { createGuest: true });
    if (!likeKey) {
      return res.status(400).json({ success: false, error: "Could not register reaction." });
    }

    if (!topic.sectionLikes || typeof topic.sectionLikes.get !== "function") {
      const existingObj =
        topic.sectionLikes && typeof topic.sectionLikes === "object" ? topic.sectionLikes : {};
      topic.sectionLikes = new Map(Object.entries(existingObj));
    }
    const currentEntry = topic.sectionLikes.get(section.sectionId) || {
      count: 0,
      likedBy: [],
    };
    const likedBy = Array.isArray(currentEntry.likedBy) ? [...currentEntry.likedBy] : [];
    const hasLike = likedBy.includes(likeKey);
    let liked = false;
    let nextLikedBy = likedBy;
    if (hasLike) {
      nextLikedBy = likedBy.filter((k) => k !== likeKey);
      liked = false;
    } else {
      nextLikedBy = [...likedBy, likeKey];
      liked = true;
    }

    topic.sectionLikes.set(section.sectionId, {
      count: nextLikedBy.length,
      likedBy: nextLikedBy,
    });
    topic.markModified("sectionLikes");
    await topic.save();

    // Push notification to topic author when a section is liked (skip self-likes)
    const loggedInUser = String(req.user?.username || "").trim();
    const isSelfLike =
      loggedInUser &&
      String(topic.authorUsername || "").toLowerCase() === loggedInUser.toLowerCase();
    if (liked && topic.authorUsername && !isSelfLike) {
      const lineStr = String(section.sectionNumber).padStart(2, "0");
      const pathUrl = `${topicUrlFor(topic)}#line-${section.sectionNumber}`;
      const cleanTitle = String(topic.title || "your topic").slice(0, 64);
      const secPreview = String(section.label || `Section ${lineStr}`).slice(0, 60);
      const actorName = loggedInUser || "A reader";
      const actorAvatar = loggedInUser
        ? (await hydrateAvatarsByUsername([loggedInUser]))(loggedInUser, req.user?.profileLink)
        : DEFAULT_AVATAR;
      createNoticAnnouncement({
        async: true,
        recipients: [topic.authorUsername],
        group: "social",
        channel: "posts",
        catchyTag: "SECTION_LIKE:",
        kindLabel: "Section Like",
        actor: actorName,
        actorAvatar,
        headline: `liked Section ${lineStr} of "${cleanTitle}"`,
        body: `"${secPreview}" · ${nextLikedBy.length} ${nextLikedBy.length === 1 ? "like" : "likes"}`,
        mediaImage: topic.coverImage || "",
        targetType: "topic",
        targetId: String(topic._id),
        targetUrl: pathUrl,
        buttons: [{ action: "view-topic", label: `Open Section ${lineStr}`, style: "is-primary" }],
        pushTitle: loggedInUser
          ? `@${loggedInUser} liked Section ${lineStr}`
          : `Someone liked Section ${lineStr}`,
        pushBody: `"${cleanTitle}" — ${secPreview}`,
        isHeadsUp: true,
        dedupeKey: `sec-like:${topic._id}:${section.sectionId}:${likeKey}`,
      });
    }

    return res.json({
      success: true,
      sectionId: section.sectionId,
      sectionNumber: section.sectionNumber,
      liked,
      likesCount: nextLikedBy.length,
    });
  } catch (err) {
    console.error("[topicsController] toggleSectionLike error:", err);
    return res.status(500).json({ success: false, error: "Could not update section like." });
  }
}

/**
 * Adds a standalone TopicAddition document (root addition OR nested reply up to depth 2).
 */
export async function addTopicAddition(req, res) {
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
    if (!body || body.length < 1) {
      return res.status(400).json({
        success: false,
        error: "Please write your addition before submitting.",
      });
    }

    const sections = buildMergedSections(topic.blocks || []);
    if (!sections.length) {
      return res.status(400).json({ success: false, error: "This topic has no sections yet." });
    }

    let parentAddition = null;
    let depth = 0;
    let targetSection = resolveSectionFromRef(sections, {
      sectionId: req.body?.sectionId || "",
      lineNumber: req.body?.sectionNumber || req.body?.refLineNumber,
    });

    const parentIdRaw = String(req.body?.parentAdditionId || "").trim();
    if (parentIdRaw) {
      if (!mongoose.isValidObjectId(parentIdRaw)) {
        return res.status(400).json({ success: false, error: "Invalid parent addition." });
      }
      parentAddition = await TopicAddition.findOne({ _id: parentIdRaw, topicId: topic._id });
      if (!parentAddition) {
        return res.status(404).json({ success: false, error: "Parent addition not found." });
      }
      // Cap nested depth at 3 visual levels (0 → 1 → 2)
      if (parentAddition.depth >= 2 && parentAddition.parentAdditionId) {
        parentAddition =
          (await TopicAddition.findById(parentAddition.parentAdditionId)) || parentAddition;
      }
      depth = Math.min(2, Number(parentAddition.depth || 0) + 1);
      targetSection =
        resolveSectionFromRef(sections, {
          sectionId: parentAddition.sectionId,
          lineNumber: parentAddition.sectionNumber,
        }) || {
          sectionId: parentAddition.sectionId,
          sectionNumber: parentAddition.sectionNumber || 1,
        };
    }

    if (!targetSection) {
      targetSection = sections[0];
    }

    let imageUrl = "";
    const uploadedFile = req.file || (Array.isArray(req.files) ? req.files[0] : null);
    if (uploadedFile) {
      const mime = String(uploadedFile.mimetype || "").toLowerCase();
      if (!mime.startsWith("image/")) {
        if (uploadedFile.path) fs.promises.unlink(uploadedFile.path).catch(() => {});
        return res.status(400).json({
          success: false,
          error: "Only image attachments are supported in additions.",
        });
      }
      const stored = await storeUploadedFile(uploadedFile, {
        folder: "/topics/additions",
        prefix: "topic-add",
      });
      imageUrl = stored?.url || "";
    } else if (req.body?.imageUrl) {
      imageUrl = sanitizeSafeUrl(req.body.imageUrl);
    }

    const authorDoc = await resolveAuthorDoc(username);
    const liveAvatar = normalizeAvatarUrl(authorDoc?.profileLink);

    const created = await TopicAddition.create({
      topicId: topic._id,
      sectionId: targetSection.sectionId,
      sectionNumber: targetSection.sectionNumber,
      parentAdditionId: parentAddition ? parentAddition._id : null,
      depth,
      authorId: authorDoc?._id || null,
      authorUsername: authorDoc?.username || username,
      authorAvatar: liveAvatar,
      body,
      imageUrl,
      likesCount: 0,
      likedBy: [],
      repliesCount: 0,
    });

    if (parentAddition) {
      await TopicAddition.updateOne(
        { _id: parentAddition._id },
        { $inc: { repliesCount: 1 } },
      ).catch(() => {});
    }

    const [totalCount, sectionCount] = await Promise.all([
      TopicAddition.countDocuments({ topicId: topic._id }),
      TopicAddition.countDocuments({ topicId: topic._id, sectionId: targetSection.sectionId }),
    ]);
    await Topic.updateOne({ _id: topic._id }, { $set: { additionsCount: totalCount } }).catch(() => {});

    // Notify parent addition author AND topic author on additions/replies (deduped, skip self)
    const recipientsSet = new Set();
    const actorLower = String(created.authorUsername || "").toLowerCase();
    if (
      parentAddition?.authorUsername &&
      String(parentAddition.authorUsername).toLowerCase() !== actorLower
    ) {
      recipientsSet.add(parentAddition.authorUsername);
    }
    if (
      topic.authorUsername &&
      String(topic.authorUsername).toLowerCase() !== actorLower
    ) {
      recipientsSet.add(topic.authorUsername);
    }
    const recipients = [...recipientsSet];
    if (recipients.length) {
      const lineStr = String(targetSection.sectionNumber).padStart(2, "0");
      const pathUrl = `${topicUrlFor(topic)}#line-${targetSection.sectionNumber}`;
      const cleanTitle = String(topic.title || "your topic").slice(0, 64);
      const preview = body.slice(0, 120);
      createNoticAnnouncement({
        async: true,
        recipients,
        group: "social",
        channel: "posts",
        catchyTag: parentAddition ? "TOPIC_REPLY:" : "TOPIC_ADD:",
        kindLabel: parentAddition ? "Topic Reply" : "Topic Addition",
        actor: created.authorUsername,
        actorAvatar: liveAvatar,
        headline: parentAddition
          ? `replied on "${cleanTitle}" (Section ${lineStr})`
          : `added to "${cleanTitle}" (Section ${lineStr})`,
        body: `"${preview}"`,
        mediaImage: imageUrl || topic.coverImage || "",
        targetType: "topic",
        targetId: String(topic._id),
        targetUrl: pathUrl,
        buttons: [{ action: "view-topic", label: `View Section ${lineStr}`, style: "is-primary" }],
        pushTitle: parentAddition
          ? `@${created.authorUsername} replied on a Topic`
          : `@${created.authorUsername} added to Section ${lineStr}`,
        pushBody: `"${preview}"`,
        isHeadsUp: true,
        dedupeKey: `topic-add:${created._id}`,
      });
    }

    return res.status(201).json({
      success: true,
      addition: {
        _id: String(created._id),
        topicId: String(topic._id),
        sectionId: created.sectionId,
        sectionNumber: created.sectionNumber,
        parentAdditionId: created.parentAdditionId ? String(created.parentAdditionId) : null,
        depth: created.depth,
        authorUsername: created.authorUsername,
        authorAvatar: liveAvatar,
        body: created.body,
        imageUrl: created.imageUrl,
        likesCount: 0,
        isLiked: false,
        repliesCount: 0,
        canDelete: true,
        createdAt: created.createdAt,
        replies: [],
      },
      sectionCount,
      totalCount,
    });
  } catch (err) {
    console.error("[topicsController] addTopicAddition error:", err);
    return res.status(500).json({ success: false, error: err.message || "Could not add to topic." });
  }
}

export async function toggleAdditionLike(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    const additionId = String(req.params.additionId || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId) || !mongoose.isValidObjectId(additionId)) {
      return res.status(400).json({ success: false, error: "Invalid request." });
    }
    const addition = await TopicAddition.findOne({ _id: additionId, topicId });
    if (!addition) {
      return res.status(404).json({ success: false, error: "Addition not found." });
    }
    const likedBy = Array.isArray(addition.likedBy) ? [...addition.likedBy] : [];
    const hasLike = likedBy.some((u) => String(u).toLowerCase() === username.toLowerCase());
    let liked = false;
    let nextLikedBy = likedBy;
    if (hasLike) {
      nextLikedBy = likedBy.filter((u) => String(u).toLowerCase() !== username.toLowerCase());
      liked = false;
    } else {
      nextLikedBy = [...likedBy, username];
      liked = true;
    }
    addition.likedBy = nextLikedBy;
    addition.likesCount = nextLikedBy.length;
    await addition.save();

    // Push notification to the addition's author when liked (skip self-likes)
    if (
      liked &&
      addition.authorUsername &&
      String(addition.authorUsername).toLowerCase() !== username.toLowerCase()
    ) {
      const topicDoc = await Topic.findById(topicId).select("_id title slug coverImage").lean();
      if (topicDoc) {
        const lineStr = String(addition.sectionNumber || 1).padStart(2, "0");
        const pathUrl = `${topicUrlFor(topicDoc)}#line-${addition.sectionNumber || 1}`;
        const cleanTitle = String(topicDoc.title || "a topic").slice(0, 60);
        const snippet = String(addition.body || "").slice(0, 90);
        const getAvatar = await hydrateAvatarsByUsername([username]);
        createNoticAnnouncement({
          async: true,
          recipients: [addition.authorUsername],
          group: "social",
          channel: "posts",
          catchyTag: "ADDITION_LIKE:",
          kindLabel: "Addition Like",
          actor: username,
          actorAvatar: getAvatar(username, req.user?.profileLink),
          headline: `liked your addition on "${cleanTitle}" (Section ${lineStr})`,
          body: snippet ? `"${snippet}"` : `${addition.likesCount} likes`,
          mediaImage: addition.imageUrl || topicDoc.coverImage || "",
          targetType: "topic",
          targetId: String(topicDoc._id),
          targetUrl: pathUrl,
          buttons: [{ action: "view-topic", label: `View Section ${lineStr}`, style: "is-primary" }],
          pushTitle: `@${username} liked your addition`,
          pushBody: snippet ? `"${snippet}"` : `On "${cleanTitle}"`,
          isHeadsUp: true,
          dedupeKey: `add-like:${addition._id}:${username}`,
        });
      }
    }

    return res.json({
      success: true,
      additionId: String(addition._id),
      liked,
      likesCount: addition.likesCount,
    });
  } catch (err) {
    console.error("[topicsController] toggleAdditionLike error:", err);
    return res.status(500).json({ success: false, error: "Could not update like." });
  }
}

export async function deleteTopicAddition(req, res) {
  try {
    const username = String(req.user?.username || "").trim();
    const topicId = String(req.params.id || "").trim();
    const additionId = String(req.params.additionId || req.params.contribId || "").trim();
    if (!username || !mongoose.isValidObjectId(topicId) || !mongoose.isValidObjectId(additionId)) {
      return res.status(400).json({ success: false, error: "Invalid request." });
    }
    const [topic, target] = await Promise.all([
      Topic.findById(topicId).select("authorUsername").lean(),
      TopicAddition.findOne({ _id: additionId, topicId }).lean(),
    ]);
    if (!topic) return res.status(404).json({ success: false, error: "Topic not found." });
    if (!target) return res.status(404).json({ success: false, error: "Addition not found." });

    const isTopicOwner =
      String(topic.authorUsername || "").toLowerCase() === username.toLowerCase();
    const isAuthor =
      String(target.authorUsername || "").toLowerCase() === username.toLowerCase();
    if (!isTopicOwner && !isAuthor) {
      return res.status(403).json({ success: false, error: "Not authorized to delete this addition." });
    }

    // Collect this standalone document plus any nested child replies (max 3 levels)
    const level1 = await TopicAddition.find({ topicId, parentAdditionId: target._id })
      .select("_id")
      .lean();
    const level1Ids = level1.map((d) => d._id);
    let level2Ids = [];
    if (level1Ids.length) {
      const level2 = await TopicAddition.find({ topicId, parentAdditionId: { $in: level1Ids } })
        .select("_id")
        .lean();
      level2Ids = level2.map((d) => d._id);
    }
    const allIds = [target._id, ...level1Ids, ...level2Ids];
    await TopicAddition.deleteMany({ _id: { $in: allIds } });

    if (target.parentAdditionId) {
      const remaining = await TopicAddition.countDocuments({
        topicId,
        parentAdditionId: target.parentAdditionId,
      });
      await TopicAddition.updateOne(
        { _id: target.parentAdditionId },
        { $set: { repliesCount: remaining } },
      ).catch(() => {});
    }

    const [totalCount, sectionCount] = await Promise.all([
      TopicAddition.countDocuments({ topicId }),
      TopicAddition.countDocuments({ topicId, sectionId: target.sectionId }),
    ]);
    await Topic.updateOne({ _id: topicId }, { $set: { additionsCount: totalCount } }).catch(() => {});

    return res.json({
      success: true,
      deletedId: String(target._id),
      deletedCount: allIds.length,
      sectionId: target.sectionId,
      sectionCount,
      totalCount,
    });
  } catch (err) {
    console.error("[topicsController] deleteTopicAddition error:", err);
    return res.status(500).json({ success: false, error: "Could not delete addition." });
  }
}

export async function getTopicAdditionsApi(req, res) {
  try {
    const topicId = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(topicId)) {
      return res.status(400).json({ success: false, error: "Invalid topic ID." });
    }
    const doc = await Topic.findById(topicId).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "Topic not found." });
    }
    const viewer = String(req.user?.username || "").trim();
    const viewerLower = viewer.toLowerCase();
    const isTopicOwner =
      Boolean(viewerLower) && viewerLower === String(doc.authorUsername || "").toLowerCase();
    if (doc.status !== "published" && !isTopicOwner) {
      return res.status(403).json({ success: false, error: "This topic is private." });
    }

    await migrateLegacyContributionsIfNeeded(doc);

    const sections = buildMergedSections(doc.blocks || []);
    const allDocs = await TopicAddition.find({ topicId: doc._id })
      .sort({ createdAt: -1 })
      .lean();

    const sectionCounts = {};
    for (const a of allDocs) {
      sectionCounts[a.sectionId] = (sectionCounts[a.sectionId] || 0) + 1;
    }

    const sectionIdRaw = String(req.query.sectionId || "").trim();
    const lineRaw = req.query.line;
    let targetSection = null;
    if (sectionIdRaw || (lineRaw !== undefined && String(lineRaw).trim() !== "")) {
      targetSection = resolveSectionFromRef(sections, {
        sectionId: sectionIdRaw,
        lineNumber: lineRaw,
      });
    }

    const filtered = targetSection
      ? allDocs.filter((a) => a.sectionId === targetSection.sectionId)
      : sectionIdRaw
        ? allDocs.filter((a) => a.sectionId === sectionIdRaw)
        : allDocs;

    const getAvatar = await hydrateAvatarsByUsername(filtered.map((d) => d.authorUsername));
    const tree = buildAdditionTree(filtered, { getAvatar, viewerLower, isTopicOwner });

    return res.json({
      success: true,
      topicId,
      sectionId: targetSection?.sectionId || sectionIdRaw || "all",
      sectionNumber: targetSection?.sectionNumber || null,
      totalCount: allDocs.length,
      sectionCount: filtered.length,
      sectionCounts,
      additions: tree,
    });
  } catch (err) {
    console.error("[topicsController] getTopicAdditionsApi error:", err);
    return res.status(500).json({ success: false, error: "Could not fetch additions." });
  }
}

export async function renderTopicPublicPage(req, res) {
  try {
    const topicId = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(topicId)) {
      return res.status(404).render("MMUNerror", {
        body: { message: "Topic not found.", redirecting: "modern-topic", errorCode: "404" },
      });
    }
    const doc = await Topic.findById(topicId).lean();
    if (!doc) {
      return res.status(404).render("MMUNerror", {
        body: { message: "This campus topic does not exist.", redirecting: "modern-topic", errorCode: "404" },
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
          redirecting: "modern-topic",
          errorCode: "404",
        },
      });
    }

    await migrateLegacyContributionsIfNeeded(doc);

    if (doc.status === "published") {
      Topic.updateOne({ _id: doc._id }, { $inc: { viewsCount: 1 } }).catch(() => {});
    }

    const [relatedDocs, trendingTopics, additionDocs] = await Promise.all([
      Topic.find({ status: "published", _id: { $ne: doc._id } })
        .sort({ publishedAt: -1 })
        .limit(4)
        .lean(),
      fetchTrendingTopics(10),
      TopicAddition.find({ topicId: doc._id }).select("sectionId authorUsername").lean(),
    ]);

    const getAvatar = await hydrateAvatarsByUsername([
      doc.authorUsername,
      ...relatedDocs.map((r) => r.authorUsername),
    ]);

    const topic = serializeTopicSummary(doc, getAvatar);
    topic.additionsCount = additionDocs.length;
    topic.contributionsCount = additionDocs.length;

    const viewerLikeKey = getViewerLikeKey(req, res, { createGuest: false });
    const sectionLikesMap = getSectionLikesPlainMap(doc);
    const additionsBySection = {};
    for (const a of additionDocs) {
      additionsBySection[a.sectionId] = (additionsBySection[a.sectionId] || 0) + 1;
    }

    const mergedSections = buildMergedSections(topic.blocks || []).map((sec) => {
      const likeEntry = sectionLikesMap[sec.sectionId] || { count: 0, likedBy: [] };
      const likedBy = Array.isArray(likeEntry.likedBy) ? likeEntry.likedBy : [];
      return {
        ...sec,
        likesCount: Number(likedBy.length || likeEntry.count || 0),
        isLiked: Boolean(viewerLikeKey) && likedBy.includes(viewerLikeKey),
        additionsCount: Number(additionsBySection[sec.sectionId] || 0),
      };
    });

    const baseUrl = getAppBaseUrl(req);
    const canonicalUrl = `${baseUrl}${topicUrlFor(topic)}`;
    const ogImage = topic.coverImage
      ? /^https?:\/\//i.test(topic.coverImage)
        ? topic.coverImage
        : `${baseUrl}${topic.coverImage}`
      : `${baseUrl}/Assets/branding/android-chrome-512x512.png`;

    const wordsCount = (topic.blocks || [])
      .map((b) => `${b.content || ""} ${b.caption || ""}`)
      .join(" ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    const metaTitle = `${topic.title} — @${topic.authorUsername} | MMUN Topics`.slice(0, 68);
    const metaDescription = String(topic.summary || "").replace(/\s+/g, " ").trim().slice(0, 158);
    const publishedIso = topic.publishedAt
      ? new Date(topic.publishedAt).toISOString()
      : new Date(topic.createdAt || Date.now()).toISOString();
    const modifiedIso = new Date(topic.updatedAt || topic.publishedAt || Date.now()).toISOString();

    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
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
            logo: {
              "@type": "ImageObject",
              url: `${baseUrl}/Assets/branding/android-chrome-512x512.png`,
            },
          },
          datePublished: publishedIso,
          dateModified: modifiedIso,
          wordCount: wordsCount,
          timeRequired: `PT${Math.max(1, topic.readingMinutes)}M`,
          articleSection: (topic.tags && topic.tags[0]) || "Campus Life",
          mainEntityOfPage: {
            "@type": "WebPage",
            "@id": canonicalUrl,
          },
          keywords:
            Array.isArray(topic.tags) && topic.tags.length
              ? topic.tags.join(", ")
              : "campus, students, discussion",
          commentCount: topic.additionsCount,
        },
        {
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "MMUN", item: baseUrl || "/" },
            { "@type": "ListItem", position: 2, name: "Topics", item: `${baseUrl}${TOPIC_BASE_PATH}` },
            { "@type": "ListItem", position: 3, name: topic.title, item: canonicalUrl },
          ],
        },
      ],
    };

    return res.render("topicDetail", {
      topic,
      sections: mergedSections,
      relatedTopics: relatedDocs.map((r) => serializeTopicSummary(r, getAvatar)),
      trendingTopics,
      viewerUsername,
      isOwner,
      defaultAvatar: DEFAULT_AVATAR,
      isLiked:
        Boolean(viewerUsername) &&
        (topic.likedBy || []).some((u) => String(u).toLowerCase() === viewerUsername.toLowerCase()),
      seo: {
        title: metaTitle,
        description: metaDescription,
        canonicalUrl,
        ogImage,
        publishedIso,
        modifiedIso,
        jsonLd: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      },
    });
  } catch (err) {
    console.error("[topicsController] renderTopicPublicPage error:", err);
    return res.status(500).send("Could not load topic.");
  }
}

async function fetchTrendingTopics(limit = 10) {
  const docs = await Topic.find({ status: "published" })
    .select("_id title slug authorUsername viewsCount likesCount additionsCount contributions tags publishedAt coverImage")
    .sort({ publishedAt: -1, updatedAt: -1 })
    .limit(60)
    .lean();

  const ranked = docs
    .map((d) => {
      const contribs = Number(
        d.additionsCount !== undefined
          ? d.additionsCount
          : Array.isArray(d.contributions)
            ? d.contributions.length
            : 0,
      );
      const views = Number(d.viewsCount || 0);
      const likes = Number(d.likesCount || 0);
      const ageDays = Math.max(
        0,
        (Date.now() - new Date(d.publishedAt || d.updatedAt || Date.now()).getTime()) / 86400000,
      );
      const recencyBoost = Math.max(0, 14 - ageDays) * 1.4;
      const score = views + likes * 4 + contribs * 5 + recencyBoost;
      return {
        _id: String(d._id),
        title: d.title,
        slug: d.slug || "campus-topic",
        url: topicUrlFor(d),
        authorUsername: d.authorUsername,
        viewsCount: views,
        likesCount: likes,
        contributionsCount: contribs,
        hasCover: Boolean(d.coverImage),
        score,
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(20, Number(limit) || 10)));

  return ranked;
}

export async function getTrendingTopicsApi(req, res) {
  try {
    const trending = await fetchTrendingTopics(Number(req.query.limit) || 12);
    return res.json({ success: true, trending });
  } catch (err) {
    console.error("[topicsController] getTrendingTopicsApi error:", err);
    return res.status(500).json({ success: false, trending: [] });
  }
}

export async function renderTopicsDirectory(req, res) {
  try {
    const query = sanitizePlain(req.query.q || "", 80);
    const activeTag = sanitizePlain(req.query.tag || "", 32).replace(/^#+/, "");
    const sortParam = String(req.query.sort || "latest").toLowerCase();
    const filter = { status: "published" };
    if (query) {
      const rx = new RegExp(escapeRegex(query), "i");
      filter.$or = [{ title: rx }, { summary: rx }, { authorUsername: rx }, { tags: rx }];
    }
    if (activeTag) {
      filter.tags = new RegExp(`^${escapeRegex(activeTag)}$`, "i");
    }

    const [docs, trendingTopics] = await Promise.all([
      Topic.find(filter).sort({ publishedAt: -1, updatedAt: -1 }).limit(60).lean(),
      fetchTrendingTopics(12),
    ]);

    const getAvatar = await hydrateAvatarsByUsername(docs.map((d) => d.authorUsername));
    let topics = docs.map((d) => serializeTopicSummary(d, getAvatar));
    if (sortParam === "trending") {
      topics.sort(
        (a, b) =>
          b.viewsCount + b.likesCount * 4 + b.additionsCount * 5 -
          (a.viewsCount + a.likesCount * 4 + a.additionsCount * 5),
      );
    } else if (sortParam === "discussed") {
      topics.sort((a, b) => b.additionsCount - a.additionsCount || b.viewsCount - a.viewsCount);
    }

    const tagCounts = new Map();
    for (const t of topics) {
      for (const tg of t.tags || []) {
        const key = String(tg || "").trim();
        if (key) tagCounts.set(key, (tagCounts.get(key) || 0) + 1);
      }
    }
    const popularTags = [...tagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12)
      .map(([tag]) => tag);

    const baseUrl = getAppBaseUrl(req);
    const canonicalUrl = `${baseUrl}${TOPIC_BASE_PATH}`;
    const jsonLd = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          name: "MMUN Topics",
          url: canonicalUrl,
          potentialAction: {
            "@type": "SearchAction",
            target: `${canonicalUrl}?q={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        },
        {
          "@type": "CollectionPage",
          name: "Campus Topics & Student Blogs | MMUN",
          description:
            "Read magazine-style discussions, perspectives, and campus voices written by students across universities on MMUN Topics.",
          url: canonicalUrl,
          mainEntity: {
            "@type": "ItemList",
            itemListElement: topics.slice(0, 20).map((t, idx) => ({
              "@type": "ListItem",
              position: idx + 1,
              url: `${baseUrl}${t.url}`,
              name: t.title,
            })),
          },
        },
      ],
    };

    return res.render("browseTopics", {
      topics,
      trendingTopics,
      popularTags,
      activeTag,
      activeSort: ["trending", "discussed", "latest"].includes(sortParam) ? sortParam : "latest",
      query,
      viewerUsername: String(req.user?.username || "").trim(),
      defaultAvatar: DEFAULT_AVATAR,
      seo: {
        title: "Browse Topics — Campus Stories & Discussions | MMUN",
        description:
          "Read magazine-style discussions, perspectives, and campus voices written by students across universities on MMUN Topics.",
        canonicalUrl,
        ogImage: `${baseUrl}/Assets/branding/android-chrome-512x512.png`,
        jsonLd: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
      },
    });
  } catch (err) {
    console.error("[topicsController] renderTopicsDirectory error:", err);
    return res.status(500).send("Could not load topics directory.");
  }
}

export function serveRobotsTxt(req, res) {
  const baseUrl = getAppBaseUrl(req);
  const lines = [
    "User-agent: *",
    `Allow: ${TOPIC_BASE_PATH}`,
    "Allow: /about",
    "Allow: /sitemap.xml",
    "Allow: /sitemap-topics.xml",
    `Allow: ${TOPIC_BASE_PATH}/feed.xml`,
    "Disallow: /api/",
    "Disallow: /chats",
    "Disallow: /admin",
    "",
    `Sitemap: ${baseUrl}/sitemap.xml`,
  ];
  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  return res.send(lines.join("\n"));
}

export async function serveMasterSitemap(req, res) {
  try {
    const baseUrl = getAppBaseUrl(req);
    const nowIso = new Date().toISOString();
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <sitemap>
    <loc>${escapeXml(`${baseUrl}/sitemap-topics.xml`)}</loc>
    <lastmod>${escapeXml(nowIso)}</lastmod>
  </sitemap>
</sitemapindex>`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    return res.send(xml);
  } catch (err) {
    console.error("[topicsController] serveMasterSitemap error:", err);
    return res.status(500).send("Could not generate sitemap index.");
  }
}

export async function serveTopicsSitemap(req, res) {
  try {
    const baseUrl = getAppBaseUrl(req);
    const docs = await Topic.find({ status: "published" })
      .select("_id slug updatedAt publishedAt")
      .sort({ publishedAt: -1 })
      .limit(5000)
      .lean();

    const urls = [
      `  <url>\n    <loc>${escapeXml(`${baseUrl}${TOPIC_BASE_PATH}`)}</loc>\n    <changefreq>daily</changefreq>\n    <priority>0.95</priority>\n  </url>`,
      `  <url>\n    <loc>${escapeXml(`${baseUrl}/about`)}</loc>\n    <changefreq>monthly</changefreq>\n    <priority>0.6</priority>\n  </url>`,
      ...docs.map((d) => {
        const loc = `${baseUrl}${topicUrlFor(d)}`;
        const lastmod = new Date(d.updatedAt || d.publishedAt || Date.now()).toISOString();
        return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>0.85</priority>\n  </url>`;
      }),
    ];

    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>`;
    res.setHeader("Content-Type", "application/xml; charset=utf-8");
    return res.send(xml);
  } catch (err) {
    console.error("[topicsController] serveTopicsSitemap error:", err);
    return res.status(500).send("Could not generate sitemap.");
  }
}

export async function serveTopicsRssFeed(req, res) {
  try {
    const baseUrl = getAppBaseUrl(req);
    const docs = await Topic.find({ status: "published" })
      .select("_id title slug summary authorUsername tags publishedAt updatedAt")
      .sort({ publishedAt: -1 })
      .limit(40)
      .lean();

    const items = docs
      .map((d) => {
        const link = `${baseUrl}${topicUrlFor(d)}`;
        const pubDate = new Date(d.publishedAt || d.updatedAt || Date.now()).toUTCString();
        const cats = (d.tags || [])
          .map((t) => `      <category>${escapeXml(t)}</category>`)
          .join("\n");
        return `    <item>
      <title>${escapeXml(d.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <description>${escapeXml(d.summary || d.title)}</description>
      <author>${escapeXml(`@${d.authorUsername}`)}</author>
      <pubDate>${escapeXml(pubDate)}</pubDate>
${cats}
    </item>`;
      })
      .join("\n");

    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>MMUN Topics — Campus Blogs &amp; Discussions</title>
    <link>${escapeXml(`${baseUrl}${TOPIC_BASE_PATH}`)}</link>
    <atom:link href="${escapeXml(`${baseUrl}${TOPIC_BASE_PATH}/feed.xml`)}" rel="self" type="application/rss+xml" />
    <description>Latest magazine-style campus topics and student voices on MMUN.</description>
    <language>en</language>
${items}
  </channel>
</rss>`;

    res.setHeader("Content-Type", "application/rss+xml; charset=utf-8");
    return res.send(rss);
  } catch (err) {
    console.error("[topicsController] serveTopicsRssFeed error:", err);
    return res.status(500).send("Could not generate RSS feed.");
  }
}
