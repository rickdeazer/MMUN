import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import {
  Announcement,
  Arena,
  InstitutionProfile,
  Posts,
  StudyFile,
  userModel,
} from "../models/models.js";
import { imagekit } from "../multer.js";
import {
  cleanPlainText,
  escapeRegex,
  isImageKitConfigured,
  safeUnlink,
  slugifySegment,
} from "./files/fileHelpers.js";
import { dispatchNotic, sendAdminDirectNotification } from "./noticspagecontroller.js";

const DEFAULT_CREST_URL = "/Assets/institutions/collegiate-crest-default.jpg";
const DEFAULT_COVER_URL = "/Assets/institutions/campus-quad-hero.jpg";
const DEFAULT_GALLERY_ITEMS = [
  {
    url: "/Assets/institutions/campus-quad-hero.jpg",
    caption: "Main Academic Quadrangle & Courtyard",
    category: "Campus",
  },
  {
    url: "/Assets/institutions/campus-library-hall.jpg",
    caption: "Central University Library Reading Hall",
    category: "Library",
  },
  {
    url: "/Assets/institutions/campus-innovation-hub.jpg",
    caption: "Student Innovation Plaza & Lecture Commons",
    category: "Academics",
  },
];

export const AURA_PRESETS = {
  "archival-paper": {
    label: "Archival Paper",
    primaryColor: "#1E3A5F",
    accentColor: "#B45309",
    surfaceTone: "warm",
  },
  "royal-lapis": {
    label: "Royal Lapis",
    primaryColor: "#1D4ED8",
    accentColor: "#D97706",
    surfaceTone: "light",
  },
  "midnight-obsidian": {
    label: "Midnight Obsidian",
    primaryColor: "#E2B76E",
    accentColor: "#38BDF8",
    surfaceTone: "dark",
  },
  "botanical-sage": {
    label: "Botanical Sage",
    primaryColor: "#1E4D3B",
    accentColor: "#C27D2C",
    surfaceTone: "tinted",
  },
  "sunset-bronze": {
    label: "Sunset Terracotta",
    primaryColor: "#8C2D19",
    accentColor: "#D97706",
    surfaceTone: "warm",
  },
};

const VALID_PRESETS = new Set([...Object.keys(AURA_PRESETS), "custom"]);
const VALID_SURFACE_TONES = new Set(["light", "warm", "dark", "tinted"]);
const VALID_HERO_LAYOUTS = new Set(["editorial-split", "cinematic-full", "monograph-crest"]);
const VALID_DISPLAY_FONTS = new Set(["playfair", "cormorant", "fraunces", "cinzel"]);
const VALID_TEXTURE_STYLES = new Set(["hairline", "glow-mesh", "grain"]);
const VALID_INTENSITIES = new Set(["subtle", "vibrant", "monumental"]);
const VALID_GALLERY_CATEGORIES = new Set([
  "Campus",
  "Library",
  "Academics",
  "Hostels",
  "Sports",
  "Culture",
]);

const KNOWN_INSTITUTIONS = {
  "moi-university": {
    name: "Moi University",
    shortName: "MU",
    aliases: ["Moi University", "MOI UNIVERSITY", "Moi Uni", "Kesses"],
    institutionType: "Public Chartered University",
    foundedYear: "1984",
    city: "Eldoret",
    county: "Uasin Gishu",
    campusAddress: "Kesses Main Campus · Eldoret",
    website: "https://www.mu.ac.ke",
    motto: "Foundation of Knowledge",
    tagline: "Pioneering research, engineering, medicine, and community leadership from the Uasin Gishu highlands.",
    overview:
      "Established in 1984 in Kesses, Eldoret, Moi University is one of Kenya's premier public universities. Its vibrant student body spans Informatics & Computing, Engineering, Medicine, Law, Business, and Arts across Main Campus, Annex, and Town Campuses.",
    preset: "royal-lapis",
    faculties: [
      { name: "School of Information Sciences", deanOrRep: "Student Rep · Informatics", highlight: "Computer Science, Informatics & Media" },
      { name: "School of Engineering", deanOrRep: "Engineering Guild", highlight: "Civil, Mechanical, Electrical & Chemical" },
      { name: "College of Health Sciences", deanOrRep: "Medical Students Assoc.", highlight: "MBChB, Nursing, Public Health & Dentistry" },
      { name: "School of Business & Economics", deanOrRep: "BBM & Economics Society", highlight: "Finance, Accounting & Economics" },
    ],
    clubs: [
      { name: "Moi University Tech & Innovation Hub", category: "Technology", schedule: "Wednesdays · 4:00 PM" },
      { name: "MU Debate & Moot Society", category: "Leadership", schedule: "Fridays · 2:00 PM" },
      { name: "Highland Runners & Athletics Club", category: "Sports", schedule: "Daily · 6:00 AM" },
    ],
    traditions: [
      { title: "Cultural & Innovation Week", term: "Second Semester", description: "Annual showcase of engineering prototypes, cultural troupes, and campus talent across Main Campus." },
      { title: "Freshers Welcome Gala", term: "First Semester", description: "Orientation address by the Student Governing Council at Margaret Thatcher Library Quadrangle." },
    ],
    highlights: [
      { label: "Landmark", value: "Margaret Thatcher Library", detail: "Iconic architectural study commons at Main Campus" },
      { label: "Student Commons", value: "Student Centre", detail: "Hub for clubs, dining, and union assemblies" },
      { label: "Main Stage", value: "Kesses Gate & Town", detail: "Frequent shuttles connecting Main Campus & Annex" },
    ],
  },
  "university-of-nairobi": {
    name: "University of Nairobi",
    shortName: "UoN",
    aliases: ["University of Nairobi", "Nairobi University", "UON"],
    institutionType: "Public Research University",
    foundedYear: "1970",
    city: "Nairobi",
    county: "Nairobi",
    campusAddress: "University Way · Main Campus",
    website: "https://www.uonbi.ac.ke",
    motto: "Unitate et Labore",
    tagline: "A world-class hub of scholarly excellence, architecture, law, and urban innovation at the heart of Nairobi.",
    preset: "archival-paper",
  },
  "kenyatta-university": {
    name: "Kenyatta University",
    shortName: "KU",
    aliases: ["Kenyatta University", "KU"],
    institutionType: "Public Chartered University",
    foundedYear: "1985",
    city: "Nairobi",
    county: "Kiambu / Nairobi",
    campusAddress: "Thika Superhighway · Kahawa",
    website: "https://www.ku.ac.ke",
    motto: "Elimu ni Nguvu",
    tagline: "Dynamic academic community anchored by the iconic Postmodern Library and Chandaria Innovation Centre.",
    preset: "botanical-sage",
  },
  "jomo-kenyatta-university-of-agriculture-and-technology": {
    name: "Jomo Kenyatta University of Agriculture and Technology",
    shortName: "JKUAT",
    aliases: ["JKUAT", "Jomo Kenyatta University of Agriculture and Technology"],
    institutionType: "Public Technology University",
    foundedYear: "1994",
    city: "Juja",
    county: "Kiambu",
    campusAddress: "Juja Main Campus · Thika Road",
    website: "https://www.jkuat.ac.ke",
    motto: "Setting Trends in Higher Education, Research and Innovation",
    tagline: "Kenya's flagship engineering, robotics, applied technology, and agricultural sciences campus.",
    preset: "botanical-sage",
  },
  "strathmore-university": {
    name: "Strathmore University",
    shortName: "SU",
    aliases: ["Strathmore University", "Strathmore"],
    institutionType: "Private Chartered University",
    foundedYear: "1961",
    city: "Nairobi",
    county: "Nairobi",
    campusAddress: "Ole Sangale Road · Madaraka",
    website: "https://strathmore.edu",
    motto: "Ut Omnes Unum Sint",
    tagline: "Ethical leadership, executive business, data science, and rigorous academic craft.",
    preset: "royal-lapis",
  },
  "egerton-university": {
    name: "Egerton University",
    shortName: "EGU",
    aliases: ["Egerton University", "Egerton"],
    institutionType: "Public Chartered University",
    foundedYear: "1939",
    city: "Njoro",
    county: "Nakuru",
    campusAddress: "Njoro Main Campus",
    website: "https://www.egerton.ac.ke",
    motto: "Transforming Lives through Quality Education",
    tagline: "Historic Rift Valley campus celebrated for agriculture, sciences, and lush green grounds.",
    preset: "botanical-sage",
  },
  "maseno-university": {
    name: "Maseno University",
    shortName: "MSU",
    aliases: ["Maseno University", "Maseno"],
    institutionType: "Public Chartered University",
    foundedYear: "1991",
    city: "Maseno",
    county: "Kisumu",
    campusAddress: "Kisumu–Busia Highway · Equator Line",
    website: "https://www.maseno.ac.ke",
    motto: "Fountain of Excellence",
    tagline: "A unique lakeside university straddling the Equator, uniting IT, medicine, and arts.",
    preset: "sunset-bronze",
  },
};

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

