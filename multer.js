import dotenv from "dotenv";
dotenv.config();

import multer from "multer";
import fs from "fs";
import ImageKit from "imagekit";
import {
  isR2Configured,
  uploadToR2,
  deleteFromR2,
} from "./Controllers/r2Storage.js";

const legacyImageKit =
  process.env.publicKey && process.env.privateKey && process.env.urlEndpoint
    ? new ImageKit({
        publicKey: process.env.publicKey,
        privateKey: process.env.privateKey,
        urlEndpoint: process.env.urlEndpoint,
      })
    : null;

export const imagekit = {
  upload: async (options = {}) => {
    if (isR2Configured()) {
      return uploadToR2(options);
    }
    if (legacyImageKit) {
      return legacyImageKit.upload(options);
    }
    throw new Error(
      "Cloudflare R2 is not configured (set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME, and R2_PUBLIC_URL)",
    );
  },
  deleteFile: async (fileIdOrKey) => {
    if (isR2Configured() && fileIdOrKey && !/^[a-f0-9]{24}$/i.test(String(fileIdOrKey))) {
      return deleteFromR2(fileIdOrKey);
    }
    if (legacyImageKit && fileIdOrKey) {
      return legacyImageKit.deleteFile(fileIdOrKey);
    }
    if (isR2Configured() && fileIdOrKey) {
      return deleteFromR2(fileIdOrKey);
    }
    return false;
  },
};
const ensureDir = (dir) => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
};

ensureDir("./uploads/profile");
ensureDir("./uploads/gallery");

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname.startsWith("prof")) cb(null, "./uploads/profile");
    else cb(null, "./uploads/gallery");
  },
  filename: (req, file, cb) => {
    const safe = file.originalname.replace(/\s+/g, "-");
    cb(null, `${Date.now()}-${Math.round(Math.random() * 1e9)}-${safe}`);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: Infinity,
  },
  fileFilter: (req, file, cb) => {
    cb(null, true);
  },
});

export default upload;
