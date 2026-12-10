import express from "express";
import { sendOtp, verifyOtp } from "../controllers/otp.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();
const sendLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 8 });
const verifyLimit = rateLimit({ windowMs: 15 * 60 * 1000, max: 20 });
routes.post("/send", sendLimit, sendOtp);
routes.post("/verify", verifyLimit, verifyOtp);
export default routes;
