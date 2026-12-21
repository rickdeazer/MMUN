import mongoose from "mongoose";
import { JobListing, MabsListing, userModel } from "../../models/models.js";
import { uploadFilesToImageKit } from "../postingController.js";
import {
  formatRelativeTime,
  notifyJobsOrMabsEvent,
} from "../noticspagecontroller.js";

const VALID_JOB_TYPES = new Set([
  "Internship",
  "Attachment",
  "Part-time",
  "Full-time",
  "Freelance",
  "Campus Gig",
]);

const VALID_MABS_INTENTS = new Set(["For Sale", "Wanted", "Service", "Swap"]);
const VALID_WORK_MODES = new Set(["On-Site", "Remote", "Hybrid", "Flexible"]);
const VALID_APP_STATUSES = new Set(["Under Review", "Shortlisted", "Accepted", "Declined"]);
const VALID_SELLER_OFFER_STATUSES = new Set([
  "Pending",
  "Accepted",
  "Meetup Scheduled",
  "Completed",
  "Declined",
]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function isSafeHttpUrl(raw) {
  const val = String(raw || "").trim();
  if (!val) return true;
  try {
    const parsed = new URL(val);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isSafeMediaUrl(raw) {
  const val = String(raw || "").trim();
  if (!val) return true;
  if ((val.startsWith("/Assets/") || val.startsWith("/uploads/")) && !val.includes("..")) {
    return true;
  }
  return isSafeHttpUrl(val);
}

async function persistUploadedImage(file, folder, prefix) {
  if (!file) return "";
  const hasImageKit = Boolean(
    process.env.publicKey && process.env.privateKey && process.env.urlEndpoint,
  );
  if (hasImageKit) {
    try {
      const uploaded = await uploadFilesToImageKit([file], {
        folder,
        fileNamePrefix: prefix,
        maxFiles: 1,
      });
      if (uploaded[0]?.url) return uploaded[0].url;
    } catch (err) {
      console.warn("[jobsController] ImageKit upload warning:", err.message);
    }
  }
  if (file.filename) {
    const sub = file.fieldname?.startsWith("prof") ? "profile" : "gallery";
    return `/uploads/${sub}/${file.filename}`;
  }
  return "";
}

function formatJobDoc(doc, currentUsername = "") {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const apps = Array.isArray(obj.applications) ? obj.applications : [];
  const savedBy = Array.isArray(obj.savedBy) ? obj.savedBy : [];
  const myApp = currentUsername
    ? apps.find((a) => a.applicant === currentUsername)
    : null;
  const isMine = Boolean(currentUsername && obj.owner === currentUsername);

  return {
    id: String(obj._id || obj.id || ""),
    title: obj.title || "",
    company: obj.company || "",
    type: obj.type || "Internship",
    location: obj.location || "",
    workMode: obj.workMode || "On-Site",
    positions: Number(obj.positions || 1),
    criteria: obj.criteria || "",
    pay: obj.pay || "",
    deadline: obj.deadline || "",
    postedLabel: formatRelativeTime(obj.createdAt),
    applicants: Math.max(Number(obj.applicantsCount || 0), apps.length),
    skills: Array.isArray(obj.skills) ? obj.skills : [],
    description: obj.description || "",
    image: obj.image || "",
    owner: obj.owner || "",
    avatar: obj.avatar || "/Assets/media/defaultProfile.png",
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    isMine,
    closed: Boolean(obj.closed),
    isSaved: Boolean(currentUsername && savedBy.includes(currentUsername)),
    hasApplied: Boolean(myApp),
    myApplicationStatus: myApp ? myApp.status || "Under Review" : null,
    receivedApplications: isMine
      ? apps.map((a) => ({
          id: String(a._id || ""),
          applicant: a.applicant,
          applicantAvatar: a.applicantAvatar || "/Assets/media/defaultProfile.png",
          contact: a.contact,
          portfolio: a.portfolio || "",
          note: a.note,
          status: a.status || "Under Review",
          appliedAtLabel: formatRelativeTime(a.appliedAt),
        }))
      : [],
  };
}

function formatMabsDoc(doc, currentUsername = "") {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const interestedBy = Array.isArray(obj.interestedBy) ? obj.interestedBy : [];
  const offers = Array.isArray(obj.offers) ? obj.offers : [];
  const myOffer = currentUsername
    ? offers.find((o) => o.buyer === currentUsername)
    : null;
  const isMine = Boolean(currentUsername && obj.seller === currentUsername);

  return {
    id: String(obj._id || obj.id || ""),
    intent: obj.intent || "For Sale",
    category: obj.category || "Electronics",
    title: obj.title || "",
    price: Number(obj.price || 0),
    negotiable: Boolean(obj.negotiable),
    condition: obj.condition || "Like New",
    location: obj.location || "",
    description: obj.description || "",
    image: obj.image || "",
    seller: obj.seller || "",
    avatar: obj.avatar || "/Assets/media/defaultProfile.png",
    tradesCount: Number(obj.tradesCount || 1),
    verified: Boolean(obj.verified),
    status: obj.closed ? "Sold / Closed" : obj.status || "Available",
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    isMine,
    closed: Boolean(obj.closed),
    isInterested: Boolean(currentUsername && interestedBy.includes(currentUsername)),
    myOffer: myOffer
      ? {
          id: String(myOffer._id || ""),
          amount: Number(myOffer.amount || 0),
          meetupSpot: myOffer.meetupSpot || "",
          meetupTime: myOffer.meetupTime || "",
          msg: myOffer.message || "",
          status: myOffer.status || "Pending",
          sellerNote: myOffer.sellerNote || "",
          ts: myOffer.createdAt ? new Date(myOffer.createdAt).getTime() : Date.now(),
        }
      : null,
    offersCount: offers.length,
    receivedOffers: isMine
      ? offers.map((o) => ({
          id: String(o._id || ""),
          buyer: o.buyer,
          buyerAvatar: o.buyerAvatar || "/Assets/media/defaultProfile.png",
          amount: Number(o.amount || 0),
          meetupSpot: o.meetupSpot || "",
          meetupTime: o.meetupTime || "",
          message: o.message,
          status: o.status || "Pending",
          sellerNote: o.sellerNote || "",
          createdLabel: formatRelativeTime(o.createdAt),
          updatedLabel: formatRelativeTime(o.updatedAt || o.createdAt),
        }))
      : [],
  };
}

function emitJobsNotic({
  recipient = "",
  recipients = [],
  broadcast = false,
  actor,
  actorAvatar,
  catchyTag = "JOBS/MABS:",
  kindLabel,
  headline,
  body,
  mediaImage = "",
  targetType = "job",
  targetId,
  targetUrl = "/jobs",
  isHeadsUp = false,
  dedupeKey = null,
}) {
  if (!actor) return;
  const list = recipient ? [recipient] : recipients;
  if (!broadcast && (!list.length || (list.length === 1 && list[0] === actor))) return;

  notifyJobsOrMabsEvent({
    recipients: list,
    broadcast,
    async: true,
    actor,
    actorAvatar,
    catchyTag,
    kindLabel,
    headline,
    body,
    mediaImage,
    targetType,
    targetId: String(targetId || ""),
    targetUrl,
    isHeadsUp,
    dedupeKey,
  });
}

export async function getJobsState(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const [jobDocs, mabsDocs] = await Promise.all([
      JobListing.find({}).sort({ createdAt: -1, _id: -1 }).limit(80).lean(),
      MabsListing.find({}).sort({ createdAt: -1, _id: -1 }).limit(100).lean(),
    ]);

    const jobs = jobDocs.map((d) => formatJobDoc(d, username));
    const mabs = mabsDocs.map((d) => formatMabsDoc(d, username));

    const applications = [];
    for (const doc of jobDocs) {
      const mine = (doc.applications || []).find((a) => a.applicant === username);
      if (mine) {
        applications.push({
          jobId: String(doc._id),
          appliedAt: formatRelativeTime(mine.appliedAt),
          status: mine.status || "Under Review",
          note: mine.note || "",
        });
      }
    }

    const savedJobIds = jobs.filter((j) => j.isSaved).map((j) => j.id);
    const interestedMabsIds = mabs.filter((m) => m.isInterested).map((m) => m.id);
    const offersLog = {};
    for (const m of mabs) {
      if (m.myOffer) offersLog[m.id] = m.myOffer;
    }

    return res.json({
      success: true,
      jobs,
      mabs,
      applications,
      savedJobIds,
      interestedMabsIds,
      offersLog,
    });
  } catch (err) {
    console.error("[jobsController] getJobsState error:", err);
    return res.status(500).json({ success: false, error: "Failed to load Jobs & MABS state" });
  }
}

export async function createJob(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const b = req.body || {};
    const title = String(b.title || "").trim();
    const company = String(b.company || "").trim();
    const type = VALID_JOB_TYPES.has(String(b.type || "")) ? String(b.type) : "Internship";
    const location = String(b.location || "").trim();
    const workMode = VALID_WORK_MODES.has(String(b.workMode || "")) ? String(b.workMode) : "On-Site";
    const positionsNum = Number(b.positions ?? 1);
    const positions = Number.isFinite(positionsNum) && positionsNum >= 1 ? Math.min(500, Math.round(positionsNum)) : 1;
    const criteria = String(b.criteria || "").trim().slice(0, 800);
    const pay = String(b.pay || "").trim();
    const deadline = String(b.deadline || "").trim();
    const description = String(b.description || "").trim();

    if (!title || !company || !location || !pay || !deadline || !description) {
      return res.status(400).json({
        success: false,
        error: "Please fill in Title, Company, Location, Compensation, Deadline, and Description.",
      });
    }

    let skills = [];
    if (Array.isArray(b.skills)) {
      skills = b.skills.map((s) => String(s).trim()).filter(Boolean).slice(0, 12);
    } else if (typeof b.skills === "string" && b.skills.trim()) {
      skills = b.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 12);
    }

    let imageUrl = "";
    if (req.file) {
      imageUrl = await persistUploadedImage(req.file, "/jobs", "job");
    } else if (typeof b.image === "string" && isSafeMediaUrl(b.image)) {
      imageUrl = b.image.trim();
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const doc = await JobListing.create({
      title,
      company,
      type,
      location,
      workMode,
      positions,
      criteria,
      pay,
      deadline,
      skills,
      description,
      image: imageUrl,
      owner: username,
      avatar: userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png",
      closed: false,
      savedBy: [],
      applicantsCount: 0,
      applications: [],
    });

    emitJobsNotic({
      broadcast: true,
      actor: username,
      actorAvatar: doc.avatar,
      catchyTag: "JOB_DROP:",
      kindLabel: `New ${type}`,
      headline: `posted "${title}" at ${company}`,
      body: `${location} (${workMode}) · ${pay}. Tap to view & apply!`,
      mediaImage: imageUrl,
      targetType: "job",
      targetId: doc._id,
      targetUrl: `/jobs?tab=jobs&job=${encodeURIComponent(String(doc._id))}`,
      dedupeKey: `job-drop:${String(doc._id)}`,
    });

    return res.status(201).json({
      success: true,
      job: formatJobDoc(doc, username),
    });
  } catch (err) {
    console.error("[jobsController] createJob error:", err);
    return res.status(500).json({ success: false, error: "Could not publish job" });
  }
}

export async function applyToJob(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid job ID" });
    }

    const username = req.user.username.trim();
    const contact = String(req.body?.contact || "").trim();
    const portfolio = String(req.body?.portfolio || "").trim();
    const note = String(req.body?.note || "").trim();

    if (!contact || !note) {
      return res.status(400).json({
        success: false,
        error: "Please enter contact info and a short pitch.",
      });
    }
    if (portfolio && !isSafeHttpUrl(portfolio)) {
      return res.status(400).json({
        success: false,
        error: "Portfolio link must start with http:// or https://",
      });
    }

    const job = await JobListing.findById(id);
    if (!job || job.closed) {
      return res.status(404).json({ success: false, error: "Opportunity not found or closed." });
    }
    if (job.owner === username) {
      return res.status(400).json({ success: false, error: "You cannot apply to your own job post." });
    }

    const existing = job.applications.find((a) => a.applicant === username);
    if (existing) {
      return res.status(409).json({ success: false, error: "You have already applied to this opportunity." });
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const avatar = userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png";

    job.applications.unshift({
      applicant: username,
      applicantAvatar: avatar,
      contact,
      portfolio,
      note,
      status: "Under Review",
      appliedAt: new Date(),
    });
    job.applicantsCount = Math.max(Number(job.applicantsCount || 0) + 1, job.applications.length);
    await job.save();

    emitJobsNotic({
      recipient: job.owner,
      actor: username,
      actorAvatar: avatar,
      catchyTag: "JOB_APP:",
      kindLabel: "Job Application",
      headline: `applied for "${job.title}"`,
      body: `Contact: ${contact} — ${note.slice(0, 120)}`,
      targetType: "job",
      targetId: job._id,
      targetUrl: `/jobs?tab=jobs&job=${encodeURIComponent(String(job._id))}`,
      isHeadsUp: true,
      dedupeKey: `job-apply:${String(job._id)}:${username}`,
    });

    return res.status(201).json({
      success: true,
      applicants: job.applicantsCount,
      application: {
        jobId: String(job._id),
        appliedAt: "Just now",
        status: "Under Review",
        note,
      },
    });
  } catch (err) {
    console.error("[jobsController] applyToJob error:", err);
    return res.status(500).json({ success: false, error: "Could not submit application" });
  }
}