export function slugifyInstitution(rawName = "") {
  const clean = cleanPlainText(rawName, 140);
  if (!clean) return "";
  return slugifySegment(clean, 96);
}

function deriveShortName(name = "") {
  const words = String(name || "")
    .trim()
    .split(/\s+/)
    .filter((w) => w && !["of", "and", "the", "for", "in"].includes(w.toLowerCase()));
  if (!words.length) return "MMUN";
  if (words.length === 1) return words[0].slice(0, 4).toUpperCase();
  return words
    .slice(0, 5)
    .map((w) => w[0].toUpperCase())
    .join("");
}

function formatInstitutionDisplayName(rawName = "") {
  const clean = cleanPlainText(rawName, 140).replace(/\s+/g, " ").trim();
  if (!clean) return "";
  const isAllUpper = clean === clean.toUpperCase() && /[A-Z]/.test(clean);
  if (!isAllUpper) return clean;
  const minor = new Set(["of", "and", "the", "for", "in", "at"]);
  return clean
    .toLowerCase()
    .split(" ")
    .map((word, idx) => (idx > 0 && minor.has(word) ? word : word.charAt(0).toUpperCase() + word.slice(1)))
    .join(" ");
}

function isSafeImageOrWebUrl(raw, { allowRelative = true } = {}) {
  if (typeof raw !== "string") return false;
  const val = raw.trim();
  if (!val) return false;
  if (allowRelative && val.startsWith("/") && !val.startsWith("//")) {
    return /^\/(Assets|mediafiles|uploads)\/[a-zA-Z0-9._\-\/%\s()]+$/.test(val);
  }
  try {
    const parsed = new URL(val);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function sanitizeWebsiteUrl(raw) {
  if (typeof raw !== "string") return "";
  const val = raw.trim();
  if (!val) return "";
  const withProto = /^https?:\/\//i.test(val) ? val : `https://${val}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return "";
    return parsed.toString().slice(0, 260);
  } catch {
    return "";
  }
}

function buildDefaultProfilePayload(slug, rawDisplayName = "") {
  const seed = KNOWN_INSTITUTIONS[slug] || null;
  const name = seed?.name || formatInstitutionDisplayName(rawDisplayName) || "MMUN Campus";
  const presetKey = seed?.preset && AURA_PRESETS[seed.preset] ? seed.preset : "archival-paper";
  const preset = AURA_PRESETS[presetKey];
  const aliases = [...new Set([name, rawDisplayName, ...(seed?.aliases || [])].map((v) => String(v || "").trim()).filter(Boolean))];

  return {
    slug,
    name,
    shortName: seed?.shortName || deriveShortName(name),
    aliases,
    institutionType: seed?.institutionType || "Chartered Higher Education Institution",
    foundedYear: seed?.foundedYear || "",
    location: {
      city: seed?.city || "",
      county: seed?.county || "",
      campusAddress: seed?.campusAddress || "",
      country: "Kenya",
    },
    website: seed?.website || "",
    email: "",
    phone: "",
    motto: seed?.motto || "Excellence, Inquiry & Campus Fellowship",
    tagline:
      seed?.tagline ||
      `Official MMUN campus monograph for ${name} — students, faculty, study notes, and student leadership.`,
    overview:
      seed?.overview ||
      `${name} brings together students, class representatives, lecturers, and campus clubs on MMUN. Verified Student Union leadership can customize this space's colours, gallery, cabinet roster, and campus proclamations.`,
    anthemOrTradition: "",
    verified: Boolean(seed),
    presidentUsername: "",
    presidentTitle: "Student Union President",
    presidentTerm: "2025/2026",
    presidentMessage: "",
    officeLocation: seed?.city ? `${seed.city} Student Union Building` : "Student Union Office",
    officeEmail: "",
    cabinet: [],
    presidentApplications: [],
    crestUrl: DEFAULT_CREST_URL,
    coverUrl: DEFAULT_COVER_URL,
    gallery: DEFAULT_GALLERY_ITEMS.map((item) => ({ ...item, uploadedBy: "MMUN Archive" })),
    aura: {
      preset: presetKey,
      primaryColor: preset.primaryColor,
      accentColor: preset.accentColor,
      surfaceTone: preset.surfaceTone,
      heroLayout: "editorial-split",
      displayFont: "playfair",
      textureStyle: "glow-mesh",
      auraIntensity: "vibrant",
      heroBadgeText: "",
      showLiveStats: true,
      showDirectory: true,
      showFiles: true,
      showArenas: true,
      showClubs: true,
    },
    faculties: seed?.faculties || [],
    clubs: seed?.clubs || [],
    traditions: seed?.traditions || [],
    highlights: seed?.highlights || [
      { label: "Campus Ecosystem", value: "Notes & Study Hub", detail: "Course handouts and past papers shared by peers" },
      { label: "Campus Life", value: "Arenas & Meetups", detail: "Student-hosted events, talks, and societies" },
    ],
    applauseCount: 0,
    applaudedBy: [],
  };
}

function buildInstitutionRegexFilter(profile) {
  const names = [profile?.name, ...(Array.isArray(profile?.aliases) ? profile.aliases : [])]
    .map((v) => String(v || "").trim())
    .filter(Boolean);
  const uniqueNames = [...new Set(names)];
  if (!uniqueNames.length) return null;
  return new RegExp(`^(${uniqueNames.map((n) => escapeRegex(n)).join("|")})$`, "i");
}

function classifyUserRoleBucket(roleRaw) {
  const role = String(roleRaw || "Student").trim().toLowerCase();
  if (["lecturer", "professor", "prof", "dr", "instructor", "tutor", "faculty", "staff", "teacher", "official", "dean", "hod", "registrar"].includes(role)) {
    return "staff";
  }
  if (["president", "class rep", "class_rep", "classrep", "admin", "founder"].includes(role)) {
    return "leader";
  }
  return "student";
}

function isSameInstitutionName(userInst = "", profile) {
  const clean = String(userInst || "").trim().toLowerCase();
  if (!clean || !profile) return false;
  const targets = [profile.name, ...(Array.isArray(profile.aliases) ? profile.aliases : [])]
    .map((v) => String(v || "").trim().toLowerCase())
    .filter(Boolean);
  if (targets.includes(clean)) return true;
  return slugifyInstitution(clean) === String(profile.slug || "").toLowerCase();
}

export function resolveInstitutionPermissions(viewerUser, profile) {
  const username = String(viewerUser?.username || "").trim();
  const role = String(viewerUser?.Role || "Student").trim();
  const roleLower = role.toLowerCase();
  const isAdmin = roleLower === "admin" || roleLower === "founder";
  const sameSchool = isSameInstitutionName(viewerUser?.Institution || "", profile);
  const isDesignatedPresident = Boolean(
    username &&
      profile?.presidentUsername &&
      profile.presidentUsername.trim().toLowerCase() === username.toLowerCase(),
  );
  const isRolePresident = Boolean(username && roleLower === "president" && sameSchool);
  const isPresident = isDesignatedPresident || isRolePresident;
  const canManage = isAdmin || isPresident;
  const pendingApp = (profile?.presidentApplications || []).find(
    (app) => String(app.username || "").toLowerCase() === username.toLowerCase() && app.status === "pending",
  );

  return {
    username,
    role,
    isAdmin,
    sameSchool,
    isPresident,
    isDesignatedPresident,
    canManage,
    canClaimPresident: Boolean(username && !isPresident && sameSchool),
    hasPendingClaim: Boolean(pendingApp),
  };
}

async function resolveOrBootstrapProfile(rawSlugOrName = "") {
  const cleanInput = cleanPlainText(rawSlugOrName, 140);
  const slug = slugifyInstitution(cleanInput);
  if (!slug) return null;

  if (!isDbReady()) {
    return buildDefaultProfilePayload(slug, cleanInput);
  }

  let profile = await InstitutionProfile.findOne({ slug }).lean();
  if (profile) return profile;

  const exactRx = new RegExp(`^${escapeRegex(cleanInput)}$`, "i");
  profile = await InstitutionProfile.findOne({
    $or: [{ name: exactRx }, { aliases: exactRx }],
  }).lean();
  if (profile) return profile;

  // Discover canonical capitalization from existing users if present
  let discoveredName = formatInstitutionDisplayName(cleanInput);
  if (!KNOWN_INSTITUTIONS[slug]) {
    const sampleUser = await userModel
      .findOne({ Institution: exactRx }, { Institution: 1 })
      .lean();
    if (sampleUser?.Institution) {
      discoveredName = formatInstitutionDisplayName(sampleUser.Institution);
    }
  }

  const defaults = buildDefaultProfilePayload(slug, discoveredName);
  try {
    const created = await InstitutionProfile.findOneAndUpdate(
      { slug },
      { $setOnInsert: defaults },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).lean();
    return created || defaults;
  } catch (err) {
    if (err?.code === 11000) {
      return (await InstitutionProfile.findOne({ slug }).lean()) || defaults;
    }
    throw err;
  }
}

function sanitizeMemberRow(u) {
  const role = cleanPlainText(u.Role || "Student", 40) || "Student";
  return {
    username: u.username,
    role,
    bucket: classifyUserRoleBucket(role),
    course: cleanPlainText(u.course || "", 120),
    year: cleanPlainText(u.year || "", 32),
    profileLink:
      isSafeImageOrWebUrl(u.profileLink, { allowRelative: true })
        ? u.profileLink
        : "/Assets/media/defaultProfile.png",
    slogan: cleanPlainText(u.slogan || "", 120),
    blogTitle: cleanPlainText(u.blogTitle || "", 80),
  };
}

async function buildInstitutionSnapshot(profile, viewerUser) {
  const permissions = resolveInstitutionPermissions(viewerUser, profile);
  const fallbackSnapshot = {
    profile: formatPublicProfile(profile, permissions),
    permissions,
    population: {
      totalAccounts: 0,
      studentsCount: 0,
      staffCount: 0,
      leadersCount: 0,
      rolesBreakdown: [],
      coursesBreakdown: [],
      yearsBreakdown: [],
    },
    ecosystem: {
      studyFilesCount: 0,
      arenasCount: 0,
      announcementsCount: 0,
      postsCount: 0,
      studyFiles: [],
      arenas: [],
      announcements: [],
    },
    presidentUser: null,
    initialMembers: [],
  };

  if (!isDbReady()) {
    return fallbackSnapshot;
  }

  const instRegex = buildInstitutionRegexFilter(profile);
  const userMatch = instRegex ? { Institution: instRegex } : { Institution: profile.name };

  const [
    roleAgg,
    courseAgg,
    yearAgg,
    allInstUsers,
    presidentDoc,
  ] = await Promise.all([
    userModel.aggregate([
      { $match: userMatch },
      { $group: { _id: { $ifNull: ["$Role", "Student"] }, count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    userModel.aggregate([
      { $match: { ...userMatch, course: { $type: "string", $ne: "" } } },
      { $group: { _id: "$course", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 10 },
    ]),
    userModel.aggregate([
      { $match: { ...userMatch, year: { $type: "string", $ne: "" } } },
      { $group: { _id: "$year", count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 8 },
    ]),
    userModel
      .find(userMatch)
      .sort({ viewsCount: -1, createdAt: -1 })
      .limit(1200)
      .select("username Role course year profileLink slogan blogTitle viewsCount")
      .lean(),
    profile.presidentUsername
      ? userModel
          .findOne({ username: new RegExp(`^${escapeRegex(profile.presidentUsername)}$`, "i") })
          .select("username Role course year profileLink slogan blogTitle")
          .lean()
      : Promise.resolve(null),
  ]);

  let studentsCount = 0;
  let staffCount = 0;
  let leadersCount = 0;
  const rolesBreakdown = roleAgg.map((r) => {
    const label = cleanPlainText(r._id || "Student", 40) || "Student";
    const count = Number(r.count || 0);
    const bucket = classifyUserRoleBucket(label);
    if (bucket === "staff") staffCount += count;
    else if (bucket === "leader") leadersCount += count;
    else studentsCount += count;
    return { role: label, count, bucket };
  });

  // Also ensure any user with Role "President" inside the school shows in presidentUser if none explicitly set
  let effectivePresidentDoc = presidentDoc;
  if (!effectivePresidentDoc) {
    effectivePresidentDoc = allInstUsers.find(
      (u) => String(u.Role || "").trim().toLowerCase() === "president",
    ) || null;
  }

  const totalAccounts = allInstUsers.length || (studentsCount + staffCount + leadersCount);
  const memberUsernames = allInstUsers.map((u) => u.username).filter(Boolean);

  const fileQuery = instRegex
    ? { $or: [{ institution: instRegex }, ...(memberUsernames.length ? [{ owner: { $in: memberUsernames } }] : [])] }
    : memberUsernames.length
      ? { owner: { $in: memberUsernames } }
      : { _id: null };

  const arenaQuery = memberUsernames.length ? { host: { $in: memberUsernames } } : { _id: null };
  const announceQuery = memberUsernames.length ? { authorUsername: { $in: memberUsernames } } : { _id: null };
  const postsQuery = memberUsernames.length ? { fromName: { $in: memberUsernames } } : { _id: null };

  const [
    studyFilesCount,
    studyFiles,
    arenasCount,
    arenas,
    announcementsCount,
    announcements,
    postsCount,
  ] = await Promise.all([
    StudyFile.countDocuments(fileQuery),
    StudyFile.find({ ...fileQuery, visibility: "public" })
      .sort({ downloadsCount: -1, createdAt: -1 })
      .limit(6)
      .select("title slug unitCode course year extension fileTypeLabel owner ownerRole downloadsCount likesCount createdAt")
      .lean(),
    Arena.countDocuments(arenaQuery),
    Arena.find(arenaQuery)
      .sort({ eventDate: -1, createdAt: -1 })
      .limit(4)
      .select("title host category location eventDate attendees interestedCount bannerImage")
      .lean(),
    Announcement.countDocuments(announceQuery),
    Announcement.find(announceQuery)
      .sort({ createdAt: -1 })
      .limit(5)
      .select("type title body authorUsername categoryTag createdAt views")
      .lean(),
    Posts.countDocuments(postsQuery),
  ]);

  // Prioritize leaders & staff first in initial preview roster, then high-visit students
  const sortedMembers = [...allInstUsers].sort((a, b) => {
    const scoreRole = (u) => {
      const rl = String(u.Role || "").toLowerCase();
      if (rl === "president") return 4;
      if (rl === "lecturer" || rl === "official") return 3;
      if (rl === "class rep" || rl === "admin" || rl === "founder") return 2;
      return 1;
    };
    const diff = scoreRole(b) - scoreRole(a);
    if (diff !== 0) return diff;
    return Number(b.viewsCount || 0) - Number(a.viewsCount || 0);
  });

  const resolvedProfile = formatPublicProfile(
    {
      ...profile,
      presidentUsername:
        profile.presidentUsername || effectivePresidentDoc?.username || "",
    },
    permissions,
  );

  return {
    profile: resolvedProfile,
    permissions,
    population: {
      totalAccounts,
      studentsCount,
      staffCount,
      leadersCount,
      rolesBreakdown,
      coursesBreakdown: courseAgg.map((c) => ({
        course: cleanPlainText(c._id || "Unspecified", 100),
        count: Number(c.count || 0),
        sharePct: totalAccounts ? Math.round((Number(c.count || 0) / totalAccounts) * 100) : 0,
      })),
      yearsBreakdown: yearAgg.map((y) => ({
        year: cleanPlainText(y._id || "Unspecified", 40),
        count: Number(y.count || 0),
      })),
    },
    ecosystem: {
      studyFilesCount,
      arenasCount,
      announcementsCount,
      postsCount,
      studyFiles: studyFiles.map((f) => ({
        id: String(f._id),
        title: f.title,
        unitCode: f.unitCode || "",
        course: f.course || "",
        fileTypeLabel: f.fileTypeLabel || String(f.extension || "FILE").toUpperCase(),
        owner: f.owner,
        ownerRole: f.ownerRole || "Student",
        downloadsCount: Number(f.downloadsCount || 0),
        likesCount: Number(f.likesCount || 0),
        readablePath: `/files/${f._id}/${encodeURIComponent(f.slug || "study-note")}`,
      })),
      arenas: arenas.map((a) => ({
        id: String(a._id),
        title: a.title,
        host: a.host,
        category: a.category || "Campus Event",
        location: a.location || "",
        eventDate: a.eventDate || null,
        attendeesCount: Array.isArray(a.attendees) ? a.attendees.length : 0,
        interestedCount: Number(a.interestedCount || 0),
        bannerImage: isSafeImageOrWebUrl(a.bannerImage) ? a.bannerImage : "",
      })),
      announcements: announcements.map((n) => ({
        id: String(n._id),
        type: n.type || "class",
        title: n.title || cleanPlainText(n.body, 80),
        body: cleanPlainText(n.body, 200),
        authorUsername: n.authorUsername,
        categoryTag: n.categoryTag || "",
        views: Number(n.views || 0),
        createdAt: n.createdAt,
      })),
    },
    presidentUser: effectivePresidentDoc ? sanitizeMemberRow(effectivePresidentDoc) : null,
    initialMembers: sortedMembers.slice(0, 12).map(sanitizeMemberRow),
  };
}

function formatPublicProfile(profile, permissions) {
  const aura = profile.aura || {};
  const preset = AURA_PRESETS[aura.preset] || AURA_PRESETS["archival-paper"];
  const applications = Array.isArray(profile.presidentApplications) ? profile.presidentApplications : [];
  const applaudedBy = Array.isArray(profile.applaudedBy) ? profile.applaudedBy : [];

  return {
    id: profile._id ? String(profile._id) : "",
    slug: profile.slug,
    name: profile.name,
    shortName: profile.shortName || deriveShortName(profile.name),
    aliases: Array.isArray(profile.aliases) ? profile.aliases : [],
    institutionType: profile.institutionType || "University",
    foundedYear: profile.foundedYear || "",
    location: {
      city: profile.location?.city || "",
      county: profile.location?.county || "",
      campusAddress: profile.location?.campusAddress || "",
      country: profile.location?.country || "Kenya",
    },
    website: sanitizeWebsiteUrl(profile.website || ""),
    email: cleanPlainText(profile.email || "", 140),
    phone: cleanPlainText(profile.phone || "", 60),
    motto: cleanPlainText(profile.motto || "", 200),
    tagline: cleanPlainText(profile.tagline || "", 260),
    overview: cleanPlainText(profile.overview || "", 3000),
    anthemOrTradition: cleanPlainText(profile.anthemOrTradition || "", 1000),
    verified: Boolean(profile.verified),
    presidentUsername: cleanPlainText(profile.presidentUsername || "", 80),
    presidentTitle: cleanPlainText(profile.presidentTitle || "Student Union President", 80),
    presidentTerm: cleanPlainText(profile.presidentTerm || "2025/2026", 40),
    presidentMessage: cleanPlainText(profile.presidentMessage || "", 1600),
    presidentMessageAt: profile.presidentMessageAt || null,
    officeLocation: cleanPlainText(profile.officeLocation || "", 120),
    officeEmail: cleanPlainText(profile.officeEmail || "", 140),
    cabinet: Array.isArray(profile.cabinet)
      ? profile.cabinet.map((c) => ({
          id: c._id ? String(c._id) : "",
          username: cleanPlainText(c.username || "", 80),
          fullName: cleanPlainText(c.fullName || "", 90),
          roleTitle: cleanPlainText(c.roleTitle || "", 80),
          portfolio: cleanPlainText(c.portfolio || "", 120),
          bio: cleanPlainText(c.bio || "", 320),
          contact: cleanPlainText(c.contact || "", 120),
          verified: c.verified !== false,
        }))
      : [],
    pendingApplications: permissions?.canManage
      ? applications
          .filter((a) => a.status === "pending")
          .map((a) => ({
            id: a._id ? String(a._id) : "",
            username: a.username,
            roleClaim: a.roleClaim,
            manifesto: a.manifesto,
            contact: a.contact,
            evidenceNote: a.evidenceNote,
            submittedAt: a.submittedAt,
          }))
      : [],
    crestUrl: isSafeImageOrWebUrl(profile.crestUrl) ? profile.crestUrl : DEFAULT_CREST_URL,
    coverUrl: isSafeImageOrWebUrl(profile.coverUrl) ? profile.coverUrl : DEFAULT_COVER_URL,
    gallery: (Array.isArray(profile.gallery) && profile.gallery.length
      ? profile.gallery
      : DEFAULT_GALLERY_ITEMS
    )
      .filter((g) => isSafeImageOrWebUrl(g.url))
      .map((g, idx) => ({
        id: g._id ? String(g._id) : `default-${idx}`,
        url: g.url,
        caption: cleanPlainText(g.caption || "", 180),
        category: VALID_GALLERY_CATEGORIES.has(g.category) ? g.category : "Campus",
        uploadedBy: cleanPlainText(g.uploadedBy || "", 80),
        createdAt: g.createdAt || null,
      })),
    aura: {
      preset: VALID_PRESETS.has(aura.preset) ? aura.preset : "archival-paper",
      primaryColor: /^#[0-9a-f]{6}$/i.test(aura.primaryColor || "") ? aura.primaryColor : preset.primaryColor,
      accentColor: /^#[0-9a-f]{6}$/i.test(aura.accentColor || "") ? aura.accentColor : preset.accentColor,
      surfaceTone: VALID_SURFACE_TONES.has(aura.surfaceTone) ? aura.surfaceTone : preset.surfaceTone,
      heroLayout: VALID_HERO_LAYOUTS.has(aura.heroLayout) ? aura.heroLayout : "editorial-split",
      displayFont: VALID_DISPLAY_FONTS.has(aura.displayFont) ? aura.displayFont : "playfair",
      textureStyle: VALID_TEXTURE_STYLES.has(aura.textureStyle) ? aura.textureStyle : "glow-mesh",
      auraIntensity: VALID_INTENSITIES.has(aura.auraIntensity) ? aura.auraIntensity : "vibrant",
      heroBadgeText: cleanPlainText(aura.heroBadgeText || "", 60),
      showLiveStats: aura.showLiveStats !== false,
      showDirectory: aura.showDirectory !== false,
      showFiles: aura.showFiles !== false,
      showArenas: aura.showArenas !== false,
      showClubs: aura.showClubs !== false,
    },
    faculties: Array.isArray(profile.faculties) ? profile.faculties : [],
    clubs: Array.isArray(profile.clubs) ? profile.clubs : [],
    traditions: Array.isArray(profile.traditions) ? profile.traditions : [],
    highlights: Array.isArray(profile.highlights) ? profile.highlights : [],
    applauseCount: Number(profile.applauseCount ?? applaudedBy.length ?? 0),
    hasApplauded: Boolean(
      permissions?.username && applaudedBy.includes(permissions.username),
    ),
    updatedBy: profile.updatedBy || "",
    lastCustomizedAt: profile.lastCustomizedAt || profile.updatedAt || null,
  };
}

export async function renderInstitutionsDirectory(req, res) {
  try {
    const q = cleanPlainText(req.query?.q || "", 80).toLowerCase();
    let institutions = [];

    if (isDbReady()) {
      const [userInstCounts, savedProfiles] = await Promise.all([
        userModel.aggregate([
          { $match: { Institution: { $type: "string", $ne: "" } } },
          {
            $group: {
              _id: { $trim: { input: "$Institution" } },
              total: { $sum: 1 },
              staff: {
                $sum: {
                  $cond: [
                    { $in: [{ $toLower: { $ifNull: ["$Role", "Student"] } }, ["lecturer", "official", "dean", "hod", "staff"]] },
                    1,
                    0,
                  ],
                },
              },
              leaders: {
                $sum: {
                  $cond: [
                    { $in: [{ $toLower: { $ifNull: ["$Role", "Student"] } }, ["president", "class rep", "admin", "founder"]] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          { $sort: { total: -1 } },
        ]),
        InstitutionProfile.find({})
          .select("slug name shortName aliases motto crestUrl coverUrl aura verified presidentUsername location institutionType applauseCount")
          .lean(),
      ]);

      const mapBySlug = new Map();
      for (const p of savedProfiles) {
        mapBySlug.set(p.slug, {
          slug: p.slug,
          name: p.name,
          shortName: p.shortName || deriveShortName(p.name),
          motto: p.motto || "",
          crestUrl: isSafeImageOrWebUrl(p.crestUrl) ? p.crestUrl : DEFAULT_CREST_URL,
          coverUrl: isSafeImageOrWebUrl(p.coverUrl) ? p.coverUrl : DEFAULT_COVER_URL,
          primaryColor: p.aura?.primaryColor || "#1E3A5F",
          accentColor: p.aura?.accentColor || "#B45309",
          verified: Boolean(p.verified),
          presidentUsername: p.presidentUsername || "",
          city: p.location?.city || "",
          institutionType: p.institutionType || "University",
          applauseCount: Number(p.applauseCount || 0),
          totalAccounts: 0,
          staffCount: 0,
          studentsCount: 0,
          leadersCount: 0,
        });
      }

      // Add curated flagship seeds if not yet created in DB
      for (const [slug, seed] of Object.entries(KNOWN_INSTITUTIONS)) {
        if (!mapBySlug.has(slug)) {
          const preset = AURA_PRESETS[seed.preset] || AURA_PRESETS["archival-paper"];
          mapBySlug.set(slug, {
            slug,
            name: seed.name,
            shortName: seed.shortName,
            motto: seed.motto,
            crestUrl: DEFAULT_CREST_URL,
            coverUrl: DEFAULT_COVER_URL,
            primaryColor: preset.primaryColor,
            accentColor: preset.accentColor,
            verified: true,
            presidentUsername: "",
            city: seed.city,
            institutionType: seed.institutionType,
            applauseCount: 0,
            totalAccounts: 0,
            staffCount: 0,
            studentsCount: 0,
            leadersCount: 0,
          });
        }
      }

      // Merge real user counts into matching slug (collapsing case variants like MOI UNIVERSITY vs Moi University)
      for (const row of userInstCounts) {
        const rawName = String(row._id || "").trim();
        if (!rawName) continue;
        let matchedEntry = null;
        for (const p of savedProfiles) {
          if (isSameInstitutionName(rawName, p)) {
            matchedEntry = mapBySlug.get(p.slug);
            break;
          }
        }
        const computedSlug = slugifyInstitution(rawName);
        if (!matchedEntry && computedSlug) {
          matchedEntry = mapBySlug.get(computedSlug);
        }
        if (!matchedEntry && computedSlug) {
          const display = formatInstitutionDisplayName(rawName);
          matchedEntry = {
            slug: computedSlug,
            name: display,
            shortName: deriveShortName(display),
            motto: "Excellence & Campus Fellowship",
            crestUrl: DEFAULT_CREST_URL,
            coverUrl: DEFAULT_COVER_URL,
            primaryColor: "#1E3A5F",
            accentColor: "#B45309",
            verified: false,
            presidentUsername: "",
            city: "",
            institutionType: "Higher Education Institution",
            applauseCount: 0,
            totalAccounts: 0,
            staffCount: 0,
            studentsCount: 0,
            leadersCount: 0,
          };
          mapBySlug.set(computedSlug, matchedEntry);
        }
        if (matchedEntry) {
          const total = Number(row.total || 0);
          const staff = Number(row.staff || 0);
          const leaders = Number(row.leaders || 0);
          matchedEntry.totalAccounts += total;
          matchedEntry.staffCount += staff;
          matchedEntry.leadersCount += leaders;
          matchedEntry.studentsCount += Math.max(0, total - staff);
        }
      }

      institutions = Array.from(mapBySlug.values())
        .filter((item) =>
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.shortName.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q),
        )
        .sort((a, b) => b.totalAccounts - a.totalAccounts || Number(b.verified) - Number(a.verified) || a.name.localeCompare(b.name));
    }

    const viewerInstitutionSlug = req.user?.Institution
      ? slugifyInstitution(req.user.Institution)
      : "";

    return res.render("institutions", {
      user: req.user || null,
      institutions,
      query: q,
      viewerInstitutionSlug,
    });
  } catch (err) {
    console.error("[institutionsController] renderInstitutionsDirectory error:", err);
    return res.status(500).render("MMUNerror", {
      body: {
        message: "Could not load institutions directory right now.",
        redirecting: "home",
        errorCode: "500",
      },
    });
  }
}

export async function redirectInstitutionByName(req, res) {
  try {
    const rawName = cleanPlainText(req.query?.name || req.user?.Institution || "", 140);
    if (!rawName) {
      return res.redirect("/institutions");
    }
    const profile = await resolveOrBootstrapProfile(rawName);
    if (!profile?.slug) {
      return res.redirect("/institutions");
    }
    const manageSuffix = req.query?.manage === "1" ? "?manage=1" : "";
    return res.redirect(`/institutions/${encodeURIComponent(profile.slug)}${manageSuffix}`);
  } catch (err) {
    console.error("[institutionsController] redirectInstitutionByName error:", err);
    return res.redirect("/institutions");
  }
}

export async function renderInstitutionShowcase(req, res) {
  try {
    const rawSlug = cleanPlainText(req.params.slug || "", 120);
    const profile = await resolveOrBootstrapProfile(rawSlug);
    if (!profile) {
      return res.redirect("/institutions");
    }
    const snapshot = await buildInstitutionSnapshot(profile, req.user);
    const openOfficeInitially = req.query?.manage === "1" || req.path.endsWith("/office");

    return res.render("institution", {
      user: req.user || null,
      snapshot,
      auraPresets: AURA_PRESETS,
      openOfficeInitially,
    });
  } catch (err) {
    console.error("[institutionsController] renderInstitutionShowcase error:", err);
    return res.status(500).render("MMUNerror", {
      body: {
        message: "Unable to open this institution page right now.",
        redirecting: "institutions",
        errorCode: "500",
      },
    });
  }
}

export async function getInstitutionApi(req, res) {
  try {
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const snapshot = await buildInstitutionSnapshot(profile, req.user);
    return res.json({ ok: true, snapshot });
  } catch (err) {
    console.error("[institutionsController] getInstitutionApi error:", err);
    return res.status(500).json({ ok: false, error: "Failed to fetch institution details." });
  }
}

export async function getInstitutionMembersApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const instRegex = buildInstitutionRegexFilter(profile);
    const baseMatch = instRegex ? { Institution: instRegex } : { Institution: profile.name };
    const roleGroup = String(req.query?.role || "all").toLowerCase();
    const q = cleanPlainText(req.query?.q || "", 80);
    const courseFilter = cleanPlainText(req.query?.course || "", 100);
    const page = Math.max(1, Math.min(200, Number.parseInt(String(req.query?.page || "1"), 10) || 1));
    const limit = 24;
    const skip = (page - 1) * limit;

    const filter = { ...baseMatch };
    if (roleGroup === "staff") {
      filter.Role = { $in: [/^lecturer$/i, /^official$/i, /^professor$/i, /^dean$/i, /^staff$/i] };
    } else if (roleGroup === "leaders") {
      filter.Role = { $in: [/^president$/i, /^class rep$/i, /^admin$/i, /^founder$/i] };
    } else if (roleGroup === "students") {
      filter.Role = { $in: [/^student$/i, /^class rep$/i, /^president$/i, null, ""] };
    }

    if (courseFilter && courseFilter !== "all") {
      filter.course = new RegExp(`^${escapeRegex(courseFilter)}$`, "i");
    }
    if (q) {
      const qRx = new RegExp(escapeRegex(q), "i");
      filter.$or = [{ username: qRx }, { course: qRx }, { year: qRx }, { blogTitle: qRx }];
    }

    const [total, rows] = await Promise.all([
      userModel.countDocuments(filter),
      userModel
        .find(filter)
        .sort({ viewsCount: -1, lastSeen: -1 })
        .skip(skip)
        .limit(limit)
        .select("username Role course year profileLink slogan blogTitle viewsCount likesCount lastSeen lastLogin createdAt")
        .lean(),
    ]);

    return res.json({
      ok: true,
      page,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      members: rows.map(sanitizeMemberRow),
    });
  } catch (err) {
    console.error("[institutionsController] getInstitutionMembersApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not load campus directory." });
  }
}

export async function updateInstitutionAuraApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.canManage) {
      return res.status(403).json({
        ok: false,
        error: "Only this institution's President or an MMUN Admin can customize this page.",
      });
    }

    const body = req.body || {};
    const updateSet = {
      updatedBy: perms.username,
      lastCustomizedAt: new Date(),
    };

    if (typeof body.shortName === "string") {
      updateSet.shortName = cleanPlainText(body.shortName, 24);
    }
    if (typeof body.institutionType === "string") {
      updateSet.institutionType = cleanPlainText(body.institutionType, 60) || "University";
    }
    if (typeof body.foundedYear === "string") {
      updateSet.foundedYear = cleanPlainText(body.foundedYear, 16);
    }
    if (typeof body.motto === "string") {
      updateSet.motto = cleanPlainText(body.motto, 200);
    }
    if (typeof body.tagline === "string") {
      updateSet.tagline = cleanPlainText(body.tagline, 260);
    }
    if (typeof body.overview === "string") {
      updateSet.overview = cleanPlainText(body.overview, 3000);
    }
    if (typeof body.anthemOrTradition === "string") {
      updateSet.anthemOrTradition = cleanPlainText(body.anthemOrTradition, 1000);
    }
    if (typeof body.website === "string") {
      updateSet.website = sanitizeWebsiteUrl(body.website);
    }
    if (typeof body.email === "string") {
      updateSet.email = cleanPlainText(body.email, 140);
    }
    if (typeof body.phone === "string") {
      updateSet.phone = cleanPlainText(body.phone, 60);
    }
    if (typeof body.officeLocation === "string") {
      updateSet.officeLocation = cleanPlainText(body.officeLocation, 120);
    }
    if (typeof body.officeEmail === "string") {
      updateSet.officeEmail = cleanPlainText(body.officeEmail, 140);
    }
    if (typeof body.presidentTitle === "string") {
      updateSet.presidentTitle = cleanPlainText(body.presidentTitle, 80) || "Student Union President";
    }
    if (typeof body.presidentTerm === "string") {
      updateSet.presidentTerm = cleanPlainText(body.presidentTerm, 40);
    }

    if (body.location && typeof body.location === "object") {
      updateSet.location = {
        city: cleanPlainText(body.location.city ?? profile.location?.city ?? "", 80),
        county: cleanPlainText(body.location.county ?? profile.location?.county ?? "", 80),
        campusAddress: cleanPlainText(body.location.campusAddress ?? profile.location?.campusAddress ?? "", 160),
        country: cleanPlainText(body.location.country ?? profile.location?.country ?? "Kenya", 60),
      };
    }

    if (body.aura && typeof body.aura === "object") {
      const nextPreset = VALID_PRESETS.has(body.aura.preset) ? body.aura.preset : (profile.aura?.preset || "archival-paper");
      const presetRef = AURA_PRESETS[nextPreset] || AURA_PRESETS["archival-paper"];
      const primaryColor = /^#[0-9a-f]{6}$/i.test(body.aura.primaryColor || "")
        ? body.aura.primaryColor
        : (profile.aura?.primaryColor || presetRef.primaryColor);
      const accentColor = /^#[0-9a-f]{6}$/i.test(body.aura.accentColor || "")
        ? body.aura.accentColor
        : (profile.aura?.accentColor || presetRef.accentColor);

      updateSet.aura = {
        preset: nextPreset,
        primaryColor,
        accentColor,
        surfaceTone: VALID_SURFACE_TONES.has(body.aura.surfaceTone)
          ? body.aura.surfaceTone
          : (profile.aura?.surfaceTone || presetRef.surfaceTone),
        heroLayout: VALID_HERO_LAYOUTS.has(body.aura.heroLayout)
          ? body.aura.heroLayout
          : (profile.aura?.heroLayout || "editorial-split"),
        displayFont: VALID_DISPLAY_FONTS.has(body.aura.displayFont)
          ? body.aura.displayFont
          : (profile.aura?.displayFont || "playfair"),
        textureStyle: VALID_TEXTURE_STYLES.has(body.aura.textureStyle)
          ? body.aura.textureStyle
          : (profile.aura?.textureStyle || "glow-mesh"),
        auraIntensity: VALID_INTENSITIES.has(body.aura.auraIntensity)
          ? body.aura.auraIntensity
          : (profile.aura?.auraIntensity || "vibrant"),
        heroBadgeText: cleanPlainText(body.aura.heroBadgeText ?? profile.aura?.heroBadgeText ?? "", 60),
        showLiveStats: body.aura.showLiveStats !== false,
        showDirectory: body.aura.showDirectory !== false,
        showFiles: body.aura.showFiles !== false,
        showArenas: body.aura.showArenas !== false,
        showClubs: body.aura.showClubs !== false,
      };
    }

    if (Array.isArray(body.cabinet)) {
      updateSet.cabinet = body.cabinet
        .slice(0, 16)
        .map((c) => ({
          username: cleanPlainText(c?.username || "", 80),
          fullName: cleanPlainText(c?.fullName || c?.username || "", 90),
          roleTitle: cleanPlainText(c?.roleTitle || "", 80),
          portfolio: cleanPlainText(c?.portfolio || "", 120),
          bio: cleanPlainText(c?.bio || "", 320),
          contact: cleanPlainText(c?.contact || "", 120),
          verified: c?.verified !== false,
        }))
        .filter((c) => c.fullName && c.roleTitle);
    }

    if (Array.isArray(body.faculties)) {
      updateSet.faculties = body.faculties
        .slice(0, 18)
        .map((f) => ({
          name: cleanPlainText(f?.name || "", 120),
          deanOrRep: cleanPlainText(f?.deanOrRep || "", 90),
          highlight: cleanPlainText(f?.highlight || "", 220),
        }))
        .filter((f) => f.name);
    }

    if (Array.isArray(body.clubs)) {
      updateSet.clubs = body.clubs
        .slice(0, 24)
        .map((c) => ({
          name: cleanPlainText(c?.name || "", 100),
          category: cleanPlainText(c?.category || "Academic", 60),
          schedule: cleanPlainText(c?.schedule || "", 120),
          leadUsername: cleanPlainText(c?.leadUsername || "", 80),
        }))
        .filter((c) => c.name);
    }

    if (Array.isArray(body.traditions)) {
      updateSet.traditions = body.traditions
        .slice(0, 12)
        .map((t) => ({
          title: cleanPlainText(t?.title || "", 100),
          term: cleanPlainText(t?.term || "", 60),
          description: cleanPlainText(t?.description || "", 300),
        }))
        .filter((t) => t.title);
    }

    if (Array.isArray(body.highlights)) {
      updateSet.highlights = body.highlights
        .slice(0, 12)
        .map((h) => ({
          label: cleanPlainText(h?.label || "", 80),
          value: cleanPlainText(h?.value || "", 80),
          detail: cleanPlainText(h?.detail || "", 160),
        }))
        .filter((h) => h.label && h.value);
    }

    const updated = await InstitutionProfile.findByIdAndUpdate(
      profile._id,
      { $set: updateSet },
      { new: true },
    ).lean();

    return res.json({
      ok: true,
      profile: formatPublicProfile(updated, perms),
    });
  } catch (err) {
    console.error("[institutionsController] updateInstitutionAuraApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not save institution updates." });
  }
}

export async function uploadInstitutionMediaApi(req, res) {
  const uploadedFile = req.file;
  try {
    if (!isDbReady()) {
      if (uploadedFile?.path) await safeUnlink(uploadedFile.path);
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      if (uploadedFile?.path) await safeUnlink(uploadedFile.path);
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.canManage) {
      if (uploadedFile?.path) await safeUnlink(uploadedFile.path);
      return res.status(403).json({
        ok: false,
        error: "Only this institution's President or an MMUN Admin can upload campus media.",
      });
    }

    const slot = String(req.body?.slot || "gallery").toLowerCase();
    const caption = cleanPlainText(req.body?.caption || "", 180);
    const category = VALID_GALLERY_CATEGORIES.has(req.body?.category)
      ? req.body.category
      : "Campus";

    let finalUrl = "";
    if (uploadedFile) {
      const mime = String(uploadedFile.mimetype || "").toLowerCase();
      if (!["image/jpeg", "image/jpg", "image/png", "image/webp"].includes(mime)) {
        await safeUnlink(uploadedFile.path);
        return res.status(400).json({ ok: false, error: "Only JPG, PNG, or WebP images are allowed." });
      }
      if (Number(uploadedFile.size || 0) > 8 * 1024 * 1024) {
        await safeUnlink(uploadedFile.path);
        return res.status(413).json({ ok: false, error: "Image must be under 8 MB." });
      }

      if (isImageKitConfigured()) {
        const buffer = await fs.promises.readFile(uploadedFile.path);
        const safeName = `${profile.slug}-${slot}-${Date.now()}${path.extname(uploadedFile.originalname || ".jpg")}`;
        const result = await imagekit.upload({
          file: buffer,
          fileName: safeName,
          folder: `/institutions/${profile.slug}`,
        });
        await safeUnlink(uploadedFile.path);
        finalUrl = result.url;
      } else {
        // Safe local static fallback inside ./uploads/gallery
        finalUrl = `/uploads/gallery/${path.basename(uploadedFile.path)}`;
      }
    } else if (typeof req.body?.imageUrl === "string" && isSafeImageOrWebUrl(req.body.imageUrl)) {
      finalUrl = req.body.imageUrl.trim();
    } else {
      return res.status(400).json({ ok: false, error: "Provide an image file or a valid HTTPS image URL." });
    }

    let updated;
    if (slot === "crest") {
      updated = await InstitutionProfile.findByIdAndUpdate(
        profile._id,
        { $set: { crestUrl: finalUrl, updatedBy: perms.username, lastCustomizedAt: new Date() } },
        { new: true },
      ).lean();
    } else if (slot === "cover") {
      updated = await InstitutionProfile.findByIdAndUpdate(
        profile._id,
        { $set: { coverUrl: finalUrl, updatedBy: perms.username, lastCustomizedAt: new Date() } },
        { new: true },
      ).lean();
    } else {
      const existingGallery = Array.isArray(profile.gallery) ? profile.gallery : [];
      if (existingGallery.length >= 24) {
        return res.status(400).json({ ok: false, error: "Gallery limit of 24 photos reached. Remove one first." });
      }
      updated = await InstitutionProfile.findByIdAndUpdate(
        profile._id,
        {
          $push: {
            gallery: {
              url: finalUrl,
              caption: caption || `${profile.name} Campus View`,
              category,
              uploadedBy: perms.username,
              createdAt: new Date(),
            },
          },
          $set: { updatedBy: perms.username, lastCustomizedAt: new Date() },
        },
        { new: true },
      ).lean();
    }

    return res.json({
      ok: true,
      slot,
      url: finalUrl,
      profile: formatPublicProfile(updated, perms),
    });
  } catch (err) {
    if (uploadedFile?.path) await safeUnlink(uploadedFile.path);
    console.error("[institutionsController] uploadInstitutionMediaApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not upload campus image." });
  }
}

export async function deleteInstitutionMediaApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.canManage) {
      return res.status(403).json({ ok: false, error: "Forbidden." });
    }
    const mediaId = String(req.params.mediaId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(mediaId)) {
      return res.status(400).json({ ok: false, error: "Invalid gallery photo ID." });
    }
    const updated = await InstitutionProfile.findByIdAndUpdate(
      profile._id,
      {
        $pull: { gallery: { _id: new mongoose.Types.ObjectId(mediaId) } },
        $set: { updatedBy: perms.username, lastCustomizedAt: new Date() },
      },
      { new: true },
    ).lean();

    return res.json({ ok: true, profile: formatPublicProfile(updated, perms) });
  } catch (err) {
    console.error("[institutionsController] deleteInstitutionMediaApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not remove photo." });
  }
}

