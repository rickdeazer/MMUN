import fs from "fs";
import mongoose from "mongoose";
import axios from "axios";
import { StudyFile, StudyFileComment, userModel } from "../../models/models.js";
import { imagekit } from "../../multer.js";
import { deleteFromR2, isR2Configured, isR2PublicUrl, uploadToR2 } from "../r2Storage.js";
import { resolveRequestOrigin } from "../shareController.js";
import {
  dispatchNotic,
  notifyStudyFileComment,
  notifyStudyFileThanked,
  notifyStudyFileUploaded,
} from "../noticspagecontroller.js";
import {
  ALLOWED_EXTENSIONS_ACCEPT,
  ALLOWED_EXTENSIONS_LABEL,
  ALLOWED_FILE_TYPES,
  buildContentDisposition,
  buildReadableSlug,
  buildSafeDownloadName,
  buildViewerContext,
  buildVisibilityFilter,
  canUserAccessFile,
  canUserManageFile,
  cleanPlainText,
  escapeRegex,
  formatFileRecord,
  formatUploadedDate,
  formatYearDisplay,
  getSourceMeta,
  isImageKitConfigured,
  isValidImageKitUrl,
  MAX_STUDY_FILE_LABEL,
  normalizeCourse,
  resolveResourceType,
  resolveSourceType,
  safeUnlink,
  slugifySegment,
  STUDY_RESOURCE_TYPES,
  validateUploadedStudyFile,
} from "./fileHelpers.js";

async function loadViewer(req) {
  const username = String(req.user?.username || "").trim();
  if (!username) return null;
  const userDoc = await userModel
    .findOne(
      { username },
      { username: 1, profileLink: 1, course: 1, year: 1, Role: 1, Institution: 1 },
    )
    .lean();
  return buildViewerContext(userDoc, username);
}

async function loadAvatarMap(usernames = []) {
  const unique = [...new Set(usernames.filter((u) => typeof u === "string" && u.trim()))];
  const map = new Map();
  if (!unique.length) return map;
  const docs = await userModel
    .find({ username: { $in: unique } }, { username: 1, profileLink: 1 })
    .lean();
  for (const d of docs) {
    if (d.username && d.profileLink) {
      map.set(d.username, d.profileLink);
    }
  }
  return map;
}

function parseTagsInput(raw) {
  if (Array.isArray(raw)) {
    raw = raw.join(",");
  }
  if (typeof raw !== "string") return [];
  const seen = new Set();
  const tags = [];
  for (const part of raw.split(/[,#]/)) {
    const cleaned = cleanPlainText(part, 28).toLowerCase();
    if (cleaned && !seen.has(cleaned)) {
      seen.add(cleaned);
      tags.push(cleaned);
      if (tags.length >= 6) break;
    }
  }
  return tags;
}

async function loadAvailableCourses(baseScope, viewerCourse) {
  const scope = baseScope && Object.keys(baseScope).length > 0 ? baseScope : {};
  const raw = await StudyFile.distinct("course", scope);
  const seen = new Map();
  const addCourse = (val) => {
    const label = cleanPlainText(String(val || ""), 90);
    if (!label) return;
    const norm = normalizeCourse(label);
    if (!norm || seen.has(norm)) return;
    seen.set(norm, label);
  };
  if (viewerCourse) addCourse(viewerCourse);
  for (const item of raw) addCourse(item);

  const viewerNorm = viewerCourse ? normalizeCourse(viewerCourse) : "";
  return [...seen.entries()]
    .sort((a, b) => {
      if (viewerNorm && a[0] === viewerNorm) return -1;
      if (viewerNorm && b[0] === viewerNorm) return 1;
      return a[1].localeCompare(b[1], undefined, { sensitivity: "base" });
    })
    .map(([, label]) => label);
}

function buildTimeRangeClause(timeKey) {
  if (!timeKey || timeKey === "all") return null;
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (timeKey === "today") {
    return { createdAt: { $gte: startOfToday } };
  }
  if (timeKey === "yesterday") {
    const startOfYesterday = new Date(startOfToday);
    startOfYesterday.setDate(startOfYesterday.getDate() - 1);
    return { createdAt: { $gte: startOfYesterday, $lt: startOfToday } };
  }
  if (timeKey === "week") {
    const startOfWeek = new Date(startOfToday);
    startOfWeek.setDate(startOfWeek.getDate() - 6);
    return { createdAt: { $gte: startOfWeek } };
  }
  if (timeKey === "month") {
    const startOfMonth = new Date(startOfToday);
    startOfMonth.setDate(startOfMonth.getDate() - 29);
    return { createdAt: { $gte: startOfMonth } };
  }
  if (timeKey === "half_year") {
    const startOfHalf = new Date(startOfToday);
    startOfHalf.setDate(startOfHalf.getDate() - 180);
    return { createdAt: { $gte: startOfHalf } };
  }
  if (timeKey === "older") {
    const startOfHalf = new Date(startOfToday);
    startOfHalf.setDate(startOfHalf.getDate() - 180);
    return { createdAt: { $lt: startOfHalf } };
  }
  return null;
}

/**
 * GET /files, GET /files/:id, GET /files/:id/:slug
 */
export async function renderFilesPage(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.redirect("/login");
    }

    const rawParamId = String(req.params.id || req.query.file || "").trim();
    const focusFileId = mongoose.isValidObjectId(rawParamId) ? rawParamId : "";

    const rawTab = String(req.query.tab || "all").trim().toLowerCase();
    const validTabs = new Set(["all", "my_class", "lecturers", "saved", "mine"]);
    const initialTab = validTabs.has(rawTab) ? rawTab : "all";

    let pageTitle = "Files & Notes · MMUN";
    if (focusFileId) {
      const focused = await StudyFile.findById(focusFileId, {
        title: 1,
        slug: 1,
        visibility: 1,
        owner: 1,
        courseNormalized: 1,
        yearNormalized: 1,
      }).lean();
      if (focused && canUserAccessFile(focused, viewer)) {
        pageTitle = `${focused.title} · MMUN Files`;
        if (focused.slug && req.params.id && req.params.slug !== focused.slug) {
          return res.redirect(302, `/files/${focusFileId}/${encodeURIComponent(focused.slug)}`);
        }
      }
    }

    const autoSourceLabel = getSourceMeta(resolveSourceType(viewer.role)).label;
    const autoIdentityLabel = [viewer.course, viewer.yearDisplay, autoSourceLabel]
      .filter(Boolean)
      .join(" · ");
    const availableCourses = await loadAvailableCourses(buildVisibilityFilter(viewer), viewer.course);

    return res.render("files", {
      pageTitle,
      user: {
        username: viewer.username,
        profileLink: viewer.profileLink,
        course: viewer.course,
        year: viewer.year,
        yearDisplay: viewer.yearDisplay,
        Role: viewer.role,
        Institution: viewer.institution,
      },
      autoIdentityLabel,
      autoSourceLabel,
      availableCourses,
      hasCourse: Boolean(viewer.courseNormalized),
      hasYear: Boolean(viewer.yearNormalized),
      focusFileId,
      initialTab,
      allowedAccept: ALLOWED_EXTENSIONS_ACCEPT,
      allowedLabel: ALLOWED_EXTENSIONS_LABEL,
      maxSizeLabel: MAX_STUDY_FILE_LABEL,
      resourceTypes: STUDY_RESOURCE_TYPES,
    });
  } catch (err) {
    console.error("[filesController] renderFilesPage error:", err);
    return res.status(500).render("MMUNerror", {
      body: {
        message: "Could not load the Files page right now. Please try again.",
        redirecting: "home",
        errorCode: "500",
        takeBack: "home",
      },
    });
  }
}

