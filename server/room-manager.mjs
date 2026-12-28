import { randomBytes, randomUUID } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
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
  constructor({ maxPlayers = 8, reconnectGraceMs = 20000, codeFactory = makeCode } = {}) {
    this.maxPlayers = clamp(maxPlayers, 2, 8);
    this.reconnectGraceMs = reconnectGraceMs;
    this.codeFactory = codeFactory;
    this.rooms = new Map();
    this.users = new Map();
    this.worldShards = new Map();
  }

  createRoom(user, { privateRoom = true, now = Date.now() } = {}) {
    if (!user?.id) throw new Error("Authenticated user is required");
    if (this.users.has(user.id)) this.leave(user.id);
    const room = {
      id: randomUUID(), code: privateRoom ? this.#uniqueCode() : null,
      privateRoom, world: false, createdAt: now, players: new Map()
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
    const safeWorldId = String(worldId || "global").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 24) || "global";
    let shards = this.worldShards.get(safeWorldId);
    if (!shards) { shards = []; this.worldShards.set(safeWorldId, shards); }
    const currentRoomId = this.users.get(user.id);
    const currentRoom = this.rooms.get(currentRoomId);
    if (currentRoom?.world && currentRoom.worldId === safeWorldId) {
      return this.summary(currentRoom);
    }
    if (currentRoomId) this.leave(user.id);
    let room = shards.map((id) => this.rooms.get(id)).find((candidate) =>
      candidate && candidate.players.size < this.maxPlayers
    );
    if (!room) {
      room = {
        id: randomUUID(), code: null, privateRoom: false, world: true,
        worldId: safeWorldId, shard: shards.length + 1, createdAt: now, players: new Map()
      };
      this.rooms.set(room.id, room);
      shards.push(room.id);
    }
    this.#addPlayer(room, user, now);
    return this.summary(room);
  }

  quickMatch(user, now = Date.now()) {
    if (!user?.id) throw new Error("Authenticated user is required");
    const room = [...this.rooms.values()].find((candidate) =>
      !candidate.privateRoom && !candidate.world && candidate.players.size < this.maxPlayers
    );
    if (room) return this.#join(room, user, now);
    if (this.users.has(user.id)) this.leave(user.id);
    const created = {
      id: randomUUID(), code: null, privateRoom: false, world: false, createdAt: now, players: new Map()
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
      id: user.id, name: cleanName(user.name), connected: true, disconnectedAt: null,
      input: { throttle: false, brake: false, steer: 0, boost: false },
      state: { x: 0, z: 0, yaw: 0, speed: 0, bike: "race-sport-bike" }, lastInputAt: now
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
    const player = this.rooms.get(this.users.get(userId))?.players.get(userId);
    if (!player || !player.connected) return false;
    player.input = {
      throttle: input?.throttle === true, brake: input?.brake === true,
      boost: input?.boost === true, steer: clamp(Number(input?.steer) || 0, -1, 1)
    };
    player.lastInputAt = now;
    return true;
  }

  step(dt = 0.05) {
    const step = clamp(Number(dt) || 0, 0, 0.05);
    for (const room of this.rooms.values()) {
      for (const player of room.players.values()) {
        if (!player.connected) continue;
        const input = player.input, state = player.state;
        const acceleration = input.throttle ? (input.boost ? 26 : 18) : 0;
        const braking = input.brake ? 34 : 0;
        const drag = input.throttle || input.brake ? 0 : 1.7;
        state.speed = clamp(state.speed + (acceleration - braking - drag * state.speed) * step, 0, 62);
        const steerAuthority = clamp(state.speed / 12, 0.12, 1);
        state.yaw += input.steer * 1.25 * steerAuthority * step;
        state.x = clamp(state.x - Math.sin(state.yaw) * state.speed * step, -2400, 2400);
        state.z = clamp(state.z - Math.cos(state.yaw) * state.speed * step, -2400, 2400);
      }
    }
  }

  setSpawn(userId, spawn) {
    const player = this.rooms.get(this.users.get(userId))?.players.get(userId);
    if (!player || !player.connected) return false;
    const x = Number(spawn?.x), z = Number(spawn?.z), yaw = Number(spawn?.yaw);
    if (![x, z, yaw].every(Number.isFinite)) return false;
    player.state.x = clamp(x, -2400, 2400);
    player.state.z = clamp(z, -2400, 2400);
    player.state.yaw = clamp(yaw, -Math.PI * 8, Math.PI * 8);
    return true;
  }

  disconnect(userId, now = Date.now()) {
    const player = this.rooms.get(this.users.get(userId))?.players.get(userId);
    if (!player) return false;
    player.connected = false; player.disconnectedAt = now;
    player.input = { throttle: false, brake: false, steer: 0, boost: false };
    return true;
  }

  reconnect(userId, now = Date.now()) {
    const room = this.rooms.get(this.users.get(userId));
    const player = room?.players.get(userId);
    if (!player || player.connected || now - player.disconnectedAt > this.reconnectGraceMs) return null;
    player.connected = true; player.disconnectedAt = null;
    return this.summary(room);
  }

  leave(userId) {
    const roomId = this.users.get(userId), room = this.rooms.get(roomId);
    if (!room) { this.users.delete(userId); return false; }
    room.players.delete(userId);
    this.users.delete(userId);
    if (room.players.size === 0 && !room.world) this.rooms.delete(room.id);
    return true;
  }

  removeExpired(now = Date.now()) {
    for (const room of [...this.rooms.values()]) {
      for (const player of [...room.players.values()]) {
        if (!player.connected && now - player.disconnectedAt > this.reconnectGraceMs) this.leave(player.id);
      }
    }
  }

  roomForUser(userId) { return this.rooms.get(this.users.get(userId)) || null; }

  summary(room) {
    return {
      roomId: room.id, code: room.code, privateRoom: room.privateRoom,
      world: room.world === true, worldId: room.worldId || null, shard: room.shard || null,
      maxPlayers: this.maxPlayers,
      players: [...room.players.values()].map((player) => ({
        id: player.id, name: player.name, connected: player.connected
      }))
    };
  }

  snapshot(room) {
    return {
      roomId: room.id, world: room.world === true, worldId: room.worldId || null,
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
