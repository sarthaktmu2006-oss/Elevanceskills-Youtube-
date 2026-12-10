import { randomUUID } from "crypto";
import users from "../Modals/Auth.js";

const onlineUsers = new Map();
const friendIdsByUser = new Map();
const busyUsers = new Set();
const inviteLocks = new Set();
const pendingByCallee = new Map();
const callsByRoom = new Map();

export const isCallParticipant = (userId, roomName) => {
  const call = callsByRoom.get(roomName);
  return Boolean(call && call.state === "accepted" && Date.now() - call.createdAt < 60 * 60 * 1000 && [call.callerId, call.calleeId].includes(String(userId)));
};

const emitError = (socket, message) => socket.emit("call-error", { message });

export function setupCallSignaling(io) {
  const broadcastOnlineUsers = () => {
    for (const connected of io.sockets.sockets.values()) {
      const friends = friendIdsByUser.get(String(connected.data.userId || "")) || new Set();
      connected.emit("online-users", Array.from(friends).filter((friendId) => onlineUsers.has(friendId)));
    }
  };
  const finishCall = (call, event, exceptSocketId) => {
    if (!call) return;
    callsByRoom.delete(call.roomName);
    if (pendingByCallee.get(call.calleeId)?.roomName === call.roomName) pendingByCallee.delete(call.calleeId);
    busyUsers.delete(call.callerId);
    busyUsers.delete(call.calleeId);
    for (const id of [call.callerId, call.calleeId]) {
      const socketId = onlineUsers.get(id);
      if (socketId && socketId !== exceptSocketId) io.to(socketId).emit(event);
    }
  };

  io.on("connection", async (socket) => {
    const userId = String(socket.data.userId || "");
    if (!userId) return socket.disconnect(true);
    let account;
    try {
      account = await users.findById(userId).select("friends");
    } catch (error) {
      console.error("Socket friend lookup failed:", error.message);
      return socket.disconnect(true);
    }
    if (!account) return socket.disconnect(true);
    friendIdsByUser.set(userId, new Set(account.friends.map((friend) => friend.toString())));
    onlineUsers.set(userId, socket.id);
    let inviteTimes = [];
    socket.join(`user:${userId}`);
    broadcastOnlineUsers();

    // Identity is socket-authenticated; client-supplied IDs are never used to register presence.
    socket.on("register", () => socket.emit("registered", { userId }));
    socket.on("get-online-users", () => {
      const friends = friendIdsByUser.get(userId) || new Set();
      socket.emit("online-users", Array.from(friends).filter((friendId) => onlineUsers.has(friendId)));
    });

    socket.on("call-user", async (payload = {}) => {
      const now = Date.now();
      for (const stale of callsByRoom.values()) {
        const maxAge = stale.state === "ringing" ? 30_000 : 60 * 60 * 1000;
        if (now - stale.createdAt >= maxAge) finishCall(stale, "call-ended");
      }
      inviteTimes = inviteTimes.filter((time) => now - time < 60_000);
      if (inviteTimes.length >= 5) return emitError(socket, "Too many call requests. Please wait a minute.");
      inviteTimes.push(now);
      const callerId = userId;
      const calleeId = typeof payload?.calleeId === "string" ? payload.calleeId : "";
      if (!calleeId || calleeId === callerId || !/^[a-f0-9]{24}$/i.test(calleeId)) return emitError(socket, "Invalid call participant");
      if ([callerId, calleeId].some((id) => busyUsers.has(id) || inviteLocks.has(id))) {
        return socket.emit("call-unavailable", { message: "One of the users is already in a call" });
      }
      inviteLocks.add(callerId);
      inviteLocks.add(calleeId);
      try {
        const [caller, callee] = await Promise.all([
          users.findById(callerId).select("name email friends"),
          users.findById(calleeId).select("name email friends"),
        ]);
        if (!caller || !callee || !caller.friends.some((id) => id.toString() === calleeId) || !callee.friends.some((id) => id.toString() === callerId)) {
          emitError(socket, "Calls are only allowed between mutual friends");
          return;
        }
        const calleeSocketId = onlineUsers.get(calleeId);
        if (!calleeSocketId) {
          socket.emit("call-unavailable", { message: "User is offline or unavailable" });
          return;
        }

        const roomName = `yt-${randomUUID()}`;
        const call = { callerId, calleeId, roomName, state: "ringing", createdAt: Date.now() };
        callsByRoom.set(roomName, call);
        pendingByCallee.set(calleeId, call);
        busyUsers.add(callerId);
        busyUsers.add(calleeId);
        io.to(calleeSocketId).emit("incoming-call", {
          callerId,
          callerName: caller.name || caller.email || "YourTube user",
          roomName,
        });
      } catch (error) {
        console.error("Call invitation error:", error.message);
        emitError(socket, "Could not start the call");
      } finally {
        inviteLocks.delete(callerId);
        inviteLocks.delete(calleeId);
      }
    });

    socket.on("accept-call", (payload = {}) => {
      const call = pendingByCallee.get(userId);
      if (!call || call.state !== "ringing" || Date.now() - call.createdAt > 30_000 || payload?.callerId !== call.callerId || payload?.roomName !== call.roomName) {
        return emitError(socket, "No matching incoming call to accept");
      }
      call.state = "accepted";
      const callerSocketId = onlineUsers.get(call.callerId);
      if (!callerSocketId) return finishCall(call, "call-canceled");
      io.to(callerSocketId).emit("call-accepted", { calleeId: userId, roomName: call.roomName });
    });

    socket.on("reject-call", (payload = {}) => {
      const call = pendingByCallee.get(userId);
      if (!call || call.state !== "ringing" || payload?.callerId !== call.callerId) return emitError(socket, "No matching incoming call to reject");
      finishCall(call, "call-rejected");
    });

    socket.on("cancel-call", (payload = {}) => {
      const call = Array.from(callsByRoom.values()).find((candidate) => candidate.callerId === userId && candidate.calleeId === payload?.calleeId && candidate.state === "ringing");
      if (!call) return emitError(socket, "No outgoing call to cancel");
      finishCall(call, "call-canceled", socket.id);
    });

    socket.on("end-call", (payload = {}) => {
      const call = Array.from(callsByRoom.values()).find((candidate) => candidate.state === "accepted" && [candidate.callerId, candidate.calleeId].includes(userId) && candidate.roomName === payload?.roomName);
      if (!call) return emitError(socket, "No active call to end");
      finishCall(call, "call-ended", socket.id);
    });

    socket.on("disconnect", () => {
      if (onlineUsers.get(userId) === socket.id) {
        onlineUsers.delete(userId);
        friendIdsByUser.delete(userId);
      }
      const call = Array.from(callsByRoom.values()).find((item) => [item.callerId, item.calleeId].includes(userId));
      if (call) finishCall(call, call.state === "ringing" ? "call-canceled" : "call-ended", socket.id);
      broadcastOnlineUsers();
    });
  });
}