export async function publishProclamationApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.canManage) {
      return res.status(403).json({ ok: false, error: "President or Admin authority required." });
    }

    const message = cleanPlainText(req.body?.message || "", 1600);
    const notifyCampus = Boolean(req.body?.notifyCampus);
    if (message.length < 6) {
      return res.status(400).json({ ok: false, error: "Write a proclamation of at least 6 characters." });
    }

    const updated = await InstitutionProfile.findByIdAndUpdate(
      profile._id,
      {
        $set: {
          presidentMessage: message,
          presidentMessageAt: new Date(),
          updatedBy: perms.username,
          lastCustomizedAt: new Date(),
          ...( !profile.presidentUsername && perms.isPresident ? { presidentUsername: perms.username } : {} ),
        },
      },
      { new: true },
    ).lean();

    let notifiedStats = { created: 0, pushed: 0 };
    if (notifyCampus) {
      const instRegex = buildInstitutionRegexFilter(profile);
      const members = await userModel
        .find(instRegex ? { Institution: instRegex } : { Institution: profile.name })
        .sort({ lastSeen: -1 })
        .limit(400)
        .select("username")
        .lean();
      const recipients = members.map((m) => m.username).filter(Boolean);
      if (recipients.length) {
        notifiedStats = await dispatchNotic({
          recipients,
          group: "activity",
          channel: "nounces",
          catchyTag: `${profile.shortName || "CAMPUS"} PRESIDENCY:`,
          kindLabel: "Campus Proclamation",
          kindMod: "is-admin",
          actor: perms.username,
          actorAvatar: req.user?.profileLink || updated.crestUrl || DEFAULT_CREST_URL,
          headline: `issued an address for ${profile.name}`,
          body: message.slice(0, 180),
          targetType: "notics",
          targetId: profile.slug,
          targetUrl: `/institutions/${encodeURIComponent(profile.slug)}`,
          buttons: [{ action: "open", label: "Open Campus", style: "is-primary" }],
          pushTitle: `🏛️ ${profile.name} · Office of the President`,
          pushBody: message.slice(0, 140),
          allowSelf: true,
        }).catch(() => ({ created: 0, pushed: 0 }));
      }
    }

    return res.json({
      ok: true,
      profile: formatPublicProfile(updated, perms),
      notified: notifiedStats,
    });
  } catch (err) {
    console.error("[institutionsController] publishProclamationApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not publish proclamation." });
  }
}

export async function toggleInstitutionApplauseApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const username = String(req.user?.username || "").trim();
    if (!username) {
      return res.status(401).json({ ok: false, error: "Sign in required." });
    }

    const currentDoc = await InstitutionProfile.findById(profile._id).select("applaudedBy applauseCount").lean();
    const list = Array.isArray(currentDoc?.applaudedBy) ? currentDoc.applaudedBy : [];
    const already = list.includes(username);
    const nextList = already ? list.filter((u) => u !== username) : [...list, username];

    await InstitutionProfile.updateOne(
      { _id: profile._id },
      { $set: { applaudedBy: nextList, applauseCount: nextList.length } },
    );

    if (!already && profile.presidentUsername && profile.presidentUsername.toLowerCase() !== username.toLowerCase()) {
      dispatchNotic({
        recipients: [profile.presidentUsername],
        group: "social",
        channel: "notics",
        catchyTag: "CAMPUS:",
        kindLabel: "Campus Applause",
        actor: username,
        actorAvatar: req.user?.profileLink || profile.crestUrl || DEFAULT_CREST_URL,
        headline: `applauded ${profile.name}`,
        body: `@${username} sent applause to ${profile.name} (${nextList.length} total).`,
        targetType: "institution",
        targetId: profile.slug,
        targetUrl: `/institutions/${encodeURIComponent(profile.slug)}`,
        pushTitle: profile.name,
        pushBody: `@${username} applauded ${profile.name}!`,
        dedupeKey: `inst-applause:${profile.slug}:${username}`,
      }).catch(() => {});
    }

    return res.json({
      ok: true,
      hasApplauded: !already,
      applauseCount: nextList.length,
    });
  } catch (err) {
    console.error("[institutionsController] toggleInstitutionApplauseApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not update campus applause." });
  }
}

