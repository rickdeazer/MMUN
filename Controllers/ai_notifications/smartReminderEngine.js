/* ══════════════════════════════════════════════════════════════
   SMART LOW-RESOURCE DEADLINE & REMINDER ENGINE
   - Runs lean indexed scans for upcoming Exams, CATs, Assignments,
     Class Notices, and Arena reminders without burning Render RAM/CPU.
   - Uses AiNotificationTemplatePool (zero per-user AI API calls).
   - Uses ReminderDispatchLog unique dedupKey so no reminder double-fires.
   - Warms expiring AI template pools once daily during off-peak hours.
   ══════════════════════════════════════════════════════════════ */

import mongoose from "mongoose";
import {
  Announcement,
  Announcer,
  Arena,
  Notic,
  NoticPreference,
  NoticsSubscription,
  ReminderDispatchLog,
  userModel,
} from "../../models/models.js";
import {
  getUserPushTokens,
  sendBatchPushNotification,
} from "../pushNotificationService.js";
import {
  refreshAllTemplatePools,
  renderMarkerTemplate,
  getActiveTemplatePool,
} from "./templatePoolService.js";

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_ANNOUNCEMENTS_PER_SCAN = 40;
const MAX_RECIPIENTS_PER_NOTICE = 400;
const USER_BATCH_SIZE = 150;
const DEDUP_TTL_MS = 30 * DAY_MS;

let schedulerTimer = null;
let lastWarmDateEat = "";
let scanRunning = false;
let lastScanSummary = null;
let lastScanAt = null;
let ioRef = null;

