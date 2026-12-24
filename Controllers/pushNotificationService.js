import admin from 'firebase-admin';
import { PushDeliveryLog, userModel } from '../models/models.js';

let firebaseReady = false;
try {
    if (process.env.FIREBASE_SERVICE_ACCOUNT) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
        if (!admin.apps.length) {
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
        }
        firebaseReady = true;
    } else {
        console.warn("FIREBASE_SERVICE_ACCOUNT not set — push notifications disabled");
    }
} catch (err) {
    console.warn("Invalid FIREBASE_SERVICE_ACCOUNT — push notifications disabled:", err.message);
}

const FCM_MULTICAST_LIMIT = 500;
const STALE_TOKEN_CODES = new Set([
    "messaging/registration-token-not-registered",
    "messaging/invalid-registration-token",
]);

function isFirebasePushReady() {
    return Boolean(firebaseReady);
}

/**
 * Classifies FCM tokens into Android (`userModel.fcmToken`) vs Web (`userModel.webFcmTokens`)
 * and writes an immutable delivery log entry off the hot path.
 */
function recordPushDelivery({
    type = "msg",
    title = "",
    message = "",
    redirectUrl = "",
    isHeadsUp = false,
    deliveredTokens = [],
    failedTokens = [],
    staleCount = 0,
    errorSummary = "",
}) {
    const cleanDelivered = Array.isArray(deliveredTokens) ? deliveredTokens.filter(Boolean) : [];
    const cleanFailed = Array.isArray(failedTokens) ? failedTokens.filter(Boolean) : [];
    const allTokens = [...new Set([...cleanDelivered, ...cleanFailed])];
    if (!allTokens.length) return;

    setImmediate(async () => {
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

            let androidDelivered = 0;
            let webDelivered = 0;
            let unknownDelivered = 0;
            for (const t of cleanDelivered) {
                if (androidSet.has(t)) androidDelivered += 1;
                else if (webSet.has(t)) webDelivered += 1;
                else unknownDelivered += 1;
            }

            let androidFailed = 0;
            let webFailed = 0;
            let unknownFailed = 0;
            for (const t of cleanFailed) {
                if (androidSet.has(t)) androidFailed += 1;
                else if (webSet.has(t)) webFailed += 1;
                else unknownFailed += 1;
            }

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
                errorSummary: String(errorSummary || "").slice(0, 200),
            });
        } catch (logErr) {
            console.warn("[pushNotificationService] delivery log warning:", logErr.message);
        }
    });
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
        try {
            const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
            projectId = String(parsed?.project_id || "").trim();
        } catch {
            // ignore invalid service account json here
        }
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
    if (now - lastUnconfiguredWarnAt < 60000) return;
    lastUnconfiguredWarnAt = now;
    console.warn(`[pushNotificationService] ${context} skipped — FIREBASE_SERVICE_ACCOUNT is not configured or invalid.`);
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
    const baseUrl = process.env.PRODUCTION_URL
        ? `https://${String(process.env.PRODUCTION_URL).replace(/^https?:\/\//, "").replace(/\/$/, "")}`
        : "";

    const resolveUrl = (urlStr, fallback = "/notics") => {
        if (!urlStr) return baseUrl ? `${baseUrl}${fallback}` : fallback;
        if (/^https?:\/\//i.test(String(urlStr))) return String(urlStr);
        return baseUrl
            ? `${baseUrl}${String(urlStr).startsWith("/") ? "" : "/"}${String(urlStr)}`
            : String(urlStr);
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
            ...(/^https:\/\//i.test(resolvedLink) ? { fcmOptions: { link: resolvedLink } } : {}),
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
                { webFcmTokens: { $in: staleTokens } },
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
    if (!firebaseReady) {
        warnIfPushUnavailable("sendPushNotification");
        return false;
    }
    if (!title || !message) {
        return false;
    }

    const tokenList = Array.isArray(deviceToken)
        ? getUserPushTokens({ webFcmTokens: deviceToken })
        : (typeof deviceToken === "string" && deviceToken.trim() && deviceToken.trim() !== "null" && deviceToken.trim() !== "undefined"
            ? [deviceToken.trim()]
            : []);

    if (!tokenList.length) {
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
        const response = await admin.messaging().send(payload);
        console.log(`✅ [${String(type).toUpperCase()}] Data-Notification Sent! ID:`, response);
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
        const isStale = STALE_TOKEN_CODES.has(error?.code);
        if (isStale) {
            pruneStaleTokens([token]);
        }
        recordPushDelivery({
            type,
            title,
            message,
            redirectUrl,
            isHeadsUp,
            failedTokens: [token],
            staleCount: isStale ? 1 : 0,
            errorSummary: error?.code || error?.message || "send-failed",
        });
        console.error("FCM error: ❌ Failed to send:", error.message);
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
    if (!firebaseReady) {
        warnIfPushUnavailable("sendBatchPushNotification");
        return { sentCount: 0, failureCount: 0, totalTokens: 0, staleCount: 0, deliveredTokens: [] };
    }
    if (!title || !message) {
        return { sentCount: 0, failureCount: 0, totalTokens: 0, staleCount: 0, deliveredTokens: [] };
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
        return { sentCount: 0, failureCount: 0, totalTokens: 0, staleCount: 0, deliveredTokens: [] };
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
    let firstError = "";
    let sentCount = 0;
    let failureCount = 0;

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
                    if (!firstError && (resp.error?.code || resp.error?.message)) {
                        firstError = resp.error.code || resp.error.message;
                    }
                    if (STALE_TOKEN_CODES.has(resp.error?.code)) {
                        staleTokens.push(chunk[idx]);
                    }
                }
            });
        } catch (err) {
            failureCount += chunk.length;
            failedTokens.push(...chunk);
            if (!firstError) firstError = err.message || "batch-error";
            console.error("FCM multicast batch error:", err.message);
        }
    }

    if (staleTokens.length) {
        await pruneStaleTokens(staleTokens);
    }

    recordPushDelivery({
        type,
        title,
        message,
        redirectUrl,
        isHeadsUp,
        deliveredTokens,
        failedTokens,
        staleCount: staleTokens.length,
        errorSummary: firstError,
    });

    return {
        sentCount,
        failureCount,
        totalTokens: uniqueTokens.length,
        staleCount: staleTokens.length,
        deliveredTokens,
    };
}

export {
    sendPushNotification,
    sendBatchPushNotification,
    normalizeImages,
    getUserPushTokens,
    getFirebasePublicConfig,
    isFirebasePushReady,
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