import users from "../Modals/Auth.js";
import Otp from "../Modals/Otp.js";
import { sendOtpEmail } from "../services/email.js";
import { sendOtpSms } from "../services/sms.js";
import { generateOtp, hashOtp, matchesOtp, readOtpChallengeToken } from "../services/otp.js";
import { resolveIpLocationForIp, otpChannelForState } from "../services/ipGeolocation.js";

const OTP_EXPIRY_MS = 5 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

const challengeFromRequest = (req) => {
  const token = req.body?.challengeToken;
  if (typeof token !== "string" || token.length > 2000) throw new Error("Invalid OTP challenge");
  return readOtpChallengeToken(token);
};

export const sendOtp = async (req, res) => {
  let challenge;
  try {
    challenge = challengeFromRequest(req);
    const user = await users.findById(challenge.userId);
    if (!user) return res.status(401).json({ message: "Sign-in challenge is invalid" });

    let channel;
    try {
      const location = await resolveIpLocationForIp(req.ip);
      channel = otpChannelForState(location.state);
    } catch (error) {
      console.warn("OTP region policy unavailable:", error.code || error.name || "provider error");
      return res.status(503).json({ message: "We could not securely determine your sign-in region. Please try again later." });
    }
    if (channel === "mobile" && !user.phone) {
      return res.status(400).json({ message: "Add a verified mobile number to your account before signing in from this region." });
    }

    const now = new Date();
    const current = await Otp.findOne({ challengeId: challenge.challengeId }).select("sentAt completedAt attempts");
    if (current?.completedAt) return res.status(401).json({ message: "Sign-in challenge has already been used" });
    if ((current?.attempts || 0) >= MAX_ATTEMPTS) return res.status(429).json({ message: "Verification attempt limit reached. Please sign in again." });
    if (current && now.getTime() - current.sentAt.getTime() < RESEND_COOLDOWN_MS) {
      return res.status(429).json({ message: "Please wait before requesting another code", retryAfterSeconds: Math.ceil((RESEND_COOLDOWN_MS - (now.getTime() - current.sentAt.getTime())) / 1000) });
    }

    const otp = generateOtp();
    const patch = {
      userId: user._id,
      otpHash: hashOtp(challenge.challengeId, otp).toString("hex"),
      channel,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
      codeExpiresAt: new Date(now.getTime() + OTP_EXPIRY_MS),
      sentAt: now,
      used: false,
      completedAt: null,
      $unset: { otp: 1 },
    };
    if (current) {
      const updated = await Otp.findOneAndUpdate(
        { challengeId: challenge.challengeId, sentAt: { $lte: new Date(now.getTime() - RESEND_COOLDOWN_MS) }, completedAt: null },
        { $set: Object.fromEntries(Object.entries(patch).filter(([key]) => key !== "$unset")), $unset: patch.$unset },
        { new: true }
      );
      if (!updated) return res.status(429).json({ message: "Please wait before requesting another code" });
    } else {
      try {
        await Otp.create({ ...Object.fromEntries(Object.entries(patch).filter(([key]) => key !== "$unset")), challengeId: challenge.challengeId });
      } catch (error) {
        if (error?.code === 11000) return res.status(429).json({ message: "Please wait before requesting another code" });
        throw error;
      }
    }

    try {
      const delivery = channel === "email"
        ? await sendOtpEmail(user.email, otp)
        : await sendOtpSms(user.phone, otp);
      if (!delivery?.delivered) {
        await Otp.updateOne({ challengeId: challenge.challengeId }, { $set: { used: true } });
        return res.status(503).json({ message: "The required verification channel is not configured" });
      }
    } catch (error) {
      await Otp.updateOne({ challengeId: challenge.challengeId }, { $set: { used: true } });
      console.error("OTP delivery failed:", error.code || error.name || "delivery error");
      return res.status(502).json({ message: "Could not deliver the verification code" });
    }
    return res.status(200).json({ success: true, channel, expiresInSeconds: OTP_EXPIRY_MS / 1000, resendAfterSeconds: RESEND_COOLDOWN_MS / 1000 });
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") return res.status(401).json({ message: "Sign-in challenge expired. Please sign in again." });
    console.error("Send OTP failure:", error.code || error.name || "request error");
    return res.status(400).json({ message: "Could not start OTP verification" });
  }
};

export const verifyOtp = async (req, res) => {
  try {
    const challenge = challengeFromRequest(req);
    const { otp } = req.body || {};
    if (typeof otp !== "string" || !/^\d{6}$/.test(otp)) return res.status(400).json({ message: "Enter a valid six-digit verification code" });

    const now = new Date();
    const record = await Otp.findOneAndUpdate(
      { challengeId: challenge.challengeId, userId: challenge.userId, used: false, codeExpiresAt: { $gt: now }, attempts: { $lt: MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } },
      { new: true }
    ).select("+otpHash userId channel");
    if (!record) return res.status(400).json({ message: "Code is invalid, expired, or has reached its attempt limit" });

    const valid = matchesOtp(challenge.challengeId, otp, record.otpHash);
    if (!valid) return res.status(400).json({ message: "Code is invalid or expired" });

    const consumed = await Otp.findOneAndUpdate(
      { _id: record._id, userId: challenge.userId, used: false, codeExpiresAt: { $gt: new Date() }, otpHash: record.otpHash },
      { $set: { used: true } },
      { new: true }
    );
    if (!consumed) return res.status(400).json({ message: "Code is invalid or expired" });
    return res.status(200).json({ success: true });
  } catch (error) {
    if (error.name === "TokenExpiredError" || error.name === "JsonWebTokenError") return res.status(401).json({ message: "Sign-in challenge expired. Please sign in again." });
    console.error("OTP verification failure:", error.message);
    return res.status(400).json({ message: "Could not verify code" });
  }
};
