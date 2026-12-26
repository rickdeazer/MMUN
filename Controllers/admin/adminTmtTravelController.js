import mongoose from "mongoose";
import {
  TmtQuickOption,
  TravelBooking,
  TravelVehicle,
} from "../../models/models.js";
import { sanitizeText } from "../../middlewares/validations.js";
import {
  ensureDefaultQuickOptionsSeeded,
  formatQuickOptionDoc,
  sanitizeQuickOptionPayload,
} from "../tmt/tmtOptionsHelper.js";
import {
  formatBookingDoc,
  formatVehicleDoc,
} from "../tmt/travelController.js";

const VALID_VEHICLE_STATUS = new Set(["open", "boarding", "full", "departed", "cancelled"]);
const VALID_PAYMENT_METHODS = new Set(["mpesa_till", "mpesa_paybill", "mpesa_phone", "cash"]);
const VALID_PAYMENT_STATUS = new Set(["pending", "submitted", "verified", "cancelled"]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function sanitizeUrl(raw = "") {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (val.startsWith("/") && !val.startsWith("//")) return val.slice(0, 400);
  try {
    const u = new URL(val);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.href.slice(0, 400);
    }
  } catch {}
  return "";
}

function sanitizeVehiclePayload(body = {}) {
  const vehicleName = sanitizeText(String(body.vehicleName || "").trim(), 80);
  const plateNumber = sanitizeText(String(body.plateNumber || "").toUpperCase().trim(), 24);
  const sacco = sanitizeText(String(body.sacco || "").trim(), 80);
  const routeFrom = sanitizeText(String(body.routeFrom || "").trim(), 80);
  const routeTo = sanitizeText(String(body.routeTo || "").trim(), 80);
  const pickupPoint = sanitizeText(String(body.pickupPoint || "").trim(), 120);
  const rawDep = String(body.departureAt || "").trim();
  const parsedDep = rawDep ? new Date(rawDep) : null;
  const departureAt = parsedDep && !Number.isNaN(parsedDep.getTime()) ? parsedDep : null;
  const departureLabel = sanitizeText(String(body.departureLabel || "").trim(), 40);
  const priceNum = Number(body.priceKes);
  const priceKes = Number.isFinite(priceNum) ? Math.max(0, Math.min(50000, Math.round(priceNum))) : 0;
  const seatsNum = Number(body.totalSeats);
  const totalSeats = Number.isFinite(seatsNum) ? Math.max(1, Math.min(120, Math.round(seatsNum))) : 14;
  const rawMethod = String(body.paymentMethod || "mpesa_till").trim().toLowerCase();
  const paymentMethod = VALID_PAYMENT_METHODS.has(rawMethod) ? rawMethod : "mpesa_till";
  const paymentNumber = sanitizeText(String(body.paymentNumber || "").trim(), 40);
  const paybillAccount = sanitizeText(String(body.paybillAccount || "").trim(), 60);
  const driverName = sanitizeText(String(body.driverName || "").trim(), 80);
  const driverPhone = sanitizeText(String(body.driverPhone || "").trim(), 30);
  const imageUrl = sanitizeUrl(body.imageUrl || "");
  const notes = sanitizeText(String(body.notes || "").trim(), 400);
  const rawStatus = String(body.status || "open").trim().toLowerCase();
  const status = VALID_VEHICLE_STATUS.has(rawStatus) ? rawStatus : "open";

  return {
    vehicleName,
    plateNumber,
    sacco,
    routeFrom,
    routeTo,
    pickupPoint,
    departureAt,
    departureLabel,
    priceKes,
    totalSeats,
    paymentMethod,
    paymentNumber,
    paybillAccount,
    driverName,
    driverPhone,
    imageUrl,
    notes,
    status,
  };
}

/* ==================== TMT / TYT / SIT QUICK OPTIONS ==================== */

export async function getAdminTmtOptions(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    await ensureDefaultQuickOptionsSeeded();
    const docs = await TmtQuickOption.find({})
      .sort({ modeGroup: 1, sortOrder: 1, createdAt: 1 })
      .lean();
    return res.json({ ok: true, options: docs.map(formatQuickOptionDoc) });
  } catch (err) {
    console.error("[adminTmt] getAdminTmtOptions error:", err);
    return res.status(500).json({ ok: false, error: "Could not load quick options" });
  }
}

export async function seedAdminTmtOptions(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const result = await ensureDefaultQuickOptionsSeeded({ force: true });
    const docs = await TmtQuickOption.find({})
      .sort({ modeGroup: 1, sortOrder: 1, createdAt: 1 })
      .lean();
    return res.json({ ok: true, seeded: result.seeded, options: docs.map(formatQuickOptionDoc) });
  } catch (err) {
    console.error("[adminTmt] seedAdminTmtOptions error:", err);
    return res.status(500).json({ ok: false, error: "Could not seed default options" });
  }
}

