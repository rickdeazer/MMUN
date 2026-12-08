import express from "express";
import { authenticate } from "../middlewares/validations.js";
import { globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  cancelTmtPost,
  createTmtPost,
  getTmtState,
  requestTmtPost,
  respondToTmtRequest,
} from "../Controllers/tmt/tmtController.js";

const tmtRouter = express.Router();

tmtRouter.use(globalLimiter);

tmtRouter.get("/api/tmt/state", authenticate, getTmtState);
tmtRouter.post("/api/tmt", writeLimiter, authenticate, createTmtPost);
tmtRouter.post("/api/tmt/:id/request", writeLimiter, authenticate, requestTmtPost);
tmtRouter.patch(
  "/api/tmt/:id/requests/:reqId",
  writeLimiter,
  authenticate,
  respondToTmtRequest,
);
tmtRouter.patch("/api/tmt/:id/cancel", writeLimiter, authenticate, cancelTmtPost);

export { tmtRouter };
export default tmtRouter;
