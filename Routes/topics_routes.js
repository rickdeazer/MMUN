import express from "express";
import jwt from "jsonwebtoken";
import upload from "../multer.js";
import { authenticateOptional, sanitizeInputs } from "../middlewares/validations.js";
import {
  addTopicAddition,
  deleteTopic,
  deleteTopicAddition,
  getTopicAdditionsApi,
  getTopicByIdApi,
  getTrendingTopicsApi,
  publishTopic,
  renderTopicPublicPage,
  renderTopicsDirectory,
  saveTopicDraft,
  serveMasterSitemap,
  serveRobotsTxt,
  serveTopicsRssFeed,
  serveTopicsSitemap,
  toggleAdditionLike,
  toggleLikeTopic,
  toggleSectionLike,
  uploadTopicMedia,
} from "../Controllers/topicsController.js";

export const topicsRouter = express.Router();

// JSON-safe authentication guard for Topics API endpoints (never returns login HTML!)
function authenticateTopicApi(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({
      success: false,
      error: "Please log in to continue.",
    });
  }
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    const uname = String(user?.username || "").trim();
    if (!uname) {
      return res.status(401).json({
        success: false,
        error: "Invalid session. Please log in again.",
      });
    }
    user.username = uname;
    req.user = user;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: "Your session expired. Please log in again.",
    });
  }
}

// Multer wrapper that always returns clean JSON errors instead of crashing with HTML
function singleMediaUpload(fieldName) {
  const handler = upload.single(fieldName);
  return (req, res, next) => {
    handler(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          success: false,
          error: err.message || "Could not process uploaded file.",
        });
      }
      return next();
    });
  };
}

// Production SEO & Discovery routes
topicsRouter.get("/robots.txt", serveRobotsTxt);
topicsRouter.get("/sitemap.xml", serveMasterSitemap);
topicsRouter.get("/sitemap-topics.xml", serveTopicsSitemap);
topicsRouter.get("/modern-topic/feed.xml", serveTopicsRssFeed);

// Public Topics pages — exclusively under /modern-topic + dedicated /browse-topics alias (old /topics routes removed)
topicsRouter.get("/modern-topic", authenticateOptional, renderTopicsDirectory);
topicsRouter.get("/browse-topics", authenticateOptional, renderTopicsDirectory);
topicsRouter.get("/modern-topic/:id/:slug", authenticateOptional, renderTopicPublicPage);
topicsRouter.get("/modern-topic/:id", authenticateOptional, renderTopicPublicPage);

// Public / optional-auth discovery, guest-capable section likes & live additions APIs
topicsRouter.get("/api/topics/trending", authenticateOptional, getTrendingTopicsApi);
topicsRouter.get("/api/topics/:id/additions", authenticateOptional, getTopicAdditionsApi);
topicsRouter.get("/api/topics/:id/contributions", authenticateOptional, getTopicAdditionsApi);
topicsRouter.post(
  "/api/topics/:id/sections/:sectionId/like",
  authenticateOptional,
  toggleSectionLike,
);

// Authenticated Topic creation, editing, deletion, likes & standalone additions APIs
topicsRouter.post(
  "/api/topics/upload-media",
  authenticateTopicApi,
  singleMediaUpload("media"),
  sanitizeInputs,
  uploadTopicMedia,
);
topicsRouter.post(
  "/api/topics/draft",
  authenticateTopicApi,
  sanitizeInputs,
  saveTopicDraft,
);
topicsRouter.patch(
  "/api/topics/:id/draft",
  authenticateTopicApi,
  sanitizeInputs,
  saveTopicDraft,
);
topicsRouter.post(
  "/api/topics/publish",
  authenticateTopicApi,
  sanitizeInputs,
  publishTopic,
);
topicsRouter.post(
  "/api/topics/:id/publish",
  authenticateTopicApi,
  sanitizeInputs,
  publishTopic,
);
topicsRouter.get("/api/topics/:id", authenticateOptional, getTopicByIdApi);
topicsRouter.delete("/api/topics/:id", authenticateTopicApi, deleteTopic);
topicsRouter.post("/api/topics/:id/like", authenticateTopicApi, toggleLikeTopic);

topicsRouter.post(
  "/api/topics/:id/additions",
  authenticateTopicApi,
  singleMediaUpload("image"),
  sanitizeInputs,
  addTopicAddition,
);
topicsRouter.post(
  "/api/topics/:id/contribute",
  authenticateTopicApi,
  singleMediaUpload("image"),
  sanitizeInputs,
  addTopicAddition,
);
topicsRouter.post(
  "/api/topics/:id/additions/:additionId/like",
  authenticateTopicApi,
  toggleAdditionLike,
);
topicsRouter.delete(
  "/api/topics/:id/additions/:additionId",
  authenticateTopicApi,
  deleteTopicAddition,
);
topicsRouter.delete(
  "/api/topics/:id/contributions/:contribId",
  authenticateTopicApi,
  deleteTopicAddition,
);
