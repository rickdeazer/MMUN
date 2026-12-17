import mongoose from "mongoose";
import {
  userModel,
  Messages,
  interests,
  comments,
  followers,
  settings,
  Posts,
  postComments,
  Group,
  groupMessages,
  CallHistory,
  Announcement,
  AnnouncementComment,
  Announcer,
  NoticsSubscription,
  Notic,
  NoticPreference,
  Arena,
  Timetable,
  feedback,
  Application,
  JobListing,
  MabsListing,
  TmtPost,
  TmtRating,
  UserStatus,
  StudyFile,
  StudyFileComment,
  PushDeliveryLog,
  AdminAuditLog,
  InstitutionProfile,
} from "../../models/models.js";
import { escapeRegex } from "../files/fileHelpers.js";
import { getClientIp } from "../../middlewares/rateLimiter.js";
import {
  buildDateRangeKeys,
  clampInt,
  getGateTimezone,
  hasPermission,
  isDbReady,
  writeAuditLog,
} from "./adminController.js";

const READ_ONLY_COLLECTIONS = new Set([
  "AdminAuditLog",
  "PushDeliveryLog",
  "Messages",
  "groupMessages",
]);

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordHash",
  "resetTokenHash",
  "resetTokenExpiresAt",
  "fcmToken",
  "webFcmTokens",
  "pushDevices",
  "seenPostIds",
]);

const FORBIDDEN_PATCH_FIELDS = new Set([
  "_id",
  "id",
  "__v",
  "createdAt",
  "updatedAt",
  "singletonKey",
  "claimedByIp",
  "__proto__",
  "constructor",
  "prototype",
  ...SENSITIVE_KEYS,
]);

const SUPPORTED_SCHEMA_TYPES = new Set(["String", "Number", "Boolean", "Date", "Array"]);

function getEditableFieldMeta(spec) {
  if (!spec || READ_ONLY_COLLECTIONS.has(spec.key)) return [];
  const fields = [];
  const paths = spec.model?.schema?.paths || {};
  for (const [name, schemaType] of Object.entries(paths)) {
    if (!name || name.includes(".") || name.startsWith("$") || FORBIDDEN_PATCH_FIELDS.has(name)) {
      continue;
    }
    if (schemaType?.options?.immutable) continue;
    const instance = schemaType?.instance || "";
    if (!SUPPORTED_SCHEMA_TYPES.has(instance)) continue;
    if (instance === "Array") {
      const casterInstance = schemaType?.caster?.instance || "";
      if (casterInstance !== "String" && casterInstance !== "Number") continue;
    }
    const enumValues = Array.isArray(schemaType?.enumValues) && schemaType.enumValues.length
      ? schemaType.enumValues.filter((v) => v !== null && v !== undefined)
      : null;
    fields.push({
      name,
      type: instance === "Array" ? `${schemaType.caster.instance}[]` : instance,
      enumValues,
      maxlength: typeof schemaType?.options?.maxlength === "number" ? schemaType.options.maxlength : null,
    });
  }
  return fields;
}

function coercePatchValue(rawVal, fieldMeta) {
  const t = fieldMeta.type;
  if (rawVal === null || rawVal === undefined) {
    if (t === "String") return "";
    if (t === "Date") return null;
    if (t.endsWith("[]")) return [];
    return null;
  }
  if (t === "String") {
    if (typeof rawVal !== "string") throw new Error(`Field "${fieldMeta.name}" must be text.`);
    return rawVal;
  }
  if (t === "Boolean") {
    if (typeof rawVal === "boolean") return rawVal;
    if (rawVal === "true") return true;
    if (rawVal === "false") return false;
    throw new Error(`Field "${fieldMeta.name}" must be true or false.`);
  }
  if (t === "Number") {
    if (rawVal === "") return null;
    const num = Number(rawVal);
    if (!Number.isFinite(num)) throw new Error(`Field "${fieldMeta.name}" must be a valid number.`);
    return num;
  }
  if (t === "Date") {
    if (rawVal === "") return null;
    const d = new Date(rawVal);
    if (Number.isNaN(d.getTime())) throw new Error(`Field "${fieldMeta.name}" must be a valid date.`);
    return d;
  }
  if (t === "String[]") {
    if (Array.isArray(rawVal)) return rawVal.map((v) => String(v).trim()).filter(Boolean).slice(0, 100);
    if (typeof rawVal === "string") {
      return rawVal.split(",").map((s) => s.trim()).filter(Boolean).slice(0, 100);
    }
    throw new Error(`Field "${fieldMeta.name}" must be a list of strings.`);
  }
  if (t === "Number[]") {
    const arr = Array.isArray(rawVal)
      ? rawVal
      : typeof rawVal === "string"
        ? rawVal.split(",").map((s) => s.trim()).filter(Boolean)
        : null;
    if (!arr) throw new Error(`Field "${fieldMeta.name}" must be a list of numbers.`);
    return arr.slice(0, 100).map((v) => {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new Error(`Field "${fieldMeta.name}" contains an invalid number.`);
      return n;
    });
  }
  throw new Error(`Unsupported field type for "${fieldMeta.name}".`);
}

