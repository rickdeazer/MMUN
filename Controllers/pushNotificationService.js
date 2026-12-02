import admin from 'firebase-admin';
import { userModel } from '../models/models.js';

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

function buildNotificationMessage(type, title, message, redirectUrl = "", isHeadsUp = false, images = []) {
    const imageList = normalizeImages(images);
    return {
        data: {
            type: String(type),
            title: String(title),
            message: String(message),
            targetUrl: String(redirectUrl || ""),
            priority: String(Boolean(isHeadsUp)),
            imageUrl: imageList.length > 0 ? imageList[0] : "",
            images: JSON.stringify(imageList)
        },
        android: {
            priority: isHeadsUp ? "high" : "normal"
        }
    };
}

async function pruneStaleTokens(staleTokens) {
    if (!staleTokens || !staleTokens.length) return;
    try {
        await userModel.updateMany(
            { fcmToken: { $in: staleTokens } },
            { $set: { fcmToken: null } }
        );
    } catch (err) {
        console.warn("FCM stale token cleanup error:", err.message);
    }
}

/**
 * 🚀 PRODUCTION MMUN NOTIFICATION ENGINE (Data-Only Version)
 * Wakes the app's background service to handle custom logic (Calls vs. Msgs).
 * 
 * @param {string} type - "call" (Full-screen/Ringtone) or "msg" (Standard)
 * @param {string} deviceToken - Target FCM token
 * @param {string} title - Heading
 * @param {string} message - Body
 * @param {string} [redirectUrl=""] - WebView link (Optional)
 * @param {boolean} [isHeadsUp=false] - High priority flag
 * @param {string|string[]} [images=[]] - Single image URL string OR array of image URL strings
 */
async function sendPushNotification(type, deviceToken, title, message, redirectUrl = "", isHeadsUp = false, images = []) {
    if (!firebaseReady) {
        return false;
    }
    const token = typeof deviceToken === 'string' ? deviceToken.trim() : "";
    if (!token || !title || !message) {
        return false;
    }

    const basePayload = buildNotificationMessage(type, title, message, redirectUrl, isHeadsUp, images);
    const payload = { token, ...basePayload };

    try {
        const response = await admin.messaging().send(payload);
        console.log(`✅ [${String(type).toUpperCase()}] Data-Notification Sent! ID:`, response);
        return true;
    } catch (error) {
        if (STALE_TOKEN_CODES.has(error?.code)) {
            pruneStaleTokens([token]);
        }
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
}) {
    if (!firebaseReady || !title || !message) {
        return { sentCount: 0, failureCount: 0, totalTokens: 0, staleCount: 0, deliveredTokens: [] };
    }

    const uniqueTokens = [];
    const seen = new Set();
    for (const raw of tokens) {
        if (typeof raw !== 'string') continue;
        const t = raw.trim();
        if (t && !seen.has(t)) {
            seen.add(t);
            uniqueTokens.push(t);
        }
    }

    if (!uniqueTokens.length) {
        return { sentCount: 0, failureCount: 0, totalTokens: 0, staleCount: 0, deliveredTokens: [] };
    }

    const basePayload = buildNotificationMessage(type, title, message, redirectUrl, isHeadsUp, images);
    const staleTokens = [];
    const deliveredTokens = [];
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
                } else if (STALE_TOKEN_CODES.has(resp.error?.code)) {
                    staleTokens.push(chunk[idx]);
                }
            });
        } catch (err) {
            failureCount += chunk.length;
            console.error("FCM multicast batch error:", err.message);
        }
    }

    if (staleTokens.length) {
        await pruneStaleTokens(staleTokens);
    }

    return {
        sentCount,
        failureCount,
        totalTokens: uniqueTokens.length,
        staleCount: staleTokens.length,
        deliveredTokens,
    };
}

export { sendPushNotification, sendBatchPushNotification, normalizeImages };
/*
STRUCTURE:

CALLING WITH A SINGLE IMAGE:
sendPushNotification(
    "msg",
    token3, 
    `${username} liked your photo`, 
    `${message}`, 
    `https://${APP_URL}/modern/${username}`,
    false, // isHeadsUp
    "https://mmun.rickdeazer.com/uploads/photo1.jpg" // Single image URL string
);

CALLING WITH MUTLTIPLE IMAGES:
sendPushNotification(
    "msg",
     token3, 
    `${username} added 3 new photos`, 
    `${message}`, 
    `https://${APP_URL}/post/123`,
    true, // isHeadsUp
    [
        "https://mmun.rickdeazer.com/uploads/photo1.jpg",
        "https://mmun.rickdeazer.com/uploads/photo2.jpg",
        "https://mmun.rickdeazer.com/uploads/photo3.jpg"
    ] // Array of image URLs
);

*/