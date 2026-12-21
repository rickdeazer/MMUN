/* ══════════════════════════════════════════════════════════════
   TEMPLATE POOL SERVICE (TTL MongoDB Cache + L1 Memory Cache)
   - Never calls AI per user — generates ~20 reusable templates once
   - Stores non-permanently in AiNotificationTemplatePool (TTL index)
   - Deterministically fills [MARKER] placeholders for personalization
   - Graceful cleanup if optional context fields are missing
   ══════════════════════════════════════════════════════════════ */

import mongoose from "mongoose";
import { AiNotificationTemplatePool } from "../../models/models.js";
import {
  NOTIFICATION_TEMPLATE_CATEGORIES,
  VALID_TEMPLATE_CATEGORIES,
  getCategorySpec,
} from "./defaultTemplates.js";
import { generateTemplatePoolForCategory } from "./aiProviderClient.js";

const DEFAULT_TTL_HOURS = 168; // 7 days rolling expiry (overwritten on refresh)
const L1_CACHE_TTL_MS = 5 * 60 * 1000; // 5 min in-memory hot cache
const REFRESH_BATCH_DELAY_MS = 2500; // polite pause between categories (protects Groq 30 RPM cap)

const l1Cache = new Map(); // category -> { pool, cachedAt }
const inFlightRefreshes = new Map(); // category -> Promise

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function getPoolTtlMs() {
  const hrs = Number(process.env.AI_TEMPLATE_TTL_HOURS);
  const clamped = Number.isFinite(hrs) && hrs >= 1 && hrs <= 720 ? hrs : DEFAULT_TTL_HOURS;
  return clamped * 60 * 60 * 1000;
}

function sleep(ms) {
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    if (typeof t.unref === "function") t.unref();
  });
}

/**
 * Safely substitutes [MARKER] placeholders with sanitized context values.
 * Removes unfilled optional markers cleanly without leaving ugly brackets or double spaces.
 */
export function renderMarkerTemplate(templateStr, context = {}) {
  const markerValues = {
    USER: context.user || context.firstName || context.username || "comrade",
    TITLE: context.title || "",
    COURSE: context.course || context.unitCode || "",
    VENUE: context.venue || context.room || "",
    TIME: context.time || "",
    DATE: context.date || "",
    DEADLINE: context.deadline || context.date || "",
    AUTHOR: context.author || "MMUN",
    ARENA: context.arena || context.title || "Campus Arena",
    HOST: context.host || context.author || "MMUN",
    DEST: context.dest || context.destination || "campus",
    SPOT: context.spot || context.meetupSpot || "campus",
    ITEM: context.item || context.title || "an item",
    SPECS: context.specs || "",
    PRICE: context.price || "",
    LOCATION: context.location || context.venue || "campus",
    COMPANY: context.company || "A campus partner",
    TOPIC: context.topic || context.title || "campus life",
    BODY: context.body || "",
  };

  let out = String(templateStr || "").replace(/\[([A-Z0-9_]+)\]/g, (_, key) => {
    const raw = markerValues[key];
    if (raw === undefined || raw === null) return "";
    return String(raw).replace(/\s+/g, " ").trim();
  });

  // Clean dangling empty parens, doubled separators, and awkward punctuation spacing
  out = out
    .replace(/\(\s*\)/g, "")
    .replace(/·\s*·/g, "·")
    .replace(/\s+([,!?.;:])/g, "$1")
    .replace(/(?:^|\s)[·—-]\s*$/g, "")
    .replace(/\bat\s*([,.!?]|$)/gi, "$1")
    .replace(/\bin\s*([,.!?]|$)/gi, "$1")
    .replace(/\bnear\s*([,.!?]|$)/gi, "$1")
    .replace(/\bfor\s*([,.!?]|$)/gi, "$1")
    .replace(/\s{2,}/g, " ")
    .trim();

  return out;
}

function buildEphemeralFallbackPool(category) {
  const spec = getCategorySpec(category) || NOTIFICATION_TEMPLATE_CATEGORIES.general_notice;
  const now = new Date();
  return {
    category: spec.key,
    label: spec.label,
    allowedMarkers: spec.allowedMarkers,
    templates: spec.templates,
    provider: "fallback",
    model: "deterministic-built-in",
    lastError: "",
    cursorIndex: 0,
    generatedAt: now,
    expiresAt: new Date(now.getTime() + getPoolTtlMs()),
  };
}

