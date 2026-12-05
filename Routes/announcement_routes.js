import express from "express";
import upload from "../multer.js";
import { authenticateOptional } from "../middlewares/validations.js";
import {
  globalLimiter,
  searchLimiter,
  writeLimiter,
} from "../middlewares/rateLimiter.js";
import {
  activateAnnouncer,
  createNounce,
  deleteNounce,
  getNouncesState,
  listNounces,
  listTimetables,
  searchAnnouncers,
  subscribeToAnnouncer,
  toggleKeepNounce,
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
  setNoticReadState,
  testPushNotification,
  updateNoticSettings,
} from "../Controllers/announcements/noticsController.js";

const announcementRouter = express.Router();

function authenticateNoticsApi(req, res, next) {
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

announcementRouter.use(globalLimiter);

/* ══════════════════════════════════════════════════════════════
   NOUNCES (ANNOUNCEMENTS, TIMETABLES & ANNOUNCER CHANNELS)
   ══════════════════════════════════════════════════════════════ */

// GET routes
announcementRouter.get("/api/nounces/state", authenticateNoticsApi, getNouncesState);
announcementRouter.get("/api/nounces", authenticateNoticsApi, listNounces);
announcementRouter.get("/api/nounces/timetables", authenticateNoticsApi, listTimetables);
announcementRouter.get(
  "/api/nounces/announcers",
  searchLimiter,
  authenticateNoticsApi,
  searchAnnouncers,
);

// POST / DELETE routes
announcementRouter.post(
  "/api/nounces/announcer",
  writeLimiter,
  authenticateNoticsApi,
  activateAnnouncer,
);
announcementRouter.post(
  "/api/nounces/subscribe",
  writeLimiter,
  authenticateNoticsApi,
  subscribeToAnnouncer,
);
announcementRouter.delete(
  "/api/nounces/subscribe/:announcerId",
  writeLimiter,
  authenticateNoticsApi,
  unsubscribeFromAnnouncer,
);
announcementRouter.post(
  "/api/nounces",
  writeLimiter,
  authenticateNoticsApi,
  handleOptionalImageUpload,
  createNounce,
);
announcementRouter.post(
  "/api/nounces/:id/save",
  writeLimiter,
  authenticateNoticsApi,
  toggleSaveNounce,
);
announcementRouter.delete(
  "/api/nounces/:id/save",
  writeLimiter,
  authenticateNoticsApi,
  toggleSaveNounce,
);
announcementRouter.post(
  "/api/nounces/:id/keep",
  writeLimiter,
  authenticateNoticsApi,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/api/nounces/:id/keep",
  writeLimiter,
  authenticateNoticsApi,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/api/nounces/:id",
  writeLimiter,
  authenticateNoticsApi,
  deleteNounce,
);

// Legacy / convenience compatibility endpoints
announcementRouter.get("/timetables", authenticateNoticsApi, listTimetables);
announcementRouter.post(
  "/timetables",
  writeLimiter,
  authenticateNoticsApi,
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
  authenticateNoticsApi,
  handleOptionalImageUpload,
  createNounce,
);
announcementRouter.post(
  "/announcements/:announcementId/keep",
  writeLimiter,
  authenticateNoticsApi,
  toggleKeepNounce,
);
announcementRouter.delete(
  "/announcements/:announcementId/keep",
  writeLimiter,
  authenticateNoticsApi,
  toggleKeepNounce,
);
announcementRouter.post(
  "/subscribe/announcer",
  writeLimiter,
  authenticateNoticsApi,
  subscribeToAnnouncer,
);

/* ══════════════════════════════════════════════════════════════
   NOTICS (REAL-TIME NOTIFICATIONS & PHONE POP SETTINGS)
   ══════════════════════════════════════════════════════════════ */

// GET routes
announcementRouter.get("/api/notics", authenticateNoticsApi, listNotics);
announcementRouter.get(
  "/api/notics/unread-count",
  authenticateNoticsApi,
  getUnreadCount,
);
announcementRouter.get(
  "/api/notics/settings",
  authenticateNoticsApi,
  getNoticSettings,
);

// POST / PUT / PATCH / DELETE routes
announcementRouter.patch(
  "/api/notics/:id/read",
  writeLimiter,
  authenticateNoticsApi,
  setNoticReadState,
);
announcementRouter.post(
  "/api/notics/read-all",
  writeLimiter,
  authenticateNoticsApi,
  markAllNoticsRead,
);
announcementRouter.post(
  "/api/notics/:id/action",
  writeLimiter,
  authenticateNoticsApi,
  handleNoticAction,
);
announcementRouter.delete(
  "/api/notics/:id",
  writeLimiter,
  authenticateNoticsApi,
  deleteNotic,
);
announcementRouter.put(
  "/api/notics/settings",
  writeLimiter,
  authenticateNoticsApi,
  updateNoticSettings,
);
announcementRouter.post(
  "/api/notics/test-push",
  writeLimiter,
  authenticateNoticsApi,
  testPushNotification,
);

export { announcementRouter };
export default announcementRouter;
