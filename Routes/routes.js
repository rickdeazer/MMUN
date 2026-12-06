import express from "express";
import { 
  userModel, 
  feedback,
  Messages, 
  interests, 
  Arena, 
} from "../models/models.js";
import { validateLogin, validateUser } from "../models/validation.js";
import { authenticate, authenticateOptional, sanity } from "../middlewares/validations.js";
import upload from "../multer.js";
import {
  giveEditPage,
  giveMainUser,
  giveUserFromLink,
  giveUserPage,
  giveUserProfile,
  interestGiver,
  issueData,
  markAsRead,
  obtainHistory,
  unreadFinder,
} from "../middlewares/giver.js";
import { sendPushNotification, getUserPushTokens } from "../Controllers/pushNotificationService.js";
import {AuthWalk} from "../Controllers/AuthWalkThrough.js";
import { getHomeFeed } from "../Controllers/feedController.js";
import {
  getPostsFeed,
  markPostsSeen,
} from "../Controllers/algorithms/posts/postsAlgorithm.js";
import { getArenasFeed } from "../Controllers/algorithms/posts/arenasAlgorithm.js";
import { createPostHandler } from "../Controllers/postingController.js";
import distributeAnnouncementToAll from "../Controllers/notifications_pushers/notificationsDistributor.js";
import {
  notifyArenaCreated,
  notifyInterestSent,
} from "../Controllers/announcements/catchyNotifier.js";
import {
  sendVerificationCodeHandler,
  verifyCodeHandler,
} from "../Controllers/emails/emailVerificationController.js";
import {
  suggestUsernamesForReset,
  checkUsernameForReset,
  verifyPhoneForReset,
  resetPasswordHandler,
} from "../Controllers/auth/passwordResetController.js";
import {
  globalLimiter,
  loginLimiter,
  signupLimiter,
  authResetLimiter,
  otpLimiter,
  searchLimiter,
  writeLimiter,
} from "../middlewares/rateLimiter.js";
const Router = express.Router();
let errors = [];
const APP_URL = process.env.PRODUCTION_URL;
Router.use(globalLimiter);
Router.use(["/checkUsername", "/checkEmail"], searchLimiter);
Router.use(
  [
    "/posts",
    "/upload-image",
    "/profile/update/text",
    "/toggleFollow",
    "/toggleLike",
    "/comments",
    "/post/comments",
    "/post/commentsP",
    "/deleteComment",
    "/interests/accept",
    "/interests/decline",
    "/updateYear",
    "/fcmTokenUpdater",
    "/api/groups",
  ],
  writeLimiter,
);
Router.get("/",authenticate, sanity, unreadFinder);
Router.get("/login", (req, res) => {
  res.render("login", { errors });
});

Router.get("/chats", authenticate, (req, res) => {
  res.render("chats", { user: req.user });
});

Router.get("/chats/contacts", authenticate, issueData);
Router.get("/chats/main", authenticate, giveMainUser);
Router.get("/chatspage", authenticate, (req, res) => {
  res.render("chatspage", { user: req.user });
});
Router.get("/interests", authenticate, (req, res) => {
  res.render("interests", { user: req.user });
});
Router.get("/home", authenticate, sanity, unreadFinder);
Router.post("/signup", signupLimiter, upload.single("profilePic"), (req, res) => {
  validateUser(req, res);
});

Router.get("/signup", (req, res) => {
  res.render("index", { errors: [] });
});
Router.get("/userProfile", authenticate, giveUserProfile);
Router.get("/modern/:username",(req,res,next)=> {
  let data = {
          message: `Forbidden access. Please login first. User has set access to this blog, to: [MMUN-USERS-ONLY]`,
          redirecting: "login",
          errorCode: "403"
            };
            
  let {username} = req.params;
  let takeBack = `modern/${username}`
  ;AuthWalk(req, data,"default","giveUserFromLink",takeBack  ); next();},
   authenticate,
   giveUserFromLink);
Router.get('/editProfile',authenticate,giveEditPage);
Router.post("/user", authenticate, sanity, giveUserPage);
Router.get("/user",(req,res)=>{
  res.render("defaultStartup")})