/**
 * GET /api/files
 * Scoped list with search, tabs, source filter, category filter, and sorting.
 */
export async function listFiles(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }

    const tab = String(req.query.tab || "all").trim().toLowerCase();
    const category = String(req.query.type || "all").trim().toLowerCase();
    const source = String(req.query.source || "all").trim().toLowerCase();
    const time = String(req.query.time || "all").trim().toLowerCase();
    const courseFilter = cleanPlainText(typeof req.query.course === "string" ? req.query.course : "", 90);
    const sort = String(req.query.sort || "newest").trim().toLowerCase();
    const q = cleanPlainText(typeof req.query.q === "string" ? req.query.q : "", 120);
    const page = Math.max(1, Math.min(200, Number.parseInt(String(req.query.page || "1"), 10) || 1));
    const limit = Math.max(1, Math.min(48, Number.parseInt(String(req.query.limit || "24"), 10) || 24));
    const skip = (page - 1) * limit;

    const baseScope = buildVisibilityFilter(viewer);
    const andClauses = [];
    if (Object.keys(baseScope).length > 0) {
      andClauses.push(baseScope);
    }

    if (tab === "my_class") {
      if (viewer.courseNormalized && viewer.yearNormalized) {
        andClauses.push({
          visibility: "course_year",
          courseNormalized: viewer.courseNormalized,
          yearNormalized: viewer.yearNormalized,
        });
      } else if (viewer.courseNormalized) {
        andClauses.push({
          courseNormalized: viewer.courseNormalized,
        });
      } else {
        return res.json({
          success: true,
          files: [],
          total: 0,
          page,
          hasMore: false,
          counts: null,
          needsProfileCourse: true,
        });
      }
    } else if (tab === "lecturers") {
      andClauses.push({ sourceType: { $in: ["lecturer", "official"] } });
    } else if (tab === "saved") {
      andClauses.push({ savedBy: viewer.username });
    } else if (tab === "mine") {
      andClauses.push({ owner: viewer.username });
    }

    const validCategories = new Set(["pdf", "doc", "ppt", "sheet", "text", "other"]);
    if (validCategories.has(category)) {
      andClauses.push({ fileCategory: category });
    }

    const validSources = new Set(["lecturer", "official", "class_rep", "student"]);
    if (validSources.has(source)) {
      andClauses.push({ sourceType: source });
    }

    const timeClause = buildTimeRangeClause(time);
    if (timeClause) {
      andClauses.push(timeClause);
    }

    if (courseFilter && courseFilter.toLowerCase() !== "all") {
      const normalizedCourseFilter = normalizeCourse(courseFilter);
      if (normalizedCourseFilter) {
        andClauses.push({ courseNormalized: normalizedCourseFilter });
      }
    }

    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean).slice(0, 5);
      for (const token of tokens) {
        const rx = new RegExp(escapeRegex(token), "i");
        andClauses.push({
          $or: [
            { title: rx },
            { unitCode: rx },
            { description: rx },
            { originalFileName: rx },
            { owner: rx },
            { course: rx },
            { fileTypeLabel: rx },
            { tags: rx },
          ],
        });
      }
    }

    const query = andClauses.length === 0 ? {} : andClauses.length === 1 ? andClauses[0] : { $and: andClauses };

    let sortSpec = { createdAt: -1 };
    if (sort === "downloads") sortSpec = { downloadsCount: -1, createdAt: -1 };
    else if (sort === "oldest") sortSpec = { createdAt: 1 };
    else if (sort === "name") sortSpec = { title: 1, createdAt: -1 };
    else if (sort === "size") sortSpec = { sizeBytes: -1, createdAt: -1 };

    const [docs, total, allCount, classCount, lecturerCount, savedCount, mineCount, availableCourses] = await Promise.all([
      StudyFile.find(query).sort(sortSpec).skip(skip).limit(limit).lean(),
      StudyFile.countDocuments(query),
      StudyFile.countDocuments(baseScope),
      viewer.courseNormalized
        ? StudyFile.countDocuments({
            $and: [
              ...(Object.keys(baseScope).length ? [baseScope] : []),
              viewer.yearNormalized
                ? {
                    visibility: "course_year",
                    courseNormalized: viewer.courseNormalized,
                    yearNormalized: viewer.yearNormalized,
                  }
                : { courseNormalized: viewer.courseNormalized },
            ],
          })
        : Promise.resolve(0),
      StudyFile.countDocuments({
        $and: [
          ...(Object.keys(baseScope).length ? [baseScope] : []),
          { sourceType: { $in: ["lecturer", "official"] } },
        ],
      }),
      StudyFile.countDocuments({
        $and: [...(Object.keys(baseScope).length ? [baseScope] : []), { savedBy: viewer.username }],
      }),
      StudyFile.countDocuments({ owner: viewer.username }),
      loadAvailableCourses(baseScope, viewer.course),
    ]);

    const avatarMap = await loadAvatarMap(docs.map((d) => d.owner));
    const origin = resolveRequestOrigin(req);
    const files = docs.map((doc) => formatFileRecord(doc, viewer, avatarMap, origin));

    return res.json({
      success: true,
      files,
      total,
      page,
      limit,
      hasMore: skip + files.length < total,
      availableCourses,
      counts: {
        all: allCount,
        my_class: classCount,
        lecturers: lecturerCount,
        saved: savedCount,
        mine: mineCount,
      },
      viewer: {
        username: viewer.username,
        course: viewer.course,
        year: viewer.year,
        yearDisplay: viewer.yearDisplay,
        role: viewer.role,
      },
    });
  } catch (err) {
    console.error("[filesController] listFiles error:", err);
    return res.status(500).json({ success: false, error: "Could not load notes right now." });
  }
}

