import express from "express";
import { getDownloadHistory } from "../controllers/download.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();

routes.get("/history", authenticate, rateLimit({ windowMs: 60 * 1000, max: 60 }), getDownloadHistory);

export default routes;
