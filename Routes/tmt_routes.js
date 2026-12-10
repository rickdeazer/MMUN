import express from "express";
import {
  authenticate,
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

export { tmtRouter };
export default tmtRouter;
