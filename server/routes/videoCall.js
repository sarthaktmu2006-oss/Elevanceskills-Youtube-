import express from "express";
import { authenticate } from "../middleware/auth.js";
import { isCallParticipant } from "../socket/callSignaling.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { createLiveKitToken, createLiveKitRoom } from "../services/livekit.js";

const routes = express.Router();

routes.post("/token", authenticate, rateLimit({ windowMs: 60 * 60 * 1000, max: 20 }), async (req, res) => {
  const { roomName } = req.body || {};
  if (typeof roomName !== "string" || !/^yt-[0-9a-f-]{36}$/i.test(roomName)) return res.status(400).json({ message: "Valid call room is required" });
  if (!isCallParticipant(req.authUser._id.toString(), roomName)) return res.status(403).json({ message: "You are not an active participant in this call" });

  try {
    const livekitHost = process.env.LIVEKIT_HOST?.trim();
    if (!livekitHost) return res.status(503).json({ message: "LiveKit is not configured" });
    await createLiveKitRoom(roomName, { maxParticipants: 2 });
    const token = await createLiveKitToken({ roomName, identity: req.authUser._id.toString() });
    return res.status(200).json({ token, roomName, identity: req.authUser._id.toString(), livekitHost });
  } catch (error) {
    console.error("LiveKit token error:", error.name || "provider error");
    return res.status(502).json({ message: "Failed to create call token" });
  }
});

export default routes;
