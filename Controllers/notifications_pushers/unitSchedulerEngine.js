import mongoose from "mongoose";
import {
  Arena,
  JobListing,
  MabsListing,
  Notic,
  NoticPreference,
  NotificationUnit,
  Posts,
  StudyFile,
  TmtPost,
  Topic,
  settings,
  userModel,
} from "../../models/models.js";
import { escapeRegex, normalizeYear } from "../files/fileHelpers.js";
import {
  getUserPushTokens,
  sendBatchPushNotification,
} from "../pushNotificationService.js";
import {
  DEFAULT_BANNER_PRESETS,
  DEFAULT_NOTIFICATION_UNITS,
} from "./unitCampaignDefaults.js";

const EAT_OFFSET_MS = 3 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_TIMER_SLEEP_MS = 6 * 60 * 60 * 1000; // 6h cap prevents 32-bit setTimeout overflow
const CHANNEL_KEYS = ["posts", "messages", "arenas", "nounces", "notics"];

let schedulerTimer = null;
let cycleRunning = false;
let ioRef = null;

export function setUnitSchedulerIo(io) {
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

export function resolveAbsoluteUrl(path = "/notics") {
  const raw = String(path || "/notics").trim();
  if (/^https?:\/\//i.test(raw)) return raw;
  const clean = raw.startsWith("/") && !raw.startsWith("//") ? raw : `/${raw.replace(/^\/+/, "")}`;
  const base = getAppBaseUrl();
  return base ? `${base}${clean}` : clean;
}

export function sanitizeInternalPath(raw, fallback = "/notics") {
  const s = String(raw || "").trim();
  if (s.startsWith("/") && !s.startsWith("//") && s.length <= 240) return s;
  return fallback;
}

export function sanitizeBannerImageUrl(raw, fallback = "/Assets/media/MMUNlogo_production.png") {
  const s = String(raw || "").trim();
  if (!s) return fallback;
  if (s.includes("..") || /^javascript:/i.test(s) || /^data:/i.test(s)) return fallback;
  if (s.startsWith("/") && !s.startsWith("//")) return s.slice(0, 1000);
  if (/^https:\/\/[^\s]+$/i.test(s)) return s.slice(0, 1000);
  return fallback;
}

export function isInsideEatQuietHours(now = new Date()) {
  const eatMs = now.getTime() + EAT_OFFSET_MS;
  const eatDate = new Date(eatMs);
  const eatTotalMins = eatDate.getUTCHours() * 60 + eatDate.getUTCMinutes();
  return eatTotalMins >= 22 * 60 || eatTotalMins < 6 * 60 + 30;
}

export function parseDailyTimeStrings(list) {
  const rawArr = Array.isArray(list)
    ? list
    : typeof list === "string"
      ? list.split(/[\s,;]+/)
      : [];
  const seen = new Set();
  const valid = [];
  for (const item of rawArr) {
    const m = String(item || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) continue;
    const hh = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      continue;
    }
    const normalized = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      valid.push(normalized);
    }
  }
  return valid.sort();
}

