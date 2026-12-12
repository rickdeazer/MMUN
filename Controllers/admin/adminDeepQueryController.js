import {
  userModel,
  Messages,
  interests,
  comments,
  followers,
  Posts,
  postComments,
  Group,
  groupMessages,
  CallHistory,
  Announcement,
  AnnouncementComment,
  Notic,
  Arena,
  Timetable,
  feedback,
  Application,
  JobListing,
  MabsListing,
  TmtPost,
  UserStatus,
  StudyFile,
  StudyFileComment,
} from "../../models/models.js";
import { escapeRegex } from "../files/fileHelpers.js";
import { buildDateRangeKeys, clampInt, getGateTimezone, isDbReady } from "./adminController.js";

const MAX_COHORT_USERNAMES = 2500;

function cleanFilterString(raw, max = 100) {
  if (typeof raw !== "string") return "";
  return raw.replace(/\s+/g, " ").trim().slice(0, max);
}

function cleanDistinct(values, limit = 160) {
  const seen = new Map();
  for (const raw of values || []) {
    if (typeof raw !== "string") continue;
    const trimmed = raw.replace(/\s+/g, " ").trim();
    if (!trimmed || trimmed.toLowerCase() === "null" || trimmed.toLowerCase() === "undefined") {
      continue;
    }
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) seen.set(key, trimmed);
  }
  return Array.from(seen.values())
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }))
    .slice(0, limit);
}

function bucketFromUsers(users, field, fallback = "Not set", limit = 10) {
  const counts = new Map();
  for (const u of users) {
    const raw = u?.[field];
    const label =
      typeof raw === "string" && raw.trim() && raw.trim().toLowerCase() !== "null"
        ? raw.trim()
        : fallback;
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([label, count]) => ({ label, count }));
}

async function aggregateScopedDaily(model, match, dateField, cutoff, timeZone) {
  const rows = await model.aggregate([
    { $match: match },
    { $addFields: { _d: { $ifNull: [`$${dateField}`, { $toDate: "$_id" }] } } },
    { $match: { _d: { $gte: cutoff } } },
    {
      $group: {
        _id: { $dateToString: { format: "%Y-%m-%d", date: "$_d", timezone: timeZone } },
        count: { $sum: 1 },
      },
    },
  ]);
  return new Map(rows.map((r) => [r._id, r.count]));
}

async function countByOwner(model, field, match, limit = 200) {
  const rows = await model.aggregate([
    { $match: match },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: limit },
  ]);
  return new Map(rows.map((r) => [String(r._id || ""), Number(r.count || 0)]));
}

function withDateWindow(baseMatch, dateField, sinceDate) {
  if (!sinceDate) return baseMatch;
  return {
    $and: [
      baseMatch,
      {
        $or: [
          { [dateField]: { $gte: sinceDate } },
          { createdAt: { $gte: sinceDate } },
        ],
      },
    ],
  };
}

export async function getDeepQueryOptions(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }
    const [institutions, courses, years, roles, genders] = await Promise.all([
      userModel.distinct("Institution"),
      userModel.distinct("course"),
      userModel.distinct("year"),
      userModel.distinct("Role"),
      userModel.distinct("gender"),
    ]);
    return res.json({
      ok: true,
      options: {
        institutions: cleanDistinct(institutions, 150),
        courses: cleanDistinct(courses, 200),
        years: cleanDistinct(years, 40),
        roles: cleanDistinct(roles, 20),
        genders: cleanDistinct(genders, 20),
      },
    });
  } catch (err) {
    console.error("Deep query options error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to load query filter options." });
  }
}

