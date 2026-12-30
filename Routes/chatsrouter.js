import express from "express";
import upload from "../multer.js";
import {
  authenticate,
  authenticateOptional,
} from "../middlewares/validations.js";
import { chatsPollLimiter, globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  acceptCall,
  declineCall,
  deleteMessage,
  editMessage,
  messageFromCall,
  getCallHistory,
  getChatContacts,
  getChatHistory,
  getMainChatUser,
  markMessagesAsRead,
  renderChatsPage,
  saveFormMessage,
  sendQuickReplyMessage,
  uploadChatImage,
} from "../Controllers/chats/chatsController.js";
import {
  addGroupMember,
  banGroupMember,
  createGroup,
  deleteGroup,
  getGroupDetails,
  getMyGroups,
  joinGroupViaLink,
  leaveGroup,
  pinGroupMessage,
  removeGroupMember,
  renderGroupChatsPage,
  searchUsersToAdd,
  toggleGroupAdminRole,
  unbanGroupMember,
  updateGroupDescription,
  updateGroupInfo,
  updateGroupSettings,
  updateGroupTheme,
} from "../Controllers/chats/groupsController.js";
import {
  createStatus,
  deleteStatus,
  getStatuses,
  markStatusViewed,
} from "../Controllers/chats/statusesController.js";
import {
  addMessageImageToGallery,
  getMySavedMedia,
  getPinnedMessages,
  openViewOnceMessage,
  removeSavedMedia,
  saveMediaToAccount,
  togglePinMessage,
} from "../Controllers/chats/messageActionsController.js";
import { searchGifs } from "../Controllers/chats/gifController.js";

const chatsRouter = express.Router();

chatsRouter.use(globalLimiter);

/* ── Chats & Messages ─────────────────────────────────────────── */
chatsRouter.get(
  ["/chats", "/chats/messages", "/chats/updates", "/chats/groups", "/chats/calls"],
  authenticate,
  renderChatsPage,
);
chatsRouter.get("/chatspage", authenticate, (_req, res) => res.redirect(302, "/chats"));
chatsRouter.get("/chats/contacts", authenticate, chatsPollLimiter, getChatContacts);
chatsRouter.get("/chats/main", authenticate, getMainChatUser);
chatsRouter.post("/markAsRead", writeLimiter, authenticate, markMessagesAsRead);
chatsRouter.post("/chat/path4", authenticate, getChatHistory);

chatsRouter.post(
  "/upload-image",
  writeLimiter,
  authenticate,
  upload.single("image"),
  uploadChatImage,
);
chatsRouter.post("/saveFormMessage", writeLimiter, authenticate, saveFormMessage);
chatsRouter.post("/api/messages/quick-reply", writeLimiter, authenticate, sendQuickReplyMessage);
chatsRouter.get("/api/messages/pinned", authenticate, getPinnedMessages);
chatsRouter.post("/api/messages/save-media", writeLimiter, authenticate, saveMediaToAccount);
chatsRouter.post("/api/messages/add-to-gallery", writeLimiter, authenticate, addMessageImageToGallery);
chatsRouter.post("/api/messages/:id/view-once", writeLimiter, authenticate, openViewOnceMessage);
chatsRouter.post("/api/messages/:id/pin", writeLimiter, authenticate, togglePinMessage);
chatsRouter.patch("/api/messages/:id", writeLimiter, authenticate, editMessage);
chatsRouter.delete("/api/messages/:id", writeLimiter, authenticate, deleteMessage);

/* ── Saved Chat Media (Owner-only) ───────────────────────────── */
chatsRouter.get("/api/profile/saved-media", authenticate, getMySavedMedia);
chatsRouter.delete("/api/profile/saved-media/:itemId", writeLimiter, authenticate, removeSavedMedia);

/* ── GIF Search Proxy (Server-side keys only) ─────────────────── */
chatsRouter.get("/api/gifs", authenticate, searchGifs);

/* ── Updates (User Statuses) ──────────────────────────────────── */
chatsRouter.get("/api/statuses", authenticate, getStatuses);
chatsRouter.post(
  "/api/statuses",
  writeLimiter,
  authenticate,
  upload.single("media"),
  createStatus,
);
chatsRouter.post("/api/statuses/:id/view", writeLimiter, authenticate, markStatusViewed);
chatsRouter.delete("/api/statuses/:id", writeLimiter, authenticate, deleteStatus);

/* ── Calls ────────────────────────────────────────────────────── */
chatsRouter.get("/api/call-history", authenticate, getCallHistory);
chatsRouter.get("/call/accept/:room", authenticateOptional, acceptCall);
chatsRouter.get("/call/decline/:room", authenticateOptional, declineCall);
chatsRouter.post(
  "/call/decline/:room",
  writeLimiter,
  authenticateOptional,
  declineCall,
);
chatsRouter.get(
  "/call/message/:room",
  writeLimiter,
  authenticateOptional,
  messageFromCall,
);
chatsRouter.post(
  "/call/message/:room",
  writeLimiter,
  authenticateOptional,
  messageFromCall,
);

/* ── Groups ───────────────────────────────────────────────────── */
chatsRouter.get("/api/groups/my-groups", authenticate, getMyGroups);
chatsRouter.get("/api/groups/:groupId/details", authenticate, getGroupDetails);
chatsRouter.get("/api/groups/:groupId/searchable-users", authenticate, searchUsersToAdd);
chatsRouter.post(
  "/api/groups/join/:groupId",
  writeLimiter,
  authenticate,
  addGroupMember,
);
chatsRouter.post(
  "/api/groups/:groupId/members/:memberId/remove",
  writeLimiter,
  authenticate,
  removeGroupMember,
);
chatsRouter.post(
  "/api/groups/:groupId/members/:memberId/ban",
  writeLimiter,
  authenticate,
  banGroupMember,
);
chatsRouter.post(
  "/api/groups/:groupId/members/:memberId/unban",
  writeLimiter,
  authenticate,
  unbanGroupMember,
);
chatsRouter.post(
  "/api/groups/:groupId/members/:memberId/role",
  writeLimiter,
  authenticate,
  toggleGroupAdminRole,
);
chatsRouter.get("/groupChats/:groupId", authenticate, renderGroupChatsPage);
chatsRouter.post(
  "/groups/create",
  writeLimiter,
  authenticate,
  upload.single("icon"),
  createGroup,
);
chatsRouter.put(
  "/api/groups/:groupId/description",
  writeLimiter,
  authenticate,
  updateGroupDescription,
);
chatsRouter.patch(
  "/api/groups/:groupId/info",
  writeLimiter,
  authenticate,
  upload.single("icon"),
  updateGroupInfo,
);
chatsRouter.patch(
  "/api/groups/:groupId/settings",
  writeLimiter,
  authenticate,
  updateGroupSettings,
);
chatsRouter.patch(
  "/api/groups/:groupId/theme",
  writeLimiter,
  authenticate,
  upload.single("wallpaperFile"),
  updateGroupTheme,
);
chatsRouter.post(
  "/api/groups/:groupId/pin",
  writeLimiter,
  authenticate,
  pinGroupMessage,
);
chatsRouter.delete(
  "/api/groups/:groupId",
  writeLimiter,
  authenticate,
  deleteGroup,
);
chatsRouter.post("/api/groups/:id/leave", writeLimiter, authenticate, leaveGroup);
chatsRouter.get(
  "/groups/join/:groupId/:groupName",
  authenticateOptional,
  joinGroupViaLink,
);

export { chatsRouter };
export default chatsRouter;