export function sanitizeActiveDays(days) {
  const arr = Array.isArray(days) ? days : [0, 1, 2, 3, 4, 5, 6];
  const valid = [...new Set(arr.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  return valid.length ? valid.sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
}

/**
 * Computes the next scheduled Date (UTC timestamp) based on Africa/Nairobi (UTC+3) clock rules.
 * Pure O(1) epoch arithmetic with zero busy polling.
 */
export function computeNextRunAt(unit, fromDate = new Date()) {
  if (!unit || unit.enabled === false) return null;

  const fromMs = fromDate instanceof Date ? fromDate.getTime() : Date.now();
  const activeDays = new Set(sanitizeActiveDays(unit.activeDays));
  const mode = unit.scheduleMode === "interval" ? "interval" : "daily_times";

  if (mode === "daily_times") {
    const times = parseDailyTimeStrings(unit.dailyTimesEat);
    const effectiveTimes = times.length ? times : ["12:00"];
    const eatNow = new Date(fromMs + EAT_OFFSET_MS);
    const eatBaseMidnightUtcMs =
      Date.UTC(eatNow.getUTCFullYear(), eatNow.getUTCMonth(), eatNow.getUTCDate()) - EAT_OFFSET_MS;

    for (let dayOffset = 0; dayOffset <= 8; dayOffset += 1) {
      const dayMidnightUtcMs = eatBaseMidnightUtcMs + dayOffset * DAY_MS;
      const eatDayObj = new Date(dayMidnightUtcMs + EAT_OFFSET_MS);
      const dayOfWeek = eatDayObj.getUTCDay();
      if (!activeDays.has(dayOfWeek)) continue;

      for (const hhmm of effectiveTimes) {
        const [hh, mm] = hhmm.split(":").map(Number);
        const candidateMs = dayMidnightUtcMs + hh * 3600000 + mm * 60000;
        if (candidateMs > fromMs + 1000) {
          return new Date(candidateMs);
        }
      }
    }
    return new Date(fromMs + DAY_MS);
  }

  // Interval mode bounded by activeStartHourEat .. activeEndHourEat & activeDays
  const intervalHours = Math.max(1, Math.min(168, Number(unit.intervalHours) || 6));
  const intervalMs = intervalHours * 3600000;
  const startHr = Math.max(0, Math.min(23, Number(unit.activeStartHourEat ?? 8)));
  const endHr = Math.max(startHr, Math.min(23, Number(unit.activeEndHourEat ?? 21)));

  let candidateMs = fromMs + intervalMs;
  for (let guard = 0; guard < 16; guard += 1) {
    const eatDate = new Date(candidateMs + EAT_OFFSET_MS);
    const dayOfWeek = eatDate.getUTCDay();
    const hour = eatDate.getUTCHours();
    const minute = eatDate.getUTCMinutes();
    const eatDayMidnightUtcMs =
      Date.UTC(eatDate.getUTCFullYear(), eatDate.getUTCMonth(), eatDate.getUTCDate()) - EAT_OFFSET_MS;

    if (!activeDays.has(dayOfWeek)) {
      candidateMs = eatDayMidnightUtcMs + DAY_MS + startHr * 3600000;
      continue;
    }
    if (hour < startHr) {
      candidateMs = eatDayMidnightUtcMs + startHr * 3600000;
      continue;
    }
    if (hour > endHr || (hour === endHr && minute > 0)) {
      candidateMs = eatDayMidnightUtcMs + DAY_MS + startHr * 3600000;
      continue;
    }
    if (candidateMs <= fromMs + 1000) {
      candidateMs = fromMs + intervalMs;
      continue;
    }
    return new Date(candidateMs);
  }
  return new Date(fromMs + intervalMs);
}

/**
 * Picks a non-repeating message variant so consecutive sends never feel like yesterday's alert.
 */
export function pickNonRepeatingVariant(
  variants = [],
  lastVariantIndex = -1,
  recentVariantIndices = [],
  explicitIndex = null,
) {
  const list = Array.isArray(variants) ? variants.filter((v) => v && v.title && v.body) : [];
  if (!list.length) return { index: 0, variant: null, nextRecent: [] };

  if (
    typeof explicitIndex === "number" &&
    Number.isInteger(explicitIndex) &&
    explicitIndex >= 0 &&
    explicitIndex < list.length
  ) {
    const nextRecent = [explicitIndex, ...(recentVariantIndices || []).filter((i) => i !== explicitIndex)].slice(
      0,
      Math.max(1, Math.min(10, list.length - 1)),
    );
    return { index: explicitIndex, variant: list[explicitIndex], nextRecent };
  }

  if (list.length === 1) {
    return { index: 0, variant: list[0], nextRecent: [0] };
  }

  const historyWindow = Math.max(1, Math.min(10, Math.floor(list.length / 2)));
  const blocked = new Set((Array.isArray(recentVariantIndices) ? recentVariantIndices : []).slice(0, historyWindow));
  if (typeof lastVariantIndex === "number" && lastVariantIndex >= 0) {
    blocked.add(lastVariantIndex);
  }

  let pool = [];
  for (let i = 0; i < list.length; i += 1) {
    if (!blocked.has(i)) pool.push(i);
  }
  if (!pool.length) {
    for (let i = 0; i < list.length; i += 1) {
      if (i !== lastVariantIndex) pool.push(i);
    }
  }
  if (!pool.length) pool = [0];

  const chosenIdx = pool[Math.floor(Math.random() * pool.length)];
  const nextRecent = [chosenIdx, ...(Array.isArray(recentVariantIndices) ? recentVariantIndices : []).filter((i) => i !== chosenIdx)].slice(
    0,
    historyWindow,
  );
  return { index: chosenIdx, variant: list[chosenIdx], nextRecent };
}

const YEAR_WORD_PATTERNS = {
  "1": "(?:1(?:st)?|first|one)",
  "2": "(?:2(?:nd)?|second|two)",
  "3": "(?:3(?:rd)?|third|three)",
  "4": "(?:4(?:th)?|fourth|forth|four)",
  "5": "(?:5(?:th)?|fifth|five)",
  "6": "(?:6(?:th)?|sixth|six)",
};

function buildYearMatchClause(yearLabels = []) {
  const regexes = [];
  for (const raw of yearLabels) {
    const clean = String(raw || "").trim();
    if (!clean) continue;
    const norm = normalizeYear(clean);
    if (norm && YEAR_WORD_PATTERNS[norm]) {
      regexes.push(new RegExp(`^(?:year\\s*|yr\\s*)?${YEAR_WORD_PATTERNS[norm]}(?:\\s*year)?$`, "i"));
    } else {
      regexes.push(new RegExp(`^${escapeRegex(clean)}$`, "i"));
    }
  }
  if (!regexes.length) return null;
  return regexes.length === 1 ? regexes[0] : { $in: regexes };
}

export function cleanStringArray(arr, maxLen = 100, maxItems = 40) {
  const list = Array.isArray(arr)
    ? arr
    : typeof arr === "string"
      ? arr.split(/[\n,;]+/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = String(item || "").replace(/\s+/g, " ").trim().slice(0, maxLen);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(clean);
      if (out.length >= maxItems) break;
    }
  }
  return out;
}

export function sanitizeTargetAudience(raw = {}) {
  const obj = raw && typeof raw === "object" ? raw : {};
  const inactiveNum = Number(obj.inactiveHoursMin);
  return {
    roles: cleanStringArray(obj.roles, 40, 20),
    years: cleanStringArray(obj.years, 40, 20),
    courses: cleanStringArray(obj.courses, 120, 40),
    institutions: cleanStringArray(obj.institutions, 140, 30),
    genders: cleanStringArray(obj.genders, 30, 10),
    usernames: cleanStringArray(obj.usernames, 64, 100),
    inactiveHoursMin: Number.isFinite(inactiveNum) ? Math.max(0, Math.min(720, Math.floor(inactiveNum))) : 0,
  };
}

/**
 * Builds a lean, injection-safe MongoDB filter for userModel targeting any combination of
 * Role, Year, Course, Institution, Gender, Usernames, inactivity, and active push tokens.
 */
export function buildCohortUserQuery(
  targetAudience = {},
  {
    requirePushToken = true,
    excludeUsernames = [],
    cooldownMs = 0,
    skipActiveMinutes = 0,
    now = new Date(),
  } = {},
) {
  const audience = sanitizeTargetAudience(targetAudience);
  const andClauses = [{ deleted: { $ne: true } }];

  if (requirePushToken) {
    andClauses.push({
      $or: [
        { fcmToken: { $type: "string", $ne: "" } },
        { "webFcmTokens.0": { $exists: true } },
      ],
    });
  }

  if (audience.roles.length) {
    andClauses.push({
      Role: { $in: audience.roles.map((r) => new RegExp(`^${escapeRegex(r)}$`, "i")) },
    });
  }

  if (audience.years.length) {
    const yearClause = buildYearMatchClause(audience.years);
    if (yearClause) andClauses.push({ year: yearClause });
  }

  if (audience.courses.length) {
    andClauses.push({
      $or: audience.courses.map((c) => ({ course: new RegExp(escapeRegex(c), "i") })),
    });
  }

  if (audience.institutions.length) {
    andClauses.push({
      $or: audience.institutions.map((inst) => ({ Institution: new RegExp(escapeRegex(inst), "i") })),
    });
  }

  if (audience.genders.length) {
    andClauses.push({
      gender: { $in: audience.genders.map((g) => new RegExp(`^${escapeRegex(g)}$`, "i")) },
    });
  }

  if (audience.usernames.length) {
    andClauses.push({
      username: { $in: audience.usernames.map((u) => new RegExp(`^${escapeRegex(u)}$`, "i")) },
    });
  }

  const cleanExcludes = cleanStringArray(excludeUsernames, 64, 500);
  if (cleanExcludes.length) {
    andClauses.push({ username: { $nin: cleanExcludes } });
  }

  const minInactiveMins = Math.max(
    Number(skipActiveMinutes || 0),
    Number(audience.inactiveHoursMin || 0) * 60,
  );
  if (minInactiveMins > 0) {
    const activeCutoff = new Date(now.getTime() - minInactiveMins * 60 * 1000);
    andClauses.push({
      $or: [{ lastSeen: null }, { lastSeen: { $lte: activeCutoff } }],
    });
  }

  if (cooldownMs > 0) {
    const cooldownCutoff = new Date(now.getTime() - cooldownMs);
    andClauses.push({
      $or: [
        { lastMarketingPushAt: null },
        { lastMarketingPushAt: { $lte: cooldownCutoff } },
      ],
    });
  }

  return andClauses.length === 1 ? andClauses[0] : { $and: andClauses };
}

export async function estimateCohortReach(targetAudience = {}) {
  if (!isDbReady()) return { matchedUsers: 0, pushDevicesUsers: 0 };
  const [matchedUsers, pushDevicesUsers] = await Promise.all([
    userModel.countDocuments(buildCohortUserQuery(targetAudience, { requirePushToken: false })),
    userModel.countDocuments(buildCohortUserQuery(targetAudience, { requirePushToken: true })),
  ]);
  return { matchedUsers, pushDevicesUsers };
}

function renderTemplateText(template, vars = {}) {
  return String(template || "")
    .replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) => {
      const val = vars[key];
      return typeof val === "string" && val.trim() ? val.trim() : "";
    })
    .replace(/\s+/g, " ")
    .replace(/\s+([,!?.;:])/g, "$1")
    .trim();
}

