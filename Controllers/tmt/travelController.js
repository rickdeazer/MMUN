import mongoose from "mongoose";
import { TravelBooking, TravelVehicle } from "../../models/models.js";
import { sanitizeText } from "../../middlewares/validations.js";

const VALID_PAYMENT_METHODS = new Set([
  "mpesa_till",
  "mpesa_paybill",
  "mpesa_phone",
  "cash",
]);

function isDbReady() {
  return mongoose.connection.readyState === 1;
}

function isValidObjectId(id) {
  return /^[a-fA-F0-9]{24}$/.test(String(id || ""));
}

function safeImageUrl(raw = "") {
  const val = String(raw || "").trim();
  if (!val) return "";
  if (val.startsWith("/") && !val.startsWith("//")) return val;
  try {
    const u = new URL(val);
    if (u.protocol === "http:" || u.protocol === "https:") return u.href;
  } catch {}
  return "";
}

function formatPaymentMethodLabel(method) {
  switch (method) {
    case "mpesa_paybill":
      return "M-Pesa Paybill";
    case "mpesa_phone":
      return "M-Pesa Send Money";
    case "cash":
      return "Cash on Boarding";
    case "mpesa_till":
    default:
      return "M-Pesa Buy Goods (Till)";
  }
}

export function formatVehicleDoc(doc, myBookingsByVehicle = null) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const id = String(obj._id || obj.id || "");
  const totalSeats = Math.max(1, Number(obj.totalSeats || 14));
  const seatsBooked = Math.max(0, Math.min(totalSeats, Number(obj.seatsBooked || 0)));
  const availableSeats = Math.max(0, totalSeats - seatsBooked);
  const depDate = obj.departureAt ? new Date(obj.departureAt) : null;
  const depMs = depDate && !Number.isNaN(depDate.getTime()) ? depDate.getTime() : 0;
  const myBookings = myBookingsByVehicle?.get(id) || [];

  let computedStatus = obj.status || "open";
  if (
    computedStatus !== "cancelled" &&
    computedStatus !== "departed" &&
    availableSeats <= 0
  ) {
    computedStatus = "full";
  }

  return {
    id,
    vehicleName: String(obj.vehicleName || ""),
    plateNumber: String(obj.plateNumber || ""),
    sacco: String(obj.sacco || ""),
    routeFrom: String(obj.routeFrom || ""),
    routeTo: String(obj.routeTo || ""),
    pickupPoint: String(obj.pickupPoint || ""),
    departureAt: depMs ? depDate.toISOString() : null,
    departureAtMs: depMs,
    departureLabel: String(obj.departureLabel || ""),
    priceKes: Math.max(0, Number(obj.priceKes || 0)),
    totalSeats,
    seatsBooked,
    availableSeats,
    paymentMethod: VALID_PAYMENT_METHODS.has(obj.paymentMethod)
      ? obj.paymentMethod
      : "mpesa_till",
    paymentMethodLabel: formatPaymentMethodLabel(obj.paymentMethod),
    paymentNumber: String(obj.paymentNumber || ""),
    paybillAccount: String(obj.paybillAccount || ""),
    driverName: String(obj.driverName || ""),
    driverPhone: String(obj.driverPhone || ""),
    imageUrl: safeImageUrl(obj.imageUrl),
    notes: String(obj.notes || ""),
    status: computedStatus,
    createdBy: String(obj.createdBy || ""),
    ownerRole: String(obj.ownerRole || ""),
    myActiveSeats: myBookings.reduce((sum, b) => sum + Number(b.seatsCount || 0), 0),
    myBookingCount: myBookings.length,
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
  };
}

