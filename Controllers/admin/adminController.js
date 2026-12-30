import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import {
  userModel,
  Messages,
  followers,
  interests,
  Posts,
  Group,
  groupMessages,
  CallHistory,
  Announcement,
  Notic,
  Arena,
  Timetable,
  feedback,
  Application,
  JobListing,
  MabsListing,
  TmtPost,
  StudyFile,
  PushDeliveryLog,
  NotificationUnit,
  AdminCredential,
  AdminUser,
  AdminAuditLog,
} from "../../models/models.js";
import { imagekit } from "../../multer.js";
import {
  getFirebasePushStatus,
  getUserPushTokens,
  isFirebasePushReady,
  sendBatchPushNotification,
} from "../pushNotificationService.js";
import {
  dispatchScheduledMarketingNotification,
  sendPreferenceTestPush,
  sendAdminDirectNotification,
} from "../noticspagecontroller.js";
import {
  buildCohortUserQuery,
  computeNextRunAt,
  dispatchNotificationUnit,
  ensureDefaultNotificationUnits,
  estimateCohortReach,
  parseDailyTimeStrings,
  rescheduleNotificationUnitsTimer,
  resolveAbsoluteUrl,
  sanitizeActiveDays,
  sanitizeBannerImageUrl,
  sanitizeInternalPath,
  sanitizeTargetAudience,
} from "../notifications_pushers/unitSchedulerEngine.js";
import { DEFAULT_BANNER_PRESETS } from "../notifications_pushers/unitCampaignDefaults.js";
import { escapeRegex, isImageKitConfigured } from "../files/fileHelpers.js";
import { diagnoseR2Config, getR2PublicBaseUrl, isR2Configured } from "../r2Storage.js";
import { queryDiagnosticLogs } from "./systemDiagnosticsLogger.js";
import { createRateLimiter, getClientIp } from "../../middlewares/rateLimiter.js";
import {
  getRoleNamesForAdmin,
  isValidRoleName,
} from "../roles/rolePermissionsHelper.js";

const ADMIN_COOKIE_NAME = "mmun_admin_session";
const ADMIN_AUDIT_COOKIE_NAME = "mmun_admin_audit";
const ADMIN_JWT_SCOPE = "mmun_admin";
const ADMIN_AUDIT_JWT_SCOPE = "mmun_admin_audit";
const ADMIN_SESSION_TTL_SECONDS = 60 * 60 * 2; // 2 hours
const ADMIN_AUDIT_TTL_SECONDS = 60 * 10; // 10 minutes
const DEFAULT_GATE_TEMPLATE = "k2#5#1x3*4*3";
const GATE_CHAR_REGEX = /^[a-z0-9]+$/;
const MIN_GATE_LENGTH = 8;
const MAX_GATE_LENGTH = 64;
const HEX_OBJECT_ID_REGEX = /^[0-9a-f]{24}$/;
const GATE_GRACE_WINDOW_MS = 2 * 60 * 1000; // ±2 min rollover tolerance
const DEFAULT_TIMEZONE = "Africa/Nairobi";
const VALID_ROLES = new Set([
  "Student",
  "Class Rep",
  "Lecturer",
  "Official",
  "President",
  "Admin",
  "Founder",
]);
const PRIVILEGED_ROLES = new Set(["Admin", "Founder"]);
const ADMIN_USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,40}$/;

const EPHEMERAL_ADMIN_SECRET = crypto.randomBytes(32).toString("hex");
const revokedJtis = new Map(); // jti -> expiresAtMs
const MAX_REVOKED_JTIS = 5000;

// Quiet per-IP failure counter for non-ObjectId 24-char gate guesses.
// Intentionally does NOT emit 429 or rate-limit headers so scanners cannot fingerprint the route.
const gateProbeFailures = new Map(); // ip -> { count, resetAt }
const MAX_GATE_PROBE_KEYS = 5000;
const GATE_PROBE_LIMIT = 24;
const GATE_PROBE_WINDOW_MS = 10 * 60 * 1000;

export const adminLoginLimiter = createRateLimiter({
  name: "admin_login",
  capacity: 8,
  refillTokens: 4,
  refillIntervalMs: 60 * 1000,
  message: "Too many sign-in attempts. Wait a minute before trying again.",
});

export const adminSetupLimiter = createRateLimiter({
  name: "admin_setup",
  capacity: 5,
  refillTokens: 2,
  refillIntervalMs: 60 * 1000,
  message: "Too many setup attempts. Wait a minute before trying again.",
});

export const adminActionLimiter = createRateLimiter({
  name: "admin_action",
  capacity: 20,
  refillTokens: 12,
  refillIntervalMs: 60 * 1000,
  methods: ["POST", "PATCH", "DELETE"],
  message: "Action rate limit reached. Pause briefly and try again.",
});

function getAdminJwtSecret() {
  return process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET || EPHEMERAL_ADMIN_SECRET;
}

export function getGateTimezone() {
  const configured = String(process.env.ADMIN_GATE_TIMEZONE || DEFAULT_TIMEZONE).trim();
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: configured }).format(new Date());
    return configured;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export const ADMIN_PERMISSION_DEFS = [
  { key: "overview", label: "Overview & Visits", group: "Insights" },
  { key: "analytics", label: "Database Charts", group: "Insights" },
  { key: "deep_query", label: "Deep Query Reports", group: "Insights" },
  { key: "interests", label: "Interests Tracker", group: "Insights" },
  { key: "content_view", label: "Content & Files", group: "Insights" },
  { key: "tmt_manage", label: "Manage TMT Quick Options & Travel", group: "Operations" },
  { key: "push_view", label: "View Push Logs", group: "Messaging" },
  { key: "push_send", label: "Send Direct / Test / Scheduled Push", group: "Messaging" },
  { key: "feedback_view", label: "View Feedback & Applications", group: "Support" },
  { key: "feedback_reply", label: "Reply to User Feedback", group: "Support" },
  { key: "users_view", label: "View Users Directory", group: "Users" },
  { key: "users_role", label: "Change App User Roles (Audit)", group: "Users" },
  { key: "roles_manage", label: "Manage Roles, Permissions & Test Account", group: "Users" },
  { key: "explorer_read", label: "Browse Database Explorer", group: "Database" },
  { key: "explorer_patch", label: "Patch Database Records (Audit)", group: "Database" },
  { key: "system_view", label: "System Diagnostics & Audit Log", group: "Administration" },
  { key: "audit_unlock", label: "Unlock Audit Mode", group: "Administration" },
  { key: "manage_admins", label: "Create & Manage Admin Users (Audit)", group: "Administration" },
];

export const ALL_ADMIN_PERMISSIONS = ADMIN_PERMISSION_DEFS.map((p) => p.key);
const VALID_ADMIN_PERMISSIONS = new Set(ALL_ADMIN_PERMISSIONS);

export const ADMIN_LEVEL_PRESETS = {
  Viewer: ["overview", "analytics", "deep_query", "content_view"],
  Analyst: ["overview", "analytics", "deep_query", "interests", "content_view", "explorer_read"],
  Support: ["overview", "feedback_view", "feedback_reply", "push_view", "push_send", "users_view"],
  Moderator: [
    "overview",
    "analytics",
    "deep_query",
    "users_view",
    "users_role",
    "roles_manage",
    "feedback_view",
    "feedback_reply",
    "content_view",
    "tmt_manage",
    "explorer_read",
    "audit_unlock",
  ],
  Operator: ALL_ADMIN_PERMISSIONS.filter((p) => p !== "manage_admins"),
  "Super Admin": [...ALL_ADMIN_PERMISSIONS],
};
const VALID_ADMIN_LEVELS = new Set([...Object.keys(ADMIN_LEVEL_PRESETS), "Custom"]);

function normalizePermissions(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const raw of list) {
    if (typeof raw !== "string") continue;
    const key = raw.trim();
    if (VALID_ADMIN_PERMISSIONS.has(key)) seen.add(key);
  }
  return ALL_ADMIN_PERMISSIONS.filter((k) => seen.has(k));
}

export function hasPermission(adminSession, perm) {
  if (!adminSession) return false;
  if (adminSession.isRoot) return true;
  return Array.isArray(adminSession.permissions) && adminSession.permissions.includes(perm);
}

export function requirePermission(perm) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ ok: false, error: "Admin session expired or missing." });
    }
    if (hasPermission(req.admin, perm)) {
      return next();
    }
    writeAuditLog({
      event: "permission_denied",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "denied",
      detail: `${req.method} ${req.path} requires permission "${perm}"`,
    });
    return res.status(403).json({
      ok: false,
      error: `Access denied. Your account does not have "${perm}" permission.`,
    });
  };
}

/**
 * Parses compact rotating gate templates such as "k2#5#1x3*4*3":
 *   - letters (a-z / A-Z): exact literal lowercase letter at that position
 *   - digits (0-9+): exact count of random alphanumeric [a-z0-9] filler chars
 *   - '#': day-of-month digit (must appear exactly twice: D1, D2)
 *   - '*': 24-hour clock digit (must appear exactly twice: H1, H2)
 */
export function parseCompactGateTemplate(rawInput) {
  if (typeof rawInput !== "string") return null;
  const raw = rawInput.trim();
  if (!raw || raw.length > 64) return null;

  const slots = [];
  let cursor = 0;
  let dayCount = 0;
  let hourCount = 0;
  let literalCount = 0;

  for (let i = 0; i < raw.length; ) {
    const ch = raw[i];
    if (/[a-zA-Z]/.test(ch)) {
      slots.push({ type: "literal", char: ch.toLowerCase(), index: cursor });
      cursor += 1;
      literalCount += 1;
      i += 1;
    } else if (ch === "#") {
      slots.push({ type: "day", digitIndex: dayCount, index: cursor });
      cursor += 1;
      dayCount += 1;
      i += 1;
    } else if (ch === "*") {
      slots.push({ type: "hour", digitIndex: hourCount, index: cursor });
      cursor += 1;
      hourCount += 1;
      i += 1;
    } else if (/[0-9]/.test(ch)) {
      let end = i + 1;
      while (end < raw.length && /[0-9]/.test(raw[end])) end += 1;
      const gap = Number.parseInt(raw.slice(i, end), 10);
      if (!Number.isFinite(gap) || gap < 1 || gap > 32) return null;
      cursor += gap;
      if (cursor > MAX_GATE_LENGTH) return null;
      i = end;
    } else {
      return null;
    }
  }

  if (dayCount !== 2 || hourCount !== 2 || literalCount < 1) return null;
  if (cursor < MIN_GATE_LENGTH || cursor > MAX_GATE_LENGTH) return null;

  return {
    totalLength: cursor,
    slots,
    literalCount,
    fillerCount: cursor - slots.length,
  };
}

const DEFAULT_PARSED_GATE = parseCompactGateTemplate(DEFAULT_GATE_TEMPLATE);

function getActiveGateConfig() {
  const rawEnv = String(process.env.ADMIN_GATE_TEMPLATE || "").trim();
  if (!rawEnv) {
    return { spec: DEFAULT_PARSED_GATE, isCustom: false, invalidEnv: false };
  }
  const parsed = parseCompactGateTemplate(rawEnv);
  if (parsed) {
    return { spec: parsed, isCustom: true, invalidEnv: false };
  }
  return { spec: DEFAULT_PARSED_GATE, isCustom: false, invalidEnv: true };
}

function getTimePartsInZone(date, timeZone) {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = {};
  for (const item of formatter.formatToParts(date)) {
    if (item.type !== "literal") {
      parts[item.type] = item.value;
    }
  }
  const hour = parts.hour === "24" ? "00" : String(parts.hour || "00").padStart(2, "0");
  const day = String(parts.day || "01").padStart(2, "0");
  const month = String(parts.month || "01").padStart(2, "0");
  const year = String(parts.year || "1970");
  const minute = String(parts.minute || "00").padStart(2, "0");
  const second = String(parts.second || "00").padStart(2, "0");
  return { year, month, day, hour, minute, second, ddhh: `${day}${hour}` };
}

