import mongoose from "mongoose";
import {
  Announcement,
  Announcer,
  Arena,
  Notic,
  NoticPreference,
  NoticsSubscription,
  Posts,
  StudyFile,
  TmtPost,
  followers,
  interests,
  userModel,
} from "../models/models.js";
import {
  getUserPushTokens,
  sendBatchPushNotification,
  sendPushNotification,
} from "./pushNotificationService.js";
import { streamMarketingNotification } from "./notifications_pushers/notificationsDistributor.js";
import { normalizeCourse, normalizeYear } from "./files/fileHelpers.js";

/* ══════════════════════════════════════════════════════════════
   CENTRALIZED NOTICS PAGE CONTROLLER (Controllers/noticspagecontroller.js)
   - Holds the Notics notification engine & HTTP handlers
   - Any backend service can call createNoticAnnouncement({...}) or
     service helpers to save DB Notics, emit Socket.IO, and send
     Android/Web FCM push notifications.
   ══════════════════════════════════════════════════════════════ */

let ioInstance = null;

export function setNotifierIo(io) {
  ioInstance = io;
}

export function getNotifierIo() {
  return ioInstance;
}

const CHANNEL_KEYS = ["posts", "messages", "arenas", "nounces", "notics"];

const PREFERENCE_CATALOG = [
  { key: "master", label: "Allow Device Push Notifications", scope: "device", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "posts", label: "Posts Alerts", scope: "both", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "messages", label: "Messages Alerts", scope: "both", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "arenas", label: "Arenas Alerts", scope: "both", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "nounces", label: "Nounces Alerts", scope: "both", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "notics", label: "Notics & Disciples", scope: "both", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "style", label: "Device Alert Style", scope: "device", defaultApp: true, defaultDevice: true, defaultValue: "banner-sound" },
  { key: "preview", label: "Show Preview Text on Device", scope: "device", defaultApp: true, defaultDevice: true, defaultValue: true },
  { key: "quiet", label: "Quiet Hours (10 PM - 6:30 AM)", scope: "device", defaultApp: false, defaultDevice: false, defaultValue: false },
  { key: "mutedMilestones", label: "Mute Milestone Alerts", scope: "app", defaultApp: false, defaultDevice: false, defaultValue: false },
];

const DEFAULT_NOTIC_SETTINGS = {
  master: true,
  posts: true,
  messages: true,
  arenas: true,
  nounces: true,
  notics: true,
  appChannels: {
    posts: true,
    messages: true,
    arenas: true,
    nounces: true,
    notics: true,
  },
  deviceChannels: {
    posts: true,
    messages: true,
    arenas: true,
    nounces: true,
    notics: true,
  },
  style: "banner-sound",
  preview: true,
  quiet: false,
  mutedMilestones: false,
};

