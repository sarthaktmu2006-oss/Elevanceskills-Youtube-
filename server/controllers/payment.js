import crypto from "crypto";
import users from "../Modals/Auth.js";
import Payment from "../Modals/Payment.js";
import {
  getRazorpayCredentials,
  getRazorpayInstance,
} from "../config/razorpay.js";
import { getPlanAmountInPaise, getPlanRupees } from "../utils/plans.js";
import { sendPlanInvoiceEmail } from "../services/email.js";

const PREMIUM_CURRENCY = "INR";

export const createOrder = async (req, res) => {
  try {
    const { plan } = req.body || {};
    const allowedPlans = ["bronze", "silver", "gold"];

    if (!allowedPlans.includes(plan)) {
      return res.status(400).json({ message: "Invalid plan" });
    }

    const currentPlan = req.authUser.plan || "free";
    const rank = { free: 0, bronze: 1, silver: 2, gold: 3 };
    if (rank[plan] <= (rank[currentPlan] ?? 0)) {
      return res.status(400).json({ message: "Choose a plan higher than your current subscription" });
    }

    const amount = getPlanAmountInPaise(plan);
    const { keyId } = getRazorpayCredentials();
    const razorpay = getRazorpayInstance();


    // Razorpay receipt max length is 40 characters
    const receipt = `prem_${Date.now()}`.slice(0, 40);

    const order = await razorpay.orders.create({
      amount,
      currency: PREMIUM_CURRENCY,
      receipt,
      notes: {
        userId: req.authUser._id.toString(),
        plan,
      },
    });


    return res.status(200).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId,
    });
  } catch (error) {
    console.error("=== Create order error ===");
    console.error("Create order provider error:", error.statusCode || error.name || "provider error");

    if (error.message?.includes("not configured") || error.message?.includes("placeholder")) {
      return res.status(500).json({ message: error.message });
    }

    const razorpayDescription = error?.error?.description;
    const isRazorpayAuthError =
      error?.statusCode === 401 ||
      razorpayDescription?.toLowerCase().includes("authentication failed");

    if (isRazorpayAuthError) {
      const { keyId } = getRazorpayCredentials();
      return res.status(503).json({ message: "Razorpay authentication failed; payment service is unavailable" });
    }

    console.error("Create order provider error:", error.statusCode || error.name || "provider error");
    return res.status(502).json({ message: "Failed to create payment order" });
  }
};

export const verifyPayment = async (req, res) => {
  const { razorpay_payment_id: paymentId, razorpay_order_id: orderId, razorpay_signature: signature } = req.body || {};
  if (![paymentId, orderId, signature].every((value) => typeof value === "string" && value.length > 0 && value.length < 256) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) || !/^order_[A-Za-z0-9]+$/.test(orderId) || !/^[a-f0-9]{64}$/i.test(signature)) {
    return res.status(400).json({ message: "Missing or invalid payment verification fields" });
  }

  try {
    const { keySecret } = getRazorpayCredentials();
    if (!keySecret) return res.status(503).json({ message: "Razorpay is not configured" });
    const expected = crypto.createHmac("sha256", keySecret).update(`${orderId}|${paymentId}`).digest();
    const supplied = /^[a-f0-9]{64}$/i.test(signature) ? Buffer.from(signature, "hex") : Buffer.alloc(0);
    if (supplied.length !== expected.length || !crypto.timingSafeEqual(expected, supplied)) {
      return res.status(400).json({ message: "Invalid payment signature" });
    }

    const razorpay = getRazorpayInstance();
    const [order, payment] = await Promise.all([
      razorpay.orders.fetch(orderId),
      razorpay.payments.fetch(paymentId),
    ]);
    const plan = order?.notes?.plan;
    const orderUserId = order?.notes?.userId;
    if (!["bronze", "silver", "gold"].includes(plan)) return res.status(400).json({ message: "Order is missing a valid plan" });
    if (!orderUserId || orderUserId !== req.authUser._id.toString()) return res.status(403).json({ message: "This order does not belong to your account" });
    const expectedAmount = getPlanAmountInPaise(plan);
    if (order.amount !== expectedAmount || order.currency !== PREMIUM_CURRENCY || payment.amount !== expectedAmount || payment.currency !== PREMIUM_CURRENCY || payment.order_id !== orderId) {
      return res.status(400).json({ message: "Payment details do not match the expected order" });
    }
    if (payment.status !== "captured" || order.status !== "paid") {
      return res.status(409).json({ message: "Payment has not been captured" });
    }

    let paymentRecord;
    try {
      paymentRecord = await Payment.create({ userId: req.authUser._id, orderId, paymentId, plan, amount: expectedAmount, currency: PREMIUM_CURRENCY });
    } catch (error) {
      if (error?.code !== 11000) throw error;
      paymentRecord = await Payment.findOne({ $or: [{ paymentId }, { orderId }] });
      if (!paymentRecord || paymentRecord.userId.toString() !== req.authUser._id.toString() || paymentRecord.paymentId !== paymentId || paymentRecord.orderId !== orderId) {
        return res.status(409).json({ message: "Payment has already been processed" });
      }
    }

    const updatedUser = await users.findByIdAndUpdate(
      req.authUser._id,
      { $set: { plan, planActivatedAt: paymentRecord.verifiedAt } },
      { new: true }
    );
    if (!updatedUser) return res.status(404).json({ message: "Account no longer exists" });

    // Invoice delivery is best-effort and guarded so verified payment retries do not resend it.
    if (!paymentRecord.invoiceSentAt && updatedUser.email) {
      try {
        await sendPlanInvoiceEmail({
          to: updatedUser.email,
          name: updatedUser.name || updatedUser.channelname,
          plan,
          paymentId,
          orderId,
          amountRupees: getPlanRupees(plan),
        });
        await Payment.updateOne({ _id: paymentRecord._id, invoiceSentAt: null }, { $set: { invoiceSentAt: new Date() } });
      } catch (emailError) {
        console.error("Invoice email failed:", emailError.message);
      }
    }

    return res.status(200).json({ success: true, message: `${plan} plan activated successfully`, result: updatedUser });
  } catch (error) {
    console.error("Verify payment error:", error.message);
    return res.status(500).json({ message: "Payment verification failed" });
  }
};