function timingSafeStringEqual(a, b) {
  const bufA = Buffer.from(String(a), "utf8");
  const bufB = Buffer.from(String(b), "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function sha256Buffer(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest();
}

function timingSafeSecretEqual(candidate, expected) {
  return crypto.timingSafeEqual(sha256Buffer(candidate), sha256Buffer(expected));
}

function isGateProbeBlocked(ip) {
  const now = Date.now();
  const entry = gateProbeFailures.get(ip);
  if (!entry) return false;
  if (now > entry.resetAt) {
    gateProbeFailures.delete(ip);
    return false;
  }
  return entry.count >= GATE_PROBE_LIMIT;
}

function recordGateProbeFailure(ip) {
  const now = Date.now();
  if (gateProbeFailures.size >= MAX_GATE_PROBE_KEYS && !gateProbeFailures.has(ip)) {
    const oldest = gateProbeFailures.keys().next().value;
    if (oldest !== undefined) gateProbeFailures.delete(oldest);
  }
  const entry = gateProbeFailures.get(ip);
  if (!entry || now > entry.resetAt) {
    gateProbeFailures.set(ip, { count: 1, resetAt: now + GATE_PROBE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

function isValidGateToken(rawToken, gateSpec = getActiveGateConfig().spec) {
  if (
    typeof rawToken !== "string" ||
    !gateSpec ||
    rawToken.length !== gateSpec.totalLength ||
    !GATE_CHAR_REGEX.test(rawToken)
  ) {
    return false;
  }
  const timeZone = getGateTimezone();
  const nowMs = Date.now();
  const extracted = gateSpec.slots.map((slot) => rawToken[slot.index]).join("");

  const seenDdhh = new Set();
  const sampleOffsets = [0, -GATE_GRACE_WINDOW_MS, GATE_GRACE_WINDOW_MS];

  for (const offset of sampleOffsets) {
    const parts = getTimePartsInZone(new Date(nowMs + offset), timeZone);
    if (seenDdhh.has(parts.ddhh)) continue;
    seenDdhh.add(parts.ddhh);

    const expected = gateSpec.slots
      .map((slot) => {
        if (slot.type === "literal") return slot.char;
        if (slot.type === "day") return parts.day[slot.digitIndex];
        return parts.hour[slot.digitIndex];
      })
      .join("");

    if (timingSafeStringEqual(extracted, expected)) {
      return true;
    }
  }
  return false;
}

export function isAdminFrameProtectionEnabled() {
  const raw = String(process.env.ADMIN_FRAME_PROTECTION ?? "").trim().toLowerCase();
  if (!raw) return true;
  return !["0", "false", "off", "no"].includes(raw);
}

export function setAdminSecurityHeaders(res) {
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive, nosnippet");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (isAdminFrameProtectionEnabled()) {
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
  }
  res.setHeader("X-Content-Type-Options", "nosniff");
}

export function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function getDbStateLabel(state) {
  switch (state) {
    case 0:
      return "Disconnected";
    case 1:
      return "Connected";
    case 2:
      return "Connecting";
    case 3:
      return "Disconnecting";
    default:
      return "Unknown";
  }
}

function isHttpsRequest(req) {
  if (req.secure) return true;
  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  return forwardedProto === "https";
}

function appendConsoleCookie(req, res, name, value, maxAgeSeconds) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "HttpOnly",
    "Path=/",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (maxAgeSeconds <= 0) {
    parts.push("Expires=Thu, 01 Jan 1970 00:00:00 GMT");
  }
  if (isHttpsRequest(req)) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.append("Set-Cookie", parts.join("; "));
}

function setAdminSessionCookie(req, res, token) {
  appendConsoleCookie(req, res, ADMIN_COOKIE_NAME, token, ADMIN_SESSION_TTL_SECONDS);
}

function clearAdminSessionCookie(req, res) {
  appendConsoleCookie(req, res, ADMIN_COOKIE_NAME, "", 0);
}

function setAdminAuditCookie(req, res, token) {
  appendConsoleCookie(req, res, ADMIN_AUDIT_COOKIE_NAME, token, ADMIN_AUDIT_TTL_SECONDS);
}

function clearAdminAuditCookie(req, res) {
  appendConsoleCookie(req, res, ADMIN_AUDIT_COOKIE_NAME, "", 0);
}

export const adminAuditUnlockLimiter = createRateLimiter({
  name: "admin_audit_unlock",
  capacity: 5,
  refillTokens: 1,
  refillIntervalMs: 60 * 1000,
  message: "Too many audit password attempts. Wait a minute before retrying.",
});

function isValidAuditPasscode(candidate) {
  const baseSecret = String(process.env.ADMIN_AUDIT_PASSCODE || "").trim();
  if (!baseSecret || typeof candidate !== "string") return false;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 200) return false;

  const timeZone = getGateTimezone();
  const nowMs = Date.now();
  const seenKeys = new Set();
  const offsets = [0, -GATE_GRACE_WINDOW_MS, GATE_GRACE_WINDOW_MS];

  for (const offset of offsets) {
    const parts = getTimePartsInZone(new Date(nowMs + offset), timeZone);
    const key = `${parts.month}${parts.day}${parts.hour}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    const revHour = `${parts.hour[1]}${parts.hour[0]}`;
    const expected = `${baseSecret}@${parts.month}${parts.day}#${revHour}`;
    if (timingSafeSecretEqual(trimmed, expected)) {
      return true;
    }
  }
  return false;
}

function decodeAuditGrant(req, adminSession) {
  if (!adminSession) return null;
  const raw = req.cookies?.[ADMIN_AUDIT_COOKIE_NAME];
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const payload = jwt.verify(raw.trim(), getAdminJwtSecret(), { algorithms: ["HS256"] });
    if (
      !payload ||
      payload.scope !== ADMIN_AUDIT_JWT_SCOPE ||
      payload.sub !== adminSession.username ||
      payload.sessionJti !== adminSession.jti ||
      isJtiRevoked(payload.jti)
    ) {
      return null;
    }
    const expiresAtMs = Number(payload.exp || 0) * 1000;
    const remainingSeconds = Math.max(0, Math.floor((expiresAtMs - Date.now()) / 1000));
    if (remainingSeconds <= 0) return null;
    return {
      jti: String(payload.jti || ""),
      exp: Number(payload.exp || 0),
      expiresAt: new Date(expiresAtMs).toISOString(),
      remainingSeconds,
    };
  } catch {
    return null;
  }
}

export function requireAuditMode(req, res, next) {
  const grant = decodeAuditGrant(req, req.admin);
  if (!grant) {
    writeAuditLog({
      event: "audit_write_blocked",
      actor: req.admin?.username || "anonymous",
      ip: getClientIp(req),
      status: "denied",
      detail: `${req.method} ${req.path} rejected — Audit Mode locked or expired`,
    });
    return res.status(423).json({
      ok: false,
      auditRequired: true,
      error: "Audit Mode is locked or expired. Unlock Audit Mode to apply changes.",
    });
  }
  req.auditGrant = grant;
  return next();
}

export function getAuditModeStatus(req, res) {
  const configured = Boolean(String(process.env.ADMIN_AUDIT_PASSCODE || "").trim());
  const grant = decodeAuditGrant(req, req.admin);
  if (!grant) {
    return res.json({
      ok: true,
      configured,
      active: false,
      expiresAt: null,
      remainingSeconds: 0,
    });
  }
  return res.json({
    ok: true,
    configured,
    active: true,
    expiresAt: grant.expiresAt,
    remainingSeconds: grant.remainingSeconds,
  });
}

export function handleAuditModeUnlock(req, res) {
  const ip = getClientIp(req);
  if (!hasPermission(req.admin, "audit_unlock")) {
    writeAuditLog({
      event: "audit_mode_unlock",
      actor: req.admin.username,
      ip,
      status: "denied",
      detail: "Account lacks audit_unlock permission",
    });
    return res.status(403).json({
      ok: false,
      error: "Your admin account is not permitted to unlock Audit Mode.",
    });
  }
  const configured = Boolean(String(process.env.ADMIN_AUDIT_PASSCODE || "").trim());
  if (!configured) {
    return res.status(503).json({
      ok: false,
      error: "ADMIN_AUDIT_PASSCODE is not set in server environment secrets.",
    });
  }
  const passcode = req.body?.passcode;
  if (typeof passcode !== "string" || !passcode.trim()) {
    return res.status(400).json({ ok: false, error: "Enter the audit password." });
  }
  if (!isValidAuditPasscode(passcode)) {
    writeAuditLog({
      event: "audit_mode_unlock",
      actor: req.admin.username,
      ip,
      status: "denied",
      detail: "Invalid time-salted audit password",
    });
    return res.status(401).json({ ok: false, error: "Invalid audit password or date/hour code." });
  }

  const jti = crypto.randomBytes(16).toString("hex");
  const token = jwt.sign(
    {
      sub: req.admin.username,
      sessionJti: req.admin.jti,
      scope: ADMIN_AUDIT_JWT_SCOPE,
      jti,
    },
    getAdminJwtSecret(),
    { algorithm: "HS256", expiresIn: ADMIN_AUDIT_TTL_SECONDS },
  );
  setAdminAuditCookie(req, res, token);
  const expiresAt = new Date(Date.now() + ADMIN_AUDIT_TTL_SECONDS * 1000).toISOString();
  writeAuditLog({
    event: "audit_mode_unlock",
    actor: req.admin.username,
    ip,
    status: "ok",
    detail: `Audit Mode armed for 10 minutes (until ${expiresAt})`,
  });
  return res.json({
    ok: true,
    active: true,
    expiresAt,
    remainingSeconds: ADMIN_AUDIT_TTL_SECONDS,
  });
}

export function handleAuditModeLock(req, res) {
  const grant = decodeAuditGrant(req, req.admin);
  if (grant?.jti) {
    revokeJti(grant.jti, grant.exp);
    writeAuditLog({
      event: "audit_mode_lock",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      detail: "Audit Mode closed manually",
    });
  }
  clearAdminAuditCookie(req, res);
  return res.json({ ok: true, active: false, expiresAt: null, remainingSeconds: 0 });
}

function revokeJti(jti, expSeconds) {
  if (!jti) return;
  const now = Date.now();
  if (revokedJtis.size >= MAX_REVOKED_JTIS) {
    for (const [key, expiresAt] of revokedJtis) {
      if (expiresAt <= now) revokedJtis.delete(key);
    }
    if (revokedJtis.size >= MAX_REVOKED_JTIS) {
      const oldest = revokedJtis.keys().next().value;
      if (oldest !== undefined) revokedJtis.delete(oldest);
    }
  }
  const expiresAt = expSeconds ? expSeconds * 1000 : now + ADMIN_SESSION_TTL_SECONDS * 1000;
  revokedJtis.set(jti, expiresAt);
}

function isJtiRevoked(jti) {
  if (!jti) return false;
  const exp = revokedJtis.get(jti);
  if (!exp) return false;
  if (Date.now() > exp) {
    revokedJtis.delete(jti);
    return false;
  }
  return true;
}

function extractAdminToken(req) {
  const authHeader = req.headers?.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = req.cookies?.[ADMIN_COOKIE_NAME];
  if (typeof cookieToken === "string" && cookieToken.trim()) {
    return cookieToken.trim();
  }
  return null;
}

function decodeAdminSession(req) {
  const token = extractAdminToken(req);
  if (!token) return null;
  try {
    const payload = jwt.verify(token, getAdminJwtSecret(), { algorithms: ["HS256"] });
    if (!payload || payload.scope !== ADMIN_JWT_SCOPE || typeof payload.sub !== "string") {
      return null;
    }
    if (isJtiRevoked(payload.jti)) {
      return null;
    }
    const source = typeof payload.source === "string" ? payload.source : "account";
    const isRoot = source === "env" || source === "bootstrap" || source === "user";
    return {
      username: payload.sub,
      role: typeof payload.role === "string" ? payload.role : "Admin",
      source,
      isRoot,
      staffId: typeof payload.staffId === "string" ? payload.staffId : "",
      tokenVersion: typeof payload.tokenVersion === "number" ? payload.tokenVersion : 1,
      permissions: isRoot ? [...ALL_ADMIN_PERMISSIONS] : normalizePermissions(payload.permissions),
      jti: typeof payload.jti === "string" ? payload.jti : "",
      exp: typeof payload.exp === "number" ? payload.exp : 0,
    };
  } catch {
    return null;
  }
}

async function resolveVerifiedAdminSession(req) {
  const session = decodeAdminSession(req);
  if (!session) return null;
  if (session.source !== "staff") {
    return session;
  }
  if (!isDbReady() || !mongoose.Types.ObjectId.isValid(session.staffId)) {
    return null;
  }
  const staff = await AdminUser.findById(session.staffId)
    .select("username level permissions isActive tokenVersion")
    .lean();
  if (!staff || !staff.isActive) return null;
  if (Number(staff.tokenVersion || 1) !== Number(session.tokenVersion || 1)) return null;
  return {
    ...session,
    username: staff.username,
    role: staff.level || "Custom",
    isRoot: false,
    permissions: normalizePermissions(staff.permissions),
  };
}

function signAdminSession({ username, role, source, staffId = "", tokenVersion = 1, permissions = [] }) {
  const jti = crypto.randomBytes(16).toString("hex");
  const isRoot = source === "env" || source === "bootstrap" || source === "user";
  const token = jwt.sign(
    {
      sub: username,
      role,
      source,
      staffId: isRoot ? undefined : staffId,
      tokenVersion: isRoot ? undefined : tokenVersion,
      permissions: isRoot ? undefined : normalizePermissions(permissions),
      scope: ADMIN_JWT_SCOPE,
      jti,
    },
    getAdminJwtSecret(),
    { algorithm: "HS256", expiresIn: ADMIN_SESSION_TTL_SECONDS },
  );
  return { token, jti };
}

export function writeAuditLog({
  event,
  actor = "anonymous",
  ip = "unknown",
  status = "ok",
  collectionName = "",
  documentId = "",
  changes = [],
  detail = "",
}) {
  if (!isDbReady()) return;
  const safeChanges = Array.isArray(changes)
    ? changes.slice(0, 25).map((c) => ({
        field: String(c?.field || "").slice(0, 80),
        before: c?.before ?? null,
        after: c?.after ?? null,
      }))
    : [];
  setImmediate(async () => {
    try {
      await AdminAuditLog.create({
        event: String(event || "event").slice(0, 64),
        actor: String(actor || "anonymous").slice(0, 64),
        ip: String(ip || "unknown").slice(0, 64),
        status: status === "denied" || status === "error" ? status : "ok",
        collectionName: String(collectionName || "").slice(0, 64),
        documentId: String(documentId || "").slice(0, 64),
        changes: safeChanges,
        detail: String(detail || "").slice(0, 500),
      });
    } catch {
      // Never block or crash requests on audit log write failure
    }
  });
}

async function checkNeedsBootstrap() {
  const envPass = String(process.env.ADMIN_PASSCODE || "").trim();
  if (envPass) return false;
  if (!isDbReady()) return false;
  const [credentialExists, privilegedUserExists] = await Promise.all([
    AdminCredential.exists({ singletonKey: "primary" }),
    userModel.exists({ Role: { $in: Array.from(PRIVILEGED_ROLES) } }),
  ]);
  return !credentialExists && !privilegedUserExists;
}

export function verifyAdminGate(req, res, next) {
  const rawToken = req.params?.gateToken;
  const gateConfig = getActiveGateConfig();
  if (
    typeof rawToken !== "string" ||
    rawToken.length !== gateConfig.spec.totalLength ||
    !GATE_CHAR_REGEX.test(rawToken)
  ) {
    return next("route");
  }
  if (!gateConfig.isCustom && HEX_OBJECT_ID_REGEX.test(rawToken)) {
    return next("route");
  }

  const ip = getClientIp(req);
  if (isGateProbeBlocked(ip)) {
    return next("route");
  }

  if (!isValidGateToken(rawToken, gateConfig.spec)) {
    recordGateProbeFailure(ip);
    return next("route");
  }

  setAdminSecurityHeaders(res);
  req.adminGateToken = rawToken;
  return next();
}

export function verifySameOrigin(req, res, next) {
  const method = String(req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return next();
  }

  const expectedHost = String(req.headers["x-forwarded-host"] || req.headers.host || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const originHeader = req.headers.origin;
  let originVerified = false;

  if (typeof originHeader === "string" && originHeader.trim()) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      if (!expectedHost || originHost !== expectedHost) {
        return res.status(403).json({ ok: false, error: "Cross-origin request rejected." });
      }
      originVerified = true;
    } catch {
      return res.status(403).json({ ok: false, error: "Invalid request origin." });
    }
  }

  const hasAjaxHeader =
    String(req.headers["x-requested-with"] || "").toLowerCase() === "xmlhttprequest";

  if (!originVerified && !hasAjaxHeader) {
    return res.status(403).json({ ok: false, error: "Missing request verification header." });
  }

  return next();
}

