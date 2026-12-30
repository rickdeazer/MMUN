import fs from "fs";
import path from "path";
import { spawn } from "child_process";
import mongoose from "mongoose";
import { Posts } from "../models/models.js";
import { imagekit } from "../multer.js";
import {
  diagnoseR2Config,
  isR2Configured,
  isImageKitEnvConfigured,
  uploadBufferToR2,
  uploadFileToR2,
  deleteFromR2,
  normalizeR2Key,
} from "./r2Storage.js";
import { recordDiagnosticLog } from "./admin/systemDiagnosticsLogger.js";

const POSTER_CACHE_DIR = path.resolve(process.cwd(), "mediafiles", "reels", "posters");
const HLS_OUTPUT_DIR = path.resolve(process.cwd(), "mediafiles", "hls");
const RAW_VIDEO_DIR = path.resolve(process.cwd(), "mediafiles", "videos");
const TRANSCODE_QUEUE_DIR = path.resolve(process.cwd(), "uploads", "transcode-queue");
const FALLBACK_POSTER_PATH = path.resolve(
  process.cwd(),
  "public",
  "Assets",
  "media",
  "reels",
  "posters",
  "_fallback.webp",
);

const MAX_TRANSCODE_QUEUE = 20;
const IMAGEKIT_HOST_REGEX = /imagekit\.io/i;
const IMAGEKIT_429_COOLDOWN_MS = 10 * 60 * 1000;
const JOB_BACKOFF_429_MS = 15 * 60 * 1000;
const JOB_BACKOFF_4XX_MS = 6 * 60 * 60 * 1000;
const JOB_BACKOFF_ERROR_MS = 10 * 60 * 1000;
const MAX_BACKOFF_KEYS = 200;
const FFMPEG_BIN = process.env.FFMPEG_PATH || "ffmpeg";
const FFPROBE_BIN = process.env.FFPROBE_PATH || "ffprobe";
const FFMPEG_THREADS = String(process.env.FFMPEG_THREADS || "1").trim() || "1";

const transcodeQueue = [];
const activeOrQueuedKeys = new Set();
const failedJobBackoffMap = new Map();
const posterInFlight = new Map();
let remoteImageKitCooldownUntil = 0;
let isWorkerRunning = false;

function isImageKitUrl(rawUrl) {
  return IMAGEKIT_HOST_REGEX.test(String(rawUrl || ""));
}

function isImageKitCooldownActive() {
  return Date.now() < remoteImageKitCooldownUntil;
}

function markImageKitRateLimited(reason = "HTTP 429 Too Many Requests") {
  const wasCooling = isImageKitCooldownActive();
  remoteImageKitCooldownUntil = Math.max(
    remoteImageKitCooldownUntil,
    Date.now() + IMAGEKIT_429_COOLDOWN_MS,
  );
  if (!wasCooling) {
    recordDiagnosticLog({
      level: "warn",
      category: "transcode",
      event: "imagekit_rate_limit_cooldown",
      message: `ImageKit rate limit detected (${reason}). Pausing background remote fetches for 10 min.`,
      details: { stage: "cooldown", reason: String(reason).slice(0, 120) },
      dedupeKey: "imagekit_rate_limit_cooldown",
    });
  }
}

function setJobBackoff(jobKey, ttlMs) {
  if (!jobKey) return;
  const now = Date.now();
  if (failedJobBackoffMap.size >= MAX_BACKOFF_KEYS) {
    for (const [k, exp] of failedJobBackoffMap) {
      if (exp <= now) failedJobBackoffMap.delete(k);
    }
    if (failedJobBackoffMap.size >= MAX_BACKOFF_KEYS) {
      const oldest = failedJobBackoffMap.keys().next().value;
      if (oldest !== undefined) failedJobBackoffMap.delete(oldest);
    }
  }
  failedJobBackoffMap.set(jobKey, now + ttlMs);
}

function isJobBackedOff(jobKey) {
  const retryAt = failedJobBackoffMap.get(jobKey);
  if (!retryAt) return false;
  if (Date.now() >= retryAt) {
    failedJobBackoffMap.delete(jobKey);
    return false;
  }
  return true;
}

export function canBackfillRemoteVideo(rawUrl, postId = "", mediaIndex = 0) {
  const url = String(rawUrl || "").trim();
  if (!url || !/^https?:\/\//i.test(url)) return false;
  if (isImageKitUrl(url) && isImageKitCooldownActive()) return false;
  if (postId) {
    const jobKey = `${String(postId)}_${Number(mediaIndex) || 0}`;
    if (activeOrQueuedKeys.has(jobKey) || isJobBackedOff(jobKey)) return false;
  }
  return true;
}

function extractFfmpegErrorSummary(stderrText) {
  const text = String(stderrText || "");
  const httpMatch = text.match(/HTTP error (\d{3})\s*([^\r\n]*)/i);
  const httpStatus = httpMatch ? Number(httpMatch[1]) : 0;
  const isRateLimited =
    httpStatus === 429 ||
    /\b429\b.*too many requests/i.test(text) ||
    /too many requests/i.test(text);
  const isRemoteNotFound = httpStatus === 404 || httpStatus === 410;
  const isClientError =
    (httpStatus >= 400 && httpStatus < 500) ||
    /Server returned 4XX Client Error/i.test(text);

  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^(configuration:|libav|built with |ffmpeg version )/i.test(l));

  const priorityLine =
    lines.find((l) => /HTTP error \d{3}/i.test(l)) ||
    lines.find((l) => /Server returned \d|Error opening input|Invalid data|No such file|Connection timed out|Permission denied|Conversion failed|Error while/i.test(l)) ||
    lines.slice(-1)[0] ||
    "Unknown ffmpeg error";

  let summary = priorityLine.slice(0, 260);
  if (isRateLimited && !/429|too many requests/i.test(summary)) {
    summary = `HTTP 429 Too Many Requests (${summary})`;
  }

  return {
    summary,
    httpStatus: isRateLimited ? 429 : httpStatus,
    isRateLimited,
    isRemoteNotFound,
    isClientError,
  };
}

