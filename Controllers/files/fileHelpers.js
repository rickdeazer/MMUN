import fs from "fs";
import path from "path";
import sanitize from "sanitize-html";

export const MAX_STUDY_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
export const MAX_STUDY_FILE_LABEL = "15 MB";

export const DANGEROUS_EXTENSIONS = new Set([
  "apk", "aab", "xapk", "apkm", "apks",
  "exe", "msi", "msp", "bat", "cmd", "com", "scr", "pif",
  "sh", "bash", "zsh", "csh", "ksh", "ps1", "psm1", "psd1",
  "vbs", "vbe", "js", "jse", "mjs", "cjs", "wsf", "wsh", "hta",
  "jar", "war", "ear", "dex", "class",
  "so", "dll", "sys", "drv", "ocx",
  "dmg", "pkg", "app", "deb", "rpm", "appimage", "elf", "bin", "run",
  "html", "htm", "xhtml", "mhtml", "svg", "svgz",
  "php", "phtml", "phar", "asp", "aspx", "jsp", "jspx", "cgi",
  "pl", "py", "pyc", "rb", "lua", "reg", "lnk", "inf", "iso", "img",
  "htaccess", "htpasswd",
]);

export const ALLOWED_FILE_TYPES = Object.freeze({
  pdf: {
    label: "PDF",
    category: "pdf",
    mime: "application/pdf",
    mimes: new Set(["application/pdf", "application/x-pdf"]),
    signature: "pdf",
    previewable: true,
  },
  doc: {
    label: "DOC",
    category: "doc",
    mime: "application/msword",
    mimes: new Set(["application/msword", "application/octet-stream"]),
    signature: "ole2",
    previewable: false,
  },
  docx: {
    label: "DOCX",
    category: "doc",
    mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    mimes: new Set([
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/zip",
      "application/octet-stream",
    ]),
    signature: "zip",
    previewable: false,
  },
  ppt: {
    label: "PPT",
    category: "ppt",
    mime: "application/vnd.ms-powerpoint",
    mimes: new Set(["application/vnd.ms-powerpoint", "application/octet-stream"]),
    signature: "ole2",
    previewable: false,
  },
  pptx: {
    label: "PPTX",
    category: "ppt",
    mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    mimes: new Set([
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "application/zip",
      "application/octet-stream",
    ]),
    signature: "zip",
    previewable: false,
  },
  xls: {
    label: "XLS",
    category: "sheet",
    mime: "application/vnd.ms-excel",
    mimes: new Set(["application/vnd.ms-excel", "application/octet-stream"]),
    signature: "ole2",
    previewable: false,
  },
  xlsx: {
    label: "XLSX",
    category: "sheet",
    mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    mimes: new Set([
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/zip",
      "application/octet-stream",
    ]),
    signature: "zip",
    previewable: false,
  },
  txt: {
    label: "TXT",
    category: "text",
    mime: "text/plain; charset=utf-8",
    mimes: new Set(["text/plain", "application/octet-stream"]),
    signature: "text",
    previewable: true,
  },
  csv: {
    label: "CSV",
    category: "sheet",
    mime: "text/csv; charset=utf-8",
    mimes: new Set(["text/csv", "text/plain", "application/vnd.ms-excel", "application/octet-stream"]),
    signature: "text",
    previewable: true,
  },
  md: {
    label: "MD",
    category: "text",
    mime: "text/plain; charset=utf-8",
    mimes: new Set(["text/markdown", "text/x-markdown", "text/plain", "application/octet-stream"]),
    signature: "text",
    previewable: true,
  },
  rtf: {
    label: "RTF",
    category: "doc",
    mime: "application/rtf",
    mimes: new Set(["application/rtf", "text/rtf", "text/plain", "application/octet-stream"]),
    signature: "rtf",
    previewable: false,
  },
  odt: {
    label: "ODT",
    category: "doc",
    mime: "application/vnd.oasis.opendocument.text",
    mimes: new Set(["application/vnd.oasis.opendocument.text", "application/zip", "application/octet-stream"]),
    signature: "zip",
    previewable: false,
  },
  odp: {
    label: "ODP",
    category: "ppt",
    mime: "application/vnd.oasis.opendocument.presentation",
    mimes: new Set([
      "application/vnd.oasis.opendocument.presentation",
      "application/zip",
      "application/octet-stream",
    ]),
    signature: "zip",
    previewable: false,
  },
  ods: {
    label: "ODS",
    category: "sheet",
    mime: "application/vnd.oasis.opendocument.spreadsheet",
    mimes: new Set([
      "application/vnd.oasis.opendocument.spreadsheet",
      "application/zip",
      "application/octet-stream",
    ]),
    signature: "zip",
    previewable: false,
  },
  epub: {
    label: "EPUB",
    category: "other",
    mime: "application/epub+zip",
    mimes: new Set(["application/epub+zip", "application/zip", "application/octet-stream"]),
    signature: "zip",
    previewable: false,
  },
  zip: {
    label: "ZIP",
    category: "other",
    mime: "application/zip",
    mimes: new Set(["application/zip", "application/x-zip-compressed", "multipart/x-zip", "application/octet-stream"]),
    signature: "zip",
    previewable: false,
  },
});

