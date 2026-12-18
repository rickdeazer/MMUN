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
  StudyFile,
  Timetable,
  TmtPost,
  UserStatus,
  groupMessages,
  userModel,
} from "../../models/models.js";
import { createRateLimiter, getClientIp } from "../../middlewares/rateLimiter.js";
import {
  downloadImageKitMediaToFile,
  extractImageKitPathInfo,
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
    collection,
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
    if (updated) {
      await userModel.updateOne({ _id: docId }, { $set: { gallaryLinks: parts.join(",") } });
    }
    return;
  }

  if (collection === "InstitutionProfile" && field === "gallery.url") {
    if (!Number.isInteger(index) || index < 0) throw new Error("Invalid gallery index");
    await InstitutionProfile.updateOne(
      { _id: docId },
      { $set: { [`gallery.${index}.url`]: newUrl } },
    );
    return;
  }

  if (collection === "NotificationUnit" && field === "variants.bannerImage") {
    if (!Number.isInteger(index) || index < 0) throw new Error("Invalid variant index");
    await NotificationUnit.updateOne(
      { _id: docId },
      { $set: { [`variants.${index}.bannerImage`]: newUrl } },
    );
    return;
  }

  if (collection === "StudyFile" && field === "fileUrl") {
    const setObj = { fileUrl: newUrl };
    if (newR2Key) setObj.imagekitFileId = newR2Key;
    await StudyFile.updateOne({ _id: docId }, { $set: setObj });
    return;
  }

  if (field === "mediaLinks" || field === "mediaPosters" || field === "profileImages" || field === "images") {
    if (!Number.isInteger(index) || index < 0) throw new Error(`Invalid array index for ${field}`);
    await Model.updateOne({ _id: docId }, { $set: { [`${field}.${index}`]: newUrl } });
    return;
  }

  if (["profileLink", "fromPic", "ownerAvatar", "icon", "uiTheme.wallpaper", "image", "text", "senderAvatar", "mediaUrl", "authorAvatar", "hostPic", "mediaImage", "actorAvatar", "avatar", "postImage", "crestUrl", "coverUrl", "bannerImage", "signatureUrl"].includes(field)) {
    await Model.updateOne({ _id: docId }, { $set: { [field]: newUrl } });
    return;
  }

  throw new Error(`Unsupported target field "${field}" on ${collection}`);
}