export function setSmartReminderIo(io) {
  ioRef = io;
}

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function getAppBaseUrl() {
  const raw = process.env.PRODUCTION_URL || "";
  if (!raw) return "";
  return `https://${String(raw).replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
}

function toEatDateParts(date = new Date()) {
  const eat = new Date(date.getTime() + EAT_OFFSET_MS);
  const year = eat.getUTCFullYear();
  const month = eat.getUTCMonth();
  const day = eat.getUTCDate();
  const hour = eat.getUTCHours();
  const minute = eat.getUTCMinutes();
  const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  return { year, month, day, hour, minute, totalMins: hour * 60 + minute, dateKey };
}

function isInsideQuietHoursEat(date = new Date()) {
  const { totalMins } = toEatDateParts(date);
  return totalMins >= 22 * 60 || totalMins < 6 * 60;
}

function formatDateLabel(d) {
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Date(d.getTime() + EAT_OFFSET_MS).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function parseTimeParts(timeStr = "") {
  const clean = String(timeStr || "").trim();
  if (!clean) return null;
  const m = clean.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/i);
  if (!m) return null;
  let hh = Number(m[1]);
  const mm = Number(m[2]);
  const meridiem = (m[3] || "").toLowerCase();
  if (!Number.isInteger(hh) || !Number.isInteger(mm) || mm < 0 || mm > 59) return null;
  if (meridiem === "pm" && hh < 12) hh += 12;
  if (meridiem === "am" && hh === 12) hh = 0;
  if (hh < 0 || hh > 23) return null;
  return { hh, mm };
}

/**
 * Parses an Announcement's target date/time into a UTC Date (interpreting bare dates/times in EAT UTC+3).
 */
export function parseAnnouncementTargetDate(announcement) {
  if (!announcement) return { targetDate: null, dateLabel: "", timeLabel: "" };
  const meta = announcement.meta && typeof announcement.meta === "object" ? announcement.meta : {};
  const rawDate = meta.date || meta.deadline || "";
  const rawTime = String(meta.from || meta.time || "").trim();
  const timeParts = parseTimeParts(rawTime);

  if (rawDate) {
    const s = String(rawDate).trim();
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) {
      const y = Number(ymd[1]);
      const m = Number(ymd[2]) - 1;
      const d = Number(ymd[3]);
      const hh = timeParts ? timeParts.hh : 8;
      const mm = timeParts ? timeParts.mm : 0;
      const utcMs = Date.UTC(y, m, d, hh, mm, 0) - EAT_OFFSET_MS;
      const targetDate = new Date(utcMs);
      return {
        targetDate,
        dateLabel: formatDateLabel(targetDate),
        timeLabel: rawTime || (timeParts ? `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}` : ""),
      };
    }

    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) {
      return {
        targetDate: parsed,
        dateLabel: formatDateLabel(parsed),
        timeLabel: rawTime,
      };
    }
  }

  if (announcement.endsAt) {
    const endDate = new Date(announcement.endsAt);
    if (!Number.isNaN(endDate.getTime())) {
      return {
        targetDate: endDate,
        dateLabel: formatDateLabel(endDate),
        timeLabel: rawTime,
      };
    }
  }

  return { targetDate: null, dateLabel: "", timeLabel: rawTime };
}

export function classifyAnnouncementCategory(announcement) {
  const type = String(announcement?.type || "").toLowerCase();
  if (type === "exam") return "exam_reminder";
  if (type === "cat") return "cat_reminder";
  if (type === "assignment") return "assignment_deadline";
  if (type === "class" || type === "timetable") return "class_notice";

  const combined = `${announcement?.title || ""} ${announcement?.body || ""}`.toLowerCase();
  if (/\b(exam|examination|finals|supplementary|special exam)\b/.test(combined)) return "exam_reminder";
  if (/\b(cat\s*[1-3i]*|c\.a\.t|continuous assessment)\b/.test(combined)) return "cat_reminder";
  if (/\b(assignment|submission|homework|lab report|due|deadline|project)\b/.test(combined)) return "assignment_deadline";
  if (/\b(class|lecture|lab|tutorial|room)\b/.test(combined)) return "class_notice";
  return "general_notice";
}

/**
 * Determines which reminder stage (if any) an event qualifies for right now in EAT.
 */
export function evaluateReminderStage(targetDate, now = new Date()) {
  if (!targetDate || Number.isNaN(targetDate.getTime())) return null;
  const diffMs = targetDate.getTime() - now.getTime();
  const diffMins = diffMs / 60000;

  // Event already started more than 10 minutes ago
  if (diffMins < -10) return null;

  // Starting very soon (15m to 2.5h ahead)
  if (diffMins >= 15 && diffMins <= 150) {
    return "soon_2h";
  }

  const nowEat = toEatDateParts(now);
  const targetEat = toEatDateParts(targetDate);

  // Early-morning day-of reminder (06:00 – 09:15 EAT)
  if (nowEat.dateKey === targetEat.dateKey && nowEat.totalMins >= 6 * 60 && nowEat.totalMins <= 9 * 60 + 15) {
    return "morning_of";
  }

  // Night-before reminder (18:00 – 21:45 EAT)
  const tomorrowEat = toEatDateParts(new Date(now.getTime() + DAY_MS));
  if (tomorrowEat.dateKey === targetEat.dateKey && nowEat.totalMins >= 18 * 60 && nowEat.totalMins <= 21 * 60 + 45) {
    return "evening_before";
  }

  return null;
}

async function resolveAnnouncementRecipients(announcement) {
  const names = new Set();
  for (const u of announcement.savedBy || []) {
    if (u) names.add(String(u).trim());
  }
  for (const u of announcement.keptBy || []) {
    if (u) names.add(String(u).trim());
  }

  if (announcement.announcerId) {
    const [subDocs, announcer] = await Promise.all([
      NoticsSubscription.find({ announcerId: announcement.announcerId }, { subscriberUsername: 1 })
        .limit(MAX_RECIPIENTS_PER_NOTICE)
        .lean(),
      Announcer.findOne({ announcerId: announcement.announcerId }, { subscribers: 1 }).lean(),
    ]);
    for (const s of subDocs) {
      if (s?.subscriberUsername) names.add(String(s.subscriberUsername).trim());
    }
    for (const u of announcer?.subscribers || []) {
      if (u) names.add(String(u).trim());
    }
  }

  if (announcement.authorUsername) {
    names.delete(String(announcement.authorUsername).trim());
  }

  return [...names].filter(Boolean).slice(0, MAX_RECIPIENTS_PER_NOTICE);
}

async function dispatchTemplateReminderToUsers({
  recipients,
  category,
  context,
  channel = "nounces",
  catchyTag = "REMINDER:",
  kindLabel = "Smart Reminder",
  targetType = "nounce",
  targetId = "",
  targetUrl = "/notics?tab=nounces",
  dedupKey = "",
  actor = "MMUN",
  actorAvatar = "/Assets/media/MMUNlogo_production.png",
  mediaImage = "",
  isHeadsUp = true,
  dryRun = false,
}) {
  const cleanMediaImage = (() => {
    const raw = String(mediaImage || "").trim();
    if (!raw || raw.startsWith("data:") || /^javascript:/i.test(raw)) return "";
    return raw;
  })();
  const pushImages = [...new Set([cleanMediaImage, actorAvatar].filter((u) => {
    const s = String(u || "").trim();
    return Boolean(s && !s.startsWith("data:") && !/^javascript:/i.test(s));
  }))];
  const pool = await getActiveTemplatePool(category, { triggerBackgroundRefresh: !dryRun });
  const templates = Array.isArray(pool?.templates) && pool.templates.length
    ? pool.templates
    : [{ title: "Reminder: [TITLE]", body: "Hey [USER], don't forget [TITLE] [DATE] [TIME] [VENUE]." }];
  const picked = templates[Math.floor(Math.random() * templates.length)];

  const baseCtx = { ...context, user: "comrade" };
  const previewTitle = renderMarkerTemplate(picked.title, baseCtx).slice(0, 80);
  const previewBody = renderMarkerTemplate(picked.body, baseCtx).slice(0, 160);

  if (dryRun || !recipients.length) {
    return {
      recipientsCount: recipients.length,
      sentCount: 0,
      createdNotics: 0,
      templateProvider: pool?.provider || "fallback",
      headlinePreview: previewTitle,
      bodyPreview: previewBody,
      mediaImage: cleanMediaImage,
      dryRun,
    };
  }

  const baseUrl = getAppBaseUrl();
  const absUrl = /^https?:\/\//i.test(targetUrl)
    ? targetUrl
    : baseUrl
      ? `${baseUrl}${targetUrl.startsWith("/") ? "" : "/"}${targetUrl}`
      : targetUrl;

  let sentCount = 0;
  let createdNotics = 0;

  for (let i = 0; i < recipients.length; i += USER_BATCH_SIZE) {
    const chunkNames = recipients.slice(i, i + USER_BATCH_SIZE);
    const [users, prefs] = await Promise.all([
      userModel
        .find(
          { username: { $in: chunkNames }, deleted: { $ne: true } },
          { _id: 0, username: 1, course: 1, fcmToken: 1, webFcmTokens: 1 },
        )
        .lean(),
      NoticPreference.find({ username: { $in: chunkNames } }).lean(),
    ]);
    const prefMap = new Map(prefs.map((p) => [p.username, p]));

    const noticDocs = [];
    const tokensByCopy = new Map(); // personalized only when small, else shared copy for FCM multicast

    for (const u of users) {
      const pref = prefMap.get(u.username);
      if (pref && (pref.master === false || pref[channel] === false)) {
        continue;
      }

      const firstName = String(u.username || "comrade").split(/[._\s-]+/)[0] || u.username;
      const userCtx = {
        ...context,
        user: firstName,
        course: context.course || u.course || "",
      };
      const uTitle = pref?.preview === false
        ? "MMUN Reminder"
        : renderMarkerTemplate(picked.title, userCtx).slice(0, 80);
      const uBody = pref?.preview === false
        ? "You have an upcoming campus reminder waiting inside MMUN Notics."
        : renderMarkerTemplate(picked.body, userCtx).slice(0, 160);

      noticDocs.push({
        username: u.username,
        description: uTitle,
        recipientUsername: u.username,
        group: "activity",
        channel,
        catchyTag,
        kindLabel,
        kindMod: channel === "arenas" ? "is-arena" : "is-admin",
        actor,
        actorAvatar,
        headline: uTitle,
        body: uBody,
        mediaImage: cleanMediaImage,
        targetType,
        targetId,
        targetUrl,
        unread: true,
        dedupeKey: dedupKey ? `${dedupKey}:${u.username}` : null,
      });

      const tokens = getUserPushTokens(u);
      if (tokens.length && pref?.style !== "in-app-only") {
        // Group identical rendered copy (or use per-user personalized push for <= 30 users)
        const isRedacted = pref?.preview === false;
        const key = isRedacted
          ? `__redacted__`
          : users.length <= 30
            ? `${uTitle}\u0000${uBody}`
            : `${previewTitle}\u0000${previewBody}`;
        if (!tokensByCopy.has(key)) {
          tokensByCopy.set(key, {
            title: isRedacted ? "MMUN Reminder" : users.length <= 30 ? uTitle : previewTitle,
            body: isRedacted
              ? "You have an upcoming campus reminder waiting inside MMUN Notics."
              : users.length <= 30 ? uBody : previewBody,
            images: isRedacted ? [] : pushImages,
            tokens: [],
          });
        }
        tokensByCopy.get(key).tokens.push(...tokens);
      }
    }

    if (noticDocs.length) {
      const inserted = await Notic.insertMany(noticDocs, { ordered: false }).catch(() => []);
      createdNotics += inserted.length;
      if (ioRef && inserted.length) {
        for (const doc of inserted) {
          ioRef.to(`user:${String(doc.recipientUsername).toLowerCase()}`).emit("new_notic", {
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
            createdAt: Date.now(),
            avatar: doc.actorAvatar,
            mediaImage: doc.mediaImage || "",
            targetType: doc.targetType,
            targetId: doc.targetId,
            targetUrl: doc.targetUrl,
            unread: true,
          });
        }
      }
    }

    for (const group of tokensByCopy.values()) {
      const res = await sendBatchPushNotification({
        type: "msg",
        tokens: group.tokens,
        title: group.title,
        message: group.body,
        redirectUrl: absUrl,
        isHeadsUp,
        images: group.images || [],
      });
      sentCount += res.sentCount || 0;
    }
  }

  return {
    recipientsCount: recipients.length,
    sentCount,
    createdNotics,
    templateProvider: pool?.provider || "fallback",
    headlinePreview: previewTitle,
    bodyPreview: previewBody,
    dryRun: false,
  };
}

/**
 * Runs one low-resource scan over recent Announcements & active Arenas.
 * Safe to invoke manually in dryRun=true mode from the admin API.
 */
export async function runSmartDeadlineReminderScan({
  dryRun = false,
  ignoreQuietHours = false,
  now = new Date(),
} = {}) {
  if (!isDbReady()) {
    return { skipped: true, reason: "db-offline", items: [], dispatched: 0 };
  }
  if (scanRunning && !dryRun) {
    return { skipped: true, reason: "scan-already-running", items: [], dispatched: 0 };
  }
  if (!ignoreQuietHours && !dryRun && isInsideQuietHoursEat(now)) {
    return { skipped: true, reason: "quiet-hours-eat", items: [], dispatched: 0 };
  }

  if (!dryRun) scanRunning = true;
  const items = [];
  let dispatched = 0;

  try {
    // 1. Scan recent active announcements (exams, CATs, assignments, classes, reminders)
    const lookbackDate = new Date(now.getTime() - 21 * DAY_MS);
    const announcements = await Announcement.find(
      {
        createdAt: { $gte: lookbackDate },
        type: { $in: ["exam", "cat", "assignment", "class", "reminder"] },
      },
      {
        _id: 1,
        type: 1,
        title: 1,
        body: 1,
        image: 1,
        meta: 1,
        endsAt: 1,
        announcerId: 1,
        authorUsername: 1,
        authorAvatar: 1,
        savedBy: 1,
        keptBy: 1,
      },
    )
      .sort({ createdAt: -1 })
      .limit(MAX_ANNOUNCEMENTS_PER_SCAN)
      .lean();

    for (const ann of announcements) {
      const { targetDate, dateLabel, timeLabel } = parseAnnouncementTargetDate(ann);
      const stage = evaluateReminderStage(targetDate, now);
      if (!stage) continue;

      const annId = String(ann._id);
      const dedupKey = `ann:${annId}:${stage}`;
      const already = await ReminderDispatchLog.findOne({ dedupKey }, { _id: 1 }).lean();
      if (already) continue;

      const category = classifyAnnouncementCategory(ann);
      const recipients = await resolveAnnouncementRecipients(ann);
      if (!recipients.length) continue;

      const meta = ann.meta && typeof ann.meta === "object" ? ann.meta : {};
      const context = {
        title: String(ann.title || ann.body || "Campus Notice").trim().slice(0, 64),
        course: String(meta.course || meta.unitCode || "").trim(),
        venue: String(meta.venue || "").trim(),
        date: dateLabel,
        time: timeLabel,
        deadline: dateLabel || String(meta.deadline || "").trim(),
        author: String(ann.authorUsername || "MMUN").trim(),
        body: String(ann.body || "").trim().slice(0, 90),
      };

      const catchyTag =
        category === "exam_reminder"
          ? "EXAM:"
          : category === "cat_reminder"
            ? "CAT:"
            : category === "assignment_deadline"
              ? "DEADLINE:"
              : "REMINDER:";

      if (!dryRun) {
        // Atomically claim dedupKey before sending so parallel workers never double-send
        try {
          await ReminderDispatchLog.create({
            dedupKey,
            sourceType: "announcement",
            sourceId: annId,
            category,
            stage,
            recipientsCount: recipients.length,
            expiresAt: new Date(now.getTime() + DEDUP_TTL_MS),
          });
        } catch (dupErr) {
          if (dupErr?.code === 11000) continue;
          throw dupErr;
        }
      }

      const delivery = await dispatchTemplateReminderToUsers({
        recipients,
        category,
        context,
        channel: "nounces",
        catchyTag,
        kindLabel: stage === "morning_of" ? "Morning Reminder" : stage === "soon_2h" ? "Starting Soon" : "Tomorrow Reminder",
        targetType: "nounce",
        targetId: annId,
        targetUrl: "/notics?tab=nounces",
        dedupKey,
        actor: context.author,
        actorAvatar: ann.authorAvatar || "/Assets/media/MMUNlogo_production.png",
        mediaImage: ann.image || "",
        isHeadsUp: category === "exam_reminder" || category === "cat_reminder" || stage === "soon_2h",
        dryRun,
      });

      if (!dryRun) {
        await ReminderDispatchLog.updateOne(
          { dedupKey },
          {
            $set: {
              templateProvider: delivery.templateProvider,
              sentCount: delivery.sentCount,
              headlinePreview: delivery.headlinePreview.slice(0, 160),
              dispatchedAt: now,
            },
          },
        ).catch(() => {});
        dispatched += 1;
      }

      items.push({
        sourceType: "announcement",
        sourceId: annId,
        category,
        stage,
        dedupKey,
        ...delivery,
      });
    }

    // 2. Dry-run preview of upcoming joined Arenas (actual Arena 24h/day_of dispatch is handled by arenasController
    //    which now also pulls copy from our AI template pool!)
    if (dryRun) {
      const soonEnd = new Date(now.getTime() + 28 * 60 * 60 * 1000);
      const arenas = await Arena.find(
        { status: { $ne: "cancelled" }, date: { $gte: now, $lte: soonEnd } },
        { _id: 1, title: 1, date: 1, timeFrom: 1, venue: 1, host: 1, hostPic: 1, image: 1, images: 1, attendees: 1, reminderNearSentAt: 1, reminderDaySentAt: 1 },
      )
        .limit(15)
        .lean();

      for (const arena of arenas) {
        const attendees = Array.isArray(arena.attendees) ? arena.attendees : [];
        if (!attendees.length) continue;
        const arenaImage = (Array.isArray(arena.images) && arena.images.find(Boolean)) || arena.image || "";
        const delivery = await dispatchTemplateReminderToUsers({
          recipients: attendees,
          category: "arena_reminder",
          context: {
            arena: arena.title || "Upcoming Arena",
            venue: arena.venue || "",
            date: formatDateLabel(new Date(arena.date)),
            time: arena.timeFrom || "",
            host: arena.host || "MMUN",
          },
          channel: "arenas",
          actorAvatar: arena.hostPic || "/Assets/media/MMUNlogo_production.png",
          mediaImage: arenaImage,
          dryRun: true,
        });
        items.push({
          sourceType: "arena",
          sourceId: String(arena._id),
          category: "arena_reminder",
          stage: arena.reminderNearSentAt ? "day_of" : "24h",
          dedupKey: `arena-rem:${arena._id}:${arena.reminderNearSentAt ? "day_of" : "24h"}`,
          ...delivery,
        });
      }
    }

    const summary = {
      skipped: false,
      dryRun,
      checkedAt: now.toISOString(),
      scannedAnnouncements: announcements.length,
      dispatched,
      items,
    };

    if (!dryRun) {
      lastScanAt = now;
      lastScanSummary = {
        checkedAt: summary.checkedAt,
        scannedAnnouncements: summary.scannedAnnouncements,
        dispatched,
      };
    }

    return summary;
  } catch (err) {
    console.warn("[SmartReminder] Scan warning:", err.message);
    return { skipped: false, error: err.message, items, dispatched };
  } finally {
    if (!dryRun) scanRunning = false;
  }
}

async function runOffPeakPoolWarmIfNeeded() {
  if (!isDbReady()) return;
  const eat = toEatDateParts(new Date());
  // Run once per day during off-peak window (04:30 – 05:45 EAT)
  if (eat.totalMins < 4 * 60 + 30 || eat.totalMins > 5 * 60 + 45) return;
  if (lastWarmDateEat === eat.dateKey) return;
  lastWarmDateEat = eat.dateKey;

  try {
    const res = await refreshAllTemplatePools({ onlyExpiredOrFallback: true });
    console.log(`[SmartReminder] Off-peak AI template warm complete (${res.length} categories).`);
  } catch (err) {
    console.warn("[SmartReminder] Off-peak warm warning:", err.message);
  }
}

export function getSmartReminderStatus() {
  const scanMinutes = Math.max(5, Math.min(120, Number(process.env.SMART_REMINDER_SCAN_MINUTES) || 15));
  const enabled = String(process.env.SMART_REMINDER_ENABLED ?? "1").trim() !== "0";
  return {
    enabled,
    schedulerRunning: Boolean(schedulerTimer),
    scanIntervalMinutes: scanMinutes,
    scanInProgress: scanRunning,
    lastScanAt: lastScanAt ? lastScanAt.toISOString() : null,
    lastScanSummary,
    lastWarmDateEat: lastWarmDateEat || null,
    quietHoursEat: "22:00 - 06:00 EAT",
  };
}

export function startSmartReminderScheduler() {
  if (schedulerTimer) return;
  const enabled = String(process.env.SMART_REMINDER_ENABLED ?? "1").trim() !== "0";
  if (!enabled) {
    console.log("[SmartReminder] Disabled via SMART_REMINDER_ENABLED=0.");
    return;
  }

  const scanMinutes = Math.max(5, Math.min(120, Number(process.env.SMART_REMINDER_SCAN_MINUTES) || 15));
  const intervalMs = scanMinutes * 60 * 1000;
  const runOnStartup = String(process.env.AI_STARTUP_RUN ?? "1").trim() !== "0";
  const ignoreQuietOnStartup = String(process.env.AI_STARTUP_IGNORE_QUIET_HOURS ?? "0").trim() === "1";

  if (runOnStartup) {
    // Immediate non-blocking startup compile + first batch (3s after DB connect so Socket.IO finishes wiring)
    const startupTimer = setTimeout(async () => {
      try {
        console.log("[SmartReminder] Startup compile: refreshing missing/expired/fallback AI template pools...");
        const poolResults = await refreshAllTemplatePools({ onlyExpiredOrFallback: true });
        const compiledSummary = poolResults
          .map((r) => `${r.category}:${r.skipped ? `cached(${r.provider})` : `${r.provider}(${r.count})`}`)
          .join(", ");
        console.log(`[SmartReminder] Startup AI pools ready -> ${compiledSummary}`);

        const scanRes = await runSmartDeadlineReminderScan({
          dryRun: false,
          ignoreQuietHours: ignoreQuietOnStartup,
        });
        console.log(
          scanRes.skipped
            ? `[SmartReminder] Startup first batch skipped (${scanRes.reason}).`
            : `[SmartReminder] Startup first batch complete -> scanned ${scanRes.scannedAnnouncements}, dispatched ${scanRes.dispatched}.`,
        );
      } catch (err) {
        console.warn("[SmartReminder] Startup compile/batch warning:", err.message);
      }
    }, 3000);
    if (typeof startupTimer.unref === "function") startupTimer.unref();
  }

  schedulerTimer = setInterval(() => {
    runOffPeakPoolWarmIfNeeded().catch(() => {});
    runSmartDeadlineReminderScan({ dryRun: false }).catch(() => {});
  }, intervalMs);

  if (typeof schedulerTimer.unref === "function") {
    schedulerTimer.unref();
  }

  console.log(
    `[SmartReminder] Scheduler armed — scanning deadlines every ${scanMinutes}m (EAT-aware, startupRun=${runOnStartup ? "ON" : "OFF"}).`,
  );
}
