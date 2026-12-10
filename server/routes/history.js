import express from "express";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import {
  getallhistoryVideo,
  handlehistory,
  handleview,
} from "../controllers/history.js";

const routes = express.Router();
routes.get("/:userId", authenticate, rateLimit({ windowMs: 60 * 1000, max: 60 }), getallhistoryVideo);
routes.post("/views/:videoId", rateLimit({ windowMs: 60 * 1000, max: 60 }), handleview);
routes.post("/:videoId", authenticate, rateLimit({ windowMs: 60 * 1000, max: 60 }), handlehistory);
export default routes;