Router.get("/logout", authenticate, (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.cookie("token", "Logged out User", {
    secure: true,
    httpOnly: true,
    sameSite: "strict",
    maxAge: 24 * 60 * 60 * 1000,
  });
  res.render("login", { errors: ["You Logged Out"] });
});
Router.post("/login", loginLimiter, async (req, res) => {
  const Login = await validateLogin(req.body, res);
  if (Login.status == "success") {
    const { token, user } = Login;
    const isHttps =
      req.secure ||
      req.headers["x-forwarded-proto"] === "https" ||
      (req.headers["x-forwarded-host"] &&
        !String(req.headers["x-forwarded-host"]).startsWith("localhost")) ||
      String(req.headers.origin || "").startsWith("https://");
    res.cookie("token", token, {
      httpOnly: true,
      secure: isHttps,
      sameSite: isHttps ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000
    });
    if(!Login.user.takeBack){
      res.redirect("/home");
    }else{
      res.render("MMUNerror", {body: {
          message:  `Authentication Successful!`,
          redirecting: `${Login.user.takeBack}`,
          errorCode: "201"
             }})
    }
  } else {
    const { errors } = Login;
    res.render("login", { errors });
  }
});

Router.post("/api/send-verification-code", otpLimiter, sendVerificationCodeHandler);
Router.post("/api/verify-code", otpLimiter, verifyCodeHandler);
Router.get("/auth/forgot-password/suggest-usernames", searchLimiter, suggestUsernamesForReset);
Router.post("/auth/forgot-password/check-username", authResetLimiter, checkUsernameForReset);
Router.post("/auth/forgot-password/verify-phone", authResetLimiter, verifyPhoneForReset);
Router.post("/auth/forgot-password/reset", authResetLimiter, resetPasswordHandler);
Router.post("/sendInterest", writeLimiter, authenticate, async (req, res) => { 
  const isExisting = await interests.findOne({
    from: req.user.username,
    to: req.body.foreignUser,
  });
  if (isExisting) {
    return res.json({ status: "already exists" });
  };
  const savedInterest = await interests.create({
    from: req.user.username,
    to: req.body.foreignUser,
    status: "pending",
  });
  if(savedInterest){
      notifyInterestSent(req.user.username, req.body.foreignUser, req.user.profileLink);
      const targetUserToken = await userModel.findOne({ username: req.body.foreignUser }, { fcmToken: 1, webFcmTokens: 1 }).lean();
      const recipientTokens = getUserPushTokens(targetUserToken);
      if(recipientTokens.length){
          sendPushNotification(
              "msg",
              recipientTokens, 
              "MMUN, new interest", 
              `${req.user.username} is interested in you!`, 
              `https://${APP_URL}/interests`,
              false,
              req.user.profileLink ? [req.user.profileLink] : []
          );
      };
          
    }
});
Router.post("/getStatus", authenticate, async (req, res) => {
  const status = await interests.findOne({
    from: req.user.username,
    to: req.body.foreignUser,
  });
  if (!status) {
    return res.json({ state: false, valueState: status && status.status });
  }
  return res.json({ state: true, valueState: status && status.status });
});
Router.post("/markAsRead",authenticate, markAsRead);

Router.post("/interests", authenticate, interestGiver);

Router.post("/chat/path4",authenticate, obtainHistory);
export { Router };
Router.get("/blog/edit",authenticate, async(req,res)=>{
  const username = req.user.username;
  const userData = await userModel.findOne({username},{_id: 0, password: 0});
  res.json({data: userData})
});