async function resolveDynamicUnitContext(unit) {
  const ctx = {
    excludeUsernames: [],
    extraImages: [],
    redirectUrl: unit.redirectUrl || "/notics",
    contextVars: {
      firstName: "comrade",
      username: "comrade",
      course: unit.targetAudience?.courses?.[0] || "your course",
      year: unit.targetAudience?.years?.[0] || "your year",
      institution: unit.targetAudience?.institutions?.[0] || "MMUN",
    },
    noticDetail: null,
  };

  try {
    if (unit.contextType === "tmt_dinner") {
      const startOfDay = new Date(Date.now() - 16 * 60 * 60 * 1000);
      const activeDinnerOwners = await TmtPost.distinct("owner", {
        destination: "Dinner",
        cancelled: { $ne: true },
        createdAt: { $gte: startOfDay },
      });
      ctx.excludeUsernames = activeDinnerOwners.filter(Boolean);
      ctx.noticDetail = {
        title: unit.name || "1-Click Evening Dinner TMT",
        meta: "Scheduled Campus Check-in",
        notes: "Tap 1-Click Dinner Post to publish a Dinner TMT 30 minutes from now.",
      };
    } else if (unit.contextType === "tmt_sit") {
      const activeSitOwners = await TmtPost.distinct("owner", {
        mode: "sit",
        cancelled: { $ne: true },
        meetupAt: { $gt: new Date() },
      });
      ctx.excludeUsernames = activeSitOwners.filter(Boolean);
      ctx.noticDetail = {
        title: unit.name || "MMUN SIT · Find Campus Company",
        meta: "Privacy-first · Exact seat shared only after you accept",
        notes: "Share your general building first and reveal exact spot details only when you accept.",
      };
    } else if (unit.contextType === "arena_spotlight") {
      const now = new Date();
      const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
      const arena = await Arena.findOne(
        { status: { $ne: "cancelled" }, date: { $gte: now, $lte: in48h } },
        { _id: 1, title: 1, venue: 1, date: 1, images: 1, image: 1, host: 1, attendees: 1 },
      )
        .sort({ date: 1 })
        .lean();
      if (arena) {
        ctx.contextVars.arenaTitle = arena.title || "";
        ctx.contextVars.arenaVenue = arena.venue || "";
        const arenaImg =
          Array.isArray(arena.images) && arena.images.length
            ? arena.images[0]
            : arena.image || "";
        if (arenaImg) ctx.extraImages.push(arenaImg);
        ctx.excludeUsernames = [arena.host, ...(arena.attendees || [])].filter(Boolean);
      }
    } else if (unit.contextType === "posts_or_reels") {
      const recentPost = await Posts.findOne(
        { date: { $gte: new Date(Date.now() - 48 * 60 * 60 * 1000) } },
        { fromName: 1, mediaLinks: 1, mediaTypes: 1 },
      )
        .sort({ likes: -1, date: -1 })
        .lean();
      if (recentPost?.fromName) {
        ctx.contextVars.author = recentPost.fromName;
      }
    } else if (unit.contextType === "study_files") {
      const topFile = await StudyFile.findOne(
        { visibility: "public" },
        { title: 1, unitCode: 1 },
      )
        .sort({ createdAt: -1 })
        .lean();
      if (topFile?.title) {
        ctx.contextVars.fileTitle = topFile.title;
      }
    } else if (unit.contextType === "jobs_mabs") {
      const openJob = await JobListing.findOne({ closed: { $ne: true } }, { title: 1, company: 1 })
        .sort({ createdAt: -1 })
        .lean();
      if (openJob?.title) {
        ctx.contextVars.jobTitle = openJob.title;
      } else {
        const openMabs = await MabsListing.findOne({ closed: { $ne: true } }, { title: 1 })
          .sort({ createdAt: -1 })
          .lean();
        if (openMabs?.title) ctx.contextVars.jobTitle = openMabs.title;
      }
    } else if (unit.contextType === "topics_prompt") {
      const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recentAuthors = await Topic.distinct("authorUsername", {
        status: "published",
        publishedAt: { $gte: recentCutoff },
      }).catch(() => []);
      ctx.excludeUsernames = recentAuthors.filter(Boolean);
      ctx.noticDetail = {
        title: unit.name || "MMUN Topics · Share Your Story",
        meta: "Magazine-style campus stories with section discussions",
        notes: "Write a Topic with headings, photos, and numbered sections readers can like and discuss.",
      };
    }
  } catch (err) {
    console.warn("[UnitScheduler] Context resolution warning:", err.message);
  }

  return ctx;
}

