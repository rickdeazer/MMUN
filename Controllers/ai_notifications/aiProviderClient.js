/* ══════════════════════════════════════════════════════════════
   THREE-TIER AI TEMPLATE GENERATOR CLIENT
   Tier 1: Cloudflare Workers AI REST API (free daily neuron cap)
   Tier 2: Groq OpenAI-compatible API (fast fallback on 429/403/err)
   Tier 3: Built-in deterministic template pool (zero-downtime fallback)

   Security notes:
   - API keys are read strictly from server-side process.env
   - Keys/tokens are NEVER logged or returned to HTTP clients
   - Strict AbortController timeout guards outbound calls
   - AI output is strictly JSON-parsed, marker-checked, and length-capped
   ══════════════════════════════════════════════════════════════ */

import { getCategorySpec } from "./defaultTemplates.js";

const DEFAULT_CF_MODEL = "@cf/meta/llama-3.1-8b-instruct";
const DEFAULT_GROQ_MODEL = "llama-3.1-8b-instant";
const REQUEST_TIMEOUT_MS = 18000;
const DEFAULT_TARGET_TEMPLATE_COUNT = 20;
const MAX_TITLE_LEN = 64;
const MAX_BODY_LEN = 132;

export const DEFAULT_AI_NOTIFICATION_SYSTEM_PROMPT =
  "You write catchy, natural, human-sounding mobile push notification templates for university campus students. Return ONLY a valid JSON array of objects with exact keys \"title\" and \"body\". NO markdown, NO prose, NO code fences, NO explanations. Generate exactly {count} distinct templates. Allowed placeholder markers: {markers}. Do NOT invent any other bracketed markers. Keep every title <= 58 characters and every body <= 120 characters. Avoid clichés, spammy ALL-CAPS walls, or robotic tone. Keep each template varied and ready to send.";

export function getTemplateCountTarget() {
  const n = Number(process.env.AI_TEMPLATE_COUNT);
  if (Number.isFinite(n) && n >= 5 && n <= 30) return Math.floor(n);
  return DEFAULT_TARGET_TEMPLATE_COUNT;
}

export function getEffectiveNotificationSystemPrompt(
  { count = getTemplateCountTarget(), markerList = "" } = {},
) {
  const envRaw = String(process.env.AI_NOTIFICATION_SYSTEM_PROMPT || "").trim();
  const source = envRaw ? "env" : "default";
  const baseTemplate = envRaw || DEFAULT_AI_NOTIFICATION_SYSTEM_PROMPT;

  // Support literal \n sequences inside single-line .env values
  let rendered = baseTemplate.replace(/\\n/g, "\n");
  const hasCountToken = /\{count\}/i.test(rendered);
  const hasMarkersToken = /\{markers\}/i.test(rendered);
  rendered = rendered
    .replace(/\{count\}/gi, String(count))
    .replace(/\{markers\}/gi, markerList || "[USER]");

  // If custom env prompt omitted count or marker placeholders, append them safely so JSON parsing stays reliable
  if (envRaw && !hasCountToken) {
    rendered += `\nGenerate exactly ${count} distinct templates.`;
  }
  if (envRaw && markerList && !hasMarkersToken) {
    rendered += `\nAllowed placeholder markers: ${markerList}. Do NOT invent any other bracketed markers.`;
  }
  return { source, prompt: rendered.trim(), rawTemplate: baseTemplate };
}

function getCloudflareConfig() {
  const accountId = String(
    process.env.CLOUDFLARE_ACCOUNT_ID || process.env.R2_ACCOUNT_ID || "",
  ).trim();
  const apiToken = String(process.env.CLOUDFLARE_API_TOKEN || "").trim();
  const model = String(process.env.CLOUDFLARE_AI_MODEL || DEFAULT_CF_MODEL).trim() || DEFAULT_CF_MODEL;
  return {
    configured: Boolean(accountId && apiToken),
    accountId,
    apiToken,
    model,
    hasDedicatedAccountId: Boolean(String(process.env.CLOUDFLARE_ACCOUNT_ID || "").trim()),
  };
}

function getGroqConfig() {
  const apiKey = String(process.env.GROQ_API_KEY || "").trim();
  const model = String(process.env.GROQ_AI_MODEL || DEFAULT_GROQ_MODEL).trim() || DEFAULT_GROQ_MODEL;
  return {
    configured: Boolean(apiKey),
    apiKey,
    model,
  };
}