export const ALLOWED_EXTENSIONS_ACCEPT = Object.keys(ALLOWED_FILE_TYPES)
  .map((ext) => `.${ext}`)
  .join(",");

export const ALLOWED_EXTENSIONS_LABEL =
  "PDF, DOCX, DOC, PPTX, PPT, XLSX, XLS, TXT, CSV, MD, RTF, ODT, ODP, ODS, EPUB, ZIP";

const LECTURER_ROLES = new Set([
  "lecturer",
  "professor",
  "prof",
  "dr",
  "instructor",
  "tutor",
  "faculty",
  "staff",
  "teacher",
]);

const OFFICIAL_ROLES = new Set([
  "admin",
  "founder",
  "department",
  "official",
  "hod",
  "dean",
  "moderator",
  "registrar",
]);

const CLASS_REP_ROLES = new Set([
  "class_rep",
  "class rep",
  "classrep",
  "rep",
  "representative",
]);

export function hasDangerousExtension(fileName = "") {
  const base = path.basename(String(fileName || "").trim()).toLowerCase();
  if (!base) return false;
  const parts = base.split(".").filter(Boolean);
  if (parts.length < 2) return false;
  // Inspect every extension segment after the base stem to catch double extensions like notes.apk.pdf
  for (let i = 1; i < parts.length; i += 1) {
    const seg = parts[i].replace(/[^a-z0-9]/g, "");
    if (DANGEROUS_EXTENSIONS.has(seg)) {
      return seg;
    }
  }
  return false;
}