/**
 * Seeds the 8 default notification units ONCE cleanly using criticalSettings.notificationUnitsSeededAt,
 * so any unit deleted later by an admin never returns on server restarts.
 */
export async function ensureDefaultNotificationUnits() {
  if (!isDbReady()) return { seeded: false, reason: "db-offline" };

  try {
    const [existingCount, settingsDoc] = await Promise.all([
      NotificationUnit.countDocuments({}),
      settings.findOne({}, { notificationUnitsSeededAt: 1, topicsUnitSeededAt: 1 }).lean(),
    ]);

    if (existingCount > 0) {
      if (!settingsDoc?.notificationUnitsSeededAt) {
        await settings.updateOne({}, { $set: { notificationUnitsSeededAt: new Date() } }, { upsert: true });
      }
      // One-time safe top-up for the newly introduced Topics notification unit
      if (!settingsDoc?.topicsUnitSeededAt) {
        const topicsDef = DEFAULT_NOTIFICATION_UNITS.find((d) => d.slug === "topics-campus-stories");
        if (topicsDef) {
          const exists = await NotificationUnit.exists({ slug: topicsDef.slug });
          if (!exists) {
            await NotificationUnit.create({
              ...topicsDef,
              nextRunAt: computeNextRunAt(topicsDef, new Date()),
            }).catch(() => {});
            console.log("[UnitScheduler] Added missing default unit: topics-campus-stories");
          }
        }
        await settings.updateOne({}, { $set: { topicsUnitSeededAt: new Date() } }, { upsert: true });
      }
      // Ensure every enabled unit has a valid nextRunAt computed
      const missingNext = await NotificationUnit.find({ enabled: true, nextRunAt: null }).lean();
      for (const u of missingNext) {
        const nextRunAt = computeNextRunAt(u, new Date());
        if (nextRunAt) {
          await NotificationUnit.updateOne({ _id: u._id }, { $set: { nextRunAt } });
        }
      }
      return { seeded: false, existingCount };
    }

    if (settingsDoc?.notificationUnitsSeededAt) {
      // Admin intentionally deleted all units; respect deletion!
      return { seeded: false, existingCount: 0, respectsAdminDeletion: true };
    }

    const now = new Date();
    const docs = DEFAULT_NOTIFICATION_UNITS.map((def) => ({
      ...def,
      nextRunAt: computeNextRunAt(def, now),
    }));

    await NotificationUnit.insertMany(docs, { ordered: false }).catch((err) => {
      if (err?.code !== 11000) throw err;
    });

    await settings.updateOne(
      {},
      {
        $set: { notificationUnitsSeededAt: now },
        $setOnInsert: { totalOnline: 0, appState: true },
      },
      { upsert: true },
    );

    console.log(`[UnitScheduler] Seeded ${docs.length} dynamic notification unit profiles (20 variations each).`);
    return { seeded: true, count: docs.length };
  } catch (err) {
    console.warn("[UnitScheduler] Seed warning:", err.message);
    return { seeded: false, error: err.message };
  }
}

