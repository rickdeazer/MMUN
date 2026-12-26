import express from "express";
import {
  authenticate,
  requireFeature,
  sanitizeInputs,
  sanity,
} from "../middlewares/validations.js";
import {
  globalLimiter,
  searchLimiter,
  writeLimiter,
} from "../middlewares/rateLimiter.js";
import {
  cancelTmtPost,
  createTmtPost,
  getTmtHistory,
  getTmtState,
  getTmtUserTrustProfile,
  rateTmtCompanion,
  requestTmtPost,
  respondToTmtRequest,
} from "../Controllers/tmt/tmtController.js";
import {
  bookTravelVehicle,
  cancelTravelBooking,
  createUserTravelVehicle,
  deleteUserTravelVehicle,
  getMyPostedVehicles,
  getMyTravelBookings,
  getMyVehicleBookings,
  listTravelVehicles,
  submitTravelBookingPayment,
  updateMyVehicleBookingStatus,
  updateUserTravelVehicle,
} from "../Controllers/tmt/travelController.js";

const tmtRouter = express.Router();

tmtRouter.use(globalLimiter);

tmtRouter.get("/api/tmt/state", authenticate, getTmtState);
tmtRouter.get("/api/tmt/history", authenticate, getTmtHistory);
tmtRouter.get(
  "/api/tmt/users/:username",
  searchLimiter,
  authenticate,
  getTmtUserTrustProfile,
);
tmtRouter.post(
  "/api/tmt",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  createTmtPost,
);
tmtRouter.post(
  "/api/tmt/:id/request",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  requestTmtPost,
);
tmtRouter.patch(
  "/api/tmt/:id/requests/:reqId",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  respondToTmtRequest,
);
tmtRouter.post(
  "/api/tmt/:id/rate",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  rateTmtCompanion,
);
tmtRouter.patch("/api/tmt/:id/cancel", writeLimiter, authenticate, cancelTmtPost);

/* Travel vehicles (matatus / shuttles) & seat bookings */
tmtRouter.get("/api/tmt/vehicles", authenticate, listTravelVehicles);
tmtRouter.get("/api/tmt/my-bookings", authenticate, getMyTravelBookings);
tmtRouter.post(
  "/api/tmt/vehicles/:id/book",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  bookTravelVehicle,
);
tmtRouter.patch(
  "/api/tmt/bookings/:id/payment",
  writeLimiter,
  authenticate,
  sanity,
  sanitizeInputs,
  submitTravelBookingPayment,
);
tmtRouter.patch(
  "/api/tmt/bookings/:id/cancel",
  writeLimiter,
  authenticate,
  cancelTravelBooking,
);

/* Authorized role routes (e.g. Advertiser, Travel Operator, Admin) — zero-latency JWT check */
tmtRouter.get(
  "/api/tmt/my-vehicles",
  authenticate,
  requireFeature("travel_post_vehicles", {
    message: "Only verified advertisers or travel operators can post vehicles on MMUN.",
  }),
  getMyPostedVehicles,
);
tmtRouter.post(
  "/api/tmt/vehicles",
  writeLimiter,
  authenticate,
  requireFeature("travel_post_vehicles", {
    message: "Only verified advertisers or travel operators can post vehicles on MMUN.",
  }),
  sanity,
  sanitizeInputs,
  createUserTravelVehicle,
);
tmtRouter.patch(
  "/api/tmt/vehicles/:id",
  writeLimiter,
  authenticate,
  requireFeature("travel_post_vehicles", {
    message: "Only verified advertisers or travel operators can edit vehicles.",
  }),
  sanity,
  sanitizeInputs,
  updateUserTravelVehicle,
);
tmtRouter.delete(
  "/api/tmt/vehicles/:id",
  writeLimiter,
  authenticate,
  requireFeature("travel_post_vehicles", {
    message: "Only verified advertisers or travel operators can remove vehicles.",
  }),
  deleteUserTravelVehicle,
);
tmtRouter.get(
  "/api/tmt/my-vehicle-bookings",
  authenticate,
  requireFeature(["travel_verify_payments", "travel_post_vehicles"], {
    message: "You do not have permission to view vehicle passenger bookings.",
  }),
  getMyVehicleBookings,
);
tmtRouter.patch(
  "/api/tmt/my-vehicle-bookings/:id",
  writeLimiter,
  authenticate,
  requireFeature("travel_verify_payments", {
    message: "You do not have permission to verify vehicle payments.",
  }),
  sanity,
  sanitizeInputs,
  updateMyVehicleBookingStatus,
);

export { tmtRouter };
export default tmtRouter;
