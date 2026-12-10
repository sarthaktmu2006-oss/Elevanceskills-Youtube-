import jwt from "jsonwebtoken";

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret || secret.length < 32 || /replace|placeholder|yourtube-dev/i.test(secret)) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters");
  }
  return secret;
};

export const signJwt = (userId) =>
  jwt.sign({ userId: userId.toString() }, getJwtSecret(), { expiresIn: "7d" });

export const verifyJwt = (token) => jwt.verify(token, getJwtSecret());

export const signOtpChallenge = (userId, challengeId) =>
  jwt.sign({ userId: userId.toString(), challengeId, purpose: "otp-login" }, getJwtSecret(), { expiresIn: "10m" });

export const verifyOtpChallenge = (token) => {
  const payload = jwt.verify(token, getJwtSecret());
  if (payload.purpose !== "otp-login" || typeof payload.userId !== "string" || typeof payload.challengeId !== "string") {
    throw new Error("Invalid OTP challenge");
  }
  return payload;
};