/**
 * GET /api/files/suggest?q=...
 * Returns scoped auto-predictions strictly honoring course/year visibility.
 */
export async function suggestFiles(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, suggestions: [] });
    }

    const q = cleanPlainText(typeof req.query.q === "string" ? req.query.q : "", 80);
    const baseScope = buildVisibilityFilter(viewer);
    const andClauses = [];
    if (Object.keys(baseScope).length > 0) {
      andClauses.push(baseScope);
    }

    if (q) {
      const rx = new RegExp(escapeRegex(q), "i");
      andClauses.push({
        $or: [
          { title: rx },
          { unitCode: rx },
          { originalFileName: rx },
          { owner: rx },
          { tags: rx },
          { course: rx },
          { fileTypeLabel: rx },
        ],
      });
    }

    const query = andClauses.length === 0 ? {} : andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
    const docs = await StudyFile.find(query, {
      title: 1,
      slug: 1,
      unitCode: 1,
      fileTypeLabel: 1,
      sourceType: 1,
      owner: 1,
      course: 1,
      year: 1,
      tags: 1,
      downloadsCount: 1,
    })
      .sort(q ? { downloadsCount: -1, createdAt: -1 } : { createdAt: -1 })
      .limit(12)
      .lean();

    const suggestions = [];
    const seenKeys = new Set();
    const qLower = q.toLowerCase();

    // Unit-code shortcuts first when matching
    for (const d of docs) {
      if (d.unitCode && (!qLower || d.unitCode.toLowerCase().includes(qLower))) {
        const key = `unit:${d.unitCode.toLowerCase()}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          suggestions.push({
            kind: "unit",
            value: d.unitCode,
            label: d.unitCode,
            meta: d.course ? `Unit · ${d.course}` : "Unit code",
          });
        }
      }
      if (suggestions.length >= 3) break;
    }

    // Matching files directly jumpable
    for (const d of docs) {
      const key = `file:${String(d._id)}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      const sourceText =
        d.sourceType === "lecturer"
          ? "Lecturer"
          : d.sourceType === "official"
            ? "Official"
            : d.sourceType === "class_rep"
              ? "Class Rep"
              : "Student";
      suggestions.push({
        kind: "file",
        id: String(d._id),
        value: d.title,
        label: d.title,
        meta: [d.unitCode, d.fileTypeLabel, sourceText, `@${d.owner}`].filter(Boolean).join(" · "),
      });
      if (suggestions.length >= 8) break;
    }

    // Matching owner prediction if room remains
    if (qLower && suggestions.length < 8) {
      for (const d of docs) {
        if (d.owner && d.owner.toLowerCase().includes(qLower)) {
          const key = `owner:${d.owner.toLowerCase()}`;
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            suggestions.push({
              kind: "owner",
              value: d.owner,
              label: `@${d.owner}`,
              meta: "Uploader",
            });
          }
        }
        if (suggestions.length >= 8) break;
      }
    }

    return res.json({ success: true, suggestions });
  } catch (err) {
    console.error("[filesController] suggestFiles error:", err);
    return res.status(500).json({ success: false, suggestions: [] });
  }
}

/**
 * GET /api/files/:id
 */
export async function getFileDetail(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }
    const doc = await StudyFile.findById(id).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "That file could not be found." });
    }
    if (!canUserAccessFile(doc, viewer)) {
      return res.status(403).json({
        success: false,
        error: "These notes are restricted to a specific course or year of study.",
      });
    }
    const avatarMap = await loadAvatarMap([doc.owner]);
    const origin = resolveRequestOrigin(req);
    return res.json({
      success: true,
      file: formatFileRecord(doc, viewer, avatarMap, origin),
    });
  } catch (err) {
    console.error("[filesController] getFileDetail error:", err);
    return res.status(500).json({ success: false, error: "Could not open file details." });
  }
}

/**
 * POST /api/files
 * Streams validated document asynchronously to ImageKit and stores readable slug URL.
 */
