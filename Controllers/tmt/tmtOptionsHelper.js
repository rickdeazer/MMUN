import mongoose from "mongoose";
import { TmtQuickOption, userModel } from "../../models/models.js";
import { sanitizeText } from "../../middlewares/validations.js";
import { normalizeYear } from "../files/fileHelpers.js";

export const MAX_MEETUP_AHEAD_HOURS = 36;
export const MAX_MEETUP_AHEAD_MS = MAX_MEETUP_AHEAD_HOURS * 60 * 60 * 1000;
export const MAX_ACTIVE_POST_AGE_MS = 36 * 60 * 60 * 1000;

export const DEFAULT_TMT_QUICK_OPTIONS = [
  { label: "Dinner", modeGroup: "walk", sortOrder: 10, active: true, isDefault: true, targetAudience: {} },
  { label: "Lunch", modeGroup: "walk", sortOrder: 20, active: true, isDefault: true, targetAudience: {} },
  { label: "Breakfast", modeGroup: "walk", sortOrder: 30, active: true, isDefault: true, targetAudience: {} },
  { label: "Mabs", modeGroup: "walk", sortOrder: 40, active: true, isDefault: true, targetAudience: {} },
  { label: "Class", modeGroup: "walk", sortOrder: 50, active: true, isDefault: true, targetAudience: {} },
  { label: "CAT", modeGroup: "walk", sortOrder: 60, active: true, isDefault: true, targetAudience: {} },
  { label: "EXAM", modeGroup: "walk", sortOrder: 70, active: true, isDefault: true, targetAudience: {} },
  { label: "Library", modeGroup: "sit", sortOrder: 80, active: true, isDefault: true, targetAudience: {} },
  { label: "Student Centre", modeGroup: "sit", sortOrder: 90, active: true, isDefault: true, targetAudience: {} },
  { label: "Cafeteria", modeGroup: "sit", sortOrder: 100, active: true, isDefault: true, targetAudience: {} },
  { label: "Lecture Hall", modeGroup: "sit", sortOrder: 110, active: true, isDefault: true, targetAudience: {} },
  { label: "Gazebo", modeGroup: "sit", sortOrder: 120, active: true, isDefault: true, targetAudience: {} },
  { label: "Lab", modeGroup: "sit", sortOrder: 130, active: true, isDefault: true, targetAudience: {} },
  { label: "Hostel", modeGroup: "sit", sortOrder: 140, active: true, isDefault: true, targetAudience: {} },
];

const VALID_MODE_GROUPS = new Set(["walk", "tmt", "tyt", "sit", "both"]);

let seedCheckedOnce = false;

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

