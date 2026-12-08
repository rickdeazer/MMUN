import express from "express";
import upload from "../multer.js";
import { authenticateOptional } from "../middlewares/validations.js";
import { globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  applyToJob,
  createJob,
  createMabsItem,
  deleteJob,
  deleteMabsItem,
  getJobsState,
  submitMabsOffer,
  toggleJobStatus,
  toggleMabsInterest,
  toggleMabsStatus,
  toggleSaveJob,
  updateJobApplicationStatus,
  updateMabsOfferStatus,
  withdrawJobApplication,
} from "../Controllers/jobs/jobsController.js";

const jobsRouter = express.Router();

function authenticateJobsApi(req, res, next) {
  authenticateOptional(req, res, () => {
    if (!req.user || !req.user.username) {
      return res.status(401).json({
        success: false,
        error: "Session expired. Please log in again.",
      });
    }
    req.user.username = req.user.username.trim();
    next();
  });
}

function handleOptionalImageUpload(req, res, next) {
  const contentType = String(req.headers["content-type"] || "").toLowerCase();
  if (!contentType.includes("multipart/form-data")) {
    return next();
  }
  upload.single("image")(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        error: err.message || "Could not process uploaded image.",
      });
    }
    next();
  });
}

jobsRouter.use(globalLimiter);

jobsRouter.get("/api/jobs/state", authenticateJobsApi, getJobsState);

jobsRouter.post(
  "/api/jobs",
  writeLimiter,
  authenticateJobsApi,
  handleOptionalImageUpload,
  createJob,
);
jobsRouter.post(
  "/api/jobs/:id/apply",
  writeLimiter,
  authenticateJobsApi,
  applyToJob,
);
jobsRouter.delete(
  "/api/jobs/:id/apply",
  writeLimiter,
  authenticateJobsApi,
  withdrawJobApplication,
);
jobsRouter.patch(
  "/api/jobs/:id/applications/:appId",
  writeLimiter,
  authenticateJobsApi,
  updateJobApplicationStatus,
);
jobsRouter.post(
  "/api/jobs/:id/save",
  writeLimiter,
  authenticateJobsApi,
  toggleSaveJob,
);
jobsRouter.delete(
  "/api/jobs/:id/save",
  writeLimiter,
  authenticateJobsApi,
  toggleSaveJob,
);
jobsRouter.patch(
  "/api/jobs/:id/status",
  writeLimiter,
  authenticateJobsApi,
  toggleJobStatus,
);
jobsRouter.delete(
  "/api/jobs/:id",
  writeLimiter,
  authenticateJobsApi,
  deleteJob,
);

jobsRouter.post(
  "/api/mabs",
  writeLimiter,
  authenticateJobsApi,
  handleOptionalImageUpload,
  createMabsItem,
);
jobsRouter.post(
  "/api/mabs/:id/interest",
  writeLimiter,
  authenticateJobsApi,
  toggleMabsInterest,
);
jobsRouter.delete(
  "/api/mabs/:id/interest",
  writeLimiter,
  authenticateJobsApi,
  toggleMabsInterest,
);
jobsRouter.post(
  "/api/mabs/:id/offer",
  writeLimiter,
  authenticateJobsApi,
  submitMabsOffer,
);
jobsRouter.patch(
  "/api/mabs/:id/offers/:offerId",
  writeLimiter,
  authenticateJobsApi,
  updateMabsOfferStatus,
);
jobsRouter.patch(
  "/api/mabs/:id/status",
  writeLimiter,
  authenticateJobsApi,
  toggleMabsStatus,
);
jobsRouter.delete(
  "/api/mabs/:id",
  writeLimiter,
  authenticateJobsApi,
  deleteMabsItem,
);

export { jobsRouter };
export default jobsRouter;