export function cleanPlainText(value, maxLen = 200) {
  if (typeof value !== "string" && typeof value !== "number") return "";
  const cleaned = sanitize(String(value), {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/\r\n/g, "\n")
    .trim();
  return maxLen > 0 ? cleaned.slice(0, maxLen) : cleaned;
}

export function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizeCourse(raw) {
  const clean = cleanPlainText(raw, 120)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return clean;
}

export function normalizeYear(raw) {
  const clean = cleanPlainText(raw, 32)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
  if (!clean) return "";

  const wordMap = {
    first: "1",
    one: "1",
    second: "2",
    two: "2",
    third: "3",
    three: "3",
    fourth: "4",
    four: "4",
    fifth: "5",
    five: "5",
    sixth: "6",
    six: "6",
  };
  for (const [word, digit] of Object.entries(wordMap)) {
    if (new RegExp(`\\b${word}\\b`).test(clean)) return digit;
  }

  const numMatch = clean.match(/(?:^|\b(?:year|yr|y|level|lvl)\s*)(\d{1,3})(?:st|nd|rd|th)?\b/);
  if (numMatch) return numMatch[1];
  const anyNum = clean.match(/\d{1,3}/);
  if (anyNum) return anyNum[0];
  return clean.replace(/[^a-z0-9]+/g, "");
}

export function formatYearDisplay(raw) {
  const clean = cleanPlainText(raw, 32);
  if (!clean) return "";
  if (/^\d$/.test(clean)) return `Year ${clean}`;
  return clean;
}

export function slugifySegment(value, maxLen = 68) {
  const cleaned = cleanPlainText(String(value || "").replace(/&/g, " and "), 180)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned.slice(0, maxLen).replace(/-+$/g, "");
}

export function buildReadableSlug(title, extension, unitCode = "") {
  const prefix = unitCode ? slugifySegment(unitCode, 18) : "";
  const body = slugifySegment(title, 62) || "study-note";
  const ext = slugifySegment(extension, 10);
  const parts = [prefix, body].filter(Boolean);
  if (ext && !body.endsWith(`-${ext}`)) {
    parts.push(ext);
  }
  return parts.join("-").slice(0, 96).replace(/-+$/g, "") || "study-note";
}

export function buildSafeDownloadName(title, extension, originalFileName = "") {
  const ext = String(extension || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const baseFromTitle = slugifySegment(title, 72);
  const rawBase = path.basename(String(originalFileName || ""), path.extname(String(originalFileName || "")));
  const baseFromOrig = slugifySegment(rawBase, 72);
  const base = baseFromTitle || baseFromOrig || "mmun-notes";
  return ext ? `${base}.${ext}` : base;
}

export function buildContentDisposition(fileName, inline = false) {
  const mode = inline ? "inline" : "attachment";
  const stripped = String(fileName || "mmun-note")
    .replace(/[\r\n"\\;/]/g, "-")
    .replace(/\s+/g, "-")
    .trim() || "mmun-note";
  const asciiFallback = stripped.replace(/[^\x20-\x7E]/g, "_") || "mmun-note";
  const encoded = encodeURIComponent(stripped)
    .replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
    .replace(/\*/g, "%2A");
  return `${mode}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function extractExtension(fileName = "") {
  const base = path.basename(String(fileName || "").trim());
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx <= 0 || dotIdx === base.length - 1) return "";
  return base.slice(dotIdx + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function matchesMagicSignature(buf, bytesRead, signature) {
  if (bytesRead <= 0) return false;
  if (signature === "pdf") {
    if (bytesRead < 5) return false;
    return (
      buf[0] === 0x25 && // %
      buf[1] === 0x50 && // P
      buf[2] === 0x44 && // D
      buf[3] === 0x46 && // F
      buf[4] === 0x2d    // -
    );
  }
  if (signature === "zip") {
    if (bytesRead < 4) return false;
    const isPk = buf[0] === 0x50 && buf[1] === 0x4b;
    const tail =
      (buf[2] === 0x03 && buf[3] === 0x04) ||
      (buf[2] === 0x05 && buf[3] === 0x06) ||
      (buf[2] === 0x07 && buf[3] === 0x08);
    return isPk && tail;
  }
  if (signature === "ole2") {
    if (bytesRead < 8) return false;
    const expected = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
    return expected.every((byte, idx) => buf[idx] === byte);
  }
  if (signature === "rtf") {
    if (bytesRead < 5) return false;
    return buf.subarray(0, 5).toString("ascii") === "{\\rtf";
  }
  if (signature === "text") {
    let suspicious = 0;
    const len = Math.min(bytesRead, 512);
    for (let i = 0; i < len; i += 1) {
      const b = buf[i];
      if (b === 0x00) return false; // binary file
      if (b < 0x09 || (b > 0x0d && b < 0x20 && b !== 0x1b)) {
        suspicious += 1;
      }
    }
    return suspicious / len < 0.08;
  }
  return false;
}

const ANDROID_PKG_MARKERS = ["androidmanifest.xml", "classes.dex", "resources.arsc"];
const ZIP_BLOCKED_ENTRY_RX =
  /\.(apk|aab|xapk|exe|msi|bat|cmd|com|scr|pif|sh|bash|ps1|vbs|vbe|js|jse|mjs|hta|jar|war|dex|dll|so|dmg|pkg|deb|rpm|appimage|php|phtml|asp|aspx|jsp|html|htm|svg|lnk|reg)\b/i;

async function inspectZipForHarmfulEntries(handle, sizeBytes, ext) {
  const chunkSize = Math.min(sizeBytes, 65536);
  const headBuf = Buffer.alloc(chunkSize);
  const { bytesRead: headRead } = await handle.read(headBuf, 0, chunkSize, 0);
  const headText = headBuf.subarray(0, headRead).toString("latin1").toLowerCase();

  let tailText = "";
  if (sizeBytes > chunkSize) {
    const tailStart = Math.max(0, sizeBytes - chunkSize);
    const tailLen = sizeBytes - tailStart;
    const tailBuf = Buffer.alloc(tailLen);
    const { bytesRead: tailRead } = await handle.read(tailBuf, 0, tailLen, tailStart);
    tailText = tailBuf.subarray(0, tailRead).toString("latin1").toLowerCase();
  }

  const combined = `${headText}\n${tailText}`;
  for (const marker of ANDROID_PKG_MARKERS) {
    if (combined.includes(marker)) {
      return {
        ok: false,
        status: 400,
        error: "APK and Android app packages are not allowed for security reasons.",
      };
    }
  }

  if (ext === "zip" && ZIP_BLOCKED_ENTRY_RX.test(combined)) {
    return {
      ok: false,
      status: 400,
      error: "ZIP archives containing apps, scripts, or executable files are not allowed.",
    };
  }
  return { ok: true };
}

/**
 * Validates an uploaded temp file asynchronously (non-blocking disk read of header/archive bytes).
 */
export async function validateUploadedStudyFile(file) {
  if (!file || !file.path) {
    return { ok: false, status: 400, error: "Please attach a document to upload." };
  }

  const originalFileName = cleanPlainText(path.basename(file.originalname || "document"), 200);
  const blockedExt = hasDangerousExtension(originalFileName);
  if (blockedExt) {
    return {
      ok: false,
      status: 400,
      error: `.${blockedExt.toUpperCase()} files are blocked for security reasons. Please upload study documents only.`,
    };
  }

  const ext = extractExtension(originalFileName);
  const spec = ALLOWED_FILE_TYPES[ext];
  if (!spec) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported file type. Allowed formats: ${ALLOWED_EXTENSIONS_LABEL}.`,
    };
  }

  const sizeBytes = Number(file.size || 0);
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, status: 400, error: "The selected file appears to be empty." };
  }
  if (sizeBytes > MAX_STUDY_FILE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: `File is too large. Maximum allowed size is ${MAX_STUDY_FILE_LABEL}.`,
    };
  }

  const declaredMime = String(file.mimetype || "").split(";")[0].trim().toLowerCase();
  if (
    declaredMime === "application/vnd.android.package-archive" ||
    declaredMime.includes("x-msdownload") ||
    declaredMime.includes("x-executable") ||
    declaredMime.includes("x-sh")
  ) {
    return {
      ok: false,
      status: 400,
      error: "App installers and executable files are not allowed for security reasons.",
    };
  }
  if (declaredMime && !spec.mimes.has(declaredMime)) {
    return {
      ok: false,
      status: 400,
      error: `File format mismatch for .${ext.toUpperCase()}. Please upload a genuine ${spec.label} document.`,
    };
  }

  let handle = null;
  try {
    handle = await fs.promises.open(file.path, "r");
    const headerBuf = Buffer.alloc(512);
    const { bytesRead } = await handle.read(headerBuf, 0, 512, 0);
    if (!matchesMagicSignature(headerBuf, bytesRead, spec.signature)) {
      return {
        ok: false,
        status: 400,
        error: `This file does not match a valid .${ext.toUpperCase()} document signature.`,
      };
    }
    if (spec.signature === "zip") {
      const zipCheck = await inspectZipForHarmfulEntries(handle, sizeBytes, ext);
      if (!zipCheck.ok) return zipCheck;
    }
  } finally {
    if (handle) {
      await handle.close().catch(() => {});
    }
  }

  return {
    ok: true,
    extension: ext,
    spec,
    originalFileName,
    sizeBytes,
  };
}

