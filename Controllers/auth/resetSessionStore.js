import crypto from "crypto";
import { userModel } from "../../models/models.js";

const PHONE_PROOF_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PHONE_PROOF_KEYS = 5000;
const phoneProofStore = new Map();

export function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function findUserByUsernameInsensitive(
  username,
  projection = null,
  { lean = false } = {}
) {
  const clean = typeof username === "string" ? username.trim() : "";
  if (!clean) return null;
  const query = { username: { $regex: `^${escapeRegex(clean)}$`, $options: "i" } };
  const cursor = projection ? userModel.findOne(query, projection) : userModel.findOne(query);
  return lean ? cursor.lean() : cursor;
}

function hashToken(token) {
  return crypto.createHash("sha256").update(String(token)).digest("hex");
}

function cleanupExpiredProofs() {
  const now = Date.now();
  for (const [key, entry] of phoneProofStore.entries()) {
    if (!entry || now > entry.expiresAt) {
      phoneProofStore.delete(key);
    }
  }
}

export function createPhoneProofToken(username) {
  cleanupExpiredProofs();
  const cleanKey = String(username || "").trim().toLowerCase();
  if (!phoneProofStore.has(cleanKey) && phoneProofStore.size >= MAX_PHONE_PROOF_KEYS) {
    const oldest = phoneProofStore.keys().next().value;
    if (oldest !== undefined) phoneProofStore.delete(oldest);
  }
  const token = crypto.randomBytes(32).toString("hex");
  phoneProofStore.set(cleanKey, {
    tokenHash: hashToken(token),
    expiresAt: Date.now() + PHONE_PROOF_TTL_MS,
  });
  return token;
}

export function validatePhoneProofToken(username, token) {
  cleanupExpiredProofs();
  const cleanKey = typeof username === "string" ? username.trim().toLowerCase() : "";
  const rawToken = typeof token === "string" ? token.trim() : "";
  if (!cleanKey || !rawToken) return false;

  const entry = phoneProofStore.get(cleanKey);
  if (!entry || Date.now() > entry.expiresAt) {
    phoneProofStore.delete(cleanKey);
    return false;
  }

  const providedHash = hashToken(rawToken);
  if (providedHash.length !== entry.tokenHash.length) return false;
  return crypto.timingSafeEqual(
    Buffer.from(providedHash, "utf8"),
    Buffer.from(entry.tokenHash, "utf8")
  );
}

export function consumePhoneProofToken(username, token) {
  const valid = validatePhoneProofToken(username, token);
  if (valid && typeof username === "string") {
    phoneProofStore.delete(username.trim().toLowerCase());
  }
  return valid;
}