export function formatBookingDoc(doc, vehicleMap = null) {
  const obj = typeof doc?.toObject === "function" ? doc.toObject() : doc || {};
  const vRaw = obj.vehicleId;
  const vehicleIdStr =
    typeof vRaw === "object" && vRaw?._id
      ? String(vRaw._id)
      : String(vRaw || "");
  const vehicleObj =
    typeof vRaw === "object" && vRaw?.vehicleName
      ? vRaw
      : vehicleMap?.get(vehicleIdStr) || null;

  return {
    id: String(obj._id || obj.id || ""),
    vehicleId: vehicleIdStr,
    vehicle: vehicleObj ? formatVehicleDoc(vehicleObj) : null,
    passengerUsername: String(obj.passengerUsername || ""),
    passengerPhone: String(obj.passengerPhone || ""),
    seatsCount: Math.max(1, Number(obj.seatsCount || 1)),
    totalAmount: Math.max(0, Number(obj.totalAmount || 0)),
    paymentMethod: VALID_PAYMENT_METHODS.has(obj.paymentMethod)
      ? obj.paymentMethod
      : "mpesa_till",
    paymentMethodLabel: formatPaymentMethodLabel(obj.paymentMethod),
    paymentRef: String(obj.paymentRef || ""),
    paymentStatus: String(obj.paymentStatus || "pending"),
    bookingStatus: String(obj.bookingStatus || "pending"),
    note: String(obj.note || ""),
    createdAt: obj.createdAt ? new Date(obj.createdAt).getTime() : Date.now(),
    updatedAt: obj.updatedAt ? new Date(obj.updatedAt).getTime() : Date.now(),
  };
}

function normalizePhone(raw) {
  return String(raw || "")
    .replace(/[^\d+]/g, "")
    .slice(0, 20);
}

function normalizePaymentRef(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .slice(0, 32);
}

export async function listTravelVehicles(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const search = sanitizeText(String(req.query?.q || ""), 80).toLowerCase();
    // Show vehicles departing within last 1 hour or anytime ahead
    const cutoff = new Date(Date.now() - 60 * 60 * 1000);

    const [vehicleDocs, userBookingDocs] = await Promise.all([
      TravelVehicle.find({
        status: { $in: ["open", "boarding", "full"] },
        departureAt: { $gte: cutoff },
      })
        .sort({ departureAt: 1, createdAt: -1 })
        .limit(80)
        .lean(),
      TravelBooking.find({
        passengerUsername: username,
        bookingStatus: { $ne: "cancelled" },
      })
        .sort({ createdAt: -1 })
        .limit(60)
        .lean(),
    ]);

    const myBookingsByVehicle = new Map();
    for (const b of userBookingDocs) {
      const vid = String(b.vehicleId || "");
      if (!vid) continue;
      if (!myBookingsByVehicle.has(vid)) myBookingsByVehicle.set(vid, []);
      myBookingsByVehicle.get(vid).push(b);
    }

    let formatted = vehicleDocs.map((v) => formatVehicleDoc(v, myBookingsByVehicle));
    if (search) {
      formatted = formatted.filter((v) => {
        const hay =
          `${v.vehicleName} ${v.sacco} ${v.plateNumber} ${v.routeFrom} ${v.routeTo} ${v.pickupPoint} ${v.notes}`.toLowerCase();
        return hay.includes(search);
      });
    }

    return res.json({
      success: true,
      vehicles: formatted,
      activeBookingsCount: userBookingDocs.length,
    });
  } catch (err) {
    console.error("[travelController] listTravelVehicles error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not load travel vehicles" });
  }
}

export async function getMyTravelBookings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const username = req.user.username.trim();
    const bookingDocs = await TravelBooking.find({ passengerUsername: username })
      .sort({ createdAt: -1 })
      .limit(80)
      .populate("vehicleId")
      .lean();

    return res.json({
      success: true,
      bookings: bookingDocs.map((b) => formatBookingDoc(b)),
    });
  } catch (err) {
    console.error("[travelController] getMyTravelBookings error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not load your bookings" });
  }
}

