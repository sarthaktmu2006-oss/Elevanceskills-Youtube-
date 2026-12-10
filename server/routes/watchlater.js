import express from "express";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import {
  getallwatchlater,
  handlewatchlater,
} from "../controllers/watchlater.js";

const routes = express.Router();
const watchLaterLimit = rateLimit({ windowMs: 60 * 1000, max: 60 });
routes.get("/:userId", authenticate, watchLaterLimit, getallwatchlater);
routes.post("/:videoId", authenticate, watchLaterLimit, handlewatchlater);
export default routes;