export function getAiProvidersStatus() {
  const cf = getCloudflareConfig();
  const groq = getGroqConfig();
  const sysInfo = getEffectiveNotificationSystemPrompt({
    count: getTemplateCountTarget(),
    markerList: "[USER], [TITLE], ...",
  });
  return {
    cloudflare: {
      configured: cf.configured,
      model: cf.model,
      reusingR2AccountId: !cf.hasDedicatedAccountId && cf.configured,
    },
    groq: {
      configured: groq.configured,
      model: groq.model,
    },
    fallback: {
      configured: true,
      model: "deterministic-built-in",
    },
    systemPromptSource: sysInfo.source,
    systemPromptPreview: sysInfo.rawTemplate.slice(0, 600),
    templateCountTarget: getTemplateCountTarget(),
    requestTimeoutMs: REQUEST_TIMEOUT_MS,
  };
}

function sanitizeErrorSummary(err) {
  const msg = String(err?.message || err || "unknown-error")
    .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
    .replace(/gsk_[A-Za-z0-9_-]+/g, "[REDACTED]")
    .replace(/\s+/g, " ")
    .trim();
  return msg.slice(0, 220);
}

function buildPrompts(spec, count = getTemplateCountTarget()) {
  const markerList = spec.allowedMarkers.join(", ");
  const { prompt: systemPrompt } = getEffectiveNotificationSystemPrompt({
    count,
    markerList,
  });

  const userPrompt = [
    `Category: ${spec.label} (${spec.key}).`,
    `Context: ${spec.promptContext}`,
    `Include placeholders naturally from: ${markerList}.`,
    `Return ONLY a JSON array of ${count} objects: [{"title":"...","body":"..."}, ...]`,
  ].join(" ");

  return { systemPrompt, userPrompt };
}

