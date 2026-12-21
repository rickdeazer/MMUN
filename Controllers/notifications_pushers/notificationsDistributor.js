import { Arena, Posts, userModel } from "../../models/models.js";
import { sendBatchPushNotification, getUserPushTokens } from "../pushNotificationService.js";

const AUTHOR_BURST_MS = 15 * 60 * 1000; // 15 min anti-burst per author for Posts
const recentAuthorBroadcast = new Map();

function truncateText(text, maxLen = 120) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

function getBaseUrl() {
  const raw = process.env.PRODUCTION_URL || "";
  if (!raw) return "";
  return `https://${String(raw).replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
}

function formatArenaDateShort(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function extractPostImages(post) {
  const mediaLinks = Array.isArray(post?.mediaLinks) ? post.mediaLinks : [];
  const mediaTypes = Array.isArray(post?.mediaTypes) ? post.mediaTypes : [];
  const mediaPosters = Array.isArray(post?.mediaPosters) ? post.mediaPosters : [];
  const imgs = mediaLinks.filter((url, idx) => {
    if (!url || typeof url !== "string") return false;
    return mediaTypes[idx] !== "video";
  });
  if (imgs.length) return imgs;
  const posters = mediaPosters.filter((url) => url && typeof url === "string");
  if (posters.length) return posters;
  return post?.fromPic ? [post.fromPic] : [];
}

function extractArenaImages(arena) {
  const imgs = Array.isArray(arena?.images) && arena.images.length
    ? arena.images.filter(Boolean)
    : arena?.image
      ? [arena.image]
      : [];
  if (imgs.length) return imgs;
  return arena?.hostPic ? [arena.hostPic] : [];
}

/**
 * Streams eligible push tokens from MongoDB in batches of 500 using a cursor
 * so memory stays O(1) and FCM traffic uses O(users / 500) multicast requests.
 */
export async function streamMarketingNotification({
  title,
  message,
  redirectUrl = "",
  isHeadsUp = false,
  images = [],
  excludeUsernames = [],
  cooldownMs = 0,
  skipActiveMinutes = 0,
}) {
  const now = new Date();
  const query = {
    $or: [
      { fcmToken: { $type: "string", $ne: "" } },
      { "webFcmTokens.0": { $exists: true } },
    ],
  };

  const cleanExcludes = [...new Set(excludeUsernames.map((u) => String(u || "").trim()).filter(Boolean))];
  if (cleanExcludes.length) {
    query.username = { $nin: cleanExcludes };
  }

  const andClauses = [];
  if (cooldownMs > 0) {
    const cooldownCutoff = new Date(now.getTime() - cooldownMs);
    andClauses.push({
      $or: [
        { lastMarketingPushAt: null },
        { lastMarketingPushAt: { $lte: cooldownCutoff } },
      ],
    });
  }

  if (skipActiveMinutes > 0) {
    const activeCutoff = new Date(now.getTime() - skipActiveMinutes * 60 * 1000);
    andClauses.push({
      $or: [
        { lastSeen: null },
        { lastSeen: { $lte: activeCutoff } },
      ],
    });
  }

  if (andClauses.length) {
    query.$and = andClauses;
  }

  const cursor = userModel
    .find(query, { _id: 0, fcmToken: 1, webFcmTokens: 1 })
    .lean()
    .cursor({ batchSize: 500 });

  let batch = [];
  let totalSent = 0;
  let totalFailed = 0;
  let totalStale = 0;
  let totalEligible = 0;

  const flushBatch = async (tokensBatch) => {
    if (!tokensBatch.length) return;
    const res = await sendBatchPushNotification({
      type: "msg",
      tokens: tokensBatch,
      title,
      message,
      redirectUrl,
      isHeadsUp,
      images,
    });
    totalEligible += res.totalTokens;
    totalSent += res.sentCount;
    totalFailed += res.failureCount;
    totalStale += res.staleCount;

    if (res.deliveredTokens.length) {
      await userModel
        .updateMany(
          {
            $or: [
              { fcmToken: { $in: res.deliveredTokens } },
              { webFcmTokens: { $in: res.deliveredTokens } },
            ],
          },
          { $set: { lastMarketingPushAt: now } }
        )
        .catch((err) => console.warn("[MarketingPush] Timestamp update error:", err.message));
    }
  };

  for await (const doc of cursor) {
    const docTokens = getUserPushTokens(doc);
    for (const token of docTokens) {
      batch.push(token);
      if (batch.length >= 500) {
        await flushBatch(batch);
        batch = [];
      }
    }
  }

  if (batch.length) {
    await flushBatch(batch);
  }

  return {
    totalEligible,
    totalSent,
    totalFailed,
    totalStale,
  };
}

function buildCampaignFromContent(block, explicitKind) {
  if (!block) return null;
  const baseUrl = getBaseUrl();
  const isArena =
    explicitKind === "arena" ||
    (explicitKind !== "post" &&
      block.title !== undefined &&
      (block.host !== undefined || block.venue !== undefined));

  if (isArena) {
    const host = String(block.host || "MMUN").trim();
    const title = `New Arena: ${truncateText(block.title || "Campus Event", 55)}`;
    const dateStr = formatArenaDateShort(block.date);
    const meta = [block.venue, dateStr].filter(Boolean).join(" • ");
    const desc = truncateText(block.desc || block.description, 95);
    const message =
      [meta, desc].filter(Boolean).join(" — ") ||
      `${host} just created a new Arena. Tap to view and join!`;

    return {
      kind: "arena",
      docId: block._id,
      creator: host,
      title,
      message,
      redirectUrl: baseUrl ? `${baseUrl}/notics` : "/notics",
      isHeadsUp: true,
      images: extractArenaImages(block),
      cooldownMs: 0, // immediate broadcast reaches all users regardless of prior post cooldown
    };
  }

  const author = String(block.fromName || "Someone").trim();
  const images = extractPostImages(block);
  const mediaTypes = Array.isArray(block.mediaTypes) ? block.mediaTypes : [];
  const isReel = mediaTypes.some((t) => t === "video");
  const desc = truncateText(block.description, 120);
  const title = isReel
    ? `New reel from ${author}`
    : images.length > 1
      ? `${author} shared ${images.length} new photos`
      : `New post from ${author}`;
  const message =
    desc || (isReel ? "Tap to watch this new campus reel on MMUN!" : "Tap to see what's trending on MMUN right now!");
  const targetPath = isReel ? "/home/reels" : "/home";

  return {
    kind: "post",
    docId: block._id,
    creator: author,
    title,
    message,
    redirectUrl: baseUrl ? `${baseUrl}${targetPath}` : targetPath,
    isHeadsUp: false,
    images,
    cooldownMs: 2 * 60 * 60 * 1000, // max 1 immediate post/reel push per 2 hours per user
  };
}

/**
 * Intelligent real-time marketing broadcaster for new Posts and Arenas.
 * Runs asynchronously without blocking the HTTP response.
 */
const distributeAnnouncementToAll = (block, options = {}) => {
  if (!block) return;

  setImmediate(async () => {
    try {
      const campaign = buildCampaignFromContent(block, options.kind);
      if (!campaign) return;

      // Prevent the same author from spamming everyone with rapid consecutive Posts
      if (campaign.kind === "post" && campaign.creator) {
        const lastAt = recentAuthorBroadcast.get(campaign.creator) || 0;
        if (Date.now() - lastAt < AUTHOR_BURST_MS) {
          return;
        }
        if (recentAuthorBroadcast.size > 500) {
          recentAuthorBroadcast.clear();
        }
        recentAuthorBroadcast.set(campaign.creator, Date.now());
      }

      const shouldIncludeCreator =
        typeof options.includeCreator === "boolean"
          ? options.includeCreator
          : campaign.kind === "arena";
      const excludeUsernames = shouldIncludeCreator
        ? []
        : campaign.creator
          ? [campaign.creator]
          : [];
      const cooldownMs =
        typeof options.cooldownMs === "number" ? options.cooldownMs : campaign.cooldownMs;

      const stats = await streamMarketingNotification({
        title: campaign.title,
        message: campaign.message,
        redirectUrl: campaign.redirectUrl,
        isHeadsUp: campaign.isHeadsUp,
        images: campaign.images,
        excludeUsernames,
        cooldownMs,
      });

      console.log(
        `[MarketingPush] ${campaign.kind} broadcast: ${stats.totalSent}/${stats.totalEligible} sent (failed: ${stats.totalFailed}, stale: ${stats.totalStale})`
      );

      if (stats.totalSent > 0 && campaign.docId) {
        const TargetModel = campaign.kind === "arena" ? Arena : Posts;
        await TargetModel.updateOne(
          { _id: campaign.docId },
          { $set: { marketingNotifiedAt: new Date() } }
        ).catch(() => {});
      }
    } catch (err) {
      console.error("[MarketingPush] distributeAnnouncementToAll error:", err.message);
    }
  });
};

export default distributeAnnouncementToAll;