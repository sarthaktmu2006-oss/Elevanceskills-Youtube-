import express from "express";
import { createOrder, verifyPayment } from "../controllers/payment.js";
import { authenticate } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";

const routes = express.Router();

const paymentLimit = rateLimit({ windowMs: 60 * 60 * 1000, max: 20 });
routes.post("/create-order", authenticate, paymentLimit, createOrder);
routes.post("/verify", authenticate, paymentLimit, verifyPayment);

export default routes;
