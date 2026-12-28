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
  assert.deepEqual(message.input, { throttle: true, brake: false, boost: true, steer: 1, bike: "race-sport-bike" });
  client.sendInput({ bike: "grand-touring-bike" });
  assert.equal(JSON.parse(sent).input.bike, "grand-touring-bike");
  client.sendInput({ bike: "../../index.html" });
  assert.equal(JSON.parse(sent).input.bike, "race-sport-bike");
});