const VALID_STYLES = new Set(["banner-sound", "banner-silent", "in-app-only"]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function getAppBaseUrl() {
  const raw = process.env.PRODUCTION_URL || "";
  if (!raw) return "";
  return `https://${String(raw).replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
}

export function buildTargetUrl(path = "/notics") {
  const raw = String(path || "/notics").trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.startsWith("/") && !raw.startsWith("//") ? raw : `/${raw.replace(/^\/+/, "")}`;
  const base = getAppBaseUrl();
  return base ? `${base}${clean}` : clean;
}

function sanitizeInternalTargetUrl(path = "/notics") {
  const raw = String(path || "/notics").trim();
  if (raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return "/notics";
}

function truncateText(text, maxLen = 120) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function formatRelativeTime(dateInput) {
  if (!dateInput) return "Recently";
  const ts = new Date(dateInput).getTime();
  if (Number.isNaN(ts)) return "Recently";
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin} ${diffMin === 1 ? "min" : "mins"} ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr} ${diffHr === 1 ? "hr" : "hrs"} ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return "Yesterday";
  if (diffDay < 7) return `${diffDay} days ago`;
  return new Date(ts).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function isInsideQuietHours(now = new Date()) {
  const utcHour = now.getUTCHours();
  const utcMin = now.getUTCMinutes();
  const eatTotalMins = ((utcHour + 3) % 24) * 60 + utcMin;
  return eatTotalMins >= 22 * 60 || eatTotalMins < 6 * 60 + 30;
}

function formatDateBadge(dateStr) {
  if (!dateStr) return "";
  const d = new Date(String(dateStr).includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

function formatTime12(timeStr) {
  const m = String(timeStr || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return String(timeStr || "").trim();
  const hh24 = Number(m[1]);
  const mm = m[2];
  const suffix = hh24 >= 12 ? "PM" : "AM";
  const hh12 = hh24 % 12 || 12;
  return `${hh12}:${mm} ${suffix}`;
}

export function formatNoticDoc(doc) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  return {
    id: String(obj._id || obj.id || ""),
    group: obj.group || "activity",
    channel: obj.channel || "notics",
    catchyTag: obj.catchyTag || "",
    kindLabel: obj.kindLabel || "Update",
    kindMod: obj.kindMod || "",
    actor: obj.actor || "MMUN",
    headline: obj.headline || obj.description || "sent you an update",
    body: obj.body || "",
    timeLabel: formatRelativeTime(obj.createdAt),
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    avatar: obj.actorAvatar || "/mediafiles/defaultProfile.png",
    mediaImage: obj.mediaImage || "",
    targetType: obj.targetType || "notics",
    targetId: obj.targetId || "",
    targetUrl: obj.targetUrl || "/notics",
    unread: Boolean(obj.unread),
    joined: Boolean(obj.joined),
    liked: Boolean(obj.liked),
    saved: Boolean(obj.saved),
    kept: Boolean(obj.kept),
    likedBack: Boolean(obj.likedBack),
    followingBack: Boolean(obj.followingBack),
    thanked: Boolean(obj.thanked),
    muted: Boolean(obj.muted),
    requestStatus: obj.requestStatus || null,
    buttons: Array.isArray(obj.buttons) ? obj.buttons : [],
    detail: obj.detail || null,
  };
}

function normalizePreferenceState(existingDoc = null, incoming = null) {
  const docObj = typeof existingDoc?.toObject === "function" ? existingDoc.toObject() : existingDoc || {};
  const existingArr = Array.isArray(docObj.preferences) ? docObj.preferences : [];
  const existingMap = new Map(existingArr.filter((e) => e && e.key).map((e) => [String(e.key), e]));

  const incomingObj = incoming && typeof incoming === "object" ? incoming : {};
  const incomingArr = Array.isArray(incomingObj.preferences) ? incomingObj.preferences : [];
  const incomingMap = new Map(incomingArr.filter((e) => e && e.key).map((e) => [String(e.key), e]));

  const appChannelInput = incomingObj.appChannels && typeof incomingObj.appChannels === "object" ? incomingObj.appChannels : {};
  const deviceChannelInput = incomingObj.deviceChannels && typeof incomingObj.deviceChannels === "object" ? incomingObj.deviceChannels : {};

  const now = new Date();
  const preferences = PREFERENCE_CATALOG.map((def) => {
    const prev = existingMap.get(def.key);
    const inc = incomingMap.get(def.key);

    if (def.key === "style") {
      const candidate =
        typeof incomingObj.style === "string"
          ? incomingObj.style.trim()
          : typeof inc?.value === "string"
            ? inc.value.trim()
            : typeof prev?.value === "string"
              ? prev.value.trim()
              : typeof docObj.style === "string"
                ? docObj.style.trim()
                : def.defaultValue;
      const styleVal = VALID_STYLES.has(candidate) ? candidate : "banner-sound";
      const active = styleVal !== "in-app-only";
      return {
        key: def.key,
        label: def.label,
        scope: def.scope,
        appEnabled: true,
        deviceEnabled: active,
        enabled: active,
        value: styleVal,
        updatedAt: inc || typeof incomingObj.style === "string" ? now : prev?.updatedAt || now,
      };
    }

    if (CHANNEL_KEYS.includes(def.key)) {
      const legacyVal = docObj[def.key] !== undefined ? Boolean(docObj[def.key]) : def.defaultDevice;
      let appEnabled =
        prev?.appEnabled !== undefined ? Boolean(prev.appEnabled) : def.defaultApp;
      let deviceEnabled =
        prev?.deviceEnabled !== undefined
          ? Boolean(prev.deviceEnabled)
          : prev?.enabled !== undefined
            ? Boolean(prev.enabled)
            : legacyVal;

      if (typeof inc?.appEnabled === "boolean") appEnabled = inc.appEnabled;
      if (typeof appChannelInput[def.key] === "boolean") appEnabled = appChannelInput[def.key];

      if (typeof inc?.deviceEnabled === "boolean") deviceEnabled = inc.deviceEnabled;
      else if (typeof inc?.enabled === "boolean") deviceEnabled = inc.enabled;
      if (typeof deviceChannelInput[def.key] === "boolean") deviceEnabled = deviceChannelInput[def.key];
      else if (typeof incomingObj[def.key] === "boolean") deviceEnabled = incomingObj[def.key];

      return {
        key: def.key,
        label: def.label,
        scope: def.scope,
        appEnabled,
        deviceEnabled,
        enabled: deviceEnabled,
        value: deviceEnabled,
        updatedAt: inc || typeof incomingObj[def.key] === "boolean" || typeof appChannelInput[def.key] === "boolean" || typeof deviceChannelInput[def.key] === "boolean" ? now : prev?.updatedAt || now,
      };
    }

    const legacyBool = docObj[def.key] !== undefined ? Boolean(docObj[def.key]) : Boolean(def.defaultValue);
    let boolVal =
      prev?.enabled !== undefined
        ? Boolean(prev.enabled)
        : prev?.value !== undefined && typeof prev.value === "boolean"
          ? prev.value
          : legacyBool;

    if (typeof inc?.deviceEnabled === "boolean" && def.scope === "device") boolVal = inc.deviceEnabled;
    else if (typeof inc?.appEnabled === "boolean" && def.scope === "app") boolVal = inc.appEnabled;
    else if (typeof inc?.enabled === "boolean") boolVal = inc.enabled;
    else if (typeof inc?.value === "boolean") boolVal = inc.value;

    if (typeof incomingObj[def.key] === "boolean") boolVal = incomingObj[def.key];

    return {
      key: def.key,
      label: def.label,
      scope: def.scope,
      appEnabled: def.scope === "app" ? boolVal : true,
      deviceEnabled: def.scope === "device" ? boolVal : false,
      enabled: boolVal,
      value: boolVal,
      updatedAt: inc || typeof incomingObj[def.key] === "boolean" ? now : prev?.updatedAt || now,
    };
  });

  const byKey = new Map(preferences.map((p) => [p.key, p]));
  const appChannels = {};
  const deviceChannels = {};
  for (const ch of CHANNEL_KEYS) {
    const entry = byKey.get(ch);
    appChannels[ch] = entry ? Boolean(entry.appEnabled) : true;
    deviceChannels[ch] = entry ? Boolean(entry.deviceEnabled) : true;
  }

  return {
    preferences,
    summary: {
      master: Boolean(byKey.get("master")?.enabled ?? true),
      posts: deviceChannels.posts,
      messages: deviceChannels.messages,
      arenas: deviceChannels.arenas,
      nounces: deviceChannels.nounces,
      notics: deviceChannels.notics,
      appChannels,
      deviceChannels,
      style: String(byKey.get("style")?.value || "banner-sound"),
      preview: Boolean(byKey.get("preview")?.enabled ?? true),
      quiet: Boolean(byKey.get("quiet")?.enabled ?? false),
      mutedMilestones: Boolean(byKey.get("mutedMilestones")?.enabled ?? false),
      preferences,
    },
  };
}

function formatSettingsDoc(doc) {
  return normalizePreferenceState(doc, null).summary;
}

/**
 * Resolves the punchy, campus-familiar notification tag and copy for an announcement.
 */
export function buildCatchyAnnouncementCopy(announcement, announcerRole = "") {
  const type = String(announcement?.type || "class").toLowerCase();
  const title = String(announcement?.title || "").trim();
  const body = String(announcement?.body || "").trim();
  const meta = announcement?.meta || {};
  const author = String(announcement?.authorUsername || "Announcer").trim();
  const combined = `${title} ${body}`.toLowerCase();
  const roleLower = String(announcerRole || "").toLowerCase();

  const venue = String(meta.venue || "").trim();
  const dateStr = formatDateBadge(meta.date || meta.deadline);
  const timeStr = String(meta.from || meta.time || "").trim();
  const shortBody = truncateText(body, 115);

  const priority = String(meta.priority || "Normal").trim();
  const isUrgent = priority.toLowerCase() === "urgent";
  const isImportant = priority.toLowerCase() === "important";
  const priorityTag = isUrgent ? "URGENT · " : isImportant ? "Important · " : "";

  const fallbackSubject =
    type === "timetable"
      ? "Schedule Update"
      : type === "exam"
      ? "Exam Notice"
      : type === "cat"
      ? "CAT Notice"
      : type === "assignment"
      ? "Assignment Notice"
      : type === "reminder"
      ? "Campus Reminder"
      : "Class Notice";

  const subject = title || truncateText(body, 58) || fallbackSubject;

  const isExplicitExam =
    type === "exam" ||
    /\b(exam|examination|finals|special\s+exam|supplementary|clearance)\b/i.test(combined);
  const isExplicitCat =
    type === "cat" ||
    /\b(cat\s*[1-3i]*|c\.a\.t|continuous\s+assessment)\b/i.test(combined);
  const isAssignmentClassrep =
    type === "assignment" ||
    /\b(assignment|homework|submission|take-away|lab\s+report|project\s+due|class\s*rep|classrep)\b/i.test(combined) ||
    (roleLower.includes("rep") && /\b(submit|due|task|cat|lab)\b/i.test(combined));

  if (type === "timetable") {
    return {
      catchyTag: "TIMETABLE:",
      kindLabel: isUrgent ? "TIMETABLE · URGENT" : "TIMETABLE · Fresh Drop",
      kindMod: "is-admin",
      headline: `TIMETABLE: ${priorityTag}dropped ${truncateText(subject, 58)}`,
      inAppBody: `🗓️ ${subject} — Fresh timetable just landed from @${author}. Tap to zoom & pin it!`,
      pushTitle: `TIMETABLE: 🗓️ ${truncateText(subject, 58)}`,
      pushBody: `@${author} just posted a new timetable — tap to view & Keep it handy!`,
      isHeadsUp: isUrgent || isImportant,
    };
  }

  if (isExplicitCat && type !== "exam") {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "CAT:",
      kindLabel: isUrgent ? "CAT: URGENT Alert" : isImportant ? "CAT: Important Alert" : "CAT: Priority Alert",
      kindMod: "is-admin",
      headline: `CAT: 🚨 ${priorityTag}${truncateText(subject, 60)}`,
      inAppBody: `📝 ${loc ? `${loc} — ` : ""}${shortBody || "Lock in! Check room, seating & start time now."}`,
      pushTitle: `CAT: 🚨 ${truncateText(subject, 58)}`,
      pushBody: `${loc ? `📍 ${loc} — ` : ""}${shortBody || "CAT alert just dropped! Tap to lock the venue & time."}`,
      isHeadsUp: true,
    };
  }

  if (isExplicitExam) {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "EXAM:",
      kindLabel: isUrgent ? "EXAM: URGENT Dispatch" : "EXAM: Official Dispatch",
      kindMod: "is-admin",
      headline: `EXAM: 📋 ${priorityTag}${truncateText(subject, 60)}`,
      inAppBody: `🎓 ${loc ? `${loc} — ` : ""}${shortBody || "Don't get locked out! Check hall rules, card & seating details."}`,
      pushTitle: `EXAM: 📋 ${truncateText(subject, 58)}`,
      pushBody: `${loc ? `🏛️ ${loc} — ` : ""}${shortBody || "Urgent EXAM update — tap to inspect rooms & instructions."}`,
      isHeadsUp: true,
    };
  }

  if (isAssignmentClassrep) {
    const due = meta.deadline ? formatDateBadge(meta.deadline) : dateStr;
    return {
      catchyTag: "Assignment_Classrep:",
      kindLabel: isUrgent ? "Assignment · URGENT" : "Assignment_Classrep",
      kindMod: "is-admin",
      headline: `Assignment_Classrep: 📚 ${priorityTag}${truncateText(subject, 58)}`,
      inAppBody: `⏳ ${due ? `Due ${due} · ` : ""}${shortBody || "Your Class Rep just dropped submission instructions — check before portal closes!"}`,
      pushTitle: `Assignment_Classrep: 📚 ${truncateText(subject, 52)}`,
      pushBody: `${due ? `⏰ Due ${due} — ` : ""}${shortBody || "New task from Class Rep! Tap so you don't miss the deadline."}`,
      isHeadsUp: true,
    };
  }

  if (type === "class") {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "CLASS:",
      kindLabel: isUrgent ? "CLASS: URGENT Update" : isImportant ? "CLASS: Important Update" : "CLASS: Lecture Update",
      kindMod: "is-admin",
      headline: `CLASS: ${isUrgent ? "🚨 " : "🎓 "}${priorityTag}${truncateText(subject, 60)}`,
      inAppBody: `🏫 ${loc ? `${loc} — ` : ""}${shortBody || "New class briefing posted. Tap Save or Keep to stay sharp."}`,
      pushTitle: `CLASS: ${isUrgent ? "🚨 " : "🎓 "}${truncateText(subject, 56)}`,
      pushBody: `${loc ? `📍 ${loc} — ` : ""}${shortBody || "Class update from @" + author}`,
      isHeadsUp: isUrgent || isImportant,
    };
  }

  return {
    catchyTag: "REMINDER:",
    kindLabel: isUrgent ? "URGENT Reminder" : isImportant ? "Important Reminder" : "Campus Reminder",
    kindMod: "is-admin",
    headline: `${isUrgent ? "URGENT:" : isImportant ? "IMPORTANT:" : "REMINDER:"} ⏰ ${truncateText(subject, 60)}`,
    inAppBody: `📣 ${shortBody || "Important reminder waiting in Nounces — tap to view details."}`,
    pushTitle: `${isUrgent ? "URGENT 🔥:" : isImportant ? "IMPORTANT ⚡:" : "REMINDER ⏰:"} ${truncateText(subject, 52)}`,
    pushBody: shortBody || `@${author} sent a priority campus reminder. Tap to view!`,
    isHeadsUp: isUrgent || isImportant,
  };
}

/**
 * Core single/bulk Notic creator + Preference-aware FCM & Socket dispatcher.
 */
export async function dispatchNotic({
  recipients = [],
  group = "activity",
  channel = "notics",
  catchyTag = "",
  kindLabel = "Update",
  kindMod = "",
  actor = "MMUN",
  actorAvatar = "/mediafiles/defaultProfile.png",
  headline,
  body = "",
  mediaImage = "",
  targetType = "notics",
  targetId = "",
  targetUrl = "/notics",
  buttons = [],
  detail = null,
  pushTitle = "",
  pushBody = "",
  pushType = "msg",
  isHeadsUp = false,
  isMilestone = false,
  dedupeKey = null,
  sendPush = true,
  allowSelf = false,
  bypassPreferences = false,
}) {
  if (!isDbReady()) {
    return { created: 0, pushed: 0, reason: "Database offline" };
  }

  const cleanActor = String(actor || "MMUN").trim();
  const cleanRecipients = [
    ...new Set(
      (Array.isArray(recipients) ? recipients : [recipients])
        .map((u) => String(u || "").trim())
        .filter((u) => u && (allowSelf || u.toLowerCase() !== cleanActor.toLowerCase())),
    ),
  ];

  if (!cleanRecipients.length || !headline) {
    return { created: 0, pushed: 0, reason: "No eligible recipient" };
  }

  const [prefsDocs, usersDocs] = await Promise.all([
    NoticPreference.find({ username: { $in: cleanRecipients } }).lean(),
    sendPush
      ? userModel
          .find(
            { username: { $in: cleanRecipients } },
            { username: 1, fcmToken: 1, webFcmTokens: 1 },
          )
          .lean()
      : Promise.resolve([]),
  ]);

  const prefMap = new Map(prefsDocs.map((p) => [p.username, formatSettingsDoc(p)]));
  const tokenMap = new Map();
  for (const u of usersDocs) {
    const userTokens = getUserPushTokens(u);
    if (userTokens.length) {
      tokenMap.set(u.username, userTokens);
    }
  }

  const activeRecipients = bypassPreferences
    ? cleanRecipients
    : cleanRecipients.filter((uname) => {
        const p = prefMap.get(uname);
        if (!p) return true;
        if (isMilestone && p.mutedMilestones) return false;
        if (p.appChannels && p.appChannels[channel] === false) return false;
        return true;
      });

  if (!activeRecipients.length) {
    return { created: 0, pushed: 0, reason: "Blocked by recipient notification preferences" };
  }

  let finalRecipients = activeRecipients;
  if (dedupeKey) {
    const existing = await Notic.find(
      { recipientUsername: { $in: activeRecipients }, dedupeKey },
      { recipientUsername: 1 },
    ).lean();
    const alreadySet = new Set(existing.map((d) => d.recipientUsername));
    finalRecipients = activeRecipients.filter((u) => !alreadySet.has(u));
    if (!finalRecipients.length) {
      return { created: 0, pushed: 0 };
    }
  }

  const safeTargetUrl = sanitizeInternalTargetUrl(targetUrl);

  const docsToInsert = finalRecipients.map((recipientUsername) => ({
    username: recipientUsername,
    description: headline,
    recipientUsername,
    group,
    channel,
    catchyTag,
    kindLabel,
    kindMod,
    actor: cleanActor,
    actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
    headline,
    body,
    mediaImage: mediaImage || "",
    targetType,
    targetId: String(targetId || ""),
    targetUrl: safeTargetUrl,
    unread: true,
    detail,
    buttons,
    dedupeKey,
  }));

  const inserted = await Notic.insertMany(docsToInsert, { ordered: false }).catch((err) => {
    console.warn("[noticspagecontroller] insertMany warning:", err.message);
    return [];
  });

  if (ioInstance && inserted.length) {
    for (const doc of inserted) {
      const room = `user:${String(doc.recipientUsername).toLowerCase()}`;
      ioInstance.to(room).emit("new_notic", formatNoticDoc(doc));
    }
  }

  let pushed = 0;
  if (sendPush) {
    const quietNow = isInsideQuietHours();
    const fullPreviewTokens = [];
    const redactedTokens = [];

    for (const uname of finalRecipients) {
      const userTokens = tokenMap.get(uname);
      if (!userTokens || !userTokens.length) continue;

      const pref = prefMap.get(uname) || DEFAULT_NOTIC_SETTINGS;
      if (!bypassPreferences) {
        if (!pref.master) continue;
        if (pref.deviceChannels?.[channel] === false || pref[channel] === false) continue;
        if (pref.style === "in-app-only") continue;
        if (pref.quiet && quietNow && !isHeadsUp) continue;
      }

      if (!bypassPreferences && pref.preview === false) {
        redactedTokens.push(...userTokens);
      } else {
        fullPreviewTokens.push(...userTokens);
      }
    }

    const resolvedTitle = pushTitle || `${cleanActor} ${headline}`;
    const resolvedBody = pushBody || body || "Open MMUN Notics to view.";
    const resolvedRedirect = buildTargetUrl(safeTargetUrl);
    const pushImages = [mediaImage, actorAvatar].filter(
      (u) => typeof u === "string" && u.trim() && !u.startsWith("data:"),
    );

    if (fullPreviewTokens.length) {
      const res = await sendBatchPushNotification({
        type: pushType,
        tokens: fullPreviewTokens,
        title: resolvedTitle,
        message: resolvedBody,
        redirectUrl: resolvedRedirect,
        isHeadsUp,
        images: pushImages,
      });
      pushed += res.sentCount;
    }

    if (redactedTokens.length) {
      const res = await sendBatchPushNotification({
        type: pushType,
        tokens: redactedTokens,
        title: "MMUN Alert",
        message: "You have a new update waiting inside MMUN Notics.",
        redirectUrl: resolvedRedirect,
        isHeadsUp: false,
        images: [],
      });
      pushed += res.sentCount;
    }
  }

  return { created: inserted.length, pushed };
}

/**
 * Streams active users in batches to persist DB Notics + send Android/Web FCM pushes
 * without blocking HTTP handlers or holding large arrays in memory.
 */
export async function broadcastNoticAnnouncement({
  actor = "MMUN",
  excludeUsernames = [],
  institution = "",
  limit = 400,
  ...rest
}) {
  if (!isDbReady()) {
    return { created: 0, pushed: 0 };
  }

  const cleanActor = String(actor || "MMUN").trim();
  const excludes = [
    ...new Set(
      [cleanActor, ...(Array.isArray(excludeUsernames) ? excludeUsernames : [])]
        .map((u) => String(u || "").trim())
        .filter(Boolean),
    ),
  ];

  const userQuery = excludes.length ? { username: { $nin: excludes } } : {};
  if (institution) {
    userQuery.Institution = institution;
  }

  const maxUsers = Number.isFinite(Number(limit)) ? Math.max(1, Math.min(2000, Number(limit))) : 400;

  let users = await userModel
    .find(userQuery, { username: 1 })
    .sort({ lastSeen: -1, updatedAt: -1 })
    .limit(maxUsers)
    .lean();

  if (!users.length && institution) {
    const fallbackQuery = excludes.length ? { username: { $nin: excludes } } : {};
    users = await userModel
      .find(fallbackQuery, { username: 1 })
      .sort({ lastSeen: -1, updatedAt: -1 })
      .limit(maxUsers)
      .lean();
  }

  const allUsernames = users.map((u) => u.username).filter(Boolean);
  if (!allUsernames.length) {
    return { created: 0, pushed: 0 };
  }

  let totalCreated = 0;
  let totalPushed = 0;
  const BATCH_SIZE = 250;

  for (let i = 0; i < allUsernames.length; i += BATCH_SIZE) {
    const chunk = allUsernames.slice(i, i + BATCH_SIZE);
    const stats = await dispatchNotic({
      ...rest,
      actor: cleanActor,
      recipients: chunk,
    });
    totalCreated += stats.created;
    totalPushed += stats.pushed;
  }

  return { created: totalCreated, pushed: totalPushed };
}

/**
 * Universal centralized entry point for ANY backend service/controller to add
 * a new announcement/notification to DB, emit Socket.IO, and send Android/Web pushes.
 */
export function createNoticAnnouncement(options = {}) {
  const { broadcast = false, async = false, ...rest } = options || {};

  const runner = async () => {
    try {
      if (broadcast) {
        return await broadcastNoticAnnouncement(rest);
      }
      return await dispatchNotic(rest);
    } catch (err) {
      console.warn("[noticspagecontroller] createNoticAnnouncement warning:", err.message);
      return { created: 0, pushed: 0 };
    }
  };

  if (async) {
    setImmediate(runner);
    return Promise.resolve({ queued: true });
  }

  return runner();
}

/* ══════════════════════════════════════════════════════════════
   SERVICE-SPECIFIC NOTIFICATION PRODUCERS
   ══════════════════════════════════════════════════════════════ */

export async function notifyAnnouncementSubscribers(announcementDoc, announcerDoc = null) {
  if (!announcementDoc || !isDbReady()) {
    return { created: 0, pushed: 0 };
  }

  try {
    const announcerId = String(announcementDoc.announcerId || "").trim();
    const authorUsername = String(announcementDoc.authorUsername || "").trim();

    const [subDocs, announcerRecord] = await Promise.all([
      announcerId
        ? NoticsSubscription.find({ announcerId }, { subscriberUsername: 1 }).lean()
        : [],
      announcerDoc
        ? Promise.resolve(announcerDoc)
        : announcerId
          ? Announcer.findOne({ announcerId }, { subscribers: 1, role: 1 }).lean()
          : null,
    ]);

    const subUsernames = new Set([
      ...subDocs.map((s) => s.subscriberUsername),
      ...(Array.isArray(announcerRecord?.subscribers) ? announcerRecord.subscribers : []),
    ]);

    if (subUsernames.size === 0) {
      const authorUser = await userModel
        .findOne({ username: authorUsername }, { Institution: 1, course: 1 })
        .lean();
      const scopeQuery = {
        username: { $ne: authorUsername },
      };
      if (authorUser?.Institution) {
        scopeQuery.Institution = authorUser.Institution;
      }
      const peers = await userModel
        .find(scopeQuery, { username: 1 })
        .sort({ lastSeen: -1 })
        .limit(150)
        .lean();
      for (const p of peers) {
        if (p.username) subUsernames.add(p.username);
      }
    }

    subUsernames.delete(authorUsername);
    const recipients = [...subUsernames];
    if (!recipients.length) return { created: 0, pushed: 0 };

    const copy = buildCatchyAnnouncementCopy(announcementDoc, announcerRecord?.role);
    const annIdStr = String(announcementDoc._id || "");
    const meta = announcementDoc.meta || {};
    const detailLines = [
      meta.date ? `Date: ${formatDateBadge(meta.date)}` : "",
      meta.from || meta.time ? `Time: ${meta.from || meta.time}${meta.to ? ` - ${meta.to}` : ""}` : "",
      meta.venue ? `Venue: ${meta.venue}` : "",
      meta.duration ? `Duration: ${meta.duration}` : "",
      meta.deadline ? `Deadline: ${formatDateBadge(meta.deadline)}` : "",
    ]
      .filter(Boolean)
      .join(" · ");

    const buttons =
      announcementDoc.type === "timetable"
        ? [
            { action: "view-timetable", label: "Open Timetable", style: "is-primary" },
            { action: "save-nounce", label: "Save", style: "" },
          ]
        : [
            { action: "view-nounce", label: "Click to View", style: "is-primary" },
            { action: "save-nounce", label: "Save", style: "" },
            { action: "keep-nounce", label: "Keep", style: "" },
          ];

    const result = await createNoticAnnouncement({
      recipients,
      group: "activity",
      channel: "nounces",
      catchyTag: copy.catchyTag,
      kindLabel: copy.kindLabel,
      kindMod: copy.kindMod,
      actor: authorUsername,
      actorAvatar: announcementDoc.authorAvatar || "/mediafiles/defaultProfile.png",
      headline: copy.headline,
      body: copy.inAppBody,
      mediaImage: announcementDoc.image || "",
      targetType: announcementDoc.type === "timetable" ? "timetable" : "nounce",
      targetId: annIdStr,
      targetUrl: "/notics?tab=nounces",
      buttons,
      detail: {
        title: `${copy.catchyTag} ${announcementDoc.title || truncateText(announcementDoc.body, 58) || "Campus Update"}`,
        meta: detailLines || `Published by @${authorUsername}`,
        notes: announcementDoc.body || "Open Nounces to view full notice and poster.",
      },
      pushTitle: copy.pushTitle,
      pushBody: copy.pushBody,
      isHeadsUp: copy.isHeadsUp,
      dedupeKey: `nounce:${annIdStr}`,
    });

    if (ioInstance) {
      ioInstance.emit("new_nounce", {
        id: annIdStr,
        type: announcementDoc.type,
        title: announcementDoc.title,
        announcerId,
        authorUsername,
      });
    }

    return result;
  } catch (err) {
    console.warn("[noticspagecontroller] notifyAnnouncementSubscribers warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

export async function notifyArenaCreated(arenaDoc) {
  if (!arenaDoc || !isDbReady()) return;
  try {
    const host = String(arenaDoc.host || "").trim();
    const dateShort = arenaDoc.date
      ? new Date(arenaDoc.date).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
      : "";
    const metaStr = [arenaDoc.venue, dateShort, arenaDoc.timeFrom].filter(Boolean).join(" · ");
    const img =
      (Array.isArray(arenaDoc.images) && arenaDoc.images[0]) || arenaDoc.image || "";

    await createNoticAnnouncement({
      broadcast: true,
      limit: 250,
      group: "activity",
      channel: "arenas",
      catchyTag: "ARENA:",
      kindLabel: "New Arena 🎉",
      kindMod: "is-arena",
      actor: host,
      actorAvatar: arenaDoc.hostPic || "/mediafiles/defaultProfile.png",
      headline: "dropped a brand-new Arena!",
      body: `🎉 ${arenaDoc.title}${metaStr ? ` (${metaStr})` : ""} — pull up with your squad!`,
      mediaImage: img,
      targetType: "arena",
      targetId: String(arenaDoc._id || ""),
      targetUrl: "/notics",
      buttons: [
        { action: "visit-arena", label: "Visit", style: "is-primary" },
        { action: "join-arena", label: "Join", style: "is-success" },
        { action: "like-arena", label: "Like", style: "" },
      ],
      detail: {
        title: arenaDoc.title || "Campus Arena",
        meta: `Hosted by @${host}${metaStr ? ` · ${metaStr}` : ""}`,
        notes: arenaDoc.desc || "Tap Join to save your spot in this Arena.",
      },
      pushTitle: `ARENA: 🎉 ${truncateText(arenaDoc.title, 54)}`,
      pushBody: `@${host} just launched a new Arena${metaStr ? ` at ${metaStr}` : ""}. Tap Visit or Join!`,
      isHeadsUp: true,
      dedupeKey: `arena:${String(arenaDoc._id || "")}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaCreated warning:", err.message);
  }
}

