import mongoose from "mongoose";
import { UserRoleConfig } from "../../models/models.js";

export const FEATURE_PERMISSION_DEFS = [
  {
    key: "travel_view",
    label: "Browse Travel Vehicles",
    group: "Travel & Vehicles",
    description: "View available matatus, shuttles, routes, and fares.",
  },
  {
    key: "travel_book",
    label: "Book Travel Seats",
    group: "Travel & Vehicles",
    description: "Reserve seats and submit M-Pesa payment codes.",
  },
  {
    key: "travel_post_vehicles",
    label: "Post & Manage Vehicles",
    group: "Travel & Vehicles",
    description: "List matatus or shuttles on MMUN Travel and edit/remove own listings.",
  },
  {
    key: "travel_verify_payments",
    label: "Verify Own Vehicle Payments",
    group: "Travel & Vehicles",
    description: "View passenger bookings and verify or cancel payments on own vehicles.",
  },
  {
    key: "tmt_post",
    label: "Create TMT / TYT / SIT Posts",
    group: "Campus & Community",
    description: "Post walk and sit companion requests.",
  },
  {
    key: "posts_create",
    label: "Create Feed Posts & Reels",
    group: "Campus & Community",
    description: "Publish normal posts, updates, and reels.",
  },
  {
    key: "arenas_create",
    label: "Create Arenas & Events",
    group: "Campus & Community",
    description: "Create campus arenas and event rooms.",
  },
  {
    key: "files_upload",
    label: "Upload Study Files",
    group: "Campus & Community",
    description: "Upload notes, past papers, and shared documents.",
  },
  {
    key: "jobs_post",
    label: "Post Jobs & MABS Listings",
    group: "Jobs & Commerce",
    description: "Publish job opportunities and business/service listings.",
  },
  {
    key: "announcements_post",
    label: "Post Official Announcements",
    group: "Official Content",
    description: "Publish official news and campus notices.",
  },
];

export const ALL_FEATURE_PERMISSIONS = FEATURE_PERMISSION_DEFS.map((p) => p.key);
const VALID_FEATURE_SET = new Set(ALL_FEATURE_PERMISSIONS);

export const VALID_SIGNUP_PROFILE_MODES = new Set([
  "student",
  "department",
  "lecturer",
  "experience",
  "simple",
]);

const BASE_USER_PERMS = [
  "travel_view",
  "travel_book",
  "tmt_post",
  "posts_create",
];