export async function requireAdminSession(req, res, next) {
  try {
    const session = await resolveVerifiedAdminSession(req);
    if (!session) {
      return res.status(401).json({ ok: false, error: "Admin session expired or missing." });
    }
    req.admin = session;
    return next();
  } catch (err) {
    console.error("Admin session check error:", err.message);
    return res.status(500).json({ ok: false, error: "Unable to verify admin session." });
  }
}

export async function renderAdminEntry(req, res) {
  try {
    const basePath = `/${req.adminGateToken}`;
    const timeZone = getGateTimezone();
    const parts = getTimePartsInZone(new Date(), timeZone);
    const serverClock = `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${timeZone}`;
    const session = await resolveVerifiedAdminSession(req);

    if (session) {
      return res.render("admin", {
        basePath,
        adminUsername: session.username,
        adminRole: session.role,
        adminIsRoot: Boolean(session.isRoot),
        adminPermissionsJson: JSON.stringify(session.permissions || []),
        timeZone,
        serverClock,
      });
    }

    const needsBootstrap = await checkNeedsBootstrap();
    return res.render("adminLogin", {
      basePath,
      timeZone,
      serverClock,
      needsBootstrap,
      dbReady: isDbReady(),
    });
  } catch (err) {
    console.error("Admin render error:", err.message);
    return res.status(500).send("Unable to load console right now.");
  }
}

export async function handleAdminSetup(req, res) {
  try {
    const ip = getClientIp(req);
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is not connected yet." });
    }
    const needsBootstrap = await checkNeedsBootstrap();
    if (!needsBootstrap) {
      writeAuditLog({
        event: "admin_setup",
        ip,
        status: "denied",
        detail: "Bootstrap attempted after admin already configured",
      });
      return res.status(403).json({ ok: false, error: "Admin setup is already locked." });
    }

    const { username, password } = req.body || {};
    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ ok: false, error: "Username and password must be text." });
    }
    const cleanUsername = username.trim();
    if (!ADMIN_USERNAME_REGEX.test(cleanUsername)) {
      return res.status(400).json({
        ok: false,
        error: "Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).",
      });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({
        ok: false,
        error: "Passcode must be between 10 and 128 characters.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    try {
      await AdminCredential.create({
        singletonKey: "primary",
        username: cleanUsername,
        passwordHash,
        claimedByIp: ip,
      });
    } catch (createErr) {
      if (createErr?.code === 11000) {
        return res.status(403).json({ ok: false, error: "Admin setup is already locked." });
      }
      throw createErr;
    }

    const { token } = signAdminSession({
      username: cleanUsername,
      role: "Founder",
      source: "bootstrap",
    });
    setAdminSessionCookie(req, res, token);
    writeAuditLog({
      event: "admin_setup",
      actor: cleanUsername,
      ip,
      status: "ok",
      detail: "Primary admin credential initialized",
    });
    return res.status(201).json({
      ok: true,
      token,
      admin: { username: cleanUsername, role: "Founder" },
    });
  } catch (err) {
    console.error("Admin setup error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to initialize admin credential." });
  }
}

export async function handleAdminLogin(req, res) {
  try {
    const ip = getClientIp(req);
    const { username, password } = req.body || {};
    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ ok: false, error: "Username and password are required." });
    }
    const cleanUsername = username.trim();
    if (!cleanUsername || !password || cleanUsername.length > 80 || password.length > 160) {
      return res.status(400).json({ ok: false, error: "Invalid credentials." });
    }

    // 1. Environment-configured admin credentials (highest priority; works even while DB warms up)
    const envPasscode = String(process.env.ADMIN_PASSCODE || "");
    const envUsername = String(process.env.ADMIN_USERNAME || "admin").trim();
    if (envPasscode.length > 0) {
      const userMatches = timingSafeSecretEqual(
        cleanUsername.toLowerCase(),
        envUsername.toLowerCase(),
      );
      const passMatches = timingSafeSecretEqual(password, envPasscode);
      if (userMatches && passMatches) {
        const { token } = signAdminSession({
          username: envUsername,
          role: "Admin",
          source: "env",
        });
        setAdminSessionCookie(req, res, token);
        writeAuditLog({
          event: "admin_login",
          actor: envUsername,
          ip,
          status: "ok",
          detail: "Signed in via configured environment credential",
        });
        return res.json({ ok: true, token, admin: { username: envUsername, role: "Admin" } });
      }
    }

    // 2. Database-backed Admin / Founder account or claimed bootstrap credential
    if (isDbReady()) {
      const escapedUser = escapeRegex(cleanUsername);
      const user = await userModel
        .findOne({
          username: new RegExp(`^${escapedUser}$`, "i"),
          Role: { $in: Array.from(PRIVILEGED_ROLES) },
        })
        .select("username password Role")
        .lean();

      if (user && typeof user.password === "string" && user.password.length > 0) {
        const matched = await bcrypt.compare(password, user.password);
        if (matched) {
          const loginNow = new Date();
          userModel
            .updateOne({ _id: user._id }, { $set: { lastLogin: loginNow, lastSeen: loginNow } })
            .catch(() => {});
          const { token } = signAdminSession({
            username: user.username,
            role: user.Role || "Admin",
            source: "user",
          });
          setAdminSessionCookie(req, res, token);
          writeAuditLog({
            event: "admin_login",
            actor: user.username,
            ip,
            status: "ok",
            detail: `Signed in via MMUN ${user.Role} account`,
          });
          return res.json({
            ok: true,
            token,
            admin: { username: user.username, role: user.Role || "Admin" },
          });
        }
      }

      if (!envPasscode) {
        const primaryCred = await AdminCredential.findOne({ singletonKey: "primary" }).lean();
        if (primaryCred) {
          const userMatch = timingSafeSecretEqual(
            cleanUsername.toLowerCase(),
            String(primaryCred.username || "").toLowerCase(),
          );
          const passMatch = await bcrypt.compare(password, primaryCred.passwordHash);
          if (userMatch && passMatch) {
            const { token } = signAdminSession({
              username: primaryCred.username,
              role: "Founder",
              source: "bootstrap",
            });
            setAdminSessionCookie(req, res, token);
            writeAuditLog({
              event: "admin_login",
              actor: primaryCred.username,
              ip,
              status: "ok",
              detail: "Signed in via primary admin credential",
            });
            return res.json({
              ok: true,
              token,
              admin: { username: primaryCred.username, role: "Founder" },
            });
          }
        }
      }

      // 3. Delegated AdminUser accounts created inside Audit Mode
      const staff = await AdminUser.findOne({ usernameLower: cleanUsername.toLowerCase() })
        .select("+passwordHash username level permissions isActive tokenVersion")
        .lean();
      if (staff && typeof staff.passwordHash === "string" && staff.passwordHash.length > 0) {
        const staffPassMatch = await bcrypt.compare(password, staff.passwordHash);
        if (staffPassMatch) {
          if (!staff.isActive) {
            writeAuditLog({
              event: "admin_login",
              actor: staff.username,
              ip,
              status: "denied",
              detail: "Delegated admin account is disabled",
            });
            return res.status(401).json({ ok: false, error: "This admin account has been disabled." });
          }
          const perms = normalizePermissions(staff.permissions);
          AdminUser.updateOne({ _id: staff._id }, { $set: { lastLogin: new Date() } }).catch(() => {});
          const { token } = signAdminSession({
            username: staff.username,
            role: staff.level || "Custom",
            source: "staff",
            staffId: String(staff._id),
            tokenVersion: Number(staff.tokenVersion || 1),
            permissions: perms,
          });
          setAdminSessionCookie(req, res, token);
          writeAuditLog({
            event: "admin_login",
            actor: staff.username,
            ip,
            status: "ok",
            detail: `Signed in as delegated ${staff.level} (${perms.length} permissions)`,
          });
          return res.json({
            ok: true,
            token,
            admin: { username: staff.username, role: staff.level || "Custom", permissions: perms },
          });
        }
      }
    }

    writeAuditLog({
      event: "admin_login",
      actor: cleanUsername.slice(0, 48),
      ip,
      status: "denied",
      detail: "Invalid username, passcode, or insufficient role",
    });
    return res.status(401).json({ ok: false, error: "Invalid credentials." });
  } catch (err) {
    console.error("Admin login error:", err.message);
    return res.status(500).json({ ok: false, error: "Authentication error. Try again." });
  }
}

export function handleAdminLogout(req, res) {
  const session = decodeAdminSession(req);
  if (session) {
    const grant = decodeAuditGrant(req, session);
    if (grant?.jti) revokeJti(grant.jti, grant.exp);
    if (session.jti) {
      revokeJti(session.jti, session.exp);
      writeAuditLog({
        event: "admin_logout",
        actor: session.username,
        ip: getClientIp(req),
        status: "ok",
        detail: "Session terminated",
      });
    }
  }
  clearAdminAuditCookie(req, res);
  clearAdminSessionCookie(req, res);
  return res.json({ ok: true });
}

export function buildDateRangeKeys(days, timeZone) {
  const keys = [];
  const labelFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    month: "short",
    day: "numeric",
  });
  const weekdayFmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
  });
  const now = new Date();
  for (let i = 0; i < days; i += 1) {
    const sample = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const parts = getTimePartsInZone(sample, timeZone);
    const key = `${parts.year}-${parts.month}-${parts.day}`;
    if (!keys.some((k) => k.date === key)) {
      keys.push({
        date: key,
        label: labelFmt.format(sample),
        weekday: weekdayFmt.format(sample),
      });
    }
  }
  return keys;
}