/**
 * Executes a single NotificationUnit dispatch against its targeted user cohort,
 * rotating through its 20+ non-repeating variants and streaming FCM + Notics cleanly.
 */
export async function dispatchNotificationUnit(
  unitInput,
  {
    ignoreQuietHours = false,
    variantIndex = null,
    testUsername = "",
    respectUserCooldown = true,
  } = {},
) {
  if (!isDbReady()) {
    return { skipped: true, reason: "db-offline", created: 0, totalEligible: 0, totalSent: 0, staleCount: 0 };
  }

  const unit =
    typeof unitInput === "string" || unitInput instanceof mongoose.Types.ObjectId
      ? await NotificationUnit.findById(unitInput).lean()
      : unitInput;

  if (!unit) {
    return { skipped: true, reason: "unit-not-found", created: 0, totalEligible: 0, totalSent: 0, staleCount: 0 };
  }

  const now = new Date();
  if (!ignoreQuietHours && !unit.bypassQuietHours && isInsideEatQuietHours(now)) {
    return {
      skipped: true,
      reason: "quiet-hours",
      unitSlug: unit.slug,
      created: 0,
      totalEligible: 0,
      totalSent: 0,
      staleCount: 0,
    };
  }

  const { index: chosenIdx, variant, nextRecent } = pickNonRepeatingVariant(
    unit.variants,
    unit.lastVariantIndex,
    unit.recentVariantIndices,
    variantIndex,
  );
  if (!variant) {
    return { skipped: true, reason: "no-variants", unitSlug: unit.slug, created: 0, totalEligible: 0, totalSent: 0, staleCount: 0 };
  }

  const ctx = await resolveDynamicUnitContext(unit);
  const bannerImg = sanitizeBannerImageUrl(
    variant.bannerImage || unit.bannerImage,
    "/Assets/media/MMUNlogo_production.png",
  );
  const pushImages = [...new Set([bannerImg, ...ctx.extraImages].filter(Boolean))];
  const safePath = sanitizeInternalPath(ctx.redirectUrl || unit.redirectUrl, "/notics");
  const absTargetUrl = resolveAbsoluteUrl(safePath);

  const isSingleTest = Boolean(testUsername && String(testUsername).trim());
  // Cap cross-unit cooldown using AI_GLOBAL_PUSH_COOLDOWN_HOURS (default 1h) so noon pushes
  // never starve evening Dinner TMT / SIT / Study Files / Topics campaigns.
  const rawGlobalCap = Number(process.env.AI_GLOBAL_PUSH_COOLDOWN_HOURS);
  const globalCapHours = Number.isFinite(rawGlobalCap) && rawGlobalCap >= 0 ? rawGlobalCap : 1;
  const effectiveCooldownHours = Math.min(Math.max(0, Number(unit.cooldownHours || 0)), globalCapHours);
  const cooldownMs =
    isSingleTest || !respectUserCooldown ? 0 : effectiveCooldownHours * 3600000;
  const skipActiveMinutes = isSingleTest ? 0 : Math.max(0, Number(unit.skipActiveMinutes || 0));

  const targetAudience = isSingleTest
    ? { usernames: [String(testUsername).trim()] }
    : unit.targetAudience || {};

  const requirePushOnly = !unit.alsoSaveInAppNotic && !isSingleTest;
  const userQuery = buildCohortUserQuery(targetAudience, {
    requirePushToken: requirePushOnly,
    excludeUsernames: isSingleTest ? [] : ctx.excludeUsernames,
    cooldownMs,
    skipActiveMinutes,
    now,
  });

  const needsUserTemplate = /\{(username|firstName|course|year|institution)\}/i.test(
    `${variant.title} ${variant.body}`,
  );
  const fallbackVars = { ...ctx.contextVars };
  const globalTitle = renderTemplateText(variant.title, fallbackVars);
  const globalBody = renderTemplateText(variant.body, fallbackVars);

  const cursor = userModel
    .find(userQuery, {
      _id: 0,
      username: 1,
      fcmToken: 1,
      webFcmTokens: 1,
      course: 1,
      year: 1,
      Institution: 1,
    })
    .lean()
    .cursor({ batchSize: 250 });

  const noticChannel = CHANNEL_KEYS.includes(unit.noticChannel) ? unit.noticChannel : "notics";
  const noticGroup = unit.noticGroup === "social" ? "social" : "activity";
  const quietNow = isInsideEatQuietHours(now);

  let totalMatched = 0;
  let totalCreated = 0;
  let totalEligible = 0;
  let totalSent = 0;
  let totalFailed = 0;
  let totalStale = 0;
  let lastPushError = "";
  let batchUsers = [];

  const flushUsersBatch = async (usersBatch) => {
    if (!usersBatch.length) return;
    const usernames = usersBatch.map((u) => u.username).filter(Boolean);
    const prefsDocs = usernames.length
      ? await NoticPreference.find({ username: { $in: usernames } }).lean()
      : [];
    const prefMap = new Map(prefsDocs.map((p) => [p.username, p]));

    // 1. Optional In-App Notics insertion + Socket.IO emit
    if (unit.alsoSaveInAppNotic && usernames.length) {
      const noticDocs = [];
      for (const u of usersBatch) {
        if (!u.username) continue;
        const pref = prefMap.get(u.username);
        const appPrefEntry = Array.isArray(pref?.preferences)
          ? pref.preferences.find((e) => e?.key === noticChannel)
          : null;
        if (appPrefEntry && appPrefEntry.appEnabled === false) continue;

        const userVars = {
          ...fallbackVars,
          username: u.username,
          firstName: u.username.split(/[._\s-]+/)[0] || u.username,
          course: u.course || fallbackVars.course,
          year: u.year || fallbackVars.year,
          institution: u.Institution || fallbackVars.institution,
        };
        const titleTxt = renderTemplateText(variant.title, userVars);
        const bodyTxt = renderTemplateText(variant.body, userVars);

        noticDocs.push({
          username: u.username,
          description: titleTxt,
          recipientUsername: u.username,
          group: noticGroup,
          channel: noticChannel,
          catchyTag: unit.catchyTag || "UPDATE:",
          kindLabel: unit.kindLabel || unit.name || "Campus Update",
          kindMod: noticChannel === "arenas" || unit.unitKey === "tmt" || unit.unitKey === "sit" ? "is-arena" : "",
          actor: "MMUN",
          actorAvatar: bannerImg || "/Assets/media/MMUNlogo_production.png",
          headline: titleTxt,
          body: bodyTxt,
          mediaImage: bannerImg || "",
          targetType: unit.unitKey === "tmt" || unit.unitKey === "sit" ? "tmt" : unit.unitKey === "arenas" ? "arena" : "notics",
          targetId: "",
          targetUrl: safePath,
          unread: true,
          detail: ctx.noticDetail,
          buttons: unit.ctaLabel
            ? [{ action: unit.unitKey === "tmt" || unit.unitKey === "sit" ? "open-tmt" : "visit", label: unit.ctaLabel, style: "is-primary" }]
            : [],
        });
      }

      if (noticDocs.length) {
        const inserted = await Notic.insertMany(noticDocs, { ordered: false }).catch((err) => {
          console.warn("[UnitScheduler] Notic insertMany warning:", err.message);
          return [];
        });
        totalCreated += inserted.length;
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
              createdAt: doc.createdAt ? new Date(doc.createdAt).getTime() : Date.now(),
              avatar: doc.actorAvatar,
              mediaImage: doc.mediaImage,
              targetType: doc.targetType,
              targetId: doc.targetId,
              targetUrl: doc.targetUrl,
              unread: true,
              buttons: doc.buttons || [],
              detail: doc.detail || null,
            });
          }
        }
      }
    }

    // 2. Push token batching
    // Group personalized payloads if small batch (< 40 personalized templates), else stream unified multicast
    const usePerUserPersonalization = needsUserTemplate && usersBatch.length <= 40;

    if (usePerUserPersonalization) {
      const deliveredAll = [];
      for (const u of usersBatch) {
        const tokens = getUserPushTokens(u);
        if (!tokens.length) continue;
        const pref = prefMap.get(u.username);
        if (pref) {
          if (pref.master === false || pref.style === "in-app-only") continue;
          if (pref[noticChannel] === false) continue;
          if (pref.quiet && quietNow && !unit.isHeadsUp) continue;
        }
        const userVars = {
          ...fallbackVars,
          username: u.username,
          firstName: u.username.split(/[._\s-]+/)[0] || u.username,
          course: u.course || fallbackVars.course,
          year: u.year || fallbackVars.year,
          institution: u.Institution || fallbackVars.institution,
        };
        const uTitle = pref?.preview === false ? "MMUN Alert" : renderTemplateText(variant.title, userVars);
        const uBody =
          pref?.preview === false
            ? "You have a new update waiting inside MMUN Notics."
            : renderTemplateText(variant.body, userVars);

        const res = await sendBatchPushNotification({
          type: "msg",
          tokens,
          title: uTitle,
          message: uBody,
          redirectUrl: absTargetUrl,
          isHeadsUp: Boolean(unit.isHeadsUp),
          images: pref?.preview === false ? [] : pushImages,
        });
        totalEligible += res.totalTokens;
        totalSent += res.sentCount;
        totalFailed += res.failureCount;
        totalStale += res.staleCount;
        if (!lastPushError && res.error) lastPushError = res.error;
        if (res.deliveredTokens?.length) deliveredAll.push(...res.deliveredTokens);
      }
      if (deliveredAll.length && !isSingleTest) {
        await userModel
          .updateMany(
            {
              $or: [
                { fcmToken: { $in: deliveredAll } },
                { webFcmTokens: { $in: deliveredAll } },
              ],
            },
            { $set: { lastMarketingPushAt: now } },
          )
          .catch(() => {});
      }
      return;
    }

    const fullTokens = [];
    const redactedTokens = [];
    for (const u of usersBatch) {
      const tokens = getUserPushTokens(u);
      if (!tokens.length) continue;
      const pref = prefMap.get(u.username);
      if (pref) {
        if (pref.master === false || pref.style === "in-app-only") continue;
        if (pref[noticChannel] === false) continue;
        if (pref.quiet && quietNow && !unit.isHeadsUp) continue;
      }
      if (pref?.preview === false) redactedTokens.push(...tokens);
      else fullTokens.push(...tokens);
    }

    const deliveredTokens = [];
    if (fullTokens.length) {
      const res = await sendBatchPushNotification({
        type: "msg",
        tokens: fullTokens,
        title: globalTitle,
        message: globalBody,
        redirectUrl: absTargetUrl,
        isHeadsUp: Boolean(unit.isHeadsUp),
        images: pushImages,
      });
      totalEligible += res.totalTokens;
      totalSent += res.sentCount;
      totalFailed += res.failureCount;
      totalStale += res.staleCount;
      if (!lastPushError && res.error) lastPushError = res.error;
      if (res.deliveredTokens?.length) deliveredTokens.push(...res.deliveredTokens);
    }

    if (redactedTokens.length) {
      const res = await sendBatchPushNotification({
        type: "msg",
        tokens: redactedTokens,
        title: "MMUN Alert",
        message: "You have a new update waiting inside MMUN Notics.",
        redirectUrl: absTargetUrl,
        isHeadsUp: false,
        images: [],
      });
      totalEligible += res.totalTokens;
      totalSent += res.sentCount;
      totalFailed += res.failureCount;
      totalStale += res.staleCount;
      if (!lastPushError && res.error) lastPushError = res.error;
      if (res.deliveredTokens?.length) deliveredTokens.push(...res.deliveredTokens);
    }

    if (deliveredTokens.length && !isSingleTest) {
      await userModel
        .updateMany(
          {
            $or: [
              { fcmToken: { $in: deliveredTokens } },
              { webFcmTokens: { $in: deliveredTokens } },
            ],
          },
          { $set: { lastMarketingPushAt: now } },
        )
        .catch(() => {});
    }
  };

  for await (const doc of cursor) {
    totalMatched += 1;
    batchUsers.push(doc);
    if (batchUsers.length >= 250) {
      await flushUsersBatch(batchUsers);
      batchUsers = [];
    }
  }
  if (batchUsers.length) {
    await flushUsersBatch(batchUsers);
  }

  let pushReason = "";
  if (totalSent === 0 && lastPushError) {
    pushReason = `Push failed: ${lastPushError}${totalStale > 0 ? ` (${totalStale} stale pruned)` : ""}`;
  } else if (totalSent === 0 && totalEligible === 0 && totalMatched > 0) {
    pushReason = "No matched users have active push tokens enabled for this channel.";
  } else if (totalFailed > 0 && lastPushError) {
    pushReason = `${totalFailed} failed: ${lastPushError}`;
  }

  if (!isSingleTest && unit._id) {
    const nextRunAt = computeNextRunAt(unit, now);
    const statusLabel = `${totalSent}/${totalEligible} push · ${totalCreated} in-app (variant #${chosenIdx + 1})${pushReason ? ` · ${pushReason}` : ""}`;
    await NotificationUnit.updateOne(
      { _id: unit._id },
      {
        $set: {
          lastVariantIndex: chosenIdx,
          recentVariantIndices: nextRecent,
          lastVariantTitle: globalTitle.slice(0, 140),
          lastRunAt: now,
          lastRunStatus: statusLabel.slice(0, 160),
          ...(nextRunAt ? { nextRunAt } : {}),
        },
        $inc: {
          totalRuns: 1,
          totalPushed: totalSent,
        },
      },
    ).catch((err) => console.warn("[UnitScheduler] Unit metadata update warning:", err.message));
  }

  return {
    skipped: false,
    unitId: unit._id ? String(unit._id) : "",
    unitSlug: unit.slug,
    unitName: unit.name,
    variantIndex: chosenIdx,
    variantTitle: globalTitle,
    totalMatched,
    created: totalCreated,
    totalEligible,
    totalSent,
    totalFailed,
    staleCount: totalStale,
    pushError: lastPushError,
    pushReason,
  };
}

