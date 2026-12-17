import express from "express";
import upload from "../multer.js";
import jwt from "jsonwebtoken";
import { authenticate, sanity, sanitizeInputs } from "../middlewares/validations.js";
import { searchLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  appointPresidentApi,
  claimPresidentSeatApi,
  deleteInstitutionMediaApi,
  getInstitutionApi,
  getInstitutionMembersApi,
  publishProclamationApi,
  redirectInstitutionByName,
  renderInstitutionShowcase,
  renderInstitutionsDirectory,
  toggleInstitutionApplauseApi,
  updateInstitutionAuraApi,
  uploadInstitutionMediaApi,
} from "../Controllers/institutionsController.js";

const institutionRouter = express.Router();

function authenticateApiJson(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ ok: false, error: "Sign in required." });
  }
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    user.username = String(user.username || "").trim();
    user.fcmToken = user.fcmToken || null;
    req.fcmToken = user.fcmToken && String(user.fcmToken).trim();
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({ ok: false, error: "Session expired. Please sign in again." });
  }
}

function handleInstitutionMediaUpload(req, res, next) {
  upload.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        ok: false,
        error: err.message || "Could not process uploaded image.",
      });
    }
    next();
  });
}

institutionRouter.get("/institutions", authenticate, sanity, renderInstitutionsDirectory);
institutionRouter.get("/institution", authenticate, sanity, redirectInstitutionByName);
institutionRouter.get("/institutions/:slug", authenticate, sanity, renderInstitutionShowcase);
institutionRouter.get("/institutions/:slug/office", authenticate, sanity, renderInstitutionShowcase);

institutionRouter.get("/api/institutions/:slug", authenticateApiJson, sanity, getInstitutionApi);
institutionRouter.get(
  "/api/institutions/:slug/members",
  searchLimiter,
  authenticateApiJson,
  sanity,
  getInstitutionMembersApi,
);
institutionRouter.patch(
  "/api/institutions/:slug/aura",
  writeLimiter,
  authenticateApiJson,
  sanity,
  sanitizeInputs,
  updateInstitutionAuraApi,
);
institutionRouter.post(
  "/api/institutions/:slug/media",
  writeLimiter,
  authenticateApiJson,
  sanity,
  handleInstitutionMediaUpload,
  uploadInstitutionMediaApi,
);
institutionRouter.delete(
  "/api/institutions/:slug/media/:mediaId",
  writeLimiter,
  authenticateApiJson,
  sanity,
  deleteInstitutionMediaApi,
);
institutionRouter.post(
  "/api/institutions/:slug/proclaim",
  writeLimiter,
  authenticateApiJson,
  sanity,
  sanitizeInputs,
  publishProclamationApi,
);
institutionRouter.post(
  "/api/institutions/:slug/applause",
  writeLimiter,
  authenticateApiJson,
  sanity,
  toggleInstitutionApplauseApi,
);
institutionRouter.post(
  "/api/institutions/:slug/claim-president",
  writeLimiter,
  authenticateApiJson,
  sanity,
  sanitizeInputs,
  claimPresidentSeatApi,
);
institutionRouter.post(
  "/api/institutions/:slug/appoint-president",
  writeLimiter,
  authenticateApiJson,
  sanity,
  sanitizeInputs,
  appointPresidentApi,
);

export { institutionRouter };
