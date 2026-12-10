import axios from "axios";
import { BACKEND_URL } from "./constants";

export const sendOtp = async (challengeToken: string) => {
  const res = await axios.post(`${BACKEND_URL}/api/otp/send`, { challengeToken });
  return res.data as { success: boolean; channel: "email" | "mobile"; expiresInSeconds: number; resendAfterSeconds: number };
};

export const verifyOtp = async (challengeToken: string, otp: string) => {
  const res = await axios.post(`${BACKEND_URL}/api/otp/verify`, { challengeToken, otp });
  return res.data as { success: boolean };
};
