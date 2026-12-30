import crypto from "crypto";
import fs from "fs";
import net from "net";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
  HeadObjectCommand,
} from "@aws-sdk/client-s3";

let cachedClient = null;
let cachedConfigSignature = "";

const MIME_MAP = new Map([
  [".m3u8", "application/vnd.apple.mpegurl"],
  [".ts", "video/mp2t"],
  [".m4s", "video/iso.segment"],
  [".mp4", "video/mp4"],
  [".m4v", "video/mp4"],
  [".webm", "video/webm"],
  [".mov", "video/quicktime"],
  [".mkv", "video/x-matroska"],
  [".avi", "video/x-msvideo"],
  [".webp", "image/webp"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".png", "image/png"],
  [".gif", "image/gif"],
  [".svg", "image/svg+xml"],
  [".avif", "image/avif"],
  [".pdf", "application/pdf"],
  [".doc", "application/msword"],
  [".docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"],
  [".ppt", "application/vnd.ms-powerpoint"],
  [".pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  [".xls", "application/vnd.ms-excel"],
  [".xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  [".csv", "text/csv; charset=utf-8"],
  [".txt", "text/plain; charset=utf-8"],
  [".json", "application/json"],
]);

const VIDEO_EXT_SET = new Set([".mp4", ".mov", ".webm", ".m4v", ".mkv", ".avi", ".3gp", ".mpeg", ".mpg"]);

export function getR2Config() {
  const accountId = String(process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = String(process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = String(process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucketName = String(process.env.R2_BUCKET_NAME || "").trim();
  const publicUrl = getR2PublicBaseUrl();
  return { accountId, accessKeyId, secretAccessKey, bucketName, publicUrl };
}

export function getR2PublicBaseUrl() {
  const raw = String(process.env.R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}`;
    }
  } catch {
    // Ignore malformed R2_PUBLIC_URL
  }
  return "";
}

export function isR2Configured() {
  const cfg = getR2Config();
  return Boolean(
    cfg.accountId &&
      cfg.accessKeyId &&
      cfg.secretAccessKey &&
      cfg.bucketName &&
      cfg.publicUrl,
  );
}

/**
 * Returns non-secret diagnostic status explaining exactly why R2 is ready or disabled.
 * Never returns credential/secret values — only variable names, booleans, and validation reasons.
 */
export function diagnoseR2Config() {
  const rawAccountId = String(process.env.R2_ACCOUNT_ID || "").trim();
  const rawAccessKeyId = String(process.env.R2_ACCESS_KEY_ID || "").trim();
  const rawSecretKey = String(process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const rawBucket = String(process.env.R2_BUCKET_NAME || "").trim();
  const rawPublicUrl = String(process.env.R2_PUBLIC_URL || "").trim();
  const rawEndpoint = String(process.env.R2_ENDPOINT || "").trim();

  const missingKeys = [];
  const malformedKeys = [];
  const detectedAliases = [];
  const presentKeys = [];

  const checkPresence = (name, val) => {
    if (val) presentKeys.push(name);
    else missingKeys.push(name);
  };

  checkPresence("R2_ACCOUNT_ID", rawAccountId);
  checkPresence("R2_ACCESS_KEY_ID", rawAccessKeyId);
  checkPresence("R2_SECRET_ACCESS_KEY", rawSecretKey);
  checkPresence("R2_BUCKET_NAME", rawBucket);
  checkPresence("R2_PUBLIC_URL", rawPublicUrl);

  if (rawPublicUrl) {
    try {
      const parsed = new URL(rawPublicUrl);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        malformedKeys.push({ key: "R2_PUBLIC_URL", reason: "must start with https:// or http://" });
      }
    } catch {
      malformedKeys.push({ key: "R2_PUBLIC_URL", reason: "invalid URL (missing https:// prefix?)" });
    }
  }

  if (rawAccountId && /^https?:\/\//i.test(rawAccountId)) {
    malformedKeys.push({
      key: "R2_ACCOUNT_ID",
      reason: "should be the account ID string only, not a full URL",
    });
  }

  if (!rawAccountId && rawEndpoint) {
    detectedAliases.push(
      "R2_ENDPOINT is set, but this app checks R2_ACCOUNT_ID to build the S3 endpoint.",
    );
  }

  const configured = missingKeys.length === 0 && malformedKeys.length === 0;
  let summary = "R2 active (all 5 required R2_* variables present and valid).";
  if (!configured) {
    const parts = [];
    if (missingKeys.length) parts.push(`Missing: ${missingKeys.join(", ")}`);
    if (malformedKeys.length) {
      parts.push(`Malformed: ${malformedKeys.map((m) => `${m.key} (${m.reason})`).join(", ")}`);
    }
    if (detectedAliases.length) parts.push(detectedAliases.join(" "));
    summary = parts.join(" · ");
  }

  return {
    configured,
    missingKeys,
    malformedKeys,
    detectedAliases,
    presentKeys,
    bucketSet: Boolean(rawBucket),
    publicUrlValid: Boolean(rawPublicUrl && !malformedKeys.some((m) => m.key === "R2_PUBLIC_URL")),
    accountIdSet: Boolean(rawAccountId),
    endpointSet: Boolean(rawEndpoint),
    summary,
  };
}

export function isImageKitEnvConfigured() {
  return Boolean(
    String(process.env.publicKey || "").trim() &&
      String(process.env.privateKey || "").trim() &&
      String(process.env.urlEndpoint || "").trim(),
  );
}

function getR2Client() {
  const cfg = getR2Config();
  if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
    throw new Error(
      "Cloudflare R2 is not configured (missing R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, or R2_BUCKET_NAME).",
    );
  }
  const sig = `${cfg.accountId}:${cfg.accessKeyId}:${cfg.secretAccessKey}:${cfg.bucketName}`;
  if (!cachedClient || cachedConfigSignature !== sig) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${cfg.accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    });
    cachedConfigSignature = sig;
  }
  return { client: cachedClient, cfg };
}

export function getCacheControlForKey(key) {
  const lower = String(key || "").trim().toLowerCase().split("?")[0];
  if (lower.endsWith(".m3u8")) {
    return "public, max-age=60";
  }
  return "public, max-age=31536000, immutable";
}

export function guessMimeType(filenameOrKey, explicitMime = "") {
  const ext = path.extname(String(filenameOrKey || "").split("?")[0]).toLowerCase();
  if (ext && MIME_MAP.has(ext)) {
    return MIME_MAP.get(ext);
  }
  const cleanExplicit = String(explicitMime || "").trim();
  if (cleanExplicit && cleanExplicit !== "application/octet-stream") {
    return cleanExplicit;
  }
  return "application/octet-stream";
}

export function normalizeR2Key(rawKey) {
  const cleaned = String(rawKey || "")
    .replace(/\\/g, "/")
    .split("/")
    .map((seg) => seg.trim())
    .filter((seg) => seg && seg !== "." && seg !== "..")
    .map((seg) => seg.replace(/[^a-zA-Z0-9._-]/g, "_"))
    .filter(Boolean)
    .join("/");

  if (!cleaned) {
    throw new Error("Invalid R2 object key");
  }
  return cleaned;
}

export function buildR2Key(folder = "", fileName = "file", useUniqueFileName = false) {
  const cleanFolder = String(folder || "")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  const rawName = String(fileName || "file").trim() || "file";
  const parsed = path.posix.parse(rawName.replace(/\\/g, "/"));
  const safeBase = (parsed.name || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
  const safeExt = (parsed.ext || "").replace(/[^a-zA-Z0-9.]/g, "");
  const uniquePart = useUniqueFileName
    ? `-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`
    : "";

  const finalFile = `${safeBase}${uniquePart}${safeExt}`;
  return normalizeR2Key(cleanFolder ? `${cleanFolder}/${finalFile}` : finalFile);
}

export function getR2KeyUrl(key) {
  const base = getR2PublicBaseUrl();
  if (!base) {
    throw new Error("R2_PUBLIC_URL is not configured.");
  }
  const normalized = normalizeR2Key(key);
  const encodedPath = normalized
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  return `${base}/${encodedPath}`;
}

export function isR2PublicUrl(rawUrl) {
  const base = getR2PublicBaseUrl();
  if (!base || typeof rawUrl !== "string") return false;
  const trimmed = rawUrl.trim();
  return trimmed.startsWith(`${base}/`) || trimmed === base;
}

export function extractR2KeyFromUrl(rawUrl) {
  const base = getR2PublicBaseUrl();
  if (!base || typeof rawUrl !== "string") return "";
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith(`${base}/`)) return "";
  const rawRest = trimmed.slice(base.length + 1).split(/[?#]/)[0];
  try {
    const decoded = rawRest
      .split("/")
      .map((s) => decodeURIComponent(s))
      .join("/");
    return normalizeR2Key(decoded);
  } catch {
    return "";
  }
}

function isPrivateOrLoopbackHost(hostname) {
  const host = String(hostname || "").toLowerCase().trim();
  if (!host) return true;
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return true;
  }
  const ipType = net.isIP(host);
  if (ipType === 4) {
    const parts = host.split(".").map((n) => Number.parseInt(n, 10));
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  } else if (ipType === 6) {
    if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
      return true;
    }
  }
  return false;
}

export function isAllowedImageKitUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackHost(host)) return false;

    const allowedHosts = new Set(["ik.imagekit.io"]);
    const envEndpoint = String(process.env.urlEndpoint || "").trim();
    if (envEndpoint) {
      try {
        const ep = new URL(envEndpoint);
        if (ep.hostname) allowedHosts.add(ep.hostname.toLowerCase());
      } catch {
        // Ignore invalid optional env
      }
    }
    return allowedHosts.has(host) || host.endsWith(".imagekit.io");
  } catch {
    return false;
  }
}

export function extractImageKitPathInfo(rawUrl) {
  if (!isAllowedImageKitUrl(rawUrl)) {
    throw new Error("URL is not an allowed ImageKit media URL.");
  }
  const trimmedRaw = String(rawUrl).trim();
  if (/(\/|\\|%2f|%5c)(\.\.|%2e%2e|\.%2e|%2e\.)(\/|\\|%2f|%5c|\?|#|$)/i.test(trimmedRaw)) {
    throw new Error("Unsafe path traversal segments in ImageKit URL.");
  }

  const parsed = new URL(trimmedRaw);
  const rawSegments = parsed.pathname
    .split("/")
    .filter(Boolean)
    .map((seg) => {
      try {
        return decodeURIComponent(seg);
      } catch {
        return seg;
      }
    });

  if (rawSegments.length === 0) {
    throw new Error("ImageKit URL has no file path.");
  }

  let pathSegments = [...rawSegments];
  const host = parsed.hostname.toLowerCase();
  if (host === "ik.imagekit.io" && pathSegments.length >= 2) {
    // Standard ImageKit endpoint: https://ik.imagekit.io/<imagekitId>/<exact/file/path>
    pathSegments = pathSegments.slice(1);
  } else {
    const envEndpoint = String(process.env.urlEndpoint || "").trim();
    if (envEndpoint) {
      try {
        const ep = new URL(envEndpoint);
        const epSegs = ep.pathname.split("/").filter(Boolean);
        if (
          ep.hostname.toLowerCase() === host &&
          epSegs.length > 0 &&
          pathSegments.length > epSegs.length &&
          epSegs.every((s, idx) => pathSegments[idx] === s)
        ) {
          pathSegments = pathSegments.slice(epSegs.length);
        }
      } catch {
        // ignore
      }
    }
  }

  // Strip optional ImageKit path transformations such as /tr:w-400,q-80/...
  pathSegments = pathSegments.filter((seg) => !seg.startsWith("tr:"));
  if (pathSegments.length === 0) {
    throw new Error("ImageKit URL did not resolve to a file key.");
  }
  if (pathSegments.some((seg) => seg === "." || seg === ".." || seg.includes(".."))) {
    throw new Error("Unsafe path segments in ImageKit URL.");
  }

  const r2Key = normalizeR2Key(pathSegments.join("/"));
  const posixParsed = path.posix.parse(r2Key);
  const ext = (posixParsed.ext || "").toLowerCase();
  const withoutExt = posixParsed.dir ? `${posixParsed.dir}/${posixParsed.name}` : posixParsed.name;

  return {
    sourceUrl: parsed.href,
    r2Key,
    dir: posixParsed.dir || "",
    baseName: posixParsed.name || "media",
    ext,
    withoutExt,
    isVideo: VIDEO_EXT_SET.has(ext) || ext === ".m3u8",
  };
}

export async function uploadBufferToR2({ key, body, contentType, cacheControl }) {
  const { client, cfg } = getR2Client();
  const normalizedKey = normalizeR2Key(key);
  const buffer = Buffer.isBuffer(body) ? body : Buffer.from(body || "");
  const resolvedContentType = contentType || guessMimeType(normalizedKey);
  const resolvedCacheControl = cacheControl || getCacheControlForKey(normalizedKey);

  await client.send(
    new PutObjectCommand({
      Bucket: cfg.bucketName,
      Key: normalizedKey,
      Body: buffer,
      ContentType: resolvedContentType,
      CacheControl: resolvedCacheControl,
      ContentLength: buffer.length,
    }),
  );

  return {
    key: normalizedKey,
    url: getR2KeyUrl(normalizedKey),
    size: buffer.length,
    contentType: resolvedContentType,
    cacheControl: resolvedCacheControl,
  };
}

export async function uploadFileToR2({ key, filePath, contentType, cacheControl, abortSignal }) {
  const { client, cfg } = getR2Client();
  const normalizedKey = normalizeR2Key(key);
  const resolvedContentType = contentType || guessMimeType(normalizedKey || filePath);
  const resolvedCacheControl = cacheControl || getCacheControlForKey(normalizedKey);
  const stat = await fs.promises.stat(filePath);

  let stream = null;
  try {
    stream = fs.createReadStream(filePath);
    await client.send(
      new PutObjectCommand({
        Bucket: cfg.bucketName,
        Key: normalizedKey,
        Body: stream,
        ContentType: resolvedContentType,
        CacheControl: resolvedCacheControl,
        ContentLength: stat.size,
      }),
      abortSignal ? { abortSignal } : undefined,
    );
  } finally {
    stream?.destroy();
  }

  return {
    key: normalizedKey,
    url: getR2KeyUrl(normalizedKey),
    size: stat.size,
    contentType: resolvedContentType,
    cacheControl: resolvedCacheControl,
  };
}

export async function deleteFromR2(keyOrUrl) {
  if (!isR2Configured() || !keyOrUrl) return false;
  let key = String(keyOrUrl).trim();
  if (/^https?:\/\//i.test(key)) {
    key = extractR2KeyFromUrl(key);
  } else {
    try {
      key = normalizeR2Key(key);
    } catch {
      key = "";
    }
  }
  if (!key) return false;

  const { client, cfg } = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: cfg.bucketName,
      Key: key,
    }),
  );
  return true;
}

export async function headR2Object(key) {
  if (!isR2Configured() || !key) return null;
  const { client, cfg } = getR2Client();
  try {
    return await client.send(
      new HeadObjectCommand({
        Bucket: cfg.bucketName,
        Key: normalizeR2Key(key),
      }),
    );
  } catch {
    return null;
  }
}

const MAX_STREAM_BUFFER_BYTES = Number(process.env.R2_MAX_STREAM_BUFFER_BYTES || 25 * 1024 * 1024);

async function streamToBuffer(readable) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of readable) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > MAX_STREAM_BUFFER_BYTES) {
      try {
        readable.destroy?.();
      } catch {}
      throw new Error(
        `Stream upload exceeded in-memory buffer limit (${MAX_STREAM_BUFFER_BYTES} bytes). Pass a file path or Buffer instead.`,
      );
    }
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/**
 * Compatibility adapter matching imagekit.upload({ file, fileName, folder, useUniqueFileName })
 * so every upload flow routes directly to Cloudflare R2 with exact Cache-Control headers.
 */
export async function uploadToR2({
  file,
  fileName = "upload",
  folder = "/uploads",
  useUniqueFileName = false,
  contentType = "",
  cacheControl = "",
}) {
  const key = buildR2Key(folder, fileName, Boolean(useUniqueFileName));
  const resolvedContentType = guessMimeType(key, contentType);
  const resolvedCacheControl = cacheControl || getCacheControlForKey(key);

  if (Buffer.isBuffer(file)) {
    const uploaded = await uploadBufferToR2({
      key,
      body: file,
      contentType: resolvedContentType,
      cacheControl: resolvedCacheControl,
    });
    return { url: uploaded.url, fileId: uploaded.key, key: uploaded.key };
  }

  if (typeof file === "string") {
    if (fs.existsSync(file)) {
      const uploaded = await uploadFileToR2({
        key,
        filePath: file,
        contentType: resolvedContentType,
        cacheControl: resolvedCacheControl,
      });
      return { url: uploaded.url, fileId: uploaded.key, key: uploaded.key };
    }
    const uploaded = await uploadBufferToR2({
      key,
      body: Buffer.from(file, "utf8"),
      contentType: resolvedContentType,
      cacheControl: resolvedCacheControl,
    });
    return { url: uploaded.url, fileId: uploaded.key, key: uploaded.key };
  }

  if (file && typeof file.pipe === "function") {
    if (typeof file.path === "string" && file.path && fs.existsSync(file.path)) {
      // Avoid buffering disk files into RAM; destroy the passed ReadStream and stream cleanly with ContentLength
      try {
        file.destroy?.();
      } catch {}
      const uploaded = await uploadFileToR2({
        key,
        filePath: file.path,
        contentType: resolvedContentType,
        cacheControl: resolvedCacheControl,
      });
      return { url: uploaded.url, fileId: uploaded.key, key: uploaded.key };
    }
    const buffer = await streamToBuffer(file);
    const uploaded = await uploadBufferToR2({
      key,
      body: buffer,
      contentType: resolvedContentType,
      cacheControl: resolvedCacheControl,
    });
    return { url: uploaded.url, fileId: uploaded.key, key: uploaded.key };
  }

  throw new Error("Unsupported file input for R2 upload.");
}

/**
 * SSRF-guarded streaming download from allowed ImageKit CDN host to a local temp file.
 */
export async function downloadImageKitMediaToFile(sourceUrl, destFilePath, options = {}) {
  const maxBytes = Number(options.maxBytes || 250 * 1024 * 1024);
  const timeoutMs = Number(options.timeoutMs || 90000);
  const externalSignal = options.signal || null;
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
  const info = extractImageKitPathInfo(sourceUrl);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error(`Download timed out after ${timeoutMs}ms`)), timeoutMs);
  const onExternalAbort = () => controller.abort(externalSignal.reason || new Error("Migration cancelled by admin"));
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      throw externalSignal.reason || new Error("Migration cancelled by admin");
    }
    externalSignal.addEventListener("abort", onExternalAbort, { once: true });
  }

  let currentUrl = info.sourceUrl;
  let response = null;

  try {
    for (let hops = 0; hops <= 3; hops += 1) {
      if (!isAllowedImageKitUrl(currentUrl)) {
        throw new Error("Redirect blocked: destination is not an allowed ImageKit host.");
      }
      response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        await response.body?.cancel().catch(() => {});
        if (!location) {
          throw new Error(`HTTP ${response.status} redirect with empty location`);
        }
        currentUrl = new URL(location, currentUrl).href;
        continue;
      }
      break;
    }

    if (!response || !response.ok || !response.body) {
      throw new Error(`ImageKit fetch failed with HTTP ${response?.status || "unknown"}`);
    }

    const declaredLen = Number(response.headers.get("content-length") || 0);
    if (declaredLen > maxBytes) {
      await response.body.cancel().catch(() => {});
      throw new Error(`File exceeds maximum allowed size (${Math.round(maxBytes / (1024 * 1024))} MB)`);
    }

    await fs.promises.mkdir(path.dirname(destFilePath), { recursive: true });
    let downloadedBytes = 0;
    let lastEmit = 0;
    const nodeStream = Readable.fromWeb(response.body);
    const onAbortStream = () => {
      nodeStream.destroy(externalSignal?.reason || controller.signal.reason || new Error("Download aborted"));
    };
    controller.signal.addEventListener("abort", onAbortStream, { once: true });

    nodeStream.on("data", (chunk) => {
      downloadedBytes += chunk.length;
      if (downloadedBytes > maxBytes) {
        nodeStream.destroy(new Error("Downloaded stream exceeded size limit"));
        return;
      }
      if (onProgress) {
        const now = Date.now();
        if (now - lastEmit >= 200) {
          lastEmit = now;
          const pct = declaredLen > 0 ? Math.min(99, Math.round((downloadedBytes / declaredLen) * 100)) : 0;
          onProgress({ loaded: downloadedBytes, total: declaredLen, percent: pct });
        }
      }
    });

    try {
      const writeStream = fs.createWriteStream(destFilePath);
      await pipeline(nodeStream, writeStream);
    } finally {
      controller.signal.removeEventListener("abort", onAbortStream);
    }

    if (onProgress) {
      onProgress({ loaded: downloadedBytes, total: declaredLen || downloadedBytes, percent: 100 });
    }

    const contentType = String(response.headers.get("content-type") || "").split(";")[0].trim();
    return {
      filePath: destFilePath,
      bytes: downloadedBytes,
      contentType: contentType || guessMimeType(info.r2Key),
      info,
    };
  } catch (err) {
    await fs.promises.unlink(destFilePath).catch(() => {});
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", onExternalAbort);
    }
  }
}

export function rewriteImageKitUrlToR2(rawUrl) {
  if (!isR2Configured() || !isAllowedImageKitUrl(rawUrl)) return rawUrl;
  try {
    const info = extractImageKitPathInfo(rawUrl);
    return getR2KeyUrl(info.r2Key);
  } catch {
    return rawUrl;
  }
}