export async function uploadStudyFile(req, res) {
  const tempPath = req.file?.path || "";
  let readStream = null;

  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in to upload files." });
    }

    if (!isImageKitConfigured()) {
      return res.status(503).json({
        success: false,
        error: "File storage is not configured on the server yet.",
      });
    }

    const validation = await validateUploadedStudyFile(req.file);
    if (!validation.ok) {
      return res.status(validation.status || 400).json({
        success: false,
        error: validation.error,
      });
    }

    const body = req.body || {};
    const defaultTitle = validation.originalFileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_-]+/g, " ")
      .trim();
    const title = cleanPlainText(body.title || defaultTitle, 140);
    if (!title) {
      return res.status(400).json({ success: false, error: "Please enter a title for these notes." });
    }

    const description = cleanPlainText(body.description || "", 1200);
    const unitCode = cleanPlainText(body.unitCode || "", 32).toUpperCase();
    const resourceType = resolveResourceType(body.resourceType, "class_notes");
    const tags = parseTagsInput(body.tags || "");

    const rawVisibility = String(body.visibility || "course_year").trim().toLowerCase();
    const visibility = ["course_year", "course", "public"].includes(rawVisibility)
      ? rawVisibility
      : "course_year";

    // Intelligently derived strictly from the signed-in user's database profile
    const course = viewer.course;
    const year = viewer.yearDisplay || viewer.year;
    const courseNormalized = viewer.courseNormalized;
    const yearNormalized = viewer.yearNormalized;

    if (!courseNormalized) {
      return res.status(400).json({
        success: false,
        error: "Your profile does not have a course saved yet. Update your profile first to share course notes.",
      });
    }
    if (visibility === "course_year" && !yearNormalized) {
      return res.status(400).json({
        success: false,
        error: "Your profile does not have your year of study saved yet. Update your profile or share with your entire course.",
      });
    }

    const sourceType = resolveSourceType(viewer.role);
    const slug = buildReadableSlug(title, validation.extension, unitCode);
    const safeFileName = buildSafeDownloadName(title, validation.extension, validation.originalFileName);

    const courseFolder = slugifySegment(course || "campus-wide", 40) || "campus-wide";
    const yearFolder = yearNormalized ? `year-${slugifySegment(yearNormalized, 12)}` : "all-years";
    const folder = `/mmun-files/${courseFolder}/${yearFolder}`;

    readStream = fs.createReadStream(tempPath);
    const ikResponse = isR2Configured()
      ? await uploadToR2({
          file: readStream,
          fileName: safeFileName,
          folder,
          useUniqueFileName: true,
          contentType: validation.spec.mime,
        })
      : await imagekit.upload({
          file: readStream,
          fileName: safeFileName,
          folder,
          useUniqueFileName: true,
        });

    if (!ikResponse || !ikResponse.url) {
      throw new Error("Cloud storage did not return a valid file URL.");
    }

    const createdDoc = await StudyFile.create({
      title,
      slug,
      description,
      unitCode,
      tags,
      originalFileName: validation.originalFileName,
      safeFileName,
      extension: validation.extension,
      fileCategory: validation.spec.category,
      fileTypeLabel: validation.spec.label,
      resourceType,
      mimeType: validation.spec.mime,
      sizeBytes: validation.sizeBytes,
      fileUrl: ikResponse.url,
      imagekitFileId: String(ikResponse.fileId || ""),
      owner: viewer.username,
      ownerAvatar: viewer.profileLink,
      ownerRole: viewer.role,
      sourceType,
      visibility,
      course,
      courseNormalized,
      year: formatYearDisplay(year) || year,
      yearNormalized,
      institution: viewer.institution,
    });

    const createdObj = createdDoc.toObject();
    const origin = resolveRequestOrigin(req);
    const formatted = formatFileRecord(createdObj, viewer, new Map([[viewer.username, viewer.profileLink]]), origin);

    setImmediate(() => {
      notifyStudyFileUploaded(createdObj).catch((notifyErr) => {
        console.warn("[filesController] notifyStudyFileUploaded error:", notifyErr.message);
      });
    });

    return res.status(201).json({
      success: true,
      file: formatted,
      fileUrl: ikResponse.url,
      readableUrl: formatted.readableUrl,
      downloadUrl: formatted.downloadUrl,
    });
  } catch (err) {
    console.error("[filesController] uploadStudyFile error:", err);
    return res.status(500).json({
      success: false,
      error: "Failed to upload file. Please try again in a moment.",
    });
  } finally {
    if (readStream) {
      readStream.destroy();
    }
    await safeUnlink(tempPath);
  }
}

/**
 * GET /files/:id/:slug/download, GET /files/:id/download, GET /api/files/:id/download
 * Streams from ImageKit with strict visibility enforcement, host allowlist validation,
 * and Android WebView-friendly attachment headers.
 */
