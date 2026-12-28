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


test("open-world riders share a persistent public shard", () => {
  const manager = new RoomManager({ maxPlayers: 2 });
  const first = manager.joinWorld(user("world-one"));
  const second = manager.joinWorld(user("world-two"));
  assert.equal(first.roomId, second.roomId);
  assert.equal(first.world, true);
  assert.equal(second.worldId, "global");
  manager.leave("world-one");
  assert.equal(manager.rooms.has(first.roomId), true);
  const third = manager.joinWorld(user("world-three"));
  assert.equal(third.roomId, first.roomId);
});

test("open world allocates another shard when a public shard is full", () => {
  const manager = new RoomManager({ maxPlayers: 2 });
  const first = manager.joinWorld(user("one"));
  manager.joinWorld(user("two"));
  const next = manager.joinWorld(user("three"));
  assert.notEqual(next.roomId, first.roomId);
  assert.equal(next.world, true);
  assert.equal(next.shard, 2);
});

test("players can switch between open world and private rooms cleanly", () => {
  const manager = new RoomManager();
  const world = manager.joinWorld(user("switcher"));
  const privateRoom = manager.createRoom(user("switcher"));
  assert.equal(privateRoom.privateRoom, true);
  assert.notEqual(privateRoom.roomId, world.roomId);
  assert.equal(manager.roomForUser("switcher").world, false);
});