export async function getR2MigrationStatus(req, res) {
  try {
    const scan = await scanRemainingItems({ priorityFilter: "all", limit: 0 });
    return res.json({
      ok: true,
      r2Configured: isR2Configured(),
      r2PublicUrl: getR2PublicBaseUrl(),
      bucketName: String(process.env.R2_BUCKET_NAME || "").trim(),
      counts: {
        reelsVideos: scan.videosCount,
        imagesAndFiles: scan.imagesCount,
        total: scan.totalCount,
      },
      preview: scan.items.slice(0, 15),
    });
  } catch (err) {
    console.error("[r2Migration] getStatus error:", err.message);
    return res.status(500).json({ ok: false, error: "Failed to scan ImageKit media items." });
  }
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
  const collection = String(item.collection || "").trim();
  const docId = String(item.docId || "").trim();
  const field = String(item.field || "").trim();
  const index = item.index === null || item.index === undefined ? null : Number(item.index);
  const sourceUrl = String(item.sourceUrl || "").trim();
  const kind = String(item.kind || "image").trim();

  if (!MODEL_REGISTRY.has(collection) || !mongoose.isValidObjectId(docId) || !field || !sourceUrl) {
    return res.status(400).json({ ok: false, error: "Invalid migration item descriptor." });
  }
  if (!isAllowedImageKitUrl(sourceUrl)) {
    return res.status(400).json({ ok: false, error: "Source URL is not an allowed ImageKit URL." });
  }

  await fs.promises.mkdir(MIGRATION_TMP_DIR, { recursive: true });
  const tempToken = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  let tempFilePath = "";

  try {
    const info = extractImageKitPathInfo(sourceUrl);

    if (collection === "Posts" && kind === "reel_video") {
      const mediaIdx = Number.isInteger(index) && index >= 0 ? index : 0;
      const tempExt = info.ext && info.ext !== ".m3u8" ? info.ext : ".mp4";
      tempFilePath = path.join(MIGRATION_TMP_DIR, `vid_${tempToken}${tempExt}`);

      // If source is raw video (.mp4/.mov/etc.), download locally to disk; if .m3u8, ffmpeg reads stream directly
      const inputSource =
        info.ext === ".m3u8"
          ? info.sourceUrl
          : (await downloadImageKitMediaToFile(info.sourceUrl, tempFilePath, { maxBytes: 300 * 1024 * 1024 })).filePath;

      const r2Prefix = info.withoutExt;
      const posterR2Key = `${r2Prefix}/poster.webp`;
      const result = await transcodeInputToAdaptiveHls(inputSource, `mig_${docId}_${mediaIdx}_${tempToken}`, {
        r2KeyPrefix: r2Prefix,
        posterR2Key,
      });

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
      await Posts.updateOne({ _id: docId }, { $set: updateSet });

      return res.json({
        ok: true,
        collection,
        docId,
        field,
        index: mediaIdx,
        sourceUrl,
        newUrl: result.hlsUrl,
        posterUrl: result.posterUrl || "",
        r2Key: `${r2Prefix}/master.m3u8`,
        tiers: result.tiers,
      });
    }

    // Standard Image / Avatar / Document / Poster migration preserving exact ImageKit path key
    const existingHead = await headR2Object(info.r2Key);
    let finalUrl = "";
    if (existingHead) {
      const { getR2KeyUrl } = await import("../r2Storage.js");
      finalUrl = getR2KeyUrl(info.r2Key);
    } else {
      const tempExt = info.ext || ".bin";
      tempFilePath = path.join(MIGRATION_TMP_DIR, `asset_${tempToken}${tempExt}`);
      const dl = await downloadImageKitMediaToFile(info.sourceUrl, tempFilePath, {
        maxBytes: 60 * 1024 * 1024,
      });
      const uploaded = await uploadFileToR2({
        key: info.r2Key,
        filePath: dl.filePath,
        contentType: dl.contentType,
      });
      finalUrl = uploaded.url;
    }

    await applyMigratedUrlToRecord({
      collection,
      docId,
      field,
      index,
      newUrl: finalUrl,
      newR2Key: info.r2Key,
      sourceUrl,
    });

    // Also update matching cached avatar references pointing to this exact ImageKit file URL
    if (finalUrl && ["profileLink", "fromPic", "icon", "ownerAvatar", "authorAvatar", "actorAvatar"].includes(field)) {
      await Promise.all([
        Posts.updateMany({ fromPic: sourceUrl }, { $set: { fromPic: finalUrl } }).catch(() => {}),
        Notic.updateMany({ actorAvatar: sourceUrl }, { $set: { actorAvatar: finalUrl } }).catch(() => {}),
        Announcement.updateMany({ authorAvatar: sourceUrl }, { $set: { authorAvatar: finalUrl } }).catch(() => {}),
        UserStatus.updateMany({ authorAvatar: sourceUrl }, { $set: { authorAvatar: finalUrl } }).catch(() => {}),
        StudyFile.updateMany({ ownerAvatar: sourceUrl }, { $set: { ownerAvatar: finalUrl } }).catch(() => {}),
      ]);
    }

    return res.json({
      ok: true,
      collection,
      docId,
      field,
      index,
      sourceUrl,
      newUrl: finalUrl,
      r2Key: info.r2Key,
    });
  } catch (err) {
    console.warn(`[r2Migration] Failed migrating ${collection}/${docId}:`, err.message);
    return res.status(500).json({
      ok: false,
      error: err.message || "Failed migrating item to R2",
      collection,
      docId,
      sourceUrl,
    });
  } finally {
    if (tempFilePath) {
      await fs.promises.unlink(tempFilePath).catch(() => {});
    }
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