export async function withdrawJobApplication(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid job ID" });
    }

    const username = req.user.username.trim();
    const job = await JobListing.findById(id);
    if (!job) {
      return res.status(404).json({ success: false, error: "Opportunity not found" });
    }

    const beforeLen = job.applications.length;
    job.applications = job.applications.filter((a) => a.applicant !== username);
    if (job.applications.length < beforeLen) {
      job.applicantsCount = Math.max(0, Number(job.applicantsCount || 1) - 1);
      await job.save();
    }

    return res.json({ success: true, applicants: job.applicantsCount });
  } catch (err) {
    console.error("[jobsController] withdrawJobApplication error:", err);
    return res.status(500).json({ success: false, error: "Could not withdraw application" });
  }
}

export async function toggleSaveJob(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid job ID" });
    }
    const username = req.user.username.trim();
    const shouldSave = req.method === "POST";
    const updated = await JobListing.findByIdAndUpdate(
      id,
      shouldSave ? { $addToSet: { savedBy: username } } : { $pull: { savedBy: username } },
      { new: true },
    ).lean();
    if (!updated) {
      return res.status(404).json({ success: false, error: "Opportunity not found" });
    }
    return res.json({
      success: true,
      id: String(updated._id),
      isSaved: (updated.savedBy || []).includes(username),
    });
  } catch (err) {
    console.error("[jobsController] toggleSaveJob error:", err);
    return res.status(500).json({ success: false, error: "Could not update saved job" });
  }
}