export async function safeUnlink(filePath) {
  if (!filePath || typeof filePath !== "string") return;
  try {
    await fs.promises.unlink(filePath);
  } catch {
    // Ignore missing/already removed temp files
  }
}

export function isPrivilegedRole(role) {
  return OFFICIAL_ROLES.has(String(role || "").trim().toLowerCase());
}

/**
 * Authoritatively maps uploader sourceType solely from their verified database Role.
 */
export function resolveSourceType(userRole) {
  const role = String(userRole || "").trim().toLowerCase();
  if (OFFICIAL_ROLES.has(role)) return "official";
  if (LECTURER_ROLES.has(role)) return "lecturer";
  if (CLASS_REP_ROLES.has(role)) return "class_rep";
  return "student";
}

export function getAllowedSourceOptions(userRole) {
  const role = String(userRole || "").trim().toLowerCase();
  if (OFFICIAL_ROLES.has(role)) {
    return [
      { value: "official", label: "Department / Official" },
      { value: "lecturer", label: "Lecturer" },
      { value: "class_rep", label: "Class Rep" },
      { value: "student", label: "Student" },
    ];
  }
  if (LECTURER_ROLES.has(role)) {
    return [{ value: "lecturer", label: "Verified Lecturer" }];
  }
  return [
    { value: "student", label: "Student" },
    { value: "class_rep", label: "Class Rep" },
  ];
}

