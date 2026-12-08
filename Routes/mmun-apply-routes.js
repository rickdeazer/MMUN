import express from "express";
import fs from "fs";
import { Application } from "../models/models.js";
import { authenticate } from "../middlewares/validations.js";
import upload, { imagekit } from "../multer.js";
import { AuthWalk } from "../Controllers/AuthWalkThrough.js";
import { globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  notifySpecialistApplicationStatus,
  notifySpecialistApplicationSubmitted,
} from "../Controllers/noticspagecontroller.js";

const applyRouter = express.Router();
applyRouter.use(globalLimiter);

const VALID_ROLES = [
  "design",
  "features",
  "stakeholders",
  "marketing",
  "developer",
  "feedback",
];

const VALID_YEARS = [
  "First Year",
  "Second Year",
  "Third Year",
  "Fourth Year",
  "Fifth Year",
  "Postgraduate",
  "Graduated",
];

const VALID_GENDERS = ["Male", "Female", "Non-binary", "Prefer not to say"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validationError(res, message, field = null) {
  return res.status(422).json({
    success: false,
    message,
    ...(field && { field }),
  });
}

function cleanStr(v) {
  return typeof v === "string" ? v.trim() : "";
}

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE 1 — Upload signature image → ImageKit (streamed)
// POST /upload-signature
// ─────────────────────────────────────────────────────────────────────────────
applyRouter.post(
  "/upload-signature",
  writeLimiter,
  authenticate,
  upload.single("image"),
  async (req, res) => {
    if (!req.file) {
      return res
        .status(400)
        .json({ success: false, message: "No signature file provided" });
    }

    const allowedMimes = ["image/png", "image/jpeg", "image/webp"];
    if (!allowedMimes.includes(req.file.mimetype)) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res.status(400).json({
        success: false,
        message: "Invalid file type — only PNG, JPEG or WEBP allowed",
      });
    }

    // 2 MB max
    if (req.file.size > 2 * 1024 * 1024) {
      await fs.promises.unlink(req.file.path).catch(() => {});
      return res
        .status(400)
        .json({ success: false, message: "Signature file too large (max 2 MB)" });
    }

    let fileStream = null;
    try {
      fileStream = fs.createReadStream(req.file.path);
      const result = await imagekit.upload({
        file: fileStream,
        fileName: `sig_${req.user.username}_${Date.now()}.png`,
        folder: "/application-signatures",
        useUniqueFileName: true,
      });

      return res.json({ success: true, url: result.url });
    } catch (err) {
      console.error("[upload-signature] ImageKit error:", err);
      return res.status(500).json({
        success: false,
        message: "Signature upload failed — please try again",
      });
    } finally {
      fileStream?.destroy();
      await fs.promises.unlink(req.file.path).catch(() => {});
    }
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE 2 — Submit application
// POST /apply
// ─────────────────────────────────────────────────────────────────────────────
applyRouter.post("/apply", writeLimiter, authenticate, async (req, res) => {
  try {
    const u = req.user;

    const {
      firstName,
      lastName,
      email,
      phone,
      dob,
      gender,
      institution,
      programme,
      acYear,
      role,
      roleSpecialization,
      skills,
      skillLevel,
      hoursPerWeek,
      portfolio,
      motivation,
      availableDays,
      signatureUrl,
      legalName,
    } = req.body;

    if (!cleanStr(firstName))
      return validationError(res, "First name is required", "firstName");
    if (cleanStr(firstName).length > 60)
      return validationError(res, "First name is too long", "firstName");

    if (!cleanStr(lastName))
      return validationError(res, "Last name is required", "lastName");
    if (cleanStr(lastName).length > 60)
      return validationError(res, "Last name is too long", "lastName");

    if (!cleanStr(email) || !EMAIL_RE.test(cleanStr(email)))
      return validationError(res, "A valid email address is required", "email");

    if (!cleanStr(phone) || cleanStr(phone).length < 7)
      return validationError(res, "A valid phone number is required", "phone");

    if (!dob || !DATE_RE.test(dob))
      return validationError(
        res,
        "Date of birth is required (YYYY-MM-DD)",
        "dob",
      );

    const dobDate = new Date(dob);
    const now = new Date();
    const ageYears = (now - dobDate) / (1000 * 60 * 60 * 24 * 365.25);
    if (Number.isNaN(dobDate.getTime()) || dobDate >= now)
      return validationError(res, "Date of birth must be in the past", "dob");
    if (ageYears < 15)
      return validationError(
        res,
        "Applicant must be at least 15 years old",
        "dob",
      );

    if (!VALID_GENDERS.includes(gender))
      return validationError(res, "Invalid gender value", "gender");

    if (!cleanStr(institution))
      return validationError(res, "Institution is required", "institution");
    if (!cleanStr(programme))
      return validationError(res, "Programme is required", "programme");
    if (!VALID_YEARS.includes(acYear))
      return validationError(res, "Invalid academic year", "acYear");

    if (!VALID_ROLES.includes(role))
      return validationError(res, "Invalid role selected", "role");

    if (!Array.isArray(skills) || skills.length === 0)
      return validationError(res, "At least one skill is required", "skills");
    if (skills.length > 20)
      return validationError(res, "Maximum 20 skills allowed", "skills");
    const cleanedSkills = skills
      .map((s) => cleanStr(s))
      .filter((s) => s.length > 0);
    if (cleanedSkills.length === 0)
      return validationError(res, "Skills cannot be empty strings", "skills");

    if (!cleanStr(skillLevel))
      return validationError(res, "Skill level is required", "skillLevel");
    if (!cleanStr(hoursPerWeek))
      return validationError(res, "Hours per week is required", "hoursPerWeek");

    if (!cleanStr(motivation) || cleanStr(motivation).length < 20)
      return validationError(
        res,
        "Motivation must be at least 20 characters",
        "motivation",
      );

    if (!cleanStr(signatureUrl) || !signatureUrl.startsWith("https://"))
      return validationError(
        res,
        "A valid signature URL is required — please upload your signature",
        "signatureUrl",
      );

    if (!cleanStr(legalName))
      return validationError(res, "Legal name is required", "legalName");

    const existing = await Application.findOne({ username: u.username, role });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `You have already applied for the ${role} role. Contact the team if you need to update your application.`,
      });
    }

    const application = new Application({
      username: u.username,
      firstName: cleanStr(firstName),
      lastName: cleanStr(lastName),
      email: cleanStr(email).toLowerCase(),
      phone: cleanStr(phone),
      dob,
      gender,
      institution: cleanStr(institution),
      programme: cleanStr(programme),
      acYear,
      role,
      roleSpecialization: cleanStr(roleSpecialization) || null,
      skills: cleanedSkills,
      skillLevel: cleanStr(skillLevel),
      hoursPerWeek: cleanStr(hoursPerWeek),
      portfolio: cleanStr(portfolio),
      motivation: cleanStr(motivation),
      availableDays: Array.isArray(availableDays)
        ? availableDays.filter((d) => typeof d === "string")
        : [],
      signatureUrl: cleanStr(signatureUrl),
      legalName: cleanStr(legalName),
    });

    await application.save();

    notifySpecialistApplicationSubmitted(application);

    return res.status(201).json({
      success: true,
      message: "Application submitted successfully",
      applicationId: application.username,
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "You have already applied for this role.",
      });
    }

    console.error("[apply] Error:", err);
    return res.status(500).json({
      success: false,
      message:
        "An unexpected error occurred — your draft is saved, please try again.",
    });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE 3 — Get all applications (founder/admin only)
// GET /applications
// ─────────────────────────────────────────────────────────────────────────────
applyRouter.get("/applications", authenticate, async (req, res) => {
  try {
    if (req.user.Role !== "Founder" && req.user.Role !== "Admin") {
      return res.status(403).json({ success: false, message: "Access denied" });
    }

    const { role, status, page = 1, limit = 20 } = req.query;
    const filter = {};
    if (role && VALID_ROLES.includes(role)) filter.role = role;
    if (status && ["pending", "reviewing", "accepted", "rejected"].includes(status))
      filter.status = status;

    const skip = (Number(page) - 1) * Number(limit);

    const [applications, total] = await Promise.all([
      Application.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(Number(limit))
        .lean(),
      Application.countDocuments(filter),
    ]);

    return res.json({
      success: true,
      applications,
      pagination: { total, page: Number(page), limit: Number(limit) },
    });
  } catch (err) {
    console.error("[applications] Error:", err);
    return res
      .status(500)
      .json({ success: false, message: "Failed to fetch applications" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE 4 — Update application status (founder/admin)
// PATCH /applications/:id/status
// ─────────────────────────────────────────────────────────────────────────────
applyRouter.patch(
  "/applications/:id/status",
  writeLimiter,
  authenticate,
  async (req, res) => {
    try {
      if (req.user.Role !== "Founder" && req.user.Role !== "Admin") {
        return res.status(403).json({ success: false, message: "Access denied" });
      }

      const { status } = req.body;
      const validStatuses = ["pending", "reviewing", "accepted", "rejected"];
      if (!validStatuses.includes(status)) {
        return res
          .status(422)
          .json({ success: false, message: "Invalid status value" });
      }

      const app = await Application.findByIdAndUpdate(
        req.params.id,
        { $set: { status } },
        { new: true },
      );

      if (!app) {
        return res
          .status(404)
          .json({ success: false, message: "Application not found" });
      }

      notifySpecialistApplicationStatus(app);

      return res.json({ success: true, application: app });
    } catch (err) {
      console.error("[applications status] Error:", err);
      return res
        .status(500)
        .json({ success: false, message: "Failed to update status" });
    }
  },
);

// ─────────────────────────────────────────────────────────────────────────────
// ROUTE 5 — Application page
// GET /specialists/applications
// ─────────────────────────────────────────────────────────────────────────────
applyRouter.get(
  "/specialists/applications",
  (req, res, next) => {
    const data = {
      message:
        "Please login to MMUN to access this service, via the Login page about to open.",
      redirecting: "login",
      errorCode: "403",
    };
    const takeBack = "specialists/applications";
    AuthWalk(req, data, "default", "applications", takeBack);
    next();
  },
  authenticate,
  async (req, res) => {
    try {
      const existing = await Application.findOne({ username: req.user.username });
      if (existing) {
        return res.render("job-applications", {
          role: existing.role,
          status: { existing: true },
        });
      }
      res.render("job-applications", { status: { existing: false } });
    } catch (err) {
      console.error("[specialists/applications] Error:", err);
      res.status(500).json({ success: false, message: "Something went wrong" });
    }
  },
);

export { applyRouter };
export default applyRouter;