export async function downloadStudyFile(req, res) {
  const controller = new AbortController();
  let upstreamStream = null;

  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).send("Please log in to download this file.");
    }

    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).send("Invalid file link.");
    }

    const doc = await StudyFile.findById(id).lean();
    if (!doc) {
      return res.status(404).send("File not found.");
    }

    if (!canUserAccessFile(doc, viewer)) {
      return res.status(403).send("You do not have permission to access these notes.");
    }

    if (!isValidImageKitUrl(doc.fileUrl)) {
      return res.status(502).send("Invalid stored file destination.");
    }

    const spec = ALLOWED_FILE_TYPES[String(doc.extension || "").toLowerCase()] || null;
    const wantsInline = String(req.query.inline || "") === "1" && Boolean(spec?.previewable);
    const downloadName = doc.safeFileName || buildSafeDownloadName(doc.title, doc.extension, doc.originalFileName);

    res.on("close", () => {
      if (!res.writableEnded) {
        controller.abort();
        if (upstreamStream && typeof upstreamStream.destroy === "function") {
          upstreamStream.destroy();
        }
      }
    });

    const upstream = await axios({
      url: doc.fileUrl,
      method: "GET",
      responseType: "stream",
      timeout: 45000,
      maxRedirects: 2,
      signal: controller.signal,
    });

    upstreamStream = upstream.data;

    const safeContentType = wantsInline
      ? spec.mime
      : spec?.mime || "application/octet-stream";

    res.setHeader("Content-Type", safeContentType);
    res.setHeader("Content-Disposition", buildContentDisposition(downloadName, wantsInline));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    if (wantsInline) {
      res.setHeader("X-Frame-Options", "SAMEORIGIN");
      if (spec.category === "text" || doc.extension === "csv") {
        res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      }
    }
    const contentLength = upstream.headers?.["content-length"] || (doc.sizeBytes ? String(doc.sizeBytes) : "");
    if (contentLength) {
      res.setHeader("Content-Length", contentLength);
    }

    if (!wantsInline) {
      StudyFile.updateOne({ _id: doc._id }, { $inc: { downloadsCount: 1 } }).catch((incErr) => {
        console.error("[filesController] download counter error:", incErr?.message || incErr);
      });
    }

    upstreamStream.on("error", (streamErr) => {
      if (controller.signal.aborted) return;
      console.error("[filesController] upstream stream error:", streamErr?.message || streamErr);
      if (!res.headersSent) {
        res.status(502).send("Could not stream file from storage.");
      } else {
        res.destroy(streamErr);
      }
    });

    upstreamStream.pipe(res);
  } catch (err) {
    if (controller.signal.aborted || err?.code === "ERR_CANCELED") {
      return;
    }
    console.error("[filesController] downloadStudyFile error:", err?.message || err);
    if (!res.headersSent) {
      return res.status(502).send("Could not download file right now. Please try again.");
    }
  }
}

/**
 * PATCH /api/files/:id
 */
export async function updateStudyFile(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }

    const doc = await StudyFile.findById(id);
    if (!doc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserManageFile(doc, viewer)) {
      return res.status(403).json({ success: false, error: "You can only edit your own uploads." });
    }

    const body = req.body || {};
    const title = cleanPlainText(body.title !== undefined ? body.title : doc.title, 140);
    if (!title) {
      return res.status(400).json({ success: false, error: "Title cannot be empty." });
    }

    const description = cleanPlainText(
      body.description !== undefined ? body.description : doc.description,
      1200,
    );
    const unitCode = cleanPlainText(
      body.unitCode !== undefined ? body.unitCode : doc.unitCode,
      32,
    ).toUpperCase();
    const resourceType =
      body.resourceType !== undefined
        ? resolveResourceType(body.resourceType, doc.resourceType || "class_notes")
        : resolveResourceType(doc.resourceType, "class_notes");
    const tags = body.tags !== undefined ? parseTagsInput(body.tags) : doc.tags;

    const rawVisibility = String(body.visibility || doc.visibility).trim().toLowerCase();
    const visibility = ["course_year", "course", "public"].includes(rawVisibility)
      ? rawVisibility
      : doc.visibility;

    // Keep course, year, and source anchored to DB records (never user-edited)
    const isSelfOwner = String(doc.owner || "").trim() === viewer.username;
    const effectiveCourseNormalized = isSelfOwner
      ? viewer.courseNormalized || doc.courseNormalized
      : doc.courseNormalized;
    const effectiveYearNormalized = isSelfOwner
      ? viewer.yearNormalized || doc.yearNormalized
      : doc.yearNormalized;

    if (visibility === "course_year" && (!effectiveCourseNormalized || !effectiveYearNormalized)) {
      return res.status(400).json({
        success: false,
        error: "Add your course and year in your profile to limit these notes to your class.",
      });
    }
    if (visibility === "course" && !effectiveCourseNormalized) {
      return res.status(400).json({
        success: false,
        error: "Add your course in your profile to share with your entire course.",
      });
    }

    doc.title = title;
    doc.description = description;
    doc.unitCode = unitCode;
    doc.resourceType = resourceType;
    doc.tags = tags;
    doc.visibility = visibility;
    if (isSelfOwner) {
      if (viewer.courseNormalized) {
        doc.course = viewer.course;
        doc.courseNormalized = viewer.courseNormalized;
      }
      if (viewer.yearNormalized) {
        doc.year = formatYearDisplay(viewer.year) || viewer.year;
        doc.yearNormalized = viewer.yearNormalized;
      }
      doc.sourceType = resolveSourceType(viewer.role);
    }
    doc.slug = buildReadableSlug(title, doc.extension, unitCode);
    doc.safeFileName = buildSafeDownloadName(title, doc.extension, doc.originalFileName);

    await doc.save();

    const avatarMap = await loadAvatarMap([doc.owner]);
    const origin = resolveRequestOrigin(req);
    return res.json({
      success: true,
      file: formatFileRecord(doc.toObject(), viewer, avatarMap, origin),
    });
  } catch (err) {
    console.error("[filesController] updateStudyFile error:", err);
    return res.status(500).json({ success: false, error: "Could not update file details." });
  }
}

/**
 * DELETE /api/files/:id
 */