export async function runAdminDeepQuery(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database is connecting." });
    }

    const institution = cleanFilterString(req.query?.institution, 120);
    const course = cleanFilterString(req.query?.course, 120);
    const year = cleanFilterString(req.query?.year, 40);
    const role = cleanFilterString(req.query?.role, 40);
    const gender = cleanFilterString(req.query?.gender, 40);
    const username = cleanFilterString(req.query?.username, 64);
    const exactUser = req.query?.exactUser === "1";
    const rawDays = typeof req.query?.days === "string" ? req.query.days.trim() : "all";
    const windowDays = rawDays === "all" ? null : clampInt(rawDays, 30, 7, 365);
    const page = clampInt(req.query?.page, 1, 1, 200);
    const pageSize = 30;

    const userFilter = {};
    if (institution) userFilter.Institution = new RegExp(escapeRegex(institution), "i");
    if (course) userFilter.course = new RegExp(escapeRegex(course), "i");
    if (year) userFilter.year = new RegExp(`^${escapeRegex(year)}$`, "i");
    if (role && role !== "all") userFilter.Role = new RegExp(`^${escapeRegex(role)}$`, "i");
    if (gender && gender !== "all") userFilter.gender = new RegExp(`^${escapeRegex(gender)}$`, "i");
    if (username) {
      userFilter.username = exactUser
        ? new RegExp(`^${escapeRegex(username)}$`, "i")
        : new RegExp(escapeRegex(username), "i");
    }

    const hasFilters = Boolean(institution || course || year || (role && role !== "all") || (gender && gender !== "all") || username);
    const timeZone = getGateTimezone();
    const chartDays = windowDays ? Math.min(windowDays, 90) : 30;
    const chartCutoff = new Date(Date.now() - (chartDays + 1) * 24 * 60 * 60 * 1000);
    const sinceDate = windowDays ? new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000) : null;
    const weekCutoff = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const [totalPlatformUsers, matchedUserCount, sampleUsers] = await Promise.all([
      userModel.countDocuments({}),
      userModel.countDocuments(userFilter),
      userModel
        .find(userFilter)
        .sort({ lastSeen: -1, lastLogin: -1, createdAt: -1 })
        .limit(MAX_COHORT_USERNAMES)
        .select(
          "username email Role Institution course year gender relationship emailVerified fcmToken webFcmTokens lastSeen lastLogin createdAt",
        )
        .lean(),
    ]);

    const usernames = sampleUsers
      .map((u) => (typeof u.username === "string" ? u.username.trim() : ""))
      .filter(Boolean);
    const truncated = matchedUserCount > MAX_COHORT_USERNAMES;

    let active7d = 0;
    let verifiedEmails = 0;
    let androidCount = 0;
    let webCount = 0;
    let bothPush = 0;
    let noPush = 0;

    for (const u of sampleUsers) {
      const lastAct = u.lastSeen || u.lastLogin;
      if (lastAct && new Date(lastAct) >= weekCutoff) active7d += 1;
      if (u.emailVerified) verifiedEmails += 1;
      const hasA = typeof u.fcmToken === "string" && u.fcmToken.trim().length > 0;
      const hasW = Array.isArray(u.webFcmTokens) && u.webFcmTokens.length > 0;
      if (hasA && hasW) bothPush += 1;
      if (hasA) androidCount += 1;
      if (hasW) webCount += 1;
      if (!hasA && !hasW) noPush += 1;
    }

    const totalPages = Math.max(1, Math.ceil(sampleUsers.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedUsers = sampleUsers.slice((safePage - 1) * pageSize, safePage * pageSize).map((u) => ({
      id: String(u._id),
      username: u.username || "",
      email: u.email || "",
      role: u.Role || "Student",
      institution: u.Institution || "—",
      course: u.course || "—",
      year: u.year || "—",
      gender: u.gender || "—",
      hasAndroid: typeof u.fcmToken === "string" && u.fcmToken.trim().length > 0,
      webTokenCount: Array.isArray(u.webFcmTokens) ? u.webFcmTokens.length : 0,
      lastSeen: u.lastSeen || null,
      lastLogin: u.lastLogin || null,
      createdAt: u.createdAt || null,
    }));

    const singleUser =
      matchedUserCount === 1 && sampleUsers[0]
        ? {
            id: String(sampleUsers[0]._id),
            username: sampleUsers[0].username || "",
            email: sampleUsers[0].email || "",
            role: sampleUsers[0].Role || "Student",
            institution: sampleUsers[0].Institution || "Not set",
            course: sampleUsers[0].course || "Not set",
            year: sampleUsers[0].year || "Not set",
            gender: sampleUsers[0].gender || "Not set",
            relationship: sampleUsers[0].relationship || "Not set",
            emailVerified: Boolean(sampleUsers[0].emailVerified),
            hasAndroid: typeof sampleUsers[0].fcmToken === "string" && sampleUsers[0].fcmToken.trim().length > 0,
            webTokenCount: Array.isArray(sampleUsers[0].webFcmTokens) ? sampleUsers[0].webFcmTokens.length : 0,
            lastSeen: sampleUsers[0].lastSeen || null,
            lastLogin: sampleUsers[0].lastLogin || null,
            createdAt: sampleUsers[0].createdAt || null,
          }
        : null;

    if (usernames.length === 0) {
      return res.json({
        ok: true,
        timeZone,
        hasFilters,
        windowDays,
        chartDays,
        truncated: false,
        filters: { institution, course, year, role, gender, username },
        summary: {
          matchedUsers: 0,
          sampledUsers: 0,
          totalPlatformUsers,
          shareOfUsersPct: 0,
          active7d: 0,
          verifiedEmails: 0,
          androidCount: 0,
          webCount: 0,
          noPush: 0,
          totalActivityRecords: 0,
          fileDownloads: 0,
          fileThanks: 0,
        },
        singleUser: null,
        spread: [],
        demographics: {
          byRole: [],
          byGender: [],
          byYear: [],
          byCourse: [],
          byInstitution: [],
          pushCoverage: [],
        },
        timeline: buildDateRangeKeys(chartDays, timeZone)
          .reverse()
          .map(({ date, label }) => ({ date, label, posts: 0, files: 0, dms: 0, groupMsgs: 0, interests: 0 })),
        topContributors: [],
        recentActivity: [],
        usersPage: { page: 1, totalPages: 1, total: 0, rows: [] },
      });
    }

    const inUsers = { $in: usernames };
    const userIds = sampleUsers.map((u) => u._id).filter(Boolean);
    const postsMatch = withDateWindow({ fromName: inUsers }, "date", sinceDate);
    const filesMatch = withDateWindow({ owner: inUsers }, "createdAt", sinceDate);
    const dmSentMatch = withDateWindow({ from: inUsers }, "createdAt", sinceDate);
    const dmRecvMatch = withDateWindow({ to: inUsers }, "createdAt", sinceDate);
    const groupMsgMatch = withDateWindow({ username: inUsers }, "createdAt", sinceDate);
    const intSentMatch = withDateWindow({ from: inUsers }, "createdAt", sinceDate);
    const intRecvMatch = withDateWindow({ to: inUsers }, "createdAt", sinceDate);
    const intAcceptedMatch = withDateWindow(
      { $or: [{ from: inUsers }, { to: inUsers }], status: /accept|match|approv/i },
      "createdAt",
      sinceDate,
    );
    const followersMatch = { to: inUsers };
    const followingMatch = { from: inUsers };
    const announcementsMatch = withDateWindow({ authorUsername: inUsers }, "createdAt", sinceDate);
    const arenasMatch = withDateWindow({ host: inUsers }, "createdAt", sinceDate);
    const timetablesMatch = withDateWindow({ authorUsername: inUsers }, "postedDate", sinceDate);
    const jobsMatch = withDateWindow({ owner: inUsers }, "createdAt", sinceDate);
    const mabsMatch = withDateWindow({ seller: inUsers }, "createdAt", sinceDate);
    const tmtMatch = withDateWindow({ owner: inUsers }, "createdAt", sinceDate);
    const callsMatch = withDateWindow({ $or: [{ caller: inUsers }, { receiver: inUsers }] }, "startTime", sinceDate);
    const noticsMatch = withDateWindow({ recipientUsername: inUsers }, "createdAt", sinceDate);
    const fbMatch = withDateWindow({ username: inUsers }, "createdAt", sinceDate);
    const appMatch = withDateWindow({ username: inUsers }, "createdAt", sinceDate);
    const statusMatch = { username: inUsers };
    const groupsMatch = { members: { $in: userIds } };
    const profCommentsMatch = { from: inUsers };
    const postCommentsMatch = withDateWindow({ from: inUsers }, "time", sinceDate);
    const fileCommentsMatch = withDateWindow({ author: inUsers }, "createdAt", sinceDate);
    const annCommentsMatch = withDateWindow({ authorUsername: inUsers }, "createdAt", sinceDate);

    const [
      postsCount,
      postsTotal,
      filesAgg,
      filesTotal,
      dmSentCount,
      dmRecvCount,
      dmTotal,
      groupMsgCount,
      groupMsgTotal,
      intSentCount,
      intRecvCount,
      intAcceptedCount,
      intTotal,
      followersCount,
      followingCount,
      announcementsCount,
      announcementsTotal,
      arenasCount,
      arenasTotal,
      timetablesCount,
      jobsCount,
      mabsCount,
      tmtCount,
      callsCount,
      noticsCount,
      fbCount,
      appCount,
      statusCount,
      groupsCount,
      profCommentsCount,
      postCommentsCount,
      fileCommentsCount,
      annCommentsCount,
      postDaily,
      fileDaily,
      dmDaily,
      gmDaily,
      intDaily,
      postByUser,
      fileByUser,
      dmByUser,
      gmByUser,
      intByUser,
      recentPosts,
      recentFiles,
      recentInterests,
      recentFeedback,
    ] = await Promise.all([
      Posts.countDocuments(postsMatch),
      Posts.countDocuments({}),
      StudyFile.aggregate([
        { $match: filesMatch },
        {
          $group: {
            _id: null,
            count: { $sum: 1 },
            downloads: { $sum: { $ifNull: ["$downloadsCount", 0] } },
            thanks: { $sum: { $ifNull: ["$likesCount", 0] } },
          },
        },
      ]),
      StudyFile.countDocuments({}),
      Messages.countDocuments(dmSentMatch),
      Messages.countDocuments(dmRecvMatch),
      Messages.countDocuments({}),
      groupMessages.countDocuments(groupMsgMatch),
      groupMessages.countDocuments({}),
      interests.countDocuments(intSentMatch),
      interests.countDocuments(intRecvMatch),
      interests.countDocuments(intAcceptedMatch),
      interests.countDocuments({}),
      followers.countDocuments(followersMatch),
      followers.countDocuments(followingMatch),
      Announcement.countDocuments(announcementsMatch),
      Announcement.countDocuments({}),
      Arena.countDocuments(arenasMatch),
      Arena.countDocuments({}),
      Timetable.countDocuments(timetablesMatch),
      JobListing.countDocuments(jobsMatch),
      MabsListing.countDocuments(mabsMatch),
      TmtPost.countDocuments(tmtMatch),
      CallHistory.countDocuments(callsMatch),
      Notic.countDocuments(noticsMatch),
      feedback.countDocuments(fbMatch),
      Application.countDocuments(appMatch),
      UserStatus.countDocuments(statusMatch),
      Group.countDocuments(groupsMatch),
      comments.countDocuments(profCommentsMatch),
      postComments.countDocuments(postCommentsMatch),
      StudyFileComment.countDocuments(fileCommentsMatch),
      AnnouncementComment.countDocuments(annCommentsMatch),
      aggregateScopedDaily(Posts, { fromName: inUsers }, "date", chartCutoff, timeZone),
      aggregateScopedDaily(StudyFile, { owner: inUsers }, "createdAt", chartCutoff, timeZone),
      aggregateScopedDaily(Messages, { from: inUsers }, "createdAt", chartCutoff, timeZone),
      aggregateScopedDaily(groupMessages, { username: inUsers }, "createdAt", chartCutoff, timeZone),
      aggregateScopedDaily(interests, { from: inUsers }, "createdAt", chartCutoff, timeZone),
      countByOwner(Posts, "fromName", postsMatch),
      countByOwner(StudyFile, "owner", filesMatch),
      countByOwner(Messages, "from", dmSentMatch),
      countByOwner(groupMessages, "username", groupMsgMatch),
      countByOwner(interests, "from", intSentMatch),
      Posts.find(postsMatch).sort({ date: -1, _id: -1 }).limit(8).select("fromName description likes date").lean(),
      StudyFile.find(filesMatch).sort({ createdAt: -1 }).limit(8).select("owner title course downloadsCount createdAt").lean(),
      interests.find(intSentMatch).sort({ createdAt: -1, _id: -1 }).limit(8).select("from to status createdAt").lean(),
      feedback.find(fbMatch).sort({ createdAt: -1, _id: -1 }).limit(8).select("username page vote ownOopinion createdAt").lean(),
    ]);

    const fileStats = filesAgg[0] || { count: 0, downloads: 0, thanks: 0 };
    const totalComments = profCommentsCount + postCommentsCount + fileCommentsCount + annCommentsCount;
    const pct = (part, whole) => (whole > 0 ? Number(((part / whole) * 100).toFixed(1)) : 0);

    const spread = [
      { key: "Posts", label: "Feed Posts", count: postsCount, platformTotal: postsTotal, sharePct: pct(postsCount, postsTotal), note: "Published by selection" },
      { key: "StudyFile", label: "Study Files", count: fileStats.count, platformTotal: filesTotal, sharePct: pct(fileStats.count, filesTotal), note: `${fileStats.downloads.toLocaleString("en-US")} downloads · ${fileStats.thanks.toLocaleString("en-US")} thanks` },
      { key: "Messages", label: "Direct Messages (Sent)", count: dmSentCount, platformTotal: dmTotal, sharePct: pct(dmSentCount, dmTotal), note: `${dmRecvCount.toLocaleString("en-US")} received` },
      { key: "groupMessages", label: "Group Messages", count: groupMsgCount, platformTotal: groupMsgTotal, sharePct: pct(groupMsgCount, groupMsgTotal), note: `Member in ${groupsCount.toLocaleString("en-US")} group(s)` },
      { key: "Interests", label: "Interests Sent", count: intSentCount, platformTotal: intTotal, sharePct: pct(intSentCount, intTotal), note: `${intRecvCount.toLocaleString("en-US")} received · ${intAcceptedCount.toLocaleString("en-US")} accepted` },
      { key: "Comments", label: "Comments (All Types)", count: totalComments, platformTotal: null, sharePct: null, note: `${postCommentsCount} post · ${fileCommentsCount} file · ${annCommentsCount} notice · ${profCommentsCount} profile` },
      { key: "Followers", label: "Followers / Following", count: followersCount, platformTotal: null, sharePct: null, note: `${followingCount.toLocaleString("en-US")} following` },
      { key: "Announcement", label: "Announcements", count: announcementsCount, platformTotal: announcementsTotal, sharePct: pct(announcementsCount, announcementsTotal), note: "Authored notices" },
      { key: "Arena", label: "Arenas Hosted", count: arenasCount, platformTotal: arenasTotal, sharePct: pct(arenasCount, arenasTotal), note: "Campus events" },
      { key: "Timetable", label: "Timetables", count: timetablesCount, platformTotal: null, sharePct: null, note: "Shared schedules" },
      { key: "JobListing", label: "Job Listings", count: jobsCount, platformTotal: null, sharePct: null, note: "Posted opportunities" },
      { key: "MabsListing", label: "MABS Marketplace", count: mabsCount, platformTotal: null, sharePct: null, note: "Listings created" },
      { key: "TmtPost", label: "TMT Posts", count: tmtCount, platformTotal: null, sharePct: null, note: "Hangouts & trips" },
      { key: "CallHistory", label: "Calls (In / Out)", count: callsCount, platformTotal: null, sharePct: null, note: "Voice & video calls" },
      { key: "notics", label: "Notifications Received", count: noticsCount, platformTotal: null, sharePct: null, note: "In-app Notics inbox" },
      { key: "feedback", label: "Feedback Entries", count: fbCount, platformTotal: null, sharePct: null, note: "HELP & page feedback" },
      { key: "Application", label: "Team Applications", count: appCount, platformTotal: null, sharePct: null, note: "Role applications" },
      { key: "UserStatus", label: "Active Statuses (24h)", count: statusCount, platformTotal: null, sharePct: null, note: "Live stories" },
    ];

    const totalActivityRecords =
      postsCount +
      fileStats.count +
      dmSentCount +
      groupMsgCount +
      intSentCount +
      totalComments +
      announcementsCount +
      arenasCount +
      timetablesCount +
      jobsCount +
      mabsCount +
      tmtCount +
      callsCount +
      fbCount;

    const timeline = buildDateRangeKeys(chartDays, timeZone)
      .reverse()
      .map(({ date, label }) => ({
        date,
        label,
        posts: postDaily.get(date) || 0,
        files: fileDaily.get(date) || 0,
        dms: dmDaily.get(date) || 0,
        groupMsgs: gmDaily.get(date) || 0,
        interests: intDaily.get(date) || 0,
      }));

    // Rank top contributors inside this cohort
    const contributorScores = new Map();
    const bump = (u, field, val) => {
      if (!u || !val) return;
      if (!contributorScores.has(u)) {
        contributorScores.set(u, { username: u, posts: 0, files: 0, dms: 0, groupMsgs: 0, interests: 0, total: 0 });
      }
      const entry = contributorScores.get(u);
      entry[field] += val;
      entry.total += val;
    };
    for (const [u, c] of postByUser) bump(u, "posts", c);
    for (const [u, c] of fileByUser) bump(u, "files", c);
    for (const [u, c] of dmByUser) bump(u, "dms", c);
    for (const [u, c] of gmByUser) bump(u, "groupMsgs", c);
    for (const [u, c] of intByUser) bump(u, "interests", c);

    const userMetaMap = new Map(sampleUsers.map((u) => [u.username, u]));
    const topContributors = Array.from(contributorScores.values())
      .sort((a, b) => b.total - a.total || a.username.localeCompare(b.username))
      .slice(0, 12)
      .map((row) => {
        const meta = userMetaMap.get(row.username);
        return {
          ...row,
          course: meta?.course || "—",
          year: meta?.year || "—",
        };
      });

    const recentActivity = [
      ...recentPosts.map((p) => ({
        type: "Post",
        actor: p.fromName || "—",
        summary: String(p.description || "[Media post]").replace(/\s+/g, " ").trim().slice(0, 110),
        meta: `${Number(p.likes || 0)} likes`,
        at: p.date || p._id?.getTimestamp?.() || null,
      })),
      ...recentFiles.map((f) => ({
        type: "Study File",
        actor: f.owner || "—",
        summary: String(f.title || "Untitled").slice(0, 110),
        meta: `${f.course || "General"} · ${Number(f.downloadsCount || 0)} dl`,
        at: f.createdAt || null,
      })),
      ...recentInterests.map((i) => ({
        type: "Interest",
        actor: i.from || "—",
        summary: `Sent interest to @${i.to || "—"}`,
        meta: i.status || "pending",
        at: i.createdAt || i._id?.getTimestamp?.() || null,
      })),
      ...recentFeedback.map((f) => ({
        type: "Feedback",
        actor: f.username || "—",
        summary:
          f.ownOopinion && String(f.ownOopinion).toLowerCase() !== "null"
            ? String(f.ownOopinion).slice(0, 110)
            : `Vote: ${f.vote || "improve"}`,
        meta: f.page || "/help",
        at: f.createdAt || f._id?.getTimestamp?.() || null,
      })),
    ]
      .sort((a, b) => new Date(b.at || 0).getTime() - new Date(a.at || 0).getTime())
      .slice(0, 20);

    const pushCoverage = [
      { label: "Android + Web", count: bothPush },
      { label: "Android only", count: Math.max(0, androidCount - bothPush) },
      { label: "Web only", count: Math.max(0, webCount - bothPush) },
      { label: "No push token", count: noPush },
    ].filter((x) => x.count > 0);

    return res.json({
      ok: true,
      timeZone,
      hasFilters,
      windowDays,
      chartDays,
      truncated,
      filters: { institution, course, year, role, gender, username },
      summary: {
        matchedUsers: matchedUserCount,
        sampledUsers: sampleUsers.length,
        totalPlatformUsers,
        shareOfUsersPct: pct(matchedUserCount, totalPlatformUsers),
        active7d,
        verifiedEmails,
        androidCount,
        webCount,
        noPush,
        totalActivityRecords,
        fileDownloads: fileStats.downloads,
        fileThanks: fileStats.thanks,
      },
      singleUser,
      spread,
      demographics: {
        byRole: bucketFromUsers(sampleUsers, "Role", "Student", 8),
        byGender: bucketFromUsers(sampleUsers, "gender", "Not set", 8),
        byYear: bucketFromUsers(sampleUsers, "year", "Not set", 10),
        byCourse: bucketFromUsers(sampleUsers, "course", "Not set", 10),
        byInstitution: bucketFromUsers(sampleUsers, "Institution", "Not set", 10),
        pushCoverage,
      },
      timeline,
      topContributors,
      recentActivity,
      usersPage: {
        page: safePage,
        totalPages,
        total: sampleUsers.length,
        rows: pagedUsers,
      },
    });
  } catch (err) {
    console.error("Admin deep query error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to execute deep query." });
  }
}