function pickNextTemplateFromPool(pool) {
  const list = Array.isArray(pool?.templates) ? pool.templates : [];
  if (!list.length) {
    return { title: "Campus Update", body: "Hey [USER], tap to open your latest update inside MMUN Notics.", nextIndex: 0 };
  }
  const currentIdx = Number.isInteger(pool.cursorIndex) && pool.cursorIndex >= 0
    ? pool.cursorIndex % list.length
    : Math.floor(Math.random() * list.length);
  const picked = list[currentIdx];
  const nextIndex = (currentIdx + 1) % list.length;
  pool.cursorIndex = nextIndex;
  return { title: picked.title, body: picked.body, index: currentIdx, nextIndex };
}

/**
 * Generates and stores/overwrites a category's ~20-template pool in MongoDB (TTL collection).
 * Deduplicates concurrent refreshes for the same category.
 */
export async function refreshTemplatePool(category, { fetchImpl = globalThis.fetch } = {}) {
  const spec = getCategorySpec(category);
  if (!spec) {
    throw new Error(`Invalid template category: ${category}`);
  }
  if (inFlightRefreshes.has(spec.key)) {
    return inFlightRefreshes.get(spec.key);
  }

  const task = (async () => {
    const generated = await generateTemplatePoolForCategory(spec.key, { fetchImpl });
    const now = new Date();
    const expiresAt = new Date(now.getTime() + getPoolTtlMs());

    const payload = {
      category: generated.category,
      label: generated.label,
      allowedMarkers: generated.allowedMarkers,
      templates: generated.templates,
      provider: generated.provider,
      model: generated.model,
      lastError: generated.lastError || "",
      cursorIndex: 0,
      generatedAt: now,
      expiresAt,
    };

    if (isDbReady()) {
      await AiNotificationTemplatePool.findOneAndUpdate(
        { category: spec.key },
        { $set: payload },
        { upsert: true, new: true, setDefaultsOnInsert: true },
      ).lean();
    }

    l1Cache.set(spec.key, { pool: payload, cachedAt: Date.now() });
    return payload;
  })();

  inFlightRefreshes.set(spec.key, task);
  try {
    return await task;
  } finally {
    inFlightRefreshes.delete(spec.key);
  }
}

/**
 * Sequentially refreshes all categories with a polite delay between requests
 * so Groq's 30 RPM free limit is never burst-triggered.
 */
export async function refreshAllTemplatePools({
  onlyExpiredOrFallback = false,
  delayMs = REFRESH_BATCH_DELAY_MS,
} = {}) {
  const results = [];
  const now = Date.now();

  for (let i = 0; i < VALID_TEMPLATE_CATEGORIES.length; i += 1) {
    const category = VALID_TEMPLATE_CATEGORIES[i];
    if (onlyExpiredOrFallback && isDbReady()) {
      const existing = await AiNotificationTemplatePool.findOne(
        { category },
        { provider: 1, expiresAt: 1, templates: 1 },
      ).lean();
      const validAiPool =
        existing &&
        (existing.provider === "cloudflare" || existing.provider === "groq") &&
        Array.isArray(existing.templates) &&
        existing.templates.length >= 5 &&
        existing.expiresAt &&
        new Date(existing.expiresAt).getTime() - now > 12 * 60 * 60 * 1000;
      if (validAiPool) {
        results.push({
          category,
          skipped: true,
          provider: existing.provider,
          count: existing.templates.length,
        });
        continue;
      }
    }

    const pool = await refreshTemplatePool(category);
    results.push({
      category: pool.category,
      skipped: false,
      provider: pool.provider,
      model: pool.model,
      count: pool.templates.length,
      lastError: pool.lastError || "",
    });

    if (i < VALID_TEMPLATE_CATEGORIES.length - 1 && delayMs > 0) {
      await sleep(delayMs);
    }
  }

  return results;
}

/**
 * Fetches an active template pool from L1 memory cache -> MongoDB TTL collection.
 * If missing/expired, saves a fallback pool synchronously or refreshes via AI quietly.
 */
export async function getActiveTemplatePool(category, { triggerBackgroundRefresh = true } = {}) {
  const spec = getCategorySpec(category) || NOTIFICATION_TEMPLATE_CATEGORIES.general_notice;
  const cached = l1Cache.get(spec.key);
  if (cached && Date.now() - cached.cachedAt < L1_CACHE_TTL_MS && cached.pool?.templates?.length) {
    return cached.pool;
  }

  if (isDbReady()) {
    try {
      const doc = await AiNotificationTemplatePool.findOne({ category: spec.key }).lean();
      if (doc && Array.isArray(doc.templates) && doc.templates.length > 0) {
        const isExpired = doc.expiresAt && new Date(doc.expiresAt).getTime() <= Date.now();
        l1Cache.set(spec.key, { pool: doc, cachedAt: Date.now() });
        if (isExpired && triggerBackgroundRefresh) {
          refreshTemplatePool(spec.key).catch(() => {});
        }
        return doc;
      }
    } catch {
      // fall back cleanly below
    }
  }

  // No cached pool in DB yet — return built-in fallback immediately and warm DB in background
  const fallbackPool = buildEphemeralFallbackPool(spec.key);
  l1Cache.set(spec.key, { pool: fallbackPool, cachedAt: Date.now() });

  if (triggerBackgroundRefresh && isDbReady()) {
    refreshTemplatePool(spec.key).catch(() => {});
  }

  return fallbackPool;
}

