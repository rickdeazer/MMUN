import {
  runDueNotificationUnits,
  startAdaptiveNotificationScheduler,
} from "../Controllers/notifications_pushers/unitSchedulerEngine.js";

/**
 * Zero-polling adaptive scheduler wrapper.
 * All campaign schedules, 20+ message variants, banner burners, and cohort targets
 * live dynamically in MongoDB (NotificationUnit) and sleep in RAM until the earliest nextRunAt.
 */
export async function runMarketingNotificationsCycle() {
  try {
    const stats = await runDueNotificationUnits();
    if (!stats.skipped && !stats.error) {
      console.log(`[UnitScheduler] Manual cycle complete — ran ${stats.ran} due unit(s).`);
    }
    return stats;
  } catch (err) {
    console.error("[UnitScheduler] Cycle error:", err.message);
    return { skipped: false, error: err.message, ran: 0 };
  }
}

export function startTmtAndSitPromptCrons() {
  return startAdaptiveNotificationScheduler();
}

export function startMarketingNotificationsCron() {
  return startAdaptiveNotificationScheduler();
}
