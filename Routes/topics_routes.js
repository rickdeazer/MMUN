import express from "express";
import upload from "../multer.js";
import {
  authenticate,
  authenticateOptional,
  sanity,
  sanitizeInputs,
} from "../middlewares/validations.js";
import {
  addTopicContribution,
  deleteTopic,
  deleteTopicContribution,
  getTopicByIdApi,
  publishTopic,
  renderTopicPublicPage,
  renderTopicsDirectory,
  saveTopicDraft,
  serveTopicsSitemap,
  toggleLikeTopic,
  uploadTopicMedia,
} from "../Controllers/topicsController.js";

export const topicsRouter = express.Router();

// Public SEO routes for search engines & readers
topicsRouter.get("/sitemap-topics.xml", serveTopicsSitemap);
topicsRouter.get("/topics", authenticateOptional, renderTopicsDirectory);
topicsRouter.get("/topics/:id/:slug", authenticateOptional, renderTopicPublicPage);
topicsRouter.get("/topics/:id", authenticateOptional, renderTopicPublicPage);

// Authenticated Topic APIs (passed through sanity & sanitizeInputs middleware)
topicsRouter.post(
  "/api/topics/upload-media",
  authenticate,
  sanity,
  upload.single("media"),
  sanitizeInputs,
  uploadTopicMedia,
);
topicsRouter.post(
  "/api/topics/draft",
  authenticate,
  sanity,
  sanitizeInputs,
  saveTopicDraft,
);
topicsRouter.patch(
  "/api/topics/:id/draft",
  authenticate,
  sanity,
  sanitizeInputs,
  saveTopicDraft,
);
topicsRouter.post(
  "/api/topics/publish",
  authenticate,
  sanity,
  sanitizeInputs,
  publishTopic,
);
topicsRouter.post(
  "/api/topics/:id/publish",
  authenticate,
  sanity,
  sanitizeInputs,
  publishTopic,
);
topicsRouter.get("/api/topics/:id", authenticateOptional, getTopicByIdApi);
topicsRouter.delete("/api/topics/:id", authenticate, sanity, deleteTopic);
topicsRouter.post("/api/topics/:id/like", authenticate, sanity, toggleLikeTopic);
topicsRouter.post(
  "/api/topics/:id/contribute",
  authenticate,
  sanity,
  upload.single("image"),
  sanitizeInputs,
  addTopicContribution,
);
topicsRouter.delete(
  "/api/topics/:id/contributions/:contribId",
  authenticate,
  sanity,
  deleteTopicContribution,
);