/**
 * Queries ONLY due enabled units (`nextRunAt <= now`) via indexed lookup and dispatches each one cleanly.
 */
export async function runDueNotificationUnits({ ignoreQuietHours = false } = {}) {
  if (cycleRunning || !isDbReady()) {
    return { skipped: true, ran: 0, results: [] };
  }
  cycleRunning = true;
  try {
    const now = new Date();
    const dueUnits = await NotificationUnit.find({
      enabled: true,
      nextRunAt: { $lte: now },
    })
      .sort({ nextRunAt: 1 })
      .limit(20)
      .lean();

    const results = [];
    for (const candidate of dueUnits) {
      const nextAfterThis = computeNextRunAt(candidate, now);
      // Atomically claim slot so concurrent ticks or restarts never double-fire the same unit
      const claimed = await NotificationUnit.findOneAndUpdate(
        {
          _id: candidate._id,
          enabled: true,
          nextRunAt: { $lte: now },
        },
        {
          $set: { nextRunAt: nextAfterThis || new Date(now.getTime() + DAY_MS) },
        },
        { new: false },
      ).lean();

      if (!claimed) continue;

      const stats = await dispatchNotificationUnit(claimed, { ignoreQuietHours });
      results.push(stats);
      console.log(
        `[UnitScheduler] "${claimed.name}" -> ${stats.skipped ? `skipped (${stats.reason})` : `${stats.totalSent}/${stats.totalEligible} push, ${stats.created} notics`}`,
      );
    }

    return { skipped: false, ran: results.length, results };
  } catch (err) {
    console.error("[UnitScheduler] runDueNotificationUnits error:", err.message);
    return { skipped: false, error: err.message, ran: 0, results: [] };
  } finally {
    cycleRunning = false;
    rescheduleNotificationUnitsTimer();
  }
}