export async function deleteStudyFile(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }

    const doc = await StudyFile.findById(id).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserManageFile(doc, viewer)) {
      return res.status(403).json({ success: false, error: "You can only delete your own uploads." });
    }

    await Promise.all([
      StudyFile.deleteOne({ _id: doc._id }),
      StudyFileComment.deleteMany({ fileId: doc._id }),
    ]);

    if (isR2Configured() && (isR2PublicUrl(doc.fileUrl) || (doc.imagekitFileId && !/^[a-f0-9]{24}$/i.test(doc.imagekitFileId)))) {
      deleteFromR2(isR2PublicUrl(doc.fileUrl) ? doc.fileUrl : doc.imagekitFileId).catch((r2Err) => {
        console.error("[filesController] R2 cleanup warning:", r2Err?.message || r2Err);
      });
    } else if (doc.imagekitFileId && isImageKitConfigured()) {
      imagekit.deleteFile(doc.imagekitFileId).catch((ikErr) => {
        console.error("[filesController] ImageKit cleanup warning:", ikErr?.message || ikErr);
      });
    }

    return res.json({ success: true, id });
  } catch (err) {
    console.error("[filesController] deleteStudyFile error:", err);
    return res.status(500).json({ success: false, error: "Could not delete file right now." });
  }
}

/**
 * POST / DELETE /api/files/:id/save
 */
export async function toggleSaveFile(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }

    const doc = await StudyFile.findById(id, {
      owner: 1,
      visibility: 1,
      courseNormalized: 1,
      yearNormalized: 1,
      savedBy: 1,
    }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserAccessFile(doc, viewer)) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const alreadySaved = Array.isArray(doc.savedBy) && doc.savedBy.includes(viewer.username);
    const shouldSave = req.method === "DELETE" ? false : !alreadySaved;

    const updated = await StudyFile.findByIdAndUpdate(
      id,
      shouldSave ? { $addToSet: { savedBy: viewer.username } } : { $pull: { savedBy: viewer.username } },
      { new: true, projection: { savedBy: 1 } },
    ).lean();

    const savedBy = Array.isArray(updated?.savedBy) ? updated.savedBy : [];
    return res.json({
      success: true,
      id,
      isSaved: savedBy.includes(viewer.username),
      savesCount: savedBy.length,
    });
  } catch (err) {
    console.error("[filesController] toggleSaveFile error:", err);
    return res.status(500).json({ success: false, error: "Could not update saved state." });
  }
}

/**
 * POST / DELETE /api/files/:id/like
 */
export async function toggleLikeFile(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }

    const doc = await StudyFile.findById(id, {
      title: 1,
      slug: 1,
      owner: 1,
      visibility: 1,
      courseNormalized: 1,
      yearNormalized: 1,
      likedBy: 1,
    }).lean();
    if (!doc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserAccessFile(doc, viewer)) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const alreadyLiked = Array.isArray(doc.likedBy) && doc.likedBy.includes(viewer.username);
    const shouldLike = req.method === "DELETE" ? false : !alreadyLiked;

    const updated = await StudyFile.findByIdAndUpdate(
      id,
      shouldLike ? { $addToSet: { likedBy: viewer.username } } : { $pull: { likedBy: viewer.username } },
      { new: true, projection: { likedBy: 1 } },
    ).lean();

    const likedBy = Array.isArray(updated?.likedBy) ? updated.likedBy : [];
    await StudyFile.updateOne({ _id: id }, { $set: { likesCount: likedBy.length } }).catch(() => {});

    if (shouldLike && !alreadyLiked && doc.owner && doc.owner !== viewer.username) {
      setImmediate(() => {
        notifyStudyFileThanked({
          fileDoc: doc,
          actorUsername: viewer.username,
          actorAvatar: viewer.profileLink,
        }).catch((notifyErr) => {
          console.warn("[filesController] notifyStudyFileThanked error:", notifyErr.message);
        });
      });
    }

    return res.json({
      success: true,
      id,
      isLiked: likedBy.includes(viewer.username),
      likesCount: likedBy.length,
    });
  } catch (err) {
    console.error("[filesController] toggleLikeFile error:", err);
    return res.status(500).json({ success: false, error: "Could not update thanks." });
  }
}

function formatCommentRecord(row, fileDoc, viewer, avatarMap) {
  const likedBy = Array.isArray(row.likedBy) ? row.likedBy : [];
  const sourceType = row.sourceType || "student";
  const viewerSource = resolveSourceType(viewer.role);
  const canPin =
    !row.parentId &&
    (viewer.isPrivileged ||
      fileDoc.owner === viewer.username ||
      viewerSource === "lecturer" ||
      viewerSource === "official");

  return {
    id: String(row._id),
    parentId: row.parentId ? String(row.parentId) : null,
    replyToAuthor: row.replyToAuthor || "",
    author: row.author,
    authorAvatar: avatarMap.get(row.author) || row.authorAvatar || "/Assets/media/defaultProfile.png",
    sourceType,
    sourceLabel: getSourceMeta(sourceType).label,
    isUploader: row.author === fileDoc.owner,
    text: row.text,
    likesCount: typeof row.likesCount === "number" ? row.likesCount : likedBy.length,
    isLiked: likedBy.includes(viewer.username),
    isPinned: Boolean(row.isPinned && !row.parentId),
    isEdited: Boolean(row.isEdited),
    createdAtMs: row.createdAt ? new Date(row.createdAt).getTime() : Date.now(),
    timeLabel: formatUploadedDate(row.createdAt),
    canEdit: viewer.isPrivileged || row.author === viewer.username,
    canDelete:
      viewer.isPrivileged ||
      row.author === viewer.username ||
      fileDoc.owner === viewer.username,
    canPin,
  };
}

/**
 * GET /api/files/:id/comments
 */
export async function listFileComments(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }
    const fileDoc = await StudyFile.findById(id, {
      owner: 1,
      visibility: 1,
      courseNormalized: 1,
      yearNormalized: 1,
    }).lean();
    if (!fileDoc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserAccessFile(fileDoc, viewer)) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const rows = await StudyFileComment.find({ fileId: fileDoc._id })
      .sort({ isPinned: -1, createdAt: 1 })
      .limit(250)
      .lean();
    const avatarMap = await loadAvatarMap(rows.map((r) => r.author));
    const comments = rows.map((row) => formatCommentRecord(row, fileDoc, viewer, avatarMap));

    return res.json({ success: true, comments, count: comments.length });
  } catch (err) {
    console.error("[filesController] listFileComments error:", err);
    return res.status(500).json({ success: false, error: "Could not load comments." });
  }
}

