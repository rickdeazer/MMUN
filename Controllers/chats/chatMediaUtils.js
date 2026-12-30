export const MAX_GALLERY_IMAGES = 12;
export const MAX_SAVED_MEDIA_ITEMS = 200;

const ALLOWED_MESSAGE_TYPES = new Set(["text", "image", "form", "gif"]);

export function normalizeChatUsername(value) {
  return String(value || "").trim();
}

export function extractRawMediaUrl(msg) {
  if (!msg || typeof msg !== "object") return "";
  if (msg.image && typeof msg.image === "string" && msg.image.trim()) {
    return msg.image.trim();
  }
  const rawText = String(msg.text || "").trim();
  if (rawText.startsWith("image-")) {
    return rawText.slice(6).trim();
  }
  if (rawText.startsWith("gif-")) {
    return rawText.slice(4).trim();
  }
  if (msg.type === "image" || msg.type === "gif") {
    return rawText;
  }
  return "";
}

export function isSafeMediaUrl(rawUrl) {
  const value = String(rawUrl || "").trim();
  if (!value || value.length > 2048) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  if (value.startsWith("/")) {
    // Disallow protocol-relative URLs like //evil.com
    return !value.startsWith("//");
  }
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export function normalizeMessageType(rawType) {
  const t = String(rawType || "text").trim().toLowerCase();
  return ALLOWED_MESSAGE_TYPES.has(t) ? t : "text";
}

export function isMessageParticipant(msg, username) {
  const actor = normalizeChatUsername(username).toLowerCase();
  if (!msg || !actor) return false;
  const from = normalizeChatUsername(msg.from).toLowerCase();
  const to = normalizeChatUsername(msg.to).toLowerCase();
  return actor === from || actor === to;
}

/**
 * Defense-in-depth check ensuring a conversation preview row truly involves `me`.
 */
export function isConversationRowOwnedByUser(row, me) {
  const actor = normalizeChatUsername(me).toLowerCase();
  const peer = normalizeChatUsername(row?.username).toLowerCase();
  const lastFrom = normalizeChatUsername(row?.lastMessageFrom || row?.from).toLowerCase();
  if (!actor || !peer || peer === actor) return false;
  if (!lastFrom) return true;
  return lastFrom === actor || lastFrom === peer;
}

export function maskConversationLastMessage(row) {
  const copy = { ...row };
  const msgType = String(copy.lastMessageType || "text").toLowerCase();
  if (copy.lastMessageViewOnce) {
    copy.lastMessage = copy.lastMessageViewOnceOpened
      ? "Opened view-once photo"
      : "View once photo";
  } else if (msgType === "gif") {
    copy.lastMessage = "GIF";
  }
  return copy;
}

/**
 * Serializes a DM document for API/Socket output.
 * View-once photo URLs are ALWAYS stripped from history/list/socket payloads so they
 * can only be revealed once by the intended recipient through the atomic open endpoint.
 */
export function serializeMessageForParticipant(msg) {
  if (!msg || typeof msg !== "object") return msg;
  const base = typeof msg.toObject === "function" ? msg.toObject() : { ...msg };
  if (base._id != null) base._id = String(base._id);

  const isViewOnce = Boolean(base.viewOnce);
  if (isViewOnce) {
    base.text = "";
    base.image = "";
    base.viewOnce = true;
    base.viewOnceOpened = Boolean(base.viewOnceOpened);
    base.viewOnceOpenedAt = base.viewOnceOpenedAt || null;
    base.viewOnceOpenedBy = base.viewOnceOpenedBy || "";
  } else {
    base.viewOnce = false;
    base.viewOnceOpened = Boolean(base.viewOnceOpened);
  }

  base.pinned = Boolean(base.pinned);
  base.pinnedBy = base.pinnedBy || "";
  base.pinnedAt = base.pinnedAt || null;
  return base;
}

export function parseGalleryLinks(raw) {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : String(raw).split(",");
  const seen = new Set();
  const out = [];
  for (const item of items) {
    const clean = String(item || "").trim();
    if (!clean || !isSafeMediaUrl(clean) || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
  }
  return out;
}

export function mergeGalleryWithCap(keptUrls, newUrls, maxCount = MAX_GALLERY_IMAGES) {
  const merged = parseGalleryLinks([...(Array.isArray(keptUrls) ? keptUrls : []), ...(Array.isArray(newUrls) ? newUrls : [])]);
  if (merged.length > maxCount) {
    return {
      ok: false,
      error: `You can keep up to ${maxCount} gallery photos. Remove ${merged.length - maxCount} photo(s) to continue.`,
      urls: merged.slice(0, maxCount),
      max: maxCount,
      attempted: merged.length,
    };
  }
  return {
    ok: true,
    urls: merged,
    max: maxCount,
    attempted: merged.length,
  };
}
