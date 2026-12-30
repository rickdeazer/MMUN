import mongoose from "mongoose";
import { userModel, Messages, interests, followers, comments } from "../models/models.js";
import jwt from "jsonwebtoken";
import {
  getUnlockedContactsForUser,
  hasDirectMessageAccess,
} from "../Controllers/coinsController.js";
import { serializeWeightedLikeState } from "../utils/weightedLikeHelper.js";
import {
  isConversationRowOwnedByUser,
  maskConversationLastMessage,
  serializeMessageForParticipant,
} from "../Controllers/chats/chatMediaUtils.js";

const findContacts = async (req) => {
  try {
    const username = req.user.username;

    const interestsList = await interests
      .find({
        status: "interested",
        $or: [{ from: username }, { to: username }],
      })
      .limit(500)
      .lean();

    const contactNames = interestsList.map((item) =>
      item.from === username ? item.to : item.from
    );

    const contacts = await userModel
      .find(
        { username: { $in: contactNames } },
        { _id: 0, username: 1, profileLink: 1, slogan: 1 }
      )
      .lean();

    return { contacts };
  } catch (error) {
    console.error("Error in findContacts:", error);
  }
};

const issueData = async (req, res) => {
  try {
    const me = req.user.username;

    // 1️⃣ Get all contacts from accepted interests + unlocked/prior DM threads
    const [interestsList, unlockedNames] = await Promise.all([
      interests
        .find({
          status: "interested",
          $or: [{ from: me }, { to: me }],
        })
        .limit(500)
        .lean(),
      getUnlockedContactsForUser(me).catch(() => []),
    ]);

    const contactNameSet = new Set();
    interestsList.forEach((item) => {
      const other = item.from === me ? item.to : item.from;
      if (other && other !== me) contactNameSet.add(other);
    });
    unlockedNames.forEach((other) => {
      if (other && other !== me) contactNameSet.add(other);
    });
    const contactNames = Array.from(contactNameSet);

    if (contactNames.length === 0) {
      return res.json([]);
    }

    // 2️⃣ Aggregate messages strictly involving `me` (never between two other contacts)
    const conversations = await Messages.aggregate([
      {
        $match: {
          $or: [
            { from: me, to: { $in: contactNames } },
            { from: { $in: contactNames }, to: me },
          ],
        },
      },
      {
        $addFields: {
          contact: { $cond: [{ $eq: ["$from", me] }, "$to", "$from"] },
          createdAt: { $ifNull: ["$createdAt", { $toDate: "$_id" }] } // fallback timestamp
        }
      },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$contact",
          lastMessage: { $first: "$text" },
          lastMessageId: { $first: "$_id" },
          lastMessageType: { $first: "$type" },
          lastMessageViewOnce: { $first: "$viewOnce" },
          lastMessageViewOnceOpened: { $first: "$viewOnceOpened" },
          read: { $first: "$read" },
          from: { $first: "$from" },
          lastMessageFrom: { $first: "$from" },
          lastMessageAt: { $first: "$createdAt" },
          unreadCount: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$to", me] }, { $eq: ["$read", false] }] },
                1,
                0
              ]
            }
          }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "_id",
          foreignField: "username",
          as: "user"
        }
      },
      { $unwind: "$user" },
      {
        $project: {
          _id: 0,
          username: "$_id",
          profileLink: "$user.profileLink",
          slogan: "$user.slogan",
          lastMessage: 1,
          lastMessageId: { $toString: "$lastMessageId" },
          lastMessageType: 1,
          lastMessageViewOnce: 1,
          lastMessageViewOnceOpened: 1,
          lastMessageFrom: 1,
          lastMessageAt: 1,
          unreadCount: 1,
          read: 1,
          from: 1
        }
      },
      { $sort: { lastMessageAt: -1 } }
    ]);

    const safeConversations = conversations
      .filter((row) => isConversationRowOwnedByUser(row, me))
      .map((row) => maskConversationLastMessage(row));

    res.json(safeConversations);
  } catch (err) {
    console.error(err);
    res.status(500).json({ status: "failed", error: "Something went wrong" });
  }
};


