import { randomBytes, randomUUID } from "node:crypto";
import { stepBikeSpeed } from "./bike-physics.mjs";
import { engineTorqueMultiplier } from "./drivetrain.mjs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BIKE_MODELS = new Set(["race-sport-bike", "street-motorcycle", "grand-touring-bike", "cafe-racer", "classic-cafe-racer"]);
const BIKE_PERFORMANCE = Object.freeze({
  "race-sport-bike": { maxSpeed: 36, acceleration: 17 },
  "street-motorcycle": { maxSpeed: 44, acceleration: 21 },
  "grand-touring-bike": { maxSpeed: 52, acceleration: 25 },
  "cafe-racer": { maxSpeed: 40, acceleration: 20 },
  "classic-cafe-racer": { maxSpeed: 42, acceleration: 22 }
});
const GEAR_ACCELERATION = [1.48, 1.25, 1.08, 0.94, 0.82, 0.72];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function makeCode() {
  const bytes = randomBytes(6);
  return [...bytes].map((byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length]).join("");
}

function cleanName(value) {
  const name = String(value || "Rider").replace(/[^a-zA-Z0-9 _-]/g, "").trim().slice(0, 18);
  return name || "Rider";
}

export class RoomManager {
  constructor({ maxPlayers = 20, reconnectGraceMs = 20000, codeFactory = makeCode } = {}) {
    this.maxPlayers = clamp(maxPlayers, 2, 20);
    this.reconnectGraceMs = reconnectGraceMs;
    this.codeFactory = codeFactory;
    this.rooms = new Map();
    this.users = new Map();
  }

  createRoom(user, { privateRoom = true, now = Date.now() } = {}) {
    if (!user?.id) throw new Error("Authenticated user is required");
    if (this.users.has(user.id)) this.leave(user.id);
    const room = {
      id: randomUUID(),
      code: privateRoom ? this.#uniqueCode() : null,
      privateRoom,
      worldId: null,
      createdAt: now,
      players: new Map()
    };
    this.rooms.set(room.id, room);
    this.#addPlayer(room, user, now);
    return this.summary(room);
  }

  joinRoom(code, user, now = Date.now()) {
    if (!user?.id) throw new Error("Authenticated user is required");
    const normalized = String(code || "").trim().toUpperCase();
    const room = [...this.rooms.values()].find((candidate) => candidate.privateRoom && candidate.code === normalized);
    if (!room) throw new Error("Room code not found");
    return this.#join(room, user, now);
  }

