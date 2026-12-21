/* ══════════════════════════════════════════════════════════════
   AI NOTIFICATIONS HTTP CONTROLLER
   - Serves status, pool inspection, manual AI refresh, marker preview,
     dry-run/live smart deadline scan, and dedup dispatch logs.
   - Never exposes API keys, tokens, or raw provider credentials.
   ══════════════════════════════════════════════════════════════ */

import mongoose from "mongoose";
import { ReminderDispatchLog } from "../../models/models.js";
import { VALID_TEMPLATE_CATEGORIES, getCategorySpec } from "./defaultTemplates.js";
import { getAiProvidersStatus, testAiModelPrompt } from "./aiProviderClient.js";
import {
  getActiveTemplatePool,
  listCachedTemplatePools,
  refreshAllTemplatePools,
  refreshTemplatePool,
  renderMarkerTemplate,
} from "./templatePoolService.js";
import {
  getSmartReminderStatus,
  runSmartDeadlineReminderScan,
} from "./smartReminderEngine.js";

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

export async function getAiNotificationsStatus(req, res) {
  try {
    const [pools, recentLogsCount] = await Promise.all([
      listCachedTemplatePools(),
      isDbReady()
        ? ReminderDispatchLog.countDocuments({
            dispatchedAt: { $gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
          })
        : 0,
    ]);

    const providerCounts = { cloudflare: 0, groq: 0, fallback: 0 };
    for (const p of pools) {
      if (p.provider === "cloudflare") providerCounts.cloudflare += 1;
      else if (p.provider === "groq") providerCounts.groq += 1;
      else providerCounts.fallback += 1;
    }

    return res.json({
      ok: true,
      providers: getAiProvidersStatus(),
      scheduler: getSmartReminderStatus(),
      poolsSummary: {
        totalCategories: VALID_TEMPLATE_CATEGORIES.length,
        cachedInDb: pools.filter((p) => p.cachedInDb).length,
        totalTemplates: pools.reduce((sum, p) => sum + Number(p.templateCount || 0), 0),
        providerCounts,
      },
      dispatchedLast24h: recentLogsCount,
      ttlHours: Number(process.env.AI_TEMPLATE_TTL_HOURS) || 168,
      startupConfig: {
        aiStartupRun: String(process.env.AI_STARTUP_RUN ?? "1").trim() !== "0",
        aiStartupSendUnits: String(process.env.AI_STARTUP_SEND_UNITS ?? "1").trim() !== "0",
        aiStartupIgnoreQuietHours: String(process.env.AI_STARTUP_IGNORE_QUIET_HOURS ?? "0").trim() === "1",
        globalPushCooldownHours: Number.isFinite(Number(process.env.AI_GLOBAL_PUSH_COOLDOWN_HOURS))
          ? Number(process.env.AI_GLOBAL_PUSH_COOLDOWN_HOURS)
          : 1,
        templateCountTarget: Number(process.env.AI_TEMPLATE_COUNT) || 20,
      },
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function getAiTemplatePools(req, res) {
  try {
    const pools = await listCachedTemplatePools();
    return res.json({ ok: true, pools });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function refreshAiTemplatePoolByCategory(req, res) {
  try {
    const category = String(req.params?.category || "").trim().toLowerCase();
    const spec = getCategorySpec(category);
    if (!spec) {
      return res.status(400).json({
        ok: false,
        error: `Unknown category "${category}".`,
        validCategories: VALID_TEMPLATE_CATEGORIES,
      });
    }

    const pool = await refreshTemplatePool(spec.key);
    return res.json({
      ok: true,
      category: pool.category,
      provider: pool.provider,
      model: pool.model,
      templateCount: pool.templates.length,
      lastError: pool.lastError || "",
      generatedAt: pool.generatedAt,
      expiresAt: pool.expiresAt,
      sampleTemplates: pool.templates.slice(0, 5),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function refreshAllAiTemplatePools(req, res) {
  try {
    const onlyExpiredOrFallback = Boolean(req.body?.onlyExpiredOrFallback);
    const results = await refreshAllTemplatePools({ onlyExpiredOrFallback });
    return res.json({ ok: true, results });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function previewAiNotificationRender(req, res) {
  try {
    const category = String(req.body?.category || "exam_reminder").trim().toLowerCase();
    const spec = getCategorySpec(category);
    if (!spec) {
      return res.status(400).json({
        ok: false,
        error: `Unknown category "${category}".`,
        validCategories: VALID_TEMPLATE_CATEGORIES,
      });
    }

    const rawCtx = req.body?.context && typeof req.body.context === "object" ? req.body.context : {};
    const safeCtx = {};
    for (const [k, v] of Object.entries(rawCtx)) {
      if (typeof v === "string" || typeof v === "number") {
        safeCtx[k.slice(0, 32)] = String(v).trim().slice(0, 140);
      }
    }

    const pool = await getActiveTemplatePool(spec.key, { triggerBackgroundRefresh: false });
    const count = Math.max(1, Math.min(5, Number(req.body?.count) || 3));
    const samples = (pool.templates || []).slice(0, count).map((tpl) => ({
      rawTitle: tpl.title,
      rawBody: tpl.body,
      renderedTitle: renderMarkerTemplate(tpl.title, safeCtx),
      renderedBody: renderMarkerTemplate(tpl.body, safeCtx),
    }));

    return res.json({
      ok: true,
      category: spec.key,
      provider: pool.provider,
      model: pool.model,
      allowedMarkers: spec.allowedMarkers,
      samples,
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function triggerSmartReminderScan(req, res) {
  try {
    // Safe default: dryRun=true unless explicitly passed false
    const dryRun = req.body?.dryRun !== false;
    const ignoreQuietHours = Boolean(req.body?.ignoreQuietHours);
    const result = await runSmartDeadlineReminderScan({ dryRun, ignoreQuietHours });
    return res.json({ ok: true, ...result });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function getSmartReminderLogs(req, res) {
  try {
    if (!isDbReady()) {
      return res.json({ ok: true, logs: [] });
    }
    const limit = Math.max(1, Math.min(100, Number(req.query?.limit) || 40));
    const logs = await ReminderDispatchLog.find({})
      .sort({ dispatchedAt: -1 })
      .limit(limit)
      .lean();
    return res.json({ ok: true, logs });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function getAdminAiTesterStatus(req, res) {
  try {
    return res.json({
      ok: true,
      providers: getAiProvidersStatus(),
    });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
}

export async function runAdminAiPromptTest(req, res) {
  try {
    const provider = String(req.body?.provider || "auto").trim().toLowerCase();
    const prompt = String(req.body?.prompt || "").trim();
    const systemPrompt = String(req.body?.systemPrompt || "").trim();
    const model = String(req.body?.model || "").trim();
    const maxTokens = Number(req.body?.maxTokens) || 400;

    if (!prompt) {
      return res.status(400).json({ ok: false, error: "Please enter a test prompt." });
    }

    const result = await testAiModelPrompt({
      provider,
      prompt,
      systemPrompt,
      model,
      maxTokens,
    });

    return res.json(result);
  } catch (err) {
    const status = err?.statusCode || 500;
    return res.status(status).json({
      ok: false,
      error: err?.message || "Failed to run AI prompt test.",
    });
  }
}
