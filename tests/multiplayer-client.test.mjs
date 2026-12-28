import test from "node:test";
import assert from "node:assert/strict";
import { MultiplayerClient } from "../game/multiplayer-client.mjs";

const guestId = "7a12b3c4-1234-4abc-8def-1234567890ab";

test("multiplayer adapter requires a configured server and a valid guest ID, not a Supabase token", async () => {
  const missingUrl = new MultiplayerClient({ url: "", guestId });
  await assert.rejects(missingUrl.connect(), /URL is not configured/);
  const missingGuest = new MultiplayerClient({ url: "wss://example.test" });
  await assert.rejects(missingGuest.connect(), /Guest identity is invalid/);
  const invalidGuest = new MultiplayerClient({ url: "wss://example.test", guestId: "not-a-uuid" });
  await assert.rejects(invalidGuest.connect(), /Guest identity is invalid/);
});

test("multiplayer input payload is clamped and sanitized for a ready guest", () => {
  const client = new MultiplayerClient({ url: "wss://example.test", guestId });
  client.ready = true;
  let sent = "";
  client.socket = { readyState: 1, send: (value) => { sent = value; } };
  assert.equal(client.sendInput({ throttle: true, brake: 1, boost: true, steer: 7 }), true);
  const message = JSON.parse(sent);
  assert.deepEqual(message.input, { throttle: true, brake: false, boost: true, steer: 1 });
});
