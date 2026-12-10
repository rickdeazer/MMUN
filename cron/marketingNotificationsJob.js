import cron from "node-cron";
import mongoose from "mongoose";
import { Arena, Posts } from "../models/models.js";
import { streamMarketingNotification } from "../Controllers/notifications_pushers/notificationsDistributor.js";
import {
  dispatchEveningDinnerTmtPrompt,
  dispatchSitCompanionshipPrompt,
} from "../Controllers/noticspagecontroller.js";

const CRON_USER_COOLDOWN_MS = 6 * 60 * 60 * 1000; // 6 hours between scheduled marketing pushes
const SKIP_ACTIVE_MINUTES = 20;
let isRunning = false;

function getNairobiHour() {
  try {
    const str = new Date().toLocaleString("en-US", {
      timeZone: "Africa/Nairobi",
      hour12: false,
      hour: "2-digit",
    });
    return parseInt(str, 10);
  } catch {
    return new Date().getUTCHours() + 3;
  }
}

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

function formatArenaDate(val) {
  if (!val) return "";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

async function pickSmartMarketingTarget() {
  const now = new Date();
  const in48h = new Date(now.getTime() + 48 * 60 * 60 * 1000);
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const baseUrl = getBaseUrl();

  // 1. Upcoming Arenas in the next 48 hours not yet promoted
  const upcomingArenas = await Arena.find(
    {
      marketingNotifiedAt: null,
      date: { $gte: now, $lte: in48h },
    },
    {
      _id: 1,
      title: 1,
      desc: 1,
      venue: 1,
      date: 1,
      images: 1,
      image: 1,
      host: 1,
      hostPic: 1,
      attendees: 1,
      inspiredBy: 1,
    }
  )
    .sort({ date: 1 })
    .limit(5)
    .lean();

  if (upcomingArenas.length) {
    upcomingArenas.sort(
      (a, b) =>
        (b.attendees?.length || 0) + (b.inspiredBy?.length || 0) -
        ((a.attendees?.length || 0) + (a.inspiredBy?.length || 0))
    );
    const arena = upcomingArenas[0];
    const imgs = Array.isArray(arena.images) && arena.images.length
      ? arena.images.filter(Boolean)
      : arena.image
        ? [arena.image]
        : arena.hostPic
          ? [arena.hostPic]
          : [];
    const when = formatArenaDate(arena.date);
    const meta = [arena.venue, when].filter(Boolean).join(" • ");
    const desc = truncateText(arena.desc, 95);

    return {
      Model: Arena,
      docId: arena._id,
      title: `Coming Up: ${truncateText(arena.title, 55)}`,
      message: [meta, desc].filter(Boolean).join(" — ") || "Don't miss this upcoming Arena on MMUN!",
      redirectUrl: baseUrl ? `${baseUrl}/notics` : "/notics",
      isHeadsUp: true,
      images: imgs,
      excludeUsernames: [arena.host, ...(arena.attendees || [])].filter(Boolean),
    };
  }

  // 2. Un-promoted Arena created in last 24h
  const recentArenas = await Arena.find(
    {
      marketingNotifiedAt: null,
      createdAt: { $gte: last24h },
    },
    {
      _id: 1,
      title: 1,
      desc: 1,
      venue: 1,
      date: 1,
      images: 1,
      image: 1,
      host: 1,
      hostPic: 1,
      attendees: 1,
      inspiredBy: 1,
    }
  )
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  if (recentArenas.length) {
    recentArenas.sort(
      (a, b) =>
        (b.attendees?.length || 0) + (b.inspiredBy?.length || 0) -
        ((a.attendees?.length || 0) + (a.inspiredBy?.length || 0))
    );
    const arena = recentArenas[0];
    const imgs = Array.isArray(arena.images) && arena.images.length
      ? arena.images.filter(Boolean)
      : arena.image
        ? [arena.image]
        : arena.hostPic
          ? [arena.hostPic]
          : [];
    const desc = truncateText(arena.desc, 100);
    return {
      Model: Arena,
      docId: arena._id,
      title: `Trending Arena: ${truncateText(arena.title, 50)}`,
      message:
        [arena.venue, desc].filter(Boolean).join(" — ") ||
        `Check out ${arena.host || "this"} Arena on MMUN!`,
      redirectUrl: baseUrl ? `${baseUrl}/notics` : "/notics",
      isHeadsUp: true,
      images: imgs,
      excludeUsernames: [arena.host, ...(arena.attendees || [])].filter(Boolean),
    };
  }

  // 3. Un-promoted Post from last 24h (pick highest engagement / descriptive post)
  const recentPosts = await Posts.find(
    {
      marketingNotifiedAt: null,
      date: { $gte: last24h },
    },
    {
      _id: 1,
      fromName: 1,
      fromPic: 1,
      description: 1,
      mediaLinks: 1,
      mediaTypes: 1,
      likes: 1,
    }
  )
    .sort({ likes: -1, date: -1 })
    .limit(10)
    .lean();

  if (recentPosts.length) {
    const chosen =
      recentPosts.find((p) => String(p.description || "").trim().length > 10) ||
      recentPosts[0];
    const mediaLinks = Array.isArray(chosen.mediaLinks) ? chosen.mediaLinks : [];
    const mediaTypes = Array.isArray(chosen.mediaTypes) ? chosen.mediaTypes : [];
    const imgs = mediaLinks.filter((url, idx) => url && mediaTypes[idx] !== "video");
    if (!imgs.length && chosen.fromPic) imgs.push(chosen.fromPic);

    const author = String(chosen.fromName || "MMUN").trim();
    const desc = truncateText(chosen.description, 120);

    return {
      Model: Posts,
      docId: chosen._id,
      title: imgs.length > 1 ? `${author} posted ${imgs.length} photos` : `Catch up with ${author}`,
      message: desc || "New moments on MMUN — tap to see what everyone is talking about!",
      redirectUrl: baseUrl ? `${baseUrl}/home` : "/home",
      isHeadsUp: false,
      images: imgs,
      excludeUsernames: author ? [author] : [],
    };
  }

  return null;
}

export async function runMarketingNotificationsCycle() {
  if (isRunning || mongoose.connection.readyState !== 1) return;

  const hour = getNairobiHour();
  if (hour < 8 || hour >= 21) {
    return; // Quiet hours: avoid disturbing users late at night
  }

  isRunning = true;
  try {
    const target = await pickSmartMarketingTarget();
    if (!target) return;

    const stats = await streamMarketingNotification({
      title: target.title,
      message: target.message,
      redirectUrl: target.redirectUrl,
      isHeadsUp: target.isHeadsUp,
      images: target.images,
      excludeUsernames: target.excludeUsernames,
      cooldownMs: CRON_USER_COOLDOWN_MS,
      skipActiveMinutes: SKIP_ACTIVE_MINUTES,
    });

    await target.Model.updateOne(
      { _id: target.docId },
      { $set: { marketingNotifiedAt: new Date() } }
    );

    console.log(
      `[MarketingPush] Cron sent ${stats.totalSent}/${stats.totalEligible} (stale pruned: ${stats.staleCount})`
    );
  } catch (err) {
    console.error("[MarketingPush] Cron cycle error:", err.message);
  } finally {
    isRunning = false;
  }
}

let tmtCronRegistered = false;

export function startTmtAndSitPromptCrons() {
  if (tmtCronRegistered) return;
  tmtCronRegistered = true;

  // Evening dinner companion nudge with 1-click post (18:15 EAT)
  cron.schedule(
    "15 18 * * *",
    async () => {
      try {
        const stats = await dispatchEveningDinnerTmtPrompt();
        console.log(
          `[TmtCron] Evening dinner prompt sent: ${stats.created} notics, ${stats.pushed} pushes`
        );
      } catch (err) {
        console.warn("[TmtCron] Evening dinner prompt error:", err.message);
      }
    },
    { timezone: "Africa/Nairobi" }
  );

  // Midday SIT companionship prompt (14:30 EAT)
  cron.schedule(
    "30 14 * * *",
    async () => {
      try {
        const stats = await dispatchSitCompanionshipPrompt("afternoon");
        console.log(
          `[SitCron] Afternoon SIT prompt sent: ${stats.created} notics, ${stats.pushed} pushes`
        );
      } catch (err) {
        console.warn("[SitCron] Afternoon SIT prompt error:", err.message);
      }
    },
    { timezone: "Africa/Nairobi" }
  );

  // Evening SIT companionship prompt (19:30 EAT)
  cron.schedule(
    "30 19 * * *",
    async () => {
      try {
        const stats = await dispatchSitCompanionshipPrompt("evening");
        console.log(
          `[SitCron] Evening SIT prompt sent: ${stats.created} notics, ${stats.pushed} pushes`
        );
      } catch (err) {
        console.warn("[SitCron] Evening SIT prompt error:", err.message);
      }
    },
    { timezone: "Africa/Nairobi" }
  );

  console.log("[TmtCron] Scheduled Evening Dinner TMT (18:15 EAT) & SIT prompts (14:30, 19:30 EAT).");
}

export function startMarketingNotificationsCron() {
  cron.schedule("0 */3 * * *", runMarketingNotificationsCycle, {
    timezone: "Africa/Nairobi",
  });
  startTmtAndSitPromptCrons();
  console.log("[MarketingPush] Cron scheduled — every 3 hours (08:00-21:00 EAT).");
}