  joinWorld(user, { worldId = "global", now = Date.now() } = {}) {
    if (!user?.id) throw new Error("Authenticated user is required");
    const safeWorldId = String(worldId || "global").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 32) || "global";
    const room = [...this.rooms.values()].find((candidate) =>
      !candidate.privateRoom && candidate.worldId === safeWorldId && candidate.players.size < this.maxPlayers
    );
    if (room) return this.#join(room, user, now);
    if (this.users.has(user.id)) this.leave(user.id);
    const created = {
      id: randomUUID(), code: null, privateRoom: false, worldId: safeWorldId,
      createdAt: now, players: new Map()
    };
    this.rooms.set(created.id, created);
    this.#addPlayer(created, user, now);
    return this.summary(created);
  }

  quickMatch(user, now = Date.now()) {
    if (!user?.id) throw new Error("Authenticated user is required");
    const room = [...this.rooms.values()].find((candidate) =>
      !candidate.privateRoom && candidate.players.size < this.maxPlayers
    );
    if (room) return this.#join(room, user, now);
    if (this.users.has(user.id)) this.leave(user.id);
    const created = {
      id: randomUUID(), code: null, privateRoom: false, worldId: null, createdAt: now, players: new Map()
    };
    this.rooms.set(created.id, created);
    this.#addPlayer(created, user, now);
    return this.summary(created);
  }

  #uniqueCode() {
    for (let attempt = 0; attempt < 12; attempt++) {
      const code = this.codeFactory();
      if (![...this.rooms.values()].some((room) => room.code === code)) return code;
    }
    throw new Error("Could not allocate a unique room code");
  }

  #addPlayer(room, user, now) {
    const player = {
      id: user.id,
      name: cleanName(user.name),
      connected: true,
      disconnectedAt: null,
      input: { throttle: false, brake: false, steer: 0, boost: false },
      state: { x: 0, z: 0, yaw: 0, speed: 0, bike: "race-sport-bike" },
      lastInputAt: now
    };
    room.players.set(user.id, player);
    this.users.set(user.id, room.id);
    return player;
  }

  #join(room, user, now) {
    const existing = room.players.get(user.id);
    if (existing) {
      existing.connected = true;
      existing.disconnectedAt = null;
      existing.name = cleanName(user.name || existing.name);
      return this.summary(room);
    }
    if (this.users.has(user.id)) this.leave(user.id);
    if (room.players.size >= this.maxPlayers) throw new Error("Room is full");
    this.#addPlayer(room, user, now);
    return this.summary(room);
  }

  setInput(userId, input, now = Date.now()) {
    const roomId = this.users.get(userId);
    const player = this.rooms.get(roomId)?.players.get(userId);
    if (!player || !player.connected) return false;
    player.input = {
      throttle: input?.throttle === true,
      brake: input?.brake === true,
      boost: input?.boost === true,
      steer: clamp(Number(input?.steer) || 0, -1, 1),
      gear: clamp(Math.floor(Number(input?.gear) || 1), 1, 6),
      rpmRatio: clamp(Number(input?.rpmRatio) || 0.14, 0, 1),
      brakeLevel: clamp(Math.floor(Number(input?.brakeLevel) || 1), 1, 10)
    };
    if (BIKE_MODELS.has(input?.bike)) player.state.bike = input.bike;
    player.lastInputAt = now;
    return true;
  }

  step(dt = 0.05) {
    const step = clamp(Number(dt) || 0, 0, 0.05);
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (!player.connected) continue;
        const input = player.input;
        const state = player.state;
        const performance = BIKE_PERFORMANCE[state.bike] || BIKE_PERFORMANCE["race-sport-bike"];
        const gearAcceleration = GEAR_ACCELERATION[input.gear - 1] || GEAR_ACCELERATION[0];
        const acceleration = performance.acceleration * gearAcceleration * engineTorqueMultiplier(input.rpmRatio) * (input.boost ? 1.65 : 1);
        state.speed = stepBikeSpeed({
          speed: state.speed, throttle: input.throttle, brake: input.brake,
          acceleration, brakePower: 38 + (input.brakeLevel - 1) * 7,
          traction: 1, speedLimit: performance.maxSpeed, reverseLimit: 10,
          idleDrag: 1.5, engineBrake: 0.28 + gearAcceleration * 0.25,
          aeroDrag: 0.00035, dt: step
        });
        const steerAuthority = clamp(Math.abs(state.speed) / 12, 0.12, 1);
        state.yaw += input.steer * 1.68 * steerAuthority * step * (state.speed >= -0.5 ? 1 : -1);
        state.x = clamp(state.x - Math.sin(state.yaw) * state.speed * step, -2400, 2400);
        state.z = clamp(state.z - Math.cos(state.yaw) * state.speed * step, -2400, 2400);
      }
    }
  }

  setSpawn(userId, spawn) {
    const roomId = this.users.get(userId);
    const player = this.rooms.get(roomId)?.players.get(userId);
    if (!player || !player.connected) return false;
    const x = Number(spawn?.x), z = Number(spawn?.z), yaw = Number(spawn?.yaw);
    if (![x, z, yaw].every(Number.isFinite)) return false;
    player.state.x = clamp(x, -2400, 2400);
    player.state.z = clamp(z, -2400, 2400);
    player.state.yaw = clamp(yaw, -Math.PI * 8, Math.PI * 8);
    return true;
  }

  disconnect(userId, now = Date.now()) {
    const room = this.rooms.get(this.users.get(userId));
    const player = room?.players.get(userId);
    if (!player) return false;
    player.connected = false;
    player.disconnectedAt = now;
    player.input = { throttle: false, brake: false, steer: 0, boost: false };
    return true;
  }

  reconnect(userId, now = Date.now()) {
    const room = this.rooms.get(this.users.get(userId));
    const player = room?.players.get(userId);
    if (!player || player.connected || now - player.disconnectedAt > this.reconnectGraceMs) return null;
    player.connected = true;
    player.disconnectedAt = null;
    return this.summary(room);
  }

  leave(userId) {
    const roomId = this.users.get(userId);
    const room = this.rooms.get(roomId);
    if (!room) { this.users.delete(userId); return false; }
    room.players.delete(userId);
    this.users.delete(userId);
    if (room.players.size === 0) this.rooms.delete(room.id);
    return true;
  }

  removeExpired(now = Date.now()) {
    for (const room of [...this.rooms.values()]) {
      for (const player of [...room.players.values()]) {
        if (!player.connected && now - player.disconnectedAt > this.reconnectGraceMs) this.leave(player.id);
      }
    }
  }

  roomForUser(userId) {
    return this.rooms.get(this.users.get(userId)) || null;
  }

  summary(room) {
    return {
      roomId: room.id,
      code: room.code,
      privateRoom: room.privateRoom,
      worldId: room.worldId || null,
      maxPlayers: this.maxPlayers,
      players: [...room.players.values()].map((player) => ({
        id: player.id, name: player.name, connected: player.connected
      }))
    };
  }

  snapshot(room) {
    return {
      roomId: room.id,
      serverTime: Date.now(),
      players: [...room.players.values()].map((player) => ({
        id: player.id, name: player.name, connected: player.connected,
        x: player.state.x, z: player.state.z, yaw: player.state.yaw,
        speed: player.state.speed, bike: player.state.bike
      }))
    };
  }

  get roomCount() { return this.rooms.size; }
  get playerCount() { return this.users.size; }
}
