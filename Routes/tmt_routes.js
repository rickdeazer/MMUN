import express from "express";
import { authenticateOptional } from "../middlewares/validations.js";
import { globalLimiter, writeLimiter } from "../middlewares/rateLimiter.js";
import {
  cancelTmtPost,
  createTmtPost,
  getTmtState,
  requestTmtPost,
  respondToTmtRequest,
} from "../Controllers/tmt/tmtController.js";

const tmtRouter = express.Router();

function authenticateTmtApi(req, res, next) {
  authenticateOptional(req, res, () => {
    if (!req.user || !req.user.username) {
      return res.status(401).json({
        success: false,
        error: "Session expired. Please log in again.",
      });
    }
    req.user.username = req.user.username.trim();
    next();
  });
}

tmtRouter.use(globalLimiter);

tmtRouter.get("/api/tmt/state", authenticateTmtApi, getTmtState);
tmtRouter.post("/api/tmt", writeLimiter, authenticateTmtApi, createTmtPost);
tmtRouter.post("/api/tmt/:id/request", writeLimiter, authenticateTmtApi, requestTmtPost);
tmtRouter.patch(
  "/api/tmt/:id/requests/:reqId",
  writeLimiter,
  authenticateTmtApi,
  respondToTmtRequest,
);
tmtRouter.patch("/api/tmt/:id/cancel", writeLimiter, authenticateTmtApi, cancelTmtPost);

export { tmtRouter };
export default tmtRouter;
