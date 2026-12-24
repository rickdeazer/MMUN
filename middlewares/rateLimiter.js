const STATIC_PREFIXES = ["/dist/", "/assets/", "/mediafiles/", "/uploads/"];
const STATIC_EXTENSIONS = new Set([
  ".css",
  ".js",
  ".mjs",
  ".map",
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".svg",
  ".ico",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".webmanifest",
]);

const DEFAULT_MAX_KEYS = 25000;
const DEFAULT_SWEEP_MS = 60000;

function normalizeIp(raw = "") {
  let ip = String(raw || "").trim();
  if (!ip) return "unknown";
  if (ip.startsWith("::ffff:")) {
    ip = ip.slice(7);
  }
  return ip.slice(0, 64);
}

function isTrustedProxyPeer(ip) {
  if (!ip || ip === "unknown") return false;
  if (ip === "::1" || ip === "127.0.0.1" || ip.startsWith("127.")) return true;
  if (ip.startsWith("10.") || ip.startsWith("192.168.")) return true;
  if (ip.startsWith("172.")) {
    const dot2 = ip.indexOf(".", 4);
    if (dot2 !== -1) {
      const second = Number(ip.slice(4, dot2));
      if (second >= 16 && second <= 31) return true;
    }
  }
  const lower = ip.toLowerCase();
  return (
    lower.startsWith("fc") ||
    lower.startsWith("fd") ||
    lower.startsWith("fe80:")
  );
}

/**
 * Extracts client IP safely without trusting client-spoofed leftmost
 * X-Forwarded-For values. Only inspects X-Forwarded-For when Express has
 * `trust proxy` enabled or the direct TCP peer is a loopback/private proxy,
 * and takes the rightmost proxy-appended entry.
 */
export function getClientIp(req) {
  const socketIp = normalizeIp(req.socket?.remoteAddress || req.ip || "");
  const trustProxy = Boolean(req.app?.get?.("trust proxy"));

  if (trustProxy || isTrustedProxyPeer(socketIp)) {
    const xff = req.headers?.["x-forwarded-for"];
    if (typeof xff === "string" && xff.length > 0) {
      let end = xff.length;
      while (end > 0) {
        const comma = xff.lastIndexOf(",", end - 1);
        const candidate = xff.slice(comma + 1, end).trim();
        if (candidate) {
          return normalizeIp(candidate);
        }
        end = comma;
      }
    }
  }

  return socketIp || normalizeIp(req.ip || "unknown");
}

function isStaticAssetRequest(req) {
  if (req.method !== "GET" && req.method !== "HEAD") return false;
  const path = req.path || "";
  if (!path || path.includes("..")) return false;

  for (let i = 0; i < STATIC_PREFIXES.length; i += 1) {
    if (path.startsWith(STATIC_PREFIXES[i])) return true;
  }

  const lastDot = path.lastIndexOf(".");
  if (lastDot === -1) return false;
  const lastSlash = path.lastIndexOf("/");
  if (lastDot < lastSlash) return false;

  return STATIC_EXTENSIONS.has(path.slice(lastDot).toLowerCase());
}

/**
 * O(1) Token Bucket rate limiter using a bounded Map and off-hot-path cleanup.
 * - Zero async/database overhead on every request.
 * - Immune to Fixed-Window boundary 2x burst exploits.
 * - Bounded memory via maxKeys eviction + periodic idle cleanup.
 */