export function cleanStringList(input, maxLen = 80, maxItems = 30) {
  const rawArr = Array.isArray(input)
    ? input
    : typeof input === "string"
      ? input.split(/[\n,;]+/)
      : [];
  const seen = new Set();
  const out = [];
  for (const item of rawArr) {
    const clean = sanitizeText(String(item || "").replace(/\s+/g, " ").trim(), maxLen);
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

export function sanitizeOptionAudience(raw = {}) {
  const obj = raw && typeof raw === "object" ? raw : {};
  return {
    roles: cleanStringList(obj.roles, 40, 20),
    years: cleanStringList(obj.years, 40, 20),
    courses: cleanStringList(obj.courses, 120, 40),
    institutions: cleanStringList(obj.institutions, 140, 30),
    genders: cleanStringList(obj.genders, 30, 10),
  };
}

export function hasAudienceRestriction(audience = {}) {
  const a = sanitizeOptionAudience(audience);
  return Boolean(
    a.roles.length ||
      a.years.length ||
      a.courses.length ||
      a.institutions.length ||
      a.genders.length,
  );
}

/**
 * Pure audience matcher used for personalizing TMT/TYT/SIT quick options.
 * If an option has no audience restrictions, it matches every user.
 */
export function matchesTargetAudience(userDoc = {}, targetAudience = {}) {
  const audience = sanitizeOptionAudience(targetAudience);
  if (!hasAudienceRestriction(audience)) return true;

  const userRole = String(userDoc?.Role || userDoc?.role || "").trim().toLowerCase();
  const userYearRaw = String(userDoc?.year || "").trim();
  const userYearNorm = normalizeYear(userYearRaw);
  const userCourse = String(userDoc?.course || "").trim().toLowerCase();
  const userInst = String(userDoc?.Institution || userDoc?.institution || "").trim().toLowerCase();
  const userGender = String(userDoc?.gender || "").trim().toLowerCase();

  if (audience.roles.length) {
    if (!userRole || !audience.roles.some((r) => r.toLowerCase() === userRole)) {
      return false;
    }
  }

  if (audience.years.length) {
    const yearMatch = audience.years.some((target) => {
      const targetNorm = normalizeYear(target);
      if (targetNorm && userYearNorm) return targetNorm === userYearNorm;
      return userYearRaw && userYearRaw.toLowerCase() === target.toLowerCase();
    });
    if (!yearMatch) return false;
  }

  if (audience.courses.length) {
    if (!userCourse || !audience.courses.some((c) => userCourse.includes(c.toLowerCase()))) {
      return false;
    }
  }

  if (audience.institutions.length) {
    if (!userInst || !audience.institutions.some((inst) => userInst.includes(inst.toLowerCase()))) {
      return false;
    }
  }

  if (audience.genders.length) {
    if (!userGender || !audience.genders.some((g) => g.toLowerCase() === userGender)) {
      return false;
    }
  }

  return true;
}

export function sanitizeQuickOptionPayload(body = {}) {
  const label = sanitizeText(String(body.label || "").replace(/\s+/g, " ").trim(), 50);
  const rawGroup = String(body.modeGroup || "walk").trim().toLowerCase();
  const modeGroup = VALID_MODE_GROUPS.has(rawGroup) ? rawGroup : "walk";
  const sortNum = Number(body.sortOrder);
  const sortOrder = Number.isFinite(sortNum) ? Math.max(-999, Math.min(9999, Math.round(sortNum))) : 0;
  const active = body.active !== undefined ? Boolean(body.active) : true;
  const targetAudience = sanitizeOptionAudience(body.targetAudience || {});
  const isDefault = !hasAudienceRestriction(targetAudience);
  return { label, modeGroup, sortOrder, active, isDefault, targetAudience };
}

export function formatQuickOptionDoc(doc) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const targetAudience = sanitizeOptionAudience(obj.targetAudience || {});
  return {
    id: String(obj._id || obj.id || ""),
    label: String(obj.label || "").trim(),
    modeGroup: VALID_MODE_GROUPS.has(String(obj.modeGroup || "").toLowerCase())
      ? String(obj.modeGroup).toLowerCase()
      : "walk",
    sortOrder: Number.isFinite(Number(obj.sortOrder)) ? Number(obj.sortOrder) : 0,
    active: obj.active !== false,
    isDefault: obj.isDefault !== undefined ? Boolean(obj.isDefault) : !hasAudienceRestriction(targetAudience),
    isPersonalized: hasAudienceRestriction(targetAudience),
    targetAudience,
    createdBy: String(obj.createdBy || "system"),
  };
}

export function buildGroupedQuickOptions(options = []) {
  const clean = [];
  const seenKey = new Set();

  for (const raw of options) {
    const opt = formatQuickOptionDoc(raw);
    if (!opt.label || opt.active === false) continue;
    const dedupeKey = `${opt.label.toLowerCase()}|${opt.modeGroup}`;
    if (seenKey.has(dedupeKey)) continue;
    seenKey.add(dedupeKey);
    clean.push(opt);
  }

  const filterPlacesSet = new Set();
  const filterPlaces = [];
  for (const opt of clean) {
    const lk = opt.label.toLowerCase();
    if (!filterPlacesSet.has(lk) && lk !== "other") {
      filterPlacesSet.add(lk);
      filterPlaces.push(opt.label);
    }
  }
  filterPlaces.push("Other");

  const tmt = clean.filter((o) => o.modeGroup === "walk" || o.modeGroup === "tmt" || o.modeGroup === "both");
  const tyt = clean.filter((o) => o.modeGroup === "walk" || o.modeGroup === "tyt" || o.modeGroup === "both");
  const sit = clean.filter((o) => o.modeGroup === "sit" || o.modeGroup === "both");
  const walk = clean.filter((o) => o.modeGroup === "walk" || o.modeGroup === "both");

  return {
    all: clean,
    walk,
    tmt,
    tyt,
    sit,
    filterPlaces,
  };
}

export async function ensureDefaultQuickOptionsSeeded({ force = false } = {}) {
  if (!isDbReady()) return { seeded: false, reason: "db_offline" };
  if (seedCheckedOnce && !force) return { seeded: false, reason: "already_checked" };
  try {
    const count = await TmtQuickOption.countDocuments({});
    if (count === 0) {
      await TmtQuickOption.insertMany(DEFAULT_TMT_QUICK_OPTIONS, { ordered: true });
      seedCheckedOnce = true;
      return { seeded: true, count: DEFAULT_TMT_QUICK_OPTIONS.length };
    }
    seedCheckedOnce = true;
    return { seeded: false, count };
  } catch (err) {
    console.error("[tmtOptions] seed check error:", err.message);
    return { seeded: false, reason: err.message };
  }
}

export async function getPersonalizedQuickOptions(userOrReq) {
  const fallback = buildGroupedQuickOptions(DEFAULT_TMT_QUICK_OPTIONS);
  if (!isDbReady()) return fallback;

  try {
    await ensureDefaultQuickOptionsSeeded();

    let userProfile = userOrReq || {};
    if (
      userProfile?.username &&
      userProfile.Role === undefined &&
      userProfile.year === undefined &&
      userProfile.course === undefined
    ) {
      const fresh = await userModel
        .findOne(
          { username: userProfile.username },
          { username: 1, Role: 1, year: 1, course: 1, Institution: 1, gender: 1 },
        )
        .lean();
      if (fresh) userProfile = fresh;
    }

    const docs = await TmtQuickOption.find({ active: true })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();

    if (!docs.length) return fallback;

    const matched = docs.filter((doc) => matchesTargetAudience(userProfile, doc.targetAudience));
    // Personalized options first when matched (keeping admin sortOrder within each tier)
    const personalizedFirst = [...matched].sort((a, b) => {
      const aPers = hasAudienceRestriction(a.targetAudience) ? 0 : 1;
      const bPers = hasAudienceRestriction(b.targetAudience) ? 0 : 1;
      if (aPers !== bPers) return aPers - bPers;
      const orderDiff = (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0);
      if (orderDiff !== 0) return orderDiff;
      return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
    });

    const grouped = buildGroupedQuickOptions(personalizedFirst);
    return grouped.all.length ? grouped : fallback;
  } catch (err) {
    console.error("[tmtOptions] load error:", err.message);
    return fallback;
  }
}

export function isOptionAllowedForMode(optionDoc, mode = "tmt") {
  const grp = String(optionDoc?.modeGroup || "walk").toLowerCase();
  if (grp === "both") return true;
  if (mode === "sit") return grp === "sit";
  if (mode === "tyt") return grp === "walk" || grp === "tyt";
  return grp === "walk" || grp === "tmt";
}

/**
 * Resolves a meetup timestamp strictly within [now, now + MAX_MEETUP_AHEAD_HOURS].
 * Prevents posts from surviving indefinitely when a stale or far-future timestamp is sent.
 */
export function resolveMeetupTimestampStrict(meetupTimeStr, clientMeetupAtIso, nowInput = new Date()) {
  const now = nowInput instanceof Date ? nowInput : new Date(nowInput);
  const nowMs = now.getTime();
  const maxMs = nowMs + MAX_MEETUP_AHEAD_MS;

  if (clientMeetupAtIso) {
    const parsed = new Date(clientMeetupAtIso);
    if (!Number.isNaN(parsed.getTime())) {
      const ms = parsed.getTime();
      if (ms > nowMs - 60 * 1000 && ms <= maxMs) {
        return parsed;
      }
      // If a far-future timestamp or stale date was sent, fall through to HH:MM or return null
      if (ms > maxMs) {
        return null;
      }
    }
  }

  const m = String(meetupTimeStr || "").match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;

  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    hh,
    mm,
    0,
    0,
  );
  if (target.getTime() <= nowMs - 5 * 60 * 1000) {
    target.setDate(target.getDate() + 1);
  }
  if (target.getTime() > maxMs) {
    return null;
  }
  return target;
}

/**
 * Pure helper to determine whether a TMT/TYT/SIT post is genuinely still live.
 */
export function isTmtPostLive(postDoc, nowInput = new Date()) {
  if (!postDoc || postDoc.cancelled) return false;
  const nowMs = nowInput instanceof Date ? nowInput.getTime() : Number(nowInput);
  const meetupMs = postDoc.meetupAt ? new Date(postDoc.meetupAt).getTime() : 0;
  if (!Number.isFinite(meetupMs) || meetupMs <= nowMs) return false;
  const createdMs = postDoc.createdAt ? new Date(postDoc.createdAt).getTime() : nowMs;
  if (Number.isFinite(createdMs) && nowMs - createdMs > MAX_ACTIVE_POST_AGE_MS) {
    return false;
  }
  return meetupMs <= nowMs + MAX_MEETUP_AHEAD_MS + 12 * 60 * 60 * 1000;
}

export function serializeForInlineJson(data) {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
