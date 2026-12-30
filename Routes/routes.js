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
import {
  chargeInterestQuotaOrCoin,
  refundInterestCharge,
} from "../Controllers/coinsController.js";
import {AuthWalk} from "../Controllers/AuthWalkThrough.js";
import { getHomeFeed } from "../Controllers/feedController.js";
import {
  getPersonalizedQuickOptions,
  serializeForInlineJson,
} from "../Controllers/tmt/tmtOptionsHelper.js";
import {
  getSignupRoles,
  hasFeature,
  serializeRoleJsonSafe,
} from "../Controllers/roles/rolePermissionsHelper.js";
import {
  getPostsFeed,
  getReelsFeed,
  getUiLayoutSeed,
  markPostsSeen,
  syncUiLayoutPreferences,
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
import { notifyInterestSent, notifyProfileLiked } from "../Controllers/noticspagecontroller.js";
import { applyWeightedLikeUpdate } from "../utils/weightedLikeHelper.js";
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
  getShareTargetsHandler,
  getSharedPostDetail,
  openModernSharedItem,
  sendInAppShareHandler,
} from "../Controllers/shareController.js";
import {
  deleteUserPost,
  getSavedPostIds,
  reportPost,
  toggleSavePost,
  updatePostCaption,
} from "../Controllers/postsActionsController.js";
import {
  createPostComment,
  deletePostComment,
  editPostComment,
  getPostComments,
  reportPostComment,
  toggleLikePostComment,
  togglePinPostComment,
} from "../Controllers/reelsCommentsController.js";
import { submitHelpSuggestion } from "../Controllers/feedbackController.js";
import { notifyFeedbackThankYou } from "../Controllers/noticspagecontroller.js";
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
Router.get(["/home/posts", "/home/champions", "/home/people", "/home/reels"], authenticate, sanity, unreadFinder);
Router.post("/signup", signupLimiter, upload.single("profilePic"), (req, res) => {
  validateUser(req, res);
});

Router.get("/signup", async (req, res) => {
  const signupRoles = await getSignupRoles().catch(() => []);
  res.render("index", {
    errors: [],
    signupRoles,
    signupRolesJson: serializeRoleJsonSafe(signupRoles),
  });
});
Router.get("/userProfile", authenticate, giveUserProfile);

