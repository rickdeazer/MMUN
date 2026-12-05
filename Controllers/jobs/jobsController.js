import mongoose from "mongoose";
import { JobListing, MabsListing, Notic, userModel } from "../../models/models.js";
import { uploadFilesToImageKit } from "../postingController.js";
import {
  formatNoticDoc,
  formatRelativeTime,
  getNotifierIo,
} from "../announcements/catchyNotifier.js";

const VALID_JOB_TYPES = new Set([
  "Internship",
  "Attachment",
  "Part-time",
  "Full-time",
  "Freelance",
  "Campus Gig",
]);

const VALID_MABS_INTENTS = new Set(["For Sale", "Wanted", "Service", "Swap"]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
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
    pay: obj.pay || "",
    deadline: obj.deadline || "",
    postedLabel: formatRelativeTime(obj.createdAt),
    applicants: Math.max(Number(obj.applicantsCount || 0), apps.length),
    skills: Array.isArray(obj.skills) ? obj.skills : [],
    description: obj.description || "",
    image: obj.image || "",
    owner: obj.owner || "",
    avatar: obj.avatar || "/mediafiles/defaultProfile.png",
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    isMine,
    closed: Boolean(obj.closed),
    isSaved: Boolean(currentUsername && savedBy.includes(currentUsername)),
    hasApplied: Boolean(myApp),
    receivedApplications: isMine
      ? apps.map((a) => ({
          id: String(a._id || ""),
          applicant: a.applicant,
          applicantAvatar: a.applicantAvatar || "/mediafiles/defaultProfile.png",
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
    avatar: obj.avatar || "/mediafiles/defaultProfile.png",
    tradesCount: Number(obj.tradesCount || 1),
    verified: Boolean(obj.verified),
    status: obj.closed ? "Sold / Closed" : obj.status || "Available",
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    isMine,
    closed: Boolean(obj.closed),
    isInterested: Boolean(currentUsername && interestedBy.includes(currentUsername)),
    myOffer: myOffer
      ? {
          amount: Number(myOffer.amount || 0),
          meetupSpot: myOffer.meetupSpot || "",
          msg: myOffer.message || "",
          ts: myOffer.createdAt ? new Date(myOffer.createdAt).getTime() : Date.now(),
        }
      : null,
    offersCount: offers.length,
    receivedOffers: isMine
      ? offers.map((o) => ({
          id: String(o._id || ""),
          buyer: o.buyer,
          amount: Number(o.amount || 0),
          meetupSpot: o.meetupSpot || "",
          message: o.message,
          createdLabel: formatRelativeTime(o.createdAt),
        }))
      : [],
  };
}

async function emitJobsNotic({ recipient, actor, actorAvatar, kindLabel, headline, body, targetId }) {
  if (!recipient || !actor || recipient === actor) return;
  try {
    const doc = await Notic.create({
      recipientUsername: recipient,
      group: "activity",
      channel: "notics",
      catchyTag: "JOBS/MABS:",
      kindLabel,
      kindMod: "",
      actor,
      actorAvatar: actorAvatar || "/mediafiles/defaultProfile.png",
      headline,
      body,
      targetType: "notics",
      targetId: String(targetId || ""),
      targetUrl: "/jobs",
      unread: true,
      buttons: [{ action: "visit", label: "Open in Jobs/MABS", style: "primary" }],
    });
    const io = getNotifierIo();
    if (io) {
      io.to(`user:${recipient.toLowerCase()}`).emit("new_notic", formatNoticDoc(doc));
    }
  } catch (err) {
    console.warn("[jobsController] notic emit warning:", err.message);
  }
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
      const uploaded = await uploadFilesToImageKit([req.file], {
        folder: "/jobs",
        fileNamePrefix: "job",
        maxFiles: 1,
      });
      imageUrl = uploaded[0]?.url || "";
    } else if (typeof b.image === "string" && /^https?:\/\//i.test(b.image.trim())) {
      imageUrl = b.image.trim();
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const doc = await JobListing.create({
      title,
      company,
      type,
      location,
      pay,
      deadline,
      skills,
      description,
      image: imageUrl,
      owner: username,
      avatar: userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png",
      closed: false,
      savedBy: [],
      applicantsCount: 0,
      applications: [],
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

    const job = await JobListing.findById(id);
    if (!job || job.closed) {
      return res.status(404).json({ success: false, error: "Opportunity not found or closed." });
    }

    const existing = job.applications.find((a) => a.applicant === username);
    if (existing) {
      return res.status(409).json({ success: false, error: "You have already applied to this opportunity." });
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const avatar = userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png";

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
      kindLabel: "Job Application",
      headline: `applied for "${job.title}"`,
      body: `Contact: ${contact} — ${note.slice(0, 120)}`,
      targetId: job._id,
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
      const uploaded = await uploadFilesToImageKit([req.file], {
        folder: "/mabs",
        fileNamePrefix: "mabs",
        maxFiles: 1,
      });
      imageUrl = uploaded[0]?.url || "";
    } else if (typeof b.image === "string" && /^https?:\/\//i.test(b.image.trim())) {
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
      avatar: userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png",
      tradesCount: pastTrades + 1,
      verified: true,
      status: intent === "Wanted" ? "Active Request" : intent === "Service" ? "Open Daily" : "Available",
      closed: false,
      interestedBy: [],
      offers: [],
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
    const meetupSpot = String(req.body?.meetupSpot || "").trim();
    const message = String(req.body?.message || "").trim();

    if (!message) {
      return res.status(400).json({ success: false, error: "Please include a message for the seller." });
    }

    const item = await MabsListing.findById(id);
    if (!item || item.closed) {
      return res.status(404).json({ success: false, error: "Listing not found or closed." });
    }

    const userDoc = await userModel.findOne({ username }, { profileLink: 1 }).lean();
    const avatar = userDoc?.profileLink || req.user.profileLink || "/mediafiles/defaultProfile.png";

    item.offers = item.offers.filter((o) => o.buyer !== username);
    item.offers.unshift({
      buyer: username,
      buyerAvatar: avatar,
      amount,
      meetupSpot,
      message,
      createdAt: new Date(),
    });
    if (!item.interestedBy.includes(username)) {
      item.interestedBy.push(username);
    }
    await item.save();

    emitJobsNotic({
      recipient: item.seller,
      actor: username,
      actorAvatar: avatar,
      kindLabel: "MABS Offer",
      headline: `sent an offer on "${item.title}"`,
      body: `${amount > 0 ? `KSh ${amount.toLocaleString("en-KE")} · ` : ""}${meetupSpot ? `${meetupSpot} · ` : ""}${message.slice(0, 120)}`,
      targetId: item._id,
    });

    return res.status(201).json({
      success: true,
      offer: {
        amount,
        meetupSpot,
        msg: message,
        ts: Date.now(),
      },
    });
  } catch (err) {
    console.error("[jobsController] submitMabsOffer error:", err);
    return res.status(500).json({ success: false, error: "Could not send offer" });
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