export async function toggleJobStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid job ID" });
    }
    const username = req.user.username.trim();
    const job = await JobListing.findById(id);
    if (!job) return res.status(404).json({ success: false, error: "Opportunity not found" });
    if (job.owner !== username) {
      return res.status(403).json({ success: false, error: "Only the poster can update this listing." });
    }
    job.closed = !job.closed;
    await job.save();
    return res.json({ success: true, closed: job.closed });
  } catch (err) {
    console.error("[jobsController] toggleJobStatus error:", err);
    return res.status(500).json({ success: false, error: "Could not update listing status" });
  }
}

export async function updateJobApplicationStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id, appId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(appId)) {
      return res.status(400).json({ success: false, error: "Invalid job or application ID" });
    }
    const status = String(req.body?.status || "").trim();
    if (!VALID_APP_STATUSES.has(status)) {
      return res.status(400).json({ success: false, error: "Invalid application status." });
    }

    const username = req.user.username.trim();
    const job = await JobListing.findById(id);
    if (!job) return res.status(404).json({ success: false, error: "Opportunity not found" });
    if (job.owner !== username) {
      return res.status(403).json({ success: false, error: "Only the job poster can review applicants." });
    }

    const app = job.applications.id(appId);
    if (!app) return res.status(404).json({ success: false, error: "Application not found" });

    app.status = status;
    await job.save();

    emitJobsNotic({
      recipient: app.applicant,
      actor: username,
      actorAvatar: job.avatar,
      catchyTag: "JOB_UPDATE:",
      kindLabel: "Application Update",
      headline: `marked your application "${status}" for "${job.title}"`,
      body: `${job.company} updated your application status to ${status}.`,
      targetType: "job",
      targetId: job._id,
      targetUrl: `/jobs?tab=jobs&job=${encodeURIComponent(String(job._id))}`,
      isHeadsUp: status === "Accepted" || status === "Shortlisted",
      dedupeKey: `job-status:${String(job._id)}:${String(app._id)}:${status}`,
    });

    return res.json({
      success: true,
      job: formatJobDoc(job, username),
    });
  } catch (err) {
    console.error("[jobsController] updateJobApplicationStatus error:", err);
    return res.status(500).json({ success: false, error: "Could not update applicant status" });
  }
}