function cleanSingleLine(str, maxLen) {
  return String(str || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^["'`]+|["'`]+$/g, "")
    .trim()
    .slice(0, maxLen);
}

/**
 * Strips any hallucinated [UNKNOWN] markers not in the category's allow-list
 * and validates structure/lengths strictly.
 */
export function parseAndSanitizeTemplates(rawText, spec) {
  const allowedSet = new Set(spec.allowedMarkers || []);
  let text = String(rawText || "").trim();
  if (!text) return [];

  // Strip optional markdown code fences if a model still wraps output
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // Extract outermost JSON array
  const firstBracket = text.indexOf("[");
  const lastBracket = text.lastIndexOf("]");
  if (firstBracket === -1 || lastBracket === -1 || lastBracket <= firstBracket) {
    return [];
  }

  let parsed;
  try {
    parsed = JSON.parse(text.slice(firstBracket, lastBracket + 1));
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) return [];

  const seen = new Set();
  const clean = [];

  for (const entry of parsed) {
    if (!entry || typeof entry !== "object") continue;
    let title = cleanSingleLine(entry.title, MAX_TITLE_LEN);
    let body = cleanSingleLine(entry.body, MAX_BODY_LEN);
    if (!title || !body) continue;

    // Remove bracketed markers not in the category allow-list
    const stripUnknownMarkers = (s) =>
      s
        .replace(/\[[A-Z0-9_]+\]/g, (m) => (allowedSet.has(m) ? m : ""))
        .replace(/\s+/g, " ")
        .replace(/\s+([,!?.;:])/g, "$1")
        .trim();

    title = stripUnknownMarkers(title);
    body = stripUnknownMarkers(body);
    if (!title || !body || body.length < 10) continue;

    const fingerprint = `${title.toLowerCase()}|${body.toLowerCase()}`;
    if (seen.has(fingerprint)) continue;
    seen.add(fingerprint);

    clean.push({ title, body });
    if (clean.length >= getTemplateCountTarget()) break;
  }

  return clean;
}

async function fetchWithTimeout(url, options, timeoutMs = REQUEST_TIMEOUT_MS, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") {
    throw new Error("Global fetch is unavailable in this Node runtime");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("AI request timed out")), timeoutMs);
  if (typeof timer.unref === "function") timer.unref();

  try {
    return await fetchImpl(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function callCloudflareWorkersAi(spec, count, cf, fetchImpl) {
  if (!cf.configured) {
    throw new Error("Cloudflare Workers AI not configured");
  }
  const { systemPrompt, userPrompt } = buildPrompts(spec, count);
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/ai/run/${cf.model}`;

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cf.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 1400,
        temperature: 0.8,
      }),
    },
    REQUEST_TIMEOUT_MS,
    fetchImpl,
  );

  if (!resp.ok) {
    throw new Error(`Cloudflare AI HTTP ${resp.status}`);
  }

  const data = await resp.json();
  if (data?.success === false) {
    const errMsg = data?.errors?.[0]?.message || "API returned success=false";
    throw new Error(`Cloudflare AI error: ${errMsg}`);
  }

  const rawText =
    data?.result?.response ??
    data?.result?.choices?.[0]?.message?.content ??
    "";
  const templates = parseAndSanitizeTemplates(rawText, spec);
  if (templates.length < 5) {
    throw new Error(`Cloudflare AI returned insufficient valid templates (${templates.length})`);
  }
  return { templates, provider: "cloudflare", model: cf.model };
}

async function callGroqFallback(spec, count, groq, fetchImpl) {
  if (!groq.configured) {
    throw new Error("Groq API not configured");
  }
  const { systemPrompt, userPrompt } = buildPrompts(spec, count);
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";

  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groq.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: groq.model,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        max_tokens: 1400,
        temperature: 0.8,
      }),
    },
    REQUEST_TIMEOUT_MS,
    fetchImpl,
  );

  if (!resp.ok) {
    throw new Error(`Groq HTTP ${resp.status}`);
  }

  const data = await resp.json();
  const rawText = data?.choices?.[0]?.message?.content ?? "";
  const templates = parseAndSanitizeTemplates(rawText, spec);
  if (templates.length < 5) {
    throw new Error(`Groq returned insufficient valid templates (${templates.length})`);
  }
  return { templates, provider: "groq", model: groq.model };
}

/**
 * Generates ~20 reusable notification templates for a category using:
 *   1. Cloudflare Workers AI
 *   2. Groq (fallback on 429 / 403 / timeout / parse error)
 *   3. Built-in deterministic template pool
 */
export async function generateTemplatePoolForCategory(
  category,
  { count = getTemplateCountTarget(), fetchImpl = globalThis.fetch } = {},
) {
  const spec = getCategorySpec(category);
  if (!spec) {
    throw new Error(`Unknown template category: ${category}`);
  }

  const maxTarget = getTemplateCountTarget();
  const targetCount = Math.max(5, Math.min(30, Number(count) || maxTarget));
  const cf = getCloudflareConfig();
  const groq = getGroqConfig();
  const errors = [];

  // Tier 1: Cloudflare Workers AI
  if (cf.configured) {
    try {
      const result = await callCloudflareWorkersAi(spec, targetCount, cf, fetchImpl);
      return {
        category: spec.key,
        label: spec.label,
        allowedMarkers: spec.allowedMarkers,
        templates: result.templates,
        provider: result.provider,
        model: result.model,
        lastError: "",
      };
    } catch (err) {
      errors.push(sanitizeErrorSummary(err));
    }
  }

  // Tier 2: Groq fallback
  if (groq.configured) {
    try {
      const result = await callGroqFallback(spec, targetCount, groq, fetchImpl);
      return {
        category: spec.key,
        label: spec.label,
        allowedMarkers: spec.allowedMarkers,
        templates: result.templates,
        provider: result.provider,
        model: result.model,
        lastError: errors.join(" | ").slice(0, 220),
      };
    } catch (err) {
      errors.push(sanitizeErrorSummary(err));
    }
  }

  // Tier 3: Deterministic built-in fallback templates
  const fallbackError =
    errors.length > 0
      ? errors.join(" | ").slice(0, 220)
      : !cf.configured && !groq.configured
        ? "No AI API keys configured — using built-in template pool"
        : "";

  return {
    category: spec.key,
    label: spec.label,
    allowedMarkers: spec.allowedMarkers,
    templates: spec.templates.slice(0, targetCount).map((t) => ({
      title: cleanSingleLine(t.title, MAX_TITLE_LEN),
      body: cleanSingleLine(t.body, MAX_BODY_LEN),
    })),
    provider: "fallback",
    model: "deterministic-built-in",
    lastError: fallbackError,
  };
}

const SAFE_MODEL_ID_RE = /^[a-zA-Z0-9._:/@-]{3,120}$/;

function resolveModelOverride(rawModel, fallbackModel) {
  const trimmed = String(rawModel || "").trim();
  if (!trimmed) return fallbackModel;
  if (!SAFE_MODEL_ID_RE.test(trimmed)) {
    throw new Error("Invalid model ID format");
  }
  return trimmed;
}

async function runCloudflareRawPrompt({ cf, model, systemPrompt, prompt, maxTokens, fetchImpl }) {
  if (!cf.configured) {
    throw new Error("Cloudflare Workers AI is not configured (missing CLOUDFLARE_ACCOUNT_ID/R2_ACCOUNT_ID or CLOUDFLARE_API_TOKEN)");
  }
  const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cf.accountId)}/ai/run/${model}`;
  const messages = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const startedAt = Date.now();
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${cf.apiToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        messages,
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
    },
    REQUEST_TIMEOUT_MS,
    fetchImpl,
  );
  const latencyMs = Date.now() - startedAt;

  let data = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok || data?.success === false) {
    const apiMsg =
      data?.errors?.[0]?.message ||
      data?.error?.message ||
      `HTTP ${resp.status}`;
    throw new Error(`Cloudflare AI (${resp.status}): ${apiMsg}`);
  }

  const reply = String(
    data?.result?.response ??
      data?.result?.choices?.[0]?.message?.content ??
      "",
  ).trim();
  return {
    provider: "cloudflare",
    model,
    reply,
    latencyMs,
    usage: data?.result?.usage || null,
  };
}

async function runGroqRawPrompt({ groq, model, systemPrompt, prompt, maxTokens, fetchImpl }) {
  if (!groq.configured) {
    throw new Error("Groq API is not configured (missing GROQ_API_KEY)");
  }
  const endpoint = "https://api.groq.com/openai/v1/chat/completions";
  const messages = [];
  if (systemPrompt) messages.push({ role: "system", content: systemPrompt });
  messages.push({ role: "user", content: prompt });

  const startedAt = Date.now();
  const resp = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${groq.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
    },
    REQUEST_TIMEOUT_MS,
    fetchImpl,
  );
  const latencyMs = Date.now() - startedAt;

  let data = null;
  try {
    data = await resp.json();
  } catch {
    data = null;
  }

  if (!resp.ok) {
    const apiMsg = data?.error?.message || `HTTP ${resp.status}`;
    throw new Error(`Groq (${resp.status}): ${apiMsg}`);
  }

  const reply = String(data?.choices?.[0]?.message?.content ?? "").trim();
  return {
    provider: "groq",
    model,
    reply,
    latencyMs,
    usage: data?.usage || null,
  };
}

