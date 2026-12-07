import mongoose from "mongoose";
import {
  Notic,
  NoticPreference,
  Announcer,
  NoticsSubscription,
  userModel,
} from "../../models/models.js";
import {
  sendPushNotification,
  sendBatchPushNotification,
  getUserPushTokens,
} from "../pushNotificationService.js";

let ioInstance = null;

export function setNotifierIo(io) {
  ioInstance = io;
}

export function getNotifierIo() {
  return ioInstance;
}

const DEFAULT_NOTIC_SETTINGS = {
  master: true,
  posts: true,
  messages: true,
  arenas: true,
  nounces: true,
  notics: true,
  style: "banner-sound",
  preview: true,
  quiet: false,
  mutedMilestones: false,
};

function getAppBaseUrl() {
  const raw = process.env.PRODUCTION_URL || "";
  if (!raw) return "";
  return `https://${String(raw).replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
}

function buildTargetUrl(path = "/notics") {
  const clean = path.startsWith("/") ? path : `/${path}`;
  const base = getAppBaseUrl();
  return base ? `${base}${clean}` : clean;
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
  // Campus timezone defaults to UTC+3 (East Africa Time) unless TZ shifts server clock
  const utcHour = now.getUTCHours();
  const utcMin = now.getUTCMinutes();
  const eatTotalMins = ((utcHour + 3) % 24) * 60 + utcMin;
  // 22:00 (1320) to 06:30 (390)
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

/**
 * Resolves the punchy, campus-familiar notification tag and copy for an announcement.
 * Supports explicit types ("cat", "exam", "assignment", "timetable", "class", "reminder")
 * and automatically detects CAT:, EXAM:, and Assignment_Classrep cues from text.
 */
export function buildCatchyAnnouncementCopy(announcement, announcerRole = "") {
  const type = String(announcement?.type || "class").toLowerCase();
  const title = String(announcement?.title || "").trim();
  const body = String(announcement?.body || "").trim();
  const meta = announcement?.meta || {};
  const author = String(announcement?.authorUsername || "Announcer").trim();
  const announcerId = String(announcement?.announcerId || "").trim();
  const combined = `${title} ${body}`.toLowerCase();
  const roleLower = String(announcerRole || "").toLowerCase();

  const venue = String(meta.venue || "").trim();
  const dateStr = formatDateBadge(meta.date || meta.deadline);
  const timeStr = String(meta.from || meta.time || "").trim();
  const shortBody = truncateText(body, 115);

  const isExplicitExam = type === "exam" || /\b(exam|examination|finals|special\s+exam|supplementary|clearance)\b/i.test(combined);
  const isExplicitCat = type === "cat" || /\b(cat\s*[1-3i]*|c\.a\.t|continuous\s+assessment)\b/i.test(combined);
  const isAssignmentClassrep =
    type === "assignment" ||
    /\b(assignment|homework|submission|take-away|lab\s+report|project\s+due|class\s*rep|classrep)\b/i.test(combined) ||
    (roleLower.includes("rep") && /\b(submit|due|task|cat|lab)\b/i.test(combined));

  if (type === "timetable") {
    return {
      catchyTag: "TIMETABLE:",
      kindLabel: "TIMETABLE · Fresh Drop",
      kindMod: "is-admin",
      headline: `TIMETABLE: dropped a schedule update (${announcerId})`,
      inAppBody: `🗓️ ${title} — Fresh timetable just landed from @${author}. Tap to zoom & pin it!`,
      pushTitle: `TIMETABLE: 🗓️ ${truncateText(title, 58)}`,
      pushBody: `@${author} (${announcerId}) just posted a new timetable — tap to view & Keep it handy!`,
      isHeadsUp: false,
    };
  }

  if (isExplicitCat && type !== "exam") {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "CAT:",
      kindLabel: "CAT: Priority Alert",
      kindMod: "is-admin",
      headline: `CAT: 🚨 ${truncateText(title, 64)}`,
      inAppBody: `📝 ${loc ? `${loc} — ` : ""}${shortBody || "Lock in! Check room, seating & start time now."}`,
      pushTitle: `CAT: 🚨 ${truncateText(title, 58)}`,
      pushBody: `${loc ? `📍 ${loc} — ` : ""}${shortBody || "CAT alert just dropped! Tap to lock the venue & time."}`,
      isHeadsUp: true,
    };
  }

  if (isExplicitExam) {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "EXAM:",
      kindLabel: "EXAM: Official Dispatch",
      kindMod: "is-admin",
      headline: `EXAM: 📋 ${truncateText(title, 64)}`,
      inAppBody: `🎓 ${loc ? `${loc} — ` : ""}${shortBody || "Don't get locked out! Check hall rules, card & seating details."}`,
      pushTitle: `EXAM: 📋 ${truncateText(title, 58)}`,
      pushBody: `${loc ? `🏛️ ${loc} — ` : ""}${shortBody || "Urgent EXAM update — tap to inspect rooms & instructions."}`,
      isHeadsUp: true,
    };
  }

  if (isAssignmentClassrep) {
    const due = meta.deadline ? formatDateBadge(meta.deadline) : dateStr;
    return {
      catchyTag: "Assignment_Classrep:",
      kindLabel: "Assignment_Classrep",
      kindMod: "is-admin",
      headline: `Assignment_Classrep: 📚 ${truncateText(title, 62)}`,
      inAppBody: `⏳ ${due ? `Due ${due} · ` : ""}${shortBody || "Your Class Rep just dropped submission instructions — check before portal closes!"}`,
      pushTitle: `Assignment_Classrep: 📚 ${truncateText(title, 52)}`,
      pushBody: `${due ? `⏰ Due ${due} — ` : ""}${shortBody || "New task from Class Rep! Tap so you don't miss the deadline."}`,
      isHeadsUp: true,
    };
  }

  if (type === "class") {
    const loc = [dateStr, timeStr, venue].filter(Boolean).join(" · ");
    return {
      catchyTag: "CLASS:",
      kindLabel: "CLASS: Lecture Update",
      kindMod: "is-admin",
      headline: `CLASS: 🎓 ${truncateText(title, 64)}`,
      inAppBody: `🏫 ${loc ? `${loc} — ` : ""}${shortBody || "New class briefing posted. Tap Save or Keep to stay sharp."}`,
      pushTitle: `CLASS: 🎓 ${truncateText(title, 58)}`,
      pushBody: `${loc ? `📍 ${loc} — ` : ""}${shortBody || "Class update from @" + author}`,
      isHeadsUp: false,
    };
  }

  const priority = String(meta.priority || "").trim();
  const isUrgent = priority.toLowerCase() === "urgent";
  return {
    catchyTag: "REMINDER:",
    kindLabel: isUrgent ? "URGENT Reminder" : "Campus Reminder",
    kindMod: "is-admin",
    headline: `${isUrgent ? "URGENT:" : "REMINDER:"} ⏰ ${truncateText(title, 64)}`,
    inAppBody: `📣 ${shortBody || "Important reminder waiting in Nounces — tap to view details."}`,
    pushTitle: `${isUrgent ? "URGENT 🔥:" : "REMINDER ⏰:"} ${truncateText(title, 54)}`,
    pushBody: shortBody || `@${author} sent a priority campus reminder. Tap to view!`,
    isHeadsUp: isUrgent,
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
}) {
  if (mongoose.connection.readyState !== 1) {
    return { created: 0, pushed: 0 };
  }

  const cleanActor = String(actor || "MMUN").trim();
  const cleanRecipients = [
    ...new Set(
      (Array.isArray(recipients) ? recipients : [recipients])
        .map((u) => String(u || "").trim())
        .filter((u) => u && u !== cleanActor),
    ),
  ];

  if (!cleanRecipients.length || !headline) {
    return { created: 0, pushed: 0 };
  }

  // Fetch user preferences and FCM tokens in parallel
  const [prefsDocs, usersDocs] = await Promise.all([
    NoticPreference.find({ username: { $in: cleanRecipients } }).lean(),
    userModel
      .find(
        { username: { $in: cleanRecipients } },
        { username: 1, fcmToken: 1, webFcmTokens: 1 },
      )
      .lean(),
  ]);

  const prefMap = new Map(prefsDocs.map((p) => [p.username, p]));
  const tokenMap = new Map();
  for (const u of usersDocs) {
    const userTokens = getUserPushTokens(u);
    if (userTokens.length) {
      tokenMap.set(u.username, userTokens);
    }
  }

  // Respect mutedMilestones setting if this is a milestone notice
  const activeRecipients = cleanRecipients.filter((uname) => {
    const p = prefMap.get(uname);
    if (isMilestone && p?.mutedMilestones) return false;
    return true;
  });

  if (!activeRecipients.length) {
    return { created: 0, pushed: 0 };
  }

  // Deduplicate if dedupeKey provided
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
    targetUrl: targetUrl || "/notics",
    unread: true,
    detail,
    buttons,
    dedupeKey,
  }));

  const inserted = await Notic.insertMany(docsToInsert, { ordered: false }).catch((err) => {
    console.warn("[catchyNotifier] insertMany warning:", err.message);
    return [];
  });

  // Emit real-time Socket.IO event to online users
  if (ioInstance && inserted.length) {
    for (const doc of inserted) {
      const room = `user:${String(doc.recipientUsername).toLowerCase()}`;
      ioInstance.to(room).emit("new_notic", formatNoticDoc(doc));
    }
  }

  // Partition recipients for FCM Push honoring channel, master, quiet hours, style, & preview settings
  const quietNow = isInsideQuietHours();
  const fullPreviewTokens = [];
  const redactedTokens = [];

  for (const uname of finalRecipients) {
    const userTokens = tokenMap.get(uname);
    if (!userTokens || !userTokens.length) continue;

    const pref = { ...DEFAULT_NOTIC_SETTINGS, ...(prefMap.get(uname) || {}) };
    if (!pref.master) continue;
    if (pref[channel] === false) continue;
    if (pref.style === "in-app-only") continue;
    if (pref.quiet && quietNow && !isHeadsUp) continue;

    if (pref.preview === false) {
      redactedTokens.push(...userTokens);
    } else {
      fullPreviewTokens.push(...userTokens);
    }
  }

  const resolvedTitle = pushTitle || `${cleanActor} ${headline}`;
  const resolvedBody = pushBody || body || "Open MMUN Notics to view.";
  const resolvedRedirect = buildTargetUrl(targetUrl || "/notics");
  const pushImages = [mediaImage, actorAvatar].filter(
    (u) => typeof u === "string" && u.trim() && !u.startsWith("data:"),
  );

  let pushed = 0;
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

  return { created: inserted.length, pushed };
}

/**
 * Broadcasts a newly created Nounce (Announcement or Timetable) to subscribers
 * with catchy campus tags (CAT:, EXAM:, Assignment_Classrep:, TIMETABLE:, CLASS:, REMINDER:).
 */
export async function notifyAnnouncementSubscribers(announcementDoc, announcerDoc = null) {
  if (!announcementDoc || mongoose.connection.readyState !== 1) {
    return { created: 0, pushed: 0 };
  }

  try {
    const announcerId = String(announcementDoc.announcerId || "").trim();
    const authorUsername = String(announcementDoc.authorUsername || "").trim();

    // Collect subscribers from both Announcer.subscribers and NoticsSubscription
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

    // For urgent academic types (cat, exam, assignment, timetable), also include same-institution/course active users if subscriber list is empty so campus broadcasts never silently vanish
    if (
      subUsernames.size === 0 &&
      ["cat", "exam", "assignment", "timetable"].includes(announcementDoc.type)
    ) {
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

    const result = await dispatchNotic({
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
        title: `${copy.catchyTag} ${announcementDoc.title}`,
        meta: detailLines || `Published by @${authorUsername} (${announcerId})`,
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
    console.warn("[catchyNotifier] notifyAnnouncementSubscribers warning:", err.message);
    return { created: 0, pushed: 0 };
  }
}

/**
 * Generates Notic cards when a new Arena drops.
 */
export async function notifyArenaCreated(arenaDoc) {
  if (!arenaDoc || mongoose.connection.readyState !== 1) return;
  try {
    const host = String(arenaDoc.host || "").trim();
    const users = await userModel
      .find({ username: { $ne: host } }, { username: 1 })
      .sort({ lastSeen: -1 })
      .limit(200)
      .lean();
    const recipients = users.map((u) => u.username).filter(Boolean);
    if (!recipients.length) return;

    const dateShort = arenaDoc.date
      ? new Date(arenaDoc.date).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
      : "";
    const metaStr = [arenaDoc.venue, dateShort, arenaDoc.timeFrom].filter(Boolean).join(" · ");
    const img =
      (Array.isArray(arenaDoc.images) && arenaDoc.images[0]) ||
      arenaDoc.image ||
      "";

    await dispatchNotic({
      recipients,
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
    console.warn("[catchyNotifier] notifyArenaCreated warning:", err.message);
  }
}

export async function notifyNewDisciple(fromUsername, toUsername, fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    const sender = !fromAvatar
      ? await userModel.findOne({ username: fromUsername }, { profileLink: 1, course: 1, year: 1 }).lean()
      : null;
    const avatar = fromAvatar || sender?.profileLink || "/mediafiles/defaultProfile.png";

    await dispatchNotic({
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
    console.warn("[catchyNotifier] notifyNewDisciple warning:", err.message);
  }
}

export async function notifyNewSubscriber(subscriberUsername, announcerUsername, announcerId, subAvatar = "") {
  if (!subscriberUsername || !announcerUsername || subscriberUsername === announcerUsername) return;
  try {
    await dispatchNotic({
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
    console.warn("[catchyNotifier] notifyNewSubscriber warning:", err.message);
  }
}

export async function notifyPostLike(actorUsername, targetUsername, postDoc, actorAvatar = "") {
  if (!actorUsername || !targetUsername || actorUsername === targetUsername) return;
  try {
    const postId = String(postDoc?._id || "");
    const likesCount = Number(postDoc?.likes || 1);
    const others = Math.max(0, likesCount - 1);
    const headline = others > 0 ? `and ${others} ${others === 1 ? "other" : "others"} liked your post!` : "liked your post!";
    const snippet = truncateText(postDoc?.description || "Your campus drop", 80);
    const img = Array.isArray(postDoc?.mediaLinks) ? postDoc.mediaLinks[0] || "" : "";

    await dispatchNotic({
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
    console.warn("[catchyNotifier] notifyPostLike warning:", err.message);
  }
}

export async function notifyPostComment(actorUsername, targetUsername, commentText, postDoc = null, actorAvatar = "") {
  if (!actorUsername || !targetUsername || actorUsername === targetUsername) return;
  try {
    const postId = String(postDoc?._id || "");
    const img = Array.isArray(postDoc?.mediaLinks) ? postDoc.mediaLinks[0] || "" : "";
    const cleanComment = truncateText(commentText, 110);

    await dispatchNotic({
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
        meta: postDoc?.description ? `On: "${truncateText(postDoc.description, 60)}"` : "On your MMUN post",
        notes: `"${commentText}"`,
      },
      pushTitle: `💬 @${actorUsername} commented`,
      pushBody: `"${cleanComment}"`,
      isHeadsUp: false,
    });
  } catch (err) {
    console.warn("[catchyNotifier] notifyPostComment warning:", err.message);
  }
}

export async function notifyDirectMessageNotic(fromUsername, toUsername, msgType = "text", text = "", fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    // Only create/update the in-app Notic card (existing socket handler in index.js sends direct FCM or we can respect prefs!)
    const snippet = msgType === "image" ? "📷 Sent you a photo" : `📩 "${truncateText(text, 95)}"`;
    await dispatchNotic({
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
    console.warn("[catchyNotifier] notifyDirectMessageNotic warning:", err.message);
  }
}

export async function notifyInterestSent(fromUsername, toUsername, fromAvatar = "") {
  if (!fromUsername || !toUsername || fromUsername === toUsername) return;
  try {
    await dispatchNotic({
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
    console.warn("[catchyNotifier] notifyInterestSent warning:", err.message);
  }
}

/**
 * Fires a preference-checked test push/pop alert from Settings.
 */
export async function sendPreferenceTestPush(username, requestedSample = null) {
  const cleanUser = String(username || "").trim();
  const [pref, user] = await Promise.all([
    NoticPreference.findOne({ username: cleanUser }).lean(),
    userModel.findOne({ username: cleanUser }, { fcmToken: 1, webFcmTokens: 1, profileLink: 1 }).lean(),
  ]);

  const s = { ...DEFAULT_NOTIC_SETTINGS, ...(pref || {}) };
  if (!s.master || s.style === "in-app-only") {
    return { sent: false, reason: "Phone pop alerts are currently disabled in your preferences." };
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
    return { sent: false, reason: "Enable at least one alert channel (Posts, Messages, Arenas, Nounces, Notics)." };
  }

  const chosen = requestedSample?.title ? requestedSample : samples[Math.floor(Math.random() * samples.length)];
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
