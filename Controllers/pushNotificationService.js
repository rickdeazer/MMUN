import "dotenv/config";
import admin from 'firebase-admin';
import { PushDeliveryLog, userModel } from '../models/models.js';

let firebaseReady = false;
let firebaseInitError = "";
let firebaseProjectId = "";
let firebaseInitializedFromRaw = "";

function parseServiceAccountValue(rawValue) {
    let trimmed = String(rawValue || "").trim();
    if (!trimmed) {
        return { parsed: null, reason: "FIREBASE_SERVICE_ACCOUNT is empty or not set" };
    }

    // Strip matching outer single/double quotes added by some .env editors
    if (
        (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
        (trimmed.startsWith('"') && trimmed.endsWith('"'))
    ) {
        trimmed = trimmed.slice(1, -1).trim();
    }

    let parsed = null;
    try {
        parsed = JSON.parse(trimmed);
    } catch {
        // Fallback: allow base64-encoded service account JSON
        if (!trimmed.startsWith("{")) {
            try {
                const decoded = Buffer.from(trimmed, "base64").toString("utf8").trim();
                parsed = JSON.parse(decoded);
            } catch {
                return {
                    parsed: null,
                    reason: "FIREBASE_SERVICE_ACCOUNT is not valid JSON (and not valid base64 JSON)",
                };
            }
        } else {
            return {
                parsed: null,
                reason: "FIREBASE_SERVICE_ACCOUNT JSON parse failed — check quotes/commas/newlines",
            };
        }
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        return { parsed: null, reason: "FIREBASE_SERVICE_ACCOUNT must be a JSON object" };
    }

    // Normalize escaped \n sequences inside PEM private_key
    if (typeof parsed.private_key === "string") {
        parsed.private_key = parsed.private_key.replace(/\\n/g, "\n");
    }

    const missingFields = ["project_id", "client_email", "private_key"].filter(
        (field) => typeof parsed[field] !== "string" || !parsed[field].trim()
    );
    if (missingFields.length) {
        return {
            parsed: null,
            reason: `FIREBASE_SERVICE_ACCOUNT missing required field(s): ${missingFields.join(", ")}`,
        };
    }

    if (!parsed.private_key.includes("BEGIN PRIVATE KEY")) {
        return {
            parsed: null,
            reason: "FIREBASE_SERVICE_ACCOUNT private_key does not look like a valid PEM private key",
        };
    }

    return { parsed, reason: "" };
}

function ensureFirebaseReady() {
    const raw = String(process.env.FIREBASE_SERVICE_ACCOUNT || "");
    if (firebaseReady && raw === firebaseInitializedFromRaw) {
        return true;
    }

    if (!raw.trim()) {
        firebaseReady = false;
        firebaseProjectId = "";
        firebaseInitError = "FIREBASE_SERVICE_ACCOUNT is not set";
        return false;
    }

    // Avoid retrying identically broken value repeatedly on every message
    if (!firebaseReady && firebaseInitError && raw === firebaseInitializedFromRaw) {
        return false;
    }

    firebaseInitializedFromRaw = raw;
    const { parsed, reason } = parseServiceAccountValue(raw);
    if (!parsed) {
        firebaseReady = false;
        firebaseProjectId = "";
        firebaseInitError = reason;
        console.warn(`[PUSH] Disabled — ${reason}`);
        return false;
    }

    try {
        if (!admin.apps.length) {
            admin.initializeApp({
                credential: admin.credential.cert(parsed),
            });
        }
        firebaseReady = true;
        firebaseProjectId = parsed.project_id;
        firebaseInitError = "";
        console.log(`[PUSH] Firebase Admin ready (project_id=${firebaseProjectId})`);
        return true;
    } catch (err) {
        firebaseReady = false;
        firebaseProjectId = "";
        firebaseInitError = `Firebase Admin init failed: ${err.message}`;
        console.warn(`[PUSH] Disabled — ${firebaseInitError}`);
        return false;
    }
}

// Attempt eager initialization once at boot (and lazily retry if env loads later)
ensureFirebaseReady();

const FCM_MULTICAST_LIMIT = 500;
const STALE_TOKEN_CODES = new Set([
    "messaging/registration-token-not-registered",
    "messaging/invalid-registration-token",
    "messaging/mismatched-credential",
]);

function isStaleTokenError(err) {
    const code = String(err?.code || "").trim();
    if (STALE_TOKEN_CODES.has(code)) return true;
    if (code === "messaging/unknown-error") {
        const msg = String(err?.message || "");
        if (/permission denied by the third party webpush service|third_party_permission_denied/i.test(msg)) {
            return true;
        }
    }
    return false;
}

function isFirebasePushReady() {
    return ensureFirebaseReady();
}

function getFirebasePushStatus() {
    const ready = ensureFirebaseReady();
    const webCfg = getFirebasePublicConfig();
    const missingWebKeys = [];
    if (!webCfg.firebaseConfig.apiKey) missingWebKeys.push("FIREBASE_API_KEY");
    if (!webCfg.firebaseConfig.projectId) missingWebKeys.push("FIREBASE_PROJECT_ID");
    if (!webCfg.firebaseConfig.messagingSenderId) missingWebKeys.push("FIREBASE_MESSAGING_SENDER_ID");
    if (!webCfg.firebaseConfig.appId) missingWebKeys.push("FIREBASE_APP_ID");
    if (!webCfg.vapidKey) missingWebKeys.push("FIREBASE_VAPID_KEY");

    const envProjectId = String(process.env.FIREBASE_PROJECT_ID || "").trim();
    const senderId = webCfg.firebaseConfig.messagingSenderId;
    const appId = webCfg.firebaseConfig.appId;
    const vapidKey = webCfg.vapidKey;
    const prodUrlRaw = String(process.env.PRODUCTION_URL || "").trim();
    const warnings = [];

    const projectIdsMatch =
        firebaseProjectId && envProjectId ? firebaseProjectId === envProjectId : true;
    if (firebaseProjectId && envProjectId && !projectIdsMatch) {
        warnings.push(
            `Project ID mismatch: FIREBASE_SERVICE_ACCOUNT is "${firebaseProjectId}" but FIREBASE_PROJECT_ID is "${envProjectId}".`
        );
    }

    const appIdMatchesSender =
        !appId || !senderId ? true : appId.includes(`:${senderId}:`);
    if (appId && senderId && !appIdMatchesSender) {
        warnings.push(
            "FIREBASE_APP_ID does not contain FIREBASE_MESSAGING_SENDER_ID — likely copied from a different Firebase project."
        );
    }

    const vapidFormatValid =
        !vapidKey ? false : /^B[A-Za-z0-9_-]{80,100}$/.test(vapidKey);
    if (vapidKey && !vapidFormatValid) {
        warnings.push(
            `FIREBASE_VAPID_KEY format looks invalid (len=${vapidKey.length}, startsWith="${vapidKey.slice(0, 1)}"). It must be the Firebase Cloud Messaging Web Push *public* key starting with "B" (~87 chars).`
        );
    }

    const normalizedProdUrl = normalizeBaseUrl(prodUrlRaw);
    const productionUrlValid = Boolean(normalizedProdUrl && isValidHttpsUrl(normalizedProdUrl));
    if (prodUrlRaw && !productionUrlValid) {
        warnings.push("PRODUCTION_URL does not look like a valid HTTPS domain.");
    }

    return {
        ready,
        projectId: firebaseProjectId || null,
        error: ready ? null : (firebaseInitError || "FIREBASE_SERVICE_ACCOUNT is not set"),
        productionUrlSet: Boolean(prodUrlRaw),
        productionUrlValid,
        webPushConfigured: webCfg.configured,
        webPushMissingKeys: missingWebKeys,
        webPushDiagnostics: {
            projectIdsMatch,
            appIdMatchesSender,
            vapidFormatValid,
            vapidKeyLength: vapidKey.length,
            productionUrlValid,
            warnings,
        },
    };
}

/**
 * Classifies FCM tokens into Android (`userModel.fcmToken`) vs Web (`userModel.webFcmTokens`)
 * and writes an immutable delivery log entry off the hot path.
 */
async function recordPushDelivery({
    type = "msg",
    title = "",
    message = "",
    redirectUrl = "",
    isHeadsUp = false,
    deliveredTokens = [],
    failedTokens = [],
    failedDetails = [],
    staleCount = 0,
    errorSummary = "",
}) {
    const cleanDelivered = Array.isArray(deliveredTokens) ? deliveredTokens.filter(Boolean) : [];
    const cleanFailed = Array.isArray(failedTokens) ? failedTokens.filter(Boolean) : [];
    const allTokens = [...new Set([...cleanDelivered, ...cleanFailed])];
    if (!allTokens.length) return;

    const failErrByToken = new Map();
    if (Array.isArray(failedDetails)) {
        for (const item of failedDetails) {
            if (!item || !item.token) continue;
            const label = item.code && item.message && item.message !== item.code
                ? `${item.code}: ${item.message}`
                : (item.code || item.message || "send-failed");
            failErrByToken.set(item.token, String(label).slice(0, 140));
        }
    }

    try {
        const androidSet = new Set();
        const webSet = new Set();
        const users = await userModel
            .find(
                {
                    $or: [
                        { fcmToken: { $in: allTokens } },
                        { webFcmTokens: { $in: allTokens } },
                    ],
                },
                { _id: 0, fcmToken: 1, webFcmTokens: 1 },
            )
            .lean();

        for (const u of users) {
            if (typeof u.fcmToken === "string" && u.fcmToken.trim()) {
                androidSet.add(u.fcmToken.trim());
            }
            if (Array.isArray(u.webFcmTokens)) {
                for (const wt of u.webFcmTokens) {
                    if (typeof wt === "string" && wt.trim()) {
                        webSet.add(wt.trim());
                    }
                }
            }
        }

        // Check webSet BEFORE androidSet because browser-only users may have their
        // web token mirrored into fcmToken by /fcmTokenUpdater.
        let androidDelivered = 0;
        let webDelivered = 0;
        let unknownDelivered = 0;
        for (const t of cleanDelivered) {
            if (webSet.has(t)) webDelivered += 1;
            else if (androidSet.has(t)) androidDelivered += 1;
            else unknownDelivered += 1;
        }

        let androidFailed = 0;
        let webFailed = 0;
        let unknownFailed = 0;
        const androidErrCounts = new Map();
        const webErrCounts = new Map();
        const allErrCounts = new Map();
        const bumpErr = (map, label) => {
            const key = String(label || "unknown").slice(0, 120);
            map.set(key, (map.get(key) || 0) + 1);
        };
        const summarizeMap = (map) =>
            [...map.entries()]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 3)
                .map(([msg, count]) => `${msg} (${count})`)
                .join(" | ");

        for (const t of cleanFailed) {
            const errLabel = failErrByToken.get(t) || errorSummary || "send-failed";
            bumpErr(allErrCounts, errLabel);
            if (webSet.has(t)) {
                webFailed += 1;
                bumpErr(webErrCounts, errLabel);
            } else if (androidSet.has(t)) {
                androidFailed += 1;
                bumpErr(androidErrCounts, errLabel);
            } else {
                unknownFailed += 1;
            }
        }

        const androidErrorSummary = summarizeMap(androidErrCounts).slice(0, 240);
        const webErrorSummary = summarizeMap(webErrCounts).slice(0, 240);
        const errorBreakdown = [
            ...[...webErrCounts.entries()].map(([msg, c]) => `web: ${msg} (${c})`),
            ...[...androidErrCounts.entries()].map(([msg, c]) => `android: ${msg} (${c})`),
        ].slice(0, 8);

        if (webFailed > 0) {
            console.error(
                `[PUSH] Web Push failure breakdown (${webFailed} failed / ${webDelivered} ok): ${webErrorSummary || errorSummary || "unknown"}`
            );
        }

        const resolvedSummary = String(
            webErrorSummary
                ? `web: ${webErrorSummary}`
                : (androidErrorSummary ? `android: ${androidErrorSummary}` : (errorSummary || summarizeMap(allErrCounts)))
        ).slice(0, 200);

        await PushDeliveryLog.create({
            type: String(type || "msg").slice(0, 24),
            title: String(title || "").slice(0, 160),
            message: String(message || "").slice(0, 260),
            redirectUrl: String(redirectUrl || "").slice(0, 300),
            isHeadsUp: Boolean(isHeadsUp),
            totalTokens: cleanDelivered.length + cleanFailed.length,
            sentCount: cleanDelivered.length,
            failureCount: cleanFailed.length,
            staleCount: Number(staleCount || 0),
            androidTargeted: androidDelivered + androidFailed,
            androidDelivered,
            androidFailed,
            webTargeted: webDelivered + webFailed,
            webDelivered,
            webFailed,
            unknownDelivered,
            unknownFailed,
            errorSummary: resolvedSummary,
            androidErrorSummary,
            webErrorSummary,
            errorBreakdown,
        });
    } catch (logErr) {
        console.warn("[pushNotificationService] delivery log warning:", logErr.message);
    }
}