export const DEFAULT_USER_ROLES = [
  {
    key: "student",
    name: "Student",
    signupLabel: "Student (VIR)",
    description: "Verified campus student account.",
    badge: "VIR",
    showOnSignup: true,
    signupProfileMode: "student",
    permissions: [...BASE_USER_PERMS, "arenas_create", "files_upload"],
    sortOrder: 10,
    active: true,
    isSystem: true,
  },
  {
    key: "lecturer",
    name: "Lecturer",
    signupLabel: "Lecturer (VIR)",
    description: "Academic staff and lecturers.",
    badge: "VIR",
    showOnSignup: true,
    signupProfileMode: "lecturer",
    permissions: [...BASE_USER_PERMS, "arenas_create", "files_upload", "announcements_post"],
    sortOrder: 20,
    active: true,
    isSystem: true,
  },
  {
    key: "department_worker",
    name: "Department Worker",
    signupLabel: "Department Worker (VNR)",
    description: "University department and support staff.",
    badge: "VNR",
    showOnSignup: true,
    signupProfileMode: "department",
    permissions: [...BASE_USER_PERMS, "files_upload", "announcements_post"],
    sortOrder: 30,
    active: true,
    isSystem: true,
  },
  {
    key: "announcer",
    name: "Announcer",
    signupLabel: "News/Notifications Announcer (VNR)",
    description: "Official campus announcers and news desks.",
    badge: "VNR",
    showOnSignup: true,
    signupProfileMode: "simple",
    permissions: [...BASE_USER_PERMS, "arenas_create", "announcements_post"],
    sortOrder: 40,
    active: true,
    isSystem: true,
  },
  {
    key: "advertiser",
    name: "Advertiser",
    signupLabel: "Advertisement Channel (VNR)",
    description: "Verified advertisers, promos, and travel operators.",
    badge: "VNR",
    showOnSignup: true,
    signupProfileMode: "simple",
    permissions: [
      ...BASE_USER_PERMS,
      "travel_post_vehicles",
      "travel_verify_payments",
      "jobs_post",
      "arenas_create",
    ],
    sortOrder: 50,
    active: true,
    isSystem: true,
  },
  {
    key: "employer",
    name: "Employer",
    signupLabel: "Student Employer (VNR)",
    description: "Businesses and recruiters posting student jobs.",
    badge: "VNR",
    showOnSignup: true,
    signupProfileMode: "simple",
    permissions: [...BASE_USER_PERMS, "jobs_post"],
    sortOrder: 60,
    active: true,
    isSystem: false,
  },
  {
    key: "travel_operator",
    name: "Travel Operator",
    signupLabel: "Travel / Matatu Operator (VNR)",
    description: "Verified matatu, shuttle, and sacco coordinators.",
    badge: "VNR",
    showOnSignup: true,
    signupProfileMode: "simple",
    permissions: [
      ...BASE_USER_PERMS,
      "travel_post_vehicles",
      "travel_verify_payments",
    ],
    sortOrder: 70,
    active: true,
    isSystem: false,
  },
  {
    key: "class_rep",
    name: "Class Rep",
    signupLabel: "Class Rep (VIR)",
    description: "Student class representatives.",
    badge: "VIR",
    showOnSignup: false,
    signupProfileMode: "student",
    permissions: [...BASE_USER_PERMS, "arenas_create", "files_upload", "announcements_post"],
    sortOrder: 80,
    active: true,
    isSystem: false,
  },
  {
    key: "official",
    name: "Official",
    signupLabel: "Campus Official (VIR)",
    description: "University officials and council members.",
    badge: "VIR",
    showOnSignup: false,
    signupProfileMode: "experience",
    permissions: [...BASE_USER_PERMS, "arenas_create", "files_upload", "announcements_post"],
    sortOrder: 90,
    active: true,
    isSystem: false,
  },
  {
    key: "president",
    name: "President",
    signupLabel: "Student President (VIR)",
    description: "Student union leadership.",
    badge: "VIR",
    showOnSignup: false,
    signupProfileMode: "student",
    permissions: [...BASE_USER_PERMS, "arenas_create", "files_upload", "announcements_post"],
    sortOrder: 95,
    active: true,
    isSystem: false,
  },
  {
    key: "admin",
    name: "Admin",
    signupLabel: "Admin",
    description: "Platform administrator with all user-facing features.",
    badge: "ADM",
    showOnSignup: false,
    signupProfileMode: "simple",
    permissions: [...ALL_FEATURE_PERMISSIONS],
    sortOrder: 100,
    active: true,
    isSystem: true,
  },
  {
    key: "founder",
    name: "Founder",
    signupLabel: "Founder",
    description: "Platform founder with all user-facing features.",
    badge: "FND",
    showOnSignup: false,
    signupProfileMode: "simple",
    permissions: [...ALL_FEATURE_PERMISSIONS],
    sortOrder: 110,
    active: true,
    isSystem: true,
  },
];

// ── Zero-Latency In-Memory Role Cache ──
const CACHE_TTL_MS = 5 * 60 * 1000;
let roleCacheList = [];
let roleCacheByName = new Map();
let roleCacheByKey = new Map();
let roleCacheLoadedAt = 0;
let seedAttempted = false;
let cacheRefreshPromise = null;

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

export function normalizeRoleKey(raw = "") {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
}

export function filterValidPermissions(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  for (const item of list) {
    if (typeof item !== "string") continue;
    const key = item.trim();
    if (VALID_FEATURE_SET.has(key)) seen.add(key);
  }
  return ALL_FEATURE_PERMISSIONS.filter((key) => seen.has(key));
}

export function formatRoleDoc(doc) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const name = String(obj.name || "Student").trim();
  const key = normalizeRoleKey(obj.key || name) || "student";
  const mode = VALID_SIGNUP_PROFILE_MODES.has(obj.signupProfileMode)
    ? obj.signupProfileMode
    : "simple";
  return {
    id: obj._id ? String(obj._id) : "",
    key,
    name,
    signupLabel: String(obj.signupLabel || name).trim(),
    description: String(obj.description || "").trim(),
    badge: String(obj.badge || "").trim(),
    showOnSignup: obj.showOnSignup !== false,
    signupProfileMode: mode,
    permissions: filterValidPermissions(obj.permissions),
    sortOrder: Number.isFinite(Number(obj.sortOrder)) ? Number(obj.sortOrder) : 0,
    active: obj.active !== false,
    isSystem: Boolean(obj.isSystem),
    updatedBy: String(obj.updatedBy || "").trim(),
    updatedAt: obj.updatedAt || null,
  };
}

function primeRoleCacheFromDocs(docs) {
  const nextList = [];
  const nextByName = new Map();
  const nextByKey = new Map();
  for (const d of docs) {
    const formatted = formatRoleDoc(d);
    nextList.push(formatted);
    nextByName.set(formatted.name.toLowerCase(), formatted);
    nextByKey.set(formatted.key.toLowerCase(), formatted);
  }
  nextList.sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  roleCacheList = nextList;
  roleCacheByName = nextByName;
  roleCacheByKey = nextByKey;
  roleCacheLoadedAt = Date.now();
}

// Pre-seed in-memory cache immediately so zero-latency checks work even before DB connects
primeRoleCacheFromDocs(DEFAULT_USER_ROLES);

export function getRoleConfigSync(roleNameOrKey = "Student") {
  const raw = String(roleNameOrKey || "Student").trim().toLowerCase();
  if (!raw) return roleCacheByKey.get("student") || formatRoleDoc(DEFAULT_USER_ROLES[0]);
  return (
    roleCacheByName.get(raw) ||
    roleCacheByKey.get(normalizeRoleKey(raw)) ||
    roleCacheByKey.get("student") ||
    formatRoleDoc(DEFAULT_USER_ROLES[0])
  );
}

export function resolvePermissionsSync(roleNameOrKey = "Student") {
  const raw = String(roleNameOrKey || "").trim().toLowerCase();
  if (raw === "admin" || raw === "founder") {
    return [...ALL_FEATURE_PERMISSIONS];
  }
  const role = getRoleConfigSync(roleNameOrKey);
  return role && Array.isArray(role.permissions) ? [...role.permissions] : [...BASE_USER_PERMS];
}

export function buildUserJwtRoleClaims(roleName = "Student", isTestAccount = false) {
  const cleanName = String(roleName || "Student").trim() || "Student";
  const roleConfig = getRoleConfigSync(cleanName);
  return {
    Role: cleanName,
    roleKey: roleConfig?.key || normalizeRoleKey(cleanName) || "student",
    permissions: resolvePermissionsSync(cleanName),
    isTestAccount: Boolean(isTestAccount),
  };
}

export function hasFeature(user, permOrList) {
  if (!user) return false;
  const roleLower = String(user.Role || "").trim().toLowerCase();
  if (roleLower === "admin" || roleLower === "founder") return true;

  const perms = Array.isArray(user.permissions)
    ? user.permissions
    : resolvePermissionsSync(user.Role || "Student");
  if (!perms.length) return false;

  if (Array.isArray(permOrList)) {
    return permOrList.some((p) => perms.includes(p));
  }
  return perms.includes(String(permOrList || "").trim());
}

export function sanitizeRolePayload(body = {}, { isUpdate = false } = {}) {
  const out = {};
  const errors = [];

  if (!isUpdate || body.name !== undefined) {
    const name = String(body.name || "").trim().replace(/\s+/g, " ").slice(0, 48);
    if (!name || name.length < 2) {
      errors.push("Role name must be at least 2 characters.");
    } else {
      out.name = name;
      if (!isUpdate) {
        out.key = normalizeRoleKey(body.key || name);
        if (!out.key || out.key.length < 2) {
          errors.push("Role key must contain letters or numbers.");
        }
      }
    }
  }

  if (!isUpdate || body.signupLabel !== undefined) {
    const fallbackName = out.name || "";
    const signupLabel = String(body.signupLabel || fallbackName).trim().slice(0, 80);
    if (!signupLabel || signupLabel.length < 2) {
      errors.push("Signup display label must be at least 2 characters.");
    } else {
      out.signupLabel = signupLabel;
    }
  }

  if (!isUpdate || body.description !== undefined) {
    out.description = String(body.description || "").trim().slice(0, 220);
  }

  if (!isUpdate || body.badge !== undefined) {
    out.badge = String(body.badge || "").trim().slice(0, 20);
  }

  if (!isUpdate || body.showOnSignup !== undefined) {
    out.showOnSignup = Boolean(body.showOnSignup);
  }

  if (!isUpdate || body.active !== undefined) {
    out.active = body.active !== false;
  }

  if (!isUpdate || body.signupProfileMode !== undefined) {
    const mode = String(body.signupProfileMode || "simple").trim().toLowerCase();
    out.signupProfileMode = VALID_SIGNUP_PROFILE_MODES.has(mode) ? mode : "simple";
  }

  if (!isUpdate || body.sortOrder !== undefined) {
    const num = Number(body.sortOrder);
    out.sortOrder = Number.isFinite(num) ? Math.max(-999, Math.min(9999, Math.floor(num))) : 0;
  }

  if (!isUpdate || body.permissions !== undefined) {
    out.permissions = filterValidPermissions(body.permissions);
  }

  return { data: out, errors };
}

