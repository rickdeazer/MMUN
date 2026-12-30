(function () {
  "use strict";

  const DB_NAME = "mmun_chat_cache_v1";
  const DB_VERSION = 1;
  const STORE_THREADS = "threads";
  const STORE_IMAGES = "images";
  const STORE_META = "meta";

  const MAX_CACHED_DMS = 3;
  const MAX_CACHED_GROUPS = 3;
  const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
  const MAX_IMAGES_PER_SWEEP = 80;

  let dbPromise = null;
  const objectUrlByUrl = new Map(); // rawUrl -> blob: URL
  const imageReadInFlight = new Map(); // rawUrl -> Promise<string>
  const imageFetchInFlight = new Map(); // rawUrl -> Promise<boolean>

  function norm(v) {
    return String(v || "").trim().toLowerCase();
  }

  function threadKey(ownerUser, kind, targetId) {
    return `${norm(ownerUser)}::${norm(kind)}::${norm(targetId)}`;
  }

  function isCacheableImageUrl(url) {
    const raw = String(url || "").trim();
    if (!raw) return false;
    if (raw.startsWith("data:") || raw.startsWith("blob:")) return false;
    if (/^\/?(assets|images)\/default/i.test(raw)) return false;
    if (raw.includes("default-profile") || raw.includes("placeholder")) return false;
    if (raw.startsWith("/") || raw.startsWith("http://") || raw.startsWith("https://")) {
      return true;
    }
    return false;
  }

  function normalizeImageKey(url) {
    const raw = String(url || "").trim();
    if (!raw) return "";
    try {
      const parsed = new URL(raw, window.location.origin);
      if (parsed.origin === window.location.origin) {
        return parsed.pathname + parsed.search;
      }
      return parsed.href;
    } catch (_) {
      return raw;
    }
  }

  function hasIndexedDb() {
    return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
  }

  function openDb() {
    if (!hasIndexedDb()) return Promise.resolve(null);
    if (dbPromise) return dbPromise;

    dbPromise = new Promise((resolve) => {
      try {
        const req = window.indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = (event) => {
          const db = event.target.result;
          if (!db.objectStoreNames.contains(STORE_THREADS)) {
            const store = db.createObjectStore(STORE_THREADS, { keyPath: "key" });
            store.createIndex("owner_kind", ["owner", "kind"], { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_IMAGES)) {
            const imgStore = db.createObjectStore(STORE_IMAGES, { keyPath: "url" });
            imgStore.createIndex("savedAt", "savedAt", { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_META)) {
            db.createObjectStore(STORE_META, { keyPath: "key" });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });

    return dbPromise;
  }

  function idbGet(storeName, key) {
    return openDb().then((db) => {
      if (!db) return null;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, "readonly");
          const req = tx.objectStore(storeName).get(key);
          req.onsuccess = () => resolve(req.result || null);
          req.onerror = () => resolve(null);
        } catch (_) {
          resolve(null);
        }
      });
    });
  }

  function idbPut(storeName, value) {
    return openDb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, "readwrite");
          tx.objectStore(storeName).put(value);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
          tx.onabort = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    });
  }

  function idbDelete(storeName, key) {
    return openDb().then((db) => {
      if (!db) return false;
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, "readwrite");
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch (_) {
          resolve(false);
        }
      });
    });
  }

  function idbGetAll(storeName) {
    return openDb().then((db) => {
      if (!db) return [];
      return new Promise((resolve) => {
        try {
          const tx = db.transaction(storeName, "readonly");
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
          req.onerror = () => resolve([]);
        } catch (_) {
          resolve([]);
        }
      });
    });
  }

  function extractImageUrlsFromMessage(msg) {
    const urls = [];
    if (!msg || typeof msg !== "object") return urls;
    // Never cache view-once photos locally in IndexedDB
    if (msg.viewOnce) return urls;
    const rawText = typeof msg.text === "string" ? msg.text.trim() : "";
    const textMediaUrl = rawText.startsWith("image-")
      ? rawText.slice(6).trim()
      : msg.type === "image" || msg.type === "gif"
        ? rawText
        : null;
    const candidates = [
      msg.imageUrl,
      msg.mediaUrl,
      msg.fileUrl,
      msg.image,
      textMediaUrl,
      msg.avatar,
      msg.profilePic,
      msg.senderAvatar,
      msg.fromProfilePic,
      msg.content && typeof msg.content === "string" && (msg.type === "image" || msg.type === "gif") ? msg.content : null,
      msg.message && typeof msg.message === "string" && (msg.type === "image" || msg.type === "gif") ? msg.message : null,
    ];
    for (const c of candidates) {
      if (isCacheableImageUrl(c)) urls.push(normalizeImageKey(c));
    }
    if (Array.isArray(msg.attachments)) {
      for (const a of msg.attachments) {
        if (a && isCacheableImageUrl(a.url)) urls.push(normalizeImageKey(a.url));
      }
    }
    if (msg.data && typeof msg.data === "object") {
      if (isCacheableImageUrl(msg.data.imageUrl)) urls.push(normalizeImageKey(msg.data.imageUrl));
      if (isCacheableImageUrl(msg.data.url)) urls.push(normalizeImageKey(msg.data.url));
    }
    return urls;
  }

  function collectImageUrlsFromThread(record) {
    const out = new Set();
    if (!record) return out;
    if (record.meta) {
      const m = record.meta;
      [m.profilePic, m.avatar, m.icon, m.groupIcon, m.photoUrl].forEach((u) => {
        if (isCacheableImageUrl(u)) out.add(normalizeImageKey(u));
      });
    }
    const msgs = Array.isArray(record.messages) ? record.messages : [];
    for (const msg of msgs) {
      for (const u of extractImageUrlsFromMessage(msg)) out.add(u);
    }
    return out;
  }

  function computeLatest(messages) {
    if (!Array.isArray(messages) || messages.length === 0) {
      return { latestMsgId: "", latestMsgAt: 0 };
    }
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (!m) continue;
      const id = String(m._id || m.id || "").trim();
      const ts = new Date(m.createdAt || m.timestamp || m.timeStamp || m.time || 0).getTime() || 0;
      if (id && !id.startsWith("tmp_") && !id.startsWith("temp_")) {
        return { latestMsgId: id, latestMsgAt: ts };
      }
    }
    const last = messages[messages.length - 1];
    return {
      latestMsgId: String((last && (last._id || last.id)) || ""),
      latestMsgAt: new Date((last && (last.createdAt || last.timestamp)) || 0).getTime() || 0,
    };
  }

  function dedupeMessages(messages) {
    const byId = new Map();
    const noId = [];
    for (const m of Array.isArray(messages) ? messages : []) {
      if (!m) continue;
      const id = String(m._id || m.id || "").trim();
      if (!id) {
        noId.push(m);
        continue;
      }
      if (byId.has(id)) {
        byId.set(id, { ...byId.get(id), ...m });
      } else {
        byId.set(id, m);
      }
    }
    const merged = Array.from(byId.values()).concat(noId);
    merged.sort((a, b) => {
      const ta = new Date(a.createdAt || a.timestamp || a.timeStamp || a.time || 0).getTime() || 0;
      const tb = new Date(b.createdAt || b.timestamp || b.timeStamp || b.time || 0).getTime() || 0;
      return ta - tb;
    });
    return merged;
  }

  function getMsgId(m) {
    return String((m && (m._id || m.id)) || "").trim();
  }

  async function pruneOwnerKind(ownerUser, kind) {
    const db = await openDb();
    if (!db) return;

    const owner = norm(ownerUser);
    const k = norm(kind);
    const limit = k === "group" ? MAX_CACHED_GROUPS : MAX_CACHED_DMS;

    const allThreads = await idbGetAll(STORE_THREADS);
    const matching = allThreads
      .filter((t) => t.owner === owner && t.kind === k)
      .sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));

    if (matching.length <= limit) return;

    const toKeep = matching.slice(0, limit);
    const toEvict = matching.slice(limit);

    for (const item of toEvict) {
      await idbDelete(STORE_THREADS, item.key);
    }

    // Collect URLs referenced by remaining threads (and meta snapshots if needed)
    const remaining = allThreads.filter(
      (t) => !(t.owner === owner && t.kind === k) || toKeep.some((kept) => kept.key === t.key)
    );
    const referencedUrls = new Set();
    for (const t of remaining) {
      for (const u of collectImageUrlsFromThread(t)) referencedUrls.add(u);
    }

    // Clean up evicted thread image blobs that are no longer referenced anywhere
    for (const evicted of toEvict) {
      const urls = collectImageUrlsFromThread(evicted);
      for (const u of urls) {
        if (!referencedUrls.has(u)) {
          await idbDelete(STORE_IMAGES, u);
          const objUrl = objectUrlByUrl.get(u);
          if (objUrl) {
            try { URL.revokeObjectURL(objUrl); } catch (_) {}
            objectUrlByUrl.delete(u);
          }
        }
      }
    }
  }

  async function getThread(ownerUser, kind, targetId) {
    if (!ownerUser || !kind || !targetId) return null;
    const record = await idbGet(STORE_THREADS, threadKey(ownerUser, kind, targetId));
    if (!record) return null;
    return record;
  }

  async function saveThread(ownerUser, kind, targetId, payload = {}) {
    if (!ownerUser || !kind || !targetId) return null;
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    const now = Date.now();

    const messages = dedupeMessages(
      Array.isArray(payload.messages)
        ? payload.messages
        : existing && Array.isArray(existing.messages)
        ? existing.messages
        : []
    );

    // Keep reasonable cap per cached thread so IDB stays snappy
    const capped = messages.length > 220 ? messages.slice(messages.length - 220) : messages;
    const latest = computeLatest(capped);

    const record = {
      key,
      owner: norm(ownerUser),
      kind: norm(kind),
      targetId: norm(targetId),
      meta: payload.meta ? { ...(existing ? existing.meta : {}), ...payload.meta } : (existing ? existing.meta : null),
      messages: capped,
      oldestId: payload.oldestId !== undefined ? payload.oldestId : (existing ? existing.oldestId : ""),
      hasMore: payload.hasMore !== undefined ? Boolean(payload.hasMore) : (existing ? Boolean(existing.hasMore) : false),
      latestMsgId: payload.latestMsgId || latest.latestMsgId || (existing ? existing.latestMsgId : ""),
      latestMsgAt: payload.latestMsgAt || latest.latestMsgAt || (existing ? existing.latestMsgAt : 0),
      lastOpenedAt: payload.lastOpenedAt || now,
      updatedAt: now,
    };

    await idbPut(STORE_THREADS, record);
    await pruneOwnerKind(ownerUser, kind);

    // Warm images in background without blocking caller
    const urls = Array.from(collectImageUrlsFromThread(record));
    if (urls.length) {
      cacheImages(urls);
    }

    return record;
  }

  async function touchThread(ownerUser, kind, targetId) {
    if (!ownerUser || !kind || !targetId) return null;
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    if (!existing) return null;
    existing.lastOpenedAt = Date.now();
    await idbPut(STORE_THREADS, existing);
    await pruneOwnerKind(ownerUser, kind);
    return existing;
  }

  async function upsertMessage(ownerUser, kind, targetId, msg) {
    if (!ownerUser || !kind || !targetId || !msg) return null;
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    if (!existing) return null;

    const id = getMsgId(msg);
    const msgs = Array.isArray(existing.messages) ? existing.messages.slice() : [];
    const idx = id ? msgs.findIndex((m) => getMsgId(m) === id) : -1;

    if (idx >= 0) {
      msgs[idx] = { ...msgs[idx], ...msg };
    } else {
      msgs.push(msg);
    }

    const deduped = dedupeMessages(msgs);
    const capped = deduped.length > 220 ? deduped.slice(deduped.length - 220) : deduped;
    const latest = computeLatest(capped);

    existing.messages = capped;
    if (latest.latestMsgId) existing.latestMsgId = latest.latestMsgId;
    if (latest.latestMsgAt) existing.latestMsgAt = latest.latestMsgAt;
    existing.updatedAt = Date.now();
    await idbPut(STORE_THREADS, existing);

    const imgs = extractImageUrlsFromMessage(msg);
    if (imgs.length) cacheImages(imgs);
    return existing;
  }

  async function appendMessages(ownerUser, kind, targetId, incomingMsgs) {
    if (!ownerUser || !kind || !targetId || !Array.isArray(incomingMsgs) || !incomingMsgs.length) {
      return null;
    }
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    if (!existing) return null;

    const merged = dedupeMessages((existing.messages || []).concat(incomingMsgs));
    const capped = merged.length > 220 ? merged.slice(merged.length - 220) : merged;
    const latest = computeLatest(capped);

    existing.messages = capped;
    if (latest.latestMsgId) existing.latestMsgId = latest.latestMsgId;
    if (latest.latestMsgAt) existing.latestMsgAt = latest.latestMsgAt;
    existing.updatedAt = Date.now();
    await idbPut(STORE_THREADS, existing);

    const urls = [];
    for (const m of incomingMsgs) urls.push(...extractImageUrlsFromMessage(m));
    if (urls.length) cacheImages(urls);
    return existing;
  }

  async function removeMessage(ownerUser, kind, targetId, msgId) {
    if (!ownerUser || !kind || !targetId || !msgId) return null;
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    if (!existing) return null;

    const idStr = String(msgId).trim();
    existing.messages = (existing.messages || []).filter((m) => getMsgId(m) !== idStr);
    const latest = computeLatest(existing.messages);
    existing.latestMsgId = latest.latestMsgId;
    existing.latestMsgAt = latest.latestMsgAt;
    existing.updatedAt = Date.now();
    await idbPut(STORE_THREADS, existing);
    return existing;
  }

  async function patchMessage(ownerUser, kind, targetId, msgId, updaterFn) {
    if (!ownerUser || !kind || !targetId || !msgId || typeof updaterFn !== "function") return null;
    const key = threadKey(ownerUser, kind, targetId);
    const existing = await idbGet(STORE_THREADS, key);
    if (!existing) return null;

    const idStr = String(msgId).trim();
    let changed = false;
    existing.messages = (existing.messages || []).map((m) => {
      if (getMsgId(m) !== idStr) return m;
      const next = updaterFn({ ...m });
      changed = true;
      return next || m;
    });

    if (changed) {
      existing.updatedAt = Date.now();
      await idbPut(STORE_THREADS, existing);
    }
    return existing;
  }

  async function saveMeta(key, value) {
    if (!key) return false;
    return idbPut(STORE_META, { key: String(key), value, updatedAt: Date.now() });
  }

  async function getMeta(key) {
    if (!key) return null;
    const rec = await idbGet(STORE_META, String(key));
    return rec ? rec.value : null;
  }

  async function loadBlobUrlFromIdb(rawUrl) {
    if (!isCacheableImageUrl(rawUrl)) return rawUrl;
    const key = normalizeImageKey(rawUrl);
    if (objectUrlByUrl.has(key)) return objectUrlByUrl.get(key);
    if (imageReadInFlight.has(key)) return imageReadInFlight.get(key);

    const p = idbGet(STORE_IMAGES, key)
      .then((rec) => {
        if (rec && rec.blob) {
          const objUrl = URL.createObjectURL(rec.blob);
          objectUrlByUrl.set(key, objUrl);
          return objUrl;
        }
        return "";
      })
      .catch(() => "")
      .finally(() => {
        imageReadInFlight.delete(key);
      });

    imageReadInFlight.set(key, p);
    return p;
  }

  function getImageSrc(url) {
    if (!isCacheableImageUrl(url)) return url;
    const key = normalizeImageKey(url);
    if (objectUrlByUrl.has(key)) return objectUrlByUrl.get(key);
    // Warm IDB object URL lookup asynchronously for subsequent renders
    loadBlobUrlFromIdb(key);
    return url;
  }

  async function fetchAndStoreImage(url) {
    if (!isCacheableImageUrl(url)) return false;
    const key = normalizeImageKey(url);
    if (imageFetchInFlight.has(key)) return imageFetchInFlight.get(key);

    const p = (async () => {
      try {
        const existing = await idbGet(STORE_IMAGES, key);
        if (existing && existing.blob) {
          if (!objectUrlByUrl.has(key)) {
            objectUrlByUrl.set(key, URL.createObjectURL(existing.blob));
          }
          return true;
        }

        const isSameOrigin = (() => {
          try {
            return new URL(key, window.location.origin).origin === window.location.origin;
          } catch (_) {
            return key.startsWith("/");
          }
        })();

        const resp = await fetch(key, {
          mode: isSameOrigin ? "same-origin" : "cors",
          credentials: isSameOrigin ? "same-origin" : "omit",
          cache: "force-cache",
        });
        if (!resp.ok) return false;
        const ctype = String(resp.headers.get("content-type") || "").toLowerCase();
        if (ctype && !ctype.startsWith("image/")) return false;

        const blob = await resp.blob();
        if (!blob || blob.size === 0 || blob.size > MAX_IMAGE_BYTES) return false;

        await idbPut(STORE_IMAGES, {
          url: key,
          blob,
          mimeType: blob.type || ctype || "image/jpeg",
          size: blob.size,
          savedAt: Date.now(),
        });

        if (!objectUrlByUrl.has(key)) {
          objectUrlByUrl.set(key, URL.createObjectURL(blob));
        }
        return true;
      } catch (_) {
        return false;
      } finally {
        imageFetchInFlight.delete(key);
      }
    })();

    imageFetchInFlight.set(key, p);
    return p;
  }

  function cacheImages(urls) {
    if (!Array.isArray(urls) || !urls.length) return;
    const unique = Array.from(new Set(urls.filter(isCacheableImageUrl).map(normalizeImageKey))).slice(
      0,
      MAX_IMAGES_PER_SWEEP
    );
    if (!unique.length) return;

    // Gentle concurrency of 3 so we never saturate network
    let idx = 0;
    const worker = async () => {
      while (idx < unique.length) {
        const u = unique[idx++];
        await fetchAndStoreImage(u);
      }
    };
    const count = Math.min(3, unique.length);
    for (let i = 0; i < count; i += 1) {
      worker();
    }
  }

  function seedImageBlob(rawUrl, blob) {
    if (!isCacheableImageUrl(rawUrl) || !blob || blob.size === 0 || blob.size > MAX_IMAGE_BYTES) {
      return "";
    }
    const key = normalizeImageKey(rawUrl);
    if (!objectUrlByUrl.has(key)) {
      if (objectUrlByUrl.size >= 160) {
        const oldestKey = objectUrlByUrl.keys().next().value;
        if (oldestKey !== undefined) {
          const oldObj = objectUrlByUrl.get(oldestKey);
          objectUrlByUrl.delete(oldestKey);
          try { if (oldObj) URL.revokeObjectURL(oldObj); } catch (_) {}
        }
      }
      objectUrlByUrl.set(key, URL.createObjectURL(blob));
    }
    idbPut(STORE_IMAGES, {
      url: key,
      blob,
      mimeType: blob.type || "image/jpeg",
      size: blob.size,
      savedAt: Date.now(),
    }).catch(() => {});
    return objectUrlByUrl.get(key) || "";
  }

  function hydrateImageEl(imgEl, rawUrl, fallbackUrl) {
    if (!imgEl) return;
    const url = String(rawUrl || "").trim();
    if (!url) {
      if (fallbackUrl) imgEl.src = fallbackUrl;
      return;
    }
    if (!isCacheableImageUrl(url)) {
      if (imgEl.getAttribute("src") !== url) imgEl.src = url;
      return;
    }

    const key = normalizeImageKey(url);
    imgEl.dataset.mmunImgKey = key;

    const cached = objectUrlByUrl.get(key);
    if (cached) {
      if (imgEl.getAttribute("src") !== cached) imgEl.src = cached;
      return;
    }

    loadBlobUrlFromIdb(key).then((blobUrl) => {
      if (imgEl.dataset.mmunImgKey !== key) return;
      if (blobUrl) {
        if (imgEl.getAttribute("src") !== blobUrl) imgEl.src = blobUrl;
      } else {
        const currentAttr = imgEl.getAttribute("src") || "";
        const alreadyShowingSame = currentAttr === url || imgEl.src === url;
        if (!alreadyShowingSame) imgEl.src = url;
        // Skip duplicate CORS fetch if the browser already loaded this image
        if (!(alreadyShowingSame && imgEl.complete && imgEl.naturalWidth > 0)) {
          fetchAndStoreImage(key);
        }
      }
    });
  }

  function hydrateBgEl(el, rawUrl, fallbackUrl) {
    if (!el) return;
    const url = String(rawUrl || "").trim();
    if (!url) {
      if (fallbackUrl) el.style.backgroundImage = `url("${fallbackUrl}")`;
      return;
    }
    if (!isCacheableImageUrl(url)) {
      el.style.backgroundImage = `url("${url}")`;
      return;
    }

    const key = normalizeImageKey(url);
    el.dataset.mmunBgKey = key;

    const cached = objectUrlByUrl.get(key);
    if (cached) {
      el.style.backgroundImage = `url("${cached}")`;
      return;
    }

    // Check IDB first for instant offline paint; fallback to network URL
    loadBlobUrlFromIdb(key).then((blobUrl) => {
      if (el.dataset.mmunBgKey !== key) return;
      if (blobUrl) {
        el.style.backgroundImage = `url("${blobUrl}")`;
      } else {
        el.style.backgroundImage = `url("${url}")`;
        fetchAndStoreImage(key);
      }
    });
  }

  window.MMUNChatCache = {
    MAX_CACHED_DMS,
    MAX_CACHED_GROUPS,
    getThread,
    saveThread,
    touchThread,
    upsertMessage,
    appendMessages,
    removeMessage,
    patchMessage,
    saveMeta,
    getMeta,
    getImageSrc,
    seedImageBlob,
    cacheImages,
    hydrateImageEl,
    hydrateBgEl,
    normalizeImageKey,
  };
})();
