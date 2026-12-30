import mongoose, { mongo } from "mongoose";
import { type } from "os";

const userSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: true,
      trim: true,
      unique: true,
      index: true
    },
    fcmToken: {
      type: String,
      default: null,
    },
    webFcmTokens: {
      type: [String],
      default: [],
    },
    pushDevices: {
      type: [
        {
          token: { type: String, required: true },
          platform: { type: String, default: "web" },
          standalone: { type: Boolean, default: false },
          projectId: { type: String, default: "" },
          senderId: { type: String, default: "" },
          updatedAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },
    password: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    resetTokenHash: {
      type: String,
      default: null,
    },
    resetTokenExpiresAt: {
      type: Date,
      default: null,
    },
    gallaryLinks: {
      type: String,
    },
    profileImages: {
      type: [String],
      default: [],
    },
    profileLink: {
      type: String,
    },
    aboutMe: {
      type: String,
    },
    aboutYou: {
      type: String,
    },
    course: {
      type: String,
    },
    year: {
      type: String,
    },
    slogan: {
      type: String,
    },
    comments: { type: Number, default: 0 },
    whoViewed: { type: [String], default: [] },
    feedScore:  { type: Number, default: 0 },
    viewsCount: { type: Number, default: 0 },
    likesCount: {type: Number, default: 0},
    likeScores: { type: [Number], default: [0, 0, 0] },
    likeVotes: { type: [{ _id: false, u: String, s: Number }], default: [] },
    blogTitle: { type: String },  
    likedArray: {type: Array, default:['Person']},
    lastSeen: {type: Date},
    lastLogin: { type: Date, default: null, index: true },
    tribe: { type: String },
    tribePublic: { type: Boolean, default: true },
    relationship: { type: String, default: "Single" },
    relationshipPublic: { type: Boolean, default: true },
    locality: { type: String },
    localityPublic: { type: Boolean, default: true },
    religion: { type: String, default: "Christian" },
    religionPublic: { type: Boolean, default: true },
    groups: [String],
    gender: { type: String },
    Role: { type: String, default: "Student" },
    isTestAccount: { type: Boolean, default: false, index: true },
    Institution: { type: String },
    birthYear: { type: Number },
    birthMonth: { type: Number },
    deleted: { type: Boolean },
    birthDay: { type: Number },
    defaultBlog: { type: String },
    instagramHandle: { type: String, trim: true },
    instagramLink: { type: String, trim: true },
    instagramPublic: { type: Boolean, default: false },
    whatsappHandle: { type: String, trim: true },
    whatsappNumber: { type: String, trim: true },
    whatsappPublic: { type: Boolean, default: false },
    facebookHandle: { type: String, trim: true },
    facebookLink: { type: String, trim: false },
    facebookPublic: { type: Boolean, default: false },
    whatsappDefaultMsg: {
      type: String,
      default: "Hey, saw you on MMUN, how are you doing?",
    },
    favoriteColorPublic: { type: Boolean, default: false },
    favoriteFoodPublic: { type: Boolean, default: false },
    bestFriendPublic: { type: Boolean, default: false },
    favoriteMoviePublic: { type: Boolean, default: false },
    hobbiesPublic: { type: Boolean, default: false },
    favoriteBookPublic: { type: Boolean, default: false },
    favoriteMusicPublic: { type: Boolean, default: false },
    updatesIndexes: {type: [String], default: ['0','0','0','0']},
    seenPostIds: { type: [String], default: [] },
    savedPosts: { type: [String], default: [] },
    reelPreferences: {
      watchedIds: { type: [String], default: [] },
      likedIds: { type: [String], default: [] },
      creatorScores: { type: Map, of: Number, default: {} },
      tagScores: { type: Map, of: Number, default: {} },
      totalWatchedSeconds: { type: Number, default: 0 },
      updatedAt: { type: Date, default: null },
    },
    lastMarketingPushAt: { type: Date, default: null },
    coins: { type: Number, default: 0, min: 0 },
    freeInterestCredits: { type: Number, default: 5, min: 0 },
    lastDailyFreeInterestDate: { type: String, default: "" },
    freeNewContactCredits: { type: Number, default: 1, min: 0 },
    unlockedContacts: { type: [String], default: [] },
  },
  { strict: true, strictQuery: true, timestamps: true },
);
userSchema.index({ Role: 1, feedScore: -1, _id: -1 }, { name: "feed_role_score_id" });
userSchema.index(
  { Role: 1, Institution: 1, feedScore: -1, _id: -1 },
  { name: "feed_role_inst_score_id" }
);
userSchema.index({ updatedAt: 1 },{ name: "feed_updatedAt"     });
userSchema.index(
  { email: 1 },
  {
    unique: true,
    partialFilterExpression: { email: { $type: "string" } },
    name: "user_email_unique",
  }
);
userSchema.index(
  { fcmToken: 1, lastMarketingPushAt: 1, lastSeen: 1 },
  {
    name: "fcm_marketing_eligible",
    partialFilterExpression: { fcmToken: { $type: "string" } },
  }
);
userSchema.index(
  { webFcmTokens: 1 },
  {
    name: "web_fcm_tokens_idx",
    partialFilterExpression: { "webFcmTokens.0": { $exists: true } },
  }
);
const applicationSchema = new mongoose.Schema(
  {
    username: { type: String, required: true },
    firstName: { type: String, required: true, trim: true },
    lastName:  { type: String, required: true, trim: true },
    email:     { type: String, required: true, trim: true, lowercase: true },
    phone:     { type: String, required: true },
    dob:       { type: String, required: true },
    gender:    { type: String, required: true },
    institution: { type: String, required: true },
    programme:   { type: String, required: true },
    acYear:      { type: String, required: true },
    role:               { type: String, required: true },
    roleSpecialization: { type: String, default: null },
    skills:        { type: [String], required: true },
    skillLevel:    { type: String, required: true },  
    hoursPerWeek:  { type: String, required: true },
    portfolio:     { type: String, default: "" },
    motivation:    { type: String, required: true },
    availableDays: { type: [String], default: [] },
    signatureUrl:  { type: String, required: true },
    legalName:     { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "reviewing", "accepted", "rejected"],
      default: "pending",
    },
  },
  { timestamps: true }
);

applicationSchema.index({ userId: 1, role: 1 }, { unique: true });
const Application = mongoose.model("Application", applicationSchema);
const replyToSchema = new mongoose.Schema(
  {
    messageId: { type: String, default: "" },
    from: { type: String, default: "" },
    text: { type: String, default: "" },
    type: { type: String, default: "text" },
  },
  { _id: false },
);

const messageL = new mongoose.Schema(
  {
    from: {type: String, index: true},
    to: String,
    text: String,
    image: { type: String },
    time: String,
    content: {
      type: String,
      trim: true,
    },
    type: {
      type: String,
      enum: ["text", "image", "form", "gif"],
      default: "text"
    },
    viewOnce: { type: Boolean, default: false },
    viewOnceOpened: { type: Boolean, default: false },
    viewOnceOpenedAt: { type: Date, default: null },
    viewOnceOpenedBy: { type: String, default: "" },
    pinned: { type: Boolean, default: false },
    pinnedBy: { type: String, default: "" },
    pinnedAt: { type: Date, default: null },
    formId: { type: String, default: null },
    formTitle: { type: String, default: "" },
    formStatus: { type: String, enum: ["questions", "answers", null], default: null },
    replyToFormId: { type: String, default: null },
    questions: {
      type: [
        {
          question: { type: String, default: "" },
          type: { type: String, default: "text" },
          options: { type: [String], default: [] },
          placeholder: { type: String, default: "" },
          answer: { type: String, default: "" },
        },
      ],
      default: [],
    },
    edited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    replyTo: { type: replyToSchema, default: null },
    read: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);
messageL.index({ from: 1, to: 1, createdAt: -1, _id: -1 }, { name: "messages_pair_cursor" });
messageL.index(
  { from: 1, to: 1, pinnedAt: -1 },
  { name: "messages_pair_pinned", partialFilterExpression: { pinned: true } },
);

const noticsSchema = new mongoose.Schema(
  {
    // Legacy compatibility fields
    username: { type: String, trim: true },
    description: { type: String },
    likes: { type: Number, default: 0 },

    // Production Notics fields
    recipientUsername: { type: String, required: true, trim: true, index: true },
    group: {
      type: String,
      enum: ["activity", "social"],
      default: "activity",
      index: true,
    },
    channel: {
      type: String,
      enum: ["posts", "messages", "arenas", "nounces", "notics"],
      default: "notics",
      index: true,
    },
    catchyTag: { type: String, trim: true, default: "" },
    kindLabel: { type: String, trim: true, default: "Update" },
    kindMod: { type: String, enum: ["", "is-arena", "is-admin"], default: "" },
    actor: { type: String, required: true, trim: true },
    actorAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    headline: { type: String, required: true, trim: true },
    body: { type: String, default: "" },
    mediaImage: { type: String, default: "" },
    targetType: {
      type: String,
      enum: ["arena", "nounce", "timetable", "post", "profile", "chat", "notics", "interest", "tmt", "job", "mabs", "application"],
      default: "notics",
    },
    targetId: { type: String, default: "" },
    targetUrl: { type: String, default: "/notics" },
    unread: { type: Boolean, default: true, index: true },
    detail: { type: mongoose.Schema.Types.Mixed, default: null },
    buttons: {
      type: [
        {
          _id: false,
          action: { type: String, required: true },
          label: { type: String, required: true },
          style: { type: String, default: "" },
        },
      ],
      default: [],
    },
    joined: { type: Boolean, default: false },
    liked: { type: Boolean, default: false },
    saved: { type: Boolean, default: false },
    kept: { type: Boolean, default: false },
    likedBack: { type: Boolean, default: false },
    followingBack: { type: Boolean, default: false },
    thanked: { type: Boolean, default: false },
    muted: { type: Boolean, default: false },
    requestStatus: {
      type: String,
      enum: [null, "accepted", "declined"],
      default: null,
    },
    dedupeKey: { type: String, default: null },
  },
  { strict: true, strictQuery: true, timestamps: true },
);
noticsSchema.index({ recipientUsername: 1, createdAt: -1 }, { name: "notics_recipient_created" });
noticsSchema.index({ recipientUsername: 1, unread: 1, createdAt: -1 }, { name: "notics_recipient_unread" });
noticsSchema.index(
  { recipientUsername: 1, dedupeKey: 1 },
  {
    name: "notics_recipient_dedupe",
    partialFilterExpression: { dedupeKey: { $type: "string" } },
  },
);

const noticPreferenceEntrySchema = new mongoose.Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, default: "", trim: true },
    scope: { type: String, enum: ["app", "device", "both"], default: "both" },
    appEnabled: { type: Boolean, default: true },
    deviceEnabled: { type: Boolean, default: true },
    enabled: { type: Boolean, default: true },
    value: { type: mongoose.Schema.Types.Mixed, default: null },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const noticPreferenceSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, unique: true, index: true },
    preferences: { type: [noticPreferenceEntrySchema], default: [] },
    master: { type: Boolean, default: true },
    posts: { type: Boolean, default: true },
    messages: { type: Boolean, default: true },
    arenas: { type: Boolean, default: true },
    nounces: { type: Boolean, default: true },
    notics: { type: Boolean, default: true },
    style: {
      type: String,
      enum: ["banner-sound", "banner-silent", "in-app-only"],
      default: "banner-sound",
    },
    preview: { type: Boolean, default: true },
    quiet: { type: Boolean, default: false },
    mutedMilestones: { type: Boolean, default: false },
  },
  { strict: true, strictQuery: true, timestamps: true },
);

