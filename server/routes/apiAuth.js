import express from "express";
import { signin, completeLogin } from "../controllers/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();

routes.post("/signin", rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), signin);
routes.post("/complete-login", rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), completeLogin);

export default routes;