export async function deleteJob(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid job ID" });
    }
    const username = req.user.username.trim();
    const job = await JobListing.findById(id);
    if (!job) return res.status(404).json({ success: false, error: "Opportunity not found" });
    if (job.owner !== username) {
      return res.status(403).json({ success: false, error: "Only the poster can delete this listing." });
    }
    await JobListing.deleteOne({ _id: job._id });
    return res.json({ success: true, id: String(job._id) });
  } catch (err) {
    console.error("[jobsController] deleteJob error:", err);
    return res.status(500).json({ success: false, error: "Could not delete listing" });
  }
}

export async function createMabsItem(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const b = req.body || {};
    const intent = VALID_MABS_INTENTS.has(String(b.intent || "")) ? String(b.intent) : "For Sale";
    const category = String(b.category || "Electronics").trim().slice(0, 60);
    const title = String(b.title || "").trim();
    const priceRaw = Number(b.price ?? 0);
    const price = Number.isFinite(priceRaw) && priceRaw >= 0 ? priceRaw : 0;
    const negotiable = b.negotiable === true || b.negotiable === "true";
    const condition =
      intent === "Wanted"
        ? "Wanted Budget"
        : intent === "Service"
          ? "Service"
          : String(b.condition || "Like New").trim().slice(0, 60);
    const location = String(b.location || "").trim();
    const description = String(b.description || "").trim();

    if (!title || !location || !description) {
      return res.status(400).json({
        success: false,
        error: "Please complete Title, Meetup Location, and Description.",
      });
    }

    let imageUrl = "";
    if (req.file) {
      imageUrl = await persistUploadedImage(req.file, "/mabs", "mabs");
    } else if (typeof b.image === "string" && isSafeMediaUrl(b.image)) {
      imageUrl = b.image.trim();
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const pastTrades = await MabsListing.countDocuments({ seller: username });

    const doc = await MabsListing.create({
      intent,
      category,
      title,
      price,
      negotiable,
      condition,
      location,
      description,
      image: imageUrl,
      seller: username,
      avatar: userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png",
      tradesCount: pastTrades + 1,
      verified: true,
      status: intent === "Wanted" ? "Active Request" : intent === "Service" ? "Open Daily" : "Available",
      closed: false,
      interestedBy: [],
      offers: [],
    });

    emitJobsNotic({
      broadcast: true,
      actor: username,
      actorAvatar: doc.avatar,
      catchyTag: "MABS:",
      kindLabel: `MABS · ${intent}`,
      headline: `listed "${title}" (${intent})`,
      body: `${price > 0 ? `KSh ${price.toLocaleString("en-KE")} · ` : ""}${location} — tap to inspect or make an offer.`,
      mediaImage: imageUrl,
      targetType: "mabs",
      targetId: doc._id,
      targetUrl: `/jobs?tab=mabs&mabs=${encodeURIComponent(String(doc._id))}`,
      dedupeKey: `mabs-drop:${String(doc._id)}`,
    });

    return res.status(201).json({
      success: true,
      item: formatMabsDoc(doc, username),
    });
  } catch (err) {
    console.error("[jobsController] createMabsItem error:", err);
    return res.status(500).json({ success: false, error: "Could not publish MABS listing" });
  }
}

