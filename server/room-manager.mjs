import { randomBytes, randomUUID } from "node:crypto";
import { stepBikeSpeed } from "./bike-physics.mjs";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const BIKE_MODELS = new Set(["race-sport-bike", "street-motorcycle", "grand-touring-bike", "cafe-racer", "classic-cafe-racer"]);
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
      !candidate.privateRoom && !candidate.worldId && candidate.players.size < this.maxPlayers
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
      input: { throttle: false, brake: false, steer: 0, boost: false, acceleration: 18, brakePower: 38, traction: 1, speedLimit: 62, idleDrag: 1.5, engineBrake: 0.35, aeroDrag: 0.00035, turnRate: 1.25 },
      state: { x: 0, z: 0, yOffset: 0, yaw: 0, pitch: 0, speed: 0, bike: "race-sport-bike" },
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
    if (room.players.size >= this.maxPlayers) throw new Error("Room is full");
    if (this.users.has(user.id)) this.leave(user.id);
    this.#addPlayer(room, user, now);
    return this.summary(room);
  }

  setInput(userId, input, now = Date.now()) {
    const roomId = this.users.get(userId);
    const player = this.rooms.get(roomId)?.players.get(userId);
    if (!player || !player.connected) return false;
    const number = (value, fallback, min, max) => clamp(Number.isFinite(Number(value)) ? Number(value) : fallback, min, max);
    player.input = {
      throttle: input?.throttle === true,
      brake: input?.brake === true,
      boost: input?.boost === true,
      steer: number(input?.steer, 0, -1, 1),
      acceleration: number(input?.acceleration, 18, 0, 80),
      brakePower: number(input?.brakePower, 38, 0, 100),
      traction: number(input?.traction, 1, 0.35, 1.2),
      speedLimit: number(input?.speedLimit, 62, 1, 80),
      idleDrag: number(input?.idleDrag, 1.5, 0, 8),
      engineBrake: number(input?.engineBrake, 0.35, 0, 2),
      aeroDrag: number(input?.aeroDrag, 0.00035, 0, 0.01),
      turnRate: number(input?.turnRate, 1.25, 0, 6),
      yOffset: number(input?.yOffset, 0, -0.5, 8),
      pitch: number(input?.pitch, 0, -1.1, 1.1)
    };
    player.state.yOffset = player.input.yOffset;
    player.state.pitch = player.input.pitch;
    if (BIKE_MODELS.has(input?.bike)) player.state.bike = input.bike;
    player.lastInputAt = now;
    return true;
  }

  step(dt = 0.05, now = Date.now()) {
    const step = clamp(Number(dt) || 0, 0, 0.05);
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (!player.connected) continue;
        const stale = now - player.lastInputAt > 300;
        const input = stale
          ? { ...player.input, throttle: false, brake: false, boost: false, steer: 0 }
          : player.input;
        const state = player.state;
        state.speed = stepBikeSpeed({
          speed: state.speed,
          throttle: input.throttle,
          brake: input.brake,
          acceleration: input.acceleration,
          brakePower: input.brakePower,
          traction: input.traction,
          speedLimit: input.speedLimit,
          reverseLimit: 0,
          idleDrag: input.idleDrag,
          engineBrake: input.engineBrake,
          aeroDrag: input.aeroDrag,
          dt: step
        });
        state.yaw += input.steer * input.turnRate * step;
        state.x = clamp(state.x - Math.sin(state.yaw) * state.speed * step, -2400, 2400);
        state.z = clamp(state.z - Math.cos(state.yaw) * state.speed * step, -2400, 2400);
      }
    }
  }

  resolveCollision(userId, position) {
    const roomId = this.users.get(userId);
    const player = this.rooms.get(roomId)?.players.get(userId);
    if (!player || !player.connected) return false;
    const x = Number(position?.x), z = Number(position?.z);
    if (![x, z].every(Number.isFinite)) return false;
    // The map client reports its triangle-resolved contact point. The server
    // accepts only a small correction near its simulated position and owns
    // the corrected coordinates and braking state afterwards.
    if (Math.hypot(x - player.state.x, z - player.state.z) > 8) return false;
    player.state.x = clamp(x, -2400, 2400);
    player.state.z = clamp(z, -2400, 2400);
    player.state.speed = 0;
    player.input = { ...player.input, throttle: false, brake: false, boost: false, steer: 0 };
    return true;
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
    player.input = { ...player.input, throttle: false, brake: false, steer: 0, boost: false };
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
        speed: player.state.speed, yOffset: player.state.yOffset, pitch: player.state.pitch, bike: player.state.bike
      }))
    };
  }

  get roomCount() { return this.rooms.size; }
  get playerCount() { return this.users.size; }
}
