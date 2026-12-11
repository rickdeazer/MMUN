import express from "express";
import { 
  userModel, 
  feedback,
  Messages, 
  interests, 
} from "../models/models.js";
import { validateLogin, validateUser } from "../models/validation.js";
import { authenticate, sanity, sanitizeInputs } from "../middlewares/validations.js";
import upload from "../multer.js";
import {
  giveEditPage,
  giveUserFromLink,
  giveUserPage,
  giveUserProfile,
  interestGiver,
  unreadFinder,
} from "../middlewares/giver.js";
import { sendPushNotification, getUserPushTokens } from "../Controllers/pushNotificationService.js";
import {AuthWalk} from "../Controllers/AuthWalkThrough.js";
import { getHomeFeed } from "../Controllers/feedController.js";
import {
  getPostsFeed,
  markPostsSeen,
} from "../Controllers/algorithms/posts/postsAlgorithm.js";
import {
  createArena,
  deleteArena,
  getArenaAttendees,
  getArenaDetail,
  inspireArena,
  joinArena,
  leaveArena,
  listArenas,
  postArenaAnnouncement,
  respondArenaJoinRequest,
  searchArenas,
  startArenaReminderScheduler,
  uninspireArena,
  updateArena,
} from "../Controllers/arenasController.js";
import { notifyInterestSent } from "../Controllers/noticspagecontroller.js";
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
  getShareLinkHandler,
  getSharedPostDetail,
  openModernSharedItem,
} from "../Controllers/shareController.js";
import { submitHelpSuggestion } from "../Controllers/feedbackController.js";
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
  ],
  writeLimiter,
);
Router.get("/",authenticate, sanity, unreadFinder);
Router.get("/login", (req, res) => {
  res.render("login", { errors });
});

Router.get("/interests", authenticate, (req, res) => {
  res.render("interests", { user: req.user });
});
Router.get("/home", authenticate, sanity, unreadFinder);
Router.get(["/home/posts", "/home/champions", "/home/people"], authenticate, sanity, unreadFinder);
Router.post("/signup", signupLimiter, upload.single("profilePic"), (req, res) => {
  validateUser(req, res);
});

Router.get("/signup", (req, res) => {
  res.render("index", { errors: [] });
});
Router.get("/userProfile", authenticate, giveUserProfile);

/* ── Centralized Catchy /modern/... Share & Deep-Link Routes (must precede /modern/:username) ── */
["arena", "post", "job", "mabs", "group", "tmt"].forEach((shareType) => {
  const handleModernDeepLink = (req, res, next) => {
    const cleanId = /^[a-fA-F0-9]{24}$/.test(String(req.params.id || ""))
      ? String(req.params.id)
      : "";
    const slugPart = req.params.slug
      ? `/${encodeURIComponent(String(req.params.slug).slice(0, 64))}`
      : "";
    const takeBack = cleanId
      ? `modern/${shareType}/${cleanId}${slugPart}`
      : `modern/${shareType}`;
    const data = {
      message: "Please login first to view this shared MMUN item.",
      redirecting: "login",
      errorCode: "403",
    };
    AuthWalk(req, data, "default", "openModernSharedItem", takeBack);
    next();
  };

  Router.get(
    `/modern/${shareType}/:id`,
    handleModernDeepLink,
    authenticate,
    (req, res) => openModernSharedItem(req, res, shareType),
  );
  Router.get(
    `/modern/${shareType}/:id/:slug`,
    handleModernDeepLink,
    authenticate,
    (req, res) => openModernSharedItem(req, res, shareType),
  );
});

Router.get("/share/link", authenticate, sanity, getShareLinkHandler);
Router.post("/share/link", authenticate, sanity, sanitizeInputs, getShareLinkHandler);
Router.get("/posts/item/:postId", authenticate, sanity, getSharedPostDetail);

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
Router.post("/interests", authenticate, interestGiver);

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
Router.get(["/notics", "/notics/arenas", "/notics/nounces", "/notics/notics"], authenticate, (req, res) => {
  res.render("notics", { user: req.user });
});
Router.get(["/tmt", "/tmt/tmt", "/tmt/tyt", "/tmt/sit", "/tmt/history"], authenticate, (req, res) => {
  res.render("tmt", { user: req.user });
});
Router.get("/tmt/:id", authenticate, (req, res) => {
  if (!/^[a-fA-F0-9]{24}$/.test(String(req.params.id || ""))) {
    return res.redirect("/tmt");
  }
  res.render("tmt", { user: req.user });
});
Router.get(["/jobs", "/jobs/jobs", "/jobs/mabs", "/jobs/applications"], authenticate, (req, res) => {
  res.render("jobs", { user: req.user });
});
Router.get("/jobs/tyt", authenticate, (req, res) => {
  res.redirect("/tmt/tyt");
});
Router.get("/posts",authenticate,(req,res)=>{
  res.render("posts",{user: req.user})
});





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

startArenaReminderScheduler();

Router.post("/feed/posts", authenticate, sanity, getPostsFeed);
Router.post("/feed/posts/seen", authenticate, sanity, markPostsSeen);

Router.get("/arenas", authenticate, sanity, listArenas);
Router.post(
  "/arenas",
  writeLimiter,
  authenticate,
  sanity,
  handleArenaImagesUpload,
  sanitizeInputs,
  createArena,
);
Router.get("/arenas/search", searchLimiter, authenticate, sanity, searchArenas);
Router.get("/arenas/:arenaId", authenticate, sanity, getArenaDetail);
Router.patch(
  "/arenas/:arenaId",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  updateArena,
);
Router.put(
  "/arenas/:arenaId",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  updateArena,
);
Router.delete("/arenas/:arenaId", writeLimiter, authenticate, sanity, deleteArena);
Router.get("/arenas/:arenaId/attendees", authenticate, sanity, getArenaAttendees);
Router.post(
  "/arenas/:arenaId/announce",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  postArenaAnnouncement,
);
Router.post("/arenas/:arenaId/join", writeLimiter, authenticate, sanity, joinArena);
Router.delete("/arenas/:arenaId/join", writeLimiter, authenticate, sanity, leaveArena);
Router.post(
  "/arenas/:arenaId/requests/:targetUser",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  respondArenaJoinRequest,
);
Router.post("/arenas/:arenaId/inspire", writeLimiter, authenticate, sanity, inspireArena);
Router.delete("/arenas/:arenaId/inspire", writeLimiter, authenticate, sanity, uninspireArena);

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

Router.post(
  "/feedback/suggestion",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  submitHelpSuggestion,
);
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











































