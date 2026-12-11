import express from "express";
import upload from "../multer.js";
import { authenticate, sanity, sanitizeInputs } from "../middlewares/validations.js";
import {
  globalLimiter,
  searchLimiter,
  writeLimiter,
} from "../middlewares/rateLimiter.js";
import {
  activateAnnouncer,
  createNounce,
  createNounceComment,
  deleteNounce,
  deleteNounceComment,
  getNouncesState,
  listNounceComments,
  listNounces,
  listTimetables,
  searchAnnouncers,
  subscribeToAnnouncer,
  toggleKeepNounce,
  toggleLikeNounceComment,
  toggleSaveNounce,
  unsubscribeFromAnnouncer,
} from "../Controllers/announcements/nouncesController.js";
import {
  deleteNotic,
  getNoticSettings,
  getUnreadCount,
  handleNoticAction,
  listNotics,
  markAllNoticsRead,
  markViewedNotics,
  setNoticReadState,
  testPushNotification,
  triggerScheduledNotifications,
  updateNoticSettings,
} from "../Controllers/noticspagecontroller.js";

const announcementRouter = express.Router();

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

announcementRouter.use(globalLimiter);

/* ══════════════════════════════════════════════════════════════
   NOUNCES (ANNOUNCEMENTS, TIMETABLES & ANNOUNCER CHANNELS)
   ══════════════════════════════════════════════════════════════ */

// GET routes
announcementRouter.get("/api/nounces/state", authenticate, getNouncesState);
announcementRouter.get("/api/nounces", authenticate, listNounces);
announcementRouter.get("/api/nounces/timetables", authenticate, listTimetables);
announcementRouter.get(
  "/api/nounces/announcers",
  searchLimiter,
  authenticate,
  searchAnnouncers,
);

// POST / DELETE routes
announcementRouter.post(
  "/api/nounces/announcer",
  writeLimiter,
  authenticate,
  activateAnnouncer,
);
announcementRouter.post(
  "/api/nounces/subscribe",
  writeLimiter,
  authenticate,
  subscribeToAnnouncer,
);
announcementRouter.delete(
  "/api/nounces/subscribe/:announcerId",
  writeLimiter,
  authenticate,
  unsubscribeFromAnnouncer,
);
announcementRouter.post(
  "/api/nounces",
  writeLimiter,
  authenticate,
  sanity,
  handleOptionalImageUpload,
  sanitizeInputs,
  createNounce,
);
announcementRouter.get(
  "/api/nounces/:id/comments",
  authenticate,
  sanity,
  listNounceComments,
);
announcementRouter.post(
  "/api/nounces/:id/comments",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  createNounceComment,
);
announcementRouter.post(
  "/api/nounces/comments/:commentId/like",
  writeLimiter,
  authenticate,
  sanity,
  toggleLikeNounceComment,
);
announcementRouter.delete(
  "/api/nounces/comments/:commentId",
  writeLimiter,
  authenticate,
  sanity,
  deleteNounceComment,
);
announcementRouter.post(
  "/api/nounces/:id/save",
  writeLimiter,
  authenticate,
  sanity,
  toggleSaveNounce,
);
announcementRouter.delete(
  "/api/nounces/:id/save",
  writeLimiter,
  authenticate,
  sanity,
  toggleSaveNounce,
);
announcementRouter.post(
  "/api/nounces/:id/keep",
  writeLimiter,
  authenticate,
  sanity,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/api/nounces/:id/keep",
  writeLimiter,
  authenticate,
  sanity,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/api/nounces/:id",
  writeLimiter,
  authenticate,
  sanity,
  deleteNounce,
);

// Legacy / convenience compatibility endpoints
announcementRouter.get("/timetables", authenticate, listTimetables);
announcementRouter.post(
  "/timetables",
  writeLimiter,
  authenticate,
  handleOptionalImageUpload,
  (req, res, next) => {
    req.body = { ...(req.body || {}), type: "timetable" };
    next();
  },
  createNounce,
);
announcementRouter.post(
  "/announcements",
  writeLimiter,
  authenticate,
  handleOptionalImageUpload,
  createNounce,
);
announcementRouter.post(
  "/announcements/:announcementId/keep",
  writeLimiter,
  authenticate,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/announcements/:announcementId/keep",
  writeLimiter,
  authenticate,
  toggleKeepNounce,
);
announcementRouter.post(
  "/subscribe/announcer",
  writeLimiter,
  authenticate,
  subscribeToAnnouncer,
);

/* ══════════════════════════════════════════════════════════════
   NOTICS (REAL-TIME NOTIFICATIONS & PHONE POP SETTINGS)
   ══════════════════════════════════════════════════════════════ */

// GET routes
announcementRouter.get("/api/notics", authenticate, listNotics);
announcementRouter.get(
  "/api/notics/unread-count",
  authenticate,
  getUnreadCount,
);
announcementRouter.get(
  "/api/notics/settings",
  authenticate,
  getNoticSettings,
);

// POST / PUT / PATCH / DELETE routes
announcementRouter.patch(
  "/api/notics/:id/read",
  writeLimiter,
  authenticate,
  setNoticReadState,
);
announcementRouter.post(
  "/api/notics/read-all",
  writeLimiter,
  authenticate,
  markAllNoticsRead,
);
announcementRouter.post(
  "/api/notics/mark-viewed",
  writeLimiter,
  authenticate,
  markViewedNotics,
);
announcementRouter.post(
  "/api/notics/:id/action",
  writeLimiter,
  authenticate,
  handleNoticAction,
);
announcementRouter.delete(
  "/api/notics/:id",
  writeLimiter,
  authenticate,
  deleteNotic,
);
announcementRouter.put(
  "/api/notics/settings",
  writeLimiter,
  authenticate,
  updateNoticSettings,
);
announcementRouter.post(
  "/api/notics/test-push",
  writeLimiter,
  authenticate,
  testPushNotification,
);
announcementRouter.post(
  "/api/notics/dispatch-scheduled",
  writeLimiter,
  authenticate,
  triggerScheduledNotifications,
);

export { announcementRouter };
export default announcementRouter;