/**
 * POST /api/files/:id/comments
 */
export async function addFileComment(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid file identifier." });
    }
    const text = cleanPlainText(req.body?.text || "", 600);
    if (!text) {
      return res.status(400).json({ success: false, error: "Write a comment first." });
    }

    const fileDoc = await StudyFile.findById(id, {
      title: 1,
      slug: 1,
      owner: 1,
      visibility: 1,
      courseNormalized: 1,
      yearNormalized: 1,
    }).lean();
    if (!fileDoc) {
      return res.status(404).json({ success: false, error: "File not found." });
    }
    if (!canUserAccessFile(fileDoc, viewer)) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    let resolvedParentId = null;
    let replyToAuthor = "";
    const rawParentId = String(req.body?.parentId || "").trim();
    if (rawParentId) {
      if (!mongoose.isValidObjectId(rawParentId)) {
        return res.status(400).json({ success: false, error: "Invalid reply target." });
      }
      const parentDoc = await StudyFileComment.findOne(
        { _id: rawParentId, fileId: fileDoc._id },
        { _id: 1, parentId: 1, author: 1 },
      ).lean();
      if (!parentDoc) {
        return res.status(404).json({ success: false, error: "The comment you are replying to no longer exists." });
      }
      // Keep threads clean at 2 levels while preserving the exact @username replied to
      resolvedParentId = parentDoc.parentId || parentDoc._id;
      replyToAuthor = String(parentDoc.author || "").trim();
    }

    const sourceType = resolveSourceType(viewer.role);
    const created = await StudyFileComment.create({
      fileId: fileDoc._id,
      parentId: resolvedParentId,
      replyToAuthor,
      author: viewer.username,
      authorAvatar: viewer.profileLink,
      sourceType,
      text,
    });

    const commentsCount = await StudyFileComment.countDocuments({ fileId: fileDoc._id });
    await StudyFile.updateOne({ _id: fileDoc._id }, { $set: { commentsCount } }).catch(() => {});

    const formatted = formatCommentRecord(
      created.toObject(),
      fileDoc,
      viewer,
      new Map([[viewer.username, viewer.profileLink]]),
    );
    formatted.timeLabel = "Just now";

    setImmediate(() => {
      notifyStudyFileComment({
        fileDoc,
        commentAuthor: viewer.username,
        commentAuthorAvatar: viewer.profileLink,
        commentText: text,
        isReply: Boolean(resolvedParentId),
        replyToAuthor,
      }).catch((notifyErr) => {
        console.warn("[filesController] notifyStudyFileComment error:", notifyErr.message);
      });
    });

    return res.status(201).json({
      success: true,
      commentsCount,
      comment: formatted,
    });
  } catch (err) {
    console.error("[filesController] addFileComment error:", err);
    return res.status(500).json({ success: false, error: "Could not post comment." });
  }
}

/**
 * PATCH /api/files/:id/comments/:commentId
 */
export async function editFileComment(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }
    const text = cleanPlainText(req.body?.text || "", 600);
    if (!text) {
      return res.status(400).json({ success: false, error: "Comment cannot be empty." });
    }

    const [fileDoc, commentDoc] = await Promise.all([
      StudyFile.findById(id, { owner: 1, visibility: 1, courseNormalized: 1, yearNormalized: 1 }).lean(),
      StudyFileComment.findOne({ _id: commentId, fileId: id }),
    ]);
    if (!fileDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }
    if (!viewer.isPrivileged && commentDoc.author !== viewer.username) {
      return res.status(403).json({ success: false, error: "You can only edit your own comments." });
    }

    commentDoc.text = text;
    commentDoc.isEdited = true;
    commentDoc.editedAt = new Date();
    await commentDoc.save();

    const avatarMap = await loadAvatarMap([commentDoc.author]);
    return res.json({
      success: true,
      comment: formatCommentRecord(commentDoc.toObject(), fileDoc, viewer, avatarMap),
    });
  } catch (err) {
    console.error("[filesController] editFileComment error:", err);
    return res.status(500).json({ success: false, error: "Could not update comment." });
  }
}

/**
 * POST /api/files/:id/comments/:commentId/like
 */
export async function toggleLikeFileComment(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const [fileDoc, commentDoc] = await Promise.all([
      StudyFile.findById(id, { title: 1, slug: 1, owner: 1, visibility: 1, courseNormalized: 1, yearNormalized: 1 }).lean(),
      StudyFileComment.findOne({ _id: commentId, fileId: id }, { _id: 1, author: 1, text: 1, likedBy: 1 }).lean(),
    ]);
    if (!fileDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }
    if (!canUserAccessFile(fileDoc, viewer)) {
      return res.status(403).json({ success: false, error: "Access denied." });
    }

    const alreadyLiked = Array.isArray(commentDoc.likedBy) && commentDoc.likedBy.includes(viewer.username);
    const updated = await StudyFileComment.findByIdAndUpdate(
      commentDoc._id,
      alreadyLiked
        ? { $pull: { likedBy: viewer.username } }
        : { $addToSet: { likedBy: viewer.username } },
      { new: true, projection: { likedBy: 1 } },
    ).lean();

    const likedBy = Array.isArray(updated?.likedBy) ? updated.likedBy : [];
    await StudyFileComment.updateOne({ _id: commentDoc._id }, { $set: { likesCount: likedBy.length } }).catch(() => {});

    if (!alreadyLiked && commentDoc.author && commentDoc.author.toLowerCase() !== viewer.username.toLowerCase()) {
      const targetUrl = fileDoc.slug
        ? `/files/${encodeURIComponent(String(fileDoc._id))}/${encodeURIComponent(fileDoc.slug)}`
        : `/files/${encodeURIComponent(String(fileDoc._id))}`;
      const snippet = String(commentDoc.text || "").replace(/\s+/g, " ").trim().slice(0, 100);
      dispatchNotic({
        recipients: [commentDoc.author],
        group: "social",
        channel: "notics",
        catchyTag: "FILES:",
        kindLabel: "Comment Like",
        actor: viewer.username,
        actorAvatar: viewer.profileLink || "/Assets/media/defaultProfile.png",
        headline: `liked your comment on "${fileDoc.title || "a study file"}"`,
        body: snippet ? `"${snippet}"` : "Open Study Files to view.",
        targetType: "file",
        targetId: String(fileDoc._id),
        targetUrl,
        pushTitle: `Study Files`,
        pushBody: `@${viewer.username} liked your comment on "${fileDoc.title || "a study file"}".`,
        dedupeKey: `file-comment-like:${commentDoc._id}:${viewer.username}`,
      }).catch(() => {});
    }

    return res.json({
      success: true,
      commentId,
      isLiked: likedBy.includes(viewer.username),
      likesCount: likedBy.length,
    });
  } catch (err) {
    console.error("[filesController] toggleLikeFileComment error:", err);
    return res.status(500).json({ success: false, error: "Could not update like." });
  }
}