export async function createAdminTmtOption(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const payload = sanitizeQuickOptionPayload(req.body || {});
    if (!payload.label) {
      return res.status(400).json({ ok: false, error: "Option label is required." });
    }
    const doc = await TmtQuickOption.create({
      ...payload,
      createdBy: req.admin?.username || "admin",
    });
    return res.status(201).json({ ok: true, option: formatQuickOptionDoc(doc) });
  } catch (err) {
    console.error("[adminTmt] createAdminTmtOption error:", err);
    return res.status(500).json({ ok: false, error: "Could not create quick option" });
  }
}

export async function updateAdminTmtOption(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "Invalid option ID" });
    }
    const existing = await TmtQuickOption.findById(id);
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Quick option not found" });
    }
    const merged = {
      label: req.body?.label !== undefined ? req.body.label : existing.label,
      modeGroup: req.body?.modeGroup !== undefined ? req.body.modeGroup : existing.modeGroup,
      sortOrder: req.body?.sortOrder !== undefined ? req.body.sortOrder : existing.sortOrder,
      active: req.body?.active !== undefined ? req.body.active : existing.active,
      targetAudience:
        req.body?.targetAudience !== undefined
          ? req.body.targetAudience
          : existing.targetAudience,
    };
    const payload = sanitizeQuickOptionPayload(merged);
    if (!payload.label) {
      return res.status(400).json({ ok: false, error: "Option label is required." });
    }
    Object.assign(existing, payload);
    await existing.save();
    return res.json({ ok: true, option: formatQuickOptionDoc(existing) });
  } catch (err) {
    console.error("[adminTmt] updateAdminTmtOption error:", err);
    return res.status(500).json({ ok: false, error: "Could not update quick option" });
  }
}

export async function deleteAdminTmtOption(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "Invalid option ID" });
    }
    const deleted = await TmtQuickOption.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Quick option not found" });
    }
    return res.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error("[adminTmt] deleteAdminTmtOption error:", err);
    return res.status(500).json({ ok: false, error: "Could not delete quick option" });
  }
}

/* ==================== TRAVEL VEHICLES (MATATUS) ==================== */

export async function getAdminTravelVehicles(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const docs = await TravelVehicle.find({})
      .sort({ departureAt: -1, createdAt: -1 })
      .limit(120)
      .lean();
    return res.json({ ok: true, vehicles: docs.map((d) => formatVehicleDoc(d)) });
  } catch (err) {
    console.error("[adminTmt] getAdminTravelVehicles error:", err);
    return res.status(500).json({ ok: false, error: "Could not load travel vehicles" });
  }
}

export async function createAdminTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const payload = sanitizeVehiclePayload(req.body || {});
    if (!payload.vehicleName || !payload.routeFrom || !payload.routeTo) {
      return res.status(400).json({
        ok: false,
        error: "Vehicle name, departure point, and destination are required.",
      });
    }
    if (!payload.departureAt) {
      return res.status(400).json({ ok: false, error: "Valid departure date & time is required." });
    }
    const doc = await TravelVehicle.create({
      ...payload,
      seatsBooked: 0,
      createdBy: req.admin?.username || "admin",
    });
    return res.status(201).json({ ok: true, vehicle: formatVehicleDoc(doc) });
  } catch (err) {
    console.error("[adminTmt] createAdminTravelVehicle error:", err);
    return res.status(500).json({ ok: false, error: "Could not add travel vehicle" });
  }
}

export async function updateAdminTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "Invalid vehicle ID" });
    }
    const existing = await TravelVehicle.findById(id);
    if (!existing) {
      return res.status(404).json({ ok: false, error: "Vehicle not found" });
    }
    const body = req.body || {};
    const merged = {
      vehicleName: body.vehicleName !== undefined ? body.vehicleName : existing.vehicleName,
      plateNumber: body.plateNumber !== undefined ? body.plateNumber : existing.plateNumber,
      sacco: body.sacco !== undefined ? body.sacco : existing.sacco,
      routeFrom: body.routeFrom !== undefined ? body.routeFrom : existing.routeFrom,
      routeTo: body.routeTo !== undefined ? body.routeTo : existing.routeTo,
      pickupPoint: body.pickupPoint !== undefined ? body.pickupPoint : existing.pickupPoint,
      departureAt: body.departureAt !== undefined ? body.departureAt : existing.departureAt,
      departureLabel: body.departureLabel !== undefined ? body.departureLabel : existing.departureLabel,
      priceKes: body.priceKes !== undefined ? body.priceKes : existing.priceKes,
      totalSeats: body.totalSeats !== undefined ? body.totalSeats : existing.totalSeats,
      paymentMethod: body.paymentMethod !== undefined ? body.paymentMethod : existing.paymentMethod,
      paymentNumber: body.paymentNumber !== undefined ? body.paymentNumber : existing.paymentNumber,
      paybillAccount: body.paybillAccount !== undefined ? body.paybillAccount : existing.paybillAccount,
      driverName: body.driverName !== undefined ? body.driverName : existing.driverName,
      driverPhone: body.driverPhone !== undefined ? body.driverPhone : existing.driverPhone,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl : existing.imageUrl,
      notes: body.notes !== undefined ? body.notes : existing.notes,
      status: body.status !== undefined ? body.status : existing.status,
    };
    const payload = sanitizeVehiclePayload(merged);
    if (!payload.vehicleName || !payload.routeFrom || !payload.routeTo || !payload.departureAt) {
      return res.status(400).json({ ok: false, error: "Name, route, and departure date/time are required." });
    }
    if (payload.totalSeats < existing.seatsBooked) {
      payload.totalSeats = existing.seatsBooked;
    }
    Object.assign(existing, payload);
    await existing.save();
    return res.json({ ok: true, vehicle: formatVehicleDoc(existing) });
  } catch (err) {
    console.error("[adminTmt] updateAdminTravelVehicle error:", err);
    return res.status(500).json({ ok: false, error: "Could not update travel vehicle" });
  }
}

