import express from "express";
import path from "path";
import {
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requireAuditMode,
  requirePermission,
  adminLoginLimiter,
  adminSetupLimiter,
  adminAuditUnlockLimiter,
  adminActionLimiter,
  renderAdminEntry,
  handleAdminLogin,
  handleAdminSetup,
  handleAdminLogout,
  getAuditModeStatus,
  handleAuditModeUnlock,
  handleAuditModeLock,
  getAdminOverview,
  getAdminPushLogs,
  triggerScheduledPush,
  triggerTestPush,
  triggerDirectPush,
  getAdminUsers,
  updateAdminUserRole,
  getAdminContent,
  getAdminFeedback,
  replyToFeedback,
  getAdminSystem,
  getAdminTeamUsers,
  createAdminTeamUser,
  updateAdminTeamUser,
  deleteAdminTeamUser,
} from "../Controllers/admin/adminController.js";
import {
  getAdminInterests,
  getAdminAnalytics,
  getAdminExplorer,
  patchAdminExplorerRecord,
} from "../Controllers/admin/adminDataController.js";
import {
  getDeepQueryOptions,
  runAdminDeepQuery,
} from "../Controllers/admin/adminDeepQueryController.js";

export const adminRouter = express.Router();
const CHART_JS_PATH = path.resolve(process.cwd(), "node_modules", "chart.js", "dist", "chart.umd.min.js");

// Express 5 safe parameter routing: no inline regex in path strings.
// Unmatched segments immediately call next("route") inside verifyAdminGate and fall through to 404.
adminRouter.get("/:gateToken", verifyAdminGate, renderAdminEntry);

adminRouter.get("/:gateToken/vendor/chart.js", verifyAdminGate, (req, res) => {
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.sendFile(CHART_JS_PATH);
});

adminRouter.post(
  "/:gateToken/login",
  verifyAdminGate,
  verifySameOrigin,
  adminLoginLimiter,
  handleAdminLogin,
);

adminRouter.post(
  "/:gateToken/setup",
  verifyAdminGate,
  verifySameOrigin,
  adminSetupLimiter,
  handleAdminSetup,
);

adminRouter.post(
  "/:gateToken/logout",
  verifyAdminGate,
  verifySameOrigin,
  handleAdminLogout,
);

// 10-minute time-salted Audit Mode controls
adminRouter.get("/:gateToken/api/audit/status", verifyAdminGate, requireAdminSession, getAuditModeStatus);
adminRouter.post(
  "/:gateToken/api/audit/unlock",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("audit_unlock"),
  adminAuditUnlockLimiter,
  handleAuditModeUnlock,
);
adminRouter.post(
  "/:gateToken/api/audit/lock",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  handleAuditModeLock,
);

adminRouter.get(
  "/:gateToken/api/overview",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("overview"),
  getAdminOverview,
);
adminRouter.get(
  "/:gateToken/api/analytics",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("analytics"),
  getAdminAnalytics,
);
adminRouter.get(
  "/:gateToken/api/deep-query/options",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("deep_query"),
  getDeepQueryOptions,
);
adminRouter.get(
  "/:gateToken/api/deep-query",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("deep_query"),
  runAdminDeepQuery,
);
adminRouter.get(
  "/:gateToken/api/interests",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("interests"),
  getAdminInterests,
);
adminRouter.get(
  "/:gateToken/api/explorer",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("explorer_read"),
  getAdminExplorer,
);

// ALL PUT and PATCH record writes require an active server-verified 10-minute Audit Mode grant
adminRouter.patch(
  "/:gateToken/api/explorer/:collection/:id",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("explorer_patch"),
  requireAuditMode,
  adminActionLimiter,
  patchAdminExplorerRecord,
);
adminRouter.put(
  "/:gateToken/api/explorer/:collection/:id",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("explorer_patch"),
  requireAuditMode,
  adminActionLimiter,
  patchAdminExplorerRecord,
);

adminRouter.get(
  "/:gateToken/api/push-logs",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("push_view"),
  getAdminPushLogs,
);
adminRouter.post(
  "/:gateToken/api/push/dispatch-scheduled",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  adminActionLimiter,
  triggerScheduledPush,
);
adminRouter.post(
  "/:gateToken/api/push/send-test",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  adminActionLimiter,
  triggerTestPush,
);
adminRouter.post(
  "/:gateToken/api/push/send-direct",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("push_send"),
  adminActionLimiter,
  triggerDirectPush,
);

adminRouter.get(
  "/:gateToken/api/users",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("users_view"),
  getAdminUsers,
);
adminRouter.patch(
  "/:gateToken/api/users/:id/role",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("users_role"),
  requireAuditMode,
  adminActionLimiter,
  updateAdminUserRole,
);

adminRouter.get(
  "/:gateToken/api/content",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("content_view"),
  getAdminContent,
);
adminRouter.get(
  "/:gateToken/api/feedback",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("feedback_view"),
  getAdminFeedback,
);
adminRouter.post(
  "/:gateToken/api/feedback/:id/notify",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("feedback_reply"),
  adminActionLimiter,
  replyToFeedback,
);

adminRouter.get(
  "/:gateToken/api/system",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("system_view"),
  getAdminSystem,
);

// Delegated admin team accounts (mutations require Audit Mode + manage_admins)
adminRouter.get(
  "/:gateToken/api/admin-users",
  verifyAdminGate,
  requireAdminSession,
  requirePermission("manage_admins"),
  getAdminTeamUsers,
);
adminRouter.post(
  "/:gateToken/api/admin-users",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("manage_admins"),
  requireAuditMode,
  adminActionLimiter,
  createAdminTeamUser,
);
adminRouter.patch(
  "/:gateToken/api/admin-users/:id",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("manage_admins"),
  requireAuditMode,
  adminActionLimiter,
  updateAdminTeamUser,
);
adminRouter.put(
  "/:gateToken/api/admin-users/:id",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("manage_admins"),
  requireAuditMode,
  adminActionLimiter,
  updateAdminTeamUser,
);
adminRouter.delete(
  "/:gateToken/api/admin-users/:id",
  verifyAdminGate,
  verifySameOrigin,
  requireAdminSession,
  requirePermission("manage_admins"),
  requireAuditMode,
  adminActionLimiter,
  deleteAdminTeamUser,
);