/* ── Centralized Catchy /modern/... Share & Deep-Link Routes (must precede /modern/:username) ── */
["arena", "post", "job", "mabs", "group", "tmt", "file"].forEach((shareType) => {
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
Router.get("/share/targets", searchLimiter, authenticate, sanity, getShareTargetsHandler);
Router.post("/share/send", writeLimiter, authenticate, sanity, sanitizeInputs, sendInAppShareHandler);
Router.get("/posts/saved/ids", authenticate, sanity, getSavedPostIds);
Router.post("/posts/:postId/save", writeLimiter, authenticate, sanity, toggleSavePost);
Router.post("/posts/:postId/report", writeLimiter, authenticate, sanity, sanitizeInputs, reportPost);
Router.patch("/posts/:postId", writeLimiter, authenticate, sanity, sanitizeInputs, updatePostCaption);
Router.delete("/posts/:postId", writeLimiter, authenticate, sanity, deleteUserPost);
Router.get("/posts/item/:postId", authenticate, sanity, getSharedPostDetail);
Router.get("/api/posts/:postId/comments", authenticate, sanity, getPostComments);
Router.post("/api/posts/:postId/comments", writeLimiter, authenticate, sanity, sanitizeInputs, createPostComment);
Router.post("/api/posts/:postId/comments/:commentId/like", writeLimiter, authenticate, sanity, toggleLikePostComment);
Router.post("/api/posts/:postId/comments/:commentId/pin", writeLimiter, authenticate, sanity, togglePinPostComment);
Router.patch("/api/posts/:postId/comments/:commentId", writeLimiter, authenticate, sanity, sanitizeInputs, editPostComment);
Router.delete("/api/posts/:postId/comments/:commentId", writeLimiter, authenticate, sanity, deletePostComment);
Router.post("/api/posts/:postId/comments/:commentId/report", writeLimiter, authenticate, sanity, sanitizeInputs, reportPostComment);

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
  try {
    const fromUser = String(req.user?.username || "").trim();
    const toUser = String(req.body?.foreignUser || "").trim();

    if (!fromUser || !toUser) {
      return res.status(400).json({ ok: false, status: "invalid", message: "Missing recipient username." });
    }
    if (fromUser.toLowerCase() === toUser.toLowerCase()) {
      return res.status(400).json({ ok: false, status: "invalid", message: "You cannot send an interest to yourself." });
    }

    const isExisting = await interests.findOne({
      from: fromUser,
      to: toUser,
    });
    if (isExisting) {
      return res.json({
        ok: false,
        status: "already exists",
        message: "You have already sent an interest to this user.",
      });
    }

    const charge = await chargeInterestQuotaOrCoin(fromUser, toUser);
    if (!charge.allowed) {
      return res.status(charge.code === "INSUFFICIENT_COINS" ? 402 : 400).json({
        ok: false,
        status: charge.code === "INSUFFICIENT_COINS" ? "insufficient_coins" : "error",
        code: charge.code || "INSUFFICIENT_COINS",
        cost: charge.cost || 1,
        action: "send_interest",
        wallet: charge.wallet || null,
        message: charge.message,
      });
    }

    let savedInterest;
    try {
      savedInterest = await interests.create({
        from: fromUser,
        to: toUser,
        status: "pending",
      });
    } catch (createErr) {
      await refundInterestCharge(fromUser, charge);
      throw createErr;
    }

    if (savedInterest) {
      notifyInterestSent(fromUser, toUser, req.user.profileLink);
    }

    return res.status(201).json({
      ok: true,
      status: "sent",
      chargeType: charge.chargeType,
      coinCost: charge.coinCost || 0,
      wallet: charge.wallet || null,
      remaining: charge.wallet?.totalFreeInterestsAvailable ?? 0,
      message: charge.message || "Interest sent! Waiting for them to accept.",
    });
  } catch (err) {
    console.error("Error in /sendInterest:", err);
    return res.status(500).json({
      ok: false,
      status: "error",
      message: "Could not send interest right now. Please try again.",
    });
  }
});
Router.post("/getStatus", authenticate, async (req, res) => {
  const me = String(req.user?.username || "").trim();
  const them = String(req.body?.foreignUser || "").trim();
  if (!me || !them) {
    return res.json({ state: false, valueState: "", direction: "none" });
  }
  const [outgoing, incoming] = await Promise.all([
    interests.findOne({ from: me, to: them }),
    interests.findOne({ from: them, to: me }),
  ]);
  // Prioritize an accepted match in either direction, then incoming pending (so user can Accept), then outgoing
  if (outgoing?.status === "interested") {
    return res.json({ state: true, valueState: "interested", direction: "outgoing" });
  }
  if (incoming?.status === "interested") {
    return res.json({ state: true, valueState: "interested", direction: "incoming" });
  }
  if (incoming?.status === "pending") {
    return res.json({ state: true, valueState: "pending", direction: "incoming" });
  }
  if (outgoing) {
    return res.json({ state: true, valueState: outgoing.status || "", direction: "outgoing" });
  }
  if (incoming) {
    return res.json({ state: true, valueState: incoming.status || "", direction: "incoming" });
  }
  return res.json({ state: false, valueState: "", direction: "none" });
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
  try {
    const mainUser = String(req.user.username || "").trim();
    const { viewedUser, likeMode, score, action } = req.body || {};
    const targetName = String(viewedUser || "").trim();
    if (!mainUser || !targetName) {
      return res.status(400).json({ status: "error", error: "Missing username" });
    }

    const target = await userModel.findOne({ username: targetName });
    if (!target) {
      return res.status(404).json({ status: "error", error: "User not found" });
    }

    const resolvedAction =
      action === "unlike" || likeMode === false
        ? "unlike"
        : action === "like"
          ? "set"
          : score != null
            ? "set"
            : likeMode === true
              ? "set"
              : "toggle";

    const result = applyWeightedLikeUpdate({
      likeScores: target.likeScores,
      likeVotes: target.likeVotes,
      legacyLikedBy: target.likedArray,
      legacyCount: target.likesCount,
      username: mainUser,
      action: resolvedAction,
      score: score != null ? score : resolvedAction === "set" ? 1 : null,
    });

    target.likeScores = result.likeScores;
    target.likeVotes = result.likeVotes;
    target.likedArray = result.likedBy;
    target.likesCount = result.likesCount;
    await target.save();

    if (result.isFreshLike && mainUser !== targetName) {
      notifyProfileLiked(mainUser, targetName, req.user.profileLink);
    }

    return res.json({
      status: "success",
      liked: result.liked,
      isFreshLike: result.isFreshLike,
      alreadyLiked: resolvedAction === "set" && !result.isFreshLike && result.prevLikeScore > 0,
      userLikeScore: result.userLikeScore,
      likeScores: result.likeScores,
      likesCount: result.likesCount,
      dominantLikeScore: result.dominantLikeScore,
      dominantColor: result.dominantColor,
    });
  } catch (error) {
    console.error("likeUserProfile error:", error);
    return res.status(500).json({ status: "error", error: "Server error" });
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
async function renderTmtPage(req, res) {
  const canPostVehicles = hasFeature(req.user, "travel_post_vehicles");
  const canVerifyVehiclePayments = hasFeature(req.user, "travel_verify_payments");
  try {
    const tmtQuickOptions = await getPersonalizedQuickOptions(req.user);
    return res.render("tmt", {
      user: req.user,
      tmtQuickOptions,
      tmtQuickOptionsJson: serializeForInlineJson(tmtQuickOptions),
      canPostVehicles,
      canVerifyVehiclePayments,
    });
  } catch (err) {
    console.error("[routes] renderTmtPage error:", err.message);
    const fallback = await getPersonalizedQuickOptions(null);
    return res.render("tmt", {
      user: req.user,
      tmtQuickOptions: fallback,
      tmtQuickOptionsJson: serializeForInlineJson(fallback),
      canPostVehicles,
      canVerifyVehiclePayments,
    });
  }
}

Router.get(
  ["/tmt", "/tmt/tmt", "/tmt/tyt", "/tmt/sit", "/tmt/travel", "/tmt/history"],
  authenticate,
  renderTmtPage,
);
Router.get("/tmt/:id", authenticate, (req, res) => {
  if (!/^[a-fA-F0-9]{24}$/.test(String(req.params.id || ""))) {
    return res.redirect("/tmt");
  }
  return renderTmtPage(req, res);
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
Router.post("/feed/reels", authenticate, sanity, getReelsFeed);
Router.get("/api/ui/layout-seed", authenticate, sanity, getUiLayoutSeed);
Router.post("/api/ui/layout-sync", writeLimiter, authenticate, sanity, syncUiLayoutPreferences);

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

Router.post("/feedback/page/vote", writeLimiter, authenticate, async (req, res) => {
  try {
    const { vote, page } = req.body?.voteData || {};
    const username = String(req.user?.username || "").trim();
    if (!username || typeof page !== "string" || typeof vote !== "string") {
      return res.status(400).json({ response: "Invalid feedback payload" });
    }
    const statusOfVote = await feedback.find({ username, page }).limit(1).lean();
    if (!statusOfVote.length) {
      const created = await feedback.create({
        page,
        vote,
        username,
      });
      const feedbackId = created?._id ? String(created._id) : "";
      setImmediate(() => {
        notifyFeedbackThankYou({
          username,
          page,
          vote,
          feedbackId,
        }).catch(() => {});
      });
      return res.json({ response: "<p style='color: green'>You feedback has been recorded</p>" });
    }
    return res.json({ response: "<h3 style='color: red'>You had sent your opinion</h3>" });
  } catch (err) {
    console.error("Error saving feedback:", err);
    return res.status(500).json({ response: "Could not save feedback" });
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
    const user = await userModel.findOne({ username: req.user.username }).select("-password -fcmToken -webFcmTokens -pushDevices -whoViewed -reelPreferences -seenPostIds");
    if (!user) return res.status(404).json({ success: false, message: "User not found" });
    res.json(user);
  } catch (err) {
    console.error("[profile] Error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch profile" });
  }
});











































