const CACHE_TTL_MS = 2 * 60 * 1000;
const MAX_CACHE_ENTRIES = 50;
const gifCache = new Map();

function getCached(key) {
  const entry = gifCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.ts > CACHE_TTL_MS) {
    gifCache.delete(key);
    return null;
  }
  return entry.data;
}

function setCached(key, data) {
  if (gifCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = gifCache.keys().next().value;
    if (oldestKey !== undefined) gifCache.delete(oldestKey);
  }
  gifCache.set(key, { ts: Date.now(), data });
}

function isHttpsUrl(url) {
  const s = String(url || "").trim();
  if (!s) return false;
  try {
    return new URL(s).protocol === "https:";
  } catch {
    return false;
  }
}

function detectGifProvider() {
  if (String(process.env.GIPHY_API_KEY || "").trim()) {
    return { name: "giphy", key: String(process.env.GIPHY_API_KEY).trim() };
  }
  if (String(process.env.TENOR_API_KEY || "").trim()) {
    return { name: "tenor", key: String(process.env.TENOR_API_KEY).trim() };
  }
  if (String(process.env.KLIPY_API_KEY || "").trim()) {
    return { name: "klipy", key: String(process.env.KLIPY_API_KEY).trim() };
  }
  return null;
}

async function fetchGiphy(key, query, limit, offset) {
  const endpoint = query ? "search" : "trending";
  const params = new URLSearchParams({
    api_key: key,
    limit: String(limit),
    offset: String(offset),
    rating: "pg-13",
  });
  if (query) params.set("q", query);

  const resp = await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error(`GIF provider returned HTTP ${resp.status}`);
  const payload = await resp.json();
  const list = Array.isArray(payload?.data) ? payload.data : [];
  const items = list
    .map((g) => {
      const url = g?.images?.downsized?.url || g?.images?.original?.url || "";
      const preview =
        g?.images?.fixed_width_small?.url ||
        g?.images?.fixed_width?.url ||
        g?.images?.preview_gif?.url ||
        url;
      if (!isHttpsUrl(url)) return null;
      return {
        id: String(g?.id || ""),
        title: String(g?.title || "GIF").slice(0, 80),
        url,
        previewUrl: isHttpsUrl(preview) ? preview : url,
        width: Number(g?.images?.fixed_width?.width || 0),
        height: Number(g?.images?.fixed_width?.height || 0),
      };
    })
    .filter(Boolean);

  const nextOffset = offset + items.length;
  const total = Number(payload?.pagination?.total_count || 0);
  return {
    items,
    nextPos: nextOffset < total ? String(nextOffset) : "",
  };
}

async function fetchTenor(key, query, limit, pos) {
  const endpoint = query ? "search" : "featured";
  const params = new URLSearchParams({
    key,
    limit: String(limit),
    media_filter: "gif,tinygif",
    contentfilter: "medium",
    client_key: "mmun_chat",
  });
  if (query) params.set("q", query);
  if (pos) params.set("pos", pos);

  const resp = await fetch(`https://tenor.googleapis.com/v2/${endpoint}?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error(`GIF provider returned HTTP ${resp.status}`);
  const payload = await resp.json();
  const list = Array.isArray(payload?.results) ? payload.results : [];
  const items = list
    .map((g) => {
      const url = g?.media_formats?.gif?.url || "";
      const preview = g?.media_formats?.tinygif?.url || url;
      if (!isHttpsUrl(url)) return null;
      const dims = Array.isArray(g?.media_formats?.tinygif?.dims)
        ? g.media_formats.tinygif.dims
        : [0, 0];
      return {
        id: String(g?.id || ""),
        title: String(g?.content_description || "GIF").slice(0, 80),
        url,
        previewUrl: isHttpsUrl(preview) ? preview : url,
        width: Number(dims[0] || 0),
        height: Number(dims[1] || 0),
      };
    })
    .filter(Boolean);

  return {
    items,
    nextPos: String(payload?.next || ""),
  };
}

async function fetchKlipy(key, query, limit, pos) {
  const endpoint = query ? "search" : "featured";
  const params = new URLSearchParams({
    key,
    limit: String(limit),
    media_filter: "gif,tinygif",
  });
  if (query) params.set("q", query);
  if (pos) params.set("pos", pos);

  const resp = await fetch(`https://api.klipy.com/v2/${endpoint}?${params.toString()}`, {
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) throw new Error(`GIF provider returned HTTP ${resp.status}`);
  const payload = await resp.json();
  const list = Array.isArray(payload?.results) ? payload.results : [];
  const items = list
    .map((g) => {
      const url = g?.media_formats?.gif?.url || g?.file?.hd?.gif?.url || "";
      const preview = g?.media_formats?.tinygif?.url || g?.file?.sm?.gif?.url || url;
      if (!isHttpsUrl(url)) return null;
      return {
        id: String(g?.id || ""),
        title: String(g?.title || g?.content_description || "GIF").slice(0, 80),
        url,
        previewUrl: isHttpsUrl(preview) ? preview : url,
        width: 0,
        height: 0,
      };
    })
    .filter(Boolean);

  return {
    items,
    nextPos: String(payload?.next || ""),
  };
}

/**
 * GET /api/gifs?q=<search>&pos=<cursor>&limit=<n>
 * Server-side GIF proxy so API keys are never exposed to the browser.
 */
export async function searchGifs(req, res) {
  try {
    const provider = detectGifProvider();
    if (!provider) {
      return res.json({
        ok: true,
        configured: false,
        provider: null,
        items: [],
        nextPos: "",
        message: "Live GIF search is not configured yet. Add GIPHY_API_KEY or TENOR_API_KEY in server env, or upload a .gif file from your device.",
      });
    }

    const query = String(req.query?.q || "").trim().slice(0, 80);
    const pos = String(req.query?.pos || "").trim().slice(0, 64);
    const rawLimit = Number.parseInt(req.query?.limit, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(30, Math.max(1, rawLimit)) : 20;
    const cacheKey = `${provider.name}:${query.toLowerCase()}:${pos}:${limit}`;

    const cached = getCached(cacheKey);
    if (cached) {
      return res.json({
        ok: true,
        configured: true,
        provider: provider.name,
        ...cached,
      });
    }

    let result;
    if (provider.name === "giphy") {
      const offset = Number.parseInt(pos, 10);
      result = await fetchGiphy(
        provider.key,
        query,
        limit,
        Number.isFinite(offset) && offset >= 0 ? offset : 0,
      );
    } else if (provider.name === "tenor") {
      result = await fetchTenor(provider.key, query, limit, pos);
    } else {
      result = await fetchKlipy(provider.key, query, limit, pos);
    }

    setCached(cacheKey, result);
    return res.json({
      ok: true,
      configured: true,
      provider: provider.name,
      ...result,
    });
  } catch (err) {
    console.warn("GIF proxy error:", err?.message || err);
    return res.status(502).json({
      ok: false,
      configured: true,
      items: [],
      nextPos: "",
      message: "GIF search is temporarily unavailable. Try again or upload a .gif file.",
    });
  }
}
