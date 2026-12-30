import crypto from "crypto";
import { userModel } from "../../models/models.js";
import { getResendClient, sendVerificationCodeEmail } from "./resendClient.js";
import {
  consumePhoneProofToken,
  findUserByUsernameInsensitive,
  validatePhoneProofToken,
} from "../auth/resetSessionStore.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_RE = /^\d{6}$/;
const ALLOWED_PURPOSES = new Set(["verification", "signup", "reset"]);

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const VERIFIED_SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes to finish signup
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const RATE_WINDOW_MS = 15 * 60 * 1000;
const MAX_IP_SENDS = 10;
const MAX_EMAIL_SENDS = 5;

const MAX_VERIFICATION_KEYS = 5000;
const MAX_SEND_RATE_KEYS = 5000;

const verificationStore = new Map();
const sendRateStore = new Map();

function enforceMapCap(map, maxKeys) {
  while (map.size >= maxKeys) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

function hashValue(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function safeEqualHex(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
}

function cleanupExpiredEntries() {
  const now = Date.now();
  for (const [key, entry] of verificationStore.entries()) {
    const expiry = entry.verified ? entry.verifiedExpiresAt : entry.expiresAt;
    if (!expiry || now > expiry) {
      verificationStore.delete(key);
    }
  }
  if (verificationStore.size >= MAX_VERIFICATION_KEYS) {
    enforceMapCap(verificationStore, MAX_VERIFICATION_KEYS);
  }
  if (sendRateStore.size > 1000) {
    for (const [key, entry] of sendRateStore.entries()) {
      if (now - entry.windowStart > RATE_WINDOW_MS) {
        sendRateStore.delete(key);
      }
    }
  }
  if (sendRateStore.size >= MAX_SEND_RATE_KEYS) {
    enforceMapCap(sendRateStore, MAX_SEND_RATE_KEYS);
  }
}

function checkRateLimit(key, maxLimit) {
  const now = Date.now();
  const entry = sendRateStore.get(key);
  if (!entry || now - entry.windowStart > RATE_WINDOW_MS) {
    if (!sendRateStore.has(key) && sendRateStore.size >= MAX_SEND_RATE_KEYS) {
      enforceMapCap(sendRateStore, MAX_SEND_RATE_KEYS);
    }
    sendRateStore.set(key, { count: 1, windowStart: now });
    return true;
  }
  if (entry.count >= maxLimit) return false;
  entry.count += 1;
  return true;
}

export function normalizeEmail(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim().toLowerCase();
}

function normalizeUsername(raw) {
  if (typeof raw !== "string") return "";
  return raw.trim();
}

function normalizePurpose(raw) {
  if (typeof raw !== "string") return "verification";
  const cleaned = raw.trim().toLowerCase();
  return ALLOWED_PURPOSES.has(cleaned) ? cleaned : "verification";
}

function buildStoreKey(purpose, email, username = "") {
  if (purpose === "reset") {
    return `reset:${username.toLowerCase()}:${email}`;
  }
  return `${purpose}:${email}`;
}

export function maskEmail(email) {
  const parts = String(email || "").split("@");
  if (parts.length !== 2) return email;
  const [local, domain] = parts;
  if (local.length <= 2) return `${local[0] || "*"}*@${domain}`;
  return `${local.slice(0, 2)}***@${domain}`;
}

export async function issueAndSendCode({
  email,
  purpose = "verification",
  username = "",
  pendingEmailSave = false,
  clientIp = "unknown",
}) {
  cleanupExpiredEntries();

  const cleanEmail = normalizeEmail(email);
  const cleanUser = normalizeUsername(username);
  const cleanPurpose = normalizePurpose(purpose);

  if (!cleanEmail || cleanEmail.length > 254 || !EMAIL_RE.test(cleanEmail)) {
    return {
      ok: false,
      status: 400,
      emailSent: false,
      message: "Please enter a valid email address (for example, name@example.com).",
    };
  }

  if (!checkRateLimit(`send:ip:${clientIp}`, MAX_IP_SENDS)) {
    return {
      ok: false,
      status: 429,
      emailSent: false,
      message: "Too many verification requests. Please wait a few minutes before trying again.",
    };
  }

  if (!checkRateLimit(`send:email:${cleanPurpose}:${cleanEmail}`, MAX_EMAIL_SENDS)) {
    return {
      ok: false,
      status: 429,
      emailSent: false,
      message: "Too many verification codes were sent to this email recently. Please try again later.",
    };
  }

  const storeKey = buildStoreKey(cleanPurpose, cleanEmail, cleanUser);
  const existingEntry = verificationStore.get(storeKey);
  if (
    existingEntry &&
    !existingEntry.verified &&
    Date.now() - existingEntry.sentAt < RESEND_COOLDOWN_MS
  ) {
    const waitSeconds = Math.ceil(
      (RESEND_COOLDOWN_MS - (Date.now() - existingEntry.sentAt)) / 1000
    );
    return {
      ok: false,
      status: 429,
      emailSent: false,
      retryAfterSeconds: waitSeconds,
      message: `Please wait ${waitSeconds} seconds before requesting a new code.`,
    };
  }

  if (!getResendClient()) {
    return {
      ok: false,
      status: 503,
      emailSent: false,
      message: "Email not sent. Email verification service is not configured yet.",
    };
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashValue(`${storeKey}:${code}`);
  const now = Date.now();

  verificationStore.set(storeKey, {
    email: cleanEmail,
    username: cleanPurpose === "reset" ? cleanUser : "",
    purpose: cleanPurpose,
    pendingEmailSave: Boolean(pendingEmailSave),
    codeHash,
    sentAt: now,
    expiresAt: now + CODE_TTL_MS,
    attempts: 0,
    verified: false,
    verificationTokenHash: null,
    verifiedExpiresAt: null,
  });

  const emailResult = await sendVerificationCodeEmail({
    to: cleanEmail,
    code,
    purpose: cleanPurpose,
  });

  if (!emailResult.ok) {
    verificationStore.delete(storeKey);
    return {
      ok: false,
      status: emailResult.status || 502,
      emailSent: false,
      message: emailResult.message || "Email not sent. Could not deliver your verification code.",
    };
  }

  return {
    ok: true,
    status: 200,
    emailSent: true,
    expiresInSeconds: Math.floor(CODE_TTL_MS / 1000),
    message:
      cleanPurpose === "reset"
        ? `We sent a 6-digit verification code to ${maskEmail(cleanEmail)}. Enter it below to continue.`
        : "Email sent! Enter the 6-digit verification code sent to your inbox.",
  };
}

export async function sendVerificationCodeHandler(req, res) {
  try {
    const purpose = normalizePurpose(req.body?.purpose);
    const clientIp = String(req.ip || req.headers["x-forwarded-for"] || "unknown");

    if (purpose === "reset") {
      const username = normalizeUsername(req.body?.username);
      const phoneProofToken =
        typeof req.body?.phoneProofToken === "string"
          ? req.body.phoneProofToken.trim()
          : "";

      if (!username || !validatePhoneProofToken(username, phoneProofToken)) {
        return res.status(403).json({
          ok: false,
          emailSent: false,
          message: "Please confirm your username and account phone number first.",
        });
      }

      const user = await findUserByUsernameInsensitive(
        username,
        { _id: 1, username: 1, email: 1 },
        { lean: true }
      );
      if (!user) {
        return res.status(404).json({
          ok: false,
          emailSent: false,
          message: "We could not find that account. Please re-enter your username.",
        });
      }

      const dbEmail = normalizeEmail(user.email);
      const hasSavedEmail = Boolean(dbEmail && EMAIL_RE.test(dbEmail));
      const targetEmail = hasSavedEmail ? dbEmail : normalizeEmail(req.body?.email);

      if (!targetEmail || targetEmail.length > 254 || !EMAIL_RE.test(targetEmail)) {
        return res.status(400).json({
          ok: false,
          emailSent: false,
          message: "Please enter a valid email address (for example, name@example.com).",
        });
      }

      if (!hasSavedEmail) {
        const emailOwner = await userModel
          .findOne({ email: targetEmail, username: { $ne: user.username } }, { _id: 1 })
          .lean();
        if (emailOwner) {
          return res.status(409).json({
            ok: false,
            emailSent: false,
            message: "That email is already linked to another account. Please use a different email address.",
          });
        }
      }

      const result = await issueAndSendCode({
        email: targetEmail,
        purpose: "reset",
        username: user.username,
        pendingEmailSave: !hasSavedEmail,
        clientIp,
      });

      return res.status(result.status).json({
        ok: result.ok,
        emailSent: result.emailSent,
        expiresInSeconds: result.expiresInSeconds,
        retryAfterSeconds: result.retryAfterSeconds,
        maskedEmail: maskEmail(targetEmail),
        message: result.message,
      });
    }

    const email = normalizeEmail(req.body?.email);
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return res.status(400).json({
        ok: false,
        emailSent: false,
        message: "Please enter a valid email address (for example, name@example.com).",
      });
    }

    if (purpose === "signup") {
      const existingUser = await userModel.findOne({ email }, { _id: 1 }).lean();
      if (existingUser) {
        return res.status(409).json({
          ok: false,
          emailSent: false,
          message: "An account with that email already exists.",
        });
      }
    }

    const result = await issueAndSendCode({
      email,
      purpose,
      clientIp,
    });

    return res.status(result.status).json({
      ok: result.ok,
      emailSent: result.emailSent,
      expiresInSeconds: result.expiresInSeconds,
      retryAfterSeconds: result.retryAfterSeconds,
      message: result.message,
    });
  } catch (err) {
    console.error("sendVerificationCodeHandler error:", err);
    return res.status(500).json({
      ok: false,
      emailSent: false,
      message: "Email not sent. Please try again in a moment.",
    });
  }
}

export async function verifyCodeHandler(req, res) {
  try {
    cleanupExpiredEntries();

    const purpose = normalizePurpose(req.body?.purpose);
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";

    if (!CODE_RE.test(code)) {
      return res.status(400).json({
        ok: false,
        message: "Please enter the 6-digit verification code sent to your email.",
      });
    }

    if (purpose === "reset") {
      const username = normalizeUsername(req.body?.username);
      const phoneProofToken =
        typeof req.body?.phoneProofToken === "string"
          ? req.body.phoneProofToken.trim()
          : "";

      if (!username || !validatePhoneProofToken(username, phoneProofToken)) {
        return res.status(403).json({
          ok: false,
          message: "Please confirm your username and account phone number first.",
        });
      }

      const user = await findUserByUsernameInsensitive(username);
      if (!user) {
        return res.status(404).json({
          ok: false,
          message: "We could not find that account. Please start the reset again.",
        });
      }

      const dbEmail = normalizeEmail(user.email);
      const hasSavedEmail = Boolean(dbEmail && EMAIL_RE.test(dbEmail));
      const targetEmail = hasSavedEmail ? dbEmail : normalizeEmail(req.body?.email);

      if (!targetEmail || targetEmail.length > 254 || !EMAIL_RE.test(targetEmail)) {
        return res.status(400).json({
          ok: false,
          message: "Please enter a valid email address.",
        });
      }

      const storeKey = buildStoreKey("reset", targetEmail, user.username);
      const entry = verificationStore.get(storeKey);

      if (!entry || entry.verified || Date.now() > entry.expiresAt) {
        if (entry && Date.now() > entry.expiresAt) {
          verificationStore.delete(storeKey);
        }
        return res.status(400).json({
          ok: false,
          message: "That verification code is invalid or expired. Tap 'Resend code' to get a new one.",
        });
      }

      const providedHash = hashValue(`${storeKey}:${code}`);
      if (!safeEqualHex(providedHash, entry.codeHash)) {
        entry.attempts += 1;
        if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
          verificationStore.delete(storeKey);
          return res.status(400).json({
            ok: false,
            message: "Too many wrong attempts. Tap 'Resend code' to get a new verification code.",
          });
        }
        return res.status(400).json({
          ok: false,
          message: `That code is incorrect. You have ${MAX_VERIFY_ATTEMPTS - entry.attempts} attempt(s) left.`,
        });
      }

      verificationStore.delete(storeKey);

      let emailSaved = false;
      if (!hasSavedEmail) {
        const emailOwner = await userModel
          .findOne({ email: targetEmail, username: { $ne: user.username } }, { _id: 1 })
          .lean();
        if (emailOwner) {
          return res.status(409).json({
            ok: false,
            message: "That email is already linked to another account. Please use a different email address.",
          });
        }
        user.email = targetEmail;
        user.emailVerified = true;
        emailSaved = true;
      }

      const resetToken = crypto.randomBytes(32).toString("hex");
      user.resetTokenHash = hashValue(resetToken);
      user.resetTokenExpiresAt = new Date(Date.now() + CODE_TTL_MS);
      await user.save();

      consumePhoneProofToken(user.username, phoneProofToken);

      return res.json({
        ok: true,
        verified: true,
        resetToken,
        username: user.username,
        emailSaved,
        message: emailSaved
          ? "Email verified and saved to your account! Now enter a new password."
          : "Email confirmed! Now enter a new password for your account.",
      });
    }

    const email = normalizeEmail(req.body?.email);
    if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
      return res.status(400).json({
        ok: false,
        message: "Enter a valid email.",
      });
    }

    const storeKey = buildStoreKey(purpose, email);
    const entry = verificationStore.get(storeKey);

    if (!entry || entry.verified || Date.now() > entry.expiresAt) {
      if (entry && Date.now() > entry.expiresAt) {
        verificationStore.delete(storeKey);
      }
      return res.status(400).json({
        ok: false,
        message: "Code invalid or expired.",
      });
    }

    const providedHash = hashValue(`${storeKey}:${code}`);
    if (!safeEqualHex(providedHash, entry.codeHash)) {
      entry.attempts += 1;
      if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
        verificationStore.delete(storeKey);
        return res.status(400).json({
          ok: false,
          message: "Too many attempts. Resend code.",
        });
      }
      return res.status(400).json({
        ok: false,
        message: `Wrong code. ${MAX_VERIFY_ATTEMPTS - entry.attempts} tries left.`,
      });
    }

    const verificationToken = crypto.randomBytes(32).toString("hex");
    entry.verified = true;
    entry.codeHash = null;
    entry.verificationTokenHash = hashValue(verificationToken);
    entry.verifiedExpiresAt = Date.now() + VERIFIED_SESSION_TTL_MS;

    return res.json({
      ok: true,
      verified: true,
      verificationToken,
      message: "Email verified.",
    });
  } catch (err) {
    console.error("verifyCodeHandler error:", err);
    return res.status(500).json({
      ok: false,
      message: "Verification failed. Try again.",
    });
  }
}

export function consumeSignupVerificationToken(email, token) {
  cleanupExpiredEntries();

  const normalizedEmail = normalizeEmail(email);
  const rawToken = typeof token === "string" ? token.trim() : "";
  if (!normalizedEmail || !rawToken) return false;

  const storeKey = `signup:${normalizedEmail}`;
  const entry = verificationStore.get(storeKey);
  if (
    !entry ||
    !entry.verified ||
    !entry.verificationTokenHash ||
    Date.now() > entry.verifiedExpiresAt
  ) {
    return false;
  }

  const providedHash = hashValue(rawToken);
  if (!safeEqualHex(providedHash, entry.verificationTokenHash)) {
    return false;
  }

  verificationStore.delete(storeKey);
  return true;
}