/**
 * Resolves a personalized notification title & body from the cached AI template pool
 * using deterministic marker substitution (zero per-user AI calls).
 */
export async function resolveNotificationCopyFromPool({
  category = "general_notice",
  context = {},
  fallbackTitle = "",
  fallbackBody = "",
  persistCursor = false,
} = {}) {
  try {
    const pool = await getActiveTemplatePool(category, { triggerBackgroundRefresh: true });
    const picked = pickNextTemplateFromPool(pool);

    if (persistCursor && isDbReady() && pool._id) {
      AiNotificationTemplatePool.updateOne(
        { _id: pool._id },
        { $set: { cursorIndex: picked.nextIndex } },
      ).catch(() => {});
    }

    const title = renderMarkerTemplate(picked.title, context) || fallbackTitle || "MMUN Update";
    const body = renderMarkerTemplate(picked.body, context) || fallbackBody || "Tap to open inside MMUN Notics.";

    return {
      title: title.slice(0, 80),
      body: body.slice(0, 160),
      category: pool.category,
      provider: pool.provider || "fallback",
      model: pool.model || "deterministic-built-in",
      templateIndex: picked.index ?? 0,
    };
  } catch {
    return {
      title: String(fallbackTitle || "MMUN Update").slice(0, 80),
      body: String(fallbackBody || "Tap to open inside MMUN Notics.").slice(0, 160),
      category,
      provider: "fallback",
      model: "deterministic-built-in",
      templateIndex: -1,
    };
  }
}

export async function listCachedTemplatePools() {
  const ttlHours = Math.round(getPoolTtlMs() / 3600000);
  const calcNextCycleHours = (expiresAt) => {
    if (!expiresAt) return null;
    const diffMs = new Date(expiresAt).getTime() - Date.now();
    return Number((diffMs / 3600000).toFixed(1));
  };

  if (!isDbReady()) {
    return VALID_TEMPLATE_CATEGORIES.map((cat) => {
      const fb = buildEphemeralFallbackPool(cat);
      return {
        category: fb.category,
        label: fb.label,
        allowedMarkers: fb.allowedMarkers,
        provider: fb.provider,
        model: fb.model,
        templateCount: fb.templates.length,
        cursorIndex: 0,
        lastError: "Database offline — serving built-in templates",
        generatedAt: fb.generatedAt,
        expiresAt: fb.expiresAt,
        ttlHours,
        nextCycleInHours: calcNextCycleHours(fb.expiresAt),
        cachedInDb: false,
        templates: fb.templates,
        sampleTemplates: fb.templates.slice(0, 3),
      };
    });
  }

  const docs = await AiNotificationTemplatePool.find({}).lean();
  const byCategory = new Map(docs.map((d) => [d.category, d]));

  return VALID_TEMPLATE_CATEGORIES.map((cat) => {
    const spec = getCategorySpec(cat);
    const doc = byCategory.get(cat);
    if (!doc) {
      return {
        category: spec.key,
        label: spec.label,
        allowedMarkers: spec.allowedMarkers,
        provider: "fallback",
        model: "not-yet-cached",
        templateCount: spec.templates.length,
        cursorIndex: 0,
        lastError: "",
        generatedAt: null,
        expiresAt: null,
        ttlHours,
        nextCycleInHours: null,
        cachedInDb: false,
        templates: spec.templates,
        sampleTemplates: spec.templates.slice(0, 3),
      };
    }
    const list = Array.isArray(doc.templates) ? doc.templates : [];
    return {
      category: doc.category,
      label: doc.label || spec.label,
      allowedMarkers: Array.isArray(doc.allowedMarkers) && doc.allowedMarkers.length
        ? doc.allowedMarkers
        : spec.allowedMarkers,
      provider: doc.provider || "fallback",
      model: doc.model || "",
      templateCount: list.length,
      cursorIndex: Number(doc.cursorIndex || 0),
      lastError: doc.lastError || "",
      generatedAt: doc.generatedAt || null,
      expiresAt: doc.expiresAt || null,
      ttlHours,
      nextCycleInHours: calcNextCycleHours(doc.expiresAt),
      cachedInDb: true,
      templates: list,
      sampleTemplates: list.slice(0, 5),
    };
  });
}

export function clearL1TemplateCache() {
  l1Cache.clear();
}