const feedbackSchema = new mongoose.Schema({
  page: {type: String, required: true},
  vote: {type: String, enum: ['true', 'false', 'improve'], required: true},
  ownOopinion: {type: String, default: "null"},
  time: {type: Date, default: Date.now},
  username: {type: String, required: true},
  adminReply: { type: String, default: "", trim: true, maxlength: 1000 },
  repliedBy: { type: String, default: "", trim: true, maxlength: 80 },
  repliedAt: { type: Date, default: null },
  replyCount: { type: Number, default: 0, min: 0 },
},{strict:true, strictQuery:true, timestamps: true});
const feedback = mongoose.model("feedback", feedbackSchema);

const announcerSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", default: null },
    username: { type: String, required: true, trim: true, unique: true, index: true },
    announcerId: { type: String, required: true, trim: true, unique: true, index: true },
    role: { type: String, trim: true, maxlength: 80, default: "Class / Community Announcer" },
    dept: { type: String, trim: true, maxlength: 80, default: "MMUN Campus Channel" },
    avatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    subscribers: { type: [String], default: [] },
    subscribersCount: { type: Number, default: 0, min: 0 },
    verifiedBadge: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  { strict: true, strictQuery: true, timestamps: true },
);
announcerSchema.index({ subscribers: 1 }, { name: "announcer_subscribers_idx" });

const noticsSubscribe = new mongoose.Schema(
  {
    subscriberUsername: { type: String, required: true, trim: true, index: true },
    announcerId: { type: String, required: true, trim: true, index: true },
    announcerUsername: { type: String, trim: true, default: "" },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
noticsSubscribe.index(
  { subscriberUsername: 1, announcerId: 1 },
  { unique: true, name: "sub_user_announcer_unique" },
);

const announcementSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ["class", "reminder", "cat", "exam", "assignment", "timetable"],
      default: "class",
      index: true,
    },
    title: { type: String, default: "", trim: true, maxlength: 160 },
    body: { type: String, default: "", trim: true, maxlength: 4000 },
    image: { type: String, default: "" },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "Users", default: null },
    authorUsername: { type: String, required: true, trim: true, index: true },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    announcerId: { type: String, required: true, trim: true, index: true },
    categoryTag: { type: String, trim: true, default: "" },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    endsAt: { type: Date, default: null },
    savedBy: { type: [String], default: [] },
    keptBy: { type: [String], default: [] },
    views: { type: Number, default: 0, min: 0 },
    notifiedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
announcementSchema.index({ type: 1, createdAt: -1 }, { name: "announcement_type_created" });
announcementSchema.index({ announcerId: 1, createdAt: -1 }, { name: "announcement_announcer_created" });
announcementSchema.index({ savedBy: 1, createdAt: -1 }, { name: "announcement_saved_created" });
announcementSchema.index({ keptBy: 1, createdAt: -1 }, { name: "announcement_kept_created" });

const arenaUpdateSubSchema = new mongoose.Schema(
  {
    message: { type: String, required: true, trim: true, maxlength: 500 },
    author: { type: String, required: true, trim: true },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const arenaSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  desc: { type: String, default: "" },
  image: { type: String, default: "" },
  images: { type: [String], default: [] },
  date: { type: Date },
  timeFrom: { type: String, default: "" },
  timeTo: { type: String, default: "" },
  venue: { type: String, default: "" },
  targetAudience: { type: String, default: "" },
  minAttendance: { type: String, default: "" },
  joinBefore: { type: String, default: "" },
  organizerType: {
    type: String,
    enum: ["user", "club", "team", "admin"],
    default: "user",
  },
  organizerName: { type: String, default: "", trim: true, maxlength: 100 },
  joinMode: {
    type: String,
    enum: ["free", "amount", "request"],
    default: "free",
  },
  joinFee: { type: String, default: "", trim: true, maxlength: 40 },
  status: {
    type: String,
    enum: ["active", "cancelled"],
    default: "active",
    index: true,
  },
  cancelledReason: { type: String, default: "", trim: true, maxlength: 240 },
  updates: { type: [arenaUpdateSubSchema], default: [] },
  hasSpecialGuests: { type: Boolean, default: false },
  specialGuests: { type: [String], default: [] },
  host: { type: String, required: true, trim: true },
  hostPic: { type: String, default: "" },
  attendees: [{ type: String }],
  joinRequests: { type: [String], default: [] },
  inspiredBy: [{ type: String }],
  views: { type: Number, default: 0 },
  marketingNotifiedAt: { type: Date, default: null },
  reminderNearSentAt: { type: Date, default: null },
  reminderDaySentAt: { type: Date, default: null },
}, { timestamps: true });
arenaSchema.index({ marketingNotifiedAt: 1, date: 1, createdAt: -1 }, { name: "arena_marketing_idx" });
arenaSchema.index({ status: 1, date: 1, reminderNearSentAt: 1, reminderDaySentAt: 1 }, { name: "arena_reminder_scan" });
arenaSchema.index({ host: 1, createdAt: -1 }, { name: "arena_host_created" });
arenaSchema.index({ createdAt: -1, _id: -1 }, { name: "arena_created_id" });

const announcementCommentSchema = new mongoose.Schema(
  {
    announcementId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Announcement",
      required: true,
      index: true,
    },
    parentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AnnouncementComment",
      default: null,
      index: true,
    },
    authorUsername: { type: String, required: true, trim: true },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    body: { type: String, required: true, trim: true, maxlength: 1000 },
    likedBy: { type: [String], default: [] },
    likesCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);
announcementCommentSchema.index(
  { announcementId: 1, createdAt: 1 },
  { name: "announcement_comments_list" },
);

const timetableSchema = new mongoose.Schema(
  {
    title: { type: String, default: "", trim: true },
    description: { type: String, default: "" },
    image: { type: String, default: "" },
    postedDate: { type: Date, default: Date.now },
    runsTill: { type: Date, default: null },
    author: { type: mongoose.Schema.Types.ObjectId, ref: "Users", default: null },
    authorUsername: { type: String, trim: true, default: "" },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    announcerId: { type: String, trim: true, default: "" },
    savedBy: { type: [String], default: [] },
    keptBy: { type: [String], default: [] },
    announcementRef: { type: mongoose.Schema.Types.ObjectId, ref: "Announcement", default: null },
  },
  { timestamps: true },
);

const Announcement = mongoose.model("Announcement", announcementSchema);
const AnnouncementComment = mongoose.model("AnnouncementComment", announcementCommentSchema);
const Announcer = mongoose.model("Announcer", announcerSchema);
const NoticsSubscription = mongoose.model("NoticsSubscription", noticsSubscribe);
const Arena = mongoose.model("Arena", arenaSchema);
const Timetable = mongoose.model("Timetable", timetableSchema);
const notics = mongoose.model("notics", noticsSchema);
const Notic = notics;
const NoticPreference = mongoose.model("NoticPreference", noticPreferenceSchema);


const savedChatMediaSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, index: true },
    messageId: { type: String, default: "", trim: true },
    url: { type: String, required: true, trim: true },
    mediaType: { type: String, enum: ["image", "gif"], default: "image" },
    fromUser: { type: String, default: "", trim: true },
    caption: { type: String, default: "", trim: true, maxlength: 240 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
savedChatMediaSchema.index(
  { username: 1, url: 1 },
  { unique: true, name: "saved_chat_media_user_url" },
);
savedChatMediaSchema.index(
  { username: 1, createdAt: -1 },
  { name: "saved_chat_media_user_recent" },
);

const Messages = mongoose.model("Messages", messageL);
const SavedChatMedia = mongoose.model("SavedChatMedia", savedChatMediaSchema);

const userModel = mongoose.model("Users", userSchema);

const interestSchema = new mongoose.Schema(
  {
    from: String,
    to: String,
    status: String,
    time: String,
  },
  { timestamps: true },
);
interestSchema.index({ from: 1, createdAt: -1 }, { name: "interests_from_created_at" });
interestSchema.index({ to: 1, status: 1 }, { name: "interests_to_status" });
const interests = mongoose.model("Interests", interestSchema);

const commentsLbl = new mongoose.Schema({
  from: String,
  to: String,
  comment: String,
  likes: { type: Number, default: 0 },
  likedBy: { type: [String], default: [] },
  time: String,
});
commentsLbl.index({ to: 1, _id: 1 }, { name: "comments_to_id" });

let comments = mongoose.model("Comments", commentsLbl);

const followersLbl = new mongoose.Schema({
  from: String,
  to: String,
});
followersLbl.index({ from: 1, to: 1 }, { name: "followers_from_to" });
followersLbl.index({ to: 1 }, { name: "followers_to" });

let followers = mongoose.model("Followers", followersLbl);

let settingsL = new mongoose.Schema({
  totalOnline: { type: Number, default: 0 },
  appState: { type: Boolean, default: true },
  notificationUnitsSeededAt: { type: Date, default: null },
  topicsUnitSeededAt: { type: Date, default: null },
});

let settings = mongoose.model("criticalSettings", settingsL);
let PostsL = new mongoose.Schema({
  fromName: String,
  fromPic: String,
  description: String,
  mediaLinks: [String],
  mediaTypes: [String],
  mediaPosters: { type: [String], default: [] },
  mediaHlsLinks: { type: [String], default: [] },
  mediaVariantStreams: { type: [mongoose.Schema.Types.Mixed], default: [] },
  date: { type: Date, default: Date.now },
  likes: { type: Number, default: 0 },
  likeScores: { type: [Number], default: [0, 0, 0] },
  likeVotes: { type: [{ _id: false, u: String, s: Number }], default: [] },
  comments: { type: Array, default: [] },
  likedBy: { type: [String], default: [] },
  marketingNotifiedAt: { type: Date, default: null },
});
PostsL.index({ marketingNotifiedAt: 1, date: -1 }, { name: "post_marketing_idx" });
PostsL.index({ date: -1, _id: -1 }, { name: "post_date_id" });
PostsL.index({ createdAt: -1, _id: -1 }, { name: "post_created_id" });
PostsL.index({ fromName: 1, date: -1 }, { name: "post_fromName_date" });
PostsL.index({ likes: -1, date: -1 }, { name: "post_likes_date" });
PostsL.index({ likedBy: 1, date: -1 }, { name: "post_likedBy_date" });

const postCommentsL = new mongoose.Schema({
  postId: { type: String, required: true },
  from: { type: String, required: true },
  to: { type: String, required: true },
  comment: { type: String, required: true },
  time: { type: Date, default: Date.now },
});

let Posts = mongoose.model("Posts", PostsL);

const postCommentSchema = new mongoose.Schema({
  postId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Posts",
    required: true,
  },
  parentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "postComments",
    default: null,
    index: true,
  },
  replyToCommentId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "postComments",
    default: null,
  },
  replyToAuthor: {
    type: String,
    trim: true,
    default: "",
  },
  from: {
    type: String,
    required: true,
  },
  to: {
    type: String,
    required: false,
  },
  comment: {
    type: String,
    required: true,
    trim: true,
  },
  likes: {
    type: Number,
    default: 0,
  },
  likedBy: {
    type: [String],
    default: [],
  },
  isPinned: {
    type: Boolean,
    default: false,
  },
  isEdited: {
    type: Boolean,
    default: false,
  },
  editedAt: {
    type: Date,
    default: null,
  },
  time: {
    type: Date,
    default: Date.now,
  },
});

postCommentSchema.index({ postId: 1, time: 1 }, { name: "post_comments_postId_time" });
postCommentSchema.index({ postId: 1, parentId: 1, time: 1 }, { name: "post_comments_thread_time" });
postCommentSchema.index({ from: 1, time: -1 }, { name: "post_comments_from_time" });

let postComments = mongoose.model("postComments", postCommentSchema);

const groupBannedMemberSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "Users", required: true },
    username: { type: String, required: true, trim: true },
    reason: { type: String, default: "", trim: true, maxlength: 240 },
    bannedBy: { type: String, default: "", trim: true },
    bannedAt: { type: Date, default: Date.now },
  },
  { _id: false },
);

const groupSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  icon: { type: String, default: "" },
  admin: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Users",
    required: true,
  },
  admins: [{ type: mongoose.Schema.Types.ObjectId, ref: "Users" }],
  description: { type: String, default: "" },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: "Users" }],
  bannedMembers: { type: [groupBannedMemberSchema], default: [] },
  settings: {
    onlyAdminsCanMessage: { type: Boolean, default: false },
    onlyAdminsCanEditInfo: { type: Boolean, default: true },
    allowMemberInvites: { type: Boolean, default: true },
  },
  uiTheme: {
    mode: {
      type: String,
      enum: ["dark", "light"],
      default: "dark",
    },
    preset: { type: String, default: "midnight-aurora" },
    wallpaper: { type: String, default: "/Assets/media/berries-8577873_1920.jpg" },
    wallpaperOpacity: { type: Number, default: 0.35, min: 0.05, max: 0.85 },
    bubbleStyle: {
      type: String,
      enum: ["asymmetric", "sleek", "glass"],
      default: "asymmetric",
    },
    accentColor: { type: String, default: "#0cc6de" },
  },
  pinnedMessageId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "groupMessages",
    default: null,
  },
  pinnedMessagePreview: { type: String, default: "", maxlength: 200 },
  pinnedMessageBy: { type: String, default: "" },
  createdAt: { type: Date, default: Date.now },
});

const Group = mongoose.model("Group", groupSchema);

const groupReactionSchema = new mongoose.Schema(
  {
    emoji: { type: String, required: true, trim: true, maxlength: 16 },
    users: { type: [String], default: [] },
  },
  { _id: false },
);

const groupMessageSchema = new mongoose.Schema(
  {
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      required: true,
      index: true,
    },
    from: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Users",
      required: true,
      index: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
    },
    senderAvatar: {
      type: String,
      default: "",
    },
    text: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ["text", "image", "form", "system", "notification"],
      default: "text",
      index: true,
    },
    time: {
      type: Date,
      default: Date.now,
      index: true,
    },

    replyTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "groupMessages",
      default: null,
      index: true,
    },
    replyCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    replyToUsername: {
      type: String,
      trim: true,
      default: null,
    },
    replyToPreview: {
      type: String,
      trim: true,
      maxlength: 140,
      default: null,
    },
    reactions: {
      type: [groupReactionSchema],
      default: [],
    },
    edited: {
      type: Boolean,
      default: false,
    },
    editedAt: {
      type: Date,
      default: null,
    },
    deletedForEveryone: {
      type: Boolean,
      default: false,
    },
    readBy: {
      type: [String],
      default: [],
    },
    systemMeta: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
  },
);

const groupMessages = mongoose.model("groupMessages", groupMessageSchema);

// Call History Schema for WhatsApp-like call tracking
const callHistorySchema = new mongoose.Schema(
  {
    caller: {
      type: String,
      required: true,
      index: true,
    },
    receiver: {
      type: String,
      required: true,
      index: true,
    },
    callType: {
      type: String,
      enum: ["voice", "video"],
      required: true,
    },
    direction: {
      type: String,
      enum: ["outgoing", "incoming"],
      required: true,
    },
    status: {
      type: String,
      enum: ["missed", "answered", "declined", "busy", "failed", "ended"],
      required: true,
    },
    duration: {
      type: Number, // in seconds, 0 for missed/declined calls
      default: 0,
    },
    startTime: {
      type: Date,
      default: Date.now,
      index: true,
    },
    endTime: {
      type: Date,
      default: null,
    },
    room: {
      type: String,
      default: "",
    },
  },
  {
    timestamps: true,
  },
);

// Compound index for efficient queries
callHistorySchema.index({ caller: 1, receiver: 1, startTime: -1 });
callHistorySchema.index({ receiver: 1, startTime: -1 });

const CallHistory = mongoose.model("CallHistory", callHistorySchema);

