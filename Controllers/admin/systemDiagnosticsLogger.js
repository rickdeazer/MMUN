import mongoose from "mongoose";
import { SystemDiagnosticLog } from "../../models/models.js";

const MAX_RING_BUFFER = 100;
const MAX_MESSAGE_LEN = 600;
const MAX_DETAIL_DEPTH = 2;
const MAX_ARRAY_ITEMS = 20;
const MAX_OBJECT_KEYS = 20;
const DEDUPE_TTL_MS = 30 * 1000;
const MAX_DEDUPE_KEYS = 200;
const MAX_DB_LOGS_SOFT_CAP = 1000;

const SAFE_KEY_ALLOWLIST = new Set([
  "missingKeys",
  "malformedKeys",
  "detectedAliases",
  "presentKeys",
  "key",
  "keyName",
  "reason",
  "bucketSet",
  "publicUrlValid",
  "endpointSet",
  "accountIdSet",
  "configured",
  "fallbackTarget",
  "jobKey",
  "mediaIndex",
  "stage",
  "queueLength",
  "maxQueue",
  "method",
  "path",
  "status",
  "errorName",
  "source",
  "route",
]);

const SENSITIVE_KEY_RE =
  /(secret|token|pass|pwd|auth|cookie|credential|private|signature|api[_-]?key|access[_-]?key|dsn|email|phone|mobile|whatsapp|ip$|remoteaddr|username|userId|recipient)/i;

const ringBuffer = [];
const recentDedupeMap = new Map();
let lastTrimCheckAt = 0;

function redactString(input) {
  let out = String(input ?? "");
  if (!out) return "";
  // Scrub URL userinfo (user:pass@host)
  out = out.replace(/([a-z][a-z0-9+.-]*:\/\/)[^/\s:@]+:[^/\s@]+@/gi, "$1[REDACTED]@");
  // Scrub Bearer / JWT tokens
  out = out.replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [REDACTED]");
  out = out.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_JWT]");
  // Scrub inline key=value or key: value secrets
  out = out.replace(
    /((?:secret|password|passcode|token|private_key|api[_-]?key|access[_-]?key|authorization|cookie)\s*["']?\s*[:=]\s*["']?)[^\s"',;}]+/gi,
    "$1[REDACTED]",
  );
  // Scrub email addresses (avoid PII)
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]");
  // Scrub long secret-like hex/base64 strings (32+ chars) outside normal ObjectIds (24 hex) and URLs paths
  out = out.replace(/\b[A-Fa-f0-9]{32,}\b/g, "[REDACTED_HEX]");
  // Scrub common cloud token prefixes
  out = out.replace(/\b(sk-[A-Za-z0-9_-]{12,}|gsk_[A-Za-z0-9_-]{12,}|re_[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,})\b/g, "[REDACTED_KEY]");
  if (out.length > MAX_MESSAGE_LEN) {
    out = `${out.slice(0, MAX_MESSAGE_LEN)}…`;
  }
  return out;
}

function sanitizeDetails(value, depth = 0) {
  if (value === null || value === undefined) return value;
  if (typeof value === "boolean" || typeof value === "number") return value;
  if (typeof value === "string") return redactString(value).slice(0, 240);
  if (depth >= MAX_DETAIL_DEPTH) return "[truncated]";

  if (Array.isArray(value)) {
    return value.slice(0, MAX_ARRAY_ITEMS).map((item) => sanitizeDetails(item, depth + 1));
  }

  if (typeof value === "object") {
    const out = {};
    let count = 0;
    for (const [k, v] of Object.entries(value)) {
      if (count >= MAX_OBJECT_KEYS) break;
      const key = String(k).slice(0, 64);
      if (!SAFE_KEY_ALLOWLIST.has(key) && SENSITIVE_KEY_RE.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = sanitizeDetails(v, depth + 1);
      }
      count += 1;
    }
    return out;
  }

  return redactString(String(value)).slice(0, 120);
}

function pushToRingBuffer(entry) {
  ringBuffer.unshift(entry);
  if (ringBuffer.length > MAX_RING_BUFFER) {
    ringBuffer.length = MAX_RING_BUFFER;
  }
}

function shouldSkipDedupe(dedupeKey) {
  if (!dedupeKey) return false;
  const now = Date.now();
  const prev = recentDedupeMap.get(dedupeKey);
  if (prev && now - prev < DEDUPE_TTL_MS) {
    return true;
  }
  if (recentDedupeMap.size >= MAX_DEDUPE_KEYS) {
    for (const [k, ts] of recentDedupeMap) {
      if (now - ts >= DEDUPE_TTL_MS) recentDedupeMap.delete(k);
    }
    if (recentDedupeMap.size >= MAX_DEDUPE_KEYS) {
      const oldest = recentDedupeMap.keys().next().value;
      if (oldest !== undefined) recentDedupeMap.delete(oldest);
    }
  }
  recentDedupeMap.set(dedupeKey, now);
  return false;
}

function maybeTrimOldDbLogs() {
  const now = Date.now();
  if (now - lastTrimCheckAt < 10 * 60 * 1000) return;
  lastTrimCheckAt = now;
  if (mongoose.connection.readyState !== 1) return;

  setImmediate(async () => {
    try {
      const count = await SystemDiagnosticLog.estimatedDocumentCount();
      if (count <= MAX_DB_LOGS_SOFT_CAP) return;
      const cutoffDoc = await SystemDiagnosticLog.find({})
        .sort({ createdAt: -1 })
        .skip(MAX_DB_LOGS_SOFT_CAP - 1)
        .limit(1)
        .select("createdAt")
        .lean();
      const cutoffDate = cutoffDoc?.[0]?.createdAt;
      if (cutoffDate) {
        await SystemDiagnosticLog.deleteMany({ createdAt: { $lt: cutoffDate } });
      }
    } catch {
      // Soft cap cleanup is best-effort
    }
  });
}

