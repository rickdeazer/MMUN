import express from "express";
import { authenticateOptional } from "../middlewares/validations.js";
import { getProfileSectionsData } from "../Controllers/profileSectionsController.js";

export const profileSectionsRouter = express.Router();

profileSectionsRouter.get(
  "/api/profile/:username/sections",
  authenticateOptional,
  getProfileSectionsData,
);