const giveMainUser = async (req, res, next) => {
      return res.status(200).json({ userDetails: user });
};

const areUsersInterested = async (userA, userB) => {
  const a = String(userA || "").trim();
  const b = String(userB || "").trim();
  if (!a || !b || a.toLowerCase() === b.toLowerCase()) return false;
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const rxA = new RegExp(`^${esc(a)}$`, "i");
  const rxB = new RegExp(`^${esc(b)}$`, "i");
  const match = await interests
    .findOne({
      status: "interested",
      $or: [
        { from: rxA, to: rxB },
        { from: rxB, to: rxA },
      ],
    })
    .lean();
  return Boolean(match);
};

const obtainHistory = async (req, res) => {
  try {
    const me = String(req.user?.username || "").trim();
    const other = String(req.body?.name2 || "").trim();
    if (!me || !other) {
      return res.status(400).json({ error: "Missing chat participant", msgReceivedH: [], msgSentH: [], messages: [], hasMore: false, oldestId: "" });
    }
    const allowed = await hasDirectMessageAccess(me, other);
    if (!allowed) {
      return res.status(403).json({
        error: "Unlock this chat with coins or wait for interest acceptance.",
        code: "DM_LOCKED",
        msgReceivedH: [],
        msgSentH: [],
        messages: [],
        hasMore: false,
        oldestId: "",
      });
    }

    const rawLimit = Number.parseInt(req.body?.limit, 10);
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, rawLimit)) : 30;
    const beforeIdRaw = String(req.body?.beforeId || "").trim();
    const afterIdRaw = String(req.body?.afterId || "").trim();
    const beforeRaw = String(req.body?.before || "").trim();

    const pairFilter = {
      $or: [
        { from: other, to: me },
        { from: me, to: other },
      ],
    };

    const queryFilter = { ...pairFilter };
    let isDeltaAfter = false;
    if (afterIdRaw && mongoose.isValidObjectId(afterIdRaw)) {
      isDeltaAfter = true;
      const afterObjId = new mongoose.Types.ObjectId(afterIdRaw);
      const anchor = await Messages.findById(afterObjId).select("createdAt").lean();
      if (anchor?.createdAt) {
        queryFilter.$and = [
          pairFilter,
          {
            $or: [
              { createdAt: { $gt: anchor.createdAt } },
              { createdAt: anchor.createdAt, _id: { $gt: afterObjId } },
            ],
          },
        ];
        delete queryFilter.$or;
      } else {
        queryFilter._id = { $gt: afterObjId };
      }
    } else if (beforeIdRaw && mongoose.isValidObjectId(beforeIdRaw)) {
      const beforeObjId = new mongoose.Types.ObjectId(beforeIdRaw);
      const anchor = await Messages.findById(beforeObjId).select("createdAt").lean();
      if (anchor?.createdAt) {
        queryFilter.$and = [
          pairFilter,
          {
            $or: [
              { createdAt: { $lt: anchor.createdAt } },
              { createdAt: anchor.createdAt, _id: { $lt: beforeObjId } },
            ],
          },
        ];
        delete queryFilter.$or;
      } else {
        queryFilter._id = { $lt: beforeObjId };
      }
    } else if (beforeRaw) {
      const beforeDate = new Date(beforeRaw);
      if (!Number.isNaN(beforeDate.getTime())) {
        queryFilter.createdAt = { $lt: beforeDate };
      }
    }

    const docs = isDeltaAfter
      ? await Messages.find(queryFilter).sort({ createdAt: 1, _id: 1 }).limit(100).lean()
      : await Messages.find(queryFilter)
          .sort({ createdAt: -1, _id: -1 })
          .limit(limit + 1)
          .lean();

    const hasMore = isDeltaAfter ? false : docs.length > limit;
    const pageDocs = isDeltaAfter ? docs : (hasMore ? docs.slice(0, limit) : docs).reverse();

    const serializedDocs = pageDocs.map((msg) => serializeMessageForParticipant(msg));

    const arr1 = [];
    const arr2 = [];
    for (const msg of serializedDocs) {
      if (String(msg.from || "").trim() === me) arr2.push(msg);
      else arr1.push(msg);
    }

    const oldest = serializedDocs[0] || null;
    const oldestId = oldest?._id ? String(oldest._id) : "";
    const oldestCursor = oldest?.createdAt
      ? new Date(oldest.createdAt).toISOString()
      : oldestId;

    return res.json({
      msgReceivedH: arr1,
      msgSentH: arr2,
      messages: serializedDocs,
      hasMore,
      oldestId,
      oldestCursor,
    });
  } catch (err) {
    console.error("Error in obtainHistory:", err);
    return res.status(500).json({ error: "Failed to load chat history", msgReceivedH: [], msgSentH: [], messages: [], hasMore: false, oldestId: "" });
  }
};

