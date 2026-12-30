import crypto from "crypto";
import bcrypt from "bcrypt";
import { userModel } from "../../models/models.js";
import {
  createPhoneProofToken,
  escapeRegex,
  findUserByUsernameInsensitive,
} from "./resetSessionStore.js";
import {
  issueAndSendCode,
  maskEmail,
  normalizeEmail,
} from "../emails/emailVerificationController.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const resetAttempts = new Map();
const RESET_WINDOW_MS = 15 * 60 * 1000;
const RESET_MAX_ATTEMPTS = 15;
const SUGGEST_MAX_ATTEMPTS = 40;
const MAX_RESET_ATTEMPTS_KEYS = 5000;

function checkResetRateLimit(key, maxAttempts = RESET_MAX_ATTEMPTS) {
  const now = Date.now();
  if (resetAttempts.size > 500) {
    for (const [k, entry] of resetAttempts.entries()) {
      if (now - entry.windowStart > RESET_WINDOW_MS) resetAttempts.delete(k);
    }
  }
  const entry = resetAttempts.get(key);
  if (!entry || now - entry.windowStart > RESET_WINDOW_MS) {
    if (!resetAttempts.has(key) && resetAttempts.size >= MAX_RESET_ATTEMPTS_KEYS) {
      const oldest = resetAttempts.keys().next().value;
      if (oldest !== undefined) resetAttempts.delete(oldest);
    }
    resetAttempts.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= maxAttempts) return false;
  entry.count += 1;
  return true;
}

function phonesMatch(provided, stored) {
  const a = String(provided || "").trim();
  const b = String(stored || "").trim();
  if (!a || !b) return false;
  if (a === b) return true;

  const digitsA = a.replace(/\D/g, "");
  const digitsB = b.replace(/\D/g, "");
  if (!digitsA || !digitsB) return false;
  if (digitsA === digitsB) return true;
  if (digitsA.length >= 9 && digitsB.length >= 9) {
    return digitsA.slice(-9) === digitsB.slice(-9);
  }
  return false;
}

function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

async function findCloseUsernames(rawQuery, limit = 5) {
  const clean = typeof rawQuery === "string" ? rawQuery.trim() : "";
  if (clean.length < 2 || clean.length > 64) return [];

  const lowerQ = clean.toLowerCase();
  const orFilters = [{ username: { $regex: escapeRegex(clean), $options: "i" } }];

  const prefix2 = clean.slice(0, 2);
  if (prefix2.length === 2) {
    orFilters.push({ username: { $regex: `^${escapeRegex(prefix2)}`, $options: "i" } });
  }

  const stem = clean.slice(0, 4).split("").map(escapeRegex).join(".*");
  if (stem) {
    orFilters.push({ username: { $regex: stem, $options: "i" } });
  }

  const candidates = await userModel
    .find({ $or: orFilters }, { _id: 0, username: 1 })
    .limit(50)
    .lean();

  const seen = new Set();
  const scored = [];
  const maxDist = Math.max(3, Math.floor(lowerQ.length / 2) + 2);

  for (const doc of candidates) {
    const name = typeof doc?.username === "string" ? doc.username.trim() : "";
    if (!name) continue;
    const lowerName = name.toLowerCase();
    if (seen.has(lowerName)) continue;
    seen.add(lowerName);

    const isExact = lowerName === lowerQ;
    const isPrefix = lowerName.startsWith(lowerQ);
    const isSubstring = lowerName.includes(lowerQ) || lowerQ.includes(lowerName);
    const dist = levenshtein(lowerQ, lowerName);

    if (!isExact && !isPrefix && !isSubstring && dist > maxDist) continue;

    let score = dist * 10;
    if (isExact) score -= 1000;
    else if (isPrefix) score -= 100;
    else if (isSubstring) score -= 50;

    scored.push({ name, score });
  }

  scored.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
  return scored.slice(0, limit).map((item) => item.name);
}

/**
 * Live username suggestions for password reset (min 2 chars, capped at 5).
 */
export async function suggestUsernamesForReset(req, res) {
  try {
    const clientIp = req.ip || req.headers["x-forwarded-for"] || "unknown";
    if (!checkResetRateLimit(`suggest:${clientIp}`, SUGGEST_MAX_ATTEMPTS)) {
      return res.status(429).json({ ok: false, suggestions: [] });
    }

    const q = typeof req.query?.q === "string" ? req.query.q.trim() : "";
    if (q.length < 2 || q.length > 64) {
      return res.json({ ok: true, suggestions: [] });
    }

    const suggestions = await findCloseUsernames(q, 5);
    return res.json({ ok: true, suggestions });
  } catch (err) {
    console.error("suggestUsernamesForReset error:", err);
    return res.status(500).json({ ok: false, suggestions: [] });
  }
}

/**
 * Step 1: Verify username exists (case-insensitive) and return close matches if not found.
 */
export async function checkUsernameForReset(req, res) {
  try {
    const clientIp = req.ip || req.headers["x-forwarded-for"] || "unknown";
    if (!checkResetRateLimit(`user:${clientIp}`)) {
      return res.status(429).json({
        ok: false,
        message: "Too many password reset attempts. Please wait a few minutes and try again.",
      });
    }

    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    if (!username || username.length > 64) {
      return res.status(400).json({
        ok: false,
        message: "Please enter your account username first.",
      });
    }

    const user = await findUserByUsernameInsensitive(
      username,
      { _id: 1, username: 1 },
      { lean: true }
    );
    if (!user) {
      const suggestions = await findCloseUsernames(username, 5);
      return res.status(404).json({
        ok: false,
        suggestions,
        message: suggestions.length
          ? "We couldn't find that exact username. Tap yours below if you see it:"
          : "No account matches that username. Check your spelling and try again.",
      });
    }

    return res.json({
      ok: true,
      username: user.username,
      message: "To confirm this is you, tell us the phone number you entered when creating your account.",
    });
  } catch (err) {
    console.error("checkUsernameForReset error:", err);
    return res.status(500).json({
      ok: false,
      message: "We could not check your username right now. Please try again.",
    });
  }
}