function summarizeVal(v) {
  if (v === null || v === undefined || v === "") return "empty";
  if (typeof v === "string") return `"${v.length > 48 ? `${v.slice(0, 47)}…` : v}"`;
  if (Array.isArray(v)) return `[${v.length} items]`;
  return String(v);
}

function sanitizeRecord(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (depth > 4) return "[nested]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && typeof value.toHexString === "function") {
    return value.toHexString();
  }
  if (Array.isArray(value)) {
    if (value.length > 40) {
      return [...value.slice(0, 40).map((v) => sanitizeRecord(v, depth + 1)), `… (+${value.length - 40} more)`];
    }
    return value.map((v) => sanitizeRecord(v, depth + 1));
  }
  if (typeof value === "object") {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(k)) continue;
      if (k === "__v") continue;
      out[k] = sanitizeRecord(v, depth + 1);
    }
    return out;
  }
  if (typeof value === "string" && value.length > 1500) {
    return `${value.slice(0, 1500)}…`;
  }
  return value;
}

function arrLen(val) {
  return Array.isArray(val) ? val.length : 0;
}

function docDate(doc, fallbackField = "createdAt") {
  return doc?.[fallbackField] || doc?.createdAt || doc?.updatedAt || doc?._id?.getTimestamp?.() || null;
}

function shortText(val, max = 72) {
  const s = String(val ?? "").replace(/\s+/g, " ").trim();
  if (!s || s === "null") return "—";
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function normalizeBucketLabel(raw, fallback = "Unspecified") {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw === "boolean") return raw ? "Yes" : "No";
  const s = String(raw).trim();
  return s && s.toLowerCase() !== "null" ? s : fallback;
}

async function groupCounts(model, field, { limit = 10, match = {}, fallback = "Unspecified" } = {}) {
  const rows = await model.aggregate([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: limit },
  ]);
  return rows.map((r) => ({
    label: normalizeBucketLabel(r._id, fallback),
    count: Number(r.count || 0),
  }));
}

