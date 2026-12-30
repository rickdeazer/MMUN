import crypto from "crypto";
import fs from "fs";
import path from "path";
import mongoose from "mongoose";
import {
  AdminAuditLog,
  Announcement,
  Application,
  Arena,
  Group,
  InstitutionProfile,
  JobListing,
  MabsListing,
  Messages,
  Notic,
  NotificationUnit,
  Posts,
  R2MigrationJob,
  StudyFile,
  Timetable,
  TmtPost,
  UserStatus,
  groupMessages,
  userModel,
} from "../../models/models.js";
import { createRateLimiter, getClientIp } from "../../middlewares/rateLimiter.js";
import {
  deleteFromR2,
  diagnoseR2Config,
  downloadImageKitMediaToFile,
  extractImageKitPathInfo,
  getR2KeyUrl,
  getR2PublicBaseUrl,
  headR2Object,
  isAllowedImageKitUrl,
  isR2Configured,
  rewriteImageKitUrlToR2,
  uploadFileToR2,
} from "../r2Storage.js";
import { transcodeInputToAdaptiveHls } from "../videoStreamingController.js";

const IMAGEKIT_URL_REGEX = /https?:\/\/[^/\s"']*imagekit\.io\/[^\s"']+/i;
const VIDEO_EXT_REGEX = /\.(mp4|mov|webm|m4v|mkv|avi|3gp|m3u8)(\?|#|$)/i;
const MIGRATION_TMP_DIR = path.resolve(process.cwd(), "uploads", "r2-migration-tmp");

export const r2MigrationLimiter = createRateLimiter({
  name: "admin_r2_migration",
  capacity: 150,
  refillTokens: 150,
  refillIntervalMs: 60 * 1000,
  methods: ["POST", "PATCH"],
  message: "Migration rate limit reached. Pause briefly and resume.",
});

const MODEL_REGISTRY = new Map([
  ["Posts", Posts],
  ["Users", userModel],
  ["StudyFile", StudyFile],
  ["Group", Group],
  ["Messages", Messages],
  ["groupMessages", groupMessages],
  ["UserStatus", UserStatus],
  ["Announcement", Announcement],
  ["Arena", Arena],
  ["Timetable", Timetable],
  ["Notic", Notic],
  ["JobListing", JobListing],
  ["MabsListing", MabsListing],
  ["TmtPost", TmtPost],
  ["InstitutionProfile", InstitutionProfile],
  ["NotificationUnit", NotificationUnit],
  ["Application", Application],
]);

function isVideoPostMedia(post, idx, mediaUrl) {
  const mediaType = Array.isArray(post?.mediaTypes) ? String(post.mediaTypes[idx] || "").toLowerCase() : "";
  if (mediaType === "video") return true;
  const hlsUrl = Array.isArray(post?.mediaHlsLinks) ? String(post.mediaHlsLinks[idx] || "") : "";
  return VIDEO_EXT_REGEX.test(String(mediaUrl || "")) || VIDEO_EXT_REGEX.test(hlsUrl);
}

function makeItem({
  collection,
  docId,
  field,
  index = null,
  sourceUrl,
  priority,
  kind,
  label,
}) {
  const url = String(sourceUrl || "").trim();
  let r2KeyPreview = "";
  try {
    const info = extractImageKitPathInfo(url);
    r2KeyPreview = kind === "reel_video" ? `${info.withoutExt}/master.m3u8` : info.r2Key;
  } catch {
    r2KeyPreview = "";
  }
  return {
    id: `${collection}:${docId}:${field}:${index === null ? "0" : index}`,
    collectionName: collection,
    docId: String(docId),
    field,
    index,
    sourceUrl: url,
    r2KeyPreview,
    priority, // "video" | "image"
    kind, // "reel_video" | "image" | "file"
    label,
  };
}

async function scanRemainingItems({ priorityFilter = "all", limit = 0 } = {}) {
  const videoItems = [];
  const imageItems = [];
  const wantVideos = priorityFilter === "all" || priorityFilter === "videos";
  const wantImages = priorityFilter === "all" || priorityFilter === "images";

  // 1. High Priority: Posts (Reels Videos + Post Images/Posters/Avatars)
  const posts = await Posts.find(
    {
      $or: [
        { mediaLinks: IMAGEKIT_URL_REGEX },
        { mediaHlsLinks: IMAGEKIT_URL_REGEX },
        { mediaPosters: IMAGEKIT_URL_REGEX },
        { fromPic: IMAGEKIT_URL_REGEX },
      ],
    },
    {
      fromName: 1,
      fromPic: 1,
      mediaLinks: 1,
      mediaTypes: 1,
      mediaHlsLinks: 1,
      mediaPosters: 1,
    },
  )
    .sort({ date: -1 })
    .lean();

  for (const post of posts) {
    const links = Array.isArray(post.mediaLinks) ? post.mediaLinks : [];
    const hlsLinks = Array.isArray(post.mediaHlsLinks) ? post.mediaHlsLinks : [];
    const posters = Array.isArray(post.mediaPosters) ? post.mediaPosters : [];
    const maxLen = Math.max(links.length, hlsLinks.length, posters.length);

    for (let i = 0; i < maxLen; i += 1) {
      const mUrl = String(links[i] || "").trim();
      const hUrl = String(hlsLinks[i] || "").trim();
      const pUrl = String(posters[i] || "").trim();
      const isVid = isVideoPostMedia(post, i, mUrl);

      if (isVid) {
        if (wantVideos) {
          if (isAllowedImageKitUrl(mUrl)) {
            videoItems.push(
              makeItem({
                collection: "Posts",
                docId: post._id,
                field: "mediaLinks",
                index: i,
                sourceUrl: mUrl,
                priority: "video",
                kind: "reel_video",
                label: `Reel by @${post.fromName || "user"} (#${i + 1})`,
              }),
            );
          } else if (isAllowedImageKitUrl(hUrl)) {
            videoItems.push(
              makeItem({
                collection: "Posts",
                docId: post._id,
                field: "mediaHlsLinks",
                index: i,
                sourceUrl: hUrl,
                priority: "video",
                kind: "reel_video",
                label: `Reel HLS by @${post.fromName || "user"} (#${i + 1})`,
              }),
            );
          }
        }
        if (wantImages && isAllowedImageKitUrl(pUrl)) {
          imageItems.push(
            makeItem({
              collection: "Posts",
              docId: post._id,
              field: "mediaPosters",
              index: i,
              sourceUrl: pUrl,
              priority: "image",
              kind: "image",
              label: `Reel poster by @${post.fromName || "user"} (#${i + 1})`,
            }),
          );
        }
      } else if (wantImages && isAllowedImageKitUrl(mUrl)) {
        imageItems.push(
          makeItem({
            collection: "Posts",
            docId: post._id,
            field: "mediaLinks",
            index: i,
            sourceUrl: mUrl,
            priority: "image",
            kind: "image",
            label: `Post image by @${post.fromName || "user"} (#${i + 1})`,
          }),
        );
      }
    }

    if (wantImages && isAllowedImageKitUrl(post.fromPic)) {
      imageItems.push(
        makeItem({
          collection: "Posts",
          docId: post._id,
          field: "fromPic",
          index: null,
          sourceUrl: post.fromPic,
          priority: "image",
          kind: "image",
          label: `Post author avatar (@${post.fromName || "user"})`,
        }),
      );
    }
  }

  // 2. Second Priority: Images, Avatars, Banners & Files across remaining collections
  if (wantImages) {
    const [
      users,
      studyFiles,
      groups,
      directMsgs,
      grpMsgs,
      statuses,
      announcements,
      arenas,
      timetables,
      notices,
      jobs,
      mabs,
      tmts,
      institutions,
      notifUnits,
      applications,
    ] = await Promise.all([
      userModel
        .find(
          {
            $or: [
              { profileLink: IMAGEKIT_URL_REGEX },
              { gallaryLinks: IMAGEKIT_URL_REGEX },
              { profileImages: IMAGEKIT_URL_REGEX },
            ],
          },
          { username: 1, profileLink: 1, gallaryLinks: 1, profileImages: 1 },
        )
        .lean(),
      StudyFile.find(
        { $or: [{ fileUrl: IMAGEKIT_URL_REGEX }, { ownerAvatar: IMAGEKIT_URL_REGEX }] },
        { title: 1, fileUrl: 1, ownerAvatar: 1 },
      ).lean(),
      Group.find(
        { $or: [{ icon: IMAGEKIT_URL_REGEX }, { "uiTheme.wallpaper": IMAGEKIT_URL_REGEX }] },
        { name: 1, icon: 1, uiTheme: 1 },
      ).lean(),
      Messages.find({ image: IMAGEKIT_URL_REGEX }, { from: 1, to: 1, image: 1 }).lean(),
      groupMessages
        .find(
          {
            $or: [
              { type: "image", text: IMAGEKIT_URL_REGEX },
              { senderAvatar: IMAGEKIT_URL_REGEX },
            ],
          },
          { username: 1, type: 1, text: 1, senderAvatar: 1 },
        )
        .lean(),
      UserStatus.find(
        { $or: [{ mediaUrl: IMAGEKIT_URL_REGEX }, { authorAvatar: IMAGEKIT_URL_REGEX }] },
        { username: 1, mediaUrl: 1, authorAvatar: 1 },
      ).lean(),
      Announcement.find(
        { $or: [{ image: IMAGEKIT_URL_REGEX }, { authorAvatar: IMAGEKIT_URL_REGEX }] },
        { title: 1, image: 1, authorAvatar: 1 },
      ).lean(),
      Arena.find(
        {
          $or: [
            { image: IMAGEKIT_URL_REGEX },
            { images: IMAGEKIT_URL_REGEX },
            { hostPic: IMAGEKIT_URL_REGEX },
          ],
        },
        { title: 1, image: 1, images: 1, hostPic: 1 },
      ).lean(),
      Timetable.find(
        { $or: [{ image: IMAGEKIT_URL_REGEX }, { authorAvatar: IMAGEKIT_URL_REGEX }] },
        { title: 1, image: 1, authorAvatar: 1 },
      ).lean(),
      Notic.find(
        { $or: [{ mediaImage: IMAGEKIT_URL_REGEX }, { actorAvatar: IMAGEKIT_URL_REGEX }] },
        { actor: 1, mediaImage: 1, actorAvatar: 1 },
      ).lean(),
      JobListing.find(
        { $or: [{ image: IMAGEKIT_URL_REGEX }, { avatar: IMAGEKIT_URL_REGEX }] },
        { title: 1, image: 1, avatar: 1 },
      ).lean(),
      MabsListing.find(
        { $or: [{ image: IMAGEKIT_URL_REGEX }, { avatar: IMAGEKIT_URL_REGEX }] },
        { title: 1, image: 1, avatar: 1 },
      ).lean(),
      TmtPost.find(
        { $or: [{ postImage: IMAGEKIT_URL_REGEX }, { ownerAvatar: IMAGEKIT_URL_REGEX }] },
        { owner: 1, postImage: 1, ownerAvatar: 1 },
      ).lean(),
      InstitutionProfile.find(
        {
          $or: [
            { crestUrl: IMAGEKIT_URL_REGEX },
            { coverUrl: IMAGEKIT_URL_REGEX },
            { "gallery.url": IMAGEKIT_URL_REGEX },
          ],
        },
        { name: 1, crestUrl: 1, coverUrl: 1, gallery: 1 },
      ).lean(),
      NotificationUnit.find(
        { $or: [{ bannerImage: IMAGEKIT_URL_REGEX }, { "variants.bannerImage": IMAGEKIT_URL_REGEX }] },
        { name: 1, bannerImage: 1, variants: 1 },
      ).lean(),
      Application.find({ signatureUrl: IMAGEKIT_URL_REGEX }, { username: 1, signatureUrl: 1 }).lean(),
    ]);

    for (const u of users) {
      if (isAllowedImageKitUrl(u.profileLink)) {
        imageItems.push(
          makeItem({
            collection: "Users",
            docId: u._id,
            field: "profileLink",
            sourceUrl: u.profileLink,
            priority: "image",
            kind: "image",
            label: `Profile avatar (@${u.username || "user"})`,
          }),
        );
      }
      if (typeof u.gallaryLinks === "string" && IMAGEKIT_URL_REGEX.test(u.gallaryLinks)) {
        const parts = u.gallaryLinks.split(",").map((s) => s.trim());
        parts.forEach((p, idx) => {
          if (isAllowedImageKitUrl(p)) {
            imageItems.push(
              makeItem({
                collection: "Users",
                docId: u._id,
                field: "gallaryLinks",
                index: idx,
                sourceUrl: p,
                priority: "image",
                kind: "image",
                label: `User gallery #${idx + 1} (@${u.username || "user"})`,
              }),
            );
          }
        });
      }
      if (Array.isArray(u.profileImages)) {
        u.profileImages.forEach((p, idx) => {
          if (isAllowedImageKitUrl(p)) {
            imageItems.push(
              makeItem({
                collection: "Users",
                docId: u._id,
                field: "profileImages",
                index: idx,
                sourceUrl: p,
                priority: "image",
                kind: "image",
                label: `Profile photo #${idx + 1} (@${u.username || "user"})`,
              }),
            );
          }
        });
      }
    }

    for (const doc of studyFiles) {
      if (isAllowedImageKitUrl(doc.fileUrl)) {
        imageItems.push(
          makeItem({
            collection: "StudyFile",
            docId: doc._id,
            field: "fileUrl",
            sourceUrl: doc.fileUrl,
            priority: "image",
            kind: "file",
            label: `Study file: ${doc.title || "Document"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(doc.ownerAvatar)) {
        imageItems.push(
          makeItem({
            collection: "StudyFile",
            docId: doc._id,
            field: "ownerAvatar",
            sourceUrl: doc.ownerAvatar,
            priority: "image",
            kind: "image",
            label: `Study file owner avatar`,
          }),
        );
      }
    }

    for (const g of groups) {
      if (isAllowedImageKitUrl(g.icon)) {
        imageItems.push(
          makeItem({
            collection: "Group",
            docId: g._id,
            field: "icon",
            sourceUrl: g.icon,
            priority: "image",
            kind: "image",
            label: `Group icon: ${g.name || "Group"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(g.uiTheme?.wallpaper)) {
        imageItems.push(
          makeItem({
            collection: "Group",
            docId: g._id,
            field: "uiTheme.wallpaper",
            sourceUrl: g.uiTheme.wallpaper,
            priority: "image",
            kind: "image",
            label: `Group wallpaper: ${g.name || "Group"}`,
          }),
        );
      }
    }

    for (const m of directMsgs) {
      if (isAllowedImageKitUrl(m.image)) {
        imageItems.push(
          makeItem({
            collection: "Messages",
            docId: m._id,
            field: "image",
            sourceUrl: m.image,
            priority: "image",
            kind: "image",
            label: `Chat image (${m.from || ""} -> ${m.to || ""})`,
          }),
        );
      }
    }

    for (const gm of grpMsgs) {
      if (gm.type === "image" && isAllowedImageKitUrl(gm.text)) {
        imageItems.push(
          makeItem({
            collection: "groupMessages",
            docId: gm._id,
            field: "text",
            sourceUrl: gm.text,
            priority: "image",
            kind: "image",
            label: `Group message image (@${gm.username || "user"})`,
          }),
        );
      }
      if (isAllowedImageKitUrl(gm.senderAvatar)) {
        imageItems.push(
          makeItem({
            collection: "groupMessages",
            docId: gm._id,
            field: "senderAvatar",
            sourceUrl: gm.senderAvatar,
            priority: "image",
            kind: "image",
            label: `Group sender avatar (@${gm.username || "user"})`,
          }),
        );
      }
    }

    for (const st of statuses) {
      if (isAllowedImageKitUrl(st.mediaUrl)) {
        imageItems.push(
          makeItem({
            collection: "UserStatus",
            docId: st._id,
            field: "mediaUrl",
            sourceUrl: st.mediaUrl,
            priority: "image",
            kind: "image",
            label: `Status image (@${st.username || "user"})`,
          }),
        );
      }
      if (isAllowedImageKitUrl(st.authorAvatar)) {
        imageItems.push(
          makeItem({
            collection: "UserStatus",
            docId: st._id,
            field: "authorAvatar",
            sourceUrl: st.authorAvatar,
            priority: "image",
            kind: "image",
            label: `Status avatar (@${st.username || "user"})`,
          }),
        );
      }
    }

    for (const a of announcements) {
      if (isAllowedImageKitUrl(a.image)) {
        imageItems.push(
          makeItem({
            collection: "Announcement",
            docId: a._id,
            field: "image",
            sourceUrl: a.image,
            priority: "image",
            kind: "image",
            label: `Announcement: ${a.title || "Update"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(a.authorAvatar)) {
        imageItems.push(
          makeItem({
            collection: "Announcement",
            docId: a._id,
            field: "authorAvatar",
            sourceUrl: a.authorAvatar,
            priority: "image",
            kind: "image",
            label: `Announcement avatar`,
          }),
        );
      }
    }

    for (const ar of arenas) {
      if (isAllowedImageKitUrl(ar.image)) {
        imageItems.push(
          makeItem({
            collection: "Arena",
            docId: ar._id,
            field: "image",
            sourceUrl: ar.image,
            priority: "image",
            kind: "image",
            label: `Arena cover: ${ar.title || "Arena"}`,
          }),
        );
      }
      if (Array.isArray(ar.images)) {
        ar.images.forEach((imgUrl, idx) => {
          if (isAllowedImageKitUrl(imgUrl)) {
            imageItems.push(
              makeItem({
                collection: "Arena",
                docId: ar._id,
                field: "images",
                index: idx,
                sourceUrl: imgUrl,
                priority: "image",
                kind: "image",
                label: `Arena image #${idx + 1}: ${ar.title || "Arena"}`,
              }),
            );
          }
        });
      }
      if (isAllowedImageKitUrl(ar.hostPic)) {
        imageItems.push(
          makeItem({
            collection: "Arena",
            docId: ar._id,
            field: "hostPic",
            sourceUrl: ar.hostPic,
            priority: "image",
            kind: "image",
            label: `Arena host avatar`,
          }),
        );
      }
    }

    for (const tt of timetables) {
      if (isAllowedImageKitUrl(tt.image)) {
        imageItems.push(
          makeItem({
            collection: "Timetable",
            docId: tt._id,
            field: "image",
            sourceUrl: tt.image,
            priority: "image",
            kind: "image",
            label: `Timetable: ${tt.title || "Schedule"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(tt.authorAvatar)) {
        imageItems.push(
          makeItem({
            collection: "Timetable",
            docId: tt._id,
            field: "authorAvatar",
            sourceUrl: tt.authorAvatar,
            priority: "image",
            kind: "image",
            label: `Timetable avatar`,
          }),
        );
      }
    }

    for (const n of notices) {
      if (isAllowedImageKitUrl(n.mediaImage)) {
        imageItems.push(
          makeItem({
            collection: "Notic",
            docId: n._id,
            field: "mediaImage",
            sourceUrl: n.mediaImage,
            priority: "image",
            kind: "image",
            label: `Notice image (${n.actor || "system"})`,
          }),
        );
      }
      if (isAllowedImageKitUrl(n.actorAvatar)) {
        imageItems.push(
          makeItem({
            collection: "Notic",
            docId: n._id,
            field: "actorAvatar",
            sourceUrl: n.actorAvatar,
            priority: "image",
            kind: "image",
            label: `Notice actor avatar (${n.actor || "system"})`,
          }),
        );
      }
    }

    for (const j of jobs) {
      if (isAllowedImageKitUrl(j.image)) {
        imageItems.push(
          makeItem({
            collection: "JobListing",
            docId: j._id,
            field: "image",
            sourceUrl: j.image,
            priority: "image",
            kind: "image",
            label: `Job banner: ${j.title || "Listing"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(j.avatar)) {
        imageItems.push(
          makeItem({
            collection: "JobListing",
            docId: j._id,
            field: "avatar",
            sourceUrl: j.avatar,
            priority: "image",
            kind: "image",
            label: `Job poster avatar`,
          }),
        );
      }
    }

    for (const mb of mabs) {
      if (isAllowedImageKitUrl(mb.image)) {
        imageItems.push(
          makeItem({
            collection: "MabsListing",
            docId: mb._id,
            field: "image",
            sourceUrl: mb.image,
            priority: "image",
            kind: "image",
            label: `MABS photo: ${mb.title || "Listing"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(mb.avatar)) {
        imageItems.push(
          makeItem({
            collection: "MabsListing",
            docId: mb._id,
            field: "avatar",
            sourceUrl: mb.avatar,
            priority: "image",
            kind: "image",
            label: `MABS seller avatar`,
          }),
        );
      }
    }

    for (const tmt of tmts) {
      if (isAllowedImageKitUrl(tmt.postImage)) {
        imageItems.push(
          makeItem({
            collection: "TmtPost",
            docId: tmt._id,
            field: "postImage",
            sourceUrl: tmt.postImage,
            priority: "image",
            kind: "image",
            label: `TMT image (@${tmt.owner || "user"})`,
          }),
        );
      }
      if (isAllowedImageKitUrl(tmt.ownerAvatar)) {
        imageItems.push(
          makeItem({
            collection: "TmtPost",
            docId: tmt._id,
            field: "ownerAvatar",
            sourceUrl: tmt.ownerAvatar,
            priority: "image",
            kind: "image",
            label: `TMT owner avatar (@${tmt.owner || "user"})`,
          }),
        );
      }
    }

    for (const inst of institutions) {
      if (isAllowedImageKitUrl(inst.crestUrl)) {
        imageItems.push(
          makeItem({
            collection: "InstitutionProfile",
            docId: inst._id,
            field: "crestUrl",
            sourceUrl: inst.crestUrl,
            priority: "image",
            kind: "image",
            label: `Institution crest: ${inst.name || "Institution"}`,
          }),
        );
      }
      if (isAllowedImageKitUrl(inst.coverUrl)) {
        imageItems.push(
          makeItem({
            collection: "InstitutionProfile",
            docId: inst._id,
            field: "coverUrl",
            sourceUrl: inst.coverUrl,
            priority: "image",
            kind: "image",
            label: `Institution cover: ${inst.name || "Institution"}`,
          }),
        );
      }
      if (Array.isArray(inst.gallery)) {
        inst.gallery.forEach((gItem, idx) => {
          if (isAllowedImageKitUrl(gItem?.url)) {
            imageItems.push(
              makeItem({
                collection: "InstitutionProfile",
                docId: inst._id,
                field: "gallery.url",
                index: idx,
                sourceUrl: gItem.url,
                priority: "image",
                kind: "image",
                label: `Institution gallery #${idx + 1}: ${inst.name || "Institution"}`,
              }),
            );
          }
        });
      }
    }

    for (const unit of notifUnits) {
      if (isAllowedImageKitUrl(unit.bannerImage)) {
        imageItems.push(
          makeItem({
            collection: "NotificationUnit",
            docId: unit._id,
            field: "bannerImage",
            sourceUrl: unit.bannerImage,
            priority: "image",
            kind: "image",
            label: `Unit banner: ${unit.name || "Unit"}`,
          }),
        );
      }
      if (Array.isArray(unit.variants)) {
        unit.variants.forEach((v, idx) => {
          if (isAllowedImageKitUrl(v?.bannerImage)) {
            imageItems.push(
              makeItem({
                collection: "NotificationUnit",
                docId: unit._id,
                field: "variants.bannerImage",
                index: idx,
                sourceUrl: v.bannerImage,
                priority: "image",
                kind: "image",
                label: `Unit variant #${idx + 1} banner: ${unit.name || "Unit"}`,
              }),
            );
          }
        });
      }
    }

    for (const app of applications) {
      if (isAllowedImageKitUrl(app.signatureUrl)) {
        imageItems.push(
          makeItem({
            collection: "Application",
            docId: app._id,
            field: "signatureUrl",
            sourceUrl: app.signatureUrl,
            priority: "image",
            kind: "image",
            label: `Application signature (@${app.username || "applicant"})`,
          }),
        );
      }
    }
  }

  const ordered =
    priorityFilter === "videos"
      ? videoItems
      : priorityFilter === "images"
        ? imageItems
        : [...videoItems, ...imageItems];

  return {
    videosCount: videoItems.length,
    imagesCount: imageItems.length,
    totalCount: videoItems.length + imageItems.length,
    items: limit > 0 ? ordered.slice(0, limit) : ordered,
  };
}

async function applyMigratedUrlToRecord({ collection, docId, field, index, newUrl, newR2Key, sourceUrl }) {
  const Model = MODEL_REGISTRY.get(collection);
  if (!Model) throw new Error(`Unsupported collection: ${collection}`);
  if (!mongoose.isValidObjectId(docId)) throw new Error("Invalid document ID.");

  if (collection === "Users" && field === "gallaryLinks") {
    const doc = await userModel.findById(docId, { gallaryLinks: 1 }).lean();
    if (!doc) throw new Error("User record no longer exists.");
    const parts = String(doc.gallaryLinks || "")
      .split(",")
      .map((s) => s.trim());
    let updated = false;
    if (Number.isInteger(index) && index >= 0 && index < parts.length) {
      parts[index] = newUrl;
      updated = true;
    } else {
      for (let i = 0; i < parts.length; i += 1) {
        if (parts[i] === sourceUrl) {
          parts[i] = newUrl;
          updated = true;
        }
      }
    }
    if (!updated) throw new Error("Source URL no longer found inside gallaryLinks.");
    const res = await userModel.updateOne({ _id: docId }, { $set: { gallaryLinks: parts.join(",") } });
    if (!res.matchedCount) throw new Error("User document was not matched during DB update.");
    return;
  }

  if (collection === "InstitutionProfile" && field === "gallery.url") {
    if (!Number.isInteger(index) || index < 0) throw new Error("Invalid gallery index");
    const res = await InstitutionProfile.updateOne(
      { _id: docId },
      { $set: { [`gallery.${index}.url`]: newUrl } },
    );
    if (!res.matchedCount) throw new Error("Institution record no longer exists.");
    return;
  }

  if (collection === "NotificationUnit" && field === "variants.bannerImage") {
    if (!Number.isInteger(index) || index < 0) throw new Error("Invalid variant index");
    const res = await NotificationUnit.updateOne(
      { _id: docId },
      { $set: { [`variants.${index}.bannerImage`]: newUrl } },
    );
    if (!res.matchedCount) throw new Error("Notification unit record no longer exists.");
    return;
  }

  if (collection === "StudyFile" && field === "fileUrl") {
    const setObj = { fileUrl: newUrl };
    if (newR2Key) setObj.imagekitFileId = newR2Key;
    const res = await StudyFile.updateOne({ _id: docId }, { $set: setObj });
    if (!res.matchedCount) throw new Error("StudyFile record no longer exists.");
    return;
  }

  if (field === "mediaLinks" || field === "mediaPosters" || field === "profileImages" || field === "images") {
    if (!Number.isInteger(index) || index < 0) throw new Error(`Invalid array index for ${field}`);
    const res = await Model.updateOne({ _id: docId }, { $set: { [`${field}.${index}`]: newUrl } });
    if (!res.matchedCount) throw new Error(`${collection} record no longer exists.`);
    return;
  }

  if (["profileLink", "fromPic", "ownerAvatar", "icon", "uiTheme.wallpaper", "image", "text", "senderAvatar", "mediaUrl", "authorAvatar", "hostPic", "mediaImage", "actorAvatar", "avatar", "postImage", "crestUrl", "coverUrl", "bannerImage", "signatureUrl"].includes(field)) {
    const res = await Model.updateOne({ _id: docId }, { $set: { [field]: newUrl } });
    if (!res.matchedCount) throw new Error(`${collection} record no longer exists.`);
    return;
  }

  throw new Error(`Unsupported target field "${field}" on ${collection}`);
}

/* ---------- Persisted Migration Job State & Atomic Runner ---------- */
const MAX_PERSISTED_LOGS = 200;
const MAX_STAGE_EVENTS = 40;
const PROGRESS_PERSIST_INTERVAL_MS = 1200;

let activeJobRunning = false;
let activeAbortController = null;
let activeJobMemory = null;
let lastJobPersistAt = 0;

function formatClock(date = new Date()) {
  return date.toLocaleTimeString("en-GB", { hour12: false });
}

function formatBytesShort(bytes) {
  const b = Number(bytes || 0);
  if (!b || b < 0) return "0 B";
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / (1024 * 1024)).toFixed(2)} MB`;
}

function isAbortError(err, signal) {
  if (signal?.aborted) return true;
  if (!err) return false;
  return err.name === "AbortError" || /cancelled by admin|download aborted|aborted/i.test(String(err.message || ""));
}

function createEmptyJobState() {
  return {
    singletonKey: "primary",
    status: "idle",
    mode: "idle",
    actor: "",
    priority: "all",
    batchSize: 25,
    startedAt: null,
    finishedAt: null,
    totalCount: 0,
    completedCount: 0,
    successCount: 0,
    failedCount: 0,
    skippedCount: 0,
    cancelledCount: 0,
    currentIndex: 0,
    currentItem: null,
    currentStage: "idle",
    currentStageLabel: "Idle",
    currentPercent: 0,
    currentBytesDone: 0,
    currentBytesTotal: 0,
    currentDetail: "",
    currentStartedAt: null,
    cancelRequested: false,
    statusMessage: "Ready to migrate 1 item at a time with full stage visibility and rollback safety.",
    stageEvents: [],
    queue: [],
    failedItems: [],
    logs: [],
  };
}

function getItemCollectionName(raw) {
  return String(raw?.collectionName || raw?.collection || "").trim();
}

function normalizeLogSnapshot(raw) {
  if (!raw || typeof raw !== "object") return raw;
  const { collection: legacyCollection, ...rest } = raw;
  return {
    ...rest,
    collectionName: String(raw.collectionName || legacyCollection || "").trim(),
  };
}

function withClientCollectionFields(raw) {
  if (!raw || typeof raw !== "object") return raw;
  const name = getItemCollectionName(raw);
  return { ...raw, collectionName: name, collection: name };
}

function sanitizeJobForClient(job) {
  const src = job || createEmptyJobState();
  return {
    status: src.status || "idle",
    mode: src.mode || "idle",
    actor: src.actor || "",
    priority: src.priority || "all",
    batchSize: Number(src.batchSize || 25),
    startedAt: src.startedAt || null,
    finishedAt: src.finishedAt || null,
    totalCount: Number(src.totalCount || 0),
    completedCount: Number(src.completedCount || 0),
    successCount: Number(src.successCount || 0),
    failedCount: Number(src.failedCount || 0),
    skippedCount: Number(src.skippedCount || 0),
    cancelledCount: Number(src.cancelledCount || 0),
    currentIndex: Number(src.currentIndex || 0),
    currentItem: src.currentItem ? withClientCollectionFields(src.currentItem) : null,
    currentStage: src.currentStage || "idle",
    currentStageLabel: src.currentStageLabel || "Idle",
    currentPercent: Number(src.currentPercent || 0),
    currentBytesDone: Number(src.currentBytesDone || 0),
    currentBytesTotal: Number(src.currentBytesTotal || 0),
    currentDetail: src.currentDetail || "",
    currentStartedAt: src.currentStartedAt || null,
    cancelRequested: Boolean(src.cancelRequested),
    statusMessage: src.statusMessage || "",
    stageEvents: Array.isArray(src.stageEvents) ? src.stageEvents.slice(0, MAX_STAGE_EVENTS) : [],
    failedItems: Array.isArray(src.failedItems)
      ? src.failedItems.map(withClientCollectionFields)
      : [],
    logs: Array.isArray(src.logs)
      ? src.logs.slice(0, MAX_PERSISTED_LOGS).map(withClientCollectionFields)
      : [],
    queueRemaining: Array.isArray(src.queue)
      ? Math.max(0, src.queue.length - Number(src.completedCount || 0))
      : 0,
    isRunning: activeJobRunning && (src.status === "running" || src.status === "cancelling"),
  };
}

function normalizeItemSnapshot(raw, fallbackOverrides = {}) {
  const collectionName = getItemCollectionName(raw);
  return {
    id: String(raw.id || `${collectionName}:${raw.docId}:${raw.field}:${raw.index ?? "0"}`),
    collectionName,
    docId: String(raw.docId || "").trim(),
    field: String(raw.field || "").trim(),
    index: raw.index === null || raw.index === undefined ? null : Number(raw.index),
    sourceUrl: String(raw.sourceUrl || "").trim(),
    r2KeyPreview: String(raw.r2KeyPreview || "").trim(),
    priority: raw.priority === "video" ? "video" : "image",
    kind: ["reel_video", "image", "file"].includes(raw.kind) ? raw.kind : "image",
    label: String(raw.label || `${collectionName} ${raw.field}`).trim(),
    attempts: Number(raw.attempts || 0),
    failedStage: String(raw.failedStage || "").trim(),
    lastError: String(raw.lastError || "").trim(),
    lastAttemptAt: raw.lastAttemptAt || null,
    ...fallbackOverrides,
  };
}

async function persistJobState(jobState, { force = false } = {}) {
  if (!jobState) return;
  const now = Date.now();
  if (!force && now - lastJobPersistAt < PROGRESS_PERSIST_INTERVAL_MS) return;
  lastJobPersistAt = now;

  try {
    const payload = {
      status: jobState.status,
      mode: jobState.mode,
      actor: jobState.actor,
      priority: jobState.priority,
      batchSize: jobState.batchSize,
      startedAt: jobState.startedAt,
      finishedAt: jobState.finishedAt,
      totalCount: jobState.totalCount,
      completedCount: jobState.completedCount,
      successCount: jobState.successCount,
      failedCount: jobState.failedCount,
      skippedCount: jobState.skippedCount,
      cancelledCount: jobState.cancelledCount,
      currentIndex: jobState.currentIndex,
      currentItem: jobState.currentItem,
      currentStage: jobState.currentStage,
      currentStageLabel: jobState.currentStageLabel,
      currentPercent: jobState.currentPercent,
      currentBytesDone: jobState.currentBytesDone,
      currentBytesTotal: jobState.currentBytesTotal,
      currentDetail: jobState.currentDetail,
      currentStartedAt: jobState.currentStartedAt,
      cancelRequested: jobState.cancelRequested,
      statusMessage: String(jobState.statusMessage || "").slice(0, 400),
      stageEvents: (jobState.stageEvents || []).slice(0, MAX_STAGE_EVENTS),
      queue: jobState.queue || [],
      failedItems: jobState.failedItems || [],
      logs: (jobState.logs || []).slice(0, MAX_PERSISTED_LOGS),
    };
    await R2MigrationJob.updateOne(
      { singletonKey: "primary" },
      { $set: payload },
      { upsert: true },
    );
  } catch (err) {
    console.warn("[r2Migration] Failed persisting job state:", err.message);
  }
}

async function loadOrRecoverJob() {
  if (activeJobRunning && activeJobMemory) {
    return activeJobMemory;
  }

  let doc = null;
  try {
    doc = await R2MigrationJob.findOne({ singletonKey: "primary" }).lean();
  } catch (err) {
    console.warn("[r2Migration] Failed loading job state:", err.message);
  }

  if (!doc) {
    activeJobMemory = createEmptyJobState();
    return activeJobMemory;
  }

  const job = {
    ...createEmptyJobState(),
    ...doc,
    queue: Array.isArray(doc.queue) ? doc.queue.map((it) => normalizeItemSnapshot(it)) : [],
    failedItems: Array.isArray(doc.failedItems) ? doc.failedItems.map((it) => normalizeItemSnapshot(it)) : [],
    logs: Array.isArray(doc.logs) ? doc.logs.map((entry) => normalizeLogSnapshot(entry)) : [],
    currentItem: doc.currentItem ? normalizeItemSnapshot(doc.currentItem) : null,
  };

  // Recover cleanly if server restarted mid-migration
  if (!activeJobRunning && (job.status === "running" || job.status === "cancelling")) {
    const interruptedItem = job.currentItem ? normalizeItemSnapshot(job.currentItem) : null;
    if (interruptedItem) {
      const existingIdx = job.failedItems.findIndex((f) => f.id === interruptedItem.id);
      const updatedFail = normalizeItemSnapshot(interruptedItem, {
        attempts: (interruptedItem.attempts || 0) + 1,
        failedStage: job.currentStage || "interrupted",
        lastError: "Server restarted mid-item. MongoDB URL was kept unchanged unless verification finished. Safe to retry.",
        lastAttemptAt: new Date(),
      });
      if (existingIdx >= 0) job.failedItems[existingIdx] = updatedFail;
      else job.failedItems.unshift(updatedFail);

      job.logs.unshift({
        id: crypto.randomBytes(6).toString("hex"),
        time: formatClock(),
        timestamp: new Date(),
        priority: interruptedItem.priority,
        label: interruptedItem.label,
        collectionName: interruptedItem.collectionName,
        docId: interruptedItem.docId,
        itemId: interruptedItem.id,
        r2Key: interruptedItem.r2KeyPreview || "",
        status: "failed",
        ok: false,
        stage: job.currentStage || "interrupted",
        error: updatedFail.lastError,
        durationMs: 0,
        bytes: 0,
        rolledBack: false,
      });
      job.logs = job.logs.slice(0, MAX_PERSISTED_LOGS);
    }

    job.status = "interrupted";
    job.finishedAt = new Date();
    job.cancelRequested = false;
    job.currentStage = "interrupted";
    job.currentStageLabel = "Interrupted by restart";
    job.currentDetail = "Previous run was interrupted. Review failed items and retry safely.";
    job.statusMessage = `Run interrupted after ${job.completedCount} / ${job.totalCount}. Failed items are preserved below for safe retry.`;
    job.currentItem = null;
    await persistJobState(job, { force: true });
  }

  activeJobMemory = job;
  return job;
}

function pushStageEvent(job, stage, message) {
  if (!job) return;
  const cleanMsg = String(message || "").slice(0, 400);
  const last = job.stageEvents?.[0];
  if (last && last.stage === stage && last.message === cleanMsg) return;
  job.stageEvents.unshift({
    time: formatClock(),
    stage: String(stage || "info"),
    message: cleanMsg,
  });
  if (job.stageEvents.length > MAX_STAGE_EVENTS) {
    job.stageEvents.length = MAX_STAGE_EVENTS;
  }
}

async function rollbackUploadedR2Keys(keys, onProgress) {
  const uniqueKeys = [...new Set((keys || []).filter(Boolean))];
  if (!uniqueKeys.length) return 0;
  if (onProgress) {
    onProgress("rollback", "Rolling back partial R2 upload", 0, `Removing ${uniqueKeys.length} incomplete object${uniqueKeys.length === 1 ? "" : "s"} from R2…`);
  }
  let removed = 0;
  for (const key of uniqueKeys) {
    try {
      const ok = await deleteFromR2(key);
      if (ok) removed += 1;
    } catch (err) {
      console.warn(`[r2Migration] Rollback delete failed for ${key}:`, err.message);
    }
  }
  return removed;
}

async function readCurrentFieldValue(item) {
  const collectionName = getItemCollectionName(item);
  const Model = MODEL_REGISTRY.get(collectionName);
  if (!Model || !mongoose.isValidObjectId(item.docId)) return { exists: false, value: null };

  const projection = { [item.field]: 1 };
  if (collectionName === "Users" && item.field === "gallaryLinks") {
    const doc = await userModel.findById(item.docId, { gallaryLinks: 1 }).lean();
    if (!doc) return { exists: false, value: null };
    const parts = String(doc.gallaryLinks || "").split(",").map((s) => s.trim());
    const idx = Number.isInteger(item.index) ? item.index : -1;
    const val = idx >= 0 ? parts[idx] : parts.find((p) => p === item.sourceUrl) || "";
    return { exists: true, value: val || "" };
  }
  if (collectionName === "InstitutionProfile" && item.field === "gallery.url") {
    const doc = await InstitutionProfile.findById(item.docId, { gallery: 1 }).lean();
    if (!doc) return { exists: false, value: null };
    const val = Array.isArray(doc.gallery) && Number.isInteger(item.index) ? doc.gallery[item.index]?.url || "" : "";
    return { exists: true, value: val };
  }
  if (collectionName === "NotificationUnit" && item.field === "variants.bannerImage") {
    const doc = await NotificationUnit.findById(item.docId, { variants: 1 }).lean();
    if (!doc) return { exists: false, value: null };
    const val = Array.isArray(doc.variants) && Number.isInteger(item.index) ? doc.variants[item.index]?.bannerImage || "" : "";
    return { exists: true, value: val };
  }

  const doc = await Model.findById(item.docId, projection).lean();
  if (!doc) return { exists: false, value: null };
  const parts = item.field.split(".");
  let val = parts.reduce((acc, k) => (acc ? acc[k] : undefined), doc);
  if (Array.isArray(val) && Number.isInteger(item.index)) {
    val = val[item.index];
  }
  return { exists: true, value: val ?? "" };
}

async function executeSingleItemMigration(item, { signal = null, onStage = null } = {}) {
  const collection = getItemCollectionName(item);
  const docId = String(item.docId || "").trim();
  const field = String(item.field || "").trim();
  const index = item.index === null || item.index === undefined ? null : Number(item.index);
  const sourceUrl = String(item.sourceUrl || "").trim();
  const kind = String(item.kind || "image").trim();

  if (!MODEL_REGISTRY.has(collection) || !mongoose.isValidObjectId(docId) || !field || !sourceUrl) {
    throw new Error("Invalid migration item descriptor.");
  }
  if (!isAllowedImageKitUrl(sourceUrl)) {
    throw new Error("Source URL is not an allowed ImageKit URL.");
  }

  const startedAt = Date.now();
  const newlyUploadedKeys = [];
  let lastStage = "checking";
  let tempFilePath = "";
  let totalBytes = 0;

  const report = (stage, label, percent = 0, detail = "", bytesDone = 0, bytesTotal = 0) => {
    lastStage = stage;
    if (onStage) onStage({ stage, label, percent, detail, bytesDone, bytesTotal });
  };

  await fs.promises.mkdir(MIGRATION_TMP_DIR, { recursive: true });
  const tempToken = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;

  try {
    report("checking", "Checking record state", 2, "Confirming source URL is still pending in MongoDB…");
    const current = await readCurrentFieldValue({ collection, docId, field, index, sourceUrl });
    if (!current.exists) {
      return {
        skipped: true,
        reason: "Document no longer exists in MongoDB.",
        collection,
        docId,
        field,
        index,
        sourceUrl,
        durationMs: Date.now() - startedAt,
      };
    }
    if (current.value && !isAllowedImageKitUrl(String(current.value))) {
      return {
        skipped: true,
        reason: "Record already migrated to a non-ImageKit URL.",
        collection,
        docId,
        field,
        index,
        sourceUrl,
        newUrl: String(current.value),
        durationMs: Date.now() - startedAt,
      };
    }

    const info = extractImageKitPathInfo(sourceUrl);

    if (collection === "Posts" && kind === "reel_video") {
      const mediaIdx = Number.isInteger(index) && index >= 0 ? index : 0;
      const tempExt = info.ext && info.ext !== ".m3u8" ? info.ext : ".mp4";
      tempFilePath = path.join(MIGRATION_TMP_DIR, `vid_${tempToken}${tempExt}`);

      let inputSource = info.sourceUrl;
      if (info.ext !== ".m3u8") {
        report("downloading", "Downloading source video", 4, "Connecting to ImageKit CDN…");
        const dl = await downloadImageKitMediaToFile(info.sourceUrl, tempFilePath, {
          maxBytes: 300 * 1024 * 1024,
          signal,
          onProgress: ({ loaded, total, percent }) => {
            totalBytes = total || loaded;
            const detail =
              total > 0
                ? `${formatBytesShort(loaded)} / ${formatBytesShort(total)} (${percent}%)`
                : `${formatBytesShort(loaded)} downloaded`;
            report("downloading", "Downloading source video", Math.max(4, Math.round(percent * 0.2)), detail, loaded, total);
          },
        });
        inputSource = dl.filePath;
        totalBytes = dl.bytes;
      } else {
        report("downloading", "Reading source HLS stream", 15, "Streaming manifest directly from ImageKit…");
      }

      if (signal?.aborted) throw signal.reason || new Error("Migration cancelled by admin");

      const r2Prefix = info.withoutExt;
      const posterR2Key = `${r2Prefix}/poster.webp`;
      const result = await transcodeInputToAdaptiveHls(inputSource, `mig_${docId}_${mediaIdx}_${tempToken}`, {
        r2KeyPrefix: r2Prefix,
        posterR2Key,
        signal,
        onUploadedKey: (key) => newlyUploadedKeys.push(key),
        onProgress: ({ stage, label, percent, detail }) => {
          const mappedPct = Math.min(94, Math.max(20, Math.round(20 + (percent * 0.74))));
          report(stage, label, mappedPct, detail, totalBytes, totalBytes);
        },
      });

      if (signal?.aborted) throw signal.reason || new Error("Migration cancelled by admin");

      report("verifying", "Verifying HLS master playlist on R2", 95, `HEAD ${r2Prefix}/master.m3u8`);
      const masterHead = await headR2Object(`${r2Prefix}/master.m3u8`);
      if (!masterHead || Number(masterHead.ContentLength || 0) <= 0) {
        throw new Error("Verification failed: master.m3u8 missing or empty on R2. MongoDB left unchanged.");
      }

      report("updating_db", "Updating MongoDB Post record", 98, "Saving verified HLS URL to Posts collection…");
      const updateSet = {
        [`mediaLinks.${mediaIdx}`]: result.hlsUrl,
        [`mediaHlsLinks.${mediaIdx}`]: result.hlsUrl,
        [`mediaVariantStreams.${mediaIdx}`]: {
          hlsUrl: result.hlsUrl,
          vp9Url: result.vp9Url || "",
          codec: result.codec,
          tiers: result.tiers,
          updatedAt: new Date().toISOString(),
        },
      };
      if (result.posterUrl) {
        updateSet[`mediaPosters.${mediaIdx}`] = result.posterUrl;
      }
      const dbRes = await Posts.updateOne({ _id: docId }, { $set: updateSet });
      if (!dbRes.matchedCount) {
        throw new Error("Post record no longer exists during MongoDB save.");
      }

      report("done", "HLS migrated & verified", 100, `Saved (${result.tiers.join("/")})`, totalBytes, totalBytes);
      return {
        ok: true,
        skipped: false,
        collection,
        docId,
        field,
        index: mediaIdx,
        sourceUrl,
        newUrl: result.hlsUrl,
        posterUrl: result.posterUrl || "",
        r2Key: `${r2Prefix}/master.m3u8`,
        tiers: result.tiers,
        bytes: totalBytes,
        durationMs: Date.now() - startedAt,
      };
    }

    // Standard Image / Avatar / Document / Poster migration preserving exact ImageKit path key
    report("checking", "Checking if object exists on R2", 8, `HEAD ${info.r2Key}`);
    const existingHead = await headR2Object(info.r2Key);
    let finalUrl = "";
    let expectedSize = 0;

    if (existingHead && Number(existingHead.ContentLength || 0) > 0) {
      expectedSize = Number(existingHead.ContentLength || 0);
      totalBytes = expectedSize;
      finalUrl = getR2KeyUrl(info.r2Key);
      report("verifying", "Reusing verified existing R2 object", 80, `${info.r2Key} (${formatBytesShort(expectedSize)})`, expectedSize, expectedSize);
    } else {
      const tempExt = info.ext || ".bin";
      tempFilePath = path.join(MIGRATION_TMP_DIR, `asset_${tempToken}${tempExt}`);
      report("downloading", "Downloading from ImageKit", 12, `Fetching ${info.r2Key}…`);
      const dl = await downloadImageKitMediaToFile(info.sourceUrl, tempFilePath, {
        maxBytes: 60 * 1024 * 1024,
        signal,
        onProgress: ({ loaded, total, percent }) => {
          totalBytes = total || loaded;
          const detail =
            total > 0
              ? `${formatBytesShort(loaded)} / ${formatBytesShort(total)} (${percent}%)`
              : `${formatBytesShort(loaded)} downloaded`;
          report("downloading", "Downloading from ImageKit", Math.max(12, Math.round(12 + percent * 0.43)), detail, loaded, total);
        },
      });
      expectedSize = dl.bytes;
      totalBytes = dl.bytes;

      if (signal?.aborted) throw signal.reason || new Error("Migration cancelled by admin");

      report("uploading", "Uploading to Cloudflare R2", 60, `PUT ${info.r2Key} (${formatBytesShort(dl.bytes)})`, dl.bytes, dl.bytes);
      const uploaded = await uploadFileToR2({
        key: info.r2Key,
        filePath: dl.filePath,
        contentType: dl.contentType,
        abortSignal: signal || undefined,
      });
      newlyUploadedKeys.push(info.r2Key);
      finalUrl = uploaded.url;

      if (signal?.aborted) throw signal.reason || new Error("Migration cancelled by admin");

      report("verifying", "Verifying uploaded object on R2", 82, `HEAD ${info.r2Key}`);
      const verifyHead = await headR2Object(info.r2Key);
      const remoteSize = Number(verifyHead?.ContentLength || 0);
      if (!verifyHead || remoteSize <= 0) {
        throw new Error("Verification failed: uploaded object not found or empty on R2. MongoDB left unchanged.");
      }
      if (expectedSize > 0 && remoteSize !== expectedSize) {
        throw new Error(`Verification size mismatch (expected ${expectedSize} bytes, R2 has ${remoteSize} bytes). MongoDB left unchanged.`);
      }
    }

    report("updating_db", "Updating MongoDB record", 92, `${collection}.${field} -> R2 URL`, totalBytes, totalBytes);
    await applyMigratedUrlToRecord({
      collection,
      docId,
      field,
      index,
      newUrl: finalUrl,
      newR2Key: info.r2Key,
      sourceUrl,
    });

    // Only propagate cached avatar references AFTER the primary record update succeeded
    if (finalUrl && ["profileLink", "fromPic", "icon", "ownerAvatar", "authorAvatar", "actorAvatar"].includes(field)) {
      await Promise.all([
        Posts.updateMany({ fromPic: sourceUrl }, { $set: { fromPic: finalUrl } }).catch(() => {}),
        Notic.updateMany({ actorAvatar: sourceUrl }, { $set: { actorAvatar: finalUrl } }).catch(() => {}),
        Announcement.updateMany({ authorAvatar: sourceUrl }, { $set: { authorAvatar: finalUrl } }).catch(() => {}),
        UserStatus.updateMany({ authorAvatar: sourceUrl }, { $set: { authorAvatar: finalUrl } }).catch(() => {}),
        StudyFile.updateMany({ ownerAvatar: sourceUrl }, { $set: { ownerAvatar: finalUrl } }).catch(() => {}),
      ]);
    }

    report("done", "Migrated & verified", 100, `Saved ${info.r2Key} (${formatBytesShort(totalBytes)})`, totalBytes, totalBytes);
    return {
      ok: true,
      skipped: false,
      collection,
      docId,
      field,
      index,
      sourceUrl,
      newUrl: finalUrl,
      r2Key: info.r2Key,
      bytes: totalBytes,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    let rolledBackCount = 0;
    if (newlyUploadedKeys.length > 0) {
      rolledBackCount = await rollbackUploadedR2Keys(newlyUploadedKeys, (stage, label, pct, detail) => {
        if (onStage) onStage({ stage, label, percent: pct, detail, bytesDone: 0, bytesTotal: 0 });
      });
    }
    err.failedStage = lastStage;
    err.rolledBack = rolledBackCount > 0;
    err.rolledBackCount = rolledBackCount;
    err.durationMs = Date.now() - startedAt;
    throw err;
  } finally {
    if (tempFilePath) {
      await fs.promises.unlink(tempFilePath).catch(() => {});
    }
  }
}

async function runBackgroundMigrationJob(items, { mode = "batch", priority = "all", batchSize = 25, actor = "admin", preloadedJob = null } = {}) {
  const job = preloadedJob || (await loadOrRecoverJob());
  if (!preloadedJob && activeJobRunning) return job;

  activeJobRunning = true;
  activeAbortController = new AbortController();
  const { signal } = activeAbortController;

  const normalizedQueue = items.map((it) => normalizeItemSnapshot(it));
  job.status = "running";
  job.mode = mode;
  job.actor = actor;
  job.priority = priority;
  job.batchSize = batchSize;
  job.startedAt = new Date();
  job.finishedAt = null;
  job.totalCount = normalizedQueue.length;
  job.completedCount = 0;
  job.successCount = 0;
  job.failedCount = 0;
  job.skippedCount = 0;
  job.cancelledCount = 0;
  job.currentIndex = 0;
  job.currentItem = null;
  job.currentStage = "starting";
  job.currentStageLabel = "Starting job";
  job.currentPercent = 0;
  job.currentBytesDone = 0;
  job.currentBytesTotal = 0;
  job.currentDetail = `Queued ${normalizedQueue.length} item${normalizedQueue.length === 1 ? "" : "s"}`;
  job.currentStartedAt = null;
  job.cancelRequested = false;
  job.stageEvents = [];
  job.queue = normalizedQueue;
  job.statusMessage = `Starting ${mode === "batch" ? "sequential batch" : "safe retry"} (${normalizedQueue.length} item${normalizedQueue.length === 1 ? "" : "s"})…`;
  pushStageEvent(job, "starting", job.statusMessage);
  activeJobMemory = job;
  await persistJobState(job, { force: true });

  const removeFromFailed = (itemId) => {
    job.failedItems = job.failedItems.filter((f) => f.id !== itemId);
  };

  const upsertFailed = (item, failedStage, errorMsg) => {
    const idx = job.failedItems.findIndex((f) => f.id === item.id);
    const updated = normalizeItemSnapshot(item, {
      attempts: Number(idx >= 0 ? job.failedItems[idx].attempts : item.attempts || 0) + 1,
      failedStage: failedStage || "unknown",
      lastError: String(errorMsg || "Migration failed").slice(0, 1000),
      lastAttemptAt: new Date(),
    });
    if (idx >= 0) job.failedItems[idx] = updated;
    else job.failedItems.unshift(updated);
  };

  try {
    for (let i = 0; i < normalizedQueue.length; i += 1) {
      if (job.cancelRequested || signal.aborted) {
        job.status = "cancelled";
        job.statusMessage = `Cancelled by admin after ${job.completedCount} / ${job.totalCount} (${job.successCount} passed, ${job.failedCount} failed). Unmigrated items remain safe in MongoDB.`;
        break;
      }

      const item = normalizedQueue[i];
      job.currentIndex = i + 1;
      job.currentItem = item;
      job.currentStartedAt = new Date();
      job.currentStage = "checking";
      job.currentStageLabel = "Preparing item";
      job.currentPercent = 0;
      job.currentBytesDone = 0;
      job.currentBytesTotal = 0;
      job.currentDetail = `${item.collectionName}.${item.field}`;
      job.stageEvents = [];
      job.statusMessage = `Item ${i + 1} / ${normalizedQueue.length}: ${item.label}`;
      pushStageEvent(job, "starting", `Started item ${i + 1}/${normalizedQueue.length}: ${item.label}`);
      await persistJobState(job, { force: true });

      const itemStartMs = Date.now();
      try {
        const result = await executeSingleItemMigration(item, {
          signal,
          onStage: ({ stage, label, percent, detail, bytesDone, bytesTotal }) => {
            const stageChanged = job.currentStage !== stage;
            job.currentStage = stage;
            job.currentStageLabel = label;
            job.currentPercent = Math.max(0, Math.min(100, Number(percent || 0)));
            job.currentBytesDone = Number(bytesDone || 0);
            job.currentBytesTotal = Number(bytesTotal || 0);
            job.currentDetail = String(detail || "").slice(0, 400);
            if (stageChanged || stage === "rollback") {
              pushStageEvent(job, stage, `${label}${detail ? ` — ${detail}` : ""}`);
            }
            persistJobState(job, { force: stageChanged });
          },
        });

        if (result.skipped) {
          job.skippedCount += 1;
          removeFromFailed(item.id);
          job.logs.unshift({
            id: crypto.randomBytes(6).toString("hex"),
            time: formatClock(),
            timestamp: new Date(),
            priority: item.priority,
            label: item.label,
            collectionName: item.collectionName,
            docId: item.docId,
            itemId: item.id,
            r2Key: item.r2KeyPreview || "",
            newUrl: result.newUrl || "",
            status: "skipped",
            ok: true,
            stage: "checking",
            error: result.reason || "Already migrated",
            durationMs: result.durationMs || Date.now() - itemStartMs,
            bytes: 0,
            rolledBack: false,
          });
        } else {
          job.successCount += 1;
          removeFromFailed(item.id);
          job.logs.unshift({
            id: crypto.randomBytes(6).toString("hex"),
            time: formatClock(),
            timestamp: new Date(),
            priority: item.priority,
            label: item.label,
            collectionName: item.collectionName,
            docId: item.docId,
            itemId: item.id,
            r2Key: result.r2Key || item.r2KeyPreview || "",
            newUrl: result.newUrl || "",
            tiers: result.tiers || [],
            status: "success",
            ok: true,
            stage: "done",
            durationMs: result.durationMs || Date.now() - itemStartMs,
            bytes: result.bytes || 0,
            rolledBack: false,
          });
        }
      } catch (err) {
        const aborted = isAbortError(err, signal) || job.cancelRequested;
        const failedStage = err.failedStage || job.currentStage || "unknown";
        const rolledBack = Boolean(err.rolledBack);

        if (aborted) {
          job.cancelledCount += 1;
          pushStageEvent(job, "cancelled", `Cancelled during "${failedStage}". MongoDB left unchanged${rolledBack ? "; partial R2 upload removed." : "."}`);
          job.logs.unshift({
            id: crypto.randomBytes(6).toString("hex"),
            time: formatClock(),
            timestamp: new Date(),
            priority: item.priority,
            label: item.label,
            collectionName: item.collectionName,
            docId: item.docId,
            itemId: item.id,
            r2Key: item.r2KeyPreview || "",
            status: "cancelled",
            ok: false,
            stage: failedStage,
            error: `Cancelled by admin during ${failedStage}. MongoDB URL kept unchanged${rolledBack ? " and partial R2 files cleaned up." : "."}`,
            durationMs: err.durationMs || Date.now() - itemStartMs,
            bytes: 0,
            rolledBack,
          });
          job.status = "cancelled";
          job.statusMessage = `Cancelled by admin during "${item.label}". MongoDB URL kept unchanged${rolledBack ? " (partial upload removed)." : "."}`;
          job.completedCount += 1;
          job.logs = job.logs.slice(0, MAX_PERSISTED_LOGS);
          break;
        }

        job.failedCount += 1;
        upsertFailed(item, failedStage, err.message || "Failed migrating item to R2");
        pushStageEvent(job, "failed", `Failed at "${failedStage}": ${err.message}${rolledBack ? " (partial R2 upload rolled back)" : ""}`);
        job.logs.unshift({
          id: crypto.randomBytes(6).toString("hex"),
          time: formatClock(),
          timestamp: new Date(),
          priority: item.priority,
          label: item.label,
          collectionName: item.collectionName,
          docId: item.docId,
          itemId: item.id,
          r2Key: item.r2KeyPreview || "",
          status: "failed",
          ok: false,
          stage: failedStage,
          error: `${err.message || "Migration failed"}${rolledBack ? " [partial R2 upload rolled back; MongoDB unchanged]" : " [MongoDB unchanged]"}`,
          durationMs: err.durationMs || Date.now() - itemStartMs,
          bytes: 0,
          rolledBack,
        });
      }

      job.completedCount += 1;
      job.logs = job.logs.slice(0, MAX_PERSISTED_LOGS);
      await persistJobState(job, { force: true });
    }

    if (job.status !== "cancelled") {
      if (job.failedCount > 0) {
        job.status = "completed_with_errors";
        job.statusMessage = `Finished with errors: ${job.successCount} passed, ${job.failedCount} failed, ${job.skippedCount} skipped. Failed items stayed unchanged in MongoDB and are ready to retry.`;
      } else {
        job.status = "completed";
        job.statusMessage = `Batch complete: ${job.successCount} passed${job.skippedCount ? `, ${job.skippedCount} already migrated` : ""}. All URLs verified on R2 and saved to MongoDB.`;
      }
    }
  } catch (outerErr) {
    console.error("[r2Migration] Runner fatal error:", outerErr);
    job.status = "completed_with_errors";
    job.statusMessage = `Migration runner stopped unexpectedly: ${outerErr.message}`;
  } finally {
    job.finishedAt = new Date();
    job.currentItem = null;
    job.currentStartedAt = null;
    job.currentStage = job.status;
    job.currentStageLabel =
      job.status === "cancelled"
        ? "Cancelled"
        : job.status === "completed_with_errors"
          ? "Finished with errors"
          : "Completed";
    job.currentPercent = job.status === "completed" ? 100 : job.currentPercent;
    job.currentDetail = "";
    job.cancelRequested = false;
    activeJobRunning = false;
    activeAbortController = null;
    await persistJobState(job, { force: true });
  }

  return job;
}

export async function getR2MigrationStatus(req, res) {
  try {
    const lite = String(req.query?.lite || "") === "1";
    const job = await loadOrRecoverJob();
    const payload = {
      ok: true,
      r2Configured: isR2Configured(),
      r2Diagnosis: diagnoseR2Config(),
      r2PublicUrl: getR2PublicBaseUrl(),
      bucketName: String(process.env.R2_BUCKET_NAME || "").trim(),
      job: sanitizeJobForClient(job),
    };

    if (!lite) {
      const scan = await scanRemainingItems({ priorityFilter: "all", limit: 0 });
      payload.counts = {
        reelsVideos: scan.videosCount,
        imagesAndFiles: scan.imagesCount,
        total: scan.totalCount,
      };
      payload.preview = scan.items.slice(0, 15);
    }

    return res.json(payload);
  } catch (err) {
    console.error("[r2Migration] getStatus error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to scan ImageKit media items." });
  }
}

export async function startR2MigrationJob(req, res) {
  if (!isR2Configured()) {
    return res.status(400).json({
      ok: false,
      error: "Cloudflare R2 credentials are missing (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL).",
    });
  }
  await loadOrRecoverJob();
  if (activeJobRunning) {
    return res.status(409).json({
      ok: false,
      error: "A migration job is already running. Cancel or wait for it to finish first.",
      job: sanitizeJobForClient(activeJobMemory),
    });
  }

  try {
    const priority = ["videos", "images", "all"].includes(String(req.body?.priority || "all"))
      ? String(req.body.priority)
      : "all";
    const parsedLimit = Number.parseInt(String(req.body?.limit || "25"), 10);
    const limit = Math.max(1, Math.min(50, Number.isFinite(parsedLimit) ? parsedLimit : 25));

    const scan = await scanRemainingItems({ priorityFilter: priority, limit });
    if (!scan.items.length) {
      return res.json({
        ok: true,
        started: false,
        message: "No matching ImageKit items remaining for that filter.",
        counts: {
          reelsVideos: scan.videosCount,
          imagesAndFiles: scan.imagesCount,
          total: scan.totalCount,
        },
        job: sanitizeJobForClient(activeJobMemory),
      });
    }

    if (activeJobRunning) {
      return res.status(409).json({
        ok: false,
        error: "A migration job is already running. Cancel or wait for it to finish first.",
        job: sanitizeJobForClient(activeJobMemory),
      });
    }

    const job = activeJobMemory || createEmptyJobState();
    activeJobRunning = true;
    setImmediate(() => {
      runBackgroundMigrationJob(scan.items, {
        mode: "batch",
        priority,
        batchSize: limit,
        actor: String(req.admin?.username || "admin"),
        preloadedJob: job,
      }).catch((err) => {
        activeJobRunning = false;
        console.error("[r2Migration] background start error:", err);
      });
    });

    const previewJob = job;
    return res.json({
      ok: true,
      started: true,
      queuedCount: scan.items.length,
      counts: {
        reelsVideos: scan.videosCount,
        imagesAndFiles: scan.imagesCount,
        total: scan.totalCount,
      },
      job: sanitizeJobForClient({
        ...previewJob,
        status: "running",
        mode: "batch",
        totalCount: scan.items.length,
        completedCount: 0,
        successCount: 0,
        failedCount: 0,
        skippedCount: 0,
        cancelledCount: 0,
        currentStage: "starting",
        currentStageLabel: "Starting job",
        statusMessage: `Starting sequential migration (${scan.items.length} item${scan.items.length === 1 ? "" : "s"})…`,
      }),
    });
  } catch (err) {
    console.error("[r2Migration] startJob error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to start migration job." });
  }
}

export async function cancelR2MigrationJob(req, res) {
  const job = await loadOrRecoverJob();
  if (!activeJobRunning) {
    return res.json({
      ok: true,
      cancelled: false,
      message: "No migration job is currently running.",
      job: sanitizeJobForClient(job),
    });
  }

  job.cancelRequested = true;
  job.status = "cancelling";
  job.currentStageLabel = "Cancelling & cleaning up…";
  job.statusMessage = "Cancel requested — aborting current transfer and cleaning up partial R2 files…";
  pushStageEvent(job, "cancelling", job.statusMessage);
  await persistJobState(job, { force: true });

  if (activeAbortController && !activeAbortController.signal.aborted) {
    const abortErr = new Error("Migration cancelled by admin");
    abortErr.name = "AbortError";
    activeAbortController.abort(abortErr);
  }

  return res.json({
    ok: true,
    cancelled: true,
    job: sanitizeJobForClient(job),
  });
}

export async function retryFailedR2MigrationItems(req, res) {
  if (!isR2Configured()) {
    return res.status(400).json({ ok: false, error: "Cloudflare R2 credentials are missing." });
  }
  const job = await loadOrRecoverJob();
  if (activeJobRunning) {
    return res.status(409).json({
      ok: false,
      error: "A migration job is already running.",
      job: sanitizeJobForClient(job),
    });
  }
  const snapshot = Array.isArray(job.failedItems) ? job.failedItems.map((it) => normalizeItemSnapshot(it)) : [];
  if (!snapshot.length) {
    return res.json({
      ok: true,
      started: false,
      message: "No failed items to retry.",
      job: sanitizeJobForClient(job),
    });
  }

  activeJobRunning = true;
  setImmediate(() => {
    runBackgroundMigrationJob(snapshot, {
      mode: "retry_all",
      priority: job.priority || "all",
      batchSize: Math.min(50, Math.max(1, snapshot.length)),
      actor: String(req.admin?.username || "admin"),
      preloadedJob: job,
    }).catch((err) => {
      activeJobRunning = false;
      console.error("[r2Migration] retry-failed error:", err);
    });
  });

  return res.json({
    ok: true,
    started: true,
    queuedCount: snapshot.length,
    job: sanitizeJobForClient({
      ...job,
      status: "running",
      mode: "retry_all",
      totalCount: snapshot.length,
      completedCount: 0,
      successCount: 0,
      failedCount: 0,
      skippedCount: 0,
      cancelledCount: 0,
      currentStage: "starting",
      currentStageLabel: "Starting retry",
      statusMessage: `Retrying ${snapshot.length} failed item${snapshot.length === 1 ? "" : "s"}…`,
    }),
  });
}

export async function retrySingleFailedR2Item(req, res) {
  if (!isR2Configured()) {
    return res.status(400).json({ ok: false, error: "Cloudflare R2 credentials are missing." });
  }
  const job = await loadOrRecoverJob();
  if (activeJobRunning) {
    return res.status(409).json({
      ok: false,
      error: "A migration job is already running.",
      job: sanitizeJobForClient(job),
    });
  }
  const itemId = String(req.body?.itemId || "").trim();
  const target = (job.failedItems || []).find((f) => f.id === itemId);
  if (!target) {
    return res.status(404).json({ ok: false, error: "Failed item not found in queue." });
  }

  const normalized = normalizeItemSnapshot(target);
  activeJobRunning = true;
  setImmediate(() => {
    runBackgroundMigrationJob([normalized], {
      mode: "retry_item",
      priority: normalized.priority === "video" ? "videos" : "images",
      batchSize: 1,
      actor: String(req.admin?.username || "admin"),
      preloadedJob: job,
    }).catch((err) => {
      activeJobRunning = false;
      console.error("[r2Migration] retry-item error:", err);
    });
  });

  return res.json({
    ok: true,
    started: true,
    queuedCount: 1,
    job: sanitizeJobForClient({
      ...job,
      status: "running",
      mode: "retry_item",
      totalCount: 1,
      completedCount: 0,
      successCount: 0,
      failedCount: 0,
      skippedCount: 0,
      cancelledCount: 0,
      currentStage: "starting",
      currentStageLabel: "Retrying item",
      statusMessage: `Retrying ${normalized.label}…`,
    }),
  });
}

export async function clearR2MigrationLogs(req, res) {
  const job = await loadOrRecoverJob();
  job.logs = [];
  if (!activeJobRunning) {
    job.stageEvents = [];
  }
  await persistJobState(job, { force: true });
  return res.json({ ok: true, job: sanitizeJobForClient(job) });
}

export async function fetchR2MigrationBatch(req, res) {
  try {
    const priority = ["videos", "images", "all"].includes(String(req.body?.priority || "all"))
      ? String(req.body.priority)
      : "all";
    const parsedLimit = Number.parseInt(String(req.body?.limit || "25"), 10);
    const limit = Math.max(1, Math.min(50, Number.isFinite(parsedLimit) ? parsedLimit : 25));

    const scan = await scanRemainingItems({ priorityFilter: priority, limit });
    return res.json({
      ok: true,
      counts: {
        reelsVideos: scan.videosCount,
        imagesAndFiles: scan.imagesCount,
        total: scan.totalCount,
      },
      batch: scan.items,
    });
  } catch (err) {
    console.error("[r2Migration] fetchBatch error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to fetch migration batch." });
  }
}

export async function migrateSingleR2Item(req, res) {
  if (!isR2Configured()) {
    return res.status(400).json({
      ok: false,
      error: "Cloudflare R2 credentials are missing (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, R2_PUBLIC_URL).",
    });
  }
  const item = req.body?.item || req.body || {};
  try {
    const result = await executeSingleItemMigration(item);
    return res.json({ ok: true, ...result });
  } catch (err) {
    const colName = getItemCollectionName(item);
    console.warn(`[r2Migration] Failed migrating ${colName}/${item.docId}:`, err.message);
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed migrating item to R2",
      stage: err.failedStage || "unknown",
      rolledBack: Boolean(err.rolledBack),
      collectionName: colName,
      collection: colName,
      docId: item.docId,
      sourceUrl: item.sourceUrl,
    });
  }
}

export async function bulkReplaceRemainingImageKitDomains(req, res) {
  if (!isR2Configured()) {
    return res.status(400).json({
      ok: false,
      error: "Cloudflare R2 credentials are required before running bulk domain replacement.",
    });
  }

  try {
    let updatedDocs = 0;
    let updatedRefs = 0;
    const rewrite = (val) => {
      if (typeof val !== "string" || !IMAGEKIT_URL_REGEX.test(val)) return { changed: false, value: val };
      const next = rewriteImageKitUrlToR2(val);
      if (next && next !== val) {
        updatedRefs += 1;
        return { changed: true, value: next };
      }
      return { changed: false, value: val };
    };

    const rewriteSimpleFields = async (Model, fields) => {
      const orClause = fields.map((f) => ({ [f]: IMAGEKIT_URL_REGEX }));
      const docs = await Model.find({ $or: orClause }).lean();
      for (const doc of docs) {
        const setObj = {};
        let touched = false;
        for (const field of fields) {
          const parts = field.split(".");
          const cur = parts.reduce((acc, k) => (acc ? acc[k] : undefined), doc);
          const r = rewrite(cur);
          if (r.changed) {
            setObj[field] = r.value;
            touched = true;
          }
        }
        if (touched) {
          await Model.updateOne({ _id: doc._id }, { $set: setObj });
          updatedDocs += 1;
        }
      }
    };

    // Posts (including arrays)
    const posts = await Posts.find({
      $or: [
        { mediaLinks: IMAGEKIT_URL_REGEX },
        { mediaHlsLinks: IMAGEKIT_URL_REGEX },
        { mediaPosters: IMAGEKIT_URL_REGEX },
        { fromPic: IMAGEKIT_URL_REGEX },
      ],
    }).lean();
    for (const p of posts) {
      const setObj = {};
      let touched = false;
      for (const arrField of ["mediaLinks", "mediaHlsLinks", "mediaPosters"]) {
        if (Array.isArray(p[arrField])) {
          let arrChanged = false;
          const nextArr = p[arrField].map((u) => {
            const r = rewrite(u);
            if (r.changed) arrChanged = true;
            return r.value;
          });
          if (arrChanged) {
            setObj[arrField] = nextArr;
            touched = true;
          }
        }
      }
      const fp = rewrite(p.fromPic);
      if (fp.changed) {
        setObj.fromPic = fp.value;
        touched = true;
      }
      if (touched) {
        await Posts.updateOne({ _id: p._id }, { $set: setObj });
        updatedDocs += 1;
      }
    }

    // Users (including comma-separated gallaryLinks and profileImages)
    const users = await userModel
      .find({
        $or: [
          { profileLink: IMAGEKIT_URL_REGEX },
          { gallaryLinks: IMAGEKIT_URL_REGEX },
          { profileImages: IMAGEKIT_URL_REGEX },
        ],
      })
      .lean();
    for (const u of users) {
      const setObj = {};
      let touched = false;
      const pl = rewrite(u.profileLink);
      if (pl.changed) {
        setObj.profileLink = pl.value;
        touched = true;
      }
      if (typeof u.gallaryLinks === "string" && IMAGEKIT_URL_REGEX.test(u.gallaryLinks)) {
        let gChanged = false;
        const nextGallary = u.gallaryLinks
          .split(",")
          .map((s) => {
            const r = rewrite(s.trim());
            if (r.changed) gChanged = true;
            return r.value;
          })
          .join(",");
        if (gChanged) {
          setObj.gallaryLinks = nextGallary;
          touched = true;
        }
      }
      if (Array.isArray(u.profileImages)) {
        let piChanged = false;
        const nextPi = u.profileImages.map((s) => {
          const r = rewrite(s);
          if (r.changed) piChanged = true;
          return r.value;
        });
        if (piChanged) {
          setObj.profileImages = nextPi;
          touched = true;
        }
      }
      if (touched) {
        await userModel.updateOne({ _id: u._id }, { $set: setObj });
        updatedDocs += 1;
      }
    }

    // Arenas (image, hostPic, images[])
    const arenas = await Arena.find({
      $or: [{ image: IMAGEKIT_URL_REGEX }, { hostPic: IMAGEKIT_URL_REGEX }, { images: IMAGEKIT_URL_REGEX }],
    }).lean();
    for (const ar of arenas) {
      const setObj = {};
      let touched = false;
      for (const f of ["image", "hostPic"]) {
        const r = rewrite(ar[f]);
        if (r.changed) {
          setObj[f] = r.value;
          touched = true;
        }
      }
      if (Array.isArray(ar.images)) {
        let ic = false;
        const nextImgs = ar.images.map((s) => {
          const r = rewrite(s);
          if (r.changed) ic = true;
          return r.value;
        });
        if (ic) {
          setObj.images = nextImgs;
          touched = true;
        }
      }
      if (touched) {
        await Arena.updateOne({ _id: ar._id }, { $set: setObj });
        updatedDocs += 1;
      }
    }

    // Institutions (crestUrl, coverUrl, gallery[].url)
    const insts = await InstitutionProfile.find({
      $or: [
        { crestUrl: IMAGEKIT_URL_REGEX },
        { coverUrl: IMAGEKIT_URL_REGEX },
        { "gallery.url": IMAGEKIT_URL_REGEX },
      ],
    }).lean();
    for (const inst of insts) {
      const setObj = {};
      let touched = false;
      for (const f of ["crestUrl", "coverUrl"]) {
        const r = rewrite(inst[f]);
        if (r.changed) {
          setObj[f] = r.value;
          touched = true;
        }
      }
      if (Array.isArray(inst.gallery)) {
        inst.gallery.forEach((g, idx) => {
          const r = rewrite(g?.url);
          if (r.changed) {
            setObj[`gallery.${idx}.url`] = r.value;
            touched = true;
          }
        });
      }
      if (touched) {
        await InstitutionProfile.updateOne({ _id: inst._id }, { $set: setObj });
        updatedDocs += 1;
      }
    }

    // NotificationUnit (bannerImage, variants[].bannerImage)
    const units = await NotificationUnit.find({
      $or: [{ bannerImage: IMAGEKIT_URL_REGEX }, { "variants.bannerImage": IMAGEKIT_URL_REGEX }],
    }).lean();
    for (const unit of units) {
      const setObj = {};
      let touched = false;
      const b = rewrite(unit.bannerImage);
      if (b.changed) {
        setObj.bannerImage = b.value;
        touched = true;
      }
      if (Array.isArray(unit.variants)) {
        unit.variants.forEach((v, idx) => {
          const vb = rewrite(v?.bannerImage);
          if (vb.changed) {
            setObj[`variants.${idx}.bannerImage`] = vb.value;
            touched = true;
          }
        });
      }
      if (touched) {
        await NotificationUnit.updateOne({ _id: unit._id }, { $set: setObj });
        updatedDocs += 1;
      }
    }

    // All remaining standard-field collections
    await Promise.all([
      rewriteSimpleFields(StudyFile, ["fileUrl", "ownerAvatar"]),
      rewriteSimpleFields(Group, ["icon", "uiTheme.wallpaper"]),
      rewriteSimpleFields(Messages, ["image"]),
      rewriteSimpleFields(groupMessages, ["text", "senderAvatar"]),
      rewriteSimpleFields(UserStatus, ["mediaUrl", "authorAvatar"]),
      rewriteSimpleFields(Announcement, ["image", "authorAvatar"]),
      rewriteSimpleFields(Timetable, ["image", "authorAvatar"]),
      rewriteSimpleFields(Notic, ["mediaImage", "actorAvatar"]),
      rewriteSimpleFields(JobListing, ["image", "avatar"]),
      rewriteSimpleFields(MabsListing, ["image", "avatar"]),
      rewriteSimpleFields(TmtPost, ["postImage", "ownerAvatar"]),
      rewriteSimpleFields(Application, ["signatureUrl"]),
    ]);

    try {
      const job = await loadOrRecoverJob();
      job.logs.unshift({
        id: crypto.randomBytes(6).toString("hex"),
        time: formatClock(),
        timestamp: new Date(),
        priority: "image",
        label: "Bulk Domain Replace (Safety Sweep)",
        collectionName: "All DB",
        docId: `${updatedDocs} docs`,
        itemId: "",
        r2Key: getR2PublicBaseUrl(),
        newUrl: `Updated ${updatedRefs} URL references across ${updatedDocs} docs`,
        status: "success",
        ok: true,
        stage: "updating_db",
        durationMs: 0,
        bytes: 0,
        rolledBack: false,
      });
      job.logs = job.logs.slice(0, MAX_PERSISTED_LOGS);
      await persistJobState(job, { force: true });
    } catch {}

    await AdminAuditLog.create({
      event: "r2_bulk_domain_replace",
      actor: String(req.admin?.username || "admin"),
      ip: getClientIp(req),
      status: "ok",
      detail: `Replaced ${updatedRefs} ImageKit URLs across ${updatedDocs} documents -> ${getR2PublicBaseUrl()}`,
    }).catch(() => {});

    return res.json({
      ok: true,
      updatedDocs,
      updatedRefs,
      r2PublicUrl: getR2PublicBaseUrl(),
      actor: req.admin?.username || "admin",
      ip: getClientIp(req),
    });
  } catch (err) {
    console.error("[r2Migration] Bulk replace error:", err.message);
    return res.status(500).json({ ok: false, error: "Bulk domain replacement failed." });
  }
}