export function clampInt(raw, fallback, min, max) {
  const n = Number.parseInt(String(raw ?? ""), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

async function aggregateDailyCount(model, dateField, cutoff, timeZone, useIdFallback = true) {
  const expr = useIdFallback ? { $ifNull: [`$${dateField}`, { $toDate: "$_id" }] } : `$${dateField}`;
  const rows = await model.aggregate([
    { $addFields: { _d: expr } },
    { $match: { _d: { $gte: cutoff } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$_d", timezone: timeZone } },
        count: { $sum: 1 },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, r.count]));
}

export async function getAdminOverview(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const timeZone = getGateTimezone();
    const rawDays = clampInt(req.query?.days, 14, 7, 90);
    const days = rawDays <= 7 ? 7 : rawDays <= 14 ? 14 : rawDays <= 30 ? 30 : 90;
    const cutoff = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);
    const weekCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      androidDevices,
      webDevices,
      weekLogins,
      weekActive,
      totalPushDispatches,
      totalPosts,
      totalFiles,
      totalInterests,
      totalDms,
      totalGroupMsgs,
      totalArenas,
      totalAnnouncements,
      totalFeedback,
      unrepliedFeedback,
      totalApplications,
      pendingApplications,
      pushSummaryAgg,
      loginBuckets,
      activeBuckets,
      updatedBuckets,
      signupBuckets,
      postsBuckets,
      dmBuckets,
      groupMsgBuckets,
      interestsBuckets,
      filesBuckets,
      announcementsBuckets,
      recentLogins,
    ] = await Promise.all([
      userModel.countDocuments({}),
      userModel.countDocuments({ fcmToken: { $type: "string", $ne: "" } }),
      userModel.countDocuments({ "webFcmTokens.0": { $exists: true } }),
      userModel.countDocuments({ lastLogin: { $gte: weekCutoff } }),
      userModel.countDocuments({
        $or: [{ lastLogin: { $gte: weekCutoff } }, { lastSeen: { $gte: weekCutoff } }],
      }),
      PushDeliveryLog.countDocuments({}),
      Posts.countDocuments({}),
      StudyFile.countDocuments({}),
      interests.countDocuments({}),
      Messages.countDocuments({}),
      groupMessages.countDocuments({}),
      Arena.countDocuments({}),
      Announcement.countDocuments({}),
      feedback.countDocuments({}),
      feedback.countDocuments({
        repliedAt: null,
        ownOopinion: { $nin: [null, "", "null"] },
      }),
      Application.countDocuments({}),
      Application.countDocuments({ status: "pending" }),
      PushDeliveryLog.aggregate([
        {
          $group: {
            _id: null,
            androidDelivered: { $sum: "$androidDelivered" },
            androidFailed: { $sum: "$androidFailed" },
            webDelivered: { $sum: "$webDelivered" },
            webFailed: { $sum: "$webFailed" },
            sentCount: { $sum: "$sentCount" },
            totalTokens: { $sum: "$totalTokens" },
          },
        },
      ]),
      aggregateDailyCount(userModel, "lastLogin", cutoff, timeZone, false),
      userModel.aggregate([
        {
          $addFields: {
            effectiveVisit: {
              $cond: [
                { $and: [{ $ne: ["$lastLogin", null] }, { $ne: ["$lastSeen", null] }] },
                { $cond: [{ $gte: ["$lastLogin", "$lastSeen"] }, "$lastLogin", "$lastSeen"] },
                { $ifNull: ["$lastLogin", "$lastSeen"] },
              ],
            },
          },
        },
        { $match: { effectiveVisit: { $gte: cutoff } } },
        {
          $group: {
            _id: {
              $dateToString: { format: "%Y-%m-%d", date: "$effectiveVisit", timezone: timeZone },
            },
            count: { $sum: 1 },
          },
        },
      ]).then((rows) => new Map(rows.map((r) => [r._id, r.count]))),
      aggregateDailyCount(userModel, "updatedAt", cutoff, timeZone, false),
      aggregateDailyCount(userModel, "createdAt", cutoff, timeZone, true),
      aggregateDailyCount(Posts, "date", cutoff, timeZone, true),
      aggregateDailyCount(Messages, "createdAt", cutoff, timeZone, true),
      aggregateDailyCount(groupMessages, "createdAt", cutoff, timeZone, true),
      aggregateDailyCount(interests, "createdAt", cutoff, timeZone, true),
      aggregateDailyCount(StudyFile, "createdAt", cutoff, timeZone, true),
      aggregateDailyCount(Announcement, "createdAt", cutoff, timeZone, true),
      userModel
        .find({
          $or: [{ lastSeen: { $ne: null } }, { lastLogin: { $ne: null } }, { updatedAt: { $ne: null } }],
        })
        .sort({ lastSeen: -1, lastLogin: -1, updatedAt: -1 })
        .limit(15)
        .select("username Role email fcmToken webFcmTokens lastLogin lastSeen updatedAt createdAt")
        .lean(),
    ]);

    const rangeKeys = buildDateRangeKeys(days, timeZone); // newest -> oldest
    let runningTotal = totalUsers;
    const dailyVisits = rangeKeys.map(({ date, label, weekday }) => {
      const loginVisits = loginBuckets.get(date) || 0;
      const activeVisits = activeBuckets.get(date) || 0;
      const updatedAccounts = updatedBuckets.get(date) || 0;
      const newSignups = signupBuckets.get(date) || 0;
      const cumulativeUsers = Math.max(0, runningTotal);
      runningTotal -= newSignups;
      const sharePct = totalUsers > 0 ? Number(((activeVisits / totalUsers) * 100).toFixed(1)) : 0;
      return {
        date,
        label: `${weekday}, ${label}`,
        shortLabel: label,
        loginVisits,
        activeVisits,
        updatedAccounts,
        newSignups,
        cumulativeUsers,
        sharePct,
      };
    });

    const dailyActivity = [...rangeKeys].reverse().map(({ date, label }) => ({
      date,
      label,
      posts: postsBuckets.get(date) || 0,
      dms: dmBuckets.get(date) || 0,
      groupMsgs: groupMsgBuckets.get(date) || 0,
      interests: interestsBuckets.get(date) || 0,
      files: filesBuckets.get(date) || 0,
      announcements: announcementsBuckets.get(date) || 0,
    }));

    const todayRow = dailyVisits[0] || {
      loginVisits: 0,
      activeVisits: 0,
      updatedAccounts: 0,
      newSignups: 0,
    };
    const pushTotals = pushSummaryAgg[0] || {
      androidDelivered: 0,
      androidFailed: 0,
      webDelivered: 0,
      webFailed: 0,
      sentCount: 0,
      totalTokens: 0,
    };

    const parts = getTimePartsInZone(new Date(), timeZone);
    return res.json({
      ok: true,
      timeZone,
      days,
      serverClock: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ${timeZone}`,
      summary: {
        totalUsers,
        todayLogins: todayRow.loginVisits,
        todayActive: todayRow.activeVisits,
        todayUpdated: todayRow.updatedAccounts,
        todaySignups: todayRow.newSignups,
        weekLogins,
        weekActive,
        androidDevices,
        webDevices,
        totalPushDispatches,
        androidDelivered: pushTotals.androidDelivered,
        androidFailed: pushTotals.androidFailed,
        webDelivered: pushTotals.webDelivered,
        webFailed: pushTotals.webFailed,
        totalPosts,
        totalFiles,
        totalInterests,
        totalMessages: totalDms + totalGroupMsgs,
        totalDms,
        totalGroupMsgs,
        totalArenas,
        totalAnnouncements,
        totalFeedback,
        unrepliedFeedback,
        totalApplications,
        pendingApplications,
        firebaseReady: isFirebasePushReady(),
      },
      dailyVisits,
      dailyActivity,
      recentLogins: recentLogins.map((u) => ({
        username: u.username || "",
        role: u.Role || "Student",
        email: u.email || "",
        hasAndroid: typeof u.fcmToken === "string" && u.fcmToken.trim().length > 0,
        webTokenCount: Array.isArray(u.webFcmTokens) ? u.webFcmTokens.length : 0,
        lastLogin: u.lastLogin || null,
        lastSeen: u.lastSeen || null,
        updatedAt: u.updatedAt || null,
      })),
    });
  } catch (err) {
    console.error("Admin overview error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load overview metrics." });
  }
}

export async function getAdminPushLogs(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const days = clampInt(req.query?.days, 30, 1, 90);
    const typeFilter = typeof req.query?.type === "string" ? req.query.type.trim() : "";
    const statusFilter = typeof req.query?.status === "string" ? req.query.status.trim() : "";
    const queryText = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 80) : "";

    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    const filter = { createdAt: { $gte: since } };

    if (typeFilter && typeFilter !== "all" && /^[a-z0-9_-]{1,24}$/i.test(typeFilter)) {
      filter.type = typeFilter;
    }
    if (statusFilter === "delivered") {
      filter.sentCount = { $gt: 0 };
    } else if (statusFilter === "failed") {
      filter.failureCount = { $gt: 0 };
    } else if (statusFilter === "android") {
      filter.androidTargeted = { $gt: 0 };
    } else if (statusFilter === "web") {
      filter.webTargeted = { $gt: 0 };
    }
    if (queryText) {
      const rx = new RegExp(escapeRegex(queryText), "i");
      filter.$or = [{ title: rx }, { message: rx }, { type: rx }, { errorSummary: rx }];
    }

    const timeZone = getGateTimezone();
    const [totalsAgg, timelineAgg, distinctTypes, logs, usersWithAndroid, webStatsAgg] = await Promise.all([
      PushDeliveryLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: null,
            dispatches: { $sum: 1 },
            totalTokens: { $sum: "$totalTokens" },
            sentCount: { $sum: "$sentCount" },
            failureCount: { $sum: "$failureCount" },
            staleCount: { $sum: "$staleCount" },
            androidTargeted: { $sum: "$androidTargeted" },
            androidDelivered: { $sum: "$androidDelivered" },
            androidFailed: { $sum: "$androidFailed" },
            webTargeted: { $sum: "$webTargeted" },
            webDelivered: { $sum: "$webDelivered" },
            webFailed: { $sum: "$webFailed" },
            unknownDelivered: { $sum: "$unknownDelivered" },
            unknownFailed: { $sum: "$unknownFailed" },
          },
        },
      ]),
      PushDeliveryLog.aggregate([
        { $match: { createdAt: { $gte: since } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: timeZone } },
            dispatches: { $sum: 1 },
            androidDelivered: { $sum: "$androidDelivered" },
            androidFailed: { $sum: "$androidFailed" },
            webDelivered: { $sum: "$webDelivered" },
            webFailed: { $sum: "$webFailed" },
          },
        },
      ]),
      PushDeliveryLog.distinct("type"),
      PushDeliveryLog.find(filter).sort({ createdAt: -1 }).limit(60).lean(),
      userModel.countDocuments({ fcmToken: { $type: "string", $ne: "" } }),
      userModel.aggregate([
        { $match: { "webFcmTokens.0": { $exists: true } } },
        {
          $group: {
            _id: null,
            usersWithWeb: { $sum: 1 },
            totalWebTokens: { $sum: { $size: "$webFcmTokens" } },
          },
        },
      ]),
    ]);

    const timelineMap = new Map(timelineAgg.map((r) => [r._id, r]));
    const rangeDays = days <= 1 ? 1 : days;
    const timeline = buildDateRangeKeys(rangeDays, timeZone)
      .reverse()
      .map(({ date, label }) => {
        const hit = timelineMap.get(date);
        return {
          date,
          label,
          dispatches: hit?.dispatches || 0,
          androidDelivered: hit?.androidDelivered || 0,
          androidFailed: hit?.androidFailed || 0,
          webDelivered: hit?.webDelivered || 0,
          webFailed: hit?.webFailed || 0,
        };
      });

    const t = totalsAgg[0] || {
      dispatches: 0,
      totalTokens: 0,
      sentCount: 0,
      failureCount: 0,
      staleCount: 0,
      androidTargeted: 0,
      androidDelivered: 0,
      androidFailed: 0,
      webTargeted: 0,
      webDelivered: 0,
      webFailed: 0,
      unknownDelivered: 0,
      unknownFailed: 0,
    };
    const webStats = webStatsAgg[0] || { usersWithWeb: 0, totalWebTokens: 0 };
    const deliveryRatePct =
      t.totalTokens > 0 ? Number(((t.sentCount / t.totalTokens) * 100).toFixed(1)) : 0;
    const androidRatePct =
      t.androidTargeted > 0
        ? Number(((t.androidDelivered / t.androidTargeted) * 100).toFixed(1))
        : 0;
    const webRatePct =
      t.webTargeted > 0 ? Number(((t.webDelivered / t.webTargeted) * 100).toFixed(1)) : 0;

    return res.json({
      ok: true,
      days,
      firebaseReady: isFirebasePushReady(),
      pushStatus: getFirebasePushStatus(),
      types: distinctTypes.filter((x) => typeof x === "string" && x).sort(),
      devices: {
        usersWithAndroid,
        usersWithWeb: webStats.usersWithWeb,
        totalWebTokens: webStats.totalWebTokens,
      },
      totals: {
        ...t,
        deliveryRatePct,
        androidRatePct,
        webRatePct,
      },
      timeline,
      logs: logs.map((row) => ({
        id: String(row._id),
        type: row.type || "msg",
        title: row.title || "",
        message: row.message || "",
        redirectUrl: row.redirectUrl || "",
        totalTokens: row.totalTokens || 0,
        sentCount: row.sentCount || 0,
        failureCount: row.failureCount || 0,
        staleCount: row.staleCount || 0,
        androidTargeted: row.androidTargeted || 0,
        androidDelivered: row.androidDelivered || 0,
        androidFailed: row.androidFailed || 0,
        webTargeted: row.webTargeted || 0,
        webDelivered: row.webDelivered || 0,
        webFailed: row.webFailed || 0,
        unknownDelivered: row.unknownDelivered || 0,
        unknownFailed: row.unknownFailed || 0,
        errorSummary: row.errorSummary || "",
        androidErrorSummary: row.androidErrorSummary || "",
        webErrorSummary: row.webErrorSummary || "",
        errorBreakdown: Array.isArray(row.errorBreakdown) ? row.errorBreakdown : [],
        createdAt: row.createdAt || null,
      })),
    });
  } catch (err) {
    console.error("Admin push logs error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load push delivery logs." });
  }
}

export async function triggerScheduledPush(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const ignoreQuietHours = Boolean(req.body?.ignoreQuietHours);
    const result = await dispatchScheduledMarketingNotification({ ignoreQuietHours });
    writeAuditLog({
      event: "push_dispatch_scheduled",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      detail: `ignoreQuietHours=${ignoreQuietHours} result=${JSON.stringify(result || {}).slice(0, 180)}`,
    });
    return res.json({ ok: true, result });
  } catch (err) {
    writeAuditLog({
      event: "push_dispatch_scheduled",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "error",
      detail: err.message,
    });
    return res.status(500).json({ ok: false, error: "Scheduled push dispatch failed." });
  }
}

export async function triggerTestPush(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const rawUsername = req.body?.username;
    if (typeof rawUsername !== "string" || !rawUsername.trim()) {
      return res.status(400).json({ ok: false, error: "Target username is required." });
    }
    const targetUsername = rawUsername.trim().slice(0, 64);
    const user = await userModel
      .findOne({ username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") })
      .select("username fcmToken webFcmTokens")
      .lean();
    if (!user) {
      return res.status(404).json({ ok: false, error: "User not found." });
    }
    const result = await sendPreferenceTestPush(user.username);
    writeAuditLog({
      event: "push_send_test",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      detail: `target=${user.username} sent=${result?.sentCount ?? 0} failed=${result?.failureCount ?? 0}`,
    });
    return res.json({ ok: true, target: user.username, result });
  } catch (err) {
    writeAuditLog({
      event: "push_send_test",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "error",
      detail: err.message,
    });
    return res.status(500).json({ ok: false, error: "Failed to send test push." });
  }
}

export async function triggerDirectPush(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const { username, title, message, redirectUrl } = req.body || {};
    if (typeof username !== "string" || typeof message !== "string") {
      return res.status(400).json({ ok: false, error: "Username and message are required." });
    }
    const cleanUser = username.trim().slice(0, 64);
    const cleanTitle =
      typeof title === "string" && title.trim()
        ? title.trim().slice(0, 120)
        : "Message from MMUN Team";
    const cleanMessage = message.trim().slice(0, 400);
    if (!cleanUser || cleanMessage.length < 2) {
      return res.status(400).json({ ok: false, error: "Provide a username and message (min 2 chars)." });
    }
    const safeUrl =
      typeof redirectUrl === "string" && redirectUrl.startsWith("/") && !redirectUrl.startsWith("//")
        ? redirectUrl.trim().slice(0, 200)
        : "/notics";

    const user = await userModel
      .findOne({ username: new RegExp(`^${escapeRegex(cleanUser)}$`, "i") })
      .select("username")
      .lean();
    if (!user) {
      return res.status(404).json({ ok: false, error: "User not found." });
    }

    const delivery = await sendAdminDirectNotification({
      username: user.username,
      title: cleanTitle,
      message: cleanMessage,
      redirectUrl: safeUrl,
      adminUsername: req.admin.username,
    });
    writeAuditLog({
      event: "push_send_direct",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: delivery.pushed > 0 ? "ok" : "warn",
      detail: `target=${user.username} created=${delivery.created} pushed=${delivery.pushed}${delivery.reason ? ` reason=${delivery.reason}` : ""}`,
    });
    return res.json({ ok: true, target: user.username, delivery });
  } catch (err) {
    console.error("Admin direct push error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to send notification." });
  }
}

export async function triggerGroupTargetedPush(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }

    const body = req.body && typeof req.body === "object" ? req.body : {};
    const audience = sanitizeTargetAudience(body.targetAudience || {});
    const hasFilter =
      audience.roles.length > 0 ||
      audience.years.length > 0 ||
      audience.courses.length > 0 ||
      audience.institutions.length > 0 ||
      audience.genders.length > 0 ||
      audience.usernames.length > 0;

    if (!hasFilter && body.confirmAllUsers !== true) {
      return res.status(400).json({
        ok: false,
        error: "Select at least one group filter (role, year, course, institution, gender, or username) before sending.",
      });
    }

    const rawTitle = typeof body.title === "string" ? body.title.trim() : "";
    const rawMessage = typeof body.message === "string" ? body.message.trim() : "";
    const cleanTitle = rawTitle ? rawTitle.slice(0, 120) : "Update from MMUN Team";
    const cleanMessage = rawMessage.slice(0, 400);

    if (body.previewOnly === true) {
      const reach = await estimateCohortReach(audience);
      return res.json({ ok: true, previewOnly: true, audience, ...reach });
    }

    if (cleanMessage.length < 2) {
      return res.status(400).json({ ok: false, error: "Please enter a message (at least 2 characters)." });
    }

    const safePath = sanitizeInternalPath(body.redirectUrl, "/notics");
    const absTargetUrl = resolveAbsoluteUrl(safePath);
    const rawBanner = typeof body.bannerImage === "string" ? body.bannerImage.trim() : "";
    const safeBanner = rawBanner ? sanitizeBannerImageUrl(rawBanner, "") : "";
    const pushImages = safeBanner ? [resolveAbsoluteUrl(safeBanner)] : [];
    const isHeadsUp = body.isHeadsUp !== false;
    const alsoSaveInAppNotic = body.alsoSaveInAppNotic !== false;

    const filter = buildCohortUserQuery(audience, { requirePushToken: false });
    const matchedUsers = await userModel
      .find(filter)
      .select("_id username fcmToken webFcmTokens")
      .limit(5000)
      .lean();

    if (!matchedUsers.length) {
      return res.status(404).json({
        ok: false,
        error: "No users matched your selected group filters.",
      });
    }

    const summaryParts = [];
    if (audience.roles.length) summaryParts.push(`roles=${audience.roles.join("/")}`);
    if (audience.years.length) summaryParts.push(`years=${audience.years.join("/")}`);
    if (audience.courses.length) summaryParts.push(`courses=${audience.courses.join("/")}`);
    if (audience.institutions.length) summaryParts.push(`inst=${audience.institutions.join("/")}`);
    if (audience.genders.length) summaryParts.push(`gender=${audience.genders.join("/")}`);
    if (audience.usernames.length) summaryParts.push(`users=${audience.usernames.slice(0, 5).join(",")}`);
    const targetSummary = summaryParts.join(" · ") || "all users";

    const io = req.app?.get("io") || null;
    const BATCH_SIZE = 250;
    let totalCreated = 0;
    let totalTokens = 0;
    let totalSent = 0;
    let totalFailed = 0;
    let totalStale = 0;
    let pushError = "";
    const pushErrorCodes = new Set();

    for (let i = 0; i < matchedUsers.length; i += BATCH_SIZE) {
      const batch = matchedUsers.slice(i, i + BATCH_SIZE);

      if (alsoSaveInAppNotic) {
        const noticDocs = batch.map((u) => ({
          username: u.username,
          description: cleanTitle,
          recipientUsername: u.username,
          group: "activity",
          channel: "notics",
          catchyTag: "CAMPUS UPDATE:",
          kindLabel: "MMUN Team",
          kindMod: "is-admin",
          actor: "MMUN Team",
          actorAvatar: safeBanner || "/Assets/media/MMUNlogo_production.png",
          headline: cleanTitle,
          body: cleanMessage,
          mediaImage: safeBanner || "",
          targetType: "notics",
          targetId: "",
          targetUrl: safePath,
          unread: true,
        }));

        const inserted = await Notic.insertMany(noticDocs, { ordered: false }).catch((err) => {
          console.warn("[AdminGroupPush] Notic insertMany warning:", err.message);
          return [];
        });
        totalCreated += inserted.length;

        if (io && inserted.length) {
          for (const doc of inserted) {
            io.to(`user:${String(doc.recipientUsername).toLowerCase()}`).emit("new_notic", {
              id: String(doc._id),
              group: doc.group,
              channel: doc.channel,
              catchyTag: doc.catchyTag,
              kindLabel: doc.kindLabel,
              kindMod: doc.kindMod,
              actor: doc.actor,
              headline: doc.headline,
              body: doc.body,
              timeLabel: "Just now",
              createdAt: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
              avatar: doc.actorAvatar,
              mediaImage: doc.mediaImage,
              targetType: doc.targetType,
              targetId: doc.targetId,
              targetUrl: doc.targetUrl,
              unread: true,
            });
          }
        }
      }

      const tokenSet = new Set();
      for (const u of batch) {
        for (const t of getUserPushTokens(u)) {
          if (t) tokenSet.add(t);
        }
      }
      const tokens = [...tokenSet];
      if (tokens.length) {
        const pushRes = await sendBatchPushNotification({
          type: "admin_group",
          tokens,
          title: cleanTitle,
          message: cleanMessage,
          redirectUrl: absTargetUrl,
          isHeadsUp,
          images: pushImages,
        });
        totalTokens += Number(pushRes?.totalTokens || 0);
        totalSent += Number(pushRes?.sentCount || 0);
        totalFailed += Number(pushRes?.failureCount || 0);
        totalStale += Number(pushRes?.staleCount || 0);
        if (!pushError && pushRes?.error) pushError = pushRes.error;
        if (Array.isArray(pushRes?.errorCodes)) {
          pushRes.errorCodes.forEach((c) => pushErrorCodes.add(c));
        }
      }
    }

    const pushStatus = getFirebasePushStatus();
    let pushReason = "";
    if (totalSent === 0) {
      if (!pushStatus.ready) {
        pushReason = `Push SDK not ready: ${pushStatus.error || "FIREBASE_SERVICE_ACCOUNT is not configured."}`;
      } else if (pushError) {
        pushReason = `Push failed: ${pushError}${totalStale > 0 ? ` (${totalStale} stale token(s) pruned)` : ""}`;
      } else if (totalTokens === 0) {
        pushReason = "No matched users have a registered Android or Web push token.";
      }
    } else if (totalFailed > 0 && pushError) {
      pushReason = `${totalFailed} device(s) failed: ${pushError}${totalStale > 0 ? ` (${totalStale} stale pruned)` : ""}`;
    }

    writeAuditLog({
      event: "push_send_group",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: totalSent > 0 || totalTokens === 0 ? "ok" : "warn",
      detail: `${targetSummary} matched=${matchedUsers.length} notics=${totalCreated} sent=${totalSent} fail=${totalFailed}${pushReason ? ` reason=${pushReason}` : ""}`,
    });

    return res.json({
      ok: true,
      targetSummary,
      matchedUsers: matchedUsers.length,
      inAppCreated: totalCreated,
      totalTokens,
      sentCount: totalSent,
      failureCount: totalFailed,
      staleCount: totalStale,
      pushReady: pushStatus.ready,
      pushError: pushError || (!pushStatus.ready ? (pushStatus.error || "") : ""),
      pushErrorCodes: [...pushErrorCodes],
      pushReason,
    });
  } catch (err) {
    console.error("Admin group push error:", err.message);
    writeAuditLog({
      event: "push_send_group",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "error",
      detail: err.message,
    });
    return res.status(500).json({ ok: false, error: "Failed to send targeted group push." });
  }
}

export async function getAdminUsers(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const queryText = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const roleFilter = typeof req.query?.role === "string" ? req.query.role.trim() : "all";
    const pushFilter = typeof req.query?.push === "string" ? req.query.push.trim() : "all";
    const sortKey = typeof req.query?.sort === "string" ? req.query.sort.trim() : "lastLogin";
    const page = clampInt(req.query?.page, 1, 1, 500);
    const limit = 50;
    const skip = (page - 1) * limit;

    const dbRoles = await getRoleNamesForAdmin();
    const roleOptionsSet = new Set([...Array.from(VALID_ROLES), ...dbRoles]);

    const filter = {};
    if (queryText) {
      const rx = new RegExp(escapeRegex(queryText), "i");
      filter.$or = [{ username: rx }, { email: rx }, { name: rx }, { fullName: rx }];
    }
    if (roleFilter !== "all" && roleOptionsSet.has(roleFilter)) {
      filter.Role = roleFilter;
    }
    if (pushFilter === "android") {
      filter.fcmToken = { $type: "string", $ne: "" };
    } else if (pushFilter === "web") {
      filter["webFcmTokens.0"] = { $exists: true };
    } else if (pushFilter === "none") {
      filter.$and = [
        { $or: [{ fcmToken: { $exists: false } }, { fcmToken: null }, { fcmToken: "" }] },
        { "webFcmTokens.0": { $exists: false } },
      ];
    }

    const sortMap = {
      lastLogin: { lastLogin: -1, lastSeen: -1 },
      lastSeen: { lastSeen: -1 },
      createdAt: { createdAt: -1 },
      username: { username: 1 },
    };
    const sortSpec = sortMap[sortKey] || sortMap.lastLogin;

    const [total, users] = await Promise.all([
      userModel.countDocuments(filter),
      userModel
        .find(filter)
        .sort(sortSpec)
        .skip(skip)
        .limit(limit)
        .select("username email Role isTestAccount fcmToken webFcmTokens lastLogin lastSeen createdAt course year")
        .lean(),
    ]);

    return res.json({
      ok: true,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      roles: Array.from(roleOptionsSet),
      users: users.map((u) => ({
        id: String(u._id),
        username: u.username || "",
        email: u.email || "",
        role: u.Role || "Student",
        isTestAccount: Boolean(u.isTestAccount),
        course: u.course || "",
        hasAndroid: typeof u.fcmToken === "string" && u.fcmToken.trim().length > 0,
        webTokenCount: Array.isArray(u.webFcmTokens) ? u.webFcmTokens.length : 0,
        lastLogin: u.lastLogin || null,
        lastSeen: u.lastSeen || null,
        createdAt: u.createdAt || null,
        isSelf:
          String(u.username || "").toLowerCase() === String(req.admin.username || "").toLowerCase(),
      })),
    });
  } catch (err) {
    console.error("Admin users error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load users." });
  }
}

export async function updateAdminUserRole(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const { id } = req.params || {};
    const { role } = req.body || {};
    if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid user ID." });
    }
    const validDbRole = typeof role === "string" && (VALID_ROLES.has(role) || (await isValidRoleName(role)));
    if (!validDbRole) {
      return res.status(400).json({ ok: false, error: "Unsupported role value." });
    }

    const existing = await userModel.findById(id).select("username Role").lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "User not found." });
    }
    if (
      String(existing.username || "").toLowerCase() ===
      String(req.admin.username || "").toLowerCase()
    ) {
      return res.status(400).json({ ok: false, error: "You cannot modify your own role." });
    }

    const previousRole = existing.Role || "Student";
    await userModel.updateOne({ _id: existing._id }, { $set: { Role: role } });
    writeAuditLog({
      event: "user_role_update",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "Users",
      documentId: String(existing._id),
      changes: [{ field: "Role", before: previousRole, after: role }],
      detail: `${existing.username}: Role "${previousRole}" -> "${role}"`,
    });
    return res.json({ ok: true, id: String(existing._id), username: existing.username, role });
  } catch (err) {
    console.error("Admin role update error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to update role." });
  }
}

export async function getAdminContent(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }

    const [
      postsCount,
      filesCount,
      announcementsCount,
      arenasCount,
      timetablesCount,
      jobsCount,
      mabsCount,
      tmtCount,
      groupsCount,
      dmCount,
      groupMsgCount,
      callsCount,
      noticsCount,
      followsCount,
      fileStatsAgg,
      recentFiles,
      recentPosts,
    ] = await Promise.all([
      Posts.countDocuments({}),
      StudyFile.countDocuments({}),
      Announcement.countDocuments({}),
      Arena.countDocuments({}),
      Timetable.countDocuments({}),
      JobListing.countDocuments({}),
      MabsListing.countDocuments({}),
      TmtPost.countDocuments({}),
      Group.countDocuments({}),
      Messages.countDocuments({}),
      groupMessages.countDocuments({}),
      CallHistory.countDocuments({}),
      Notic.countDocuments({}),
      followers.countDocuments({}),
      StudyFile.aggregate([
        {
          $group: {
            _id: null,
            totalBytes: { $sum: { $ifNull: ["$sizeBytes", 0] } },
            totalDownloads: { $sum: { $ifNull: ["$downloadsCount", 0] } },
            totalThanks: { $sum: { $ifNull: ["$likesCount", 0] } },
          },
        },
      ]),
      StudyFile.find({})
        .sort({ createdAt: -1 })
        .limit(20)
        .select("title owner ownerRole course unitCode extension fileTypeLabel sizeBytes downloadsCount likesCount createdAt")
        .lean(),
      Posts.find({})
        .sort({ date: -1, _id: -1 })
        .limit(20)
        .select("fromName description mediaLinks mediaTypes likes comments marketingNotifiedAt date")
        .lean(),
    ]);

    const fileStats = fileStatsAgg[0] || { totalBytes: 0, totalDownloads: 0, totalThanks: 0 };

    return res.json({
      ok: true,
      collections: [
        { name: "Posts", count: postsCount, note: "Main campus feed" },
        {
          name: "Study Files",
          count: filesCount,
          note: `${(fileStats.totalBytes / (1024 * 1024)).toFixed(2)} MB · ${fileStats.totalDownloads.toLocaleString("en-US")} downloads · ${fileStats.totalThanks.toLocaleString("en-US")} thanks`,
        },
        { name: "Announcements", count: announcementsCount, note: "Official notices & broadcasts" },
        { name: "Arenas", count: arenasCount, note: "Community spaces & events" },
        { name: "Timetables", count: timetablesCount, note: "Class schedules" },
        { name: "Job Listings", count: jobsCount, note: "Careers & internships" },
        { name: "MABS Listings", count: mabsCount, note: "Campus marketplace" },
        { name: "TMT Posts", count: tmtCount, note: "Take-me-there & hangouts" },
        { name: "Groups", count: groupsCount, note: "Group chat rooms" },
        { name: "Direct Messages", count: dmCount, note: "1:1 private messages" },
        { name: "Group Messages", count: groupMsgCount, note: "Group chat messages" },
        { name: "Call History", count: callsCount, note: "Voice & video calls" },
        { name: "Notifications", count: noticsCount, note: "In-app notification items" },
        { name: "Follow Edges", count: followsCount, note: "User follow links" },
      ],
      recentFiles: recentFiles.map((f) => ({
        title: f.title || "Untitled",
        uploader: f.owner || "",
        role: f.ownerRole || "Student",
        course: [f.unitCode, f.course].filter(Boolean).join(" · "),
        ext: String(f.fileTypeLabel || f.extension || "").toUpperCase(),
        sizeKb: Math.max(1, Math.round(Number(f.sizeBytes || 0) / 1024)),
        downloads: Number(f.downloadsCount || 0),
        thanks: Number(f.likesCount || 0),
        createdAt: f.createdAt || null,
      })),
      recentPosts: recentPosts.map((p) => ({
        username: p.fromName || "Unknown",
        caption: String(p.description || (Array.isArray(p.mediaLinks) && p.mediaLinks.length ? "[Media post]" : "")).slice(0, 110),
        category: Array.isArray(p.mediaTypes) && p.mediaTypes.length ? p.mediaTypes[0] : "Text",
        likes: Number(p.likes || 0),
        comments: Array.isArray(p.comments) ? p.comments.length : 0,
        marketingNotifiedAt: p.marketingNotifiedAt || null,
        createdAt: p.date || p._id?.getTimestamp?.() || null,
      })),
    });
  } catch (err) {
    console.error("Admin content error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load content inventory." });
  }
}

export async function getAdminFeedback(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const modeFilter = typeof req.query?.filter === "string" ? req.query.filter.trim() : "all";
    const voteFilter = typeof req.query?.vote === "string" ? req.query.vote.trim() : "all";
    const queryText = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 80) : "";

    const fbQuery = {};
    if (modeFilter === "help") {
      fbQuery.page = /help/i;
    } else if (modeFilter === "with-text") {
      fbQuery.ownOopinion = { $nin: [null, "", "null"] };
    } else if (modeFilter === "unreplied") {
      fbQuery.repliedAt = null;
    } else if (modeFilter === "replied") {
      fbQuery.repliedAt = { $ne: null };
    }
    if (voteFilter === "true" || voteFilter === "false" || voteFilter === "improve") {
      fbQuery.vote = voteFilter;
    }
    if (queryText) {
      const rx = new RegExp(escapeRegex(queryText), "i");
      fbQuery.$or = [{ username: rx }, { page: rx }, { ownOopinion: rx }, { adminReply: rx }];
    }

    const [feedbackRows, voteAgg, pageAgg, applicationRows] = await Promise.all([
      feedback.find(fbQuery).sort({ createdAt: -1, time: -1, _id: -1 }).limit(80).lean(),
      feedback.aggregate([
        { $group: { _id: "$vote", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      feedback.aggregate([
        { $group: { _id: "$page", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      Application.find({}).sort({ createdAt: -1, _id: -1 }).limit(50).lean(),
    ]);

    const senderNames = [...new Set(feedbackRows.map((r) => String(r.username || "").trim()).filter(Boolean))];
    const senderUsers = senderNames.length
      ? await userModel
          .find({ username: { $in: senderNames } })
          .select("username fcmToken webFcmTokens")
          .lean()
      : [];
    const deviceMap = new Map(
      senderUsers.map((u) => [
        String(u.username || "").trim(),
        {
          hasAndroid: typeof u.fcmToken === "string" && u.fcmToken.trim().length > 0,
          webTokenCount: Array.isArray(u.webFcmTokens) ? u.webFcmTokens.length : 0,
        },
      ]),
    );

    return res.json({
      ok: true,
      stats: {
        byVote: voteAgg.map((v) => ({
          label: v._id === "true" ? "Helpful (Yes)" : v._id === "false" ? "Not helpful (No)" : "Suggestion / Improve",
          key: v._id || "improve",
          count: v.count,
        })),
        byPage: pageAgg.map((p) => ({
          label: String(p._id || "/"),
          count: p.count,
        })),
      },
      feedback: feedbackRows.map((item) => {
        const rawOpinion = String(item.ownOopinion ?? "").trim();
        const message = rawOpinion && rawOpinion.toLowerCase() !== "null" ? rawOpinion : "";
        const username = String(item.username || "Anonymous").trim();
        const dev = deviceMap.get(username) || { hasAndroid: false, webTokenCount: 0 };
        return {
          id: String(item._id),
          username,
          page: String(item.page || "/help"),
          vote: String(item.vote || "improve"),
          message,
          hasAndroid: dev.hasAndroid,
          webTokenCount: dev.webTokenCount,
          adminReply: item.adminReply || "",
          repliedBy: item.repliedBy || "",
          repliedAt: item.repliedAt || null,
          replyCount: Number(item.replyCount || 0),
          createdAt: item.createdAt || item.time || item._id?.getTimestamp?.() || null,
        };
      }),
      applications: applicationRows.map((app) => ({
        id: String(app._id),
        applicant: [app.firstName, app.lastName].filter(Boolean).join(" ") || app.username || "Applicant",
        username: app.username || "",
        email: app.email || "",
        phone: app.phone || "",
        institution: app.institution || "",
        programme: app.programme || "",
        acYear: app.acYear || "",
        role: app.roleSpecialization ? `${app.role} (${app.roleSpecialization})` : app.role || "Application",
        skillLevel: app.skillLevel || "",
        hoursPerWeek: app.hoursPerWeek || "",
        skills: Array.isArray(app.skills) ? app.skills : [],
        motivation: app.motivation || "",
        status: app.status || "pending",
        createdAt: app.createdAt || app._id?.getTimestamp?.() || null,
      })),
    });
  } catch (err) {
    console.error("Admin feedback error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load feedback & applications." });
  }
}

export async function replyToFeedback(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const { id } = req.params || {};
    const { title, message, redirectUrl } = req.body || {};
    if (typeof id !== "string" || !mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid feedback ID." });
    }
    if (typeof message !== "string" || message.trim().length < 2) {
      return res.status(400).json({ ok: false, error: "Reply message must be at least 2 characters." });
    }
    const doc = await feedback.findById(id).lean();
    if (!doc) {
      return res.status(404).json({ ok: false, error: "Feedback record not found." });
    }
    const recipient = String(doc.username || "").trim();
    if (!recipient) {
      return res.status(400).json({ ok: false, error: "This feedback entry has no linked username." });
    }

    const cleanTitle =
      typeof title === "string" && title.trim()
        ? title.trim().slice(0, 120)
        : `Reply to your ${doc.page || "MMUN"} feedback`;
    const cleanMessage = message.trim().slice(0, 400);
    const safeUrl =
      typeof redirectUrl === "string" && redirectUrl.startsWith("/") && !redirectUrl.startsWith("//")
        ? redirectUrl.trim().slice(0, 200)
        : "/notics";

    const delivery = await sendAdminDirectNotification({
      username: recipient,
      title: cleanTitle,
      message: cleanMessage,
      redirectUrl: safeUrl,
      adminUsername: req.admin.username,
      feedbackId: String(doc._id),
    });

    const repliedAt = new Date();
    await feedback.updateOne(
      { _id: doc._id },
      {
        $set: {
          adminReply: cleanMessage,
          repliedBy: req.admin.username,
          repliedAt,
        },
        $inc: { replyCount: 1 },
      },
    );

    writeAuditLog({
      event: "feedback_reply_push",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: delivery.pushed > 0 ? "ok" : "warn",
      detail: `to=${recipient} page=${doc.page} created=${delivery.created} pushed=${delivery.pushed}${delivery.reason ? ` reason=${delivery.reason}` : ""}`,
    });

    return res.json({
      ok: true,
      recipient,
      repliedAt,
      delivery,
    });
  } catch (err) {
    console.error("Admin feedback reply error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to send reply notification." });
  }
}

export async function getAdminSystem(req, res) {
  try {
    const timeZone = getGateTimezone();
    const parts = getTimePartsInZone(new Date(), timeZone);
    const mem = process.memoryUsage();
    const gateConfig = getActiveGateConfig();
    const hasCustomTemplate = gateConfig.isCustom;
    const io = req.app.get("io");

    let dbStats = null;
    if (isDbReady() && mongoose.connection.db) {
      try {
        const raw = await mongoose.connection.db.stats();
        dbStats = {
          collections: raw.collections ?? 0,
          objects: raw.objects ?? 0,
          dataSizeMb: Number(((raw.dataSize || 0) / (1024 * 1024)).toFixed(2)),
          storageSizeMb: Number(((raw.storageSize || 0) / (1024 * 1024)).toFixed(2)),
          indexSizeMb: Number(((raw.indexSize || 0) / (1024 * 1024)).toFixed(2)),
        };
      } catch {
        dbStats = null;
      }
    }

    const auditLogs = isDbReady()
      ? await AdminAuditLog.find({}).sort({ createdAt: -1 }).limit(50).lean()
      : [];

    return res.json({
      ok: true,
      diagnostics: [
        { metric: "Node.js Runtime", value: process.version, detail: `${process.platform} (${process.arch})` },
        { metric: "Process Uptime", value: formatUptime(process.uptime()), detail: `PID ${process.pid}` },
        {
          metric: "Memory (RSS / Heap)",
          value: `${(mem.rss / 1048576).toFixed(1)} MB / ${(mem.heapUsed / 1048576).toFixed(1)} MB`,
          detail: `Heap allocated: ${(mem.heapTotal / 1048576).toFixed(1)} MB`,
        },
        {
          metric: "MongoDB Status",
          value: getDbStateLabel(mongoose.connection.readyState),
          detail: dbStats
            ? `${dbStats.collections} collections · ${dbStats.objects.toLocaleString()} docs · ${dbStats.dataSizeMb} MB data`
            : "Database stats unavailable",
        },
        {
          metric: "MongoDB Storage / Indexes",
          value: dbStats ? `${dbStats.storageSizeMb} MB / ${dbStats.indexSizeMb} MB` : "—",
          detail: "WiredTiger storage & index allocation",
        },
        {
          metric: "Firebase Push SDK",
          value: isFirebasePushReady() ? "Ready" : "Not configured",
          detail: "Used for Android & Web FCM delivery",
        },
        {
          metric: "Cloudflare R2 Storage",
          value: isR2Configured() ? "Configured (Active)" : "Not configured",
          detail: isR2Configured()
            ? `Public CDN: ${getR2PublicBaseUrl()} · Bucket: ${process.env.R2_BUCKET_NAME}`
            : diagnoseR2Config().summary,
        },
        {
          metric: "Legacy Media Fallback",
          value: isImageKitConfigured() ? "Available" : "Local fallback",
          detail: "Study file & media uploads",
        },
        {
          metric: "Active Socket.IO Clients",
          value: String(io?.engine?.clientsCount ?? 0),
          detail: "Live realtime connections",
        },
        {
          metric: "Server Gate Clock",
          value: `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`,
          detail: `${timeZone} (±2 min hour rollover grace)`,
        },
        {
          metric: "Server UTC Clock",
          value: new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC",
          detail: "ISO reference timestamp",
        },
        {
          metric: "Gate Pattern Mode",
          value: hasCustomTemplate
            ? `Custom template (${gateConfig.spec.totalLength} chars)`
            : gateConfig.invalidEnv
              ? "Default fallback (env template invalid)"
              : `Default compact (${gateConfig.spec.totalLength} chars)`,
          detail: hasCustomTemplate
            ? `Controlled privately via ADMIN_GATE_TEMPLATE (${gateConfig.spec.literalCount} letters + 2 day + 2 hour + ${gateConfig.spec.fillerCount} filler)`
            : gateConfig.invalidEnv
              ? "ADMIN_GATE_TEMPLATE must use letters, gap numbers, two # (day), and two * (hour)"
              : "Syntax: letters = exact, digits = filler count, # = day, * = hour",
        },
        {
          metric: "Env Admin Credential",
          value: process.env.ADMIN_PASSCODE ? "Enabled" : "Not set",
          detail: "Set ADMIN_USERNAME & ADMIN_PASSCODE in environment secrets",
        },
        {
          metric: "Audit Mode Passcode",
          value: process.env.ADMIN_AUDIT_PASSCODE ? "Configured (10m window)" : "Not set",
          detail: "Required to unlock PUT/PATCH writes (ADMIN_AUDIT_PASSCODE secret)",
        },
        {
          metric: "Admin Session Signing",
          value: process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET ? "Persistent secret" : "Ephemeral (resets on restart)",
          detail: "HS256 · 2-hour session · 10-minute Audit Mode lease",
        },
      ],
      gateSlots: hasCustomTemplate
        ? [
            {
              position: "Custom",
              meaning: `Managed privately by ADMIN_GATE_TEMPLATE (${gateConfig.spec.totalLength} lowercase alphanumeric characters; pattern hidden for safety).`,
            },
          ]
        : [
            { position: "Template", meaning: `Default pattern: ${DEFAULT_GATE_TEMPLATE} (${gateConfig.spec.totalLength} lowercase a–z / 0–9 chars).` },
            { position: "Position 1", meaning: "Fixed marker letter k" },
            { position: "Position 4", meaning: "First digit of day of month (# → D1, 01–31)" },
            { position: "Position 10", meaning: "Second digit of day of month (# → D2, 01–31)" },
            { position: "Position 12", meaning: "Fixed marker letter x" },
            { position: "Position 16", meaning: "First digit of 24-hour clock (* → H1, 00–23)" },
            { position: "Position 21", meaning: "Second digit of 24-hour clock (* → H2, 00–23)" },
            { position: "Filler numbers", meaning: "2, 5, 1, 3, 4, 3 → exact count of random lowercase a–z or 0–9 chars between slots" },
          ],
      auditLogs: auditLogs.map((entry) => ({
        id: String(entry._id),
        event: entry.event,
        actor: entry.actor,
        ip: entry.ip,
        status: entry.status,
        collectionName: entry.collectionName || "",
        documentId: entry.documentId || "",
        changes: Array.isArray(entry.changes) ? entry.changes : [],
        detail: entry.detail,
        createdAt: entry.createdAt,
      })),
    });
  } catch (err) {
    console.error("Admin system error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load system diagnostics." });
  }
}

export async function getAdminDiagnosticLogs(req, res) {
  try {
    const result = await queryDiagnosticLogs({
      page: req.query?.page,
      limit: req.query?.limit,
      category: req.query?.category,
      level: req.query?.level,
      search: req.query?.q,
    });
    return res.json({
      ok: true,
      r2Status: diagnoseR2Config(),
      ...result,
    });
  } catch (err) {
    console.error("Admin diagnostic logs error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load diagnostic logs." });
  }
}

export function getAdminSystemEnvVars(req, res) {
  try {
    if (!req.admin || !req.auditGrant) {
      return res.status(423).json({
        ok: false,
        auditRequired: true,
        error: "Audit Mode is locked or expired. Unlock Audit Mode to view environment variables.",
      });
    }
    if (!hasPermission(req.admin, "system_view") || !hasPermission(req.admin, "audit_unlock")) {
      return res.status(403).json({
        ok: false,
        error: "Your admin account is not permitted to inspect environment variables.",
      });
    }

    const entries = Object.keys(process.env)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => ({
        key,
        value: process.env[key] === undefined ? "" : String(process.env[key]),
      }));

    writeAuditLog({
      event: "env_vars_viewed",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      detail: `Viewed ${entries.length} read-only environment variables under Audit Mode`,
    });

    return res.json({
      ok: true,
      readOnly: true,
      count: entries.length,
      variables: entries,
    });
  } catch (err) {
    console.error("Admin env vars error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to read environment variables." });
  }
}

function formatUptime(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m ${rem}s`;
  return `${mins}m ${rem}s`;
}

/* ---------- Delegated Admin Team Management (Audit Mode gated writes) ---------- */
function sanitizeAdminUser(doc, currentAdmin) {
  const isSelf =
    currentAdmin?.source === "staff" && String(currentAdmin.staffId || "") === String(doc._id);
  return {
    id: String(doc._id),
    username: doc.username || "",
    displayName: doc.displayName || "",
    level: doc.level || "Viewer",
    permissions: normalizePermissions(doc.permissions),
    isActive: doc.isActive !== false,
    notes: doc.notes || "",
    createdBy: doc.createdBy || "admin",
    lastLogin: doc.lastLogin || null,
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
    isSelf,
  };
}

function validateGrantablePermissions(actor, requestedPermissions) {
  const clean = normalizePermissions(requestedPermissions);
  if (actor.isRoot) return { ok: true, permissions: clean };
  const actorSet = new Set(actor.permissions || []);
  const disallowed = clean.filter((p) => !actorSet.has(p));
  if (disallowed.length > 0) {
    return {
      ok: false,
      error: `Cannot grant permissions you do not hold: ${disallowed.join(", ")}.`,
    };
  }
  return { ok: true, permissions: clean };
}

export async function getAdminTeamUsers(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const rows = await AdminUser.find({}).sort({ createdAt: -1 }).limit(100).lean();
    return res.json({
      ok: true,
      permissionDefs: ADMIN_PERMISSION_DEFS,
      presets: ADMIN_LEVEL_PRESETS,
      users: rows.map((u) => sanitizeAdminUser(u, req.admin)),
    });
  } catch (err) {
    console.error("Admin team list error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load admin team accounts." });
  }
}

export async function createAdminTeamUser(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const { username, displayName, password, level, permissions, notes } = req.body || {};
    if (typeof username !== "string" || typeof password !== "string") {
      return res.status(400).json({ ok: false, error: "Username and password are required." });
    }
    const cleanUsername = username.trim();
    if (!ADMIN_USERNAME_REGEX.test(cleanUsername)) {
      return res.status(400).json({
        ok: false,
        error: "Username must be 3–40 characters (letters, numbers, dot, underscore, hyphen).",
      });
    }
    const envUsername = String(process.env.ADMIN_USERNAME || "admin").trim().toLowerCase();
    if (cleanUsername.toLowerCase() === envUsername) {
      return res.status(409).json({ ok: false, error: "That username is reserved for the primary admin." });
    }
    if (password.length < 10 || password.length > 128) {
      return res.status(400).json({ ok: false, error: "Password must be between 10 and 128 characters." });
    }

    const cleanLevel = typeof level === "string" && VALID_ADMIN_LEVELS.has(level.trim()) ? level.trim() : "Viewer";
    const rawPerms = Array.isArray(permissions) ? permissions : ADMIN_LEVEL_PRESETS[cleanLevel] || [];
    const grantCheck = validateGrantablePermissions(req.admin, rawPerms);
    if (!grantCheck.ok) {
      return res.status(403).json({ ok: false, error: grantCheck.error });
    }
    if (grantCheck.permissions.length === 0) {
      return res.status(400).json({ ok: false, error: "Select at least one permission." });
    }

    const cleanDisplayName = typeof displayName === "string" ? displayName.trim().slice(0, 80) : "";
    const cleanNotes = typeof notes === "string" ? notes.trim().slice(0, 240) : "";
    const passwordHash = await bcrypt.hash(password, 12);

    let created;
    try {
      created = await AdminUser.create({
        username: cleanUsername,
        usernameLower: cleanUsername.toLowerCase(),
        displayName: cleanDisplayName,
        passwordHash,
        level: cleanLevel,
        permissions: grantCheck.permissions,
        isActive: true,
        notes: cleanNotes,
        createdBy: req.admin.username,
      });
    } catch (createErr) {
      if (createErr?.code === 11000) {
        return res.status(409).json({ ok: false, error: "An admin account with that username already exists." });
      }
      throw createErr;
    }

    writeAuditLog({
      event: "admin_user_create",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "AdminUser",
      documentId: String(created._id),
      changes: [
        { field: "username", before: null, after: created.username },
        { field: "level", before: null, after: created.level },
        { field: "permissions", before: [], after: created.permissions },
      ],
      detail: `Created ${created.level} console account "${created.username}" (${created.permissions.length} perms)`,
    });

    return res.status(201).json({
      ok: true,
      user: sanitizeAdminUser(created.toObject(), req.admin),
    });
  } catch (err) {
    console.error("Admin team create error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to create admin user." });
  }
}

