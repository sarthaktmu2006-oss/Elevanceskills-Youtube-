import express from "express";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import {
  listFriends,
  searchUsers,
  addFriend,
  removeFriend,
} from "../controllers/friend.js";

const routes = express.Router();

const friendLimit = rateLimit({ windowMs: 60 * 1000, max: 60 });
routes.get("/", authenticate, friendLimit, listFriends);
routes.get("/search", authenticate, friendLimit, searchUsers);
routes.post("/add", authenticate, friendLimit, addFriend);
routes.delete("/:userId", authenticate, friendLimit, removeFriend);

export default routes;