const VALID_LEVELS = new Set(["info", "warn", "error", "fatal"]);
const VALID_CATEGORIES = new Set(["r2", "upload", "transcode", "fallback", "fatal", "system"]);

/**
 * Records a redacted, bounded diagnostic event to:
 * 1) Server console (stdout/stderr) immediately for Render log inspection.
 * 2) Bounded 100-entry ring buffer (so startup logs before MongoDB connects are never lost).
 * 3) MongoDB SystemDiagnosticLog collection (14-day TTL + soft 1000-doc cap).
 */
export function recordDiagnosticLog({
  level = "warn",
  category = "system",
  event = "diagnostic_event",
  message = "",
  details = null,
  dedupeKey = "",
  skipConsole = false,
} = {}) {
  const safeLevel = VALID_LEVELS.has(level) ? level : "warn";
  const safeCategory = VALID_CATEGORIES.has(category) ? category : "system";
  const safeEvent = String(event || "diagnostic_event")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(0, 80);
  const safeMessage = redactString(message);
  const safeDetails = details ? sanitizeDetails(details) : {};
  const createdAt = new Date();

  const consoleLine = `[DIAG][${safeLevel.toUpperCase()}][${safeCategory}] ${safeEvent}: ${safeMessage}`;
  const isDeduped = shouldSkipDedupe(dedupeKey);

  if (!skipConsole && !isDeduped) {
    const detailSnippet =
      safeDetails && Object.keys(safeDetails).length > 0 ? ` | ${JSON.stringify(safeDetails)}` : "";
    if (safeLevel === "fatal" || safeLevel === "error") {
      console.error(`${consoleLine}${detailSnippet}`);
    } else if (safeLevel === "warn") {
      console.warn(`${consoleLine}${detailSnippet}`);
    } else {
      console.log(`${consoleLine}${detailSnippet}`);
    }
  }

  if (isDeduped) return;

  const entry = {
    id: `buf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    level: safeLevel,
    category: safeCategory,
    event: safeEvent,
    message: safeMessage,
    details: safeDetails,
    createdAt,
  };
  pushToRingBuffer(entry);

  if (mongoose.connection.readyState === 1) {
    setImmediate(() => {
      SystemDiagnosticLog.create({
        level: safeLevel,
        category: safeCategory,
        event: safeEvent,
        message: safeMessage,
        details: safeDetails,
        createdAt,
      })
        .then(() => {
          maybeTrimOldDbLogs();
        })
        .catch(() => {
          // Never throw from diagnostic persistence
        });
    });
  }
}

export async function queryDiagnosticLogs({
  page = 1,
  limit = 25,
  category = "",
  level = "",
  search = "",
} = {}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(10, Number.parseInt(limit, 10) || 25));
  const safeCat = VALID_CATEGORIES.has(String(category || "").trim()) ? String(category).trim() : "";
  const safeLvl = VALID_LEVELS.has(String(level || "").trim()) ? String(level).trim() : "";
  const cleanSearch = String(search || "").trim().slice(0, 80);

  if (mongoose.connection.readyState === 1) {
    const filter = {};
    if (safeCat) filter.category = safeCat;
    if (safeLvl) filter.level = safeLvl;
    if (cleanSearch) {
      const escaped = cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const rx = new RegExp(escaped, "i");
      filter.$or = [{ event: rx }, { message: rx }, { category: rx }];
    }

    const skip = (safePage - 1) * safeLimit;
    const [total, docs] = await Promise.all([
      SystemDiagnosticLog.countDocuments(filter).maxTimeMS(3000),
      SystemDiagnosticLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(safeLimit)
        .maxTimeMS(3000)
        .lean(),
    ]);

    const rows = docs.map((d) => ({
      id: String(d._id),
      level: d.level,
      category: d.category,
      event: d.event,
      message: d.message,
      details: d.details || {},
      createdAt: d.createdAt,
    }));

    // If DB returned empty on page 1 and no conflicting records exist yet, fall back to recent ring buffer startup logs
    if (total === 0 && safePage === 1 && ringBuffer.length > 0) {
      const filteredBuf = filterBuffer(safeCat, safeLvl, cleanSearch);
      return {
        rows: filteredBuf.slice(0, safeLimit),
        page: 1,
        limit: safeLimit,
        total: filteredBuf.length,
        totalPages: Math.max(1, Math.ceil(filteredBuf.length / safeLimit)),
        source: "memory_buffer",
      };
    }

    return {
      rows,
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      source: "mongodb",
    };
  }

  const filtered = filterBuffer(safeCat, safeLvl, cleanSearch);
  const start = (safePage - 1) * safeLimit;
  return {
    rows: filtered.slice(start, start + safeLimit),
    page: safePage,
    limit: safeLimit,
    total: filtered.length,
    totalPages: Math.max(1, Math.ceil(filtered.length / safeLimit)),
    source: "memory_buffer",
  };
}

function filterBuffer(safeCat, safeLvl, cleanSearch) {
  const needle = cleanSearch.toLowerCase();
  return ringBuffer.filter((entry) => {
    if (safeCat && entry.category !== safeCat) return false;
    if (safeLvl && entry.level !== safeLvl) return false;
    if (needle) {
      const hay = `${entry.event} ${entry.message} ${entry.category}`.toLowerCase();
      if (!hay.includes(needle)) return false;
    }
    return true;
  });
}

export { redactString as __redactStringForTest, sanitizeDetails as __sanitizeDetailsForTest };
