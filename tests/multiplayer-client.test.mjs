import test from "node:test";
import assert from "node:assert/strict";
import { MultiplayerClient } from "../game/multiplayer-client.mjs";

test("multiplayer adapter requires a configured server and a local guest identity", async () => {
  const missingUrl = new MultiplayerClient({ url: "", guestToken: "A".repeat(43) });
  await assert.rejects(missingUrl.connect(), /URL is not configured/);
  const missingGuest = new MultiplayerClient({ url: "wss://example.test" });
  await assert.rejects(missingGuest.connect(), /Guest identity is unavailable/);
});

test("multiplayer input payload is clamped and sanitized", () => {
  const client = new MultiplayerClient({ url: "wss://example.test" });
  client.authenticated = true;
  let sent = "";
  client.socket = { readyState: 1, send: (value) => { sent = value; } };
  assert.equal(client.sendInput({ throttle: true, brake: 1, boost: true, steer: 7 }), true);
  const message = JSON.parse(sent);
  assert.deepEqual(message.input, {
    throttle: true, brake: false, boost: true, steer: 1, bike: "race-sport-bike",
    acceleration: 18, brakePower: 38, traction: 1, speedLimit: 62,
    idleDrag: 1.5, engineBrake: 0.35, aeroDrag: 0.00035, turnRate: 1.25, yOffset: 0, pitch: 0
  });
  client.sendInput({ bike: "grand-touring-bike", acceleration: 120, brakePower: -1, traction: 2, speedLimit: 120, turnRate: 99 });
  const tuned = JSON.parse(sent).input;
  assert.equal(tuned.bike, "grand-touring-bike");
  assert.equal(tuned.acceleration, 80);
  assert.equal(tuned.brakePower, 0);
  assert.equal(tuned.traction, 1.2);
  assert.equal(tuned.speedLimit, 80);
  assert.equal(tuned.turnRate, 6);
  client.sendInput({ bike: "../../index.html" });
  assert.equal(JSON.parse(sent).input.bike, "race-sport-bike");
});


test("multiplayer client sends bounded jump telemetry and collision contacts", () => {
  const client = new MultiplayerClient({ url: "wss://example.test" });
  client.authenticated = true;
  let sent = "";
  client.socket = { readyState: 1, send: (value) => { sent = value; } };
  client.sendInput({ yOffset: 12, pitch: 0.45 });
  const input = JSON.parse(sent).input;
  assert.equal(input.yOffset, 8);
  assert.equal(input.pitch, 0.45);
  assert.equal(client.reportCollision({ x: 2, z: -4 }), true);
  assert.deepEqual(JSON.parse(sent), { type: "collision", position: { x: 2, z: -4 } });
});