function normalizeImages(images, appUrl = process.env.PRODUCTION_URL) {
    const rawList = Array.isArray(images)
        ? images
        : (typeof images === 'string' ? [images] : []);

    const seen = new Set();
    const result = [];
    const base = appUrl ? `https://${String(appUrl).replace(/^https?:\/\//, "").replace(/\/$/, "")}` : "";

    for (const item of rawList) {
        if (typeof item !== 'string') continue;
        let trimmed = item.trim();
        if (!trimmed) continue;
        if (trimmed.startsWith("/") && base) {
            trimmed = `${base}${trimmed}`;
        }
        if (!/^https?:\/\//i.test(trimmed)) continue;
        if (!seen.has(trimmed)) {
            seen.add(trimmed);
            result.push(trimmed);
        }
    }
    return result;
}

function getFirebasePublicConfig() {
    let projectId = String(process.env.FIREBASE_PROJECT_ID || "").trim();
    if (!projectId && process.env.FIREBASE_SERVICE_ACCOUNT) {
        const { parsed } = parseServiceAccountValue(process.env.FIREBASE_SERVICE_ACCOUNT);
        projectId = String(parsed?.project_id || "").trim();
    }

    const firebaseConfig = {
        apiKey: String(process.env.FIREBASE_API_KEY || "").trim(),
        authDomain: String(process.env.FIREBASE_AUTH_DOMAIN || "").trim() || (projectId ? `${projectId}.firebaseapp.com` : ""),
        projectId,
        storageBucket: String(process.env.FIREBASE_STORAGE_BUCKET || "").trim() || (projectId ? `${projectId}.appspot.com` : ""),
        messagingSenderId: String(process.env.FIREBASE_MESSAGING_SENDER_ID || "").trim(),
        appId: String(process.env.FIREBASE_APP_ID || "").trim(),
    };

    const vapidKey = String(process.env.FIREBASE_VAPID_KEY || "").trim();
    const configured = Boolean(
        firebaseConfig.apiKey &&
        firebaseConfig.projectId &&
        firebaseConfig.messagingSenderId &&
        firebaseConfig.appId &&
        vapidKey
    );

    return {
        configured,
        firebaseConfig,
        vapidKey,
    };
}

function getActivePushProjectMeta() {
    ensureFirebaseReady();
    const webCfg = getFirebasePublicConfig();
    return {
        projectId: String(firebaseProjectId || webCfg.firebaseConfig.projectId || "").trim(),
        senderId: String(webCfg.firebaseConfig.messagingSenderId || "").trim(),
    };
}

function getUserPushTokens(userDoc) {
    if (!userDoc) return [];
    const raw = [];
    if (typeof userDoc === "string") {
        raw.push(userDoc);
    } else {
        if (typeof userDoc.fcmToken === "string") raw.push(userDoc.fcmToken);
        if (Array.isArray(userDoc.webFcmTokens)) raw.push(...userDoc.webFcmTokens);
    }
    const seen = new Set();
    const out = [];
    for (const item of raw) {
        if (typeof item !== "string") continue;
        const clean = item.trim();
        if (!clean || clean === "null" || clean === "undefined" || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

let lastUnconfiguredWarnAt = 0;
function warnIfPushUnavailable(context) {
    const now = Date.now();
    if (now - lastUnconfiguredWarnAt < 15000) return;
    lastUnconfiguredWarnAt = now;
    const reason = firebaseInitError || "FIREBASE_SERVICE_ACCOUNT is not set";
    console.warn(`[PUSH] ${context} skipped — ${reason}`);
}

function normalizeBaseUrl(rawUrl) {
    const cleaned = String(rawUrl || "")
        .trim()
        .replace(/^(?:https?:\/\/)+/i, "")
        .replace(/\/+$/, "");
    if (!cleaned || cleaned === "undefined" || cleaned === "null") {
        return "";
    }
    return `https://${cleaned}`;
}

function isValidHttpsUrl(urlStr) {
    if (typeof urlStr !== "string" || !/^https:\/\//i.test(urlStr)) return false;
    try {
        const parsed = new URL(urlStr);
        return (
            parsed.protocol === "https:" &&
            Boolean(parsed.hostname) &&
            parsed.hostname !== "undefined" &&
            parsed.hostname !== "null"
        );
    } catch {
        return false;
    }
}

function buildNotificationMessage(
    type,
    title,
    message,
    redirectUrl = "",
    isHeadsUp = false,
    images = [],
    declineUrl = "",
    messageUrl = ""
) {
    const normalizedType = String(type || "msg").trim().toLowerCase() === "call" ? "call" : "msg";
    const imageList = normalizeImages(images);
    const baseUrl = normalizeBaseUrl(process.env.PRODUCTION_URL);

    const resolveUrl = (urlStr, fallback = "/notics") => {
        const raw = String(urlStr || "")
            .trim()
            .replace(/^(https?:\/\/)+/i, (m) => (m.toLowerCase().startsWith("https") ? "https://" : "http://"));
        if (!raw || /^https?:\/\/(undefined|null)(\/|$)/i.test(raw)) {
            const pathPart = raw.replace(/^https?:\/\/(undefined|null)/i, "") || fallback;
            return baseUrl
                ? `${baseUrl}${pathPart.startsWith("/") ? "" : "/"}${pathPart}`
                : pathPart;
        }
        if (/^https?:\/\//i.test(raw)) return raw;
        return baseUrl
            ? `${baseUrl}${raw.startsWith("/") ? "" : "/"}${raw}`
            : raw;
    };

    const resolvedLink = resolveUrl(redirectUrl, "/notics");
    const isUrgent = Boolean(isHeadsUp || normalizedType === "call");

    // Exact 6 legacy string keys expected by the original MyFirebaseMessagingService.java
    // plus `images` JSON array for newer multi-image Android clients.
    const data = {
        type: normalizedType,                              // "call" or "msg"
        title: String(title || "MMUN"),                    // Heading / Caller Name
        message: String(message || ""),                    // Body text
        targetUrl: String(resolvedLink),                   // Single redirect / Accept URL
        imageUrl: imageList.length > 0 ? imageList[0] : "",// Single image string URL fallback
        priority: isUrgent ? "true" : "false",             // "true" or "false"
        images: JSON.stringify(imageList),                 // JSON array for multi-photo clients
    };

    // Only include call-action URLs when sending a call or explicitly provided
    if (normalizedType === "call" || declineUrl) {
        data.declineUrl = String(resolveUrl(declineUrl, "/notics"));
    }
    if (normalizedType === "call" || messageUrl) {
        data.messageUrl = String(resolveUrl(messageUrl, data.declineUrl || resolvedLink));
    }

    return {
        data,
        // Always use high priority on Android so Doze mode delivers onMessageReceived()
        android: {
            priority: "high",
            ttl: normalizedType === "call" ? 30000 : 86400000,
        },
        webpush: {
            headers: {
                Urgency: isUrgent ? "high" : "normal",
                TTL: normalizedType === "call" ? "30" : "86400",
            },
            ...(isValidHttpsUrl(resolvedLink) ? { fcmOptions: { link: resolvedLink } } : {}),
        },
    };
}

async function pruneStaleTokens(staleTokens) {
    if (!staleTokens || !staleTokens.length) return;
    try {
        await Promise.all([
            userModel.updateMany(
                { fcmToken: { $in: staleTokens } },
                { $set: { fcmToken: null } }
            ),
            userModel.updateMany(
                {
                    $or: [
                        { webFcmTokens: { $in: staleTokens } },
                        { "pushDevices.token": { $in: staleTokens } },
                    ],
                },
                {
                    $pull: {
                        webFcmTokens: { $in: staleTokens },
                        pushDevices: { token: { $in: staleTokens } },
                    },
                }
            ),
        ]);
    } catch (err) {
        console.warn("FCM stale token cleanup error:", err.message);
    }
}

/**
 * 🚀 PRODUCTION MMUN NOTIFICATION ENGINE (Data-Only + WebPush APNs-Ready)
 * Wakes Android's background service AND triggers Web/iOS Service Worker showNotification().
 *
 * @param {string} type - "call" (Full-screen/Ringtone/CallStyle) or "msg" (Standard)
 * @param {string|string[]} deviceToken - Target FCM token or array of tokens
 * @param {string} title - Heading / Caller Name
 * @param {string} message - Body text
 * @param {string} [redirectUrl=""] - Accept/Target URL (Optional)
 * @param {boolean} [isHeadsUp=false] - High priority flag (Automatically true for calls)
 * @param {string|string[]} [images=[]] - Single image URL string OR array of image URL strings (Caller Avatar)
 * @param {string} [declineUrl=""] - Reject/Decline URL for incoming calls (Optional)
 * @param {string} [messageUrl=""] - Quick-Reply / Open Chat URL for incoming calls (Optional)
 */
async function sendPushNotification(
    type,
    deviceToken,
    title,
    message,
    redirectUrl = "",
    isHeadsUp = false,
    images = [],
    declineUrl = "",
    messageUrl = ""
) {
    if (!ensureFirebaseReady()) {
        warnIfPushUnavailable(`sendPushNotification(title="${String(title || "").slice(0, 40)}")`);
        return false;
    }
    if (!title || !message) {
        console.warn("[PUSH] Skipped — missing title or message");
        return false;
    }

    const tokenList = Array.isArray(deviceToken)
        ? getUserPushTokens({ webFcmTokens: deviceToken })
        : (typeof deviceToken === "string" && deviceToken.trim() && deviceToken.trim() !== "null" && deviceToken.trim() !== "undefined"
            ? [deviceToken.trim()]
            : []);

    if (!tokenList.length) {
        console.warn(`[PUSH] Skipped — no valid FCM token (title="${String(title).slice(0, 40)}")`);
        return false;
    }

    if (tokenList.length > 1) {
        const res = await sendBatchPushNotification({
            type,
            tokens: tokenList,
            title,
            message,
            redirectUrl,
            isHeadsUp,
            images,
            declineUrl,
            messageUrl,
        });
        return res.sentCount > 0;
    }

    const token = tokenList[0];
    const basePayload = buildNotificationMessage(
        type,
        title,
        message,
        redirectUrl,
        isHeadsUp,
        images,
        declineUrl,
        messageUrl
    );
    const payload = { token, ...basePayload };

    try {
        console.log(
            `[PUSH] Sending push notification (type=${basePayload.data.type}, title="${String(title).slice(0, 60)}", target=${basePayload.data.targetUrl}, headsUp=${basePayload.data.priority})`
        );
        const response = await admin.messaging().send(payload);
        console.log(
            `[PUSH] Push notification sent (type=${basePayload.data.type}, title="${String(title).slice(0, 60)}", id=${response})`
        );
        recordPushDelivery({
            type,
            title,
            message,
            redirectUrl,
            isHeadsUp,
            deliveredTokens: [token],
        });
        return true;
    } catch (error) {
        const isStale = isStaleTokenError(error);
        await recordPushDelivery({
            type,
            title,
            message,
            redirectUrl,
            isHeadsUp,
            failedTokens: [token],
            failedDetails: [{ token, code: error?.code || "", message: error?.message || "send-failed" }],
            staleCount: isStale ? 1 : 0,
            errorSummary: error?.code || error?.message || "send-failed",
        });
        if (isStale) {
            await pruneStaleTokens([token]);
        }
        console.error(
            `[PUSH] Failed to send push notification (type=${basePayload.data.type}, code=${error?.code || "unknown"}, error=${error.message})`
        );
        return false;
    }
}

/**
 * Sends one notification payload to up to N device tokens in 500-token multicast batches.
 * Automatically deduplicates tokens and prunes unregistered/invalid FCM tokens in bulk.
 */
async function sendBatchPushNotification({
    type = "msg",
    tokens = [],
    title,
    message,
    redirectUrl = "",
    isHeadsUp = false,
    images = [],
    declineUrl = "",
    messageUrl = "",
}) {
    if (!ensureFirebaseReady()) {
        const reason = firebaseInitError || "FIREBASE_SERVICE_ACCOUNT is not set";
        warnIfPushUnavailable(`sendBatchPushNotification(title="${String(title || "").slice(0, 40)}")`);
        return {
            sentCount: 0,
            failureCount: 0,
            totalTokens: 0,
            staleCount: 0,
            deliveredTokens: [],
            error: reason,
            errorCodes: ["firebase-not-configured"],
        };
    }
    if (!title || !message) {
        console.warn("[PUSH] Batch skipped — missing title or message");
        return {
            sentCount: 0,
            failureCount: 0,
            totalTokens: 0,
            staleCount: 0,
            deliveredTokens: [],
            error: "Missing push title or message",
            errorCodes: ["missing-content"],
        };
    }

    const uniqueTokens = [];
    const seen = new Set();
    for (const raw of tokens) {
        if (typeof raw !== 'string') continue;
        const t = raw.trim();
        if (t && t !== "null" && t !== "undefined" && !seen.has(t)) {
            seen.add(t);
            uniqueTokens.push(t);
        }
    }

    if (!uniqueTokens.length) {
        console.warn(`[PUSH] Batch skipped — no valid FCM tokens (title="${String(title).slice(0, 40)}")`);
        return {
            sentCount: 0,
            failureCount: 0,
            totalTokens: 0,
            staleCount: 0,
            deliveredTokens: [],
            error: "No valid registered FCM tokens",
            errorCodes: ["no-valid-tokens"],
        };
    }

    const basePayload = buildNotificationMessage(
        type,
        title,
        message,
        redirectUrl,
        isHeadsUp,
        images,
        declineUrl,
        messageUrl
    );
    const staleTokens = [];
    const deliveredTokens = [];
    const failedTokens = [];
    const failedDetails = [];
    const errorCodesSet = new Set();
    let firstError = "";
    let sentCount = 0;
    let failureCount = 0;

    console.log(
        `[PUSH] Sending push notification batch (type=${basePayload.data.type}, title="${String(title).slice(0, 60)}", tokens=${uniqueTokens.length}, target=${basePayload.data.targetUrl}, headsUp=${basePayload.data.priority})`
    );

    for (let i = 0; i < uniqueTokens.length; i += FCM_MULTICAST_LIMIT) {
        const chunk = uniqueTokens.slice(i, i + FCM_MULTICAST_LIMIT);
        try {
            const batchRes = await admin.messaging().sendEachForMulticast({
                tokens: chunk,
                ...basePayload,
            });
            sentCount += batchRes.successCount;
            failureCount += batchRes.failureCount;

            batchRes.responses.forEach((resp, idx) => {
                if (resp.success) {
                    deliveredTokens.push(chunk[idx]);
                } else {
                    failedTokens.push(chunk[idx]);
                    const errCode = resp.error?.code || "";
                    const errMsg = resp.error?.message || "";
                    failedDetails.push({ token: chunk[idx], code: errCode, message: errMsg });
                    if (errCode) errorCodesSet.add(errCode);
                    if (!firstError && (errCode || errMsg)) {
                        firstError = errCode && errMsg && errMsg !== errCode
                            ? `${errCode}: ${errMsg}`
                            : (errCode || errMsg);
                    }
                    if (isStaleTokenError(resp.error)) {
                        staleTokens.push(chunk[idx]);
                    }
                }
            });
        } catch (err) {
            failureCount += chunk.length;
            failedTokens.push(...chunk);
            const errCode = err?.code || "batch-error";
            const errMsg = err?.message || errCode;
            for (const t of chunk) {
                failedDetails.push({ token: t, code: errCode, message: errMsg });
            }
            errorCodesSet.add(errCode);
            if (!firstError) firstError = errMsg;
            console.error("[PUSH] Multicast batch error:", err.message);
        }
    }

    if (sentCount > 0) {
        const errNote = failureCount > 0 && firstError ? `, firstError=${firstError}` : "";
        console.log(
            `[PUSH] Push notification sent (sent=${sentCount}/${uniqueTokens.length}, failed=${failureCount}, stale=${staleTokens.length}${errNote}, type=${basePayload.data.type}, title="${String(title).slice(0, 60)}")`
        );
    } else {
        console.error(
            `[PUSH] Failed to send push notification batch (sent=0/${uniqueTokens.length}, failed=${failureCount}, stale=${staleTokens.length}, error=${firstError || "unknown"})`
        );
    }

    // Record channel classification BEFORE pruning stale tokens so pruned tokens
    // are accurately attributed to Android vs Web instead of becoming "unknown".
    await recordPushDelivery({
        type,
        title,
        message,
        redirectUrl,
        isHeadsUp,
        deliveredTokens,
        failedTokens,
        failedDetails,
        staleCount: staleTokens.length,
        errorSummary: firstError,
    });

    if (staleTokens.length) {
        await pruneStaleTokens(staleTokens);
    }

    return {
        sentCount,
        failureCount,
        totalTokens: uniqueTokens.length,
        staleCount: staleTokens.length,
        deliveredTokens,
        error: firstError || "",
        errorCodes: [...errorCodesSet].slice(0, 5),
    };
}

export {
    sendPushNotification,
    sendBatchPushNotification,
    normalizeImages,
    getUserPushTokens,
    getFirebasePublicConfig,
    getActivePushProjectMeta,
    isFirebasePushReady,
    getFirebasePushStatus,
};

/*
================================================================================
📘 REFERENCE GUIDE & PAYLOAD EXAMPLES
================================================================================

1. INCOMING VOICE/VIDEO CALL (Full-Screen + Ringtone + Accept/Decline/Message):
   sendPushNotification(
       "call",
       receiverTokens,
       "John Doe",
       "Incoming video call...",
       `https://${APP_URL}/call/accept/room123`,     // targetUrl (Accept button)
       true,                                         // isHeadsUp
       "https://mmun.rickdeazer.com/uploads/john.jpg", // Caller Avatar
       `https://${APP_URL}/call/decline/room123`,    // declineUrl (Decline button)
       `https://${APP_URL}/chats/john`               // messageUrl (Message button)
   );

2. STANDARD NOTIFICATION WITH A SINGLE IMAGE:
   sendPushNotification(
       "msg",
       token3,
       `${username} liked your photo`,
       `${message}`,
       `https://${APP_URL}/modern/${username}`,
       false,
       "https://mmun.rickdeazer.com/uploads/photo1.jpg"
   );

3. HEADS-UP NOTIFICATION WITH MULTIPLE IMAGES (Auto-Collage on Android):
   sendPushNotification(
       "msg",
       token3,
       `${username} added 3 new photos`,
       `${message}`,
       `https://${APP_URL}/post/123`,
       true,
       [
           "https://mmun.rickdeazer.com/uploads/photo1.jpg",
           "https://mmun.rickdeazer.com/uploads/photo2.jpg",
           "https://mmun.rickdeazer.com/uploads/photo3.jpg"
       ]
   );
*/