const jobApplicationSubSchema = new mongoose.Schema(
  {
    applicant: { type: String, required: true, trim: true },
    applicantAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    contact: { type: String, required: true, trim: true, maxlength: 140 },
    portfolio: { type: String, trim: true, maxlength: 300, default: "" },
    note: { type: String, required: true, trim: true, maxlength: 1200 },
    status: {
      type: String,
      enum: ["Under Review", "Shortlisted", "Accepted", "Declined", "Pending"],
      default: "Under Review",
    },
    appliedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const jobListingSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    company: { type: String, required: true, trim: true, maxlength: 120 },
    type: {
      type: String,
      enum: ["Internship", "Attachment", "Part-time", "Full-time", "Freelance", "Campus Gig"],
      default: "Internship",
    },
    location: { type: String, required: true, trim: true, maxlength: 140 },
    pay: { type: String, required: true, trim: true, maxlength: 100 },
    deadline: { type: String, required: true, trim: true, maxlength: 40 },
    workMode: {
      type: String,
      enum: ["On-Site", "Remote", "Hybrid", "Flexible"],
      default: "On-Site",
    },
    positions: { type: Number, default: 1, min: 1, max: 500 },
    criteria: { type: String, trim: true, maxlength: 800, default: "" },
    skills: { type: [String], default: [] },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    image: { type: String, default: "" },
    owner: { type: String, required: true, trim: true, index: true },
    avatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    closed: { type: Boolean, default: false, index: true },
    savedBy: { type: [String], default: [] },
    applicantsCount: { type: Number, default: 0, min: 0 },
    applications: { type: [jobApplicationSubSchema], default: [] },
  },
  { timestamps: true },
);
jobListingSchema.index({ closed: 1, createdAt: -1 }, { name: "job_closed_created" });
jobListingSchema.index({ "applications.applicant": 1 }, { name: "job_apps_applicant" });
const JobListing = mongoose.model("JobListing", jobListingSchema);

const mabsOfferSubSchema = new mongoose.Schema(
  {
    buyer: { type: String, required: true, trim: true },
    buyerAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    amount: { type: Number, default: 0, min: 0 },
    meetupSpot: { type: String, trim: true, maxlength: 140, default: "" },
    meetupTime: { type: String, trim: true, maxlength: 80, default: "" },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ["Pending", "Accepted", "Meetup Scheduled", "Completed", "Declined", "Cancelled"],
      default: "Pending",
    },
    sellerNote: { type: String, trim: true, maxlength: 400, default: "" },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const mabsListingSchema = new mongoose.Schema(
  {
    intent: {
      type: String,
      enum: ["For Sale", "Wanted", "Service", "Swap"],
      default: "For Sale",
    },
    category: { type: String, trim: true, default: "Electronics", maxlength: 60 },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    price: { type: Number, default: 0, min: 0 },
    negotiable: { type: Boolean, default: true },
    condition: { type: String, trim: true, default: "Like New", maxlength: 60 },
    location: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 3000 },
    image: { type: String, default: "" },
    seller: { type: String, required: true, trim: true, index: true },
    avatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    tradesCount: { type: Number, default: 1, min: 0 },
    verified: { type: Boolean, default: true },
    status: { type: String, trim: true, default: "Available", maxlength: 40 },
    closed: { type: Boolean, default: false, index: true },
    interestedBy: { type: [String], default: [] },
    offers: { type: [mabsOfferSubSchema], default: [] },
  },
  { timestamps: true },
);
mabsListingSchema.index({ closed: 1, createdAt: -1 }, { name: "mabs_closed_created" });
const MabsListing = mongoose.model("MabsListing", mabsListingSchema);

