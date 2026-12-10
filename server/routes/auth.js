import express from "express";
import {
  getCurrentUser,
  login,
  syncUser,
  updateprofile,
  updatePhone,
} from "../controllers/auth.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();
routes.use(rateLimit({ windowMs: 60 * 1000, max: 120 }));

routes.post("/sync", rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }), syncUser);
routes.post("/login", rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }), login);
routes.get("/me", authenticate, getCurrentUser);
routes.patch("/update/:id", authenticate, updateprofile);
routes.patch("/phone", authenticate, updatePhone);

export default routes;