export function getSourceMeta(sourceType) {
  switch (sourceType) {
    case "lecturer":
      return { key: "lecturer", label: "Lecturer", shortLabel: "Lecturer" };
    case "official":
      return { key: "official", label: "Official", shortLabel: "Official" };
    case "class_rep":
      return { key: "class_rep", label: "Class Rep", shortLabel: "Class Rep" };
    default:
      return { key: "student", label: "Student", shortLabel: "Student" };
  }
}

export const STUDY_RESOURCE_TYPES = [
  { value: "class_notes", label: "Class notes" },
  { value: "past_paper", label: "Past paper" },
  { value: "lecture_slides", label: "Lecture slides" },
  { value: "assignment", label: "Assignment" },
  { value: "cat_prep", label: "CAT / Exam prep" },
  { value: "lab_manual", label: "Lab manual" },
  { value: "marking_scheme", label: "Marking scheme" },
  { value: "syllabus", label: "Course outline / Syllabus" },
  { value: "revision_guide", label: "Revision guide" },
  { value: "other", label: "Other" },
];

const RESOURCE_TYPE_MAP = new Map(STUDY_RESOURCE_TYPES.map((t) => [t.value, t.label]));

export function resolveResourceType(rawValue, fallback = "class_notes") {
  const key = String(rawValue || "").trim().toLowerCase();
  if (RESOURCE_TYPE_MAP.has(key)) return key;
  return RESOURCE_TYPE_MAP.has(fallback) ? fallback : "class_notes";
}

export function getResourceTypeLabel(resourceType) {
  const key = String(resourceType || "").trim().toLowerCase();
  return RESOURCE_TYPE_MAP.get(key) || "Class notes";
}

export function isPrivateOrLoopbackHost(hostname) {
  const host = String(hostname || "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (!host) return true;
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host === "0.0.0.0" ||
    host === "::1" ||
    host.startsWith("fc") ||
    host.startsWith("fd") ||
    host.startsWith("fe80")
  ) {
    return true;
  }
  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const a = Number(ipv4Match[1]);
    const b = Number(ipv4Match[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
  }
  return false;
}

export function isValidImageKitUrl(rawUrl) {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (isPrivateOrLoopbackHost(host)) return false;

    const allowedHosts = new Set(["ik.imagekit.io"]);
    const endpoint = String(process.env.urlEndpoint || "").trim();
    if (endpoint) {
      try {
        const epUrl = new URL(endpoint);
        if (epUrl.hostname) allowedHosts.add(epUrl.hostname.toLowerCase());
      } catch {
        // Ignore malformed optional env
      }
    }
    const r2Public = String(process.env.R2_PUBLIC_URL || "").trim();
    if (r2Public) {
      try {
        const r2Url = new URL(r2Public);
        if (r2Url.hostname) allowedHosts.add(r2Url.hostname.toLowerCase());
      } catch {
        // Ignore malformed optional env
      }
    }
    return (
      allowedHosts.has(host) ||
      host.endsWith(".imagekit.io") ||
      host.endsWith(".r2.dev")
    );
  } catch {
    return false;
  }
}