const tmtRequestSubSchema = new mongoose.Schema(
  {
    requester: { type: String, required: true, trim: true },
    requesterAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    message: { type: String, trim: true, maxlength: 400, default: "" },
    exactDetails: { type: String, trim: true, maxlength: 300, default: "" },
    status: {
      type: String,
      enum: ["pending", "accepted", "declined"],
      default: "pending",
    },
    respondedAt: { type: Date, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const tmtPostSchema = new mongoose.Schema(
  {
    mode: {
      type: String,
      enum: ["tmt", "tyt", "sit"],
      default: "tmt",
      index: true,
    },
    destination: {
      type: String,
      trim: true,
      required: true,
      maxlength: 60,
    },
    customDestination: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    roleOption: {
      type: String,
      enum: [
        "Only take me",
        "Take me and sit with me",
        "Just sit together",
        "Study together",
        "Chat & chill",
        "Lunch / snacks",
        "Other",
      ],
      default: "Only take me",
    },
    customRole: {
      type: String,
      trim: true,
      default: "",
      maxlength: 140,
    },
    meetupSpot: {
      type: String,
      trim: true,
      default: "",
      maxlength: 120,
    },
    meetupTime: {
      type: String,
      required: true,
      trim: true,
      maxlength: 16,
    },
    meetupAt: {
      type: Date,
      required: true,
      index: true,
    },
    note: {
      type: String,
      trim: true,
      default: "",
      maxlength: 300,
    },
    postImage: {
      type: String,
      default: "/Assets/media/defaultProfile.png",
    },
    owner: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    ownerAvatar: {
      type: String,
      default: "/Assets/media/defaultProfile.png",
    },
    cancelled: {
      type: Boolean,
      default: false,
      index: true,
    },
    requests: {
      type: [tmtRequestSubSchema],
      default: [],
    },
  },
  { timestamps: true },
);
tmtPostSchema.index({ mode: 1, cancelled: 1, meetupAt: 1 }, { name: "tmt_active_feed" });
tmtPostSchema.index({ owner: 1, createdAt: -1 }, { name: "tmt_owner_history" });
tmtPostSchema.index({ "requests.requester": 1, createdAt: -1 }, { name: "tmt_requester_history" });
const TmtPost = mongoose.model("TmtPost", tmtPostSchema);

const tmtRatingSchema = new mongoose.Schema(
  {
    postId: { type: mongoose.Schema.Types.ObjectId, ref: "TmtPost", required: true, index: true },
    mode: { type: String, enum: ["tmt", "tyt", "sit"], default: "tmt" },
    targetUser: { type: String, required: true, trim: true, index: true },
    rater: { type: String, required: true, trim: true, index: true },
    stars: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 320, default: "" },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
tmtRatingSchema.index({ targetUser: 1, createdAt: -1 }, { name: "tmt_rating_target" });
tmtRatingSchema.index({ postId: 1, rater: 1, targetUser: 1 }, { unique: true, name: "tmt_unique_pair_rating" });
const TmtRating = mongoose.model("TmtRating", tmtRatingSchema);

const tmtQuickOptionAudienceSchema = new mongoose.Schema(
  {
    roles: { type: [String], default: [] },
    years: { type: [String], default: [] },
    courses: { type: [String], default: [] },
    institutions: { type: [String], default: [] },
    genders: { type: [String], default: [] },
  },
  { _id: false },
);

const tmtQuickOptionSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 50 },
    modeGroup: {
      type: String,
      enum: ["walk", "tmt", "tyt", "sit", "both"],
      default: "walk",
      index: true,
    },
    sortOrder: { type: Number, default: 0, index: true },
    active: { type: Boolean, default: true, index: true },
    isDefault: { type: Boolean, default: true },
    targetAudience: {
      type: tmtQuickOptionAudienceSchema,
      default: () => ({}),
    },
    createdBy: { type: String, trim: true, default: "system", maxlength: 64 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
tmtQuickOptionSchema.index({ active: 1, sortOrder: 1, createdAt: 1 }, { name: "tmt_quick_option_order" });
const TmtQuickOption = mongoose.model("TmtQuickOption", tmtQuickOptionSchema);

const travelVehicleSchema = new mongoose.Schema(
  {
    vehicleName: { type: String, required: true, trim: true, maxlength: 80 },
    plateNumber: { type: String, trim: true, default: "", maxlength: 24 },
    sacco: { type: String, trim: true, default: "", maxlength: 80 },
    routeFrom: { type: String, required: true, trim: true, maxlength: 80 },
    routeTo: { type: String, required: true, trim: true, maxlength: 80 },
    pickupPoint: { type: String, trim: true, default: "", maxlength: 120 },
    departureAt: { type: Date, required: true, index: true },
    departureLabel: { type: String, trim: true, default: "", maxlength: 40 },
    priceKes: { type: Number, required: true, min: 0, max: 50000 },
    totalSeats: { type: Number, required: true, min: 1, max: 120, default: 14 },
    seatsBooked: { type: Number, default: 0, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["mpesa_till", "mpesa_paybill", "mpesa_phone", "cash"],
      default: "mpesa_till",
    },
    paymentNumber: { type: String, trim: true, default: "", maxlength: 40 },
    paybillAccount: { type: String, trim: true, default: "", maxlength: 60 },
    driverName: { type: String, trim: true, default: "", maxlength: 80 },
    driverPhone: { type: String, trim: true, default: "", maxlength: 30 },
    imageUrl: { type: String, trim: true, default: "", maxlength: 400 },
    notes: { type: String, trim: true, default: "", maxlength: 400 },
    status: {
      type: String,
      enum: ["open", "boarding", "full", "departed", "cancelled"],
      default: "open",
      index: true,
    },
    createdBy: { type: String, trim: true, default: "", maxlength: 64, index: true },
    ownerRole: { type: String, trim: true, default: "", maxlength: 40 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
travelVehicleSchema.index({ status: 1, departureAt: 1 }, { name: "travel_vehicle_active" });
travelVehicleSchema.index({ createdBy: 1, departureAt: -1 }, { name: "travel_vehicle_owner" });
const TravelVehicle = mongoose.model("TravelVehicle", travelVehicleSchema);

const userRoleConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 48,
      index: true,
    },
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 48,
      index: true,
    },
    signupLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: 220,
    },
    badge: {
      type: String,
      trim: true,
      default: "",
      maxlength: 20,
    },
    showOnSignup: {
      type: Boolean,
      default: true,
      index: true,
    },
    signupProfileMode: {
      type: String,
      enum: ["student", "department", "lecturer", "experience", "simple"],
      default: "simple",
    },
    permissions: {
      type: [String],
      default: [],
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    active: {
      type: Boolean,
      default: true,
      index: true,
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
    updatedBy: {
      type: String,
      trim: true,
      default: "",
      maxlength: 64,
    },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
userRoleConfigSchema.index({ active: 1, showOnSignup: 1, sortOrder: 1 }, { name: "user_role_signup_order" });
const UserRoleConfig = mongoose.model("UserRoleConfig", userRoleConfigSchema);

const travelBookingSchema = new mongoose.Schema(
  {
    vehicleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TravelVehicle",
      required: true,
      index: true,
    },
    passengerUsername: { type: String, required: true, trim: true, index: true },
    passengerPhone: { type: String, trim: true, default: "", maxlength: 30 },
    seatsCount: { type: Number, required: true, min: 1, max: 14, default: 1 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ["mpesa_till", "mpesa_paybill", "mpesa_phone", "cash"],
      default: "mpesa_till",
    },
    paymentRef: { type: String, trim: true, default: "", maxlength: 40 },
    paymentStatus: {
      type: String,
      enum: ["pending", "submitted", "verified", "cancelled"],
      default: "pending",
      index: true,
    },
    bookingStatus: {
      type: String,
      enum: ["confirmed", "pending", "cancelled"],
      default: "pending",
      index: true,
    },
    note: { type: String, trim: true, default: "", maxlength: 240 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
travelBookingSchema.index({ passengerUsername: 1, createdAt: -1 }, { name: "travel_booking_user" });
travelBookingSchema.index({ vehicleId: 1, bookingStatus: 1 }, { name: "travel_booking_vehicle" });
const TravelBooking = mongoose.model("TravelBooking", travelBookingSchema);

const userStatusSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, index: true },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png" },
    targetType: {
      type: String,
      enum: ["user", "group"],
      default: "user",
      index: true,
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group",
      default: null,
      index: true,
    },
    groupName: { type: String, default: "", trim: true },
    postedBy: { type: String, default: "", trim: true },
    text: { type: String, default: "", trim: true, maxlength: 500 },
    mediaUrl: { type: String, default: "" },
    bgTheme: {
      type: String,
      enum: ["midnight-cyan", "plum-crimson", "emerald-depths", "solar-amber", "obsidian-neon"],
      default: "midnight-cyan",
    },
    viewers: { type: [String], default: [] },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: true,
    },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
userStatusSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: "user_status_ttl" });
userStatusSchema.index({ username: 1, createdAt: -1 }, { name: "user_status_author_created" });
userStatusSchema.index({ targetType: 1, groupId: 1, expiresAt: 1 }, { name: "group_status_lookup" });
const UserStatus = mongoose.model("UserStatus", userStatusSchema);

const studyFileSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    slug: { type: String, required: true, trim: true, maxlength: 120, index: true },
    description: { type: String, default: "", trim: true, maxlength: 1200 },
    unitCode: { type: String, default: "", trim: true, maxlength: 32, index: true },
    semester: { type: String, default: "", trim: true, maxlength: 40 },
    tags: { type: [String], default: [] },
    originalFileName: { type: String, required: true, trim: true, maxlength: 220 },
    safeFileName: { type: String, required: true, trim: true, maxlength: 220 },
    extension: { type: String, required: true, trim: true, lowercase: true, maxlength: 12, index: true },
    fileCategory: {
      type: String,
      enum: ["pdf", "doc", "ppt", "sheet", "text", "other"],
      default: "other",
      index: true,
    },
    fileTypeLabel: { type: String, required: true, trim: true, maxlength: 16 },
    mimeType: { type: String, required: true, trim: true, maxlength: 140 },
    sizeBytes: { type: Number, required: true, min: 1 },
    fileUrl: { type: String, required: true, trim: true, maxlength: 1000 },
    imagekitFileId: { type: String, default: "", trim: true, maxlength: 160 },
    owner: { type: String, required: true, trim: true, index: true },
    ownerAvatar: { type: String, default: "/Assets/media/defaultProfile.png", trim: true },
    ownerRole: { type: String, default: "Student", trim: true, maxlength: 40 },
    sourceType: {
      type: String,
      enum: ["lecturer", "official", "class_rep", "student"],
      default: "student",
      index: true,
    },
    resourceType: {
      type: String,
      enum: [
        "class_notes",
        "past_paper",
        "lecture_slides",
        "assignment",
        "cat_prep",
        "lab_manual",
        "marking_scheme",
        "syllabus",
        "revision_guide",
        "other",
      ],
      default: "class_notes",
      index: true,
    },
    visibility: {
      type: String,
      enum: ["course_year", "course", "public"],
      default: "course_year",
      index: true,
    },
    course: { type: String, default: "", trim: true, maxlength: 120 },
    courseNormalized: { type: String, default: "", trim: true, lowercase: true, maxlength: 120, index: true },
    year: { type: String, default: "", trim: true, maxlength: 32 },
    yearNormalized: { type: String, default: "", trim: true, lowercase: true, maxlength: 32, index: true },
    institution: { type: String, default: "", trim: true, maxlength: 140 },
    downloadsCount: { type: Number, default: 0, min: 0 },
    savedBy: { type: [String], default: [], index: true },
    likesCount: { type: Number, default: 0, min: 0 },
    likedBy: { type: [String], default: [] },
    commentsCount: { type: Number, default: 0, min: 0 },
    marketingNotifiedAt: { type: Date, default: null, index: true },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
studyFileSchema.index(
  { visibility: 1, courseNormalized: 1, yearNormalized: 1, createdAt: -1 },
  { name: "study_file_scope_created" },
);
studyFileSchema.index({ owner: 1, createdAt: -1 }, { name: "study_file_owner_created" });
studyFileSchema.index({ sourceType: 1, createdAt: -1 }, { name: "study_file_source_created" });
studyFileSchema.index({ downloadsCount: -1, createdAt: -1 }, { name: "study_file_popular" });
const StudyFile = mongoose.model("StudyFile", studyFileSchema);

const studyFileCommentSchema = new mongoose.Schema(
  {
    fileId: { type: mongoose.Schema.Types.ObjectId, ref: "StudyFile", required: true, index: true },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: "StudyFileComment", default: null, index: true },
    replyToAuthor: { type: String, default: "", trim: true, maxlength: 80 },
    author: { type: String, required: true, trim: true, index: true },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png", trim: true },
    sourceType: {
      type: String,
      enum: ["lecturer", "official", "class_rep", "student"],
      default: "student",
    },
    text: { type: String, required: true, trim: true, maxlength: 600 },
    likedBy: { type: [String], default: [] },
    likesCount: { type: Number, default: 0, min: 0 },
    isPinned: { type: Boolean, default: false },
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
studyFileCommentSchema.index({ fileId: 1, parentId: 1, createdAt: 1 }, { name: "study_file_comment_thread" });
const StudyFileComment = mongoose.model("StudyFileComment", studyFileCommentSchema);

const pushDeliveryLogSchema = new mongoose.Schema(
  {
    type: { type: String, default: "msg", trim: true, maxlength: 24, index: true },
    title: { type: String, default: "", trim: true, maxlength: 160 },
    message: { type: String, default: "", trim: true, maxlength: 260 },
    redirectUrl: { type: String, default: "", trim: true, maxlength: 300 },
    isHeadsUp: { type: Boolean, default: false },
    totalTokens: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    failureCount: { type: Number, default: 0, min: 0 },
    staleCount: { type: Number, default: 0, min: 0 },
    androidTargeted: { type: Number, default: 0, min: 0 },
    androidDelivered: { type: Number, default: 0, min: 0 },
    androidFailed: { type: Number, default: 0, min: 0 },
    webTargeted: { type: Number, default: 0, min: 0 },
    webDelivered: { type: Number, default: 0, min: 0 },
    webFailed: { type: Number, default: 0, min: 0 },
    unknownDelivered: { type: Number, default: 0, min: 0 },
    unknownFailed: { type: Number, default: 0, min: 0 },
    errorSummary: { type: String, default: "", trim: true, maxlength: 200 },
    androidErrorSummary: { type: String, default: "", trim: true, maxlength: 240 },
    webErrorSummary: { type: String, default: "", trim: true, maxlength: 240 },
    errorBreakdown: { type: [String], default: [] },
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 },
  },
  { strict: true, strictQuery: true },
);
pushDeliveryLogSchema.index({ createdAt: -1 }, { name: "push_log_created_desc" });
const PushDeliveryLog = mongoose.model("PushDeliveryLog", pushDeliveryLogSchema);

const adminCredentialSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, required: true, unique: true, default: "primary" },
    username: { type: String, required: true, trim: true, maxlength: 64 },
    passwordHash: { type: String, required: true },
    claimedByIp: { type: String, default: "", trim: true, maxlength: 64 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
const AdminCredential = mongoose.model("AdminCredential", adminCredentialSchema);

const adminUserSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, maxlength: 40 },
    usernameLower: { type: String, required: true, unique: true, index: true, trim: true, lowercase: true, maxlength: 40 },
    displayName: { type: String, default: "", trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true, select: false },
    level: {
      type: String,
      enum: ["Viewer", "Analyst", "Support", "Moderator", "Operator", "Super Admin", "Custom"],
      default: "Viewer",
    },
    permissions: { type: [String], default: [] },
    isActive: { type: Boolean, default: true, index: true },
    tokenVersion: { type: Number, default: 1, min: 1 },
    notes: { type: String, default: "", trim: true, maxlength: 240 },
    createdBy: { type: String, default: "admin", trim: true, maxlength: 64 },
    lastLogin: { type: Date, default: null },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
const AdminUser = mongoose.model("AdminUser", adminUserSchema);

const adminAuditChangeSchema = new mongoose.Schema(
  {
    field: { type: String, required: true, trim: true, maxlength: 80, immutable: true },
    before: { type: mongoose.Schema.Types.Mixed, default: null, immutable: true },
    after: { type: mongoose.Schema.Types.Mixed, default: null, immutable: true },
  },
  { _id: false },
);

const adminAuditLogSchema = new mongoose.Schema(
  {
    event: { type: String, required: true, trim: true, maxlength: 64, index: true, immutable: true },
    actor: { type: String, default: "anonymous", trim: true, maxlength: 64, immutable: true },
    ip: { type: String, default: "unknown", trim: true, maxlength: 64, immutable: true },
    status: { type: String, enum: ["ok", "denied", "error"], default: "ok", immutable: true },
    collectionName: { type: String, default: "", trim: true, maxlength: 64, immutable: true },
    documentId: { type: String, default: "", trim: true, maxlength: 64, immutable: true },
    changes: { type: [adminAuditChangeSchema], default: [], immutable: true },
    detail: { type: String, default: "", trim: true, maxlength: 500, immutable: true },
    createdAt: { type: Date, default: Date.now, immutable: true },
  },
  { strict: true, strictQuery: true },
);

const systemDiagnosticLogSchema = new mongoose.Schema(
  {
    level: {
      type: String,
      enum: ["info", "warn", "error", "fatal"],
      default: "warn",
      index: true,
    },
    category: {
      type: String,
      enum: ["r2", "upload", "transcode", "fallback", "fatal", "system"],
      default: "system",
      index: true,
    },
    event: { type: String, required: true, trim: true, maxlength: 80, index: true },
    message: { type: String, default: "", trim: true, maxlength: 650 },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now, expires: 14 * 24 * 60 * 60, index: true },
  },
  { strict: true, strictQuery: true },
);
systemDiagnosticLogSchema.index({ category: 1, level: 1, createdAt: -1 });
const SystemDiagnosticLog = mongoose.model("SystemDiagnosticLog", systemDiagnosticLogSchema);

const r2MigrationItemSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 256 },
    collectionName: { type: String, required: true, trim: true, maxlength: 64 },
    docId: { type: String, required: true, trim: true, maxlength: 64 },
    field: { type: String, required: true, trim: true, maxlength: 64 },
    index: { type: Number, default: null },
    sourceUrl: { type: String, required: true, trim: true, maxlength: 2048 },
    r2KeyPreview: { type: String, default: "", trim: true, maxlength: 1024 },
    priority: { type: String, enum: ["video", "image"], default: "image" },
    kind: { type: String, enum: ["reel_video", "image", "file"], default: "image" },
    label: { type: String, default: "", trim: true, maxlength: 256 },
    attempts: { type: Number, default: 0, min: 0 },
    failedStage: { type: String, default: "", trim: true, maxlength: 64 },
    lastError: { type: String, default: "", trim: true, maxlength: 1000 },
    lastAttemptAt: { type: Date, default: null },
  },
  { _id: false },
);