export async function updateAdminTeamUser(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid admin user ID." });
    }
    const existing = await AdminUser.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Admin account not found." });
    }
    const isSelf = req.admin?.source === "staff" && String(req.admin.staffId || "") === String(existing._id);
    if (isSelf) {
      return res.status(400).json({ ok: false, error: "You cannot modify your own console account." });
    }

    const { displayName, level, permissions, isActive, notes, newPassword } = req.body || {};
    const safeSet = {};
    const changes = [];
    let bumpTokenVersion = false;

    if (typeof displayName === "string") {
      const nextName = displayName.trim().slice(0, 80);
      if (nextName !== (existing.displayName || "")) {
        safeSet.displayName = nextName;
        changes.push({ field: "displayName", before: existing.displayName || "", after: nextName });
      }
    }
    if (typeof notes === "string") {
      const nextNotes = notes.trim().slice(0, 240);
      if (nextNotes !== (existing.notes || "")) {
        safeSet.notes = nextNotes;
        changes.push({ field: "notes", before: existing.notes || "", after: nextNotes });
      }
    }
    if (typeof level === "string") {
      const nextLevel = level.trim();
      if (!VALID_ADMIN_LEVELS.has(nextLevel)) {
        return res.status(400).json({ ok: false, error: "Unsupported permission level." });
      }
      if (nextLevel !== existing.level) {
        safeSet.level = nextLevel;
        changes.push({ field: "level", before: existing.level, after: nextLevel });
      }
    }
    if (Array.isArray(permissions)) {
      const grantCheck = validateGrantablePermissions(req.admin, permissions);
      if (!grantCheck.ok) {
        return res.status(403).json({ ok: false, error: grantCheck.error });
      }
      if (grantCheck.permissions.length === 0) {
        return res.status(400).json({ ok: false, error: "Select at least one permission." });
      }
      const prevPerms = normalizePermissions(existing.permissions);
      if (JSON.stringify(prevPerms) !== JSON.stringify(grantCheck.permissions)) {
        safeSet.permissions = grantCheck.permissions;
        changes.push({ field: "permissions", before: prevPerms, after: grantCheck.permissions });
      }
    }
    if (typeof isActive === "boolean" && isActive !== (existing.isActive !== false)) {
      safeSet.isActive = isActive;
      changes.push({ field: "isActive", before: existing.isActive !== false, after: isActive });
      if (!isActive) bumpTokenVersion = true;
    }
    if (typeof newPassword === "string" && newPassword.length > 0) {
      if (newPassword.length < 10 || newPassword.length > 128) {
        return res.status(400).json({ ok: false, error: "New password must be between 10 and 128 characters." });
      }
      safeSet.passwordHash = await bcrypt.hash(newPassword, 12);
      bumpTokenVersion = true;
      changes.push({ field: "password", before: "[redacted]", after: "[updated]" });
    }

    if (changes.length === 0) {
      return res.json({ ok: true, changed: false, user: sanitizeAdminUser(existing, req.admin) });
    }

    const updateDoc = { $set: safeSet };
    if (bumpTokenVersion) updateDoc.$inc = { tokenVersion: 1 };
    const updated = await AdminUser.findByIdAndUpdate(existing._id, updateDoc, { new: true }).lean();

    writeAuditLog({
      event: "admin_user_update",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "AdminUser",
      documentId: String(existing._id),
      changes,
      detail: `Updated console account "${existing.username}": ${changes.map((c) => c.field).join(", ")}`,
    });

    return res.json({
      ok: true,
      changed: true,
      user: sanitizeAdminUser(updated, req.admin),
    });
  } catch (err) {
    console.error("Admin team update error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to update admin user." });
  }
}

