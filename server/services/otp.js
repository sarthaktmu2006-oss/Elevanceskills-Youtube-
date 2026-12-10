import { createHmac, randomInt, randomBytes, timingSafeEqual } from "crypto";
import { signOtpChallenge, verifyOtpChallenge } from "./jwt.js";
const OTP_PEPPER = () => {
  const value = process.env.OTP_PEPPER?.trim();
  if (!value || value.length < 32 || /replace|placeholder/i.test(value)) throw new Error("OTP_PEPPER must be configured with at least 32 random characters");
  return value;
};

export const createOtpChallengeToken = (userId) => signOtpChallenge(userId, randomBytes(24).toString("hex"));
export const readOtpChallengeToken = (token) => verifyOtpChallenge(token);
export const generateOtp = () => randomInt(0, 1_000_000).toString().padStart(6, "0");
export const hashOtp = (challengeId, otp) => createHmac("sha256", OTP_PEPPER()).update(`${challengeId}:${otp}`).digest();
export const matchesOtp = (challengeId, otp, encodedHash) => {
  if (typeof otp !== "string" || !/^\d{6}$/.test(otp) || !encodedHash) return false;
  const expected = hashOtp(challengeId, otp);
  const actual = Buffer.from(encodedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