function ensureVideoDirs() {
  for (const dir of [POSTER_CACHE_DIR, HLS_OUTPUT_DIR, RAW_VIDEO_DIR, TRANSCODE_QUEUE_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

ensureVideoDirs();

export function isImageKitConfigured() {
  return isR2Configured() || isImageKitEnvConfigured();
}

export function getVideoCdnBaseUrl() {
  const raw = String(process.env.R2_PUBLIC_URL || "").trim().replace(/\/+$/, "");
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin + parsed.pathname.replace(/\/+$/, "");
    }
  } catch {
    // ignore malformed R2 public URL
  }
  return "";
}

export function applyVideoCdnUrl(rawUrl) {
  const url = String(rawUrl || "").trim();
  if (!url) return "";
  if (/^https?:\/\//i.test(url)) return url;
  const cdnBase = getVideoCdnBaseUrl();
  if (!cdnBase) return url;
  const normalizedPath = url.startsWith("/") ? url : `/${url}`;
  return `${cdnBase}${normalizedPath}`;
}

function createAbortError(message = "Operation cancelled by admin") {
  const err = new Error(message);
  err.name = "AbortError";
  return err;
}

function throwIfAborted(signal) {
  if (signal?.aborted) {
    throw signal.reason instanceof Error ? signal.reason : createAbortError();
  }
}

function parseFfmpegTimeSeconds(text) {
  const matches = String(text || "").match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/g);
  if (!matches || !matches.length) return null;
  const last = matches[matches.length - 1];
  const m = last.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

function runCommand(bin, args, timeoutMs = 180000, options = {}) {
  const { signal = null, onStderr = null } = options;
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : createAbortError());
      return;
    }

    const proc = spawn(bin, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let settled = false;

    const cleanup = () => {
      clearTimeout(timer);
      if (signal) {
        signal.removeEventListener("abort", onAbort);
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err);
    };

    const killProc = () => {
      try {
        proc.kill("SIGTERM");
      } catch {}
      setTimeout(() => {
        try {
          if (!proc.killed) proc.kill("SIGKILL");
        } catch {}
      }, 1000);
    };

    const onAbort = () => {
      killProc();
      fail(signal.reason instanceof Error ? signal.reason : createAbortError());
    };

    const timer = setTimeout(() => {
      killProc();
      fail(new Error(`${bin} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    if (signal) {
      signal.addEventListener("abort", onAbort, { once: true });
    }

    proc.stdout.on("data", (chunk) => {
      if (stdout.length < 256000) stdout += chunk.toString();
    });
    proc.stderr.on("data", (chunk) => {
      const str = chunk.toString();
      if (stderr.length < 256000) stderr += str;
      if (onStderr) {
        try {
          onStderr(str);
        } catch {}
      }
    });

    proc.on("error", (err) => fail(err));

    proc.on("close", (code) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (code === 0) {
        resolve({ stdout, stderr });
      } else {
        const parsed = extractFfmpegErrorSummary(stderr);
        const err = new Error(`${bin} exited with code ${code}: ${parsed.summary}`);
        if (parsed.httpStatus) err.httpStatus = parsed.httpStatus;
        if (parsed.isRateLimited) err.isRateLimited = true;
        if (parsed.isRemoteNotFound) err.isRemoteNotFound = true;
        if (parsed.isClientError) err.isClientError = true;
        reject(err);
      }
    });
  });
}

export async function probeVideoStream(inputSource, options = {}) {
  try {
    const { stdout } = await runCommand(
      FFPROBE_BIN,
      [
        "-v",
        "warning",
        "-print_format",
        "json",
        "-show_streams",
        "-show_format",
        String(inputSource),
      ],
      20000,
      { signal: options.signal || null },
    );
    const meta = JSON.parse(stdout || "{}");
    const streams = Array.isArray(meta.streams) ? meta.streams : [];
    const videoStream = streams.find((s) => s.codec_type === "video") || null;
    const audioStream = streams.find((s) => s.codec_type === "audio") || null;
    const width = Number(videoStream?.width) || 0;
    const height = Number(videoStream?.height) || 0;
    const duration = Number(meta?.format?.duration) || Number(videoStream?.duration) || 0;
    return {
      width,
      height,
      duration,
      hasVideo: Boolean(videoStream),
      hasAudio: Boolean(audioStream),
      videoCodec: String(videoStream?.codec_name || ""),
    };
  } catch (err) {
    if (err?.isRateLimited || err?.isRemoteNotFound || err?.isClientError) {
      return {
        width: 0,
        height: 0,
        duration: 0,
        hasVideo: false,
        hasAudio: false,
        videoCodec: "",
        probeError: err,
      };
    }
    return {
      width: 0,
      height: 0,
      duration: 0,
      hasVideo: true,
      hasAudio: false,
      videoCodec: "",
    };
  }
}

export async function extractWebpPosterFromSource(inputSource, outputFilePath) {
  ensureVideoDirs();
  const safeInput = String(inputSource || "").trim();
  if (!safeInput) throw new Error("Missing video source for poster extraction");

  await fs.promises.mkdir(path.dirname(outputFilePath), { recursive: true });
  const tmpPath = `${outputFilePath}.${Date.now()}.tmp.webp`;
  const runExtract = async (seekSec) => {
    await runCommand(
      FFMPEG_BIN,
      [
        "-y",
        "-threads",
        FFMPEG_THREADS,
        "-ss",
        String(seekSec),
        "-i",
        safeInput,
        "-frames:v",
        "1",
        "-vf",
        "scale='min(720,iw)':-2",
        "-c:v",
        "libwebp",
        "-quality",
        "74",
        "-preset",
        "picture",
        "-f",
        "image2",
        tmpPath,
      ],
      25000,
    );
  };

  try {
    try {
      await runExtract("0.25");
    } catch {
      await runExtract("0");
    }
    const stat = await fs.promises.stat(tmpPath).catch(() => null);
    if (!stat || stat.size === 0) {
      throw new Error("Generated poster file is empty");
    }
    await fs.promises.rename(tmpPath, outputFilePath);
    return outputFilePath;
  } catch (err) {
    await fs.promises.unlink(tmpPath).catch(() => {});
    throw err;
  }
}

export async function persistPosterAsset(localPosterPath, keyName, options = {}) {
  const safeKey = String(keyName || `poster-${Date.now()}`).replace(/[^a-zA-Z0-9._-]/g, "_");
  const customR2Key = options.r2Key ? normalizeR2Key(options.r2Key) : "";

  if (isR2Configured()) {
    try {
      const targetKey = customR2Key || normalizeR2Key(`uploads/posters/${safeKey}.webp`);
      const uploaded = await uploadFileToR2({
        key: targetKey,
        filePath: localPosterPath,
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      });
      if (uploaded?.url) {
        if (options.deleteLocal !== false) {
          await fs.promises.unlink(localPosterPath).catch(() => {});
        }
        return uploaded.url;
      }
    } catch (err) {
      console.warn("[videoStreaming] R2 poster upload error:", err.message);
      recordDiagnosticLog({
        level: "error",
        category: "r2",
        event: "r2_poster_upload_error",
        message: err?.message || "R2 poster upload failed",
        details: { stage: "poster_upload", errorName: err?.name || "Error" },
      });
      if (options.throwOnError) throw err;
    }
  } else if (isImageKitEnvConfigured()) {
    recordDiagnosticLog({
      level: "warn",
      category: "fallback",
      event: "r2_fallback_imagekit_poster",
      message: `Poster upload fell back to ImageKit because R2 is not ready. ${diagnoseR2Config().summary}`,
      details: { ...diagnoseR2Config(), fallbackTarget: "imagekit", stage: "poster_upload" },
      dedupeKey: "r2_fallback_imagekit_poster",
    });
    let stream = null;
    try {
      stream = fs.createReadStream(localPosterPath);
      const uploaded = await imagekit.upload({
        file: stream,
        fileName: `${safeKey}.webp`,
        folder: "/uploads/posters",
        useUniqueFileName: true,
      });
      if (uploaded?.url) {
        return uploaded.url;
      }
    } catch (err) {
      console.warn("[videoStreaming] ImageKit poster upload fallback to local cache:", err.message);
      recordDiagnosticLog({
        level: "warn",
        category: "upload",
        event: "imagekit_poster_upload_error",
        message: err?.message || "ImageKit poster upload failed",
        details: { stage: "poster_upload", fallbackTarget: "local_cache", errorName: err?.name || "Error" },
      });
    } finally {
      stream?.destroy();
    }
  }

  ensureVideoDirs();
  const finalName = `${safeKey}.webp`;
  const finalPath = path.join(POSTER_CACHE_DIR, finalName);
  if (path.resolve(localPosterPath) !== path.resolve(finalPath)) {
    await fs.promises.copyFile(localPosterPath, finalPath);
  }
  return `/mediafiles/reels/posters/${finalName}`;
}

export async function saveLocalVideoFallback(filePath, filenameHint) {
  ensureVideoDirs();
  const safeName = `${Date.now()}-${String(filenameHint || "video.mp4").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const destPath = path.join(RAW_VIDEO_DIR, safeName);
  await fs.promises.copyFile(filePath, destPath);
  return {
    url: `/mediafiles/videos/${safeName}`,
    localPath: destPath,
  };
}

function selectHlsRenditions(sourceHeight = 0) {
  const allTiers = [
    { name: "360p", maxDim: 640, height: 360, videoBitrate: "550k", maxrate: "650k", bufsize: "1100k", audioBitrate: "64k" },
    { name: "480p", maxDim: 854, height: 480, videoBitrate: "1050k", maxrate: "1250k", bufsize: "2100k", audioBitrate: "96k" },
    { name: "720p", maxDim: 1280, height: 720, videoBitrate: "2100k", maxrate: "2500k", bufsize: "4200k", audioBitrate: "96k" },
  ];

  if (!sourceHeight || sourceHeight >= 660) {
    return allTiers;
  }
  if (sourceHeight >= 420) {
    return allTiers.slice(0, 2);
  }
  return [allTiers[0]];
}

async function uploadHlsDirectoryToR2(hlsDir, r2Prefix, options = {}) {
  const { signal = null, onProgress = null, onUploadedKey = null } = options;
  const normalizedPrefix = normalizeR2Key(r2Prefix);
  const masterPath = path.join(hlsDir, "master.m3u8");
  if (!fs.existsSync(masterPath)) {
    throw new Error("HLS master.m3u8 does not exist");
  }

  const subdirs = (await fs.promises.readdir(hlsDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();

  const plan = [];
  for (const sub of subdirs) {
    const subDirPath = path.join(hlsDir, sub);
    const playlistFile = path.join(subDirPath, "index.m3u8");
    if (!fs.existsSync(playlistFile)) continue;
    const files = await fs.promises.readdir(subDirPath);
    const tsFiles = files.filter((f) => f.endsWith(".ts")).sort();
    plan.push({ sub, subDirPath, playlistFile, tsFiles });
  }

  const totalFiles =
    plan.reduce((sum, entry) => sum + entry.tsFiles.length + 1, 0) + 1;
  let uploadedCount = 0;

  const emit = (label) => {
    if (onProgress) {
      onProgress({
        uploaded: uploadedCount,
        total: totalFiles,
        percent: totalFiles > 0 ? Math.min(99, Math.round((uploadedCount / totalFiles) * 100)) : 0,
        detail: label,
      });
    }
  };

  for (const entry of plan) {
    const { sub, subDirPath, playlistFile, tsFiles } = entry;
    const BATCH_SIZE = 3;
    for (let i = 0; i < tsFiles.length; i += BATCH_SIZE) {
      throwIfAborted(signal);
      const slice = tsFiles.slice(i, i + BATCH_SIZE);
      await Promise.all(
        slice.map(async (segName) => {
          const segKey = `${normalizedPrefix}/${sub}/${segName}`;
          await uploadFileToR2({
            key: segKey,
            filePath: path.join(subDirPath, segName),
            contentType: "video/mp2t",
            cacheControl: "public, max-age=31536000, immutable",
            abortSignal: signal || undefined,
          });
          if (onUploadedKey) onUploadedKey(segKey);
          uploadedCount += 1;
          emit(`Uploaded ${uploadedCount}/${totalFiles} (${sub}/${segName})`);
        }),
      );
    }

    throwIfAborted(signal);
    const plKey = `${normalizedPrefix}/${sub}/index.m3u8`;
    await uploadFileToR2({
      key: plKey,
      filePath: playlistFile,
      contentType: "application/vnd.apple.mpegurl",
      cacheControl: "public, max-age=60",
      abortSignal: signal || undefined,
    });
    if (onUploadedKey) onUploadedKey(plKey);
    uploadedCount += 1;
    emit(`Uploaded ${uploadedCount}/${totalFiles} (${sub}/index.m3u8)`);
  }

  throwIfAborted(signal);
  // Upload master playlist last so all referenced playlists and segments exist
  const masterKey = `${normalizedPrefix}/master.m3u8`;
  const masterUploaded = await uploadFileToR2({
    key: masterKey,
    filePath: masterPath,
    contentType: "application/vnd.apple.mpegurl",
    cacheControl: "public, max-age=60",
    abortSignal: signal || undefined,
  });
  if (onUploadedKey) onUploadedKey(masterKey);
  uploadedCount += 1;
  emit(`Uploaded ${uploadedCount}/${totalFiles} (master.m3u8)`);

  return masterUploaded.url;
}

async function tryUploadHlsDirectoryToImageKit(hlsDir, jobKey) {
  if (!isImageKitEnvConfigured()) return null;

  const masterPath = path.join(hlsDir, "master.m3u8");
  if (!fs.existsSync(masterPath)) return null;

  const masterRaw = await fs.promises.readFile(masterPath, "utf8");
  const subdirs = (await fs.promises.readdir(hlsDir, { withFileTypes: true }))
    .filter((d) => d.isDirectory())
    .map((d) => d.name);

  const variantPlaylistUrlMap = new Map();

  for (const sub of subdirs) {
    const subDirPath = path.join(hlsDir, sub);
    const playlistFile = path.join(subDirPath, "index.m3u8");
    if (!fs.existsSync(playlistFile)) continue;

    const files = await fs.promises.readdir(subDirPath);
    const tsFiles = files.filter((f) => f.endsWith(".ts")).sort();
    const segmentUrlMap = new Map();

    const BATCH_SIZE = 4;
    for (let i = 0; i < tsFiles.length; i += BATCH_SIZE) {
      const slice = tsFiles.slice(i, i + BATCH_SIZE);
      const results = await Promise.all(
        slice.map(async (segName) => {
          const segPath = path.join(subDirPath, segName);
          let stream = null;
          try {
            stream = fs.createReadStream(segPath);
            const uploaded = await imagekit.upload({
              file: stream,
              fileName: `${jobKey}_${sub}_${segName}`,
              folder: `/uploads/hls/${jobKey}`,
              useUniqueFileName: false,
            });
            return { segName, url: uploaded?.url || "" };
          } finally {
            stream?.destroy();
          }
        }),
      );
      for (const r of results) {
        if (!r.url) throw new Error("Failed uploading HLS segment to ImageKit");
        segmentUrlMap.set(r.segName, r.url);
      }
    }

    const playlistLines = (await fs.promises.readFile(playlistFile, "utf8")).split(/\r?\n/);
    const rewrittenPlaylist = playlistLines
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) return line;
        return segmentUrlMap.get(trimmed) || line;
      })
      .join("\n");

    const variantUploaded = await imagekit.upload({
      file: Buffer.from(rewrittenPlaylist, "utf8"),
      fileName: `${jobKey}_${sub}.m3u8`,
      folder: `/uploads/hls/${jobKey}`,
      useUniqueFileName: false,
    });
    if (!variantUploaded?.url) throw new Error("Failed uploading variant playlist to ImageKit");
    variantPlaylistUrlMap.set(`${sub}/index.m3u8`, variantUploaded.url);
  }

  const rewrittenMaster = masterRaw
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return line;
      return variantPlaylistUrlMap.get(trimmed) || line;
    })
    .join("\n");

  const masterUploaded = await imagekit.upload({
    file: Buffer.from(rewrittenMaster, "utf8"),
    fileName: `${jobKey}_master.m3u8`,
    folder: `/uploads/hls/${jobKey}`,
    useUniqueFileName: false,
  });

  if (!masterUploaded?.url) return null;
  return masterUploaded.url;
}

export async function transcodeInputToAdaptiveHls(inputSource, jobKey, options = {}) {
  ensureVideoDirs();
  const safeKey = String(jobKey).replace(/[^a-zA-Z0-9._-]/g, "_");
  const outDir = path.join(HLS_OUTPUT_DIR, safeKey);
  await fs.promises.rm(outDir, { recursive: true, force: true }).catch(() => {});
  await fs.promises.mkdir(outDir, { recursive: true });

  const r2Prefix = options.r2KeyPrefix
    ? normalizeR2Key(options.r2KeyPrefix)
    : normalizeR2Key(`uploads/hls/${safeKey}`);
  const posterR2Key = options.posterR2Key
    ? normalizeR2Key(options.posterR2Key)
    : `${r2Prefix}/poster.webp`;

  const signal = options.signal || null;
  const onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
  const onUploadedKey = typeof options.onUploadedKey === "function" ? options.onUploadedKey : null;
  const emitStage = (stage, label, percent = 0, detail = "") => {
    if (onProgress) onProgress({ stage, label, percent, detail });
  };

  let hlsUrl = `/mediafiles/hls/${safeKey}/master.m3u8`;
  let vp9Url = "";
  let posterUrl = "";
  const posterLocalPath = path.join(POSTER_CACHE_DIR, `${safeKey}_tmp_${Date.now()}.webp`);
  const vp9Path = path.join(RAW_VIDEO_DIR, `${safeKey}_vp9.webm`);

  try {
    throwIfAborted(signal);
    emitStage("probing", "Probing video stream", 5, "Inspecting resolution, duration, and audio track…");
    const info = await probeVideoStream(inputSource, { signal });
    if (info.probeError) {
      throw info.probeError;
    }
    if (!info.hasVideo) {
      throw new Error("Source has no video stream");
    }

    const minSide = info.width && info.height ? Math.min(info.width, info.height) : info.height || 720;
    const tiers = selectHlsRenditions(minSide);
    const tierNames = tiers.map((t) => t.name).join("/");
    await Promise.all(
      tiers.map((tier) => fs.promises.mkdir(path.join(outDir, tier.name), { recursive: true })),
    );
    const splitOutputs = tiers.map((_, idx) => `[v${idx}]`).join("");

    // Preserve orientation cleanly within 512MB RAM limits
    const filterParts = [`[0:v]split=${tiers.length}${splitOutputs}`];
    tiers.forEach((tier, idx) => {
      filterParts.push(
        `[v${idx}]scale='if(gte(iw,ih),min(${tier.maxDim},iw),-2)':'if(gte(iw,ih),-2,min(${tier.maxDim},ih))':force_divisible_by=2[v${idx}out]`,
      );
    });

    const args = [
      "-y",
      "-threads",
      FFMPEG_THREADS,
      "-i",
      String(inputSource),
      "-filter_complex",
      filterParts.join(";"),
    ];

    const varStreamMapParts = [];
    tiers.forEach((tier, idx) => {
      args.push(
        "-map",
        `[v${idx}out]`,
        `-c:v:${idx}`,
        "libx264",
        `-profile:v:${idx}`,
        "main",
        `-preset:v:${idx}`,
        "veryfast",
        `-pix_fmt:v:${idx}`,
        "yuv420p",
        `-b:v:${idx}`,
        tier.videoBitrate,
        `-maxrate:v:${idx}`,
        tier.maxrate,
        `-bufsize:v:${idx}`,
        tier.bufsize,
        `-g:v:${idx}`,
        "48",
        `-keyint_min:v:${idx}`,
        "48",
        `-sc_threshold:v:${idx}`,
        "0",
      );
      if (info.hasAudio) {
        args.push(
          "-map",
          "0:a:0",
          `-c:a:${idx}`,
          "aac",
          `-b:a:${idx}`,
          tier.audioBitrate,
          "-ac",
          "2",
        );
        varStreamMapParts.push(`v:${idx},a:${idx},name:${tier.name}`);
      } else {
        varStreamMapParts.push(`v:${idx},name:${tier.name}`);
      }
    });

    args.push(
      "-max_muxing_queue_size",
      "1024",
      "-f",
      "hls",
      "-hls_time",
      "2",
      "-hls_playlist_type",
      "vod",
      "-hls_flags",
      "independent_segments",
      "-hls_segment_filename",
      path.join(outDir, "%v", "seg_%03d.ts"),
      "-master_pl_name",
      "master.m3u8",
      "-var_stream_map",
      varStreamMapParts.join(" "),
      path.join(outDir, "%v", "index.m3u8"),
    );

    const durLabel = info.duration > 0 ? `${Math.floor(info.duration / 60)}:${String(Math.floor(info.duration % 60)).padStart(2, "0")}` : "unknown";
    emitStage(
      "transcoding",
      `Transcoding HLS (${tierNames})`,
      10,
      `${info.width || "?"}x${info.height || "?"} · Duration ${durLabel}`,
    );

    let lastFfmpegEmit = 0;
    await runCommand(FFMPEG_BIN, args, 240000, {
      signal,
      onStderr: (chunk) => {
        if (!onProgress) return;
        const sec = parseFfmpegTimeSeconds(chunk);
        if (sec === null) return;
        const now = Date.now();
        if (now - lastFfmpegEmit < 450) return;
        lastFfmpegEmit = now;
        const ratio = info.duration > 0 ? Math.min(1, sec / info.duration) : 0;
        const pct = Math.round(10 + ratio * 45);
        const curLbl = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;
        emitStage(
          "transcoding",
          `Transcoding HLS (${tierNames})`,
          pct,
          info.duration > 0 ? `Encoded ${curLbl} / ${durLabel}` : `Encoded ${curLbl}`,
        );
      },
    });

    const masterPath = path.join(outDir, "master.m3u8");
    if (!fs.existsSync(masterPath)) {
      throw new Error("HLS master.m3u8 was not produced");
    }

    throwIfAborted(signal);
    if (isR2Configured()) {
      emitStage("uploading", "Uploading HLS segments to R2", 56, "Preparing segment upload…");
      hlsUrl = await uploadHlsDirectoryToR2(outDir, r2Prefix, {
        signal,
        onUploadedKey,
        onProgress: ({ percent, detail }) => {
          emitStage("uploading", "Uploading HLS segments to R2", Math.round(56 + (percent * 0.30)), detail);
        },
      });
      await fs.promises.rm(outDir, { recursive: true, force: true }).catch(() => {});
    } else {
      const r2Diag = diagnoseR2Config();
      recordDiagnosticLog({
        level: "warn",
        category: "fallback",
        event: "r2_fallback_imagekit_hls",
        message: `HLS upload bypassed R2 (${isImageKitEnvConfigured() ? "using ImageKit" : "keeping local HLS"}). ${r2Diag.summary}`,
        details: {
          ...r2Diag,
          stage: "hls_upload",
          fallbackTarget: isImageKitEnvConfigured() ? "imagekit" : "local_hls",
        },
        dedupeKey: `r2_fallback_hls:${safeKey}`,
      });
      try {
        const cdnMasterUrl = await tryUploadHlsDirectoryToImageKit(outDir, safeKey);
        if (cdnMasterUrl) {
          hlsUrl = cdnMasterUrl;
          await fs.promises.rm(outDir, { recursive: true, force: true }).catch(() => {});
        }
      } catch (ikErr) {
        const is429 =
          ikErr?.httpStatus === 429 ||
          ikErr?.$response?.statusCode === 429 ||
          /429|too many requests/i.test(String(ikErr?.message || ""));
        if (is429) markImageKitRateLimited("ImageKit HLS upload 429");
        console.warn("[videoStreaming] ImageKit HLS upload skipped, keeping local HLS:", ikErr.message);
        recordDiagnosticLog({
          level: "warn",
          category: "transcode",
          event: "imagekit_hls_upload_skipped",
          message: ikErr?.message || "ImageKit HLS upload skipped",
          details: { stage: "hls_upload", fallbackTarget: "local_hls", errorName: ikErr?.name || "Error", status: is429 ? 429 : undefined },
        });
      }
    }

    throwIfAborted(signal);
    // Optional secondary VP9 WebM rendition when explicitly enabled
    if (process.env.ENABLE_VP9_ENCODE === "1") {
      try {
        emitStage("transcoding", "Encoding optional VP9 WebM", 88, "Creating secondary WebM stream…");
        const vp9Args = [
          "-y",
          "-threads",
          FFMPEG_THREADS,
          "-i",
          String(inputSource),
          "-vf",
          "scale='min(720,iw)':-2",
          "-c:v",
          "libvpx-vp9",
          "-crf",
          "33",
          "-b:v",
          "0",
          "-deadline",
          "realtime",
          "-cpu-used",
          "5",
          "-row-mt",
          "1",
        ];
        if (info.hasAudio) {
          vp9Args.push("-c:a", "libopus", "-b:a", "64k");
        } else {
          vp9Args.push("-an");
        }
        vp9Args.push(vp9Path);
        await runCommand(FFMPEG_BIN, vp9Args, 180000, { signal });
        if (fs.existsSync(vp9Path)) {
          if (isR2Configured()) {
            const vp9Key = `${r2Prefix}/vp9.webm`;
            const vp9Up = await uploadFileToR2({
              key: vp9Key,
              filePath: vp9Path,
              contentType: "video/webm",
              cacheControl: "public, max-age=31536000, immutable",
              abortSignal: signal || undefined,
            });
            if (onUploadedKey) onUploadedKey(vp9Key);
            vp9Url = vp9Up.url;
            await fs.promises.unlink(vp9Path).catch(() => {});
          } else {
            vp9Url = `/mediafiles/videos/${safeKey}_vp9.webm`;
          }
        }
      } catch (vp9Err) {
        if (signal?.aborted) throw vp9Err;
        console.warn("[videoStreaming] Optional VP9 encode skipped:", vp9Err.message);
        await fs.promises.unlink(vp9Path).catch(() => {});
      }
    }

    throwIfAborted(signal);
    // Ensure crisp WebP poster exists alongside HLS stream on R2
    try {
      emitStage("poster", "Generating & uploading WebP poster", 92, "Extracting preview frame…");
      await extractWebpPosterFromSource(inputSource, posterLocalPath);
      posterUrl = await persistPosterAsset(posterLocalPath, safeKey, {
        r2Key: posterR2Key,
        deleteLocal: true,
        throwOnError: false,
      });
      if (posterUrl && isR2Configured() && onUploadedKey) {
        onUploadedKey(posterR2Key);
      }
    } catch {
      // Non-fatal
    }

    return {
      hlsUrl,
      vp9Url,
      posterUrl,
      tiers: tiers.map((t) => t.name),
      codec: "h264",
    };
  } catch (err) {
    // Always purge failed local artifacts when configured for remote cloud storage
    if (isR2Configured()) {
      await fs.promises.rm(outDir, { recursive: true, force: true }).catch(() => {});
    }
    throw err;
  } finally {
    await fs.promises.unlink(posterLocalPath).catch(() => {});
    if (isR2Configured()) {
      await fs.promises.rm(outDir, { recursive: true, force: true }).catch(() => {});
      await fs.promises.unlink(vp9Path).catch(() => {});
    }
  }
}

async function processNextTranscodeJob() {
  if (isWorkerRunning) return;
  const job = transcodeQueue.shift();
  if (!job) return;

  isWorkerRunning = true;
  const {
    jobKey,
    postId,
    mediaIndex,
    inputSource,
    cleanupPaths = [],
    r2KeyPrefix = "",
    posterR2Key = "",
    tempRawR2Key = "",
    replaceMediaLinkOnSuccess = true,
  } = job;
  try {
    if (isImageKitUrl(inputSource) && isImageKitCooldownActive()) {
      setJobBackoff(jobKey, JOB_BACKOFF_429_MS);
      return;
    }
    const result = await transcodeInputToAdaptiveHls(inputSource, jobKey, {
      r2KeyPrefix,
      posterR2Key,
    });
    failedJobBackoffMap.delete(jobKey);
    const updateSet = {
      [`mediaHlsLinks.${mediaIndex}`]: result.hlsUrl,
      [`mediaVariantStreams.${mediaIndex}`]: {
        hlsUrl: result.hlsUrl,
        vp9Url: result.vp9Url || "",
        codec: result.codec,
        tiers: result.tiers,
        updatedAt: new Date().toISOString(),
      },
    };
    if (replaceMediaLinkOnSuccess && result.hlsUrl && result.hlsUrl.endsWith(".m3u8")) {
      updateSet[`mediaLinks.${mediaIndex}`] = result.hlsUrl;
    }
    if (result.posterUrl) {
      updateSet[`mediaPosters.${mediaIndex}`] = result.posterUrl;
    }
    await Posts.updateOne({ _id: postId }, { $set: updateSet }).catch((dbErr) => {
      console.warn("[videoStreaming] Failed saving HLS URL to post:", dbErr.message);
      recordDiagnosticLog({
        level: "error",
        category: "transcode",
        event: "transcode_db_update_failed",
        message: dbErr?.message || "Failed saving HLS URL to post",
        details: { jobKey, stage: "save_hls_url", errorName: dbErr?.name || "Error" },
      });
    });

    if (tempRawR2Key && result.hlsUrl && result.hlsUrl.includes(".m3u8")) {
      await deleteFromR2(tempRawR2Key).catch(() => {});
    }
  } catch (err) {
    const isRateLimited =
      Boolean(err?.isRateLimited) ||
      err?.httpStatus === 429 ||
      /429|too many requests/i.test(String(err?.message || ""));
    const isClientErr = Boolean(err?.isRemoteNotFound || err?.isClientError);
    if (isRateLimited) {
      if (isImageKitUrl(inputSource)) {
        markImageKitRateLimited(err?.message || "HTTP 429");
      }
      setJobBackoff(jobKey, JOB_BACKOFF_429_MS);
      console.warn(`[videoStreaming] HLS transcode paused (429 rate limit) for ${jobKey}:`, err.message);
      recordDiagnosticLog({
        level: "warn",
        category: "transcode",
        event: "transcode_rate_limited",
        message: `HLS transcode paused for ${jobKey} due to HTTP 429 rate limit. Cooling down before retrying.`,
        details: { jobKey, stage: "transcode_worker", status: 429, errorName: err?.name || "Error" },
        dedupeKey: `transcode_429:${isImageKitUrl(inputSource) ? "imagekit" : jobKey}`,
      });
    } else {
      setJobBackoff(jobKey, isClientErr ? JOB_BACKOFF_4XX_MS : JOB_BACKOFF_ERROR_MS);
      console.warn(`[videoStreaming] HLS transcode skipped for ${jobKey}:`, err.message);
      recordDiagnosticLog({
        level: "error",
        category: "transcode",
        event: "transcode_skipped",
        message: `HLS transcode skipped for ${jobKey}: ${err?.message || "Unknown error"}`,
        details: {
          jobKey,
          stage: "transcode_worker",
          status: err?.httpStatus || undefined,
          errorName: err?.name || "Error",
        },
        dedupeKey: `transcode_skipped:${jobKey}`,
      });
    }
  } finally {
    for (const p of cleanupPaths) {
      if (p) {
        await fs.promises.unlink(p).catch(() => {});
      }
    }
    activeOrQueuedKeys.delete(jobKey);
    isWorkerRunning = false;
    if (transcodeQueue.length > 0) {
      setTimeout(processNextTranscodeJob, 50);
    }
  }
}

export async function prepareQueueCopyForUpload(tempFilePath, postId, mediaIndex) {
  ensureVideoDirs();
  const safeExt = path.extname(tempFilePath) || ".mp4";
  const queuedPath = path.join(TRANSCODE_QUEUE_DIR, `${postId}_${mediaIndex}_${Date.now()}${safeExt}`);
  await fs.promises.copyFile(tempFilePath, queuedPath);
  return queuedPath;
}

export function enqueuePostVideoTranscode({
  postId,
  mediaIndex = 0,
  inputSource,
  cleanupPaths = [],
  r2KeyPrefix = "",
  posterR2Key = "",
  tempRawR2Key = "",
  replaceMediaLinkOnSuccess = true,
}) {
  if (!postId || !inputSource) return false;
  const jobKey = `${String(postId)}_${Number(mediaIndex) || 0}`;
  const isRemoteInput = /^https?:\/\//i.test(String(inputSource));
  if (
    activeOrQueuedKeys.has(jobKey) ||
    (isRemoteInput && isJobBackedOff(jobKey)) ||
    (isRemoteInput && isImageKitUrl(inputSource) && isImageKitCooldownActive()) ||
    transcodeQueue.length >= MAX_TRANSCODE_QUEUE
  ) {
    if (transcodeQueue.length >= MAX_TRANSCODE_QUEUE) {
      recordDiagnosticLog({
        level: "warn",
        category: "transcode",
        event: "transcode_queue_full",
        message: `Transcode queue full (${transcodeQueue.length}/${MAX_TRANSCODE_QUEUE}); dropped ${jobKey}.`,
        details: { jobKey, queueLength: transcodeQueue.length, maxQueue: MAX_TRANSCODE_QUEUE },
        dedupeKey: "transcode_queue_full",
      });
    }
    for (const p of cleanupPaths) {
      if (p) fs.promises.unlink(p).catch(() => {});
    }
    return false;
  }

  activeOrQueuedKeys.add(jobKey);
  transcodeQueue.push({
    jobKey,
    postId: String(postId),
    mediaIndex: Number(mediaIndex) || 0,
    inputSource: String(inputSource),
    cleanupPaths,
    r2KeyPrefix,
    posterR2Key,
    tempRawR2Key,
    replaceMediaLinkOnSuccess,
  });
  setImmediate(processNextTranscodeJob);
  return true;
}

async function getOrCreateFallbackPosterFile() {
  ensureVideoDirs();
  if (fs.existsSync(FALLBACK_POSTER_PATH)) {
    return FALLBACK_POSTER_PATH;
  }
  await runCommand(
    FFMPEG_BIN,
    [
      "-y",
      "-f",
      "lavfi",
      "-i",
      "color=c=0x05070c:s=32x56:d=0.1",
      "-frames:v",
      "1",
      "-c:v",
      "libwebp",
      "-quality",
      "60",
      FALLBACK_POSTER_PATH,
    ],
    10000,
  );
  return FALLBACK_POSTER_PATH;
}

export async function serveReelWebpPoster(req, res) {
  try {
    const postId = String(req.query.postId || "").trim();
    const index = Math.max(0, Math.min(9, Number.parseInt(String(req.query.index || "0"), 10) || 0));
    if (!mongoose.Types.ObjectId.isValid(postId)) {
      const fb = await getOrCreateFallbackPosterFile().catch(() => null);
      if (fb) {
        res.setHeader("Cache-Control", "public, max-age=300");
        res.setHeader("Content-Type", "image/webp");
        return res.sendFile(fb);
      }
      return res.status(204).end();
    }

    const cacheKey = `${postId}_${index}`;
    const cachedFile = path.join(POSTER_CACHE_DIR, `${cacheKey}.webp`);
    if (fs.existsSync(cachedFile)) {
      res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
      res.setHeader("Content-Type", "image/webp");
      return res.sendFile(cachedFile);
    }

    const post = await Posts.findById(postId, { mediaLinks: 1, mediaPosters: 1 }).lean();
    const existingPoster = Array.isArray(post?.mediaPosters) ? String(post.mediaPosters[index] || "").trim() : "";
    if (existingPoster && /^https?:\/\//i.test(existingPoster)) {
      res.setHeader("Cache-Control", "public, max-age=86400");
      return res.redirect(existingPoster);
    }

    const rawMediaUrl = Array.isArray(post?.mediaLinks) ? String(post.mediaLinks[index] || "").trim() : "";
    if (!rawMediaUrl) {
      const fb = await getOrCreateFallbackPosterFile().catch(() => null);
      if (fb) {
        res.setHeader("Cache-Control", "public, max-age=300");
        res.setHeader("Content-Type", "image/webp");
        return res.sendFile(fb);
      }
      return res.status(204).end();
    }

    const localInput = rawMediaUrl.startsWith("/")
      ? path.resolve(process.cwd(), rawMediaUrl.replace(/^\/+/, ""))
      : rawMediaUrl;

    if (isImageKitUrl(localInput) && isImageKitCooldownActive()) {
      const fb = await getOrCreateFallbackPosterFile().catch(() => null);
      if (fb) {
        res.setHeader("Cache-Control", "public, max-age=300");
        res.setHeader("Content-Type", "image/webp");
        return res.sendFile(fb);
      }
      return res.status(204).end();
    }

    let workPromise = posterInFlight.get(cacheKey);
    if (!workPromise) {
      workPromise = (async () => {
        try {
          await extractWebpPosterFromSource(localInput, cachedFile);
          const storedUrl = await persistPosterAsset(cachedFile, cacheKey, {
            r2Key: `uploads/posters/${cacheKey}.webp`,
            deleteLocal: isR2Configured(),
          }).catch(() => `/mediafiles/reels/posters/${cacheKey}.webp`);
          await Posts.updateOne({ _id: postId }, { $set: { [`mediaPosters.${index}`]: storedUrl } }).catch(() => {});
          return { filePath: fs.existsSync(cachedFile) ? cachedFile : "", storedUrl };
        } catch (err) {
          if (err?.isRateLimited && isImageKitUrl(localInput)) {
            markImageKitRateLimited(err?.message || "Poster HTTP 429");
          }
          throw err;
        } finally {
          posterInFlight.delete(cacheKey);
        }
      })();
      posterInFlight.set(cacheKey, workPromise);
    }

    try {
      const out = await workPromise;
      if (out?.storedUrl && /^https?:\/\//i.test(out.storedUrl)) {
        res.setHeader("Cache-Control", "public, max-age=86400");
        return res.redirect(out.storedUrl);
      }
      if (out?.filePath && fs.existsSync(out.filePath)) {
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Content-Type", "image/webp");
        return res.sendFile(out.filePath);
      }
    } catch {
      // Fall through to dark WebP frame so browser console never gets a 404/500 error
    }

    const fb = await getOrCreateFallbackPosterFile().catch(() => null);
    if (fb) {
      res.setHeader("Cache-Control", "public, max-age=120");
      res.setHeader("Content-Type", "image/webp");
      return res.sendFile(fb);
    }
    return res.status(204).end();
  } catch (err) {
    console.warn("[videoStreaming] serveReelWebpPoster error:", err.message);
    return res.status(204).end();
  }
}