export async function deleteAdminTeamUser(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid admin user ID." });
    }
    const existing = await AdminUser.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Admin account not found." });
    }
    const isSelf = req.admin?.source === "staff" && String(req.admin.staffId || "") === String(existing._id);
    if (isSelf) {
      return res.status(400).json({ ok: false, error: "You cannot delete your own console account." });
    }

    await AdminUser.deleteOne({ _id: existing._id });
    writeAuditLog({
      event: "admin_user_delete",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "AdminUser",
      documentId: String(existing._id),
      changes: [
        { field: "username", before: existing.username, after: null },
        { field: "level", before: existing.level, after: null },
      ],
      detail: `Removed delegated console account "${existing.username}" (${existing.level})`,
    });

    return res.json({ ok: true, id: String(existing._id), username: existing.username });
  } catch (err) {
    console.error("Admin team delete error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to delete admin user." });
  }
}

/* ---------- Dynamic Notification Units & Campaign Profiles ---------- */
const VALID_UNIT_KEYS = new Set([
  "tmt",
  "sit",
  "arenas",
  "posts",
  "reels",
  "files",
  "jobs",
  "mabs",
  "chats",
  "topics",
  "custom",
]);
const VALID_UNIT_CONTEXTS = new Set([
  "none",
  "tmt_dinner",
  "tmt_sit",
  "arena_spotlight",
  "posts_or_reels",
  "study_files",
  "jobs_mabs",
  "topics_prompt",
]);
const VALID_NOTIC_CHANNELS = new Set(["posts", "messages", "arenas", "nounces", "notics"]);
const ALLOWED_BANNER_MIMES = new Map([
  ["image/jpeg", ".jpg"],
  ["image/jpg", ".jpg"],
  ["image/png", ".png"],
  ["image/webp", ".webp"],
  ["image/gif", ".gif"],
]);
const CANONICAL_YEAR_OPTIONS = [
  "1st Year",
  "2nd Year",
  "3rd Year",
  "4th Year",
  "5th Year",
  "6th Year",
];