export function isCloudStorageConfigured() {
  return Boolean(
    (String(process.env.R2_ACCOUNT_ID || "").trim() &&
      String(process.env.R2_ACCESS_KEY_ID || "").trim() &&
      String(process.env.R2_SECRET_ACCESS_KEY || "").trim() &&
      String(process.env.R2_BUCKET_NAME || "").trim() &&
      String(process.env.R2_PUBLIC_URL || "").trim()) ||
      (String(process.env.publicKey || "").trim() &&
        String(process.env.privateKey || "").trim() &&
        String(process.env.urlEndpoint || "").trim()),
  );
}

export function isImageKitConfigured() {
  return isCloudStorageConfigured();
}

export function buildViewerContext(userDoc, fallbackUsername = "") {
  const username = String(userDoc?.username || fallbackUsername || "").trim();
  const course = cleanPlainText(userDoc?.course || "", 120);
  const year = cleanPlainText(userDoc?.year || "", 32);
  const role = cleanPlainText(userDoc?.Role || "Student", 40) || "Student";
  const institution = cleanPlainText(userDoc?.Institution || "", 140);
  return {
    username,
    profileLink: userDoc?.profileLink || "/Assets/media/defaultProfile.png",
    role,
    isPrivileged: isPrivilegedRole(role),
    course,
    courseNormalized: normalizeCourse(course),
    year,
    yearNormalized: normalizeYear(year),
    yearDisplay: formatYearDisplay(year),
    institution,
  };
}

export function buildVisibilityFilter(viewer) {
  if (!viewer || !viewer.username) {
    return { visibility: "public" };
  }
  if (viewer.isPrivileged) {
    return {};
  }
  const branches = [{ visibility: "public" }, { owner: viewer.username }];
  if (viewer.courseNormalized) {
    branches.push({
      visibility: "course",
      courseNormalized: viewer.courseNormalized,
    });
    if (viewer.yearNormalized) {
      branches.push({
        visibility: "course_year",
        courseNormalized: viewer.courseNormalized,
        yearNormalized: viewer.yearNormalized,
      });
    }
  }
  return { $or: branches };
}

export function canUserAccessFile(fileDoc, viewer) {
  if (!fileDoc || !viewer || !viewer.username) return false;
  if (viewer.isPrivileged) return true;
  if (String(fileDoc.owner || "").trim() === viewer.username) return true;
  if (fileDoc.visibility === "public") return true;
  if (fileDoc.visibility === "course") {
    return Boolean(viewer.courseNormalized && fileDoc.courseNormalized === viewer.courseNormalized);
  }
  if (fileDoc.visibility === "course_year") {
    return Boolean(
      viewer.courseNormalized &&
        viewer.yearNormalized &&
        fileDoc.courseNormalized === viewer.courseNormalized &&
        fileDoc.yearNormalized === viewer.yearNormalized,
    );
  }
  return false;
}

export function canUserManageFile(fileDoc, viewer) {
  if (!fileDoc || !viewer || !viewer.username) return false;
  if (viewer.isPrivileged) return true;
  return String(fileDoc.owner || "").trim() === viewer.username;
}

export function formatFileSize(bytes) {
  const num = Number(bytes || 0);
  if (!Number.isFinite(num) || num <= 0) return "0 B";
  if (num < 1024) return `${num} B`;
  const kb = num / 1024;
  if (kb < 1024) return `${kb < 10 ? kb.toFixed(1) : Math.round(kb)} KB`;
  const mb = kb / 1024;
  return `${mb < 10 ? mb.toFixed(1) : mb.toFixed(1)} MB`;
}

