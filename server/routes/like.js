import express from "express";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { handlelike, getallLikedVideo } from "../controllers/like.js";

const routes = express.Router();
const likeLimit = rateLimit({ windowMs: 60 * 1000, max: 60 });
routes.get("/:userId", authenticate, likeLimit, getallLikedVideo);
routes.post("/:videoId", authenticate, likeLimit, handlelike);
export default routes;
