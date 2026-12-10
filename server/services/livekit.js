const LIVEKIT_API_BASE = "https://api.livekit.io";

export const createLiveKitToken = async ({ roomName, identity, ttlSeconds = 3600 }) => {
  const { AccessToken } = await import("livekit-server-sdk");
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  if (!apiKey || !apiSecret) throw new Error("LiveKit credentials are not configured");
  const token = new AccessToken(apiKey, apiSecret, { identity, ttl: `${ttlSeconds}s` });
  token.addGrant({ roomJoin: true, room: roomName, canPublish: true, canSubscribe: true, canPublishData: true });
  return token.toJwt();
};

export const createLiveKitRoom = async (roomName, { maxParticipants = 2 } = {}) => {
  const { RoomServiceClient } = await import("livekit-server-sdk");
  const apiKey = process.env.LIVEKIT_API_KEY?.trim();
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim();
  const host = process.env.LIVEKIT_HOST?.trim();
  if (!apiKey || !apiSecret || !host) throw new Error("LiveKit credentials and host are not configured");
  const service = new RoomServiceClient(host, apiKey, apiSecret);
  try {
    await service.createRoom({ name: roomName, maxParticipants, emptyTimeout: 60 });
  } catch (error) {
    if (!String(error.message).toLowerCase().includes("already exists")) throw error;
  }
  return `${LIVEKIT_API_BASE}`;
};
