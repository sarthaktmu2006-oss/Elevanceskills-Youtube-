import express from "express";
import { downloadVideo } from "../controllers/download.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();

routes.post("/:videoId", authenticate, rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), downloadVideo);

export default routes;
