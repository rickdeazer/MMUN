import express from "express";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import multer from "multer";
import jwt from "jsonwebtoken";
import { authenticate, sanitizeInputs, sanity } from "../middlewares/validations.js";
import { globalLimiter, searchLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  ALLOWED_EXTENSIONS_LABEL,
  ALLOWED_FILE_TYPES,
  MAX_STUDY_FILE_BYTES,
  MAX_STUDY_FILE_LABEL,
  extractExtension,
  hasDangerousExtension,
} from "../Controllers/files/fileHelpers.js";
import {
  addFileComment,
  deleteFileComment,
  deleteStudyFile,
  downloadStudyFile,
  editFileComment,
  getFileDetail,
  listFileComments,
  listFiles,
  renderFilesPage,
  suggestFiles,
  toggleLikeFile,
  toggleLikeFileComment,
  togglePinFileComment,
  toggleSaveFile,
  updateStudyFile,
  uploadStudyFile,
} from "../Controllers/files/filesController.js";

const filesRouter = express.Router();
const notesUploadDir = path.resolve(process.cwd(), "uploads", "notes");

const notesStorage = multer.diskStorage({
  destination: async (_req, _file, cb) => {
    try {
      await fs.promises.mkdir(notesUploadDir, { recursive: true });
      cb(null, notesUploadDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (_req, file, cb) => {
    const ext = extractExtension(file.originalname || "");
    const safeExt = ext && ALLOWED_FILE_TYPES[ext] ? `.${ext}` : ".tmp";
    const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}`;
    cb(null, `note-${unique}${safeExt}`);
  },
});

const noteUploadMiddleware = multer({
  storage: notesStorage,
  limits: {
    fileSize: MAX_STUDY_FILE_BYTES,
    files: 1,
    fields: 16,
  },
  fileFilter: (_req, file, cb) => {
    const blockedExt = hasDangerousExtension(file.originalname || "");
    if (blockedExt) {
      const err = new Error(`.${blockedExt.toUpperCase()} files are blocked for security reasons.`);
      err.statusCode = 400;
      return cb(err);
    }
    const ext = extractExtension(file.originalname || "");
    if (!ALLOWED_FILE_TYPES[ext]) {
      const err = new Error(`Unsupported file type. Allowed: ${ALLOWED_EXTENSIONS_LABEL}.`);
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
}).single("file");

function handleNoteFileUpload(req, res, next) {
  noteUploadMiddleware(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({
          success: false,
          error: `File is too large. Maximum allowed size is ${MAX_STUDY_FILE_LABEL}.`,
        });
      }
      return res.status(400).json({
        success: false,
        error: "Could not read the uploaded file. Please try again.",
      });
    }
    return res.status(err.statusCode || 400).json({
      success: false,
      error: err.message || "Invalid uploaded file.",
    });
  });
}

function requireJsonAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(401).json({ success: false, error: "Please log in to continue." });
  }
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    if (!user?.username) {
      return res.status(401).json({ success: false, error: "Invalid login session." });
    }
    user.username = String(user.username).trim();
    req.user = user;
    return next();
  } catch {
    res.setHeader("Cache-Control", "no-store");
    return res.status(401).json({ success: false, error: "Your session expired. Please log in again." });
  }
}

filesRouter.use(["/files", "/api/files"], globalLimiter);

// Page & readable file routes
filesRouter.get("/files", authenticate, sanity, renderFilesPage);
filesRouter.get("/files/:id/:slug/download", authenticate, sanity, downloadStudyFile);
filesRouter.get("/files/:id/download", authenticate, sanity, downloadStudyFile);
filesRouter.get("/files/:id/:slug", authenticate, sanity, renderFilesPage);
filesRouter.get("/files/:id", authenticate, sanity, renderFilesPage);

// JSON API routes
filesRouter.get("/api/files", requireJsonAuth, sanity, listFiles);
filesRouter.get("/api/files/suggest", searchLimiter, requireJsonAuth, sanity, suggestFiles);
filesRouter.get("/api/files/:id/download", authenticate, sanity, downloadStudyFile);
filesRouter.get("/api/files/:id", requireJsonAuth, sanity, getFileDetail);

filesRouter.post("/api/files", writeLimiter, requireJsonAuth, sanity, handleNoteFileUpload, uploadStudyFile);
filesRouter.patch("/api/files/:id", writeLimiter, requireJsonAuth, sanity, sanitizeInputs, updateStudyFile);
filesRouter.delete("/api/files/:id", writeLimiter, requireJsonAuth, sanity, deleteStudyFile);

filesRouter.post("/api/files/:id/save", writeLimiter, requireJsonAuth, sanity, toggleSaveFile);
filesRouter.delete("/api/files/:id/save", writeLimiter, requireJsonAuth, sanity, toggleSaveFile);
filesRouter.post("/api/files/:id/like", writeLimiter, requireJsonAuth, sanity, toggleLikeFile);
filesRouter.delete("/api/files/:id/like", writeLimiter, requireJsonAuth, sanity, toggleLikeFile);

filesRouter.get("/api/files/:id/comments", requireJsonAuth, sanity, listFileComments);
filesRouter.post("/api/files/:id/comments", writeLimiter, requireJsonAuth, sanity, sanitizeInputs, addFileComment);
filesRouter.patch("/api/files/:id/comments/:commentId", writeLimiter, requireJsonAuth, sanity, sanitizeInputs, editFileComment);
filesRouter.post("/api/files/:id/comments/:commentId/like", writeLimiter, requireJsonAuth, sanity, toggleLikeFileComment);
filesRouter.post("/api/files/:id/comments/:commentId/pin", writeLimiter, requireJsonAuth, sanity, togglePinFileComment);
filesRouter.delete("/api/files/:id/comments/:commentId", writeLimiter, requireJsonAuth, sanity, deleteFileComment);

export { filesRouter };
