import express from "express";
import upload from "../multer.js";
import { authenticate } from "../middlewares/validations.js";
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

jobsRouter.get("/api/jobs/state", authenticate, getJobsState);

jobsRouter.post(
  "/api/jobs",
  writeLimiter,
  authenticate,
  handleOptionalImageUpload,
  createJob,
);
jobsRouter.post(
  "/api/jobs/:id/apply",
  writeLimiter,
  authenticate,
  applyToJob,
);
jobsRouter.delete(
  "/api/jobs/:id/apply",
  writeLimiter,
  authenticate,
  withdrawJobApplication,
);
jobsRouter.patch(
  "/api/jobs/:id/applications/:appId",
  writeLimiter,
  authenticate,
  updateJobApplicationStatus,
);
jobsRouter.post(
  "/api/jobs/:id/save",
  writeLimiter,
  authenticate,
  toggleSaveJob,
);
jobsRouter.delete(
  "/api/jobs/:id/save",
  writeLimiter,
  authenticate,
  toggleSaveJob,
);
jobsRouter.patch(
  "/api/jobs/:id/status",
  writeLimiter,
  authenticate,
  toggleJobStatus,
);
jobsRouter.delete(
  "/api/jobs/:id",
  writeLimiter,
  authenticate,
  deleteJob,
);

jobsRouter.post(
  "/api/mabs",
  writeLimiter,
  authenticate,
  handleOptionalImageUpload,
  createMabsItem,
);
jobsRouter.post(
  "/api/mabs/:id/interest",
  writeLimiter,
  authenticate,
  toggleMabsInterest,
);
jobsRouter.delete(
  "/api/mabs/:id/interest",
  writeLimiter,
  authenticate,
  toggleMabsInterest,
);
jobsRouter.post(
  "/api/mabs/:id/offer",
  writeLimiter,
  authenticate,
  submitMabsOffer,
);
jobsRouter.patch(
  "/api/mabs/:id/offers/:offerId",
  writeLimiter,
  authenticate,
  updateMabsOfferStatus,
);
jobsRouter.patch(
  "/api/mabs/:id/status",
  writeLimiter,
  authenticate,
  toggleMabsStatus,
);
jobsRouter.delete(
  "/api/mabs/:id",
  writeLimiter,
  authenticate,
  deleteMabsItem,
);

export { jobsRouter };
export default jobsRouter;