export async function toggleMabsInterest(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid listing ID" });
    }
    const username = req.user.username.trim();
    const shouldAdd = req.method === "POST";
    const updated = await MabsListing.findByIdAndUpdate(
      id,
      shouldAdd ? { $addToSet: { interestedBy: username } } : { $pull: { interestedBy: username } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ success: false, error: "Listing not found" });

    if (shouldAdd && updated.seller && updated.seller !== username) {
      const actorDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
      emitJobsNotic({
        recipient: updated.seller,
        actor: username,
        actorAvatar: actorDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png",
        catchyTag: "MABS_INTEREST:",
        kindLabel: "MABS Interest",
        headline: `is interested in "${updated.title}"`,
        body: `@${username} saved your MABS listing (${updated.location || "Campus"}).`,
        mediaImage: updated.image || "",
        targetType: "mabs",
        targetId: updated._id,
        targetUrl: `/jobs?tab=mabs&mabs=${encodeURIComponent(String(updated._id))}`,
        dedupeKey: `mabs-int:${String(updated._id)}:${username}`,
      });
    }

    return res.json({
      success: true,
      id: String(updated._id),
      isInterested: (updated.interestedBy || []).includes(username),
    });
  } catch (err) {
    console.error("[jobsController] toggleMabsInterest error:", err);
    return res.status(500).json({ success: false, error: "Could not update interest" });
  }
}

