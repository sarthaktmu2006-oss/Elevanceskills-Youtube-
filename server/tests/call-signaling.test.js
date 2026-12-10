import test from "node:test";
import assert from "node:assert/strict";
import users from "../Modals/Auth.js";
import { setupCallSignaling, isCallParticipant } from "../socket/callSignaling.js";

class FakeSocket {
  constructor(id, userId) {
    this.id = id;
    this.data = { userId };
    this.handlers = new Map();
    this.outbound = [];
  }
  on(event, handler) { this.handlers.set(event, handler); }
  emit(event, payload) { this.outbound.push({ event, payload }); }
  join() {}
  disconnect() { this.disconnected = true; }
  async send(event, payload) { return this.handlers.get(event)?.(payload); }
  latest(event) { return this.outbound.filter((item) => item.event === event).at(-1); }
}

class FakeIo {
  constructor() { this.handlers = new Map(); this.sockets = { sockets: new Map() }; }
  on(event, handler) { this.handlers.set(event, handler); }
  emit(event, payload) { for (const socket of this.sockets.sockets.values()) socket.emit(event, payload); }
  to(socketId) { return { emit: (event, payload) => this.sockets.sockets.get(socketId)?.emit(event, payload) }; }
  async connect(socket) {
    this.sockets.sockets.set(socket.id, socket);
    await this.handlers.get("connection")(socket);
  }
}

test("call signaling binds invites, room, accept/end to authenticated mutual friends", async () => {
  const callerId = "507f1f77bcf86cd799439011";
  const calleeId = "507f1f77bcf86cd799439012";
  const attackerId = "507f1f77bcf86cd799439013";
  const accountMap = new Map([
    [callerId, { _id: callerId, name: "Caller", friends: [{ toString: () => calleeId }] }],
    [calleeId, { _id: calleeId, name: "Callee", friends: [{ toString: () => callerId }] }],
    [attackerId, { _id: attackerId, friends: [] }],
  ]);
  const originalFindById = users.findById;
  users.findById = (id) => ({ select: async () => accountMap.get(String(id)) || null });

  try {
    const io = new FakeIo();
    setupCallSignaling(io);
    const caller = new FakeSocket("socket-caller", callerId);
    const callee = new FakeSocket("socket-callee", calleeId);
    const attacker = new FakeSocket("socket-attacker", attackerId);
    await io.connect(caller);
    await io.connect(callee);
    await io.connect(attacker);

    await caller.send("call-user", { calleeId, callerName: "Forged name", roomName: "attacker-room" });
    const invitation = callee.latest("incoming-call").payload;
    assert.equal(invitation.callerId, callerId);
    assert.equal(invitation.callerName, "Caller");
    assert.match(invitation.roomName, /^yt-[0-9a-f-]{36}$/i);
    assert.notEqual(invitation.roomName, "attacker-room");
    assert.equal(isCallParticipant(callerId, invitation.roomName), false);

    await callee.send("accept-call", { callerId: attackerId, roomName: "forged-room" });
    assert.equal(caller.latest("call-accepted"), undefined);
    assert.ok(callee.latest("call-error"));

    await callee.send("accept-call", { callerId, roomName: invitation.roomName });
    assert.equal(caller.latest("call-accepted").payload.roomName, invitation.roomName);
    assert.equal(isCallParticipant(callerId, invitation.roomName), true);
    assert.equal(isCallParticipant(calleeId, invitation.roomName), true);
    assert.equal(isCallParticipant(attackerId, invitation.roomName), false);

    await attacker.send("end-call", { roomName: invitation.roomName });
    assert.ok(attacker.latest("call-error"));
    assert.equal(isCallParticipant(callerId, invitation.roomName), true);

    await caller.send("end-call", { roomName: invitation.roomName });
    assert.equal(isCallParticipant(callerId, invitation.roomName), false);
  } finally {
    users.findById = originalFindById;
  }
});