export function createRateLimiter(options = {}) {
  const {
    name = "default",
    capacity = 60,
    refillTokens = 60,
    refillIntervalMs = 60000,
    maxKeys = DEFAULT_MAX_KEYS,
    sweepIntervalMs = DEFAULT_SWEEP_MS,
    skip = null,
    keyGenerator = null,
    message = "Too many requests. Please wait a moment and try again.",
    view = null,
    methods = null,
  } = options;

  const refillRatePerMs = refillTokens / refillIntervalMs;
  const fullRefillMs = Math.ceil(capacity / refillRatePerMs);
  const idleExpiryMs = Math.max(fullRefillMs * 2, sweepIntervalMs * 2);
  const allowedMethods = Array.isArray(methods) ? new Set(methods) : null;
  const buckets = new Map();

  const sweepTimer = setInterval(() => {
    if (buckets.size === 0) return;
    const cutoff = Date.now() - idleExpiryMs;
    for (const [k, entry] of buckets) {
      if (entry.last < cutoff) {
        buckets.delete(k);
      }
    }
  }, sweepIntervalMs);

  if (typeof sweepTimer.unref === "function") {
    sweepTimer.unref();
  }

  return function rateLimitMiddleware(req, res, next) {
    if (allowedMethods && !allowedMethods.has(req.method)) {
      return next();
    }
    if (skip && skip(req)) {
      return next();
    }

    const rawKey = keyGenerator ? keyGenerator(req) : getClientIp(req);
    const key = `${name}:${rawKey || "unknown"}`;
    const now = Date.now();

    let entry = buckets.get(key);
    let tokens;

    if (entry === undefined) {
      if (buckets.size >= maxKeys) {
        const oldestKey = buckets.keys().next().value;
        if (oldestKey !== undefined) {
          buckets.delete(oldestKey);
        }
      }
      tokens = capacity;
      entry = { tokens: capacity - 1, last: now };
      buckets.set(key, entry);
    } else {
      const elapsed = now - entry.last;
      if (elapsed > 0) {
        const replenished = entry.tokens + elapsed * refillRatePerMs;
        tokens = replenished > capacity ? capacity : replenished;
      } else {
        tokens = entry.tokens;
      }
      entry.last = now;

      if (tokens >= 1) {
        entry.tokens = tokens - 1;
      } else {
        entry.tokens = tokens;
        const retryAfterMs = (1 - tokens) / refillRatePerMs;
        const retryAfterSeconds = Math.max(1, Math.ceil(retryAfterMs / 1000));

        res.setHeader("Retry-After", String(retryAfterSeconds));
        res.setHeader("X-RateLimit-Limit", String(capacity));
        res.setHeader("X-RateLimit-Remaining", "0");

        if (
          view &&
          !req.xhr &&
          !String(req.headers?.accept || "").includes("application/json")
        ) {
          return res.status(429).render(view, { errors: [message] });
        }

        return res.status(429).json({
          ok: false,
          success: false,
          message,
          error: message,
          retryAfterSeconds,
        });
      }
    }

    const remaining = tokens >= 1 ? Math.floor(tokens - 1) : 0;
    res.setHeader("X-RateLimit-Limit", String(capacity));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    return next();
  };
}

export const globalLimiter = createRateLimiter({
  name: "global",
  capacity: 240,
  refillTokens: 120,
  refillIntervalMs: 60000,
  skip: (req) =>
    isStaticAssetRequest(req) ||
    (req.method === "GET" && (req.path === "/chats/contacts" || req.path === "/chats/main")),
  message: "Too many requests. Please slow down and try again shortly.",
});

export const chatsPollLimiter = createRateLimiter({
  name: "chatsPoll",
  capacity: 120,
  refillTokens: 60,
  refillIntervalMs: 60000,
  keyGenerator: (req) => req.user?.username || getClientIp(req),
  message: "Too many chat sync requests. Please wait a moment.",
});

export const loginLimiter = createRateLimiter({
  name: "login",
  capacity: 10,
  refillTokens: 5,
  refillIntervalMs: 60000,
  view: "login",
  message: "Too many login attempts. Please wait a minute and try again.",
});

export const signupLimiter = createRateLimiter({
  name: "signup",
  capacity: 8,
  refillTokens: 4,
  refillIntervalMs: 60000,
  view: "index",
  message: "Too many signup attempts. Please wait a minute and try again.",
});

export const authResetLimiter = createRateLimiter({
  name: "authReset",
  capacity: 20,
  refillTokens: 10,
  refillIntervalMs: 60000,
  message: "Too many password reset attempts. Please wait a minute and try again.",
});

export const otpLimiter = createRateLimiter({
  name: "otp",
  capacity: 8,
  refillTokens: 6,
  refillIntervalMs: 60000,
  message: "Too many verification code requests. Please wait a minute and try again.",
});

export const searchLimiter = createRateLimiter({
  name: "search",
  capacity: 45,
  refillTokens: 45,
  refillIntervalMs: 60000,
  message: "Too many search requests. Please pause briefly and try again.",
});

export const writeLimiter = createRateLimiter({
  name: "write",
  capacity: 35,
  refillTokens: 30,
  refillIntervalMs: 60000,
  methods: ["POST", "PUT", "PATCH", "DELETE"],
  message: "You are submitting actions too quickly. Please wait a moment.",
});