export async function notifyArenaApplicant({ arena, applicantUsername, applicantAvatar = "" }) {
  const host = String(arena?.host || "").trim();
  const applicant = String(applicantUsername || "").trim();
  if (!arena || !host || !applicant || host === applicant || !isDbReady()) return;

  try {
    let avatar = applicantAvatar;
    if (!avatar) {
      const u = await userModel.findOne({ username: applicant }, { profileLink: 1 }).lean();
      avatar = u?.profileLink || "/mediafiles/defaultProfile.png";
    }
    const arenaId = String(arena._id || arena.id || "");
    const attendeesCount = Array.isArray(arena.attendees) ? arena.attendees.length : Number(arena.joinedCount || 1);
    const title = truncateText(arena.title || "your Arena", 60);

    await createNoticAnnouncement({
      recipients: [host],
      group: "activity",
      channel: "arenas",
      catchyTag: "ARENA_JOIN:",
      kindLabel: "Arena Applicant 🙌",
      kindMod: "is-arena",
      actor: applicant,
      actorAvatar: avatar,
      headline: `joined your Arena "${title}"!`,
      body: `🙌 @${applicant} is attending "${title}". Total attendees: ${attendeesCount}.`,
      mediaImage: (Array.isArray(arena.images) && arena.images[0]) || arena.image || "",
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [
        { action: "visit-arena", label: "View Arena", style: "is-primary" },
        { action: "view-profile", label: "View Profile", style: "" },
      ],
      detail: {
        title: `New Arena Applicant · ${title}`,
        meta: `@${applicant} joined · ${attendeesCount} total attending`,
        notes: arena.venue ? `Venue: ${arena.venue}` : "Open Arenas to see your attendee list.",
      },
      pushTitle: `Arena Update 🙌`,
      pushBody: `@${applicant} joined your Arena "${title}" (${attendeesCount} attending).`,
      isHeadsUp: false,
      dedupeKey: arenaId ? `arena-join:${arenaId}:${applicant}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaApplicant warning:", err.message);
  }
}

export async function notifyArenaInspired({ arena, actorUsername, actorAvatar = "" }) {
  const host = String(arena?.host || "").trim();
  const actor = String(actorUsername || "").trim();
  if (!arena || !host || !actor || host === actor || !isDbReady()) return;

  try {
    let avatar = actorAvatar;
    if (!avatar) {
      const u = await userModel.findOne({ username: actor }, { profileLink: 1 }).lean();
      avatar = u?.profileLink || "/mediafiles/defaultProfile.png";
    }
    const arenaId = String(arena._id || arena.id || "");
    const title = truncateText(arena.title || "your Arena", 60);

    await createNoticAnnouncement({
      recipients: [host],
      group: "activity",
      channel: "arenas",
      catchyTag: "ARENA_LIKE:",
      kindLabel: "Arena Love ❤️",
      kindMod: "is-arena",
      actor,
      actorAvatar: avatar,
      headline: `got inspired by your Arena "${title}"!`,
      body: `❤️ @${actor} liked "${title}".`,
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [{ action: "visit-arena", label: "View Arena", style: "is-primary" }],
      pushTitle: `Arena Love ❤️`,
      pushBody: `@${actor} liked your Arena "${title}".`,
      isHeadsUp: false,
      dedupeKey: arenaId ? `arena-inspire:${arenaId}:${actor}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaInspired warning:", err.message);
  }
}

export async function notifyArenaJoinRequest({ arena, applicantUsername, applicantAvatar = "" }) {
  const host = String(arena?.host || "").trim();
  const applicant = String(applicantUsername || "").trim();
  if (!arena || !host || !applicant || host === applicant || !isDbReady()) return;

  try {
    let avatar = applicantAvatar;
    if (!avatar) {
      const u = await userModel.findOne({ username: applicant }, { profileLink: 1 }).lean();
      avatar = u?.profileLink || "/mediafiles/defaultProfile.png";
    }
    const arenaId = String(arena._id || arena.id || "");
    const title = truncateText(arena.title || "your Arena", 60);

    await createNoticAnnouncement({
      recipients: [host],
      group: "activity",
      channel: "arenas",
      catchyTag: "ARENA_REQ:",
      kindLabel: "Arena Join Request",
      kindMod: "is-arena",
      actor: applicant,
      actorAvatar: avatar,
      headline: `requested to join "${title}"`,
      body: `@${applicant} asked for permission to join "${title}". Open your Arena Roster to approve or decline.`,
      mediaImage: (Array.isArray(arena.images) && arena.images[0]) || arena.image || "",
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [
        { action: "visit-arena", label: "Review Request", style: "is-primary" },
        { action: "view-profile", label: "View Profile", style: "" },
      ],
      detail: {
        title: `Join Request · ${title}`,
        meta: `From @${applicant}`,
        notes: "Open Hosting -> View Roster in Arenas to accept or decline this request.",
      },
      pushTitle: `Arena Join Request`,
      pushBody: `@${applicant} requested to join "${title}".`,
      isHeadsUp: true,
      dedupeKey: arenaId ? `arena-req:${arenaId}:${applicant}:${Date.now()}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaJoinRequest warning:", err.message);
  }
}

export async function notifyArenaJoinDecision({ arena, targetUsername, approved = true }) {
  const host = String(arena?.host || "MMUN").trim();
  const target = String(targetUsername || "").trim();
  if (!arena || !target || target === host || !isDbReady()) return;

  try {
    const arenaId = String(arena._id || arena.id || "");
    const title = truncateText(arena.title || "Campus Arena", 60);

    await createNoticAnnouncement({
      recipients: [target],
      group: "activity",
      channel: "arenas",
      catchyTag: approved ? "ARENA_APPROVED:" : "ARENA_DECLINED:",
      kindLabel: approved ? "Request Approved" : "Request Update",
      kindMod: "is-arena",
      actor: host,
      actorAvatar: arena.hostPic || "/mediafiles/defaultProfile.png",
      headline: approved
        ? `approved your request to join "${title}"!`
        : `declined your join request for "${title}"`,
      body: approved
        ? `Your spot in "${title}" is confirmed! Tap View Arena for venue and schedule details.`
        : `@${host} did not approve your join request for "${title}".`,
      mediaImage: (Array.isArray(arena.images) && arena.images[0]) || arena.image || "",
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [{ action: "visit-arena", label: "View Arena", style: "is-primary" }],
      pushTitle: approved ? `Approved: ${title}` : `Arena Request Update`,
      pushBody: approved
        ? `Your request to join "${title}" was approved!`
        : `@${host} declined your request for "${title}".`,
      isHeadsUp: approved,
      dedupeKey: arenaId ? `arena-decision:${arenaId}:${target}:${approved ? "yes" : "no"}:${Date.now()}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaJoinDecision warning:", err.message);
  }
}

export async function notifyArenaUpdated({
  arena,
  actorUsername = "",
  summary = "",
  status = "updated",
}) {
  if (!arena || !isDbReady()) return { created: 0, pushed: 0 };
  try {
    const host = String(actorUsername || arena.host || "MMUN").trim();
    const arenaId = String(arena._id || arena.id || "");
    const title = truncateText(arena.title || "Campus Arena", 58);
    const attendees = Array.isArray(arena.attendees) ? arena.attendees : [];
    const inspiredBy = Array.isArray(arena.inspiredBy) ? arena.inspiredBy : [];
    const joinRequests = Array.isArray(arena.joinRequests) ? arena.joinRequests : [];
    const isCancelled = status === "cancelled";

    const rawPool = isCancelled
      ? [...attendees, ...inspiredBy, ...joinRequests]
      : [...attendees, ...joinRequests];
    const recipients = [...new Set(rawPool.map((u) => String(u || "").trim()))].filter(
      (u) => u && u !== host,
    );
    if (!recipients.length) return { created: 0, pushed: 0 };

    const isBlast = status === "blast";
    const dateShort = arena.date
      ? new Date(arena.date).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
      : "";
    const metaLine = [arena.venue, dateShort, arena.timeFrom].filter(Boolean).join(" · ");

    const kindLabel = isCancelled
      ? "Arena Cancelled ⚠️"
      : isBlast
        ? "Host Broadcast 📣"
        : "Arena Updated ✏️";
    const headline = isCancelled
      ? `cancelled "${title}"`
      : isBlast
        ? `sent an update for "${title}"`
        : `updated details for "${title}"`;
    const body = summary || (metaLine ? `Updated schedule: ${metaLine}` : "Check Arenas for the latest schedule details.");

    return await createNoticAnnouncement({
      recipients,
      group: "activity",
      channel: "arenas",
      catchyTag: isCancelled ? "ARENA_CANCEL:" : "ARENA_UPDATE:",
      kindLabel,
      kindMod: "is-arena",
      actor: host,
      actorAvatar: arena.hostPic || "/mediafiles/defaultProfile.png",
      headline,
      body,
      mediaImage: (Array.isArray(arena.images) && arena.images[0]) || arena.image || "",
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [{ action: "visit-arena", label: "View Arena", style: "is-primary" }],
      detail: {
        title: `${isCancelled ? "Cancelled: " : ""}${arena.title || "Arena Update"}`,
        meta: metaLine || `By @${host}`,
        notes: body,
      },
      pushTitle: isCancelled
        ? `Cancelled: ${title}`
        : isBlast
          ? `Update from @${host}: ${title}`
          : `Updated: ${title}`,
      pushBody: `${truncateText(body, 110)}`,
      isHeadsUp: isCancelled || isBlast,
      dedupeKey: arenaId ? `arena-${status}:${arenaId}:${Date.now()}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaUpdated warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

export async function notifyArenaReminder({ arena, stage = "24h" }) {
  if (!arena || !isDbReady()) return { created: 0, pushed: 0 };
  try {
    const host = String(arena.host || "").trim();
    const arenaId = String(arena._id || arena.id || "");
    const attendees = Array.isArray(arena.attendees) ? arena.attendees : [];
    const recipients = [
      ...new Set([...attendees, host].map((u) => String(u || "").trim()).filter(Boolean)),
    ];
    if (!recipients.length) return { created: 0, pushed: 0 };

    const title = truncateText(arena.title || "Upcoming Arena", 56);
    const isDayOf = stage === "day_of";
    const dateShort = arena.date
      ? new Date(arena.date).toLocaleDateString("en-US", {
          weekday: "short",
          month: "short",
          day: "numeric",
        })
      : "Soon";
    const whenText = [dateShort, arena.timeFrom].filter(Boolean).join(" at ");
    const locText = arena.venue ? ` · 📍 ${arena.venue}` : "";

    return await createNoticAnnouncement({
      recipients,
      group: "activity",
      channel: "arenas",
      catchyTag: isDayOf ? "ARENA_TODAY:" : "ARENA_SOON:",
      kindLabel: isDayOf ? "Happening Today 🔔" : "Upcoming Arena ⏰",
      kindMod: "is-arena",
      actor: host || "MMUN_Arenas",
      actorAvatar: arena.hostPic || "/mediafiles/defaultProfile.png",
      headline: isDayOf
        ? `"${title}" is happening today!`
        : `"${title}" is coming up soon!`,
      body: `⏰ ${whenText}${locText} — ${attendees.length} attending. Get ready!`,
      mediaImage: (Array.isArray(arena.images) && arena.images[0]) || arena.image || "",
      targetType: "arena",
      targetId: arenaId,
      targetUrl: "/notics",
      buttons: [{ action: "visit-arena", label: "Open Arena", style: "is-primary" }],
      detail: {
        title: arena.title || "Arena Reminder",
        meta: `${whenText}${locText}`,
        notes: arena.desc || "Don't forget your Arena RSVP.",
      },
      pushTitle: isDayOf ? `🔔 Today: ${title}` : `⏰ Tomorrow: ${title}`,
      pushBody: `${whenText}${arena.venue ? ` at ${arena.venue}` : ""}. Tap to open Arena details!`,
      isHeadsUp: isDayOf,
      dedupeKey: arenaId ? `arena-rem:${arenaId}:${stage}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyArenaReminder warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

export async function notifyNounceComment({
  announcement,
  comment,
  actorUsername,
  actorAvatar = "",
}) {
  const author = String(announcement?.authorUsername || "").trim();
  const actor = String(actorUsername || "").trim();
  if (!announcement || !comment || !author || !actor || author === actor || !isDbReady()) {
    return;
  }
  try {
    const annId = String(announcement._id || announcement.id || "");
    const commentId = String(comment._id || comment.id || "");
    const title = truncateText(announcement.title || announcement.body || "your announcement", 48);
    await createNoticAnnouncement({
      recipients: [author],
      group: "activity",
      channel: "nounces",
      catchyTag: "NOUNCE_COMMENT:",
      kindLabel: "Nounces Comment 💬",
      kindMod: "is-admin",
      actor,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline: `commented on "${title}"`,
      body: `💬 "${truncateText(comment.body, 110)}"`,
      targetType: "nounce",
      targetId: annId,
      targetUrl: "/notics?tab=nounces",
      buttons: [{ action: "view-nounce", label: "View Discussion", style: "is-primary" }],
      pushTitle: `💬 @${actor} commented on Nounces`,
      pushBody: `"${truncateText(comment.body, 90)}"`,
      isHeadsUp: false,
      dedupeKey: commentId ? `nounce-cmt:${commentId}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyNounceComment warning:", err.message);
  }
}

export async function notifyNounceCommentReply({
  announcement,
  parentComment,
  reply,
  actorUsername,
  actorAvatar = "",
}) {
  const targetUser = String(parentComment?.authorUsername || "").trim();
  const actor = String(actorUsername || "").trim();
  if (!announcement || !reply || !targetUser || !actor || targetUser === actor || !isDbReady()) {
    return;
  }
  try {
    const annId = String(announcement._id || announcement.id || "");
    const replyId = String(reply._id || reply.id || "");
    await createNoticAnnouncement({
      recipients: [targetUser],
      group: "activity",
      channel: "nounces",
      catchyTag: "NOUNCE_REPLY:",
      kindLabel: "Nounces Reply ↩️",
      kindMod: "is-admin",
      actor,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline: `replied to your comment on Nounces`,
      body: `↩️ "${truncateText(reply.body, 110)}"`,
      targetType: "nounce",
      targetId: annId,
      targetUrl: "/notics?tab=nounces",
      buttons: [{ action: "view-nounce", label: "Open Reply", style: "is-primary" }],
      pushTitle: `↩️ @${actor} replied to you`,
      pushBody: `"${truncateText(reply.body, 90)}"`,
      isHeadsUp: false,
      dedupeKey: replyId ? `nounce-reply:${replyId}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyNounceCommentReply warning:", err.message);
  }
}

export async function notifyNounceCommentLike({
  announcement,
  comment,
  actorUsername,
  actorAvatar = "",
}) {
  const targetUser = String(comment?.authorUsername || "").trim();
  const actor = String(actorUsername || "").trim();
  if (!comment || !targetUser || !actor || targetUser === actor || !isDbReady()) {
    return;
  }
  try {
    const annId = String(announcement?._id || comment.announcementId || "");
    const commentId = String(comment._id || comment.id || "");
    await createNoticAnnouncement({
      recipients: [targetUser],
      group: "activity",
      channel: "nounces",
      catchyTag: "NOUNCE_LIKE:",
      kindLabel: "Comment Like ❤️",
      kindMod: "is-admin",
      actor,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline: `liked your Nounces comment`,
      body: `❤️ "${truncateText(comment.body, 90)}"`,
      targetType: "nounce",
      targetId: annId,
      targetUrl: "/notics?tab=nounces",
      buttons: [{ action: "view-nounce", label: "View Notice", style: "is-primary" }],
      pushTitle: `❤️ @${actor} liked your comment`,
      pushBody: `"${truncateText(comment.body, 80)}"`,
      isHeadsUp: false,
      dedupeKey: commentId ? `nounce-cmt-like:${commentId}:${actor}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyNounceCommentLike warning:", err.message);
  }
}

export function buildTmtPostNotificationCopy(tmtDoc) {
  const owner = String(tmtDoc?.owner || "Someone").trim();
  const mode =
    tmtDoc?.mode === "tyt" ? "tyt" : tmtDoc?.mode === "sit" ? "sit" : "tmt";
  const destRaw =
    tmtDoc?.destination === "Other" && tmtDoc?.customDestination
      ? String(tmtDoc.customDestination).trim()
      : String(tmtDoc?.destination || "campus").trim();

  const lowerFriendly = new Set(["Dinner", "Lunch", "Breakfast", "Class"]);
  const destPhrase = lowerFriendly.has(destRaw) ? destRaw.toLowerCase() : destRaw;
  const timeFormatted = formatTime12(tmtDoc?.meetupTime || "");
  const spot = String(tmtDoc?.meetupSpot || "").trim();
  const spotPart = spot ? ` ${mode === "sit" ? "Area" : "Meet at"} ${spot}.` : "";
  const timePart = timeFormatted
    ? ` ${mode === "sit" ? "until" : "around"} ${timeFormatted}`
    : "";

  if (mode === "sit") {
    const headline = `is at ${destPhrase}${timePart} and wants company — join to sit together?`;
    const pushTitle = `SIT · ${owner} at ${destRaw}`;
    const pushBody = `${owner} is sitting at ${destPhrase}${timePart}.${spotPart} Tap to request company!`;
    return { headline, pushTitle, pushBody };
  }

  if (mode === "tyt") {
    const headline = `is heading to ${destPhrase}${timePart} — want to tag along?`;
    const pushTitle = `TYT · ${owner} going to ${destRaw}`;
    const pushBody = `${owner} is offering a walk to ${destPhrase}${timePart}.${spotPart} Tap to join!`;
    return { headline, pushTitle, pushBody };
  }

  const headline = `wants someone to take them to ${destPhrase} — are you free?`;
  const pushTitle = `TMT · ${destRaw}${timeFormatted ? ` at ${timeFormatted}` : ""}`;
  const pushBody = `${owner} wants someone to take them to ${destPhrase}, are you free?${spotPart}`;
  return { headline, pushTitle, pushBody };
}

export async function notifyTmtPostCreated(tmtDoc) {
  if (!tmtDoc || !isDbReady()) return;
  const postId = String(tmtDoc._id || tmtDoc.id || "").trim();
  if (!postId) return;

  const owner = String(tmtDoc.owner || "").trim();
  const mode = tmtDoc.mode === "tyt" ? "tyt" : tmtDoc.mode === "sit" ? "sit" : "tmt";
  const uniqueUrl = `/tmt/${encodeURIComponent(postId)}`;
  const destLabel =
    tmtDoc.destination === "Other" && tmtDoc.customDestination
      ? tmtDoc.customDestination
      : tmtDoc.destination || "Campus";
  const copy = buildTmtPostNotificationCopy(tmtDoc);
  const timeFormatted = formatTime12(tmtDoc.meetupTime || "");
  const metaParts = [
    timeFormatted ? `${mode === "sit" ? "Until" : "Time"}: ${timeFormatted}` : "",
    tmtDoc.meetupSpot ? `${mode === "sit" ? "General Area" : "Spot"}: ${tmtDoc.meetupSpot}` : "",
    tmtDoc.roleOption ? tmtDoc.roleOption : "",
  ]
    .filter(Boolean)
    .join(" · ");

  const tagMap = { tmt: "TMT:", tyt: "TYT:", sit: "SIT:" };
  const labelMap = {
    tmt: "Take Me To ✨",
    tyt: "Take You To 🚶",
    sit: "Sit With Me 🪑",
  };

  await createNoticAnnouncement({
    broadcast: true,
    async: true,
    limit: 500,
    group: "social",
    channel: "notics",
    catchyTag: tagMap[mode],
    kindLabel: labelMap[mode],
    kindMod: "is-arena",
    actor: owner,
    actorAvatar: tmtDoc.ownerAvatar || "/mediafiles/defaultProfile.png",
    headline: copy.headline,
    body: `${copy.pushBody}${tmtDoc.note ? ` "${truncateText(tmtDoc.note, 80)}"` : ""}`,
    mediaImage:
      tmtDoc.postImage && tmtDoc.postImage !== tmtDoc.ownerAvatar ? tmtDoc.postImage : "",
    targetType: "tmt",
    targetId: postId,
    targetUrl: uniqueUrl,
    buttons: [
      {
        action: "open-tmt",
        label: mode === "sit" ? "Ask to Sit" : "View on TMT",
        style: "is-primary",
      },
    ],
    detail: {
      title: `${mode.toUpperCase()} · ${destLabel}`,
      meta: metaParts || `Posted by @${owner}`,
      notes: tmtDoc.note || copy.pushBody,
    },
    pushTitle: copy.pushTitle,
    pushBody: copy.pushBody,
    isHeadsUp: true,
    dedupeKey: `tmt-post:${postId}`,
  });
}

export async function notifyTmtRequest({
  post,
  requesterUsername,
  requesterAvatar = "",
  message = "",
}) {
  if (!post || !requesterUsername || post.owner === requesterUsername || !isDbReady()) return;
  const postId = String(post._id || post.id || "");
  const uniqueUrl = postId ? `/tmt/${encodeURIComponent(postId)}` : "/tmt";
  const mode = post.mode === "tyt" ? "tyt" : post.mode === "sit" ? "sit" : "tmt";
  const destLabel =
    post.destination === "Other" && post.customDestination
      ? post.customDestination
      : post.destination;
  const headline =
    mode === "sit"
      ? `asked to come sit with you at ${destLabel}`
      : mode === "tyt"
        ? `wants you to take them to ${destLabel}`
        : `offered to take you to ${destLabel}`;
  const body =
    message ||
    (mode === "sit"
      ? `Tap to accept and send @${requesterUsername} your exact spot details at ${destLabel}.`
      : `Meetup at ${formatTime12(post.meetupTime)}${post.meetupSpot ? ` · ${post.meetupSpot}` : ""}`);

  await createNoticAnnouncement({
    recipients: [post.owner],
    group: "social",
    channel: "notics",
    catchyTag: mode === "sit" ? "SIT_REQ:" : "TMT_REQ:",
    kindLabel: mode === "sit" ? "SIT Request 🪑" : "TMT Applicant ✨",
    kindMod: "is-arena",
    actor: requesterUsername,
    actorAvatar: requesterAvatar || "/mediafiles/defaultProfile.png",
    headline,
    body,
    targetType: "tmt",
    targetId: postId,
    targetUrl: uniqueUrl,
    buttons: [
      {
        action: "open-tmt",
        label: mode === "sit" ? "Send Exact Details" : "Respond on TMT",
        style: "is-primary",
      },
    ],
    detail: {
      title: `${mode.toUpperCase()} Request · ${destLabel}`,
      meta: `@${requesterUsername} · ${formatTime12(post.meetupTime)}`,
      notes: body,
    },
    pushTitle: `${mode.toUpperCase()} · @${requesterUsername} applied`,
    pushBody: `@${requesterUsername} ${headline}. ${body}`,
    isHeadsUp: true,
    dedupeKey: postId ? `tmt-req:${postId}:${requesterUsername}` : null,
  });
}

export async function notifyTmtResponse({
  post,
  requesterUsername,
  responderUsername,
  responderAvatar = "",
  status,
  exactDetails = "",
}) {
  if (!post || !requesterUsername || requesterUsername === responderUsername || !isDbReady()) return;
  const postId = String(post._id || post.id || "");
  const uniqueUrl = postId ? `/tmt/${encodeURIComponent(postId)}` : "/tmt";
  const mode = post.mode === "tyt" ? "tyt" : post.mode === "sit" ? "sit" : "tmt";
  const destLabel =
    post.destination === "Other" && post.customDestination
      ? post.customDestination
      : post.destination;
  const accepted = status === "accepted";
  const cleanExact = String(exactDetails || "").trim();
  const headline = accepted
    ? mode === "sit"
      ? `accepted you to sit together at ${destLabel}`
      : `accepted your ${destLabel} request`
    : `declined your ${destLabel} request`;

  let body = "Tap to browse other active campus meetups on TMT.";
  if (accepted) {
    if (cleanExact) {
      body = `Exact details: ${cleanExact} (${destLabel} · ${formatTime12(post.meetupTime)})`;
    } else {
      body = `Meet at ${formatTime12(post.meetupTime)}${post.meetupSpot ? ` · ${post.meetupSpot}` : ""}`;
    }
  }

  await createNoticAnnouncement({
    recipients: [requesterUsername],
    group: "social",
    channel: "notics",
    catchyTag: mode === "sit" ? "SIT_UPDATE:" : "TMT_UPDATE:",
    kindLabel: accepted
      ? mode === "sit"
        ? "SIT Accepted 🪑"
        : "TMT Accepted ✅"
      : `${mode.toUpperCase()} Update`,
    kindMod: "is-arena",
    actor: responderUsername,
    actorAvatar: responderAvatar || "/mediafiles/defaultProfile.png",
    headline,
    body,
    targetType: "tmt",
    targetId: postId,
    targetUrl: uniqueUrl,
    buttons: [
      {
        action: "open-tmt",
        label: accepted && cleanExact ? "View Exact Spot" : "Open TMT",
        style: "is-primary",
      },
    ],
    detail: accepted
      ? {
          title: `${mode.toUpperCase()} Accepted · ${destLabel}`,
          meta: `@${responderUsername} · ${formatTime12(post.meetupTime)}`,
          notes: cleanExact ? `Exact spot details: ${cleanExact}` : body,
        }
      : null,
    pushTitle: accepted
      ? `${mode.toUpperCase()} Accepted ✅`
      : `${mode.toUpperCase()} Update`,
    pushBody: `@${responderUsername} ${headline}. ${accepted ? body : ""}`.trim(),
    isHeadsUp: accepted,
    dedupeKey: postId ? `tmt-resp:${postId}:${requesterUsername}:${status}` : null,
  });
}

export async function notifyTmtRated({
  post,
  targetUser,
  raterUsername,
  raterAvatar = "",
  stars = 5,
  comment = "",
}) {
  if (!targetUser || !raterUsername || targetUser === raterUsername || !isDbReady()) return;
  const postId = String(post?._id || post?.id || "");
  const destLabel =
    post?.destination === "Other" && post?.customDestination
      ? post.customDestination
      : post?.destination || "campus";
  const starStr = "★".repeat(Math.max(1, Math.min(5, Number(stars) || 5)));
  const cleanComment = String(comment || "").trim();

  await createNoticAnnouncement({
    recipients: [targetUser],
    group: "social",
    channel: "notics",
    catchyTag: "TMT_RATING:",
    kindLabel: `Trust Rating ${starStr}`,
    kindMod: "is-arena",
    actor: raterUsername,
    actorAvatar: raterAvatar || "/mediafiles/defaultProfile.png",
    headline: `rated your ${String(post?.mode || "tmt").toUpperCase()} meetup at ${destLabel} (${stars}/5)`,
    body: cleanComment
      ? `"${truncateText(cleanComment, 120)}"`
      : `Tap to view your TMT trust profile and ratings.`,
    targetType: "tmt",
    targetId: postId,
    targetUrl: `/tmt?profile=${encodeURIComponent(targetUser)}`,
    buttons: [{ action: "open-tmt", label: "View Trust Profile", style: "is-primary" }],
    pushTitle: `${starStr} New TMT rating from @${raterUsername}`,
    pushBody: cleanComment
      ? `@${raterUsername} rated you ${stars}/5: "${truncateText(cleanComment, 90)}"`
      : `@${raterUsername} gave you ${stars}/5 stars from your ${destLabel} meetup.`,
    isHeadsUp: false,
    dedupeKey: postId ? `tmt-rate:${postId}:${raterUsername}:${targetUser}` : null,
  });
}

function getEatDateKey() {
  try {
    return new Date().toLocaleDateString("en-CA", { timeZone: "Africa/Nairobi" });
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export async function dispatchEveningDinnerTmtPrompt() {
  if (!isDbReady()) return { created: 0, pushed: 0 };
  const dateKey = getEatDateKey();
  const startOfDay = new Date(Date.now() - 16 * 60 * 60 * 1000);
  const activeDinnerOwners = await TmtPost.distinct("owner", {
    destination: "Dinner",
    cancelled: { $ne: true },
    createdAt: { $gte: startOfDay },
  }).catch(() => []);

  const copies = [
    {
      headline: "Evening Dinner Walk: Do you need someone to take you to dinner this evening?",
      body: "Post your Dinner TMT in just one click — meet a comrade heading out for supper tonight.",
      pushTitle: "Evening Dinner on MMUN 🍽️",
      pushBody: "Need someone to take you to dinner this evening? Post with just one click!",
    },
    {
      headline: "Heading out for dinner soon? Find reliable company in one tap.",
      body: "Do you need someone to take you to dinner this evening? Tap once to post your Dinner walk.",
      pushTitle: "Don't walk to dinner alone ✨",
      pushBody: "Do you need someone to take you dinner this evening? Post with just one click on TMT.",
    },
    {
      headline: "Dinner plans tonight? Ask for a campus walk partner in 1 click!",
      body: "Instant 1-click Dinner posting is ready — launch now and let reliable comrades see your walk.",
      pushTitle: "Need company for dinner? 🍽️",
      pushBody: "Need someone to walk you to dinner this evening? Tap to post in one click.",
    },
  ];
  const dayNum = Number(dateKey.split("-")[2] || 1) || 1;
  const pick = copies[dayNum % copies.length];

  return broadcastNoticAnnouncement({
    actor: "MMUN",
    actorAvatar: "/mediafiles/MMUNlogo_production.png",
    excludeUsernames: activeDinnerOwners,
    limit: 500,
    group: "social",
    channel: "notics",
    catchyTag: "TMT_DINNER:",
    kindLabel: "Evening Dinner 🍽️",
    kindMod: "is-arena",
    headline: pick.headline,
    body: pick.body,
    targetType: "tmt",
    targetId: "",
    targetUrl: "/tmt?oneClick=Dinner&mode=tmt",
    buttons: [{ action: "open-tmt", label: "1-Click Dinner Post", style: "is-primary" }],
    detail: {
      title: "1-Click Evening Dinner TMT",
      meta: "Scheduled Campus Check-in",
      notes: "Tapping 1-Click Dinner Post immediately publishes a Dinner TMT 30 minutes from now.",
    },
    pushTitle: pick.pushTitle,
    pushBody: pick.pushBody,
    isHeadsUp: true,
    dedupeKey: `tmt-evening-dinner:${dateKey}`,
  });
}

export async function dispatchSitCompanionshipPrompt(slotTag = "daily") {
  if (!isDbReady()) return { created: 0, pushed: 0 };
  const dateKey = getEatDateKey();
  const activeSitOwners = await TmtPost.distinct("owner", {
    mode: "sit",
    cancelled: { $ne: true },
    meetupAt: { $gt: new Date() },
  }).catch(() => []);

  const copies = [
    {
      headline: "Are you somewhere alone on campus and need some company?",
      body: "Post where you are sitting on MMUN SIT — accept someone you trust and share your exact spot privately.",
      pushTitle: "Need some company right now? 🪑",
      pushBody: "Are you somewhere alone and need some company? Ask for company on MMUN SIT.",
    },
    {
      headline: "Studying at the Library or chilling solo? Invite someone to sit with you!",
      body: "Drop your general spot on SIT and only reveal your exact seat once you accept a trusted companion.",
      pushTitle: "Ask for company on MMUN ✨",
      pushBody: "Sitting solo at the Library or Student Centre? Post on SIT and find good company.",
    },
    {
      headline: "Don't study or wait in silence alone — ask for company on MMUN.",
      body: "Share where you are sitting now, check applicant ratings first, and send exact details only to who you accept.",
      pushTitle: "Looking for study or chill company? 🪑",
      pushBody: "Somewhere alone and need company? Share a SIT post on MMUN in seconds.",
    },
  ];
  const dayNum = (Number(dateKey.split("-")[2] || 1) || 1) + (slotTag === "evening" ? 1 : 0);
  const pick = copies[dayNum % copies.length];

  return broadcastNoticAnnouncement({
    actor: "MMUN",
    actorAvatar: "/mediafiles/MMUNlogo_production.png",
    excludeUsernames: activeSitOwners,
    limit: 500,
    group: "social",
    channel: "notics",
    catchyTag: "SIT_COMPANY:",
    kindLabel: "Sit Together 🪑",
    kindMod: "is-arena",
    headline: pick.headline,
    body: pick.body,
    targetType: "tmt",
    targetId: "",
    targetUrl: "/tmt?mode=sit&openCompose=1",
    buttons: [{ action: "open-tmt", label: "Ask for Company", style: "is-primary" }],
    detail: {
      title: "MMUN SIT · Find Campus Company",
      meta: "Privacy-first · Exact spot shared only after you accept",
      notes: "Post your building or area (like Library) and reveal exact seat details privately once you accept someone.",
    },
    pushTitle: pick.pushTitle,
    pushBody: pick.pushBody,
    isHeadsUp: true,
    dedupeKey: `tmt-sit-company:${dateKey}:${slotTag}`,
  });
}

export function notifyJobsOrMabsEvent({
  recipients = [],
  broadcast = false,
  async = true,
  limit = 250,
  actor = "MMUN",
  actorAvatar = "/mediafiles/defaultProfile.png",
  catchyTag = "JOBS/MABS:",
  kindLabel = "Jobs / MABS",
  kindMod = "",
  headline,
  body = "",
  mediaImage = "",
  targetType = "job",
  targetId = "",
  targetUrl = "/jobs",
  buttons = [{ action: "visit", label: "Open in Jobs/MABS", style: "is-primary" }],
  detail = null,
  pushTitle = "",
  pushBody = "",
  isHeadsUp = false,
  dedupeKey = null,
}) {
  return createNoticAnnouncement({
    recipients,
    broadcast,
    async,
    limit,
    group: "activity",
    channel: "notics",
    catchyTag,
    kindLabel,
    kindMod,
    actor,
    actorAvatar,
    headline,
    body,
    mediaImage,
    targetType,
    targetId,
    targetUrl,
    buttons,
    detail,
    pushTitle,
    pushBody,
    isHeadsUp,
    dedupeKey,
  });
}

export async function notifySpecialistApplicationSubmitted(appDoc) {
  if (!appDoc || !isDbReady()) return;
  try {
    const admins = await userModel
      .find({ Role: { $in: ["Founder", "Admin"] } }, { username: 1 })
      .lean();
    const recipients = admins.map((a) => a.username).filter(Boolean);
    if (!recipients.length) return;

    const applicant = String(appDoc.username || "").trim();
    const roleName = String(appDoc.role || "specialist").trim();
    const fullName = `${appDoc.firstName || ""} ${appDoc.lastName || ""}`.trim() || applicant;

    await createNoticAnnouncement({
      recipients,
      group: "activity",
      channel: "notics",
      catchyTag: "APPLICATION:",
      kindLabel: "Specialist Applicant",
      kindMod: "is-admin",
      actor: applicant || fullName,
      headline: `applied for the MMUN ${roleName} team`,
      body: `${fullName} (${appDoc.institution || "MMUN"} · ${appDoc.acYear || ""}) submitted an application.`,
      targetType: "application",
      targetId: String(appDoc._id || ""),
      targetUrl: "/specialists/applications",
      buttons: [{ action: "visit", label: "Review Application", style: "is-primary" }],
      pushTitle: `New MMUN Application`,
      pushBody: `${fullName} (@${applicant}) applied for ${roleName}.`,
      isHeadsUp: true,
      dedupeKey: appDoc._id ? `spec-apply:${String(appDoc._id)}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifySpecialistApplicationSubmitted warning:", err.message);
  }
}

export async function notifySpecialistApplicationStatus(appDoc) {
  if (!appDoc || !appDoc.username || !isDbReady()) return;
  try {
    const status = String(appDoc.status || "pending").trim();
    const roleName = String(appDoc.role || "specialist").trim();
    await createNoticAnnouncement({
      recipients: [appDoc.username],
      group: "activity",
      channel: "notics",
      catchyTag: "APPLICATION:",
      kindLabel: "Application Update",
      kindMod: "is-admin",
      actor: "MMUN_Team",
      actorAvatar: "/mediafiles/MMUNlogo_production.png",
      headline: `marked your ${roleName} application as ${status}`,
      body: `Your MMUN specialist application status is now "${status}".`,
      targetType: "application",
      targetId: String(appDoc._id || ""),
      targetUrl: "/specialists/applications",
      buttons: [{ action: "visit", label: "View Application", style: "is-primary" }],
      pushTitle: `MMUN Application: ${status}`,
      pushBody: `Your ${roleName} application was updated to ${status}.`,
      isHeadsUp: status === "accepted",
      dedupeKey: appDoc._id ? `spec-status:${String(appDoc._id)}:${status}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifySpecialistApplicationStatus warning:", err.message);
  }
}

export async function notifyNewDisciple(fromUsername, toUsername, fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    const sender = !fromAvatar
      ? await userModel
          .findOne({ username: fromUsername }, { profileLink: 1, course: 1, year: 1 })
          .lean()
      : null;
    const avatar = fromAvatar || sender?.profileLink || "/mediafiles/defaultProfile.png";

    await createNoticAnnouncement({
      recipients: [toUsername],
      group: "social",
      channel: "notics",
      catchyTag: "DISCIPLE:",
      kindLabel: "New Disciple ✨",
      kindMod: "",
      actor: fromUsername,
      actorAvatar: avatar,
      headline: "is now your disciple!",
      body: `✨ @${fromUsername} just started following your arenas, posts, and campus drops on MMUN.`,
      targetType: "profile",
      targetId: fromUsername,
      targetUrl: `/modern/${encodeURIComponent(fromUsername)}`,
      buttons: [
        { action: "follow-back", label: "Follow Back", style: "is-primary" },
        { action: "view-profile", label: "View Profile", style: "" },
      ],
      detail: {
        title: `@${fromUsername}`,
        meta: [sender?.course, sender?.year].filter(Boolean).join(" · ") || "MMUN Member",
        notes: `Tap Follow Back to link up with @${fromUsername} or check their profile.`,
      },
      pushTitle: `New Disciple ✨`,
      pushBody: `@${fromUsername} is now following your MMUN journey! Tap to follow back.`,
      isHeadsUp: false,
      dedupeKey: `disciple:${fromUsername}:${toUsername}:${new Date().toISOString().slice(0, 13)}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyNewDisciple warning:", err.message);
  }
}

export async function notifyNewSubscriber(
  subscriberUsername,
  announcerUsername,
  announcerId,
  subAvatar = "",
) {
  if (!subscriberUsername || !announcerUsername || subscriberUsername === announcerUsername) return;
  try {
    await createNoticAnnouncement({
      recipients: [announcerUsername],
      group: "social",
      channel: "nounces",
      catchyTag: "SUBSCRIBER:",
      kindLabel: "New Subscriber",
      kindMod: "is-admin",
      actor: subscriberUsername,
      actorAvatar: subAvatar || "/mediafiles/defaultProfile.png",
      headline: `subscribed to your channel (${announcerId})!`,
      body: `📡 @${subscriberUsername} tuned into ${announcerId} and will get instant pop alerts when you announce.`,
      targetType: "profile",
      targetId: subscriberUsername,
      targetUrl: `/modern/${encodeURIComponent(subscriberUsername)}`,
      buttons: [
        { action: "view-profile", label: "View Profile", style: "is-primary" },
        { action: "mark-one-read", label: "Nice!", style: "" },
      ],
      pushTitle: `Channel Growth 📡`,
      pushBody: `@${subscriberUsername} just subscribed to ${announcerId}!`,
      isHeadsUp: false,
      dedupeKey: `sub:${subscriberUsername}:${announcerId}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyNewSubscriber warning:", err.message);
  }
}

export async function notifyPostLike(actorUsername, targetUsername, postDoc, actorAvatar = "") {
  if (!actorUsername || !targetUsername || actorUsername === targetUsername) return;
  try {
    const postId = String(postDoc?._id || "");
    const likesCount = Number(postDoc?.likes || 1);
    const others = Math.max(0, likesCount - 1);
    const headline =
      others > 0
        ? `and ${others} ${others === 1 ? "other" : "others"} liked your post!`
        : "liked your post!";
    const snippet = truncateText(postDoc?.description || "Your campus drop", 80);
    const img = Array.isArray(postDoc?.mediaLinks) ? postDoc.mediaLinks[0] || "" : "";

    await createNoticAnnouncement({
      recipients: [targetUsername],
      group: "social",
      channel: "posts",
      catchyTag: "POST_FIRE:",
      kindLabel: "Post Love 🔥",
      kindMod: "",
      actor: actorUsername,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline,
      body: `🔥 "${snippet}" is getting love on the MMUN timeline!`,
      mediaImage: img,
      targetType: "post",
      targetId: postId,
      targetUrl: `/modern/${encodeURIComponent(actorUsername)}`,
      buttons: [
        { action: "view-post", label: "View Post", style: "is-primary" },
        { action: "like-back", label: "Send Fire 🔥", style: "" },
      ],
      detail: {
        title: `Post Reaction · ${likesCount} ${likesCount === 1 ? "like" : "likes"}`,
        meta: `@${actorUsername} liked "${truncateText(snippet, 55)}"`,
        notes: "Your timeline engagement is climbing — drop another update anytime.",
      },
      pushTitle: `Post Love 🔥`,
      pushBody: `@${actorUsername} ${headline} — "${snippet}"`,
      isHeadsUp: false,
      dedupeKey: `postlike:${postId}:${actorUsername}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyPostLike warning:", err.message);
  }
}

export async function notifyPostComment(
  actorUsername,
  targetUsername,
  commentText,
  postDoc = null,
  actorAvatar = "",
) {
  if (!actorUsername || !targetUsername || actorUsername === targetUsername) return;
  try {
    const postId = String(postDoc?._id || "");
    const img = Array.isArray(postDoc?.mediaLinks) ? postDoc.mediaLinks[0] || "" : "";
    const cleanComment = truncateText(commentText, 110);

    await createNoticAnnouncement({
      recipients: [targetUsername],
      group: "social",
      channel: "posts",
      catchyTag: "COMMENT:",
      kindLabel: "Post Comment 💬",
      kindMod: "",
      actor: actorUsername,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline: "commented on your post",
      body: `💬 "${cleanComment}"`,
      mediaImage: img,
      targetType: "post",
      targetId: postId,
      targetUrl: `/modern/${encodeURIComponent(actorUsername)}`,
      buttons: [
        { action: "view-comment", label: "View Comment", style: "is-primary" },
        { action: "say-thanks", label: "Say Thanks", style: "" },
      ],
      detail: {
        title: `Comment from @${actorUsername}`,
        meta: postDoc?.description
          ? `On: "${truncateText(postDoc.description, 60)}"`
          : "On your MMUN post",
        notes: `"${commentText}"`,
      },
      pushTitle: `💬 @${actorUsername} commented`,
      pushBody: `"${cleanComment}"`,
      isHeadsUp: false,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyPostComment warning:", err.message);
  }
}

export async function notifyDirectMessageNotic(
  fromUsername,
  toUsername,
  msgType = "text",
  text = "",
  fromAvatar = "",
) {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    const snippet =
      msgType === "image" ? "📷 Sent you a photo" : `📩 "${truncateText(text, 95)}"`;
    await createNoticAnnouncement({
      recipients: [toUsername],
      group: "social",
      channel: "messages",
      catchyTag: "MESSAGE:",
      kindLabel: "New Message 📩",
      kindMod: "",
      actor: fromUsername,
      actorAvatar: fromAvatar || "/mediafiles/defaultProfile.png",
      headline: "slid into your messages",
      body: snippet,
      mediaImage: msgType === "image" && text ? String(text).trim().replace(/^image-/, "") : "",
      targetType: "chat",
      targetId: fromUsername,
      targetUrl: `/chats?user=${encodeURIComponent(fromUsername)}`,
      buttons: [
        { action: "open-chat", label: "Open Chats", style: "is-primary" },
        { action: "mark-one-read", label: "Dismiss", style: "is-muted" },
      ],
      pushTitle: `📩 @${fromUsername}`,
      pushBody: snippet,
      isHeadsUp: true,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyDirectMessageNotic warning:", err.message);
  }
}

export async function notifyInterestSent(fromUsername, toUsername, fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    await createNoticAnnouncement({
      recipients: [toUsername],
      group: "social",
      channel: "notics",
      catchyTag: "SPARK:",
      kindLabel: "Circle / Interest 💫",
      kindMod: "",
      actor: fromUsername,
      actorAvatar: fromAvatar || "/mediafiles/defaultProfile.png",
      headline: "sent you an interest spark!",
      body: `💫 @${fromUsername} wants to connect with you on MMUN. Accept or decline right here.`,
      targetType: "interest",
      targetId: fromUsername,
      targetUrl: "/interests",
      buttons: [
        { action: "accept-request", label: "Accept", style: "is-success" },
        { action: "decline-request", label: "Decline", style: "is-muted" },
      ],
      pushTitle: `New Spark 💫`,
      pushBody: `@${fromUsername} is interested in connecting with you on MMUN!`,
      isHeadsUp: false,
      dedupeKey: `interest:${fromUsername}:${toUsername}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyInterestSent warning:", err.message);
  }
}

export async function notifyProfileLiked(fromUsername, toUsername, fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    await createNoticAnnouncement({
      recipients: [toUsername],
      group: "social",
      channel: "notics",
      catchyTag: "PROFILE:",
      kindLabel: "Profile Like",
      kindMod: "",
      actor: fromUsername,
      actorAvatar: fromAvatar || "/mediafiles/defaultProfile.png",
      headline: "liked your profile.",
      body: `@${fromUsername} liked your profile on MMUN.`,
      targetType: "profile",
      targetId: fromUsername,
      targetUrl: `/modern/${encodeURIComponent(fromUsername)}`,
      pushTitle: "MMUN",
      pushBody: `${fromUsername} liked your profile.`,
      isHeadsUp: false,
      dedupeKey: `profile-like:${fromUsername}:${toUsername}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyProfileLiked warning:", err.message);
  }
}

function buildStudyFileTargetUrl(fileDoc) {
  const id = String(fileDoc?._id || fileDoc?.id || "").trim();
  const slug = String(fileDoc?.slug || "").trim();
  if (!id) return "/files";
  return slug ? `/files/${encodeURIComponent(id)}/${encodeURIComponent(slug)}` : `/files/${encodeURIComponent(id)}`;
}

function shortStudyPreview(text, maxLen = 110) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length <= maxLen ? clean : `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export async function notifyStudyFileUploaded(fileDoc) {
  if (!fileDoc || !isDbReady()) return { created: 0, pushed: 0 };
  try {
    const owner = String(fileDoc.owner || "").trim();
    if (!owner) return { created: 0, pushed: 0 };

    const title = shortStudyPreview(fileDoc.title || fileDoc.originalFileName || "New study notes", 65);
    const unitCode = String(fileDoc.unitCode || "").trim();
    const extLabel = String(fileDoc.fileTypeLabel || fileDoc.extension || "DOC").toUpperCase();
    const sourceType = String(fileDoc.sourceType || "student").trim();
    const visibility = String(fileDoc.visibility || "course_year").trim();
    const courseNorm = String(fileDoc.courseNormalized || normalizeCourse(fileDoc.course || "")).trim();
    const yearNorm = String(fileDoc.yearNormalized || normalizeYear(fileDoc.year || "")).trim();
    const institution = String(fileDoc.institution || "").trim();
    const targetUrl = buildStudyFileTargetUrl(fileDoc);
    const actorAvatar = fileDoc.ownerAvatar || "/mediafiles/defaultProfile.png";

    const rolePrefix =
      sourceType === "lecturer"
        ? "Lecturer Notes"
        : sourceType === "official"
          ? "Official Document"
          : sourceType === "class_rep"
            ? "Class Rep Notes"
            : "New Notes";
    const headerSuffix = unitCode ? ` · ${unitCode}` : "";
    const metaParts = [fileDoc.course, visibility === "course_year" ? fileDoc.year : "", extLabel].filter(Boolean);
    const body = shortStudyPreview(
      fileDoc.description || (metaParts.length ? `${metaParts.join(" · ")} — tap to view or download.` : "Tap to view or download."),
      120,
    );
    const basePayload = {
      group: "campus",
      channel: "notics",
      catchyTag: "NOTES:",
      kindLabel: rolePrefix,
      kindMod: sourceType === "lecturer" ? "is-urgent" : "",
      actor: owner,
      actorAvatar,
      headline: `shared "${title}"${headerSuffix}`,
      body,
      targetType: "study_file",
      targetId: String(fileDoc._id || ""),
      targetUrl,
      pushTitle: `${rolePrefix}${headerSuffix}`,
      pushBody: `@${owner} shared "${title}" (${extLabel})`,
      isHeadsUp: sourceType === "lecturer" || sourceType === "official",
      dedupeKey: `study-file-upload:${String(fileDoc._id || "")}`,
    };

    if (visibility === "public") {
      return await broadcastNoticAnnouncement({
        ...basePayload,
        excludeUsernames: [owner],
        institution,
        limit: 500,
      });
    }

    if (!courseNorm) return { created: 0, pushed: 0 };

    const candidateQuery = {
      username: { $ne: owner },
      course: { $type: "string", $ne: "" },
    };
    const candidates = await userModel
      .find(candidateQuery, { _id: 0, username: 1, course: 1, year: 1 })
      .sort({ lastSeen: -1, updatedAt: -1 })
      .limit(1500)
      .lean();

    const recipients = [];
    for (const u of candidates) {
      if (!u.username) continue;
      if (normalizeCourse(u.course) !== courseNorm) continue;
      if (visibility === "course_year" && yearNorm && normalizeYear(u.year) !== yearNorm) continue;
      recipients.push(u.username);
    }

    if (!recipients.length) return { created: 0, pushed: 0 };

    let totalCreated = 0;
    let totalPushed = 0;
    const BATCH_SIZE = 250;
    for (let i = 0; i < recipients.length; i += BATCH_SIZE) {
      const stats = await dispatchNotic({
        ...basePayload,
        recipients: recipients.slice(i, i + BATCH_SIZE),
      });
      totalCreated += stats.created;
      totalPushed += stats.pushed;
    }

    return { created: totalCreated, pushed: totalPushed };
  } catch (err) {
    console.warn("[noticspagecontroller] notifyStudyFileUploaded warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

export async function notifyStudyFileComment({
  fileDoc,
  commentAuthor,
  commentAuthorAvatar = "",
  commentText = "",
  isReply = false,
  replyToAuthor = "",
}) {
  if (!fileDoc || !commentAuthor) return;
  try {
    const fileId = String(fileDoc._id || fileDoc.id || "").trim();
    const owner = String(fileDoc.owner || "").trim();
    const replyTarget = String(replyToAuthor || "").trim();
    const title = shortStudyPreview(fileDoc.title || "your notes", 52);
    const snippet = shortStudyPreview(commentText, 110);
    const targetUrl = buildStudyFileTargetUrl(fileDoc);
    const avatar = commentAuthorAvatar || "/mediafiles/defaultProfile.png";

    if (isReply && replyTarget && replyTarget !== commentAuthor) {
      await createNoticAnnouncement({
        recipients: [replyTarget],
        group: "social",
        channel: "notics",
        catchyTag: "REPLY:",
        kindLabel: "Notes Reply",
        actor: commentAuthor,
        actorAvatar: avatar,
        headline: `replied to your comment on "${title}"`,
        body: snippet || "Tap to view the thread.",
        targetType: "study_file",
        targetId: fileId,
        targetUrl,
        pushTitle: `@${commentAuthor} replied to you`,
        pushBody: snippet || `Replied on "${title}"`,
        isHeadsUp: false,
      });
    }

    if (owner && owner !== commentAuthor && (!isReply || owner !== replyTarget)) {
      await createNoticAnnouncement({
        recipients: [owner],
        group: "social",
        channel: "notics",
        catchyTag: "COMMENT:",
        kindLabel: "Notes Comment",
        actor: commentAuthor,
        actorAvatar: avatar,
        headline: `commented on "${title}"`,
        body: snippet || "Tap to open the discussion.",
        targetType: "study_file",
        targetId: fileId,
        targetUrl,
        pushTitle: `New comment on "${title}"`,
        pushBody: `@${commentAuthor}: ${snippet}`,
        isHeadsUp: false,
      });
    }
  } catch (err) {
    console.warn("[noticspagecontroller] notifyStudyFileComment warning:", err.message);
  }
}

export async function notifyStudyFileThanked({ fileDoc, actorUsername, actorAvatar = "" }) {
  if (!fileDoc || !actorUsername) return;
  const owner = String(fileDoc.owner || "").trim();
  if (!owner || owner === actorUsername) return;
  try {
    const fileId = String(fileDoc._id || fileDoc.id || "").trim();
    const title = shortStudyPreview(fileDoc.title || "your notes", 55);
    await createNoticAnnouncement({
      recipients: [owner],
      group: "social",
      channel: "notics",
      catchyTag: "THANKS:",
      kindLabel: "Notes Thanks",
      actor: actorUsername,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline: `thanked you for "${title}"`,
      body: `@${actorUsername} found your shared notes helpful.`,
      targetType: "study_file",
      targetId: fileId,
      targetUrl: buildStudyFileTargetUrl(fileDoc),
      pushTitle: "Your notes helped someone",
      pushBody: `@${actorUsername} thanked you for "${title}"`,
      isHeadsUp: false,
      dedupeKey: `study-file-thank:${fileId}:${actorUsername}`,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyStudyFileThanked warning:", err.message);
  }
}

export async function notifyFeedbackThankYou({
  username,
  page = "/help",
  vote = "improve",
  suggestion = "",
  feedbackId = "",
} = {}) {
  const recipient = String(username || "").trim();
  if (!recipient) return { created: 0, pushed: 0 };
  try {
    const escaped = recipient.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const user = await userModel
      .findOne({ username: new RegExp(`^${escaped}$`, "i") }, { username: 1 })
      .lean();
    const canonicalUsername = user?.username || recipient;
    const cleanPage = String(page || "/help").trim().slice(0, 80);
    const hasSuggestion =
      typeof suggestion === "string" && suggestion.trim() && suggestion.trim() !== "null";
    const snippet = hasSuggestion ? shortStudyPreview(suggestion, 90) : "";
    const headline = hasSuggestion
      ? "received your feedback — thank you!"
      : `thanked you for rating ${cleanPage}`;
    const body = hasSuggestion
      ? `We got your note from ${cleanPage}: "${snippet}". Our team reviews every message and will follow up if needed.`
      : `Thanks for sharing your vote (${vote}) on ${cleanPage}. It helps us make MMUN better.`;

    return await createNoticAnnouncement({
      recipients: [canonicalUsername],
      group: "activity",
      channel: "notics",
      catchyTag: "THANKS:",
      kindLabel: "MMUN Team",
      kindMod: "is-admin",
      actor: "MMUN",
      actorAvatar: "/mediafiles/MMUNlogo_production.png",
      headline,
      body,
      targetType: "notics",
      targetId: String(feedbackId || ""),
      targetUrl: "/notics",
      pushTitle: "Thank you for your feedback",
      pushBody: hasSuggestion
        ? "We received your MMUN suggestion and our team will review it soon."
        : `Thanks for rating ${cleanPage} on MMUN.`,
      isHeadsUp: true,
      allowSelf: true,
      bypassPreferences: true,
      dedupeKey: feedbackId ? `feedback-thanks:${feedbackId}` : null,
    });
  } catch (err) {
    console.warn("[noticspagecontroller] notifyFeedbackThankYou warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

export async function sendAdminDirectNotification({
  username,
  title,
  message,
  redirectUrl = "/notics",
  feedbackId = "",
} = {}) {
  const recipient = String(username || "").trim();
  const cleanTitle = String(title || "Message from MMUN Team").trim().slice(0, 120);
  const cleanMessage = String(message || "").trim().slice(0, 400);
  const rawUrl = String(redirectUrl || "/notics").trim();
  const safeUrl = rawUrl.startsWith("/") && !rawUrl.startsWith("//") ? rawUrl.slice(0, 200) : "/notics";

  if (!recipient || !cleanMessage) {
    return { created: 0, pushed: 0, hasAndroid: false, webTokenCount: 0, reason: "Missing recipient or message" };
  }

  const escaped = recipient.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const user = await userModel
    .findOne({ username: new RegExp(`^${escaped}$`, "i") }, { username: 1, fcmToken: 1, webFcmTokens: 1 })
    .lean();
  const canonicalUsername = user?.username || recipient;
  const hasAndroid = Boolean(user && typeof user.fcmToken === "string" && user.fcmToken.trim());
  const webTokenCount = user && Array.isArray(user.webFcmTokens) ? user.webFcmTokens.length : 0;

  const stats = await createNoticAnnouncement({
    recipients: [canonicalUsername],
    group: "activity",
    channel: "notics",
    catchyTag: "TEAM REPLY:",
    kindLabel: "MMUN Team",
    kindMod: "is-admin",
    actor: "MMUN Team",
    actorAvatar: "/mediafiles/MMUNlogo_production.png",
    headline: cleanTitle,
    body: cleanMessage,
    targetType: "notics",
    targetId: String(feedbackId || ""),
    targetUrl: safeUrl,
    pushTitle: cleanTitle,
    pushBody: cleanMessage,
    isHeadsUp: true,
    allowSelf: true,
    bypassPreferences: true,
  });

  let reason = stats?.reason || "";
  if (!reason && !hasAndroid && webTokenCount === 0) {
    reason = "Saved in-app only — user has no registered Android or Web push token.";
  }

  return {
    recipient: canonicalUsername,
    created: Number(stats?.created || 0),
    pushed: Number(stats?.pushed || 0),
    hasAndroid,
    webTokenCount,
    reason,
  };
}

const SCHEDULED_MARKETING_COOLDOWN_MS = 6 * 60 * 60 * 1000;
const SCHEDULED_SKIP_ACTIVE_MINUTES = 20;
let scheduledMarketingRunning = false;

function formatShortCampusDate(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

async function pickSmartMarketingTarget() {
  const now = new Date();
  const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  // 1. Upcoming Arenas in the next 48 hours not yet promoted
  const upcomingArenas = await Arena.find(
    { marketingNotifiedAt: null, date: { $gte: now, $lte: in48h } },
    { _id: 1, title: 1, desc: 1, venue: 1, date: 1, images: 1, image: 1, host: 1, hostPic: 1, attendees: 1, inspiredBy: 1 },
  )
    .sort({ date: 1 })
    .limit(5)
    .lean();

  if (upcomingArenas.length) {
    upcomingArenas.sort(
      (a, b) =>
        (b.attendees?.length || 0) + (b.inspiredBy?.length || 0) -
        ((a.attendees?.length || 0) + (a.inspiredBy?.length || 0)),
    );
    const arena = upcomingArenas[0];
    const imgs = Array.isArray(arena.images) && arena.images.length
      ? arena.images.filter(Boolean)
      : arena.image
        ? [arena.image]
        : arena.hostPic
          ? [arena.hostPic]
          : [];
    const when = formatShortCampusDate(arena.date);
    const meta = [arena.venue, when].filter(Boolean).join(" • ");
    const desc = shortStudyPreview(arena.desc, 95);
    return {
      Model: Arena,
      docId: arena._id,
      title: `Coming Up: ${shortStudyPreview(arena.title, 55)}`,
      message: [meta, desc].filter(Boolean).join(" — ") || "Don't miss this upcoming Arena on MMUN!",
      redirectUrl: buildTargetUrl("/notics/arenas"),
      isHeadsUp: true,
      images: imgs,
      excludeUsernames: [arena.host, ...(arena.attendees || [])].filter(Boolean),
    };
  }

  // 2. Un-promoted Arena created in last 24h
  const recentArenas = await Arena.find(
    { marketingNotifiedAt: null, createdAt: { $gte: last24h } },
    { _id: 1, title: 1, desc: 1, venue: 1, date: 1, images: 1, image: 1, host: 1, hostPic: 1, attendees: 1, inspiredBy: 1 },
  )
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  if (recentArenas.length) {
    recentArenas.sort(
      (a, b) =>
        (b.attendees?.length || 0) + (b.inspiredBy?.length || 0) -
        ((a.attendees?.length || 0) + (a.inspiredBy?.length || 0)),
    );
    const arena = recentArenas[0];
    const imgs = Array.isArray(arena.images) && arena.images.length
      ? arena.images.filter(Boolean)
      : arena.image
        ? [arena.image]
        : arena.hostPic
          ? [arena.hostPic]
          : [];
    const desc = shortStudyPreview(arena.desc, 100);
    return {
      Model: Arena,
      docId: arena._id,
      title: `Trending Arena: ${shortStudyPreview(arena.title, 50)}`,
      message: [arena.venue, desc].filter(Boolean).join(" — ") || `Check out ${arena.host || "this"} Arena on MMUN!`,
      redirectUrl: buildTargetUrl("/notics/arenas"),
      isHeadsUp: true,
      images: imgs,
      excludeUsernames: [arena.host, ...(arena.attendees || [])].filter(Boolean),
    };
  }

  // 3. Un-promoted Post from last 24h
  const recentPosts = await Posts.find(
    { marketingNotifiedAt: null, date: { $gte: last24h } },
    { _id: 1, fromName: 1, fromPic: 1, description: 1, mediaLinks: 1, mediaTypes: 1, likes: 1 },
  )
    .sort({ likes: -1, date: -1 })
    .limit(10)
    .lean();

  if (recentPosts.length) {
    const chosen = recentPosts.find((p) => String(p.description || "").trim().length > 10) || recentPosts[0];
    const mediaLinks = Array.isArray(chosen.mediaLinks) ? chosen.mediaLinks : [];
    const mediaTypes = Array.isArray(chosen.mediaTypes) ? chosen.mediaTypes : [];
    const imgs = mediaLinks.filter((url, idx) => url && mediaTypes[idx] !== "video");
    if (!imgs.length && chosen.fromPic) imgs.push(chosen.fromPic);
    const author = String(chosen.fromName || "MMUN").trim();
    const desc = shortStudyPreview(chosen.description, 120);
    return {
      Model: Posts,
      docId: chosen._id,
      title: imgs.length > 1 ? `${author} posted ${imgs.length} photos` : `Catch up with ${author}`,
      message: desc || "New moments on MMUN — tap to see what everyone is talking about!",
      redirectUrl: buildTargetUrl("/home"),
      isHeadsUp: false,
      images: imgs,
      excludeUsernames: author ? [author] : [],
    };
  }

  // 4. Un-promoted public campus-wide study file from last 24h
  const recentPublicFile = await StudyFile.findOne(
    { visibility: "public", marketingNotifiedAt: null, createdAt: { $gte: last24h } },
    { _id: 1, slug: 1, title: 1, unitCode: 1, description: 1, owner: 1, ownerAvatar: 1, fileTypeLabel: 1, sourceType: 1 },
  )
    .sort({ likesCount: -1, downloadsCount: -1, createdAt: -1 })
    .lean();

  if (recentPublicFile) {
    const unitTag = recentPublicFile.unitCode ? ` (${recentPublicFile.unitCode})` : "";
    const title = shortStudyPreview(recentPublicFile.title || "New campus notes", 54);
    const desc = shortStudyPreview(recentPublicFile.description, 100);
    return {
      Model: StudyFile,
      docId: recentPublicFile._id,
      title: `Study Notes${unitTag}: ${title}`,
      message: desc || `Shared by @${recentPublicFile.owner} — open Files & Notes to read or download.`,
      redirectUrl: buildTargetUrl(buildStudyFileTargetUrl(recentPublicFile)),
      isHeadsUp: recentPublicFile.sourceType === "lecturer" || recentPublicFile.sourceType === "official",
      images: recentPublicFile.ownerAvatar ? [recentPublicFile.ownerAvatar] : [],
      excludeUsernames: recentPublicFile.owner ? [recentPublicFile.owner] : [],
    };
  }

  return null;
}

/**
 * Centralized scheduled highlight dispatcher invoked by the cron job or admin route.
 */
export async function dispatchScheduledMarketingNotification({ ignoreQuietHours = false } = {}) {
  if (scheduledMarketingRunning || !isDbReady()) {
    return { skipped: true, totalSent: 0, totalEligible: 0, staleCount: 0 };
  }

  if (!ignoreQuietHours && isInsideQuietHours()) {
    return { skipped: true, reason: "quiet-hours", totalSent: 0, totalEligible: 0, staleCount: 0 };
  }

  scheduledMarketingRunning = true;
  try {
    const target = await pickSmartMarketingTarget();
    if (!target) {
      return { skipped: true, reason: "no-target", totalSent: 0, totalEligible: 0, staleCount: 0 };
    }

    const stats = await streamMarketingNotification({
      title: target.title,
      message: target.message,
      redirectUrl: target.redirectUrl,
      isHeadsUp: target.isHeadsUp,
      images: target.images,
      excludeUsernames: target.excludeUsernames,
      cooldownMs: SCHEDULED_MARKETING_COOLDOWN_MS,
      skipActiveMinutes: SCHEDULED_SKIP_ACTIVE_MINUTES,
    });

    await target.Model.updateOne(
      { _id: target.docId },
      { $set: { marketingNotifiedAt: new Date() } },
    );

    return { skipped: false, ...stats };
  } catch (err) {
    console.error("[noticspagecontroller] dispatchScheduledMarketingNotification error:", err.message);
    return { skipped: false, error: err.message, totalSent: 0, totalEligible: 0, staleCount: 0 };
  } finally {
    scheduledMarketingRunning = false;
  }
}

export async function triggerScheduledNotifications(req, res) {
  try {
    const role = String(req.user?.Role || "").trim();
    if (role !== "Admin" && role !== "Founder") {
      return res.status(403).json({ success: false, error: "Only admins can trigger scheduled notifications." });
    }
    const ignoreQuietHours = req.body?.ignoreQuietHours === true;
    const stats = await dispatchScheduledMarketingNotification({ ignoreQuietHours });
    return res.json({ success: true, ...stats });
  } catch (err) {
    console.error("[noticspagecontroller] triggerScheduledNotifications error:", err);
    return res.status(500).json({ success: false, error: "Could not dispatch scheduled notifications." });
  }
}

export async function sendPreferenceTestPush(username, requestedSample = null) {
  const cleanUser = String(username || "").trim();
  const [pref, user] = await Promise.all([
    NoticPreference.findOne({ username: cleanUser }).lean(),
    userModel
      .findOne({ username: cleanUser }, { fcmToken: 1, webFcmTokens: 1, profileLink: 1 })
      .lean(),
  ]);

  const s = formatSettingsDoc(pref);
  if (!s.master || s.style === "in-app-only") {
    return {
      sent: false,
      reason: "Phone pop alerts are currently disabled in your preferences.",
    };
  }

  const samples = [
    s.nounces && {
      title: "CAT: 🚨 COM 312 CAT II Room Locked",
      body: "📍 Science Complex Hall B · Bring Student ID — tap to check seating!",
      avatar: "/mediafiles/MMUNlogo_production.png",
    },
    s.nounces && {
      title: "Assignment_Classrep: 📚 Lab 4 Due 5:00 PM",
      body: "⏰ Push final ZIP before portal locks — zero late submissions!",
      avatar: "/mediafiles/MMUNlogo_production.png",
    },
    s.arenas && {
      title: "ARENA: 🎉 Neon Rooftop Birthday Bash",
      body: "Hosted by Birthday_Parties · Friday 8 PM — tap Visit or Join!",
      avatar: "/mediafiles/boynguitar.png",
    },
    s.posts && {
      title: "Post Love 🔥",
      body: "RickDeazer & 14 others liked your Systems revision post!",
      avatar: "/mediafiles/boynguitar.png",
    },
    s.notics && {
      title: "New Disciple ✨",
      body: "Sarah_K just started following your MMUN drops!",
      avatar: "/mediafiles/profileOfagirl.jpg",
    },
  ].filter(Boolean);

  if (!samples.length) {
    return {
      sent: false,
      reason: "Enable at least one alert channel (Posts, Messages, Arenas, Nounces, Notics).",
    };
  }

  const chosen =
    requestedSample?.title ? requestedSample : samples[Math.floor(Math.random() * samples.length)];
  const bodyOut = s.preview ? chosen.body : "New alert waiting inside MMUN Notics.";

  let fcmDelivered = false;
  const userTokens = getUserPushTokens(user);
  if (userTokens.length) {
    fcmDelivered = await sendPushNotification(
      "msg",
      userTokens,
      chosen.title,
      bodyOut,
      buildTargetUrl("/notics"),
      true,
      [],
    );
  }

  return {
    sent: true,
    fcmDelivered,
    preview: {
      title: chosen.title,
      body: bodyOut,
      avatar: chosen.avatar || "/mediafiles/MMUNlogo_production.png",
    },
  };
}

/* ══════════════════════════════════════════════════════════════
   HTTP ROUTE HANDLERS (/api/notics/*)
   ══════════════════════════════════════════════════════════════ */

export async function listNotics(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const section = String(req.query?.section || "all").trim().toLowerCase();
    const limitRaw = Number(req.query?.limit || 80);
    const limit = Number.isFinite(limitRaw)
      ? Math.max(1, Math.min(120, Math.floor(limitRaw)))
      : 80;

    const query = { recipientUsername: username };
    if (section === "unread") {
      query.unread = true;
    } else if (section === "read") {
      query.unread = false;
    } else if (section === "social" || section === "activity") {
      query.group = section;
    }

    const [docs, unreadCount, prefDoc] = await Promise.all([
      Notic.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(),
      Notic.countDocuments({ recipientUsername: username, unread: true }),
      NoticPreference.findOne({ username }).lean(),
    ]);

    return res.json({
      success: true,
      items: docs.map(formatNoticDoc),
      unreadCount,
      settings: formatSettingsDoc(prefDoc),
    });
  } catch (err) {
    console.error("[noticspagecontroller] listNotics error:", err);
    return res.status(500).json({ success: false, error: "Could not load notifications" });
  }
}

export async function getUnreadCount(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error("[noticspagecontroller] getUnreadCount error:", err);
    return res.status(500).json({ success: false, error: "Failed to count unread notifications" });
  }
}

export async function getNoticSettings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const prefDoc = await NoticPreference.findOne({ username }).lean();
    return res.json({
      success: true,
      settings: formatSettingsDoc(prefDoc),
    });
  } catch (err) {
    console.error("[noticspagecontroller] getNoticSettings error:", err);
    return res.status(500).json({ success: false, error: "Could not fetch settings" });
  }
}

export async function setNoticReadState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }

    const username = req.user.username.trim();
    const doc = await Notic.findOne({ _id: id, recipientUsername: username });
    if (!doc) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }

    const nextUnread =
      typeof req.body?.unread === "boolean" ? req.body.unread : !doc.unread;
    doc.unread = nextUnread;
    await doc.save();

    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });

    return res.json({
      success: true,
      item: formatNoticDoc(doc),
      unreadCount,
    });
  } catch (err) {
    console.error("[noticspagecontroller] setNoticReadState error:", err);
    return res.status(500).json({ success: false, error: "Could not update read state" });
  }
}

export async function markAllNoticsRead(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const result = await Notic.updateMany(
      { recipientUsername: username, unread: true },
      { $set: { unread: false } },
    );

    return res.json({
      success: true,
      modifiedCount: result.modifiedCount || 0,
      unreadCount: 0,
    });
  } catch (err) {
    console.error("[noticspagecontroller] markAllNoticsRead error:", err);
    return res.status(500).json({ success: false, error: "Could not mark all read" });
  }
}

export async function markViewedNotics(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const rawIds = Array.isArray(req.body?.ids) ? req.body.ids : [];
    const validIds = [...new Set(rawIds.map((v) => String(v || "").trim()).filter(isValidObjectId))].slice(0, 200);

    let modifiedCount = 0;
    if (validIds.length) {
      const result = await Notic.updateMany(
        { _id: { $in: validIds }, recipientUsername: username, unread: true },
        { $set: { unread: false } },
      );
      modifiedCount = result.modifiedCount || 0;
    }

    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });

    return res.json({
      success: true,
      modifiedCount,
      unreadCount,
    });
  } catch (err) {
    console.error("[noticspagecontroller] markViewedNotics error:", err);
    return res.status(500).json({ success: false, error: "Could not mark notifications as viewed" });
  }
}

export async function handleNoticAction(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }

    const action = String(req.body?.action || "").trim();
    if (!action) {
      return res.status(400).json({ success: false, error: "Action is required" });
    }

    const username = req.user.username.trim();
    const doc = await Notic.findOne({ _id: id, recipientUsername: username });
    if (!doc) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }

    doc.unread = false;
    let message = "Updated";

    if (action === "join-arena") {
      doc.joined = !doc.joined;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.joined
          ? { $addToSet: { attendees: username } }
          : { $pull: { attendees: username } };
        const arenaUpdated = await Arena.findByIdAndUpdate(doc.targetId, op, { new: true })
          .lean()
          .catch(() => null);
        if (doc.joined && arenaUpdated) {
          notifyArenaApplicant({ arena: arenaUpdated, applicantUsername: username });
        }
      }
      message = doc.joined ? `Joined ${doc.actor}'s Arena!` : "Left Arena.";
    } else if (action === "like-arena") {
      doc.liked = !doc.liked;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.liked
          ? { $addToSet: { inspiredBy: username } }
          : { $pull: { inspiredBy: username } };
        const arenaUpdated = await Arena.findByIdAndUpdate(doc.targetId, op, { new: true })
          .lean()
          .catch(() => null);
        if (doc.liked && arenaUpdated) {
          notifyArenaInspired({ arena: arenaUpdated, actorUsername: username });
        }
      }
      message = doc.liked ? "Liked Arena ♥" : "Unliked Arena.";
    } else if (action === "save-nounce") {
      doc.saved = !doc.saved;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.saved
          ? { $addToSet: { savedBy: username } }
          : { $pull: { savedBy: username } };
        await Announcement.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.saved ? "Saved Announcement to Nounces." : "Removed from Saved.";
    } else if (action === "keep-nounce") {
      doc.kept = !doc.kept;
      if (isValidObjectId(doc.targetId)) {
        const op = doc.kept
          ? { $addToSet: { keptBy: username } }
          : { $pull: { keptBy: username } };
        await Announcement.findByIdAndUpdate(doc.targetId, op).catch(() => {});
      }
      message = doc.kept ? "Kept Announcement for quick access." : "Removed from Kept.";
    } else if (action === "follow-back") {
      doc.followingBack = !doc.followingBack;
      const targetActor = doc.actor;
      if (targetActor && targetActor !== username) {
        if (doc.followingBack) {
          await followers.updateOne(
            { from: username, to: targetActor },
            { $setOnInsert: { from: username, to: targetActor } },
            { upsert: true },
          );
          const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
          notifyNewDisciple(username, targetActor, me?.profileLink);
        } else {
          await followers.deleteOne({ from: username, to: targetActor });
        }
      }
      message = doc.followingBack
        ? `You are now following @${doc.actor}!`
        : `Unfollowed @${doc.actor}.`;
    } else if (action === "like-back") {
      doc.likedBack = !doc.likedBack;
      if (doc.likedBack && doc.actor && doc.actor !== username) {
        const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
        createNoticAnnouncement({
          recipients: [doc.actor],
          group: "social",
          channel: "posts",
          catchyTag: "FIRE_BACK:",
          kindLabel: "Fire Back 🔥",
          actor: username,
          actorAvatar: me?.profileLink || "/mediafiles/defaultProfile.png",
          headline: "sent fire back on your reaction! 🔥",
          body: `🔥 @${username} appreciated your love on their post!`,
          targetType: "profile",
          targetId: username,
          targetUrl: `/modern/${encodeURIComponent(username)}`,
          buttons: [{ action: "view-profile", label: "View Profile", style: "is-primary" }],
          pushTitle: `🔥 @${username} sent fire back!`,
          pushBody: `@${username} returned the love on MMUN!`,
          dedupeKey: `fireback:${id}:${username}`,
        }).catch(() => {});
      }
      message = doc.likedBack ? "Sent fire reaction back 🔥" : "Removed reaction.";
    } else if (action === "say-thanks") {
      doc.thanked = !doc.thanked;
      if (doc.thanked && doc.actor && doc.actor !== username) {
        const me = await userModel.findOne({ username }, { profileLink: 1 }).lean();
        createNoticAnnouncement({
          recipients: [doc.actor],
          group: "social",
          channel: "posts",
          catchyTag: "THANKS:",
          kindLabel: "Appreciation 🙌",
          actor: username,
          actorAvatar: me?.profileLink || "/mediafiles/defaultProfile.png",
          headline: "thanked you for your insight! 🙌",
          body: `🙌 @${username} appreciated your comment.`,
          targetType: "profile",
          targetId: username,
          targetUrl: `/modern/${encodeURIComponent(username)}`,
          buttons: [{ action: "view-profile", label: "View Profile", style: "is-primary" }],
          pushTitle: `🙌 @${username} said thanks!`,
          pushBody: `@${username} appreciated your comment on MMUN.`,
          dedupeKey: `thanks:${id}:${username}`,
        }).catch(() => {});
      }
      message = doc.thanked ? `Sent appreciation to ${doc.actor}!` : "Reaction removed.";
    } else if (action === "accept-request" || action === "decline-request") {
      const accepted = action === "accept-request";
      doc.requestStatus = accepted ? "accepted" : "declined";
      if (doc.actor && doc.actor !== username) {
        await interests
          .findOneAndUpdate(
            { from: doc.actor, to: username, status: "pending" },
            { $set: { status: accepted ? "interested" : "declined" } },
          )
          .catch(() => {});
      }
      message = accepted ? `Connected with ${doc.actor}!` : "Request dismissed.";
    } else if (action === "mute-milestone") {
      doc.muted = !doc.muted;
      const existingPref = await NoticPreference.findOne({ username }).lean();
      const { preferences, summary } = normalizePreferenceState(existingPref, {
        mutedMilestones: doc.muted,
      });
      await NoticPreference.updateOne(
        { username },
        { $set: { preferences, mutedMilestones: summary.mutedMilestones } },
        { upsert: true },
      );
      message = doc.muted ? "Milestone alerts muted." : "Milestone alerts unmuted.";
    } else {
      message = "Marked as read.";
    }

    await doc.save();

    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });

    return res.json({
      success: true,
      item: formatNoticDoc(doc),
      unreadCount,
      message,
    });
  } catch (err) {
    console.error("[noticspagecontroller] handleNoticAction error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not complete notification action" });
  }
}

export async function deleteNotic(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = req.params.id;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid notification ID" });
    }
    const username = req.user.username.trim();
    const deleted = await Notic.findOneAndDelete({
      _id: id,
      recipientUsername: username,
    });
    if (!deleted) {
      return res.status(404).json({ success: false, error: "Notification not found" });
    }
    const unreadCount = await Notic.countDocuments({
      recipientUsername: username,
      unread: true,
    });
    return res.json({ success: true, unreadCount });
  } catch (err) {
    console.error("[noticspagecontroller] deleteNotic error:", err);
    return res.status(500).json({ success: false, error: "Could not delete notification" });
  }
}

export async function updateNoticSettings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const existingDoc = await NoticPreference.findOne({ username }).lean();
    const { preferences, summary } = normalizePreferenceState(existingDoc, req.body || {});

    const updateFields = {
      preferences,
      master: summary.master,
      posts: summary.posts,
      messages: summary.messages,
      arenas: summary.arenas,
      nounces: summary.nounces,
      notics: summary.notics,
      style: summary.style,
      preview: summary.preview,
      quiet: summary.quiet,
      mutedMilestones: summary.mutedMilestones,
    };

    const doc = await NoticPreference.findOneAndUpdate(
      { username },
      { $set: updateFields, $setOnInsert: { username } },
      { new: true, upsert: true },
    ).lean();

    return res.json({
      success: true,
      settings: formatSettingsDoc(doc),
    });
  } catch (err) {
    console.error("[noticspagecontroller] updateNoticSettings error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not save notification preferences" });
  }
}

export async function testPushNotification(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const result = await sendPreferenceTestPush(username, req.body?.sample || null);
    return res.json({
      success: true,
      ...result,
    });
  } catch (err) {
    console.error("[noticspagecontroller] testPushNotification error:", err);
    return res.status(500).json({ success: false, error: "Could not run push alert test" });
  }
}
