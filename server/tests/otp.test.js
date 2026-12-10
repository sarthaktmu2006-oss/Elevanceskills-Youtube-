import test from "node:test";
import assert from "node:assert/strict";
import { generateOtp, hashOtp, matchesOtp, createOtpChallengeToken, readOtpChallengeToken } from "../services/otp.js";
import { resolveIpLocationForIp, otpChannelForState } from "../services/ipGeolocation.js";

test("OTP generation creates six decimal digits and HMAC storage validates without storing plaintext", () => {
  process.env.OTP_PEPPER = "test-pepper-with-at-least-32-characters-long";
  const challengeId = "test-challenge";
  const otp = generateOtp();
  assert.match(otp, /^\d{6}$/);
  const hash = hashOtp(challengeId, otp).toString("hex");
  assert.equal(matchesOtp(challengeId, otp, hash), true);
  assert.equal(matchesOtp(challengeId, "000000", hash), otp === "000000");
});

test("OTP challenges are purpose- and expiry-bound", () => {
  process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough";
  const token = createOtpChallengeToken("507f1f77bcf86cd799439011");
  assert.equal(readOtpChallengeToken(token).purpose, "otp-login");
  assert.throws(() => readOtpChallengeToken("not-a-token"));
});

test("region policy maps provider state to server-selected channel", async (t) => {
  process.env.IP_GEOLOCATION_URL = "https://geo.example/{ip}";
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    assert.equal(String(url), "https://geo.example/203.0.113.5");
    return { ok: true, json: async () => ({ region: "Tamil Nadu", city: "Chennai" }) };
  };
  t.after(() => { globalThis.fetch = originalFetch; });
  const result = await resolveIpLocationForIp("203.0.113.5");
  assert.deepEqual(result, { state: "Tamil Nadu", city: "Chennai" });
  assert.equal(otpChannelForState(result.state), "email");
  assert.equal(otpChannelForState("Uttar Pradesh"), "mobile");
});