const markAsRead = async (req, res) => {
  try {
    const mainUser = String(req.user?.username || "").trim();
    const receiver = String(req.body?.receiver || "").trim();
    if (!mainUser || !receiver) {
      return res.status(400).json({ ok: false });
    }
    const allowed = await areUsersInterested(mainUser, receiver);
    if (!allowed) {
      return res.status(403).json({ ok: false, error: "Not mutually interested" });
    }
    await Messages.updateMany(
      { from: receiver, to: mainUser, read: false },
      { $set: { read: true } }
    );
    return res.json({ ok: true });
  } catch (err) {
    console.error("Error in markAsRead:", err);
    return res.status(500).json({ ok: false });
  }
};

const unreadFinder = async (req, res) => {
  try {
    let unread = await Messages.countDocuments({
      to: req.user.username,
      read: false,
    }).maxTimeMS(2500);
    let newInterest = await interests.countDocuments({
      to: req.user.username,
      status: "pending",
    }).maxTimeMS(2500);
    return res.render("home", { user: req.user, unread, newInterest });
  } catch (error) {
    return res.render("login", {
      errors: ["The server experienced an error", "Please try again"],
    });
  }
};
const giveUserPage = async (req, res) => {
  let username = String(req.body.username || "").trim();
  try {
    const userInfo = await userModel
      .findOne({ username: { $regex: new RegExp(`^${username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i") } })
      .select(
        "username gallaryLinks profileLink aboutMe aboutYou course year slogan " +
  "blogTitle tribe relationship locality religion " +
  "instagramHandle instagramLink instagramPublic " +
  "whatsappHandle whatsappNumber whatsappPublic whatsappDefaultMsg " +
  "facebookHandle facebookLink facebookPublic " +
  "viewsCount likesCount likeScores likeVotes likedArray"
      );
    if (!userInfo) {
      return res.status(404).send(`<!DOCTYPE html><html><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:rgba(9,9,11,0.94);color:#f4f4f5;font-family:system-ui,sans-serif;padding:24px;text-align:center;">
        <div style="max-width:340px;background:#18181b;border:1px solid rgba(255,255,255,0.14);border-radius:16px;padding:24px;">
          <h3 style="margin:0 0 8px;">Profile unavailable</h3>
          <p style="margin:0 0 18px;color:#a1a1aa;font-size:14px;">@${username.replace(/[<>&"']/g, "")} has no active MMUN profile yet.</p>
          <button onclick="try{if(window.parent&&window.parent!==window&&typeof window.parent.closeForeignUserOverlay==='function'){window.parent.closeForeignUserOverlay();return;}}catch(e){}window.history.back();" style="padding:10px 20px;border-radius:10px;border:none;background:#10b981;color:#fff;font-weight:700;cursor:pointer;">Back</button>
        </div></body></html>`);
    }
    let links = [];
    if (userInfo.gallaryLinks) {
      links = userInfo.gallaryLinks.split(",");
    } else {
      links = [];
    }
    if(userInfo.whatsappNumber){
      if(!userInfo.whatsappPublic){
      userInfo.whatsappNumber = "";
      userInfo.whatsappDefaultMsg = "";
      }
    } else {
      userInfo.whatsappNumber = "missing";
    };

    if(userInfo.instagramLink){
    if(!userInfo.instagramPublic){
      userInfo.instagramLink = "";
    }} else {
      userInfo.instagramLink = "missing";
    };

    if(userInfo.facebookLink){
    if(!userInfo.facebookPublic){
      userInfo.facebookLink = ""
    }} else {
      userInfo.facebookLink = "missing";
    };


    const viewerName = req.user?.username || "";
    const likeState = serializeWeightedLikeState({
      likeScores: userInfo.likeScores,
      likeVotes: userInfo.likeVotes,
      legacyLikedBy: userInfo.likedArray,
      legacyCount: userInfo.likesCount,
      viewerUsername: viewerName,
    });
    const [followersCount, commentsCount] = await Promise.all([
      followers.countDocuments({ to: userInfo.username }).maxTimeMS(1500).catch(() => 0),
      comments.countDocuments({ to: userInfo.username }).maxTimeMS(1500).catch(() => 0),
    ]);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.render("foreignUser", {
      user: userInfo,
      links,
      viewer: viewerName,
      likesCount: likeState.likesCount,
      hasLiked: likeState.liked,
      followersCount,
      commentsCount,
    });
  } catch (error) {
    console.log(error);
    if (!res.headersSent) {
      return res.status(500).send("Something went wrong on our side");
    }
  }
};

const giveUserFromLink = async (req, res) => {
  let username = (req.params.username || "").trim();
  // === STRONG DEFENSE LAYER: Block suspicious / dangerous / junk usernames ===
  if (!username || username.length > 40) {
    console.log(`Blocked invalid username (empty or too long): "${username}"`);
    return res.status(404).send();
  }

  // Block path traversal, filesystem dangerous chars, control chars
  if (/[<>:"/\\|?*\x00-\x1F\x7F]/.test(username) || username.includes('..')) {
    console.log(`Blocked dangerous pattern in username: "${username}"`);
    return res.status(403).send("Forbidden");
  }

  // Block common browser probes, file extensions, and double-dot tricks
  const suspiciousPatterns = [
    /\.(css|js|json|map|html?|php[0-7]?|asp[x]?|jsp|exe|sh|bat|py[co]?|rb|pl|dll|so|bin)$/i,
    /\.(png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|otf|pdf|zip|rar|7z|txt|log|env|bak|old|~)$/i,
    /^(favicon|manifest|robots|sitemap|humans|browserconfig|apple-touch-icon|sw|service-worker)$/i,
    /%[0-9a-f]{2}/i,           // URL-encoded junk
    /\.(?:min\.)?(?:css|js)$/i // minified files
  ];

  if (suspiciousPatterns.some(regex => regex.test(username))) {
    console.log(`Blocked suspicious file-like username: "${username}"`);
    return res.status(404).send(); // silent 404 for probes
  }

  // Optional: Optional rate limiting per IP if you want extra protection (uncomment if needed)
  // if (tooManyRequestsFromIp(req.ip)) return res.status(429).send("Too many requests");

  // === Clean username for real users ===
  // Remove extra spaces/tabs (in case of weird padding)
  username = username.replace(/\s+/g, ' ').trim();

  // Debug only for valid-looking usernames
  console.log("Clean username processed:", JSON.stringify(username));

  try {
    const escapedUsername = username.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const userInfo = await userModel.findOne({
      username: { $regex: new RegExp(`^${escapedUsername}$`, "i") }
    }).select(
      "username gallaryLinks profileLink aboutMe aboutYou course year slogan " +
  "blogTitle tribe relationship locality religion " +
  "instagramHandle instagramLink instagramPublic " +
  "whatsappHandle whatsappNumber whatsappPublic whatsappDefaultMsg " +
  "facebookHandle facebookLink facebookPublic " +
  "viewsCount likesCount likeScores likeVotes likedArray"
    );

    if (!userInfo) {
      console.log(`User not found for: "${username}"`);
      return res.status(404).render("MMUNerror",
        {body: {
          message: `${username}, is not a valid MMUN user.`,
          redirecting: "home",
          errorCode: "404"
        } }); 
    }

    const links = userInfo.gallaryLinks
      ? userInfo.gallaryLinks.split(",").map(l => l.trim()).filter(Boolean)
      : [];
    const viewerName = req.user?.username || "";
    const likeState = serializeWeightedLikeState({
      likeScores: userInfo.likeScores,
      likeVotes: userInfo.likeVotes,
      legacyLikedBy: userInfo.likedArray,
      legacyCount: userInfo.likesCount,
      viewerUsername: viewerName,
    });
    const [followersCount, commentsCount] = await Promise.all([
      followers.countDocuments({ to: userInfo.username }).maxTimeMS(1500).catch(() => 0),
      comments.countDocuments({ to: userInfo.username }).maxTimeMS(1500).catch(() => 0),
    ]);
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.render("foreignUser", {
      user: userInfo,
      links,
      viewer: viewerName,
      likesCount: likeState.likesCount,
      hasLiked: likeState.liked,
      followersCount,
      commentsCount,
    });
  } catch (err) {
    console.error("Error in giveUserFromLink:", err.message);
    res.status(500).send("Something went wrong on our side");
  }
};


const giveUserProfile = async (req, res) => {
  let username = req.user.username;
  try {
    const userInfo = await userModel
      .findOne({ username })
      .select(
  "username gallaryLinks profileLink aboutMe aboutYou course year slogan " +
  "blogTitle tribe relationship locality religion " +
  "instagramHandle instagramLink instagramPublic " +
  "whatsappHandle whatsappNumber whatsappPublic whatsappDefaultMsg " +
  "facebookHandle facebookLink facebookPublic " +
  "viewsCount likesCount likeScores likeVotes likedArray"
);

    let links = [];
    if (userInfo.gallaryLinks) {
      links = userInfo.gallaryLinks.split(",");
    } else {
      links = [];
    }
    if(userInfo.whatsappNumber){
      if(!userInfo.whatsappPublic){
      userInfo.whatsappNumber = "";
      userInfo.whatsappDefaultMsg = "";
      }
    } else {
      userInfo.whatsappNumber = "missing";
    };

    if(userInfo.instagramLink){
    if(!userInfo.instagramPublic){
      userInfo.instagramLink = "";
    }} else {
      userInfo.instagramLink = "missing";
    };

    if(userInfo.facebookLink){
    if(!userInfo.facebookPublic){
      userInfo.facebookLink = ""
    }} else {
      userInfo.facebookLink = "missing";
    };
    const likeState = serializeWeightedLikeState({
      likeScores: userInfo.likeScores,
      likeVotes: userInfo.likeVotes,
      legacyLikedBy: userInfo.likedArray,
      legacyCount: userInfo.likesCount,
      viewerUsername: username,
    });
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    res.setHeader("Pragma", "no-cache");
    res.render("userProfile", { user: userInfo, links, likesCount: likeState.likesCount });
  } catch (error) {
    console.log(error);
    return { error };
  }
};

const giveEditPage = async (req, res) => {
  let username = req.user.username;
  try {
    const userInfo = await userModel.findOne({ username }).select(
  "username gallaryLinks profileLink aboutMe aboutYou course year slogan " +
  "blogTitle tribe tribePublic relationship relationshipPublic locality localityPublic religion religionPublic " +
  "instagramHandle instagramLink instagramPublic " +
  "whatsappHandle whatsappNumber whatsappPublic whatsappDefaultMsg " +
  "facebookHandle facebookLink facebookPublic " +
  "viewsCount"
);
    let links = [];
    if (userInfo.gallaryLinks) {
      links = userInfo.gallaryLinks.split(",");
    } else {
      links = [];
    }
    res.render("editPage", { user: userInfo, links });
  } catch (error) {
    console.log(error);
    return { error };
  }
};

function buildUserMediaArray(doc) {
  const seen = new Set();
  const media = [];
  const pushUrl = (raw) => {
    const url = String(raw || "").trim();
    if (url && !seen.has(url)) {
      seen.add(url);
      media.push(url);
    }
  };
  if (Array.isArray(doc?.profileImages)) {
    doc.profileImages.forEach(pushUrl);
  }
  if (Array.isArray(doc?.gallaryLinks)) {
    doc.gallaryLinks.forEach(pushUrl);
  } else if (typeof doc?.gallaryLinks === "string" && doc.gallaryLinks.trim()) {
    doc.gallaryLinks.split(",").forEach(pushUrl);
  }
  return media;
}

const interestGiver = async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ error: "Database unavailable", received: [], sent: [] });
    }

    const receivedRaw = await interests.aggregate([
      { $match: { to: req.user.username } },
      {
        $addFields: {
          order: {
            $switch: {
              branches: [
                { case: { $eq: ["$status", "pending"] }, then: 0 },
                { case: { $eq: ["$status", "declined"] }, then: 1 },
                { case: { $eq: ["$status", "interested"] }, then: 2 }
              ],
              default: 3
            }
          }
        }
      },
      { $sort: { order: 1, from: 1 } },
      {
        $lookup: {
          from: "users",
          localField: "from",
          foreignField: "username",
          as: "fused"
        }
      },
      { $unwind: "$fused" },
      {
        $addFields: {
          username: "$fused.username",
          profileLink: { $ifNull: ["$fused.profileLink", ""] },
          year: { $ifNull: ["$fused.year", ""] },
          course: { $ifNull: ["$fused.course", ""] },
          institution: { $ifNull: ["$fused.Institution", "Moi University"] },
          slogan: { $ifNull: ["$fused.slogan", ""] },
          aboutMe: { $ifNull: ["$fused.aboutMe", ""] },
          aboutYou: { $ifNull: ["$fused.aboutYou", ""] },
          profileImages: { $ifNull: ["$fused.profileImages", []] },
          gallaryLinks: { $ifNull: ["$fused.gallaryLinks", ""] }
        }
      },
      { $project: { order: 0, fused: 0 } }
    ]);

    const sentRaw = await interests.aggregate([
      { $match: { from: req.user.username } },
      {
        $addFields: {
          order: {
            $switch: {
              branches: [
                { case: { $eq: ["$status", "pending"] }, then: 0 },
                { case: { $eq: ["$status", "declined"] }, then: 1 },
                { case: { $eq: ["$status", "interested"] }, then: 2 }
              ],
              default: 3
            }
          }
        }
      },
      {
        $lookup: {
          from: "users",
          localField: "to",
          foreignField: "username",
          as: "fused"
        }
      },
      { $sort: { order: 1, to: 1 } },
      { $unwind: "$fused" },
      {
        $addFields: {
          username: "$fused.username",
          profileLink: { $ifNull: ["$fused.profileLink", ""] },
          year: { $ifNull: ["$fused.year", ""] },
          course: { $ifNull: ["$fused.course", ""] },
          institution: { $ifNull: ["$fused.Institution", "Moi University"] },
          slogan: { $ifNull: ["$fused.slogan", ""] },
          aboutMe: { $ifNull: ["$fused.aboutMe", ""] },
          aboutYou: { $ifNull: ["$fused.aboutYou", ""] },
          profileImages: { $ifNull: ["$fused.profileImages", []] },
          gallaryLinks: { $ifNull: ["$fused.gallaryLinks", ""] }
        }
      },
      { $project: { order: 0, fused: 0 } }
    ]);

    const normalizeItem = (item) => {
      const media = buildUserMediaArray(item);
      return {
        ...item,
        media,
        photos: media,
        university: item.institution || "Moi University",
      };
    };

    return res.json({
      received: receivedRaw.map(normalizeItem),
      sent: sentRaw.map(normalizeItem),
    });
  } catch (err) {
    console.error("Error in interestGiver:", err);
    return res.status(500).json({ error: "Failed to load interests", received: [], sent: [] });
  }
};
export {
  issueData,
  giveMainUser,
  unreadFinder,
  obtainHistory,
  markAsRead,
  giveUserPage,
  giveUserProfile,
  giveUserFromLink,
  giveEditPage,
  interestGiver,
  findContacts
}; 