export async function deleteAdminTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "Invalid vehicle ID" });
    }
    const deleted = await TravelVehicle.findByIdAndDelete(id);
    if (!deleted) {
      return res.status(404).json({ ok: false, error: "Vehicle not found" });
    }
    await TravelBooking.updateMany(
      { vehicleId: id, bookingStatus: { $ne: "cancelled" } },
      { $set: { bookingStatus: "cancelled", paymentStatus: "cancelled" } },
    ).catch(() => {});
    return res.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error("[adminTmt] deleteAdminTravelVehicle error:", err);
    return res.status(500).json({ ok: false, error: "Could not delete travel vehicle" });
  }
}

/* ==================== TRAVEL BOOKINGS & PAYMENTS ==================== */

export async function getAdminTravelBookings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const filter = {};
    const statusFilter = String(req.query?.paymentStatus || "").trim().toLowerCase();
    if (VALID_PAYMENT_STATUS.has(statusFilter)) {
      filter.paymentStatus = statusFilter;
    }
    const vehicleId = String(req.query?.vehicleId || "").trim();
    if (vehicleId && isValidObjectId(vehicleId)) {
      filter.vehicleId = vehicleId;
    }

    const docs = await TravelBooking.find(filter)
      .sort({ createdAt: -1 })
      .limit(150)
      .populate("vehicleId")
      .lean();
    return res.json({ ok: true, bookings: docs.map((d) => formatBookingDoc(d)) });
  } catch (err) {
    console.error("[adminTmt] getAdminTravelBookings error:", err);
    return res.status(500).json({ ok: false, error: "Could not load bookings" });
  }
}

export async function updateAdminTravelBookingStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ ok: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ ok: false, error: "Invalid booking ID" });
    }
    const booking = await TravelBooking.findById(id);
    if (!booking) {
      return res.status(404).json({ ok: false, error: "Booking not found" });
    }

    const prevBookingStatus = booking.bookingStatus;
    const nextPayment = String(req.body?.paymentStatus || "").trim().toLowerCase();
    if (nextPayment && VALID_PAYMENT_STATUS.has(nextPayment)) {
      booking.paymentStatus = nextPayment;
      if (nextPayment === "verified") {
        booking.bookingStatus = "confirmed";
      } else if (nextPayment === "cancelled") {
        booking.bookingStatus = "cancelled";
      }
    }
    const nextBooking = String(req.body?.bookingStatus || "").trim().toLowerCase();
    if (nextBooking === "cancelled" || nextBooking === "confirmed" || nextBooking === "pending") {
      booking.bookingStatus = nextBooking;
      if (nextBooking === "cancelled") booking.paymentStatus = "cancelled";
    }
    await booking.save();

    const vehicle = await TravelVehicle.findById(booking.vehicleId);
    if (vehicle && prevBookingStatus !== "cancelled" && booking.bookingStatus === "cancelled") {
      vehicle.seatsBooked = Math.max(0, Number(vehicle.seatsBooked || 0) - Number(booking.seatsCount || 0));
      if (vehicle.status === "full" && vehicle.seatsBooked < vehicle.totalSeats) {
        vehicle.status = "open";
      }
      await vehicle.save();
    }

    return res.json({
      ok: true,
      booking: formatBookingDoc(
        booking,
        vehicle ? new Map([[String(vehicle._id), vehicle]]) : null,
      ),
    });
  } catch (err) {
    console.error("[adminTmt] updateAdminTravelBookingStatus error:", err);
    return res.status(500).json({ ok: false, error: "Could not update booking status" });
  }
}