Router.post("/homepage", authenticate, getHomeFeed);
Router.post("/others",   authenticate, getHomeFeed);
Router.post("/likeUserProfile", writeLimiter, authenticate, async (req, res) => {
  const mainUser = req.user.username;
  const { viewedUser, likeMode } = req.body;

  let liked = await userModel.findOne({ username: viewedUser });
  console.log(liked.likedArray,"___________initial_____liked___array___list____")
  if (liked.likedArray.includes(mainUser) && likeMode == false) {
    let newLiked = liked.likedArray.filter((user)=>{user != null})
    liked.likedArray = newLiked
    liked.likesCount = liked.likesCount - 1;
    console.log(newLiked,"-----updated-------------list-----------------------------",liked.likedArray)
    await liked.save()
    res.json({status: "success"});
  } else {
    if(likeMode){
      try {
      let record = await userModel.findOneAndUpdate(
        { username: viewedUser },
        {
          $push: { likedArray: mainUser },
          $inc: { likesCount: 1 },
        },
        { new: true },
      );
      const likeTokens = getUserPushTokens(record);
      if (likeTokens.length) {
        sendPushNotification(
          "msg",
          likeTokens,
          `MMUN `,
          `${mainUser} liked your profile.`,
          `https://${APP_URL}/modern/${mainUser}`,
          false,
          req.user.profileLink ? [req.user.profileLink] : []
        );
      }
      res.json({
        status: "success"
      });
    } catch (error) {
      console.log(error);
    }
    }
  }
});
Router.get("/everyone/:username", searchLimiter, authenticate, async (req, res) => {
  try {
    const searchString = req.params.username;

    let data = await userModel.aggregate([
      // 1. Filter matches first
      { $match: { username: { $regex: searchString, $options: "i" } } },

      // 2. Add a relevance score
      {
        $addFields: {
          relevance: {
            $cond: {
              // Check if username starts with the search string (case-insensitive)
              if: { 
                $regexMatch: { 
                  input: "$username", 
                  regex: new RegExp(`^${searchString}`, "i") 
                } 
              },
              then: 2, // Higher score for "Starts With"
              else: 1  // Lower score for "Contains"
            }
          }
        }
      },

      // 3. Sort by relevance (highest first), then alphabetically
      { $sort: { relevance: -1, username: 1 } },

      // 4. Limit the final result set
      { $limit: 30 },

      // 5. Hide sensitive fields
      { 
        $project: { 
          password: 0, 
          whoViewed: 0, 
          createdAt: 0, 
          phone: 0, 
          _id: 0,
          relevance: 0 
        } 
      }
    ]);

    if (data.length === 0) {
      return res.json({ data: [], message: "No users found", status: "not found" });
    };

    res.json({ data });
  } catch (error) {
    res.status(500).json({ error: "Search failed" });
  }
});
Router.get("/notics",authenticate,(req,res)=>{
  res.render("notics", {user: req.user})
})
Router.get("/tmt", authenticate, (req, res) => {
  res.render("tmt", { user: req.user });
});
Router.get("/jobs",authenticate,(req,res)=>{
  res.render("jobs", {user: req.user})
})
Router.get("/posts",authenticate,(req,res)=>{
  res.render("posts",{user: req.user})
});





function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function formatArenaDoc(doc, currentUsername, hostPicMap = {}) {
  const obj = typeof doc.toObject === "function" ? doc.toObject() : doc;
  const attendees = Array.isArray(obj.attendees) ? obj.attendees : [];
  const inspiredBy = Array.isArray(obj.inspiredBy) ? obj.inspiredBy : [];
  const images =
    Array.isArray(obj.images) && obj.images.length
      ? obj.images.filter(Boolean)
      : obj.image
        ? [obj.image]
        : [];
  const hostName = obj.host ? String(obj.host) : "MMUN Host";
  return {
    _id: String(obj._id),
    title: obj.title || "",
    desc: obj.desc || "",
    description: obj.desc || "",
    images,
    image: images[0] || "",
    date: obj.date || null,
    timeFrom: obj.timeFrom || "",
    timeTo: obj.timeTo || "",
    venue: obj.venue || "",
    targetAudience: obj.targetAudience || "",
    minAttendance: obj.minAttendance || "",
    joinBefore: obj.joinBefore || "",
    hasSpecialGuests: Boolean(obj.hasSpecialGuests),
    specialGuests: Array.isArray(obj.specialGuests) ? obj.specialGuests : [],
    host: hostName,
    hostPic: hostPicMap[hostName] || obj.hostPic || "/mediafiles/defaultProfile.png",
    joinedCount: attendees.length,
    likesCount: inspiredBy.length,
    attendees: attendees.length,
    inspired: inspiredBy.length,
    hasJoined: currentUsername ? attendees.includes(currentUsername) : false,
    hasLiked: currentUsername ? inspiredBy.includes(currentUsername) : false,
    userInspired: currentUsername ? inspiredBy.includes(currentUsername) : false,
    views: obj.views || 0,
    createdAt: obj.createdAt || null,
  };
}