export async function ensureDefaultRolesSeeded({ force = false } = {}) {
  if (!isDbReady()) return false;
  if (seedAttempted && !force) return false;
  seedAttempted = true;
  try {
    const existingCount = await UserRoleConfig.countDocuments({});
    if (existingCount === 0 || force) {
      const ops = DEFAULT_USER_ROLES.map((r) => ({
        updateOne: {
          filter: { key: r.key },
          update: { $setOnInsert: r },
          upsert: true,
        },
      }));
      await UserRoleConfig.bulkWrite(ops, { ordered: false });
    }
    await refreshRoleCache();
    return true;
  } catch (err) {
    seedAttempted = false;
    console.error("[roles] ensureDefaultRolesSeeded error:", err.message);
    return false;
  }
}

export async function refreshRoleCache() {
  if (!isDbReady()) return roleCacheList;
  if (cacheRefreshPromise) return cacheRefreshPromise;
  cacheRefreshPromise = (async () => {
    try {
      const docs = await UserRoleConfig.find({})
        .sort({ sortOrder: 1, name: 1 })
        .lean();
      if (docs.length > 0) {
        primeRoleCacheFromDocs(docs);
      }
      return roleCacheList;
    } catch (err) {
      console.error("[roles] refreshRoleCache error:", err.message);
      return roleCacheList;
    } finally {
      cacheRefreshPromise = null;
    }
  })();
  return cacheRefreshPromise;
}

export async function ensureRoleCacheFresh() {
  if (!isDbReady()) return roleCacheList;
  if (!seedAttempted) {
    await ensureDefaultRolesSeeded();
    return roleCacheList;
  }
  if (Date.now() - roleCacheLoadedAt > CACHE_TTL_MS) {
    await refreshRoleCache();
  }
  return roleCacheList;
}

export async function getAllRoles({ includeInactive = true } = {}) {
  await ensureRoleCacheFresh();
  const list = includeInactive
    ? roleCacheList
    : roleCacheList.filter((r) => r.active !== false);
  return list.map((r) => ({ ...r, permissions: [...r.permissions] }));
}

export async function getSignupRoles() {
  await ensureRoleCacheFresh();
  const filtered = roleCacheList.filter(
    (r) =>
      r.active !== false &&
      r.showOnSignup === true &&
      r.key !== "admin" &&
      r.key !== "founder",
  );
  if (filtered.length > 0) {
    return filtered.map((r) => ({
      key: r.key,
      name: r.name,
      signupLabel: r.signupLabel,
      description: r.description,
      badge: r.badge,
      signupProfileMode: r.signupProfileMode,
    }));
  }
  return DEFAULT_USER_ROLES.filter((r) => r.showOnSignup).map((r) => ({
    key: r.key,
    name: r.name,
    signupLabel: r.signupLabel,
    description: r.description,
    badge: r.badge,
    signupProfileMode: r.signupProfileMode,
  }));
}

export async function getRoleNamesForAdmin() {
  const roles = await getAllRoles({ includeInactive: true });
  return roles.map((r) => r.name);
}

export async function isValidRoleName(roleName) {
  await ensureRoleCacheFresh();
  const raw = String(roleName || "").trim().toLowerCase();
  if (!raw) return false;
  return roleCacheByName.has(raw);
}

export async function isAllowedSignupRole(roleName) {
  const signupRoles = await getSignupRoles();
  const raw = String(roleName || "").trim().toLowerCase();
  return signupRoles.find((r) => r.name.toLowerCase() === raw) || null;
}

export function serializeRoleJsonSafe(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