function slugifyUnitName(raw) {
  const clean = String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
  return clean || `unit-${Date.now().toString(36)}`;
}

function sanitizeUnitVariants(rawVariants) {
  if (!Array.isArray(rawVariants)) {
    return { error: "Message variants must be provided as an array." };
  }
  const clean = [];
  for (const item of rawVariants.slice(0, 60)) {
    if (!item || typeof item !== "object") continue;
    const title = String(item.title || "").replace(/\s+/g, " ").trim().slice(0, 140);
    const body = String(item.body || "").replace(/\s+/g, " ").trim().slice(0, 500);
    if (!title || !body) continue;
    const variantBanner =
      typeof item.bannerImage === "string" && item.bannerImage.trim()
        ? sanitizeBannerImageUrl(item.bannerImage, "")
        : "";
    clean.push({ title, body, bannerImage: variantBanner });
  }
  if (!clean.length) {
    return { error: "Provide at least 1 complete message variant (title and body)." };
  }
  return { variants: clean };
}

function serializeUnitForAdmin(doc) {
  return {
    id: String(doc._id),
    slug: doc.slug || "",
    name: doc.name || "",
    description: doc.description || "",
    unitKey: doc.unitKey || "custom",
    contextType: doc.contextType || "none",
    enabled: doc.enabled !== false,
    bannerImage: doc.bannerImage || "/Assets/media/MMUNlogo_production.png",
    redirectUrl: doc.redirectUrl || "/notics",
    alsoSaveInAppNotic: doc.alsoSaveInAppNotic !== false,
    noticGroup: doc.noticGroup || "activity",
    noticChannel: doc.noticChannel || "notics",
    kindLabel: doc.kindLabel || "Campus Update",
    catchyTag: doc.catchyTag || "UPDATE:",
    ctaLabel: doc.ctaLabel || "Open",
    isHeadsUp: doc.isHeadsUp !== false,
    bypassQuietHours: Boolean(doc.bypassQuietHours),
    variants: Array.isArray(doc.variants)
      ? doc.variants.map((v) => ({
          title: v.title || "",
          body: v.body || "",
          bannerImage: v.bannerImage || "",
        }))
      : [],
    lastVariantIndex: Number.isInteger(doc.lastVariantIndex) ? doc.lastVariantIndex : -1,
    lastVariantTitle: doc.lastVariantTitle || "",
    scheduleMode: doc.scheduleMode || "daily_times",
    dailyTimesEat: Array.isArray(doc.dailyTimesEat) ? doc.dailyTimesEat : ["12:00"],
    intervalHours: Number(doc.intervalHours || 6),
    activeStartHourEat: Number(doc.activeStartHourEat ?? 8),
    activeEndHourEat: Number(doc.activeEndHourEat ?? 21),
    activeDays: Array.isArray(doc.activeDays) ? doc.activeDays : [0, 1, 2, 3, 4, 5, 6],
    cooldownHours: Number(doc.cooldownHours ?? 10),
    skipActiveMinutes: Number(doc.skipActiveMinutes ?? 15),
    targetAudience: sanitizeTargetAudience(doc.targetAudience || {}),
    nextRunAt: doc.nextRunAt || null,
    lastRunAt: doc.lastRunAt || null,
    lastRunStatus: doc.lastRunStatus || "",
    totalRuns: Number(doc.totalRuns || 0),
    totalPushed: Number(doc.totalPushed || 0),
    createdBy: doc.createdBy || "system",
    updatedBy: doc.updatedBy || "system",
    createdAt: doc.createdAt || null,
    updatedAt: doc.updatedAt || null,
  };
}