async function buildHostPicMap(arenas) {
  const hostNames = [
    ...new Set(
      arenas
        .map((a) => (a.host ? String(a.host).trim() : ""))
        .filter(Boolean),
    ),
  ];
  if (!hostNames.length) return {};
  const hosts = await userModel
    .find({ username: { $in: hostNames } }, { username: 1, profileLink: 1 })
    .lean();
  const map = {};
  for (const h of hosts) {
    if (h.profileLink) map[h.username] = h.profileLink;
  }
  return map;
}

function authenticateArenaApi(req, res, next) {
  authenticateOptional(req, res, () => {
    if (!req.user || !req.user.username) {
      return res.status(401).json({
        success: false,
        error: "Session expired. Please refresh or log in again.",
      });
    }
    req.user.username = req.user.username.trim();
    next();
  });
}

function handleArenaImagesUpload(req, res, next) {
  upload.array("images", 6)(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        error: err.message || "Could not process uploaded images.",
      });
    }
    next();
  });
}

Router.post("/feed/posts", authenticateArenaApi, getPostsFeed);
Router.post("/feed/posts/seen", authenticateArenaApi, markPostsSeen);

Router.get("/arenas", authenticateArenaApi, getArenasFeed);

Router.post(
  "/arenas",
  writeLimiter,
  authenticateArenaApi,
  handleArenaImagesUpload,
  createPostHandler({
    model: Arena,
    folder: "/arenas",
    fileNamePrefix: "arena",
    maxFiles: 6,
    requiredFields: [
      { field: "title", label: "Arena title" },
      {
        field: "desc",
        label: "Event description",
        check: (val, body) => Boolean(String(val || body.description || "").trim()),
      },
    ],
    buildPayload: async (req, uploadedMedia) => {
      const b = req.body || {};
      const username = req.user.username.trim();
      const userDoc = await userModel
        .findOne({ username }, { profileLink: 1 })
        .lean();

      const rawGuests = b.specialGuests;
      const specialGuests = Array.isArray(rawGuests)
        ? rawGuests.map((g) => String(g).trim()).filter(Boolean)
        : String(rawGuests || "")
            .split(",")
            .map((g) => g.trim())
            .filter(Boolean);

      const hasSpecialGuests =
        b.hasSpecialGuests === true ||
        b.hasSpecialGuests === "true" ||
        specialGuests.length > 0;

      const parsedDate = b.date ? new Date(b.date) : null;
      const validDate =
        parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;

      const imageUrls = uploadedMedia.map((m) => m.url);

      return {
        title: String(b.title || "").trim(),
        desc: String(b.desc || b.description || "").trim(),
        images: imageUrls,
        image: imageUrls[0] || "",
        date: validDate,
        timeFrom: String(b.timeFrom || "").trim(),
        timeTo: String(b.timeTo || "").trim(),
        venue: String(b.venue || "").trim(),
        targetAudience: String(b.targetAudience || "").trim(),
        minAttendance: String(b.minAttendance || "").trim(),
        joinBefore: String(b.joinBefore || "").trim(),
        hasSpecialGuests,
        specialGuests: hasSpecialGuests ? specialGuests : [],
        host: username,
        hostPic: userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png",
        attendees: [],
        inspiredBy: [],
      };
    },
    afterCreate: (createdArena) => {
      distributeAnnouncementToAll(createdArena, {
        kind: "arena",
        includeCreator: true,
        cooldownMs: 0,
      });
      notifyArenaCreated(createdArena);
    },
    formatResponse: (doc, req) => formatArenaDoc(doc, req.user.username.trim()),
  }),
);

Router.get("/arenas/search", searchLimiter, authenticateArenaApi, async (req, res) => {
  try {
    const username = req.user.username.trim();
    const { q = "" } = req.query;
    const search = String(q || "").trim();
    const query = search
      ? {
          $or: [
            { title: { $regex: escapeRegex(search), $options: "i" } },
            { desc: { $regex: escapeRegex(search), $options: "i" } },
            { venue: { $regex: escapeRegex(search), $options: "i" } },
            { host: { $regex: escapeRegex(search), $options: "i" } },
          ],
        }
      : {};
    const arenas = await Arena.find(query).sort({ createdAt: -1 }).limit(20).lean();
    const hostPicMap = await buildHostPicMap(arenas);
    res.json(arenas.map((a) => formatArenaDoc(a, username, hostPicMap)));
  } catch (err) {
    console.error("Arena Search Error:", err);
    res.status(500).json({ error: "Search failed" });
  }
});

