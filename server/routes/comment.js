import express from "express";
import {
  deletecomment,
  dislikeComment,
  editcomment,
  getallcomment,
  likeComment,
  postcomment,
  translateComment,
} from "../controllers/comment.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();
routes.use(rateLimit({ windowMs: 60 * 1000, max: 120 }));

routes.post("/translate", rateLimit({ windowMs: 60 * 1000, max: 20 }), translateComment);
routes.post("/postcomment", authenticate, rateLimit({ windowMs: 60 * 1000, max: 10 }), postcomment);
routes.post("/like/:commentId", authenticate, rateLimit({ windowMs: 60 * 1000, max: 30 }), likeComment);
routes.post("/dislike/:commentId", authenticate, rateLimit({ windowMs: 60 * 1000, max: 20 }), dislikeComment);
routes.post("/editcomment/:id", authenticate, rateLimit({ windowMs: 60 * 1000, max: 10 }), editcomment);
routes.delete("/deletecomment/:id", authenticate, rateLimit({ windowMs: 60 * 1000, max: 10 }), deletecomment);
routes.get("/:videoid", getallcomment);

export default routes;