export async function bookTravelVehicle(req, res) {
  let reservedVehicleId = null;
  let reservedSeats = 0;

  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const vehicleId = String(req.params.id || "").trim();
    if (!isValidObjectId(vehicleId)) {
      return res.status(400).json({ success: false, error: "Invalid vehicle ID" });
    }

    const username = req.user.username.trim();
    const b = req.body || {};
    const seatsCount = Math.floor(Number(b.seatsCount || 1));
    if (!Number.isFinite(seatsCount) || seatsCount < 1 || seatsCount > 14) {
      return res
        .status(400)
        .json({ success: false, error: "Choose between 1 and 14 seats." });
    }

    const passengerPhone = normalizePhone(b.passengerPhone || "");
    if (!passengerPhone || passengerPhone.replace(/\D/g, "").length < 9) {
      return res
        .status(400)
        .json({ success: false, error: "Enter a valid phone number for booking updates." });
    }

    const note = sanitizeText(String(b.note || ""), 240);
    const paymentRef = normalizePaymentRef(b.paymentRef || "");

    const existingVehicle = await TravelVehicle.findById(vehicleId).lean();
    if (!existingVehicle) {
      return res.status(404).json({ success: false, error: "Vehicle not found" });
    }
    if (existingVehicle.status === "cancelled" || existingVehicle.status === "departed") {
      return res.status(400).json({
        success: false,
        error: "This vehicle is no longer accepting bookings.",
      });
    }
    if (existingVehicle.departureAt && new Date(existingVehicle.departureAt).getTime() < Date.now() - 30 * 60 * 1000) {
      return res.status(400).json({
        success: false,
        error: "This vehicle has already departed.",
      });
    }

    // Atomic reservation to prevent concurrent overbooking
    const updatedVehicle = await TravelVehicle.findOneAndUpdate(
      {
        _id: vehicleId,
        status: { $in: ["open", "boarding"] },
        $expr: {
          $gte: [{ $subtract: ["$totalSeats", "$seatsBooked"] }, seatsCount],
        },
      },
      { $inc: { seatsBooked: seatsCount } },
      { new: true },
    );

    if (!updatedVehicle) {
      return res.status(409).json({
        success: false,
        error: "Not enough seats left on this vehicle.",
      });
    }

    reservedVehicleId = updatedVehicle._id;
    reservedSeats = seatsCount;

    if (updatedVehicle.seatsBooked >= updatedVehicle.totalSeats && updatedVehicle.status !== "full") {
      updatedVehicle.status = "full";
      await updatedVehicle.save().catch(() => {});
    }

    const totalAmount = Math.max(0, Number(updatedVehicle.priceKes || 0) * seatsCount);
    const paymentStatus = paymentRef
      ? "submitted"
      : updatedVehicle.paymentMethod === "cash" || totalAmount === 0
        ? "pending"
        : "pending";
    const bookingStatus = paymentRef || updatedVehicle.paymentMethod === "cash" ? "confirmed" : "pending";

    const booking = await TravelBooking.create({
      vehicleId: updatedVehicle._id,
      passengerUsername: username,
      passengerPhone,
      seatsCount,
      totalAmount,
      paymentMethod: updatedVehicle.paymentMethod || "mpesa_till",
      paymentRef,
      paymentStatus,
      bookingStatus,
      note,
    });

    const vehicleMap = new Map([[String(updatedVehicle._id), updatedVehicle]]);
    return res.status(201).json({
      success: true,
      booking: formatBookingDoc(booking, vehicleMap),
      vehicle: formatVehicleDoc(updatedVehicle),
    });
  } catch (err) {
    // Roll back atomic seat reservation if booking record creation failed
    if (reservedVehicleId && reservedSeats > 0) {
      await TravelVehicle.findByIdAndUpdate(reservedVehicleId, {
        $inc: { seatsBooked: -reservedSeats },
      }).catch(() => {});
    }
    console.error("[travelController] bookTravelVehicle error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not complete booking" });
  }
}

export async function submitTravelBookingPayment(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const bookingId = String(req.params.id || "").trim();
    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, error: "Invalid booking ID" });
    }

    const username = req.user.username.trim();
    const paymentRef = normalizePaymentRef(req.body?.paymentRef || "");
    if (!paymentRef || paymentRef.length < 4) {
      return res.status(400).json({
        success: false,
        error: "Enter a valid M-Pesa confirmation code (e.g. SJK4X9Q2MP).",
      });
    }

    const booking = await TravelBooking.findOne({
      _id: bookingId,
      passengerUsername: username,
    });
    if (!booking) {
      return res.status(404).json({ success: false, error: "Booking not found" });
    }
    if (booking.bookingStatus === "cancelled") {
      return res.status(400).json({
        success: false,
        error: "Cannot submit payment for a cancelled booking.",
      });
    }

    booking.paymentRef = paymentRef;
    if (booking.paymentStatus !== "verified") {
      booking.paymentStatus = "submitted";
    }
    if (booking.bookingStatus === "pending") {
      booking.bookingStatus = "confirmed";
    }
    const phone = normalizePhone(req.body?.passengerPhone || "");
    if (phone && phone.replace(/\D/g, "").length >= 9) {
      booking.passengerPhone = phone;
    }
    await booking.save();

    const vehicle = await TravelVehicle.findById(booking.vehicleId).lean();
    const vehicleMap = vehicle ? new Map([[String(vehicle._id), vehicle]]) : null;

    return res.json({
      success: true,
      booking: formatBookingDoc(booking, vehicleMap),
    });
  } catch (err) {
    console.error("[travelController] submitTravelBookingPayment error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not save payment code" });
  }
}