const isValidObjectId = (id) => /^[a-fA-F0-9]{24}$/.test(String(id || ""));

Router.get("/arenas/:arenaId", authenticateArenaApi, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const arena = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $inc: { views: 1 } },
      { new: true },
    ).lean();
    if (!arena) return res.status(404).json({ error: "Arena not found" });
    const hostPicMap = await buildHostPicMap([arena]);
    res.json(formatArenaDoc(arena, username, hostPicMap));
  } catch (err) {
    console.error("Get Arena Detail Error:", err);
    res.status(500).json({ error: "Could not fetch arena" });
  }
});

Router.post("/arenas/:arenaId/join", writeLimiter, authenticateArenaApi, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $addToSet: { attendees: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    res.json({
      message: "Joined",
      joined: true,
      joinedCount: (updated.attendees || []).length,
    });
  } catch (err) {
    console.error("Join Arena Error:", err);
    res.status(500).json({ error: "Could not join arena" });
  }
});

Router.delete("/arenas/:arenaId/join", writeLimiter, authenticateArenaApi, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $pull: { attendees: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    res.json({
      message: "Left",
      joined: false,
      joinedCount: (updated.attendees || []).length,
    });
  } catch (err) {
    console.error("Leave Arena Error:", err);
    res.status(500).json({ error: "Could not leave arena" });
  }
});

Router.post("/arenas/:arenaId/inspire", writeLimiter, authenticateArenaApi, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $addToSet: { inspiredBy: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    res.json({
      message: "Inspired",
      liked: true,
      likesCount: (updated.inspiredBy || []).length,
    });
  } catch (err) {
    console.error("Inspire Arena Error:", err);
    res.status(500).json({ error: "Could not inspire" });
  }
});

Router.delete("/arenas/:arenaId/inspire", writeLimiter, authenticateArenaApi, async (req, res) => {
  try {
    if (!isValidObjectId(req.params.arenaId)) {
      return res.status(400).json({ error: "Invalid arena ID" });
    }
    const username = req.user.username.trim();
    const updated = await Arena.findByIdAndUpdate(
      req.params.arenaId,
      { $pull: { inspiredBy: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ error: "Arena not found" });
    res.json({
      message: "Uninspired",
      liked: false,
      likesCount: (updated.inspiredBy || []).length,
    });
  } catch (err) {
    console.error("Uninspire Arena Error:", err);
    res.status(500).json({ error: "Could not un-inspire" });
  }
});

// Announcements, Timetables, Announcer Subscriptions & Notics routes are handled in Routes/announcement_routes.js

Router.post("/feedback/page/vote", writeLimiter, authenticate, async (req,res)=>{
  const { vote, page } = req.body.voteData;
  const statusOfVote = await feedback.find({ username: req.user.username, page });
  if (!statusOfVote.length){
    feedback.create({
    page,
    vote,
    username: req.user.username.trim()
  }).catch(err => {
    console.error("Error saving feedback:", err);
    return res.json({ response: "Could not save feedback" });
  });
  return res.json({response: "<p style='color: green'>You feedback has been recorded</p>"});
  } else {
    return res.json({response: "<h3 style='color: red'>You had sent your opinion</h3>"});
  }
});
Router.get("/contacts", (req, res) => {
  res.render("contacts", { user: req.user });
});

Router.get("/sysInfo", async (req, res) => {
  const appState = process.env.APP_STATE || "App is currently in development";
  res.json([{ appState }]);
});

// MMUN Team Application routes are handled in Routes/mmun-apply-routes.js

Router.get("/profile", authenticate, async (req, res) => {
  try {
    const user = await userModel.findOne({ username: req.user.username }).select("-password -fcmToken -webFcmTokens -pushDevices -whoViewed");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json(user);
  } catch (err) {
    console.error("[profile] Error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch profile" });
  }
});











































