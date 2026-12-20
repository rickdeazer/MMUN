import fs from "fs";
import { imagekit } from "../multer.js";
import { isR2Configured, uploadToR2 } from "./r2Storage.js";

/**
 * Uploads one or more multer files to Cloudflare R2 (when configured) or ImageKit
 * and always removes temporary disk files.
 *
 * @param {Array|Object|null} files - Express req.files array or single req.file object
 * @param {Object} options
 * @param {string} [options.folder="/uploads"] - Target storage folder
 * @param {string} [options.fileNamePrefix="item"] - Prefix for uploaded filenames
 * @param {number} [options.maxFiles=6] - Maximum number of files to process
 * @returns {Promise<Array<{ url: string, mediaType: string, fileId: string|null }>>}
 */
export async function uploadFilesToImageKit(files, options = {}) {
  const {
    folder = "/uploads",
    fileNamePrefix = "upload",
    maxFiles = 6,
  } = options;

  const fileList = Array.isArray(files)
    ? files.filter(Boolean)
    : files
      ? [files]
      : [];

  if (fileList.length === 0) return [];

  const cappedFiles = fileList.slice(0, maxFiles);
  const useR2 = isR2Configured();

  try {
    return await Promise.all(
      cappedFiles.map(async (file, index) => {
        const safeName = (file.filename || file.originalname || `file-${index}`).replace(
          /\s+/g,
          "-",
        );
        const uploadFileName = `${fileNamePrefix}-${Date.now()}-${index}-${safeName}`;
        let fileStream = null;
        try {
          fileStream = fs.createReadStream(file.path);
          const response = useR2
            ? await uploadToR2({
                file: fileStream,
                fileName: uploadFileName,
                folder,
                useUniqueFileName: true,
                contentType: file.mimetype || "",
              })
            : await imagekit.upload({
                file: fileStream,
                fileName: uploadFileName,
                folder,
                useUniqueFileName: true,
              });

          return {
            url: response.url,
            mediaType: file.mimetype?.startsWith("video") ? "video" : "image",
            fileId: response.fileId || response.key || null,
          };
        } finally {
          fileStream?.destroy();
        }
      }),
    );
  } finally {
    await Promise.all(
      fileList.map((file) =>
        file?.path ? fs.promises.unlink(file.path).catch(() => {}) : Promise.resolve(),
      ),
    );
  }
}

/**
 * Reusable content creation helper for any Mongoose model (Arenas, Posts, Announcements, Timetables, etc.).
 *
 * @param {Object} params
 * @param {import("mongoose").Model} params.model
 * @param {Object} params.req
 * @param {string} [params.folder="/uploads"]
 * @param {string} [params.fileNamePrefix="post"]
 * @param {number} [params.maxFiles=6]
 * @param {Array<{ field: string, label?: string, check?: (val: any, body: Object) => boolean }>} [params.requiredFields=[]]
 * @param {(req: Object, uploadedMedia: Array) => Promise<Object>|Object} params.buildPayload
 * @param {(doc: Object, req: Object) => Promise<void>|void} [params.afterCreate]
 * @param {(doc: Object, req: Object) => Promise<Object>|Object} [params.formatResponse]
 */
export async function createContent({
  model,
  req,
  folder = "/uploads",
  fileNamePrefix = "post",
  maxFiles = 6,
  requiredFields = [],
  buildPayload,
  afterCreate,
  formatResponse,
}) {
  const body = req.body || {};

  for (const rule of requiredFields) {
    const fieldName = typeof rule === "string" ? rule : rule.field;
    const label = typeof rule === "string" ? rule : rule.label || rule.field;
    const rawVal = body[fieldName];
    const isValid =
      typeof rule === "object" && typeof rule.check === "function"
        ? rule.check(rawVal, body)
        : typeof rawVal === "string"
          ? rawVal.trim().length > 0
          : rawVal !== undefined && rawVal !== null;

    if (!isValid) {
      const err = new Error(`${label} is required.`);
      err.statusCode = 400;
      throw err;
    }
  }

  const incomingFiles = req.files?.length ? req.files : req.file ? [req.file] : [];
  const uploadedMedia = await uploadFilesToImageKit(incomingFiles, {
    folder,
    fileNamePrefix,
    maxFiles,
  });

  const payload = await buildPayload(req, uploadedMedia);
  const createdDoc = await model.create(payload);

  if (typeof afterCreate === "function") {
    try {
      await afterCreate(createdDoc, req);
    } catch (hookErr) {
      console.warn("[postingController] afterCreate hook warning:", hookErr.message);
    }
  }

  if (typeof formatResponse === "function") {
    return await formatResponse(createdDoc, req);
  }

  return createdDoc;
}

/**
 * Express route handler factory for creating posts/content across any feature.
 */
export function createPostHandler(config) {
  return async (req, res) => {
    try {
      const result = await createContent({ ...config, req });
      return res.status(201).json({
        success: true,
        data: result,
      });
    } catch (err) {
      const status = err.statusCode || 500;
      if (status >= 500) {
        console.error("[postingController] Create error:", err);
      }
      return res.status(status).json({
        success: false,
        error: err.message || "Failed to create content",
      });
    }
  };
}
