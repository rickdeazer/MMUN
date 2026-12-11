import cron from "node-cron";
import {
  dispatchEveningDinnerTmtPrompt,
  dispatchScheduledMarketingNotification,
  dispatchSitCompanionshipPrompt,
} from "../Controllers/noticspagecontroller.js";

/**
 * Pure scheduler module — all notification selection, formatting, persistence,
 * cooldown logic, and push delivery live inside Controllers/noticspagecontroller.js.
 */
export async function runMarketingNotificationsCycle() {
  try {
    const stats = await dispatchScheduledMarketingNotification();
    if (!stats.skipped && !stats.error) {
      console.log(
        `[MarketingPush] Cron sent ${stats.totalSent}/${stats.totalEligible} (stale pruned: ${stats.staleCount})`
      );
    }
  } catch (err) {
    console.error("[MarketingPush] Cron cycle error:", err.message);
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