export async function claimPresidentSeatApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.sameSchool && !perms.isAdmin) {
      return res.status(403).json({
        ok: false,
        error: `Your MMUN account institution must match ${profile.name} to apply for Student President.`,
      });
    }

    const manifesto = cleanPlainText(req.body?.manifesto || "", 800);
    const roleClaim = cleanPlainText(req.body?.roleClaim || "Student Union President", 80) || "Student Union President";
    const contact = cleanPlainText(req.body?.contact || "", 140);
    const evidenceNote = cleanPlainText(req.body?.evidenceNote || "", 300);

    if (manifesto.length < 15) {
      return res.status(400).json({ ok: false, error: "Please include a brief manifesto (at least 15 characters)." });
    }

    const alreadyPending = (profile.presidentApplications || []).some(
      (a) => String(a.username || "").toLowerCase() === perms.username.toLowerCase() && a.status === "pending",
    );
    if (alreadyPending) {
      return res.status(409).json({ ok: false, error: "You already have a pending President verification request." });
    }

    await InstitutionProfile.updateOne(
      { _id: profile._id },
      {
        $push: {
          presidentApplications: {
            username: perms.username,
            roleClaim,
            manifesto,
            contact,
            evidenceNote,
            status: "pending",
            submittedAt: new Date(),
          },
        },
      },
    );

    userModel
      .find({ Role: /^(admin|founder)$/i }, { _id: 0, username: 1 })
      .limit(20)
      .lean()
      .then((admins) => {
        const recipients = [
          ...new Set(
            [profile.presidentUsername, ...admins.map((a) => a.username)].filter(Boolean),
          ),
        ];
        if (!recipients.length) return;
        dispatchNotic({
          recipients,
          group: "activity",
          channel: "notics",
          catchyTag: "GOVERNANCE:",
          kindLabel: "President Application",
          kindMod: "is-admin",
          actor: perms.username,
          actorAvatar: req.user?.profileLink || profile.crestUrl || DEFAULT_CREST_URL,
          headline: `applied for ${roleClaim} at ${profile.name}`,
          body: manifesto.slice(0, 180),
          targetType: "institution",
          targetId: profile.slug,
          targetUrl: `/institutions/${encodeURIComponent(profile.slug)}/office`,
          buttons: [{ action: "open", label: "Review", style: "is-primary" }],
          pushTitle: `🏛️ ${profile.name} Application`,
          pushBody: `@${perms.username} applied for ${roleClaim}. Tap to review.`,
          isHeadsUp: true,
          dedupeKey: `pres-apply:${profile.slug}:${perms.username}:${new Date().toISOString().slice(0, 10)}`,
        }).catch(() => {});
      })
      .catch(() => {});

    return res.json({
      ok: true,
      message: "Your President seat application has been submitted for review by MMUN Governance or the outgoing President.",
    });
  } catch (err) {
    console.error("[institutionsController] claimPresidentSeatApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not submit President application." });
  }
}