export async function cancelTravelBooking(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }

    const bookingId = String(req.params.id || "").trim();
    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, error: "Invalid booking ID" });
    }

    const username = req.user.username.trim();
    const booking = await TravelBooking.findOneAndUpdate(
      {
        _id: bookingId,
        passengerUsername: username,
        bookingStatus: { $ne: "cancelled" },
      },
      {
        $set: {
          bookingStatus: "cancelled",
          paymentStatus: "cancelled",
        },
      },
      { new: true },
    );

    if (!booking) {
      return res.status(404).json({
        success: false,
        error: "Active booking not found.",
      });
    }

    const vehicle = await TravelVehicle.findById(booking.vehicleId);
    if (vehicle) {
      const nextBooked = Math.max(0, Number(vehicle.seatsBooked || 0) - Number(booking.seatsCount || 0));
      vehicle.seatsBooked = nextBooked;
      if (
        vehicle.status === "full" &&
        nextBooked < vehicle.totalSeats &&
        new Date(vehicle.departureAt).getTime() > Date.now()
      ) {
        vehicle.status = "open";
      }
      await vehicle.save();
    }

    return res.json({
      success: true,
      booking: formatBookingDoc(booking, vehicle ? new Map([[String(vehicle._id), vehicle]]) : null),
    });
  } catch (err) {
    console.error("[travelController] cancelTravelBooking error:", err);
    return res
      .status(500)
      .json({ success: false, error: "Could not cancel booking" });
  }
}

const VALID_VEHICLE_STATUSES = new Set([
  "open",
  "boarding",
  "full",
  "departed",
  "cancelled",
]);

function isAdminUser(user) {
  const role = String(user?.Role || "").trim().toLowerCase();
  return role === "admin" || role === "founder";
}

function isVehicleOwner(vehicle, user) {
  if (!vehicle || !user) return false;
  if (isAdminUser(user)) return true;
  const owner = String(vehicle.createdBy || "").trim().toLowerCase();
  const actor = String(user.username || "").trim().toLowerCase();
  return Boolean(owner && actor && owner === actor);
}