const r2MigrationLogSchema = new mongoose.Schema(
  {
    id: { type: String, default: "", trim: true, maxlength: 64 },
    time: { type: String, default: "", trim: true, maxlength: 32 },
    timestamp: { type: Date, default: Date.now },
    priority: { type: String, enum: ["video", "image"], default: "image" },
    label: { type: String, default: "", trim: true, maxlength: 256 },
    collectionName: { type: String, default: "", trim: true, maxlength: 64 },
    docId: { type: String, default: "", trim: true, maxlength: 64 },
    itemId: { type: String, default: "", trim: true, maxlength: 256 },
    r2Key: { type: String, default: "", trim: true, maxlength: 1024 },
    newUrl: { type: String, default: "", trim: true, maxlength: 2048 },
    tiers: { type: [String], default: [] },
    status: { type: String, enum: ["success", "failed", "cancelled", "skipped"], default: "success" },
    ok: { type: Boolean, default: false },
    stage: { type: String, default: "", trim: true, maxlength: 64 },
    error: { type: String, default: "", trim: true, maxlength: 1000 },
    durationMs: { type: Number, default: 0, min: 0 },
    bytes: { type: Number, default: 0, min: 0 },
    rolledBack: { type: Boolean, default: false },
  },
  { _id: false },
);

const r2MigrationStageEventSchema = new mongoose.Schema(
  {
    time: { type: String, default: "", trim: true, maxlength: 32 },
    stage: { type: String, default: "", trim: true, maxlength: 64 },
    message: { type: String, default: "", trim: true, maxlength: 400 },
  },
  { _id: false },
);

const r2MigrationJobSchema = new mongoose.Schema(
  {
    singletonKey: { type: String, required: true, unique: true, default: "primary" },
    status: {
      type: String,
      enum: ["idle", "running", "cancelling", "cancelled", "completed", "completed_with_errors", "interrupted"],
      default: "idle",
      index: true,
    },
    mode: { type: String, enum: ["batch", "retry_all", "retry_item", "idle"], default: "idle" },
    actor: { type: String, default: "", trim: true, maxlength: 64 },
    priority: { type: String, enum: ["all", "videos", "images"], default: "all" },
    batchSize: { type: Number, default: 25, min: 1, max: 50 },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    totalCount: { type: Number, default: 0, min: 0 },
    completedCount: { type: Number, default: 0, min: 0 },
    successCount: { type: Number, default: 0, min: 0 },
    failedCount: { type: Number, default: 0, min: 0 },
    skippedCount: { type: Number, default: 0, min: 0 },
    cancelledCount: { type: Number, default: 0, min: 0 },
    currentIndex: { type: Number, default: 0, min: 0 },
    currentItem: { type: r2MigrationItemSchema, default: null },
    currentStage: { type: String, default: "idle", trim: true, maxlength: 64 },
    currentStageLabel: { type: String, default: "Idle", trim: true, maxlength: 200 },
    currentPercent: { type: Number, default: 0, min: 0, max: 100 },
    currentBytesDone: { type: Number, default: 0, min: 0 },
    currentBytesTotal: { type: Number, default: 0, min: 0 },
    currentDetail: { type: String, default: "", trim: true, maxlength: 400 },
    currentStartedAt: { type: Date, default: null },
    cancelRequested: { type: Boolean, default: false },
    statusMessage: { type: String, default: "Ready to start migration.", trim: true, maxlength: 400 },
    stageEvents: { type: [r2MigrationStageEventSchema], default: [] },
    queue: { type: [r2MigrationItemSchema], default: [] },
    failedItems: { type: [r2MigrationItemSchema], default: [] },
    logs: { type: [r2MigrationLogSchema], default: [] },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
const R2MigrationJob = mongoose.model("R2MigrationJob", r2MigrationJobSchema);
adminAuditLogSchema.index({ createdAt: -1 }, { name: "admin_audit_created_desc" });

function rejectAuditMutation() {
  return Promise.reject(new Error("AdminAuditLog is append-only and read-only."));
}
for (const hook of [
  "updateOne",
  "updateMany",
  "findOneAndUpdate",
  "findByIdAndUpdate",
  "replaceOne",
  "findOneAndReplace",
  "deleteOne",
  "deleteMany",
  "findOneAndDelete",
  "findByIdAndDelete",
]) {
  adminAuditLogSchema.pre(hook, rejectAuditMutation);
}
adminAuditLogSchema.pre("save", function guardAuditSave() {
  if (!this.isNew) {
    throw new Error("AdminAuditLog records cannot be modified once created.");
  }
});

const AdminAuditLog = mongoose.model("AdminAuditLog", adminAuditLogSchema);

const institutionGallerySubSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 1000 },
    caption: { type: String, default: "", trim: true, maxlength: 180 },
    category: {
      type: String,
      enum: ["Campus", "Library", "Academics", "Hostels", "Sports", "Culture"],
      default: "Campus",
    },
    uploadedBy: { type: String, default: "", trim: true, maxlength: 80 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const institutionCabinetSubSchema = new mongoose.Schema(
  {
    username: { type: String, default: "", trim: true, maxlength: 80 },
    fullName: { type: String, required: true, trim: true, maxlength: 90 },
    roleTitle: { type: String, required: true, trim: true, maxlength: 80 },
    portfolio: { type: String, default: "", trim: true, maxlength: 120 },
    bio: { type: String, default: "", trim: true, maxlength: 320 },
    contact: { type: String, default: "", trim: true, maxlength: 120 },
    verified: { type: Boolean, default: true },
  },
  { _id: true },
);

const institutionFacultySubSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    deanOrRep: { type: String, default: "", trim: true, maxlength: 90 },
    highlight: { type: String, default: "", trim: true, maxlength: 220 },
  },
  { _id: true },
);

const institutionClubSubSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, default: "Academic", trim: true, maxlength: 60 },
    schedule: { type: String, default: "", trim: true, maxlength: 120 },
    leadUsername: { type: String, default: "", trim: true, maxlength: 80 },
  },
  { _id: true },
);

const institutionTraditionSubSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 100 },
    term: { type: String, default: "", trim: true, maxlength: 60 },
    description: { type: String, default: "", trim: true, maxlength: 300 },
  },
  { _id: true },
);

const institutionHighlightSubSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    value: { type: String, required: true, trim: true, maxlength: 80 },
    detail: { type: String, default: "", trim: true, maxlength: 160 },
  },
  { _id: true },
);

const institutionPresidentApplicationSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, trim: true, maxlength: 80 },
    roleClaim: { type: String, default: "Student Union President", trim: true, maxlength: 80 },
    manifesto: { type: String, required: true, trim: true, maxlength: 800 },
    contact: { type: String, default: "", trim: true, maxlength: 140 },
    evidenceNote: { type: String, default: "", trim: true, maxlength: 300 },
    status: {
      type: String,
      enum: ["pending", "approved", "rejected"],
      default: "pending",
    },
    submittedAt: { type: Date, default: Date.now },
    reviewedBy: { type: String, default: "", trim: true, maxlength: 80 },
    reviewedAt: { type: Date, default: null },
  },
  { _id: true },
);

const institutionProfileSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 120, index: true },
    name: { type: String, required: true, trim: true, maxlength: 140, index: true },
    shortName: { type: String, default: "", trim: true, maxlength: 24 },
    aliases: { type: [String], default: [], index: true },
    institutionType: { type: String, default: "University", trim: true, maxlength: 60 },
    foundedYear: { type: String, default: "", trim: true, maxlength: 16 },
    location: {
      city: { type: String, default: "", trim: true, maxlength: 80 },
      county: { type: String, default: "", trim: true, maxlength: 80 },
      campusAddress: { type: String, default: "", trim: true, maxlength: 160 },
      country: { type: String, default: "Kenya", trim: true, maxlength: 60 },
    },
    website: { type: String, default: "", trim: true, maxlength: 260 },
    email: { type: String, default: "", trim: true, maxlength: 140 },
    phone: { type: String, default: "", trim: true, maxlength: 60 },
    motto: { type: String, default: "", trim: true, maxlength: 200 },
    tagline: { type: String, default: "", trim: true, maxlength: 260 },
    overview: { type: String, default: "", trim: true, maxlength: 3000 },
    anthemOrTradition: { type: String, default: "", trim: true, maxlength: 1000 },
    verified: { type: Boolean, default: false, index: true },

    // Office of the President & Student Governance
    presidentUsername: { type: String, default: "", trim: true, maxlength: 80, index: true },
    presidentTitle: { type: String, default: "Student Union President", trim: true, maxlength: 80 },
    presidentTerm: { type: String, default: "2025/2026", trim: true, maxlength: 40 },
    presidentMessage: { type: String, default: "", trim: true, maxlength: 1600 },
    presidentMessageAt: { type: Date, default: null },
    officeLocation: { type: String, default: "", trim: true, maxlength: 120 },
    officeEmail: { type: String, default: "", trim: true, maxlength: 140 },
    cabinet: { type: [institutionCabinetSubSchema], default: [] },
    presidentApplications: { type: [institutionPresidentApplicationSchema], default: [] },

    // Visuals & Aura Customization
    crestUrl: { type: String, default: "/Assets/institutions/collegiate-crest-default.jpg", trim: true, maxlength: 1000 },
    coverUrl: { type: String, default: "/Assets/institutions/campus-quad-hero.jpg", trim: true, maxlength: 1000 },
    gallery: { type: [institutionGallerySubSchema], default: [] },
    aura: {
      preset: {
        type: String,
        enum: ["archival-paper", "royal-lapis", "midnight-obsidian", "botanical-sage", "sunset-bronze", "custom"],
        default: "archival-paper",
      },
      primaryColor: { type: String, default: "#1E3A5F", trim: true, maxlength: 16 },
      accentColor: { type: String, default: "#B45309", trim: true, maxlength: 16 },
      surfaceTone: {
        type: String,
        enum: ["light", "warm", "dark", "tinted"],
        default: "warm",
      },
      heroLayout: {
        type: String,
        enum: ["editorial-split", "cinematic-full", "monograph-crest"],
        default: "editorial-split",
      },
      displayFont: {
        type: String,
        enum: ["playfair", "cormorant", "fraunces", "cinzel"],
        default: "playfair",
      },
      textureStyle: {
        type: String,
        enum: ["hairline", "glow-mesh", "grain"],
        default: "glow-mesh",
      },
      auraIntensity: {
        type: String,
        enum: ["subtle", "vibrant", "monumental"],
        default: "vibrant",
      },
      heroBadgeText: { type: String, default: "", trim: true, maxlength: 60 },
      showLiveStats: { type: Boolean, default: true },
      showDirectory: { type: Boolean, default: true },
      showFiles: { type: Boolean, default: true },
      showArenas: { type: Boolean, default: true },
      showClubs: { type: Boolean, default: true },
    },

    // Campus Showcase Modules
    faculties: { type: [institutionFacultySubSchema], default: [] },
    clubs: { type: [institutionClubSubSchema], default: [] },
    traditions: { type: [institutionTraditionSubSchema], default: [] },
    highlights: { type: [institutionHighlightSubSchema], default: [] },
    applauseCount: { type: Number, default: 0, min: 0 },
    applaudedBy: { type: [String], default: [] },
    updatedBy: { type: String, default: "", trim: true, maxlength: 80 },
    lastCustomizedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
const InstitutionProfile = mongoose.model("InstitutionProfile", institutionProfileSchema);

const notificationVariantSubSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    body: { type: String, required: true, trim: true, maxlength: 360 },
    bannerImage: { type: String, default: "", trim: true, maxlength: 1000 },
  },
  { _id: false },
);

const notificationUnitSchema = new mongoose.Schema(
  {
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 80,
      index: true,
    },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", trim: true, maxlength: 260 },
    unitKey: {
      type: String,
      enum: ["tmt", "sit", "arenas", "posts", "reels", "files", "jobs", "mabs", "chats", "topics", "custom"],
      default: "custom",
      index: true,
    },
    contextType: {
      type: String,
      enum: ["none", "tmt_dinner", "tmt_sit", "arena_spotlight", "posts_or_reels", "study_files", "jobs_mabs", "topics_prompt"],
      default: "none",
    },
    enabled: { type: Boolean, default: true, index: true },

    // Banner image ("image burner") + target path
    bannerImage: {
      type: String,
      default: "/Assets/media/MMUNlogo_production.png",
      trim: true,
      maxlength: 1000,
    },
    redirectUrl: { type: String, default: "/notics", trim: true, maxlength: 240 },

    // In-app Notics integration metadata
    alsoSaveInAppNotic: { type: Boolean, default: true },
    noticGroup: { type: String, enum: ["activity", "social"], default: "activity" },
    noticChannel: {
      type: String,
      enum: ["posts", "messages", "arenas", "nounces", "notics"],
      default: "notics",
    },
    kindLabel: { type: String, default: "Campus Update", trim: true, maxlength: 60 },
    catchyTag: { type: String, default: "UPDATE:", trim: true, maxlength: 32 },
    ctaLabel: { type: String, default: "Open", trim: true, maxlength: 40 },
    isHeadsUp: { type: Boolean, default: true },
    bypassQuietHours: { type: Boolean, default: false },

    // Rotating message variations (20 seeded by default, editable by admin)
    variants: { type: [notificationVariantSubSchema], default: [] },
    lastVariantIndex: { type: Number, default: -1 },
    recentVariantIndices: { type: [Number], default: [] },

    // Target durations & cadence (Africa/Nairobi EAT)
    scheduleMode: {
      type: String,
      enum: ["daily_times", "interval"],
      default: "daily_times",
    },
    dailyTimesEat: { type: [String], default: ["12:00"] },
    intervalHours: { type: Number, default: 6, min: 1, max: 168 },
    activeStartHourEat: { type: Number, default: 8, min: 0, max: 23 },
    activeEndHourEat: { type: Number, default: 21, min: 0, max: 23 },
    activeDays: { type: [Number], default: [0, 1, 2, 3, 4, 5, 6] },
    cooldownHours: { type: Number, default: 10, min: 0, max: 168 },
    skipActiveMinutes: { type: Number, default: 15, min: 0, max: 1440 },

    // Dynamic audience targeting
    targetAudience: {
      roles: { type: [String], default: [] },
      years: { type: [String], default: [] },
      courses: { type: [String], default: [] },
      institutions: { type: [String], default: [] },
      genders: { type: [String], default: [] },
      usernames: { type: [String], default: [] },
      inactiveHoursMin: { type: Number, default: 0, min: 0, max: 720 },
    },

    // Lightweight adaptive scheduler tracking
    nextRunAt: { type: Date, default: null, index: true },
    lastRunAt: { type: Date, default: null },
    lastRunStatus: { type: String, default: "", trim: true, maxlength: 160 },
    lastVariantTitle: { type: String, default: "", trim: true, maxlength: 140 },
    totalRuns: { type: Number, default: 0, min: 0 },
    totalPushed: { type: Number, default: 0, min: 0 },
    updatedBy: { type: String, default: "system", trim: true, maxlength: 64 },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
notificationUnitSchema.index({ enabled: 1, nextRunAt: 1 }, { name: "notif_unit_due_idx" });
const NotificationUnit = mongoose.model("NotificationUnit", notificationUnitSchema);

const aiNotificationTemplatePoolSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 48,
      index: true,
    },
    label: { type: String, default: "", trim: true, maxlength: 80 },
    allowedMarkers: { type: [String], default: [] },
    templates: {
      type: [
        {
          _id: false,
          title: { type: String, required: true, trim: true, maxlength: 90 },
          body: { type: String, required: true, trim: true, maxlength: 180 },
        },
      ],
      default: [],
    },
    provider: {
      type: String,
      enum: ["cloudflare", "groq", "fallback"],
      default: "fallback",
      index: true,
    },
    model: { type: String, default: "", trim: true, maxlength: 120 },
    lastError: { type: String, default: "", trim: true, maxlength: 240 },
    cursorIndex: { type: Number, default: 0, min: 0 },
    generatedAt: { type: Date, default: Date.now },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
aiNotificationTemplatePoolSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "ai_notif_pool_ttl" },
);
const AiNotificationTemplatePool = mongoose.model(
  "AiNotificationTemplatePool",
  aiNotificationTemplatePoolSchema,
);

const reminderDispatchLogSchema = new mongoose.Schema(
  {
    dedupKey: { type: String, required: true, unique: true, trim: true, maxlength: 180 },
    sourceType: {
      type: String,
      enum: ["announcement", "arena", "timetable", "job", "mabs", "tmt"],
      required: true,
      index: true,
    },
    sourceId: { type: String, required: true, trim: true, maxlength: 64 },
    category: { type: String, required: true, trim: true, maxlength: 48 },
    stage: { type: String, required: true, trim: true, maxlength: 40 },
    templateProvider: {
      type: String,
      enum: ["cloudflare", "groq", "fallback"],
      default: "fallback",
    },
    recipientsCount: { type: Number, default: 0, min: 0 },
    sentCount: { type: Number, default: 0, min: 0 },
    headlinePreview: { type: String, default: "", trim: true, maxlength: 160 },
    dispatchedAt: { type: Date, default: Date.now, index: true },
    expiresAt: {
      type: Date,
      required: true,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    },
  },
  { strict: true, strictQuery: true },
);
reminderDispatchLogSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "reminder_dispatch_ttl" },
);
const ReminderDispatchLog = mongoose.model(
  "ReminderDispatchLog",
  reminderDispatchLogSchema,
);

const topicBlockSubSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    lineNumber: { type: Number, required: true, min: 1 },
    type: {
      type: String,
      enum: ["heading", "subheading", "text", "quote", "image", "video", "divider"],
      default: "text",
    },
    content: { type: String, default: "", trim: true, maxlength: 6000 },
    mediaUrl: { type: String, default: "", trim: true, maxlength: 1000 },
    caption: { type: String, default: "", trim: true, maxlength: 300 },
  },
  { _id: false },
);

const topicContributionSubSchema = new mongoose.Schema(
  {
    authorUsername: { type: String, required: true, trim: true, maxlength: 80 },
    authorAvatar: { type: String, default: "/Assets/media/defaultProfile.png", trim: true },
    refLineNumber: { type: Number, default: null, min: 1 },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    imageUrl: { type: String, default: "", trim: true, maxlength: 1000 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true },
);

const topicSectionLikeSubSchema = new mongoose.Schema(
  {
    count: { type: Number, default: 0, min: 0 },
    likedBy: { type: [String], default: [] },
  },
  { _id: false },
);

const topicSchema = new mongoose.Schema(
  {
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", default: null, index: true },
    authorUsername: { type: String, required: true, trim: true, index: true },
    authorAvatar: { type: String, default: "/Assets/media/chalk-4829602_1280.jpg", trim: true },
    authorCourse: { type: String, default: "", trim: true, maxlength: 120 },
    authorInstitution: { type: String, default: "", trim: true, maxlength: 140 },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    slug: { type: String, default: "topic", trim: true, maxlength: 160, index: true },
    summary: { type: String, default: "", trim: true, maxlength: 400 },
    coverImage: { type: String, default: "", trim: true, maxlength: 1000 },
    tags: { type: [String], default: [] },
    status: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
      index: true,
    },
    publishedAt: { type: Date, default: null, index: true },
    viewsCount: { type: Number, default: 0, min: 0 },
    likesCount: { type: Number, default: 0, min: 0 },
    likedBy: { type: [String], default: [] },
    blocks: { type: [topicBlockSubSchema], default: [] },
    sectionLikes: { type: Map, of: topicSectionLikeSubSchema, default: {} },
    additionsCount: { type: Number, default: 0, min: 0 },
    // Legacy embedded contributions kept temporarily for automatic one-time migration into TopicAddition docs
    contributions: { type: [topicContributionSubSchema], default: [] },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
topicSchema.index({ authorUsername: 1, status: 1, updatedAt: -1 }, { name: "topic_author_status_updated" });
topicSchema.index({ status: 1, publishedAt: -1 }, { name: "topic_published_feed" });
const Topic = mongoose.model("Topic", topicSchema);

// Standalone document model for Topic additions & nested reply chains (up to 3 levels: depth 0, 1, 2)
const topicAdditionSchema = new mongoose.Schema(
  {
    topicId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Topic",
      required: true,
      index: true,
    },
    sectionId: { type: String, required: true, trim: true, maxlength: 64, index: true },
    sectionNumber: { type: Number, default: null, min: 1, index: true },
    parentAdditionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TopicAddition",
      default: null,
      index: true,
    },
    depth: { type: Number, default: 0, min: 0, max: 2 },
    authorId: { type: mongoose.Schema.Types.ObjectId, ref: "Users", default: null },
    authorUsername: { type: String, required: true, trim: true, maxlength: 80, index: true },
    authorAvatar: { type: String, default: "/Assets/media/chalk-4829602_1280.jpg", trim: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    imageUrl: { type: String, default: "", trim: true, maxlength: 1000 },
    likesCount: { type: Number, default: 0, min: 0 },
    likedBy: { type: [String], default: [] },
    repliesCount: { type: Number, default: 0, min: 0 },
    legacyContribId: { type: String, default: "", trim: true, index: true },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
topicAdditionSchema.index(
  { topicId: 1, sectionId: 1, parentAdditionId: 1, createdAt: -1 },
  { name: "topic_addition_section_chain" },
);
topicAdditionSchema.index(
  { parentAdditionId: 1, createdAt: 1 },
  { name: "topic_addition_replies" },
);
const TopicAddition = mongoose.model("TopicAddition", topicAdditionSchema);

const coinTransactionSchema = new mongoose.Schema(
  {
    reference: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    username: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ["purchase", "spend_interest", "spend_dm_unlock", "grant"],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["pending", "success", "failed"],
      default: "pending",
      index: true,
    },
    provider: {
      type: String,
      enum: ["paystack", "internal"],
      default: "internal",
    },
    packageId: { type: String, default: "", trim: true },
    coinsDelta: { type: Number, required: true },
    amountMinor: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "KES", trim: true, uppercase: true },
    targetUser: { type: String, default: "", trim: true },
    meta: { type: mongoose.Schema.Types.Mixed, default: {} },
    creditedAt: { type: Date, default: null },
    lastVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
coinTransactionSchema.index({ username: 1, createdAt: -1 }, { name: "coin_tx_user_recent" });
const CoinTransaction = mongoose.model("CoinTransaction", coinTransactionSchema);

const coinConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "default",
      trim: true,
    },
    currency: { type: String, default: "KES", trim: true, uppercase: true },
    interestCostCoins: { type: Number, default: 1, min: 0, max: 1000 },
    dmUnlockCostCoins: { type: Number, default: 3, min: 0, max: 1000 },
    initialFreeInterests: { type: Number, default: 5, min: 0, max: 500 },
    dailyFreeInterests: { type: Number, default: 1, min: 0, max: 100 },
    initialFreeNewContacts: { type: Number, default: 1, min: 0, max: 100 },
    dailyFreeNewContacts: { type: Number, default: 0, min: 0, max: 100 },
    packages: {
      type: [
        new mongoose.Schema(
          {
            id: { type: String, required: true, trim: true },
            name: { type: String, required: true, trim: true },
            coins: { type: Number, required: true, min: 1 },
            amountMajor: { type: Number, required: true, min: 1 },
            amountMinor: { type: Number, required: true, min: 100 },
            badge: { type: String, default: "", trim: true },
            tagline: { type: String, default: "", trim: true },
            active: { type: Boolean, default: true },
            sortOrder: { type: Number, default: 0 },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    paymentSecretKeyEnc: { type: String, default: "" },
    paymentSecretKeyHint: { type: String, default: "" },
    paymentPublicKey: { type: String, default: "", trim: true },
    callbackUrl: { type: String, default: "", trim: true },
    updatedBy: { type: String, default: "", trim: true },
  },
  { timestamps: true, strict: true, strictQuery: true },
);
const CoinConfig = mongoose.model("CoinConfig", coinConfigSchema);

export {
  userModel,
  Messages,
  interests,
  comments,
  followers,
  settings,
  Posts,
  postComments,
  Group,
  groupMessages,
  CallHistory,
  Announcement,
  AnnouncementComment,
  Announcer,
  NoticsSubscription,
  Notic,
  notics,
  NoticPreference,
  Arena,
  Timetable,
  feedback,
  Application,
  JobListing,
  MabsListing,
  TmtPost,
  TmtRating,
  TmtQuickOption,
  TravelVehicle,
  TravelBooking,
  UserStatus,
  StudyFile,
  StudyFileComment,
  PushDeliveryLog,
  AdminCredential,
  AdminUser,
  AdminAuditLog,
  SystemDiagnosticLog,
  InstitutionProfile,
  NotificationUnit,
  R2MigrationJob,
  AiNotificationTemplatePool,
  ReminderDispatchLog,
  Topic,
  TopicAddition,
  UserRoleConfig,
  CoinTransaction,
  CoinConfig,
  SavedChatMedia,
};
