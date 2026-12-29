import crypto from "crypto";

const ALGO = "aes-256-gcm";
const IV_BYTES = 12;
const VERSION_PREFIX = "v1:";

function deriveEncryptionKey(customSecret = "") {
  const raw = String(
    customSecret ||
      process.env.COIN_CONFIG_SECRET ||
      process.env.JWT_SECRET ||
      process.env.ADMIN_PASSCODE ||
      process.env.DB_PASSWORD ||
      "",
  ).trim();
  if (!raw) return null;
  return crypto.createHash("sha256").update(`mmun-coin-secret-box:${raw}`).digest();
}

export function canEncryptSecrets(customSecret = "") {
  return Boolean(deriveEncryptionKey(customSecret));
}

export function encryptSecret(plainText = "", customSecret = "") {
  const value = String(plainText || "").trim();
  if (!value) return "";
  const key = deriveEncryptionKey(customSecret);
  if (!key) {
    throw new Error("Server encryption key is missing. Set JWT_SECRET or COIN_CONFIG_SECRET first.");
  }
  const iv = crypto.randomBytes(IV_BYTES);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${VERSION_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSecret(encoded = "", customSecret = "") {
  const raw = String(encoded || "").trim();
  if (!raw) return "";
  if (!raw.startsWith(VERSION_PREFIX)) return "";
  const key = deriveEncryptionKey(customSecret);
  if (!key) return "";
  try {
    const parts = raw.slice(VERSION_PREFIX.length).split(":");
    if (parts.length !== 3) return "";
    const iv = Buffer.from(parts[0], "base64");
    const tag = Buffer.from(parts[1], "base64");
    const data = Buffer.from(parts[2], "base64");
    const decipher = crypto.createDecipheriv(ALGO, key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
  } catch {
    return "";
  }
}

export function maskSecret(value = "") {
  const clean = String(value || "").trim();
  if (!clean) return "";
  if (clean.length <= 8) return "••••••••";
  const prefix = clean.slice(0, Math.min(8, clean.indexOf("_", 3) > 0 ? clean.lastIndexOf("_") + 1 : 6));
  const suffix = clean.slice(-4);
  return `${prefix}••••${suffix}`;
}