/**
 * Step 2: Compare phone number with DB (case-insensitive username), then either:
 * - send 6-digit code to saved email (if email exists in DB), or
 * - ask user for an email to verify & save to DB (if no email in DB).
 */
export async function verifyPhoneForReset(req, res) {
  try {
    const clientIp = String(req.ip || req.headers["x-forwarded-for"] || "unknown");
    if (!checkResetRateLimit(`phone:${clientIp}`)) {
      return res.status(429).json({
        ok: false,
        message: "Too many phone verification attempts. Please wait a few minutes and try again.",
      });
    }

    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const phone = typeof req.body?.phone === "string" ? req.body.phone.trim() : "";

    if (!username) {
      return res.status(400).json({
        ok: false,
        message: "Please go back and enter your username first.",
      });
    }

    if (!phone) {
      return res.status(400).json({
        ok: false,
        message: "Please enter the phone number you used when creating your account.",
      });
    }

    const user = await findUserByUsernameInsensitive(
      username,
      { _id: 1, username: 1, phone: 1, email: 1 },
      { lean: true }
    );
    if (!user) {
      return res.status(404).json({
        ok: false,
        message: "We could not find that account. Please re-enter your username.",
      });
    }

    if (!phonesMatch(phone, user.phone)) {
      return res.status(400).json({
        ok: false,
        message: "That phone number does not match this account. Please enter the phone number you used when creating your account.",
      });
    }

    const phoneProofToken = createPhoneProofToken(user.username);
    const savedEmail = normalizeEmail(user.email);
    const hasEmail = Boolean(savedEmail && EMAIL_RE.test(savedEmail));

    if (!hasEmail) {
      return res.json({
        ok: true,
        username: user.username,
        hasEmail: false,
        emailSent: false,
        phoneProofToken,
        message: "Your account has no email saved yet. Enter your email address so we can send a code and save it to your account.",
      });
    }

    const sendRes = await issueAndSendCode({
      email: savedEmail,
      purpose: "reset",
      username: user.username,
      pendingEmailSave: false,
      clientIp,
    });

    if (!sendRes.ok) {
      return res.status(sendRes.status || 502).json({
        ok: false,
        username: user.username,
        hasEmail: true,
        emailSent: false,
        phoneProofToken,
        maskedEmail: maskEmail(savedEmail),
        message: sendRes.message || `Email not sent to ${maskEmail(savedEmail)}. Please tap resend.`,
      });
    }

    return res.json({
      ok: true,
      username: user.username,
      hasEmail: true,
      emailSent: true,
      phoneProofToken,
      maskedEmail: maskEmail(savedEmail),
      message: sendRes.message || `We sent a 6-digit verification code to ${maskEmail(savedEmail)}. Enter it below.`,
    });
  } catch (err) {
    console.error("verifyPhoneForReset error:", err);
    return res.status(500).json({
      ok: false,
      message: "We could not verify your phone number right now. Please try again.",
    });
  }
}

/**
 * Step 4: Save new password using verified resetToken (case-insensitive username).
 */
export async function resetPasswordHandler(req, res) {
  try {
    const clientIp = req.ip || req.headers["x-forwarded-for"] || "unknown";
    if (!checkResetRateLimit(`reset:${clientIp}`)) {
      return res.status(429).json({
        ok: false,
        message: "Too many reset attempts. Please wait a few minutes and try again.",
      });
    }

    const username = typeof req.body?.username === "string" ? req.body.username.trim() : "";
    const resetToken = typeof req.body?.resetToken === "string" ? req.body.resetToken.trim() : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    const confirmPassword = typeof req.body?.confirmPassword === "string" ? req.body.confirmPassword : "";

    if (!username || !resetToken) {
      return res.status(400).json({
        ok: false,
        message: "Your password reset session has expired. Please start again.",
      });
    }

    if (!newPassword || newPassword.length < 6 || newPassword.length > 12) {
      return res.status(400).json({
        ok: false,
        message: "Your new password must be between 6 and 12 characters.",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        ok: false,
        message: "The two passwords do not match. Please type them again.",
      });
    }

    const tokenHash = crypto.createHash("sha256").update(resetToken).digest("hex");
    const user = await userModel.findOne({
      username: { $regex: `^${escapeRegex(username)}$`, $options: "i" },
      resetTokenHash: tokenHash,
      resetTokenExpiresAt: { $gt: new Date() },
    });

    if (!user) {
      return res.status(400).json({
        ok: false,
        message: "Your password reset session has expired. Please start the reset again.",
      });
    }

    const saltRounds = Number(process.env.saltRounds) || 10;
    user.password = await bcrypt.hash(newPassword, saltRounds);
    user.resetTokenHash = null;
    user.resetTokenExpiresAt = null;
    await user.save();

    return res.json({
      ok: true,
      message: "Your password has been updated! You can now log in with your new password.",
    });
  } catch (err) {
    console.error("Forgot password reset error:", err);
    return res.status(500).json({
      ok: false,
      message: "Could not save your new password. Please try again.",
    });
  }
}