export async function submitMabsOffer(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid listing ID" });
    }
    const username = req.user.username.trim();
    const amountRaw = Number(req.body?.amount ?? 0);
    const amount = Number.isFinite(amountRaw) && amountRaw >= 0 ? amountRaw : 0;
    const meetupSpot = String(req.body?.meetupSpot || "").trim().slice(0, 140);
    const meetupTime = String(req.body?.meetupTime || "").trim().slice(0, 80);
    const message = String(req.body?.message || "").trim().slice(0, 1000);

    if (!message) {
      return res.status(400).json({ success: false, error: "Please include a message for the seller." });
    }

    const item = await MabsListing.findById(id);
    if (!item || item.closed) {
      return res.status(404).json({ success: false, error: "Listing not found or closed." });
    }
    if (item.seller === username) {
      return res.status(400).json({ success: false, error: "You cannot send an offer on your own listing." });
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const avatar = userDoc?.profileLink || req.user.profileLink || "/Assets/media/defaultProfile.png";

    item.offers = item.offers.filter((o) => o.buyer !== username);
    item.offers.unshift({
      buyer: username,
      buyerAvatar: avatar,
      amount,
      meetupSpot,
      meetupTime,
      message,
      status: "Pending",
      sellerNote: "",
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    if (!item.interestedBy.includes(username)) {
      item.interestedBy.push(username);
    }
    await item.save();

    const createdOffer = item.offers[0];

    emitJobsNotic({
      recipient: item.seller,
      actor: username,
      actorAvatar: avatar,
      catchyTag: "MABS_OFFER:",
      kindLabel: "MABS Offer",
      headline: `sent an offer on "${item.title}"`,
      body: `${amount > 0 ? `KSh ${amount.toLocaleString("en-KE")} · ` : ""}${meetupSpot ? `${meetupSpot} · ` : ""}${message.slice(0, 120)}`,
      mediaImage: item.image || "",
      targetType: "mabs",
      targetId: item._id,
      targetUrl: `/jobs?tab=mabs&mabs=${encodeURIComponent(String(item._id))}`,
      isHeadsUp: true,
    });

    return res.status(201).json({
      success: true,
      offer: {
        id: String(createdOffer?._id || ""),
        amount,
        meetupSpot,
        meetupTime,
        msg: message,
        status: "Pending",
        sellerNote: "",
        ts: Date.now(),
      },
      item: formatMabsDoc(item, username),
    });
  } catch (err) {
    console.error("[jobsController] submitMabsOffer error:", err);
    return res.status(500).json({ success: false, error: "Could not send offer" });
  }
}

export async function updateMabsOfferStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id, offerId } = req.params;
    if (!isValidObjectId(id) || !isValidObjectId(offerId)) {
      return res.status(400).json({ success: false, error: "Invalid listing or offer ID" });
    }
    const username = req.user.username.trim();
    const nextStatus = String(req.body?.status || "").trim();
    const sellerNote = String(req.body?.sellerNote || "").trim().slice(0, 400);
    const meetupSpot = String(req.body?.meetupSpot || "").trim().slice(0, 140);
    const meetupTime = String(req.body?.meetupTime || "").trim().slice(0, 80);

    const item = await MabsListing.findById(id);
    if (!item) return res.status(404).json({ success: false, error: "Listing not found" });

    const offer = item.offers.id(offerId);
    if (!offer) return res.status(404).json({ success: false, error: "Offer not found" });

    const isSeller = item.seller === username;
    const isBuyer = offer.buyer === username;

    if (!isSeller && !isBuyer) {
      return res.status(403).json({ success: false, error: "You do not have permission to update this exchange." });
    }

    const defaultAvailStatus =
      item.intent === "Wanted" ? "Active Request" : item.intent === "Service" ? "Open Daily" : "Available";

    if (isSeller) {
      if (!VALID_SELLER_OFFER_STATUSES.has(nextStatus)) {
        return res.status(400).json({ success: false, error: "Invalid exchange status." });
      }
      offer.status = nextStatus;
      offer.updatedAt = new Date();
      if (sellerNote) offer.sellerNote = sellerNote;
      if (meetupSpot) offer.meetupSpot = meetupSpot;
      if (meetupTime) offer.meetupTime = meetupTime;

      if (nextStatus === "Accepted" || nextStatus === "Meetup Scheduled") {
        item.status = nextStatus === "Meetup Scheduled" ? "Meetup Scheduled" : "Reserved";
        item.closed = false;
      } else if (nextStatus === "Completed") {
        item.closed = true;
        item.status = "Sold / Closed";
        item.tradesCount = Math.max(Number(item.tradesCount || 0) + 1, 1);
        item.offers.forEach((other) => {
          if (String(other._id) !== String(offer._id) && other.status === "Pending") {
            other.status = "Declined";
            other.sellerNote = other.sellerNote || "Completed with another buyer.";
            other.updatedAt = new Date();
          }
        });
      } else if (nextStatus === "Declined") {
        const hasActiveHold = item.offers.some(
          (o) =>
            String(o._id) !== String(offer._id) &&
            (o.status === "Accepted" || o.status === "Meetup Scheduled"),
        );
        if (!hasActiveHold && !item.closed) {
          item.status = defaultAvailStatus;
        }
      }

      await item.save();

      emitJobsNotic({
        recipient: offer.buyer,
        actor: username,
        actorAvatar: item.avatar,
        catchyTag: "MABS_EXCHANGE:",
        kindLabel: "MABS Exchange",
        headline: `updated your offer to "${nextStatus}" on "${item.title}"`,
        body: [
          offer.meetupSpot ? `Meetup: ${offer.meetupSpot}` : "",
          offer.meetupTime ? `Time: ${offer.meetupTime}` : "",
          offer.sellerNote || "",
        ]
          .filter(Boolean)
          .join(" · ") || `Status is now ${nextStatus}.`,
        targetType: "mabs",
        targetId: item._id,
        targetUrl: `/jobs?tab=mabs&mabs=${encodeURIComponent(String(item._id))}`,
        isHeadsUp: nextStatus === "Accepted" || nextStatus === "Meetup Scheduled",
      });
    } else {
      // Buyer action: cancel own pending/accepted offer or confirm receipt after meetup
      if (nextStatus !== "Cancelled" && nextStatus !== "Completed") {
        return res.status(403).json({ success: false, error: "Buyers can only cancel or confirm handoff." });
      }
      if (
        nextStatus === "Completed" &&
        offer.status !== "Accepted" &&
        offer.status !== "Meetup Scheduled"
      ) {
        return res.status(400).json({
          success: false,
          error: "Seller must accept or schedule meetup before confirming completion.",
        });
      }

      offer.status = nextStatus;
      offer.updatedAt = new Date();

      if (nextStatus === "Completed") {
        item.closed = true;
        item.status = "Sold / Closed";
        item.tradesCount = Math.max(Number(item.tradesCount || 0) + 1, 1);
      } else if (nextStatus === "Cancelled") {
        const hasActiveHold = item.offers.some(
          (o) =>
            String(o._id) !== String(offer._id) &&
            (o.status === "Accepted" || o.status === "Meetup Scheduled"),
        );
        if (!hasActiveHold && !item.closed) {
          item.status = defaultAvailStatus;
        }
      }

      await item.save();

      emitJobsNotic({
        recipient: item.seller,
        actor: username,
        actorAvatar: offer.buyerAvatar,
        catchyTag: "MABS_EXCHANGE:",
        kindLabel: "MABS Exchange",
        headline:
          nextStatus === "Completed"
            ? `confirmed exchange completed for "${item.title}"`
            : `cancelled their offer on "${item.title}"`,
        body: `Offer status is now ${nextStatus}.`,
        targetType: "mabs",
        targetId: item._id,
        targetUrl: `/jobs?tab=mabs&mabs=${encodeURIComponent(String(item._id))}`,
      });
    }

    return res.json({
      success: true,
      item: formatMabsDoc(item, username),
    });
  } catch (err) {
    console.error("[jobsController] updateMabsOfferStatus error:", err);
    return res.status(500).json({ success: false, error: "Could not update exchange status" });
  }
}

