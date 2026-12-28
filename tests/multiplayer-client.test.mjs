import test from "node:test";
import assert from "node:assert/strict";
import { MultiplayerClient } from "../game/multiplayer-client.mjs";

test("multiplayer adapter requires a configured server and authenticated token", async () => {
  const missingUrl = new MultiplayerClient({ url: "", getAccessToken: async () => "token" });
  await assert.rejects(missingUrl.connect(), /URL is not configured/);
  const missingToken = new MultiplayerClient({ url: "wss://example.test", getAccessToken: async () => null });
  await assert.rejects(missingToken.connect(), /Sign in/);
});

test("multiplayer input payload is clamped and sanitized", () => {
  const client = new MultiplayerClient({ url: "wss://example.test" });
  client.authenticated = true;
  let sent = "";
  client.socket = { readyState: 1, send: (value) => { sent = value; } };
  assert.equal(client.sendInput({ throttle: true, brake: 1, boost: true, steer: 7 }), true);
  const message = JSON.parse(sent);
  assert.deepEqual(message.input, { throttle: true, brake: false, boost: true, steer: 1 });
});