/**
 * Adaptive single-timer scheduler: sleeps in RAM with 0% CPU and 0 DB queries
 * until the earliest enabled unit's `nextRunAt` arrives (capped to 6h max sleep).
 */
export async function rescheduleNotificationUnitsTimer() {
  if (schedulerTimer) {
    clearTimeout(schedulerTimer);
    schedulerTimer = null;
  }
  if (!isDbReady()) return null;

  try {
    const nextUnit = await NotificationUnit.findOne(
      { enabled: true, nextRunAt: { $ne: null } },
      { name: 1, nextRunAt: 1 },
    )
      .sort({ nextRunAt: 1 })
      .lean();

    if (!nextUnit?.nextRunAt) {
      return null;
    }

    const msUntil = new Date(nextUnit.nextRunAt).getTime() - Date.now();
    const delayMs = msUntil <= 0 ? 1500 : Math.min(msUntil, MAX_TIMER_SLEEP_MS);

    schedulerTimer = setTimeout(() => {
      schedulerTimer = null;
      runDueNotificationUnits();
    }, delayMs);

    if (typeof schedulerTimer.unref === "function") {
      schedulerTimer.unref();
    }

    return nextUnit.nextRunAt;
  } catch (err) {
    console.warn("[UnitScheduler] Timer schedule warning:", err.message);
    return null;
  }
}