/**
 * POST /api/files/:id/comments/:commentId/pin
 */
export async function togglePinFileComment(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const [fileDoc, commentDoc] = await Promise.all([
      StudyFile.findById(id, { title: 1, slug: 1, owner: 1 }).lean(),
      StudyFileComment.findOne({ _id: commentId, fileId: id }, { _id: 1, author: 1, text: 1, parentId: 1, isPinned: 1 }).lean(),
    ]);
    if (!fileDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }
    if (commentDoc.parentId) {
      return res.status(400).json({ success: false, error: "Only top-level comments can be pinned." });
    }

    const viewerSource = resolveSourceType(viewer.role);
    const allowed =
      viewer.isPrivileged ||
      fileDoc.owner === viewer.username ||
      viewerSource === "lecturer" ||
      viewerSource === "official";
    if (!allowed) {
      return res.status(403).json({ success: false, error: "Only the uploader or a lecturer can pin comments." });
    }

    const nextPinned = !commentDoc.isPinned;
    if (nextPinned) {
      await StudyFileComment.updateMany({ fileId: fileDoc._id, isPinned: true }, { $set: { isPinned: false } });
    }
    await StudyFileComment.updateOne({ _id: commentDoc._id }, { $set: { isPinned: nextPinned } });

    if (nextPinned && commentDoc.author && commentDoc.author.toLowerCase() !== viewer.username.toLowerCase()) {
      const targetUrl = fileDoc.slug
        ? `/files/${encodeURIComponent(String(fileDoc._id))}/${encodeURIComponent(fileDoc.slug)}`
        : `/files/${encodeURIComponent(String(fileDoc._id))}`;
      const snippet = String(commentDoc.text || "").replace(/\s+/g, " ").trim().slice(0, 100);
      dispatchNotic({
        recipients: [commentDoc.author],
        group: "activity",
        channel: "notics",
        catchyTag: "PINNED:",
        kindLabel: "Pinned Comment",
        actor: viewer.username,
        actorAvatar: viewer.profileLink || "/Assets/media/defaultProfile.png",
        headline: `pinned your comment on "${fileDoc.title || "a study file"}"`,
        body: snippet ? `"${snippet}"` : "Your comment is now pinned to the top.",
        targetType: "file",
        targetId: String(fileDoc._id),
        targetUrl,
        pushTitle: "Comment Pinned 📌",
        pushBody: `@${viewer.username} pinned your comment on "${fileDoc.title || "a study file"}".`,
        dedupeKey: `file-comment-pin:${commentDoc._id}`,
      }).catch(() => {});
    }

    return res.json({ success: true, commentId, isPinned: nextPinned });
  } catch (err) {
    console.error("[filesController] togglePinFileComment error:", err);
    return res.status(500).json({ success: false, error: "Could not pin comment." });
  }
}

/**
 * DELETE /api/files/:id/comments/:commentId
 */
export async function deleteFileComment(req, res) {
  try {
    const viewer = await loadViewer(req);
    if (!viewer) {
      return res.status(401).json({ success: false, error: "Please log in first." });
    }
    const id = String(req.params.id || "").trim();
    const commentId = String(req.params.commentId || "").trim();
    if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(commentId)) {
      return res.status(400).json({ success: false, error: "Invalid identifier." });
    }

    const [fileDoc, commentDoc] = await Promise.all([
      StudyFile.findById(id, { owner: 1 }).lean(),
      StudyFileComment.findOne({ _id: commentId, fileId: id }).lean(),
    ]);
    if (!fileDoc || !commentDoc) {
      return res.status(404).json({ success: false, error: "Comment not found." });
    }

    const allowed =
      viewer.isPrivileged ||
      commentDoc.author === viewer.username ||
      fileDoc.owner === viewer.username;
    if (!allowed) {
      return res.status(403).json({ success: false, error: "You cannot delete this comment." });
    }

    await StudyFileComment.deleteMany({
      fileId: fileDoc._id,
      $or: [{ _id: commentDoc._id }, { parentId: commentDoc._id }],
    });
    const commentsCount = await StudyFileComment.countDocuments({ fileId: fileDoc._id });
    await StudyFile.updateOne({ _id: fileDoc._id }, { $set: { commentsCount } }).catch(() => {});

    return res.json({ success: true, commentId, commentsCount });
  } catch (err) {
    console.error("[filesController] deleteFileComment error:", err);
    return res.status(500).json({ success: false, error: "Could not delete comment." });
  }
}