export function formatUploadedDate(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "Just now";
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24 && d.toDateString() === now.toDateString()) return `${diffHr}h ago`;
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  const opts =
    d.getFullYear() === now.getFullYear()
      ? { month: "short", day: "numeric" }
      : { month: "short", day: "numeric", year: "numeric" };
  return d.toLocaleDateString("en-US", opts);
}

export function formatExactDate(dateValue) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatVisibilityLabel(doc) {
  const course = cleanPlainText(doc.course || "", 100);
  const year = formatYearDisplay(doc.year || "");
  if (doc.visibility === "course_year") {
    if (course && year) return `${course} · ${year} only`;
    if (course) return `${course} classmates`;
    return "My class only";
  }
  if (doc.visibility === "course") {
    return course ? `${course} · All years` : "Same course · All years";
  }
  return "Campus-wide";
}

export function formatFileRecord(doc, viewer, avatarMap = new Map(), origin = "") {
  const id = String(doc._id);
  const slug = encodeURIComponent(doc.slug || buildReadableSlug(doc.title, doc.extension, doc.unitCode));
  const spec = ALLOWED_FILE_TYPES[String(doc.extension || "").toLowerCase()] || null;
  const sourceMeta = getSourceMeta(doc.sourceType);
  const readablePath = `/files/${id}/${slug}`;
  const downloadPath = `/files/${id}/${slug}/download`;
  const canPreview = Boolean(spec?.previewable);
  const previewPath = canPreview ? `${downloadPath}?inline=1` : "";
  const savedBy = Array.isArray(doc.savedBy) ? doc.savedBy : [];
  const likedBy = Array.isArray(doc.likedBy) ? doc.likedBy : [];
  const username = viewer?.username || "";

  return {
    id,
    title: doc.title,
    slug: doc.slug,
    description: doc.description || "",
    unitCode: doc.unitCode || "",
    semester: doc.semester || "",
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    originalFileName: doc.originalFileName,
    safeFileName: doc.safeFileName,
    extension: doc.extension,
    fileCategory: doc.fileCategory || spec?.category || "other",
    fileTypeLabel: doc.fileTypeLabel || spec?.label || String(doc.extension || "FILE").toUpperCase(),
    mimeType: doc.mimeType,
    sizeBytes: Number(doc.sizeBytes || 0),
    sizeLabel: formatFileSize(doc.sizeBytes),
    owner: doc.owner,
    ownerAvatar: avatarMap.get(doc.owner) || doc.ownerAvatar || "/Assets/media/defaultProfile.png",
    ownerRole: doc.ownerRole || "Student",
    sourceType: sourceMeta.key,
    sourceLabel: sourceMeta.label,
    resourceType: resolveResourceType(doc.resourceType, "class_notes"),
    resourceTypeLabel: getResourceTypeLabel(doc.resourceType),
    visibility: doc.visibility,
    visibilityLabel: formatVisibilityLabel(doc),
    course: doc.course || "",
    year: doc.year || "",
    yearDisplay: formatYearDisplay(doc.year || ""),
    institution: doc.institution || "",
    downloadsCount: Number(doc.downloadsCount || 0),
    savesCount: savedBy.length,
    isSaved: Boolean(username && savedBy.includes(username)),
    likesCount: Number(doc.likesCount ?? likedBy.length),
    isLiked: Boolean(username && likedBy.includes(username)),
    commentsCount: Number(doc.commentsCount || 0),
    canManage: canUserManageFile(doc, viewer),
    canPreview,
    readablePath,
    readableUrl: origin ? `${origin}${readablePath}` : readablePath,
    sharePath: `/modern/file/${id}/${slug}`,
    downloadPath,
    downloadUrl: origin ? `${origin}${downloadPath}` : downloadPath,
    previewPath,
    fileUrl: doc.fileUrl,
    createdAt: doc.createdAt,
    uploadedLabel: formatUploadedDate(doc.createdAt),
    uploadedExact: formatExactDate(doc.createdAt),
  };
}