function sanitizeUserVehicleInput(body = {}, { isUpdate = false } = {}) {
  const data = {};
  const errors = [];

  if (!isUpdate || body.vehicleName !== undefined) {
    const val = sanitizeText(String(body.vehicleName || ""), 80);
    if (!val || val.length < 2) errors.push("Enter a vehicle name.");
    else data.vehicleName = val;
  }
  if (!isUpdate || body.plateNumber !== undefined) {
    data.plateNumber = sanitizeText(String(body.plateNumber || ""), 24).toUpperCase();
  }
  if (!isUpdate || body.sacco !== undefined) {
    data.sacco = sanitizeText(String(body.sacco || ""), 80);
  }
  if (!isUpdate || body.routeFrom !== undefined) {
    const val = sanitizeText(String(body.routeFrom || ""), 80);
    if (!val) errors.push("Enter a departure location.");
    else data.routeFrom = val;
  }
  if (!isUpdate || body.routeTo !== undefined) {
    const val = sanitizeText(String(body.routeTo || ""), 80);
    if (!val) errors.push("Enter a destination.");
    else data.routeTo = val;
  }
  if (!isUpdate || body.pickupPoint !== undefined) {
    data.pickupPoint = sanitizeText(String(body.pickupPoint || ""), 120);
  }
  if (!isUpdate || body.departureAt !== undefined) {
    const raw = body.departureAt;
    const d = raw ? new Date(raw) : null;
    if (!d || Number.isNaN(d.getTime())) {
      errors.push("Choose a valid departure date & time.");
    } else {
      data.departureAt = d;
    }
  }
  if (!isUpdate || body.priceKes !== undefined) {
    const num = Number(body.priceKes);
    if (!Number.isFinite(num) || num < 0 || num > 50000) {
      errors.push("Fare must be between 0 and 50,000 KES.");
    } else {
      data.priceKes = Math.round(num);
    }
  }
  if (!isUpdate || body.totalSeats !== undefined) {
    const num = Math.floor(Number(body.totalSeats || 14));
    if (!Number.isFinite(num) || num < 1 || num > 120) {
      errors.push("Total seats must be between 1 and 120.");
    } else {
      data.totalSeats = num;
    }
  }
  if (!isUpdate || body.paymentMethod !== undefined) {
    const m = String(body.paymentMethod || "mpesa_till").trim();
    data.paymentMethod = VALID_PAYMENT_METHODS.has(m) ? m : "mpesa_till";
  }
  if (!isUpdate || body.paymentNumber !== undefined) {
    data.paymentNumber = sanitizeText(String(body.paymentNumber || ""), 40);
  }
  if (!isUpdate || body.paybillAccount !== undefined) {
    data.paybillAccount = sanitizeText(String(body.paybillAccount || ""), 60);
  }
  if (!isUpdate || body.driverName !== undefined) {
    data.driverName = sanitizeText(String(body.driverName || ""), 80);
  }
  if (!isUpdate || body.driverPhone !== undefined) {
    data.driverPhone = normalizePhone(body.driverPhone || "");
  }
  if (!isUpdate || body.imageUrl !== undefined) {
    data.imageUrl = safeImageUrl(body.imageUrl || "");
  }
  if (!isUpdate || body.notes !== undefined) {
    data.notes = sanitizeText(String(body.notes || ""), 400);
  }
  if (isUpdate && body.status !== undefined) {
    const s = String(body.status || "").trim().toLowerCase();
    if (VALID_VEHICLE_STATUSES.has(s)) data.status = s;
  }

  return { data, errors };
}

export async function getMyPostedVehicles(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const filter = isAdminUser(req.user) ? {} : { createdBy: username };
    const docs = await TravelVehicle.find(filter)
      .sort({ departureAt: -1, createdAt: -1 })
      .limit(80)
      .lean();
    return res.json({
      success: true,
      vehicles: docs.map((d) => formatVehicleDoc(d)),
    });
  } catch (err) {
    console.error("[travelController] getMyPostedVehicles error:", err);
    return res.status(500).json({ success: false, error: "Could not load your vehicles" });
  }
}

export async function createUserTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const { data, errors } = sanitizeUserVehicleInput(req.body || {}, { isUpdate: false });
    if (errors.length) {
      return res.status(400).json({ success: false, error: errors[0], errors });
    }
    const doc = await TravelVehicle.create({
      ...data,
      seatsBooked: 0,
      status: "open",
      createdBy: req.user.username.trim(),
      ownerRole: String(req.user.Role || "Advertiser").trim().slice(0, 40),
    });
    return res.status(201).json({
      success: true,
      vehicle: formatVehicleDoc(doc),
    });
  } catch (err) {
    console.error("[travelController] createUserTravelVehicle error:", err);
    return res.status(500).json({ success: false, error: "Could not post vehicle" });
  }
}

export async function updateUserTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid vehicle ID" });
    }
    const existing = await TravelVehicle.findById(id);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Vehicle not found" });
    }
    if (!isVehicleOwner(existing, req.user)) {
      return res.status(403).json({
        success: false,
        error: "You can only edit vehicles that you posted.",
      });
    }
    const { data, errors } = sanitizeUserVehicleInput(req.body || {}, { isUpdate: true });
    if (errors.length) {
      return res.status(400).json({ success: false, error: errors[0], errors });
    }
    if (data.totalSeats !== undefined && data.totalSeats < existing.seatsBooked) {
      return res.status(400).json({
        success: false,
        error: `Cannot reduce seats below ${existing.seatsBooked} already booked.`,
      });
    }
    Object.assign(existing, data);
    await existing.save();
    return res.json({
      success: true,
      vehicle: formatVehicleDoc(existing),
    });
  } catch (err) {
    console.error("[travelController] updateUserTravelVehicle error:", err);
    return res.status(500).json({ success: false, error: "Could not update vehicle" });
  }
}

