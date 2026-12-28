import test from "node:test";
import assert from "node:assert/strict";
import { RoomManager } from "../server/room-manager.mjs";

const user = (id, name = "Rider") => ({ id, name });

test("private rooms generate codes and allow joining by code", () => {
  const manager = new RoomManager({ codeFactory: () => "ABCD23" });
  const created = manager.createRoom(user("host", "Host"));
  assert.equal(created.code, "ABCD23");
  const joined = manager.joinRoom(created.code.toLowerCase(), user("guest", "Guest"));
  assert.equal(joined.players.length, 2);
  assert.equal(joined.privateRoom, true);
});

test("quick match reuses open public rooms but never private rooms", () => {
  const manager = new RoomManager();
  const first = manager.quickMatch(user("one"));
  const second = manager.quickMatch(user("two"));
  assert.equal(first.roomId, second.roomId);
  assert.equal(second.privateRoom, false);
});

test("quick match never places riders into a shared open-world shard", () => {
  const manager = new RoomManager({ maxPlayers: 4 });
  const world = manager.joinWorld(user("world-rider"), { worldId: "global" });
  const match = manager.quickMatch(user("match-rider"));
  assert.notEqual(match.roomId, world.roomId);
  assert.equal(match.worldId, null);
  assert.equal(manager.roomForUser("world-rider").worldId, "global");
  assert.equal(manager.roomForUser("match-rider").worldId, null);
});

test("server simulates player motion from bounded input, not client position", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  manager.setInput("one", { throttle: true, steer: 99 });
  manager.step(0.05);
  const room = manager.roomForUser("one");
  const player = room.players.get("one");
  assert.ok(player.state.speed > 0);
  assert.ok(player.state.speed <= 62);
  assert.ok(player.state.yaw <= 1.25 * 0.05);
  assert.ok(player.state.x !== 999);
});

test("server accepts only known bike models and publishes the selected model", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  manager.setInput("one", { bike: "grand-touring-bike" });
  assert.equal(manager.roomForUser("one").players.get("one").state.bike, "grand-touring-bike");
  manager.setInput("one", { bike: "../../index.html" });
  assert.equal(manager.roomForUser("one").players.get("one").state.bike, "grand-touring-bike");
  assert.equal(manager.snapshot(manager.roomForUser("one")).players[0].bike, "grand-touring-bike");
});

test("disconnect stops input and reconnect restores the same seat", () => {
  const manager = new RoomManager({ reconnectGraceMs: 10000 });
  const room = manager.createRoom(user("one"));
  manager.setInput("one", { throttle: true }, 100);
  manager.disconnect("one", 200);
  manager.step(0.05);
  assert.equal(manager.roomForUser("one").players.get("one").state.speed, 0);
  const restored = manager.reconnect("one", 500);
  assert.equal(restored.roomId, room.roomId);
  assert.equal(restored.players[0].connected, true);
});

test("expired disconnected players are removed and empty rooms close", () => {
  const manager = new RoomManager({ reconnectGraceMs: 100 });
  const room = manager.createRoom(user("one"), { now: 0 });
  manager.disconnect("one", 10);
  manager.removeExpired(111);
  assert.equal(manager.roomCount, 0);
  assert.equal(manager.playerCount, 0);
  assert.equal(manager.rooms.has(room.roomId), false);
});

test("invalid room code and full rooms are rejected", () => {
  const manager = new RoomManager({ maxPlayers: 2 });
  const room = manager.createRoom(user("one"));
  manager.joinRoom(room.code, user("two"));
  assert.throws(() => manager.joinRoom(room.code, user("three")), /full/);
  assert.throws(() => manager.joinRoom("NOPE99", user("four")), /not found/);
});

test("trying to join a full room does not remove the rider from their current room", () => {
  const manager = new RoomManager({ maxPlayers: 2 });
  const current = manager.createRoom(user("rider-one"));
  const full = manager.createRoom(user("rider-two"));
  manager.joinRoom(full.code, user("rider-three"));
  assert.throws(() => manager.joinRoom(full.code, user("rider-one")), /full/);
  assert.equal(manager.roomForUser("rider-one").id, current.roomId);
  assert.equal(manager.roomForUser("rider-one").players.has("rider-one"), true);
});