export async function appointPresidentApi(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline." });
    }
    const profile = await resolveOrBootstrapProfile(req.params.slug);
    if (!profile || !profile._id) {
      return res.status(404).json({ ok: false, error: "Institution not found." });
    }
    const perms = resolveInstitutionPermissions(req.user, profile);
    if (!perms.canManage) {
      return res.status(403).json({
        ok: false,
        error: "Only the current President or an MMUN Admin can appoint or review presidency seats.",
      });
    }

    const targetUsername = cleanPlainText(req.body?.username || "", 80);
    const action = String(req.body?.action || "appoint").toLowerCase(); // appoint | reject
    const applicationId = cleanPlainText(req.body?.applicationId || "", 40);

    if (!targetUsername) {
      return res.status(400).json({ ok: false, error: "Target username is required." });
    }

    if (action === "reject" && mongoose.Types.ObjectId.isValid(applicationId)) {
      await InstitutionProfile.updateOne(
        { _id: profile._id, "presidentApplications._id": new mongoose.Types.ObjectId(applicationId) },
        {
          $set: {
            "presidentApplications.$.status": "rejected",
            "presidentApplications.$.reviewedBy": perms.username,
            "presidentApplications.$.reviewedAt": new Date(),
          },
        },
      );
      dispatchNotic({
        recipients: [targetUsername],
        group: "activity",
        channel: "notics",
        catchyTag: "GOVERNANCE:",
        kindLabel: "Application Update",
        actor: perms.username,
        actorAvatar: req.user?.profileLink || profile.crestUrl || DEFAULT_CREST_URL,
        headline: `reviewed your ${profile.name} President application`,
        body: `Your application for the ${profile.name} seat was not approved at this time.`,
        targetType: "institution",
        targetId: profile.slug,
        targetUrl: `/institutions/${encodeURIComponent(profile.slug)}`,
        pushTitle: `${profile.name} Update`,
        pushBody: `Your President seat application was not approved at this time.`,
        dedupeKey: `pres-reject:${applicationId}`,
      }).catch(() => {});
      const refreshed = await InstitutionProfile.findById(profile._id).lean();
      return res.json({ ok: true, profile: formatPublicProfile(refreshed, perms) });
    }

    const targetUser = await userModel
      .findOne({ username: new RegExp(`^${escapeRegex(targetUsername)}$`, "i") })
      .select("username Role Institution")
      .lean();
    if (!targetUser) {
      return res.status(404).json({ ok: false, error: `User @${targetUsername} was not found.` });
    }

    const updateOps = {
      $set: {
        presidentUsername: targetUser.username,
        verified: true,
        updatedBy: perms.username,
        lastCustomizedAt: new Date(),
      },
    };

    const updated = await InstitutionProfile.findByIdAndUpdate(profile._id, updateOps, { new: true }).lean();

    if (mongoose.Types.ObjectId.isValid(applicationId)) {
      await InstitutionProfile.updateOne(
        { _id: profile._id, "presidentApplications._id": new mongoose.Types.ObjectId(applicationId) },
        {
          $set: {
            "presidentApplications.$.status": "approved",
            "presidentApplications.$.reviewedBy": perms.username,
            "presidentApplications.$.reviewedAt": new Date(),
          },
        },
      );
    }

    // Elevate target user's Role to President unless they are already Admin/Founder
    const curRole = String(targetUser.Role || "Student").toLowerCase();
    if (curRole !== "admin" && curRole !== "founder") {
      await userModel.updateOne({ _id: targetUser._id }, { $set: { Role: "President" } }).catch(() => {});
    }

    // Send direct welcome Notic + Push notification with direct Office link
    sendAdminDirectNotification({
      username: targetUser.username,
      title: `🏛️ Appointed ${profile.name} President`,
      message: `You now manage the ${profile.name} institutional page and Aura studio on MMUN. Open your President's Office to customize theme, gallery, cabinet & campus notices.`,
      redirectUrl: `/institutions/${encodeURIComponent(profile.slug)}/office`,
      adminUsername: perms.username,
    }).catch(() => {});

    const refreshed = await InstitutionProfile.findById(profile._id).lean();
    return res.json({
      ok: true,
      appointed: targetUser.username,
      profile: formatPublicProfile(refreshed || updated, perms),
    });
  } catch (err) {
    console.error("[institutionsController] appointPresidentApi error:", err);
    return res.status(500).json({ ok: false, error: "Could not complete presidential appointment." });
  }
}