// Strict allowlist of readable collections (AdminCredential intentionally excluded)
const COLLECTION_REGISTRY = [
  {
    key: "Users",
    label: "Users",
    category: "Core",
    model: userModel,
    searchFields: ["username", "email", "phone", "course", "Institution", "Role"],
    sort: { lastSeen: -1, createdAt: -1 },
    projection: "-password -resetTokenHash -resetTokenExpiresAt -fcmToken -webFcmTokens -pushDevices -seenPostIds",
    columns: ["Username", "Role", "Course / Year", "Institution", "Gender", "Last Active"],
    toCells: (d) => [
      shortText(d.username, 32),
      shortText(d.Role || "Student", 20),
      shortText([d.course, d.year].filter(Boolean).join(" · "), 36),
      shortText(d.Institution, 30),
      shortText(d.gender, 14),
      docDate(d, "lastSeen") || docDate(d, "lastLogin") || docDate(d, "createdAt"),
    ],
  },
  {
    key: "Interests",
    label: "Interests",
    category: "Social",
    model: interests,
    searchFields: ["from", "to", "status"],
    sort: { createdAt: -1, _id: -1 },
    columns: ["From", "To", "Status", "Time Note", "Recorded"],
    toCells: (d) => [
      shortText(d.from, 30),
      shortText(d.to, 30),
      shortText(d.status || "pending", 20),
      shortText(d.time, 26),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Followers",
    label: "Followers",
    category: "Social",
    model: followers,
    searchFields: ["from", "to"],
    sort: { _id: -1 },
    columns: ["Follower", "Following", "Recorded"],
    toCells: (d) => [shortText(d.from, 36), shortText(d.to, 36), docDate(d)],
  },
  {
    key: "Comments",
    label: "Profile Comments",
    category: "Social",
    model: comments,
    searchFields: ["from", "to", "comment"],
    sort: { _id: -1 },
    columns: ["From", "To", "Comment", "Likes", "Recorded"],
    toCells: (d) => [
      shortText(d.from, 26),
      shortText(d.to, 26),
      shortText(d.comment, 70),
      String(d.likes || 0),
      docDate(d),
    ],
  },
  {
    key: "Posts",
    label: "Feed Posts",
    category: "Content",
    model: Posts,
    searchFields: ["fromName", "description"],
    sort: { date: -1, _id: -1 },
    columns: ["Author", "Description", "Media", "Likes", "Comments", "Date"],
    toCells: (d) => [
      shortText(d.fromName, 26),
      shortText(d.description, 70),
      String(arrLen(d.mediaLinks)),
      String(d.likes || 0),
      String(arrLen(d.comments)),
      docDate(d, "date"),
    ],
  },
  {
    key: "postComments",
    label: "Post Comments",
    category: "Content",
    model: postComments,
    searchFields: ["from", "to", "comment"],
    sort: { time: -1, _id: -1 },
    columns: ["From", "To", "Comment", "Likes", "Time"],
    toCells: (d) => [
      shortText(d.from, 26),
      shortText(d.to, 26),
      shortText(d.comment, 70),
      String(d.likes || 0),
      docDate(d, "time"),
    ],
  },
  {
    key: "StudyFile",
    label: "Study Files",
    category: "Academics",
    model: StudyFile,
    searchFields: ["title", "owner", "course", "unitCode", "extension"],
    sort: { createdAt: -1 },
    columns: ["Title", "Owner", "Course", "Type", "Downloads", "Uploaded"],
    toCells: (d) => [
      shortText(d.title, 50),
      shortText(d.owner, 24),
      shortText([d.unitCode, d.course].filter(Boolean).join(" · "), 32),
      shortText(d.fileTypeLabel || d.extension, 10),
      String(d.downloadsCount || 0),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "StudyFileComment",
    label: "Study File Comments",
    category: "Academics",
    model: StudyFileComment,
    searchFields: ["author", "replyToAuthor", "text"],
    sort: { createdAt: -1 },
    columns: ["Author", "Reply To", "Text", "Source", "Created"],
    toCells: (d) => [
      shortText(d.author, 26),
      shortText(d.replyToAuthor, 24),
      shortText(d.text, 70),
      shortText(d.sourceType, 14),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Messages",
    label: "Direct Messages",
    category: "Messaging",
    model: Messages,
    searchFields: ["from", "to", "type"],
    sort: { createdAt: -1, _id: -1 },
    projection: "-text -content -questions",
    columns: ["From", "To", "Type", "Read", "Edited", "Sent"],
    toCells: (d) => [
      shortText(d.from, 28),
      shortText(d.to, 28),
      shortText(d.type || "text", 12),
      d.read ? "Yes" : "No",
      d.edited ? "Yes" : "No",
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Group",
    label: "Groups",
    category: "Messaging",
    model: Group,
    searchFields: ["name", "description"],
    sort: { createdAt: -1 },
    columns: ["Name", "Members", "Admins", "Banned", "Created"],
    toCells: (d) => [
      shortText(d.name, 42),
      String(arrLen(d.members)),
      String(arrLen(d.admins) || 1),
      String(arrLen(d.bannedMembers)),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "groupMessages",
    label: "Group Messages",
    category: "Messaging",
    model: groupMessages,
    searchFields: ["username", "type"],
    sort: { createdAt: -1, _id: -1 },
    projection: "-text -replyToPreview",
    columns: ["Sender", "Type", "Replies", "Deleted", "Sent"],
    toCells: (d) => [
      shortText(d.username, 28),
      shortText(d.type || "text", 16),
      String(d.replyCount || 0),
      d.deletedForEveryone ? "Yes" : "No",
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "CallHistory",
    label: "Call History",
    category: "Messaging",
    model: CallHistory,
    searchFields: ["caller", "receiver", "callType", "status"],
    sort: { startTime: -1 },
    columns: ["Caller", "Receiver", "Type", "Status", "Duration (s)", "Started"],
    toCells: (d) => [
      shortText(d.caller, 26),
      shortText(d.receiver, 26),
      shortText(d.callType, 10),
      shortText(d.status, 12),
      String(d.duration || 0),
      docDate(d, "startTime"),
    ],
  },
  {
    key: "Announcement",
    label: "Announcements",
    category: "Campus",
    model: Announcement,
    searchFields: ["title", "body", "authorUsername", "announcerId", "type"],
    sort: { createdAt: -1 },
    columns: ["Type", "Title", "Author", "Views", "Saved", "Created"],
    toCells: (d) => [
      shortText(d.type, 14),
      shortText(d.title || d.body, 56),
      shortText(d.authorUsername, 24),
      String(d.views || 0),
      String(arrLen(d.savedBy)),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "AnnouncementComment",
    label: "Announcement Comments",
    category: "Campus",
    model: AnnouncementComment,
    searchFields: ["authorUsername", "body"],
    sort: { createdAt: -1 },
    columns: ["Author", "Body", "Likes", "Created"],
    toCells: (d) => [
      shortText(d.authorUsername, 28),
      shortText(d.body, 78),
      String(d.likesCount || 0),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Announcer",
    label: "Announcers",
    category: "Campus",
    model: Announcer,
    searchFields: ["username", "announcerId", "role", "dept"],
    sort: { subscribersCount: -1, createdAt: -1 },
    columns: ["Username", "Channel ID", "Department", "Subscribers", "Verified"],
    toCells: (d) => [
      shortText(d.username, 26),
      shortText(d.announcerId, 24),
      shortText(d.dept, 34),
      String(d.subscribersCount || 0),
      d.verifiedBadge ? "Yes" : "No",
    ],
  },
  {
    key: "NoticsSubscription",
    label: "Channel Subscriptions",
    category: "Campus",
    model: NoticsSubscription,
    searchFields: ["subscriberUsername", "announcerId", "announcerUsername"],
    sort: { createdAt: -1 },
    columns: ["Subscriber", "Announcer", "Channel ID", "Subscribed"],
    toCells: (d) => [
      shortText(d.subscriberUsername, 28),
      shortText(d.announcerUsername, 28),
      shortText(d.announcerId, 26),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Arena",
    label: "Arenas (Events)",
    category: "Campus",
    model: Arena,
    searchFields: ["title", "host", "venue", "status"],
    sort: { createdAt: -1 },
    columns: ["Title", "Host", "Mode", "Status", "Attendees", "Event Date"],
    toCells: (d) => [
      shortText(d.title, 44),
      shortText(d.host, 24),
      shortText(d.joinMode, 12),
      shortText(d.status, 12),
      String(arrLen(d.attendees)),
      docDate(d, "date"),
    ],
  },
  {
    key: "Timetable",
    label: "Timetables",
    category: "Academics",
    model: Timetable,
    searchFields: ["title", "description", "authorUsername"],
    sort: { createdAt: -1 },
    columns: ["Title", "Author", "Saved", "Posted"],
    toCells: (d) => [
      shortText(d.title || d.description, 56),
      shortText(d.authorUsername, 28),
      String(arrLen(d.savedBy)),
      docDate(d, "postedDate"),
    ],
  },
  {
    key: "JobListing",
    label: "Job Listings",
    category: "Campus",
    model: JobListing,
    searchFields: ["title", "company", "type", "location", "owner"],
    sort: { createdAt: -1 },
    columns: ["Title", "Company", "Type", "Status", "Applicants", "Created"],
    toCells: (d) => [
      shortText(d.title, 42),
      shortText(d.company, 28),
      shortText(d.type, 16),
      d.closed ? "Closed" : "Open",
      String(d.applicantsCount || arrLen(d.applications)),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "MabsListing",
    label: "MABS Marketplace",
    category: "Campus",
    model: MabsListing,
    searchFields: ["title", "category", "intent", "seller", "location"],
    sort: { createdAt: -1 },
    columns: ["Title", "Intent", "Category", "Price", "Seller", "Offers"],
    toCells: (d) => [
      shortText(d.title, 40),
      shortText(d.intent, 12),
      shortText(d.category, 18),
      `KES ${Number(d.price || 0).toLocaleString("en-US")}`,
      shortText(d.seller, 22),
      String(arrLen(d.offers)),
    ],
  },
  {
    key: "TmtPost",
    label: "TMT Posts",
    category: "Campus",
    model: TmtPost,
    searchFields: ["owner", "destination", "customDestination", "meetupSpot", "mode"],
    sort: { createdAt: -1 },
    columns: ["Mode", "Destination", "Owner", "Status", "Requests", "Meetup"],
    toCells: (d) => [
      String(d.mode || "tmt").toUpperCase(),
      shortText(d.customDestination || d.destination, 34),
      shortText(d.owner, 24),
      d.cancelled ? "Cancelled" : "Active",
      String(arrLen(d.requests)),
      docDate(d, "meetupAt"),
    ],
  },
  {
    key: "TmtRating",
    label: "TMT Ratings",
    category: "Campus",
    model: TmtRating,
    searchFields: ["targetUser", "rater", "comment"],
    sort: { createdAt: -1 },
    columns: ["Rater", "Target", "Mode", "Stars", "Comment"],
    toCells: (d) => [
      shortText(d.rater, 24),
      shortText(d.targetUser, 24),
      String(d.mode || "tmt").toUpperCase(),
      `${d.stars || 0} / 5`,
      shortText(d.comment, 52),
    ],
  },
  {
    key: "UserStatus",
    label: "Active Statuses (24h)",
    category: "Content",
    model: UserStatus,
    searchFields: ["username", "text"],
    sort: { createdAt: -1 },
    columns: ["User", "Text", "Theme", "Viewers", "Expires"],
    toCells: (d) => [
      shortText(d.username, 26),
      shortText(d.text || (d.mediaUrl ? "[Media status]" : ""), 54),
      shortText(d.bgTheme, 18),
      String(arrLen(d.viewers)),
      docDate(d, "expiresAt"),
    ],
  },
  {
    key: "InstitutionProfile",
    label: "Institutions & Campuses",
    category: "Campus",
    model: InstitutionProfile,
    searchFields: ["name", "shortName", "slug", "presidentUsername", "motto"],
    sort: { verified: -1, updatedAt: -1 },
    columns: ["Institution", "Slug", "President", "Theme", "Verified", "Updated"],
    toCells: (d) => [
      shortText(d.name, 34),
      shortText(d.slug, 26),
      shortText(d.presidentUsername || "Unassigned", 22),
      shortText(d.aura?.preset || "archival-paper", 16),
      d.verified ? "Yes" : "No",
      docDate(d, "updatedAt"),
    ],
  },
  {
    key: "notics",
    label: "In-App Notifications",
    category: "Notifications",
    model: Notic,
    searchFields: ["recipientUsername", "actor", "headline", "channel"],
    sort: { createdAt: -1 },
    columns: ["Recipient", "Actor", "Channel", "Headline", "Unread", "Created"],
    toCells: (d) => [
      shortText(d.recipientUsername, 24),
      shortText(d.actor, 22),
      shortText(d.channel, 12),
      shortText(d.headline, 52),
      d.unread ? "Yes" : "No",
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "NoticPreference",
    label: "Notification Preferences",
    category: "Notifications",
    model: NoticPreference,
    searchFields: ["username", "style"],
    sort: { updatedAt: -1 },
    columns: ["Username", "Master", "Style", "Quiet Hours", "Updated"],
    toCells: (d) => [
      shortText(d.username, 28),
      d.master ? "On" : "Off",
      shortText(d.style, 18),
      d.quiet ? "On" : "Off",
      docDate(d, "updatedAt"),
    ],
  },
  {
    key: "feedback",
    label: "User Feedback",
    category: "Support",
    model: feedback,
    searchFields: ["username", "page", "vote", "ownOopinion"],
    sort: { createdAt: -1, _id: -1 },
    columns: ["User", "Page", "Vote", "Message", "Replied", "Time"],
    toCells: (d) => [
      shortText(d.username, 24),
      shortText(d.page, 22),
      shortText(d.vote, 10),
      shortText(d.ownOopinion, 56),
      d.repliedAt ? "Yes" : "No",
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "Application",
    label: "Team Applications",
    category: "Support",
    model: Application,
    searchFields: ["username", "firstName", "lastName", "email", "role", "status"],
    sort: { createdAt: -1 },
    columns: ["Applicant", "Username", "Role", "Status", "Submitted"],
    toCells: (d) => [
      shortText([d.firstName, d.lastName].filter(Boolean).join(" "), 32),
      shortText(d.username, 24),
      shortText(d.role, 26),
      shortText(d.status, 14),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "PushDeliveryLog",
    label: "Push Delivery Logs",
    category: "System",
    model: PushDeliveryLog,
    searchFields: ["type", "title", "message", "errorSummary"],
    sort: { createdAt: -1 },
    columns: ["Type", "Title", "Android OK", "Web OK", "Failed", "Sent"],
    toCells: (d) => [
      shortText(d.type, 12),
      shortText(d.title, 48),
      String(d.androidDelivered || 0),
      String(d.webDelivered || 0),
      String(d.failureCount || 0),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "AdminAuditLog",
    label: "Admin Audit Logs",
    category: "System",
    model: AdminAuditLog,
    searchFields: ["event", "actor", "status", "detail"],
    sort: { createdAt: -1 },
    columns: ["Event", "Actor", "Status", "IP", "Time"],
    toCells: (d) => [
      shortText(d.event, 26),
      shortText(d.actor, 22),
      shortText(d.status, 10),
      shortText(d.ip, 22),
      docDate(d, "createdAt"),
    ],
  },
  {
    key: "criticalSettings",
    label: "Critical Settings",
    category: "System",
    model: settings,
    searchFields: [],
    sort: { _id: -1 },
    columns: ["Total Online", "App State"],
    toCells: (d) => [String(d.totalOnline || 0), d.appState ? "Active" : "Paused"],
  },
];

const COLLECTION_MAP = new Map(COLLECTION_REGISTRY.map((c) => [c.key, c]));

export async function getAllCollectionCounts() {
  const counts = await Promise.all(
    COLLECTION_REGISTRY.map(async (entry) => ({
      key: entry.key,
      label: entry.label,
      category: entry.category,
      count: await entry.model.countDocuments({}).catch(() => 0),
    })),
  );
  return counts;
}

export async function getAdminInterests(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const timeZone = getGateTimezone();
    const rawDays = clampInt(req.query?.days, 30, 7, 90);
    const days = rawDays <= 7 ? 7 : rawDays <= 14 ? 14 : rawDays <= 30 ? 30 : 90;
    const statusFilter = typeof req.query?.status === "string" ? req.query.status.trim() : "all";
    const queryText = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const page = clampInt(req.query?.page, 1, 1, 500);
    const limit = 50;
    const skip = (page - 1) * limit;
    const cutoff = new Date(Date.now() - (days + 1) * 24 * 60 * 60 * 1000);

    const effectiveDateExpr = { $ifNull: ["$createdAt", { $toDate: "$_id" }] };
    const normalizedStatusExpr = {
      $let: {
        vars: { s: { $trim: { input: { $ifNull: ["$status", "pending"] } } } },
        in: { $cond: [{ $eq: ["$$s", ""] }, "pending", "$$s"] },
      },
    };

    const rowFilter = {};
    if (statusFilter !== "all" && statusFilter.length <= 40) {
      rowFilter.status = new RegExp(`^${escapeRegex(statusFilter)}$`, "i");
    }
    if (queryText) {
      const rx = new RegExp(escapeRegex(queryText), "i");
      rowFilter.$or = [{ from: rx }, { to: rx }, { status: rx }];
    }

    const [
      totalAll,
      statusAgg,
      timelineAgg,
      sendersAgg,
      receiversAgg,
      uniqueSendersList,
      uniqueReceiversList,
      filteredTotal,
      rawRows,
    ] = await Promise.all([
      interests.countDocuments({}),
      interests.aggregate([
        { $group: { _id: { $toLower: normalizedStatusExpr }, label: { $first: normalizedStatusExpr }, count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      interests.aggregate([
        { $addFields: { effectiveDate: effectiveDateExpr, normStatus: { $toLower: normalizedStatusExpr } } },
        { $match: { effectiveDate: { $gte: cutoff } } },
        {
          $group: {
            _id: {
              date: { $dateToString: { format: "%Y-%m-%d", date: "$effectiveDate", timezone: timeZone } },
              status: "$normStatus",
            },
            count: { $sum: 1 },
          },
        },
      ]),
      interests.aggregate([
        { $match: { from: { $type: "string", $ne: "" } } },
        { $group: { _id: "$from", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 8 },
      ]),
      interests.aggregate([
        { $match: { to: { $type: "string", $ne: "" } } },
        { $group: { _id: "$to", count: { $sum: 1 } } },
        { $sort: { count: -1, _id: 1 } },
        { $limit: 8 },
      ]),
      interests.distinct("from"),
      interests.distinct("to"),
      interests.countDocuments(rowFilter),
      interests.find(rowFilter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const statusKeys = statusAgg.map((s) => s._id);
    const statusBreakdown = statusAgg.map((s) => ({
      key: s._id,
      label: s.label || s._id,
      count: s.count,
      sharePct: totalAll > 0 ? Number(((s.count / totalAll) * 100).toFixed(1)) : 0,
    }));

    const acceptedEntry = statusAgg.find((s) => /accept|match|approv/i.test(s._id));
    const pendingEntry = statusAgg.find((s) => /pend|sent|wait/i.test(s._id));
    const acceptedCount = acceptedEntry ? acceptedEntry.count : 0;
    const pendingCount = pendingEntry ? pendingEntry.count : 0;
    const acceptanceRatePct =
      totalAll > 0 ? Number(((acceptedCount / totalAll) * 100).toFixed(1)) : 0;

    const bucketMap = new Map();
    for (const entry of timelineAgg) {
      const date = entry._id.date;
      if (!bucketMap.has(date)) bucketMap.set(date, {});
      bucketMap.get(date)[entry._id.status] = entry.count;
    }

    const rangeKeys = buildDateRangeKeys(days, timeZone).reverse();
    let windowTotal = 0;
    const timeline = rangeKeys.map(({ date, label }) => {
      const byStatus = {};
      const found = bucketMap.get(date) || {};
      let total = 0;
      for (const sk of statusKeys) {
        const c = found[sk] || 0;
        byStatus[sk] = c;
        total += c;
      }
      windowTotal += total;
      return { date, label, total, byStatus };
    });

    return res.json({
      ok: true,
      days,
      timeZone,
      totals: {
        totalAll,
        windowTotal,
        acceptedCount,
        pendingCount,
        acceptanceRatePct,
        uniqueSenders: uniqueSendersList.filter(Boolean).length,
        uniqueReceivers: uniqueReceiversList.filter(Boolean).length,
      },
      statusBreakdown,
      timeline,
      topSenders: sendersAgg.map((r) => ({ username: r._id, count: r.count })),
      topReceivers: receiversAgg.map((r) => ({ username: r._id, count: r.count })),
      page,
      total: filteredTotal,
      totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
      rows: rawRows.map((row) => ({
        id: String(row._id),
        from: row.from || "—",
        to: row.to || "—",
        status: (row.status || "pending").trim() || "pending",
        timeNote: row.time || "",
        createdAt: docDate(row, "createdAt"),
        updatedAt: row.updatedAt || null,
      })),
    });
  } catch (err) {
    console.error("Admin interests error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load interests data." });
  }
}

export async function getAdminAnalytics(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }

    const [
      collections,
      usersByRole,
      usersByGender,
      usersByYear,
      usersByRelationship,
      usersByInstitution,
      usersByCourse,
      usersVerified,
      pushCoverageAgg,
      filesByCategory,
      filesBySource,
      dmByType,
      groupMsgByType,
      callsByStatus,
      callsDurationAgg,
      announcementsByType,
      arenasByJoinMode,
      arenasByStatus,
      jobsByType,
      mabsByIntent,
      mabsByCategory,
      tmtByMode,
      tmtRatingsAgg,
      noticsByChannel,
      noticPrefByStyle,
      feedbackByVote,
      applicationsByStatus,
    ] = await Promise.all([
      getAllCollectionCounts(),
      groupCounts(userModel, "Role", { limit: 10, fallback: "Student" }),
      groupCounts(userModel, "gender", { limit: 8, fallback: "Not set" }),
      groupCounts(userModel, "year", { limit: 10, fallback: "Not set" }),
      groupCounts(userModel, "relationship", { limit: 8, fallback: "Not set" }),
      groupCounts(userModel, "Institution", { limit: 10, fallback: "Not set" }),
      groupCounts(userModel, "course", { limit: 12, fallback: "Not set" }),
      groupCounts(userModel, "emailVerified", { limit: 4, fallback: "Unverified" }),
      userModel.aggregate([
        {
          $project: {
            hasA: {
              $and: [{ $eq: [{ $type: "$fcmToken" }, "string"] }, { $ne: ["$fcmToken", ""] }],
            },
            hasW: { $gt: [{ $size: { $ifNull: ["$webFcmTokens", []] } }, 0] },
          },
        },
        {
          $project: {
            bucket: {
              $switch: {
                branches: [
                  { case: { $and: ["$hasA", "$hasW"] }, then: "Android + Web" },
                  { case: "$hasA", then: "Android only" },
                  { case: "$hasW", then: "Web only" },
                ],
                default: "No push token",
              },
            },
          },
        },
        { $group: { _id: "$bucket", count: { $sum: 1 } } },
        { $sort: { count: -1 } },
      ]),
      groupCounts(StudyFile, "fileCategory", { limit: 8 }),
      groupCounts(StudyFile, "sourceType", { limit: 8 }),
      groupCounts(Messages, "type", { limit: 6, fallback: "text" }),
      groupCounts(groupMessages, "type", { limit: 6, fallback: "text" }),
      groupCounts(CallHistory, "status", { limit: 8 }),
      CallHistory.aggregate([
        {
          $group: {
            _id: "$callType",
            count: { $sum: 1 },
            totalSeconds: { $sum: { $ifNull: ["$duration", 0] } },
          },
        },
      ]),
      groupCounts(Announcement, "type", { limit: 8 }),
      groupCounts(Arena, "joinMode", { limit: 6 }),
      groupCounts(Arena, "status", { limit: 4 }),
      groupCounts(JobListing, "type", { limit: 8 }),
      groupCounts(MabsListing, "intent", { limit: 6 }),
      groupCounts(MabsListing, "category", { limit: 8 }),
      groupCounts(TmtPost, "mode", { limit: 6 }),
      TmtRating.aggregate([
        { $group: { _id: "$stars", count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      groupCounts(Notic, "channel", { limit: 8 }),
      groupCounts(NoticPreference, "style", { limit: 6 }),
      groupCounts(feedback, "vote", { limit: 6 }),
      groupCounts(Application, "status", { limit: 6 }),
    ]);

    const sortedCollections = [...collections].sort((a, b) => b.count - a.count);
    const totalDocuments = sortedCollections.reduce((sum, c) => sum + c.count, 0);

    return res.json({
      ok: true,
      totalCollections: sortedCollections.length,
      totalDocuments,
      collections: sortedCollections,
      users: {
        byRole: usersByRole,
        byGender: usersByGender,
        byYear: usersByYear,
        byRelationship: usersByRelationship,
        byInstitution: usersByInstitution,
        byCourse: usersByCourse,
        byVerified: usersVerified.map((r) => ({
          label: r.label === "Yes" ? "Verified" : "Unverified",
          count: r.count,
        })),
        pushCoverage: pushCoverageAgg.map((r) => ({ label: r._id, count: r.count })),
      },
      modules: {
        filesByCategory,
        filesBySource,
        dmByType,
        groupMsgByType,
        callsByStatus,
        callsByType: callsDurationAgg.map((r) => ({
          label: normalizeBucketLabel(r._id, "voice"),
          count: r.count,
          totalMinutes: Math.round((r.totalSeconds || 0) / 60),
        })),
        announcementsByType,
        arenasByJoinMode,
        arenasByStatus,
        jobsByType,
        mabsByIntent,
        mabsByCategory,
        tmtByMode: tmtByMode.map((r) => ({ label: r.label.toUpperCase(), count: r.count })),
        tmtRatings: [1, 2, 3, 4, 5].map((star) => ({
          label: `${star} ★`,
          count: Number(tmtRatingsAgg.find((r) => r._id === star)?.count || 0),
        })),
        noticsByChannel,
        noticPrefByStyle,
        feedbackByVote,
        applicationsByStatus,
      },
    });
  } catch (err) {
    console.error("Admin analytics error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load database analytics." });
  }
}

export async function getAdminExplorer(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const rawKey = typeof req.query?.collection === "string" ? req.query.collection.trim() : "Users";
    const spec = COLLECTION_MAP.get(rawKey) || COLLECTION_REGISTRY[0];
    const queryText = typeof req.query?.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    const page = clampInt(req.query?.page, 1, 1, 500);
    const limit = 40;
    const skip = (page - 1) * limit;

    const filter = {};
    if (queryText && spec.searchFields.length > 0) {
      const rx = new RegExp(escapeRegex(queryText), "i");
      filter.$or = spec.searchFields.map((field) => ({ [field]: rx }));
    }

    const findQuery = spec.model.find(filter).sort(spec.sort).skip(skip).limit(limit);
    if (spec.projection) findQuery.select(spec.projection);

    const [total, docs, catalog] = await Promise.all([
      spec.model.countDocuments(filter),
      findQuery.lean(),
      req.query?.includeCatalog === "1" ? getAllCollectionCounts() : Promise.resolve(null),
    ]);

    const readOnly = READ_ONLY_COLLECTIONS.has(spec.key);
    return res.json({
      ok: true,
      collection: spec.key,
      label: spec.label,
      category: spec.category,
      readOnly,
      editableFields: readOnly ? [] : getEditableFieldMeta(spec),
      searchable: spec.searchFields.length > 0,
      searchHint: spec.searchFields.join(", "),
      columns: spec.columns,
      page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      catalog,
      rows: docs.map((doc) => ({
        id: String(doc._id),
        cells: spec.toCells(doc),
        record: sanitizeRecord(doc),
      })),
    });
  } catch (err) {
    console.error("Admin explorer error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to browse collection." });
  }
}

export async function patchAdminExplorerRecord(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const rawKey = typeof req.params?.collection === "string" ? req.params.collection.trim() : "";
    const id = typeof req.params?.id === "string" ? req.params.id.trim() : "";
    const spec = COLLECTION_MAP.get(rawKey);
    if (!spec) {
      return res.status(404).json({ ok: false, error: "Unknown collection." });
    }
    if (READ_ONLY_COLLECTIONS.has(spec.key)) {
      writeAuditLog({
        event: "record_patch",
        actor: req.admin.username,
        ip: getClientIp(req),
        status: "denied",
        collectionName: spec.key,
        documentId: id,
        detail: `Blocked write attempt against read-only collection ${spec.key}`,
      });
      return res.status(403).json({
        ok: false,
        error: `${spec.key} is strictly read-only and cannot be modified.`,
      });
    }
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: "Invalid document ID." });
    }

    const updates = req.body?.updates;
    const reason =
      typeof req.body?.reason === "string" ? req.body.reason.replace(/\s+/g, " ").trim().slice(0, 180) : "";
    if (!updates || typeof updates !== "object" || Array.isArray(updates)) {
      return res.status(400).json({ ok: false, error: "Provide an updates object." });
    }
    const keys = Object.keys(updates);
    if (keys.length === 0 || keys.length > 20) {
      return res.status(400).json({ ok: false, error: "Patch between 1 and 20 fields at a time." });
    }

    const metaMap = new Map(getEditableFieldMeta(spec).map((f) => [f.name, f]));
    const findQuery = spec.model.findById(id);
    if (spec.projection) findQuery.select(spec.projection);
    const beforeDoc = await findQuery.lean();
    if (!beforeDoc) {
      return res.status(404).json({ ok: false, error: "Record not found." });
    }

    const safeSet = {};
    const changes = [];
    for (const key of keys) {
      if (key.startsWith("$") || key.includes(".") || FORBIDDEN_PATCH_FIELDS.has(key)) {
        return res.status(400).json({ ok: false, error: `Field "${key}" is protected and cannot be edited.` });
      }
      const meta = metaMap.get(key);
      if (!meta) {
        return res.status(400).json({ ok: false, error: `Field "${key}" is not editable on ${spec.key}.` });
      }
      if (spec.key === "Users" && key === "Role") {
        if (!hasPermission(req.admin, "users_role")) {
          return res.status(403).json({ ok: false, error: "Changing user roles requires users_role permission." });
        }
        if (String(beforeDoc.username || "").toLowerCase() === String(req.admin.username || "").toLowerCase()) {
          return res.status(400).json({ ok: false, error: "You cannot modify your own role." });
        }
      }
      let nextVal;
      try {
        nextVal = coercePatchValue(updates[key], meta);
      } catch (coerceErr) {
        return res.status(400).json({ ok: false, error: coerceErr.message });
      }
      if (meta.enumValues && nextVal !== null && nextVal !== "" && !meta.enumValues.includes(nextVal)) {
        return res.status(400).json({
          ok: false,
          error: `Field "${key}" must be one of: ${meta.enumValues.join(", ")}.`,
        });
      }

      const prevSanitized = sanitizeRecord(beforeDoc[key] ?? null);
      const nextSanitized = sanitizeRecord(nextVal ?? null);
      if (JSON.stringify(prevSanitized) === JSON.stringify(nextSanitized)) {
        continue;
      }
      safeSet[key] = nextVal;
      changes.push({ field: key, before: prevSanitized, after: nextSanitized });
    }

    if (changes.length === 0) {
      return res.json({ ok: true, changed: false, changes: [], record: sanitizeRecord(beforeDoc) });
    }

    try {
      await spec.model.updateOne({ _id: beforeDoc._id }, { $set: safeSet }, { runValidators: true });
    } catch (valErr) {
      return res.status(400).json({ ok: false, error: valErr.message || "Validation failed." });
    }

    const afterQuery = spec.model.findById(beforeDoc._id);
    if (spec.projection) afterQuery.select(spec.projection);
    const afterDoc = await afterQuery.lean();

    const diffSummary = changes
      .map((c) => `${c.field}: ${summarizeVal(c.before)} -> ${summarizeVal(c.after)}`)
      .join("; ");
    const detail = `${spec.key}/${id} · ${diffSummary}${reason ? ` · note: ${reason}` : ""}`;

    writeAuditLog({
      event: req.method === "PUT" ? "record_put" : "record_patch",
      actor: req.admin.username,
      ip: getClientIp(req),
      status: "ok",
      collectionName: spec.key,
      documentId: id,
      changes,
      detail,
    });

    return res.json({
      ok: true,
      changed: true,
      changes,
      record: sanitizeRecord(afterDoc),
    });
  } catch (err) {
    console.error("Admin explorer patch error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to patch record." });
  }
}