export async function startAdaptiveNotificationScheduler() {
  await ensureDefaultNotificationUnits();
  const nextAt = await rescheduleNotificationUnitsTimer();
  const sendStartupUnits = String(process.env.AI_STARTUP_SEND_UNITS ?? "1").trim() !== "0";
  const ignoreQuietOnStartup = String(process.env.AI_STARTUP_IGNORE_QUIET_HOURS ?? "0").trim() === "1";

  console.log(
    nextAt
      ? `[UnitScheduler] Adaptive low-CPU scheduler armed — next wake at ${new Date(nextAt).toISOString()} (startupSend=${sendStartupUnits ? "ON" : "OFF"})`
      : "[UnitScheduler] Adaptive low-CPU scheduler ready (no enabled units yet).",
  );

  if (sendStartupUnits && isDbReady()) {
    const bootTimer = setTimeout(async () => {
      try {
        // First run any already-due units
        const dueRes = await runDueNotificationUnits({ ignoreQuietHours: ignoreQuietOnStartup });
        if (dueRes.ran > 0) {
          console.log(`[UnitScheduler] Startup due batch dispatched ${dueRes.ran} unit(s).`);
          return;
        }
        // If nothing was due yet, check for any enabled unit that has never run once and send its first batch
        const neverRunUnit = await NotificationUnit.findOne({ enabled: true, lastRunAt: null })
          .sort({ nextRunAt: 1 })
          .lean();
        if (neverRunUnit) {
          const stats = await dispatchNotificationUnit(neverRunUnit, {
            ignoreQuietHours: ignoreQuietOnStartup,
          });
          console.log(
            `[UnitScheduler] Startup first batch "${neverRunUnit.name}" -> ${stats.skipped ? `skipped (${stats.reason})` : `${stats.totalSent}/${stats.totalEligible} push, ${stats.created} notics`}`,
          );
          rescheduleNotificationUnitsTimer();
        } else {
          console.log("[UnitScheduler] Startup check complete — no overdue or never-run units right now.");
        }
      } catch (err) {
        console.warn("[UnitScheduler] Startup batch warning:", err.message);
      }
    }, 5000);
    if (typeof bootTimer.unref === "function") bootTimer.unref();
  }
}

export { DEFAULT_BANNER_PRESETS };