export async function deleteUserTravelVehicle(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const id = String(req.params.id || "").trim();
    if (!isValidObjectId(id)) {
      return res.status(400).json({ success: false, error: "Invalid vehicle ID" });
    }
    const existing = await TravelVehicle.findById(id).lean();
    if (!existing) {
      return res.status(404).json({ success: false, error: "Vehicle not found" });
    }
    if (!isVehicleOwner(existing, req.user)) {
      return res.status(403).json({
        success: false,
        error: "You can only remove vehicles that you posted.",
      });
    }
    const activeBookings = await TravelBooking.countDocuments({
      vehicleId: existing._id,
      bookingStatus: { $ne: "cancelled" },
    });
    if (activeBookings > 0) {
      await TravelVehicle.updateOne(
        { _id: existing._id },
        { $set: { status: "cancelled" } },
      );
      return res.json({
        success: true,
        cancelledInstead: true,
        message: "Vehicle has active bookings, so it was marked as cancelled.",
      });
    }
    await TravelVehicle.deleteOne({ _id: existing._id });
    return res.json({ success: true, deleted: true });
  } catch (err) {
    console.error("[travelController] deleteUserTravelVehicle error:", err);
    return res.status(500).json({ success: false, error: "Could not remove vehicle" });
  }
}

export async function getMyVehicleBookings(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const username = req.user.username.trim();
    const vehicleFilter = isAdminUser(req.user) ? {} : { createdBy: username };
    const vehicles = await TravelVehicle.find(vehicleFilter)
      .select("_id vehicleName routeFrom routeTo departureAt totalSeats seatsBooked priceKes paymentMethod paymentNumber paybillAccount driverName driverPhone pickupPoint status createdBy ownerRole")
      .lean();
    if (!vehicles.length) {
      return res.json({ success: true, bookings: [] });
    }
    const vehicleMap = new Map(vehicles.map((v) => [String(v._id), v]));
    const bookingDocs = await TravelBooking.find({
      vehicleId: { $in: vehicles.map((v) => v._id) },
    })
      .sort({ createdAt: -1 })
      .limit(120)
      .lean();
    return res.json({
      success: true,
      bookings: bookingDocs.map((b) => formatBookingDoc(b, vehicleMap)),
    });
  } catch (err) {
    console.error("[travelController] getMyVehicleBookings error:", err);
    return res.status(500).json({ success: false, error: "Could not load vehicle bookings" });
  }
}

export async function updateMyVehicleBookingStatus(req, res) {
  try {
    if (!isDbReady()) {
      return res.status(503).json({ success: false, error: "Database offline" });
    }
    const bookingId = String(req.params.id || "").trim();
    if (!isValidObjectId(bookingId)) {
      return res.status(400).json({ success: false, error: "Invalid booking ID" });
    }
    const booking = await TravelBooking.findById(bookingId);
    if (!booking) {
      return res.status(404).json({ success: false, error: "Booking not found" });
    }
    const vehicle = await TravelVehicle.findById(booking.vehicleId);
    if (!vehicle || !isVehicleOwner(vehicle, req.user)) {
      return res.status(403).json({
        success: false,
        error: "You can only manage bookings on your own vehicles.",
      });
    }

    const action = String(req.body?.action || "").trim().toLowerCase();
    const wasCancelled = booking.bookingStatus === "cancelled";

    if (action === "verify") {
      if (wasCancelled) {
        return res.status(400).json({ success: false, error: "Cannot verify a cancelled booking." });
      }
      booking.paymentStatus = "verified";
      booking.bookingStatus = "confirmed";
    } else if (action === "cancel") {
      if (!wasCancelled) {
        booking.paymentStatus = "cancelled";
        booking.bookingStatus = "cancelled";
        const nextBooked = Math.max(0, Number(vehicle.seatsBooked || 0) - Number(booking.seatsCount || 0));
        vehicle.seatsBooked = nextBooked;
        if (vehicle.status === "full" && nextBooked < vehicle.totalSeats) {
          vehicle.status = "open";
        }
        await vehicle.save();
      }
    } else {
      return res.status(400).json({ success: false, error: "Unsupported action." });
    }

    await booking.save();
    return res.json({
      success: true,
      booking: formatBookingDoc(booking, new Map([[String(vehicle._id), vehicle]])),
    });
  } catch (err) {
    console.error("[travelController] updateMyVehicleBookingStatus error:", err);
    return res.status(500).json({ success: false, error: "Could not update booking status" });
  }
}