/**
 * Admin diagnostic helper to send a single live test prompt to Cloudflare Workers AI
 * and/or Groq without exposing any server API credentials.
 */
export async function testAiModelPrompt({
  provider = "auto",
  prompt,
  systemPrompt = "",
  model = "",
  maxTokens = 400,
  fetchImpl = globalThis.fetch,
} = {}) {
  const safePrompt = String(prompt || "").trim().slice(0, 2000);
  if (!safePrompt) {
    const err = new Error("Prompt text is required.");
    err.statusCode = 400;
    throw err;
  }

  const safeSystemPrompt = String(systemPrompt || "").trim().slice(0, 800);
  const safeMaxTokens = Math.max(64, Math.min(800, Number(maxTokens) || 400));
  const mode = ["auto", "cloudflare", "groq"].includes(String(provider || "").toLowerCase())
    ? String(provider).toLowerCase()
    : "auto";

  const cf = getCloudflareConfig();
  const groq = getGroqConfig();
  const errors = [];

  if (mode === "cloudflare") {
    try {
      const targetModel = resolveModelOverride(model, cf.model);
      const result = await runCloudflareRawPrompt({
        cf,
        model: targetModel,
        systemPrompt: safeSystemPrompt,
        prompt: safePrompt,
        maxTokens: safeMaxTokens,
        fetchImpl,
      });
      return { ok: true, ...result, fallbackUsed: false, errors: [] };
    } catch (err) {
      return {
        ok: false,
        provider: "cloudflare",
        model: model || cf.model,
        reply: "",
        latencyMs: 0,
        fallbackUsed: false,
        usage: null,
        errors: [sanitizeErrorSummary(err)],
      };
    }
  }

  if (mode === "groq") {
    try {
      const targetModel = resolveModelOverride(model, groq.model);
      const result = await runGroqRawPrompt({
        groq,
        model: targetModel,
        systemPrompt: safeSystemPrompt,
        prompt: safePrompt,
        maxTokens: safeMaxTokens,
        fetchImpl,
      });
      return { ok: true, ...result, fallbackUsed: false, errors: [] };
    } catch (err) {
      return {
        ok: false,
        provider: "groq",
        model: model || groq.model,
        reply: "",
        latencyMs: 0,
        fallbackUsed: false,
        usage: null,
        errors: [sanitizeErrorSummary(err)],
      };
    }
  }

  // auto mode: try Cloudflare first, fall back to Groq
  if (cf.configured) {
    try {
      const result = await runCloudflareRawPrompt({
        cf,
        model: cf.model,
        systemPrompt: safeSystemPrompt,
        prompt: safePrompt,
        maxTokens: safeMaxTokens,
        fetchImpl,
      });
      return { ok: true, ...result, fallbackUsed: false, errors: [] };
    } catch (err) {
      errors.push(sanitizeErrorSummary(err));
    }
  } else {
    errors.push("Cloudflare Workers AI not configured");
  }

  if (groq.configured) {
    try {
      const result = await runGroqRawPrompt({
        groq,
        model: groq.model,
        systemPrompt: safeSystemPrompt,
        prompt: safePrompt,
        maxTokens: safeMaxTokens,
        fetchImpl,
      });
      return { ok: true, ...result, fallbackUsed: true, errors };
    } catch (err) {
      errors.push(sanitizeErrorSummary(err));
    }
  } else {
    errors.push("Groq API not configured");
  }

  return {
    ok: false,
    provider: "none",
    model: "",
    reply: "",
    latencyMs: 0,
    fallbackUsed: false,
    usage: null,
    errors,
  };
}