test("spawn sync positions riders in the shared world with bounded coordinates", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  assert.equal(manager.setSpawn("one", { x: 120, z: -340, yaw: 1.2 }), true);
  const player = manager.roomForUser("one").players.get("one");
  assert.equal(player.state.x, 120);
  assert.equal(player.state.z, -340);
  assert.equal(player.state.yaw, 1.2);
  assert.equal(manager.setSpawn("one", { x: Infinity, z: 0, yaw: 0 }), false);
  manager.setSpawn("one", { x: 9000, z: -9000, yaw: 99 });
  assert.equal(player.state.x, 2400);
  assert.equal(player.state.z, -2400);
  assert.ok(player.state.yaw <= Math.PI * 8);
});

test("shared-world joins place riders together and shard when full", () => {
  const manager = new RoomManager({ maxPlayers: 2 });
  const first = manager.joinWorld(user("one"), { worldId: "global" });
  const second = manager.joinWorld(user("two"), { worldId: "global" });
  assert.equal(first.roomId, second.roomId);
  assert.equal(second.worldId, "global");
  assert.equal(second.players.length, 2);
  const third = manager.joinWorld(user("three"), { worldId: "global" });
  assert.notEqual(third.roomId, first.roomId);
  assert.equal(third.players.length, 1);
});

test("shared-world joins move a rider out of a private room", () => {
  const manager = new RoomManager();
  const privateRoom = manager.createRoom(user("one"));
  const shared = manager.joinWorld(user("one"), { worldId: "global" });
  assert.notEqual(shared.roomId, privateRoom.roomId);
  assert.equal(shared.privateRoom, false);
  assert.equal(manager.roomForUser("one").worldId, "global");
});


test("shared world supports up to twenty riders before creating another shard", () => {
  const manager = new RoomManager({ maxPlayers: 20 });
  let joined;
  for (let i = 0; i < 20; i++) joined = manager.joinWorld(user(`rider-${i}`), { worldId: "global" });
  assert.equal(joined.maxPlayers, 20);
  assert.equal(joined.players.length, 20);
  const next = manager.joinWorld(user("rider-20"), { worldId: "global" });
  assert.notEqual(next.roomId, joined.roomId);
  assert.equal(next.players.length, 1);
});

test("server uses shared bike physics with bounded rider tuning", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  manager.setInput("one", { throttle: true, acceleration: 999, speedLimit: 999, steer: 1, turnRate: 999 });
  manager.step(0.05);
  const state = manager.roomForUser("one").players.get("one").state;
  assert.ok(state.speed > 0 && state.speed <= 80);
  assert.ok(state.yaw > 0 && state.yaw <= 0.31);
});

test("stale multiplayer input safely releases the throttle", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"), { now: 1000 });
  manager.setInput("one", { throttle: true }, 1000);
  manager.step(0.05, 1401);
  assert.equal(manager.roomForUser("one").players.get("one").state.speed, 0);
});

test("server braking opposes movement and cannot reverse the motorcycle", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  const player = manager.roomForUser("one").players.get("one");
  player.state.speed = 4;
  manager.setInput("one", { brake: true });
  manager.step(0.05);
  assert.ok(player.state.speed >= 0 && player.state.speed < 4);
});


test("server publishes bounded vertical offset and pitch for remote riders", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  manager.setInput("one", { yOffset: 3.5, pitch: 0.42 });
  let rider = manager.snapshot(manager.roomForUser("one")).players[0];
  assert.equal(rider.yOffset, 3.5);
  assert.equal(rider.pitch, 0.42);
  manager.setInput("one", { yOffset: 90, pitch: -9 });
  rider = manager.snapshot(manager.roomForUser("one")).players[0];
  assert.equal(rider.yOffset, 8);
  assert.equal(rider.pitch, -1.1);
});

test("server accepts only nearby collision corrections and brakes authoritatively", () => {
  const manager = new RoomManager();
  manager.createRoom(user("one"));
  const player = manager.roomForUser("one").players.get("one");
  player.state.x = 10; player.state.z = 20; player.state.speed = 22;
  manager.setInput("one", { throttle: true, steer: 1 });
  assert.equal(manager.resolveCollision("one", { x: 11.5, z: 19 }), true);
  assert.equal(player.state.x, 11.5);
  assert.equal(player.state.z, 19);
  assert.equal(player.state.speed, 0);
  assert.equal(player.input.throttle, false);
  assert.equal(manager.resolveCollision("one", { x: 500, z: 500 }), false);
  assert.equal(manager.resolveCollision("one", { x: Infinity, z: 0 }), false);
});
