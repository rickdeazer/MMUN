import express from "express";
import {
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission,
} from "../Controllers/admin/adminController.js";
import { createRateLimiter } from "../middlewares/rateLimiter.js";
import {
  getAiNotificationsStatus,
  getAiTemplatePools,
  refreshAiTemplatePoolByCategory,
  refreshAllAiTemplatePools,
  previewAiNotificationRender,
  triggerSmartReminderScan,
  getSmartReminderLogs,
} from "../Controllers/ai_notifications/aiNotificationsController.js";

export const aiNotificationsRouter = express.Router();

const aiRefreshLimiter = createRateLimiter({
  name: "ai_notif_refresh",
  capacity: 12,
  refillTokens: 6,
  refillIntervalMs: 60 * 1000,
  methods: ["POST"],
  message: "AI template refresh rate limit reached. Wait a moment before retrying.",
});

// Express 5 safe routing — matches repo admin gate & RBAC conventions.
aiNotificationsRouter.get(
  "/:gateToken/api/ai-notifications/status",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("push_view"),
  getAiNotificationsStatus,
);

aiNotificationsRouter.get(
  "/:gateToken/api/ai-notifications/pools",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("push_view"),
  getAiTemplatePools,
);

aiNotificationsRouter.get(
  "/:gateToken/api/ai-notifications/logs",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("push_view"),
  getSmartReminderLogs,
);

aiNotificationsRouter.post(
  "/:gateToken/api/ai-notifications/pools/refresh-all",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  aiRefreshLimiter,
  refreshAllAiTemplatePools,
);

aiNotificationsRouter.post(
  "/:gateToken/api/ai-notifications/pools/:category/refresh",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  aiRefreshLimiter,
  refreshAiTemplatePoolByCategory,
);

aiNotificationsRouter.post(
  "/:gateToken/api/ai-notifications/preview",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_view"),
  previewAiNotificationRender,
);

aiNotificationsRouter.post(
  "/:gateToken/api/ai-notifications/scan",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  aiRefreshLimiter,
  triggerSmartReminderScan,
);