export async function toggleMabsStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid listing ID" });
    }
    const username = req.user.username.trim();
    const item = await MabsListing.findById(id);
    if (!item) return res.status(404).json({ success: false, error: "Listing not found" });
    if (item.seller !== username) {
      return res.status(403).json({ success: false, error: "Only the seller can update this listing." });
    }
    item.closed = !item.closed;
    item.status = item.closed
      ? "Sold / Closed"
      : item.intent === "Wanted"
        ? "Active Request"
        : item.intent === "Service"
          ? "Open Daily"
          : "Available";
    await item.save();
    return res.json({ success: true, closed: item.closed, status: item.status });
  } catch (err) {
    console.error("[jobsController] toggleMabsStatus error:", err);
    return res.status(500).json({ success: false, error: "Could not update listing" });
  }
}

export async function deleteMabsItem(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid listing ID" });
    }
    const username = req.user.username.trim();
    const item = await MabsListing.findById(id);
    if (!item) return res.status(404).json({ success: false, error: "Listing not found" });
    if (item.seller !== username) {
      return res.status(403).json({ success: false, error: "Only the seller can delete this listing." });
    }
    await MabsListing.deleteOne({ _id: item._id });
    return res.json({ success: true, id: String(item._id) });
  } catch (err) {
    console.error("[jobsController] deleteMabsItem error:", err);
    return res.status(500).json({ success: false, error: "Could not delete listing" });
  }
}
