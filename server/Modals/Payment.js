import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true, index: true },
  orderId: { type: String, required: true, unique: true },
  paymentId: { type: String, required: true, unique: true },
  plan: { type: String, enum: ["bronze", "silver", "gold"], required: true },
  amount: { type: Number, required: true, min: 1 },
  currency: { type: String, enum: ["INR"], required: true },
  verifiedAt: { type: Date, default: Date.now },
  invoiceSentAt: { type: Date, default: null },
}, { timestamps: true });

export default mongoose.model("Payment", paymentSchema);
