import jwt from "jsonwebtoken";
import sanitize from "sanitize-html";
import { userModel } from "../models/models.js";
import {
  getRoleConfigSync,
  hasFeature,
  resolvePermissionsSync,
} from "../Controllers/roles/rolePermissionsHelper.js";

function hydrateUserRoleClaims(user) {
  if (!user || typeof user !== "object") return user;
  const roleName = String(user.Role || "Student").trim() || "Student";
  user.Role = roleName;
  if (!user.roleKey) {
    const cfg = getRoleConfigSync(roleName);
    user.roleKey = cfg?.key || "student";
  }
  if (!Array.isArray(user.permissions)) {
    user.permissions = resolvePermissionsSync(roleName);
  }
  user.isTestAccount = Boolean(user.isTestAccount);
  return user;
}

const LAST_SEEN_THROTTLE_MS = 5 * 60 * 1000; // Update at most once every 5 minutes per user
const LAST_SEEN_MAX_KEYS = 10000;
const lastSeenCache = new Map();

function touchUserLastSeen(username) {
  const clean = String(username || "").trim();
  if (!clean) return;
  const now = Date.now();
  const prev = lastSeenCache.get(clean);
  if (prev && now - prev < LAST_SEEN_THROTTLE_MS) return;
  if (lastSeenCache.size >= LAST_SEEN_MAX_KEYS) {
    const oldest = lastSeenCache.keys().next().value;
    if (oldest !== undefined) lastSeenCache.delete(oldest);
  }
  lastSeenCache.set(clean, now);
  setImmediate(() => {
    userModel
      .updateOne({ username: clean }, { $set: { lastSeen: new Date(now) } })
      .catch(() => {});
  });
}

const authenticate = (req, res, next) => {
  const token = req.cookies.token;
  let page = req.redirectOnError || "login";
  let from = req.from || "";
  let body = req.data;
  let errorParameters = "";
  if (from){
    errorParameters = {body: body };
  }
  const urlPath = String(req.originalUrl || req.path || "");
  const expectsJson = Boolean(
    req.xhr ||
      String(req.headers.accept || "").includes("application/json") ||
      String(req.headers["content-type"] || "").includes("application/json") ||
      urlPath.startsWith("/api/") ||
      urlPath.startsWith("/posts/data/"),
  );
  if (!token) {
    res.setHeader("Cache-Control", "no-store");
    if (expectsJson) {
      return res.status(401).json({
        success: false,
        ok: false,
        error: "Please log in first.",
        message: "Please log in first.",
      });
    }
    return res.render(page, errorParameters || { errors: ["Expired login token"] });
  }
  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    user.username = user.username.trim();
    user.fcmToken = user.fcmToken || null;
    hydrateUserRoleClaims(user);
    req.fcmToken = user.fcmToken && user.fcmToken.trim();
    req.user = user;
    touchUserLastSeen(user.username);
    next();
  } catch (error) {
    res.setHeader("Cache-Control", "no-store");
    if (expectsJson) {
      return res.status(401).json({
        success: false,
        ok: false,
        error: "Expired login token",
        message: "Your session expired. Please log in again.",
      });
    }
    res.render(page, errorParameters || { errors: ["Expired login token"] });
  }
};
const sanity = (req, res, next) => {
  const body = String(req.user?.username || "");
  const sanitized = sanitize(body, { allowedTags: [], allowedAttributes: {} }).trim();
  if (sanitized) {
    return next();
  }
  res.setHeader("Cache-Control", "no-store");
  if (req.xhr || String(req.headers.accept || "").includes("application/json")) {
    return res.status(403).json({ success: false, error: "Violations have been detected" });
  }
  return res.render("login", { errors: ["violations have been detected"] });
};

function sanitizeText(value, maxLength = 2000) {
  if (value === undefined || value === null) return "";
  const clean = sanitize(String(value), {
    allowedTags: [],
    allowedAttributes: {},
  }).trim();
  return maxLength > 0 ? clean.slice(0, maxLength) : clean;
}

const sanitizeInputs = (req, res, next) => {
  if (req.body && typeof req.body === "object" && !Array.isArray(req.body)) {
    for (const [key, val] of Object.entries(req.body)) {
      if (typeof val === "string") {
        // Preserve base64 data URLs intact while stripping HTML from plain strings
        if (/^data:image\/[a-z0-9.+-]+;base64,/i.test(val.trim())) {
          continue;
        }
        req.body[key] = sanitize(val, { allowedTags: [], allowedAttributes: {} }).trim();
      }
    }
  }
  next();
};

const authenticateOptional = (req, res, next) => {
  const token = req.cookies.token;
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const user = jwt.verify(token, process.env.JWT_SECRET);
    hydrateUserRoleClaims(user);
    req.user = user;
    next();
  } catch (err) {
    req.user = null;
    next();
  }
};

function requireFeature(permOrList, options = {}) {
  const errorMessage =
    options.message ||
    "Your current account role does not have access to this feature.";
  return (req, res, next) => {
    if (!req.user) {
      res.setHeader("Cache-Control", "no-store");
      if (
        req.xhr ||
        String(req.headers.accept || "").includes("application/json") ||
        String(req.path || "").startsWith("/api/") ||
        String(req.originalUrl || "").startsWith("/api/")
      ) {
        return res.status(401).json({ success: false, error: "Please log in first." });
      }
      return res.render("login", { errors: ["Expired login token"] });
    }
    if (hasFeature(req.user, permOrList)) {
      return next();
    }
    if (
      req.xhr ||
      String(req.headers.accept || "").includes("application/json") ||
      String(req.originalUrl || "").startsWith("/api/")
    ) {
      return res.status(403).json({
        success: false,
        error: errorMessage,
        requiredFeature: permOrList,
        currentRole: req.user.Role || "Student",
      });
    }
    return res.status(403).send(errorMessage);
  };
}

export {
  authenticate,
  sanity,
  sanitizeText,
  sanitizeInputs,
  authenticateOptional,
  requireFeature,
  hasFeature,
};