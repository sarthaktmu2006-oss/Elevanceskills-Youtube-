import mongoose from "mongoose";

const otpSchema = mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "user", required: true },
    challengeId: { type: String, required: true, index: { unique: true, sparse: true } },
    otpHash: { type: String, required: true, select: false },
    channel: { type: String, enum: ["email", "mobile"], required: true },
    expiresAt: { type: Date, required: true },
    codeExpiresAt: { type: Date, required: true },
    sentAt: { type: Date, required: true },
    attempts: { type: Number, default: 0, min: 0, max: 5 },
    used: { type: Boolean, default: false },
    completedAt: { type: Date, default: null },
    // Legacy field remains optional for existing Mongo records; new codes are never stored here.
    otp: { type: String, select: false },
  },
  { timestamps: true }
);

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export default mongoose.model("Otp", otpSchema);