function buildValidatedUnitPayload(body, existing = null) {
  const src = body && typeof body === "object" ? body : {};
  const payload = {};

  if (src.name !== undefined || !existing) {
    const cleanName = typeof src.name === "string" ? src.name.replace(/\s+/g, " ").trim().slice(0, 100) : "";
    if (cleanName.length < 2) {
      return { error: "Unit profile name must be at least 2 characters." };
    }
    payload.name = cleanName;
  }

  if (src.description !== undefined || !existing) {
    payload.description =
      typeof src.description === "string" ? src.description.replace(/\s+/g, " ").trim().slice(0, 260) : "";
  }

  if (src.unitKey !== undefined || !existing) {
    const key = typeof src.unitKey === "string" ? src.unitKey.trim().toLowerCase() : "custom";
    payload.unitKey = VALID_UNIT_KEYS.has(key) ? key : "custom";
  }

  if (src.contextType !== undefined || !existing) {
    const ctx = typeof src.contextType === "string" ? src.contextType.trim() : "none";
    payload.contextType = VALID_UNIT_CONTEXTS.has(ctx) ? ctx : "none";
  }

  if (typeof src.enabled === "boolean") {
    payload.enabled = src.enabled;
  } else if (!existing) {
    payload.enabled = true;
  }

  if (src.bannerImage !== undefined || !existing) {
    payload.bannerImage = sanitizeBannerImageUrl(
      src.bannerImage,
      existing?.bannerImage || "/Assets/media/MMUNlogo_production.png",
    );
  }

  if (src.redirectUrl !== undefined || !existing) {
    payload.redirectUrl = sanitizeInternalPath(src.redirectUrl, existing?.redirectUrl || "/notics");
  }

  if (typeof src.alsoSaveInAppNotic === "boolean") payload.alsoSaveInAppNotic = src.alsoSaveInAppNotic;
  else if (!existing) payload.alsoSaveInAppNotic = true;

  if (src.noticGroup !== undefined || !existing) {
    payload.noticGroup = src.noticGroup === "social" ? "social" : "activity";
  }

  if (src.noticChannel !== undefined || !existing) {
    const ch = typeof src.noticChannel === "string" ? src.noticChannel.trim().toLowerCase() : "notics";
    payload.noticChannel = VALID_NOTIC_CHANNELS.has(ch) ? ch : "notics";
  }

  if (src.kindLabel !== undefined || !existing) {
    payload.kindLabel =
      typeof src.kindLabel === "string" && src.kindLabel.trim()
        ? src.kindLabel.trim().slice(0, 60)
        : existing?.kindLabel || "Campus Update";
  }

  if (src.catchyTag !== undefined || !existing) {
    payload.catchyTag =
      typeof src.catchyTag === "string" && src.catchyTag.trim()
        ? src.catchyTag.trim().slice(0, 32)
        : existing?.catchyTag || "UPDATE:";
  }

  if (src.ctaLabel !== undefined || !existing) {
    payload.ctaLabel =
      typeof src.ctaLabel === "string" && src.ctaLabel.trim()
        ? src.ctaLabel.trim().slice(0, 40)
        : existing?.ctaLabel || "Open";
  }

  if (typeof src.isHeadsUp === "boolean") payload.isHeadsUp = src.isHeadsUp;
  else if (!existing) payload.isHeadsUp = true;

  if (typeof src.bypassQuietHours === "boolean") payload.bypassQuietHours = src.bypassQuietHours;
  else if (!existing) payload.bypassQuietHours = false;

  if (src.variants !== undefined || !existing) {
    const vCheck = sanitizeUnitVariants(src.variants);
    if (vCheck.error) return { error: vCheck.error };
    payload.variants = vCheck.variants;
  }

  if (src.scheduleMode !== undefined || !existing) {
    payload.scheduleMode = src.scheduleMode === "interval" ? "interval" : "daily_times";
  }

  if (src.dailyTimesEat !== undefined || !existing) {
    const parsedTimes = parseDailyTimeStrings(src.dailyTimesEat);
    if ((payload.scheduleMode || existing?.scheduleMode || "daily_times") === "daily_times" && !parsedTimes.length) {
      return { error: "Provide at least one valid EAT time in HH:MM format (e.g. 14:30, 19:30)." };
    }
    payload.dailyTimesEat = parsedTimes.length ? parsedTimes : existing?.dailyTimesEat || ["12:00"];
  }

  if (src.intervalHours !== undefined || !existing) {
    payload.intervalHours = clampInt(src.intervalHours, existing?.intervalHours || 6, 1, 168);
  }
  if (src.activeStartHourEat !== undefined || !existing) {
    payload.activeStartHourEat = clampInt(src.activeStartHourEat, existing?.activeStartHourEat ?? 8, 0, 23);
  }
  if (src.activeEndHourEat !== undefined || !existing) {
    const startVal = payload.activeStartHourEat ?? existing?.activeStartHourEat ?? 8;
    payload.activeEndHourEat = Math.max(
      startVal,
      clampInt(src.activeEndHourEat, existing?.activeEndHourEat ?? 21, 0, 23),
    );
  }
  if (src.activeDays !== undefined || !existing) {
    payload.activeDays = sanitizeActiveDays(src.activeDays);
  }
  if (src.cooldownHours !== undefined || !existing) {
    payload.cooldownHours = clampInt(src.cooldownHours, existing?.cooldownHours ?? 10, 0, 168);
  }
  if (src.skipActiveMinutes !== undefined || !existing) {
    payload.skipActiveMinutes = clampInt(src.skipActiveMinutes, existing?.skipActiveMinutes ?? 15, 0, 1440);
  }

  if (src.targetAudience !== undefined || !existing) {
    payload.targetAudience = sanitizeTargetAudience(src.targetAudience || {});
  }

  return { payload };
}

export async function getAdminNotificationUnits(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    await ensureDefaultNotificationUnits();

    const [units, rawCourses, rawInstitutions, rawRoles, rawYears, rawGenders] = await Promise.all([
      NotificationUnit.find({}).sort({ enabled: -1, nextRunAt: 1, name: 1 }).lean(),
      userModel.distinct("course", { course: { $type: "string", $ne: "" } }),
      userModel.distinct("Institution", { Institution: { $type: "string", $ne: "" } }),
      userModel.distinct("Role", { Role: { $type: "string", $ne: "" } }),
      userModel.distinct("year", { year: { $type: "string", $ne: "" } }),
      userModel.distinct("gender", { gender: { $type: "string", $ne: "" } }),
    ]);

    const cleanSort = (list) =>
      [...new Set(list.map((v) => String(v || "").trim()).filter(Boolean))].sort((a, b) =>
        a.localeCompare(b),
      );

    const dbRoles = await getRoleNamesForAdmin();
    const roleOptions = cleanSort([...Array.from(VALID_ROLES), ...dbRoles, ...rawRoles]);
    const yearOptions = cleanSort([...CANONICAL_YEAR_OPTIONS, ...rawYears]);

    return res.json({
      ok: true,
      units: units.map(serializeUnitForAdmin),
      options: {
        roles: roleOptions,
        years: yearOptions,
        courses: cleanSort(rawCourses).slice(0, 160),
        institutions: cleanSort(rawInstitutions).slice(0, 80),
        genders: cleanSort(["Female", "Male", ...rawGenders]),
        unitKeys: Array.from(VALID_UNIT_KEYS),
        contextTypes: Array.from(VALID_UNIT_CONTEXTS),
        noticChannels: Array.from(VALID_NOTIC_CHANNELS),
      },
      bannerPresets: DEFAULT_BANNER_PRESETS,
      imagekitConfigured: isImageKitConfigured(),
    });
  } catch (err) {
    console.error("Admin get notification units error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load notification unit profiles." });
  }
}

export async function previewNotificationUnitReach(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const targetAudience = req.body?.targetAudience || {};
    const stats = await estimateCohortReach(targetAudience);
    return res.json({ ok: true, ...stats });
  } catch (err) {
    console.error("Admin unit reach preview error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to calculate cohort reach." });
  }
}

export async function createAdminNotificationUnit(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const check = buildValidatedUnitPayload(req.body, null);
    if (check.error) {
      return res.status(400).json({ ok: false, error: check.error });
    }

    const baseSlug = slugifyUnitName(req.body?.slug || check.payload.name);
    let uniqueSlug = baseSlug;
    const collision = await NotificationUnit.exists({ slug: uniqueSlug });
    if (collision) {
      uniqueSlug = `${baseSlug.slice(0, 56)}-${crypto.randomBytes(2).toString("hex")}`;
    }

    const now = new Date();
    const docData = {
      ...check.payload,
      slug: uniqueSlug,
      createdBy: req.admin.username,
      updatedBy: req.admin.username,
    };
    docData.nextRunAt = computeNextRunAt(docData, now);

    const created = await NotificationUnit.create(docData);
    await rescheduleNotificationUnitsTimer();

    writeAuditLog({
      event: "notif_unit_create",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "NotificationUnit",
      documentId: String(created._id),
      changes: [
        { field: "name", before: null, after: created.name },
        { field: "variants", before: 0, after: created.variants?.length || 0 },
      ],
      detail: `Created notification unit "${created.name}" (${created.variants?.length || 0} variants)`,
    });

    return res.status(201).json({ ok: true, unit: serializeUnitForAdmin(created.toObject()) });
  } catch (err) {
    console.error("Admin create notification unit error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to create notification unit." });
  }
}

export async function updateAdminNotificationUnit(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid notification unit ID." });
    }

    const existing = await NotificationUnit.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Notification unit not found." });
    }

    const check = buildValidatedUnitPayload(req.body, existing);
    if (check.error) {
      return res.status(400).json({ ok: false, error: check.error });
    }

    const mergedForSchedule = { ...existing, ...check.payload };
    const scheduleTouched =
      req.body?.enabled !== undefined ||
      req.body?.scheduleMode !== undefined ||
      req.body?.dailyTimesEat !== undefined ||
      req.body?.intervalHours !== undefined ||
      req.body?.activeStartHourEat !== undefined ||
      req.body?.activeEndHourEat !== undefined ||
      req.body?.activeDays !== undefined;

    if (scheduleTouched) {
      check.payload.nextRunAt = computeNextRunAt(mergedForSchedule, new Date());
    }
    check.payload.updatedBy = req.admin.username;

    const updated = await NotificationUnit.findByIdAndUpdate(
      existing._id,
      { $set: check.payload },
      { new: true },
    ).lean();

    await rescheduleNotificationUnitsTimer();

    const changes = [];
    if (check.payload.name && check.payload.name !== existing.name) {
      changes.push({ field: "name", before: existing.name, after: check.payload.name });
    }
    if (typeof check.payload.enabled === "boolean" && check.payload.enabled !== existing.enabled) {
      changes.push({ field: "enabled", before: existing.enabled, after: check.payload.enabled });
    }
    if (check.payload.bannerImage && check.payload.bannerImage !== existing.bannerImage) {
      changes.push({ field: "bannerImage", before: existing.bannerImage, after: check.payload.bannerImage });
    }
    if (Array.isArray(check.payload.variants)) {
      changes.push({
        field: "variants",
        before: existing.variants?.length || 0,
        after: check.payload.variants.length,
      });
    }

    writeAuditLog({
      event: "notif_unit_update",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "NotificationUnit",
      documentId: String(existing._id),
      changes,
      detail: `Updated notification unit "${updated?.name || existing.name}"`,
    });

    return res.json({ ok: true, unit: serializeUnitForAdmin(updated) });
  } catch (err) {
    console.error("Admin update notification unit error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to update notification unit." });
  }
}

export async function deleteAdminNotificationUnit(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid notification unit ID." });
    }

    const existing = await NotificationUnit.findByIdAndDelete(id).lean();
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Notification unit not found." });
    }

    await rescheduleNotificationUnitsTimer();

    writeAuditLog({
      event: "notif_unit_delete",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "NotificationUnit",
      documentId: String(existing._id),
      changes: [{ field: "name", before: existing.name, after: null }],
      detail: `Deleted notification unit "${existing.name}" (${existing.slug})`,
    });

    return res.json({ ok: true, id: String(existing._id), name: existing.name });
  } catch (err) {
    console.error("Admin delete notification unit error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to delete notification unit." });
  }
}

export async function dispatchAdminNotificationUnitNow(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid notification unit ID." });
    }

    const unit = await NotificationUnit.findById(id).lean();
    if (!unit) {
      return res.status(404).json({ ok: false, error: "Notification unit not found." });
    }

    const ignoreQuietHours = req.body?.ignoreQuietHours !== false;
    const rawIdx = req.body?.variantIndex;
    const variantIndex =
      Number.isInteger(Number(rawIdx)) && Number(rawIdx) >= 0 ? Number(rawIdx) : null;
    const testUsername = typeof req.body?.testUsername === "string" ? req.body.testUsername.trim().slice(0, 64) : "";
    const respectUserCooldown = Boolean(req.body?.respectUserCooldown);

    const stats = await dispatchNotificationUnit(unit, {
      ignoreQuietHours,
      variantIndex,
      testUsername,
      respectUserCooldown,
    });
    await rescheduleNotificationUnitsTimer();

    const updated = await NotificationUnit.findById(id).lean();

    writeAuditLog({
      event: "notif_unit_dispatch",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: "NotificationUnit",
      documentId: String(unit._id),
      detail: `Manual dispatch "${unit.name}"${testUsername ? ` (test @${testUsername})` : ""}: sent=${stats.totalSent || 0}/${stats.totalEligible || 0}, inApp=${stats.created || 0}`,
    });

    return res.json({
      ok: true,
      result: stats,
      unit: updated ? serializeUnitForAdmin(updated) : null,
    });
  } catch (err) {
    console.error("Admin dispatch unit error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to dispatch notification unit." });
  }
}

export async function uploadAdminNotificationBanner(req, res) {
  const file = req.file;
  const tempPath = file?.path ? path.resolve(file.path) : "";
  try {
    if (!file || !tempPath) {
      return res.status(400).json({ ok: false, error: "Select a banner image file to upload." });
    }

    const ext = ALLOWED_BANNER_MIMES.get(String(file.mimetype || "").toLowerCase());
    if (!ext) {
      return res.status(400).json({
        ok: false,
        error: "Unsupported image format. Upload JPEG, PNG, WebP, or GIF.",
      });
    }

    if (Number(file.size || 0) > 5 * 1024 * 1024) {
      return res.status(400).json({ ok: false, error: "Banner image must be 5 MB or smaller." });
    }

    let finalUrl = "";
    if (isImageKitConfigured()) {
      const buffer = await fs.promises.readFile(tempPath);
      const uploaded = await imagekit.upload({
        file: buffer,
        fileName: `banner-${Date.now()}-${crypto.randomBytes(3).toString("hex")}${ext}`,
        folder: "/mmun-notification-banners",
      });
      finalUrl = uploaded?.url || "";
    }

    if (!finalUrl) {
      const bannerDir = path.resolve(process.cwd(), "mediafiles", "banners");
      await fs.promises.mkdir(bannerDir, { recursive: true });
      const destFilename = `unit-banner-${Date.now()}-${crypto.randomBytes(4).toString("hex")}${ext}`;
      const destPath = path.resolve(bannerDir, destFilename);
      await fs.promises.copyFile(tempPath, destPath);
      finalUrl = `/mediafiles/banners/${destFilename}`;
    }

    writeAuditLog({
      event: "notif_unit_banner_upload",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      detail: `Uploaded notification banner -> ${finalUrl}`,
    });

    return res.status(201).json({ ok: true, url: finalUrl });
  } catch (err) {
    console.error("Admin banner upload error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to process banner upload." });
  } finally {
    if (tempPath) {
      fs.promises.unlink(tempPath).catch(() => {});
    }
  }
}
