import test from "node:test";
import assert from "node:assert/strict";
import { guestUserFromToken } from "../server/guest-auth.mjs";

const tokenA = "A".repeat(43);
const tokenB = "B".repeat(43);

test("guest identity is stable for the same device token", () => {
  const first = guestUserFromToken(tokenA);
  const again = guestUserFromToken(tokenA);
  assert.deepEqual(again, first);
  assert.match(first.id, /^[a-f0-9]{64}$/);
});

test("different guest tokens produce different player identities", () => {
  assert.notEqual(guestUserFromToken(tokenA).id, guestUserFromToken(tokenB).id);
});

test("guest display names are sanitized and bounded", () => {
  const player = guestUserFromToken(tokenA, "<script>Rider!!</script>");
  assert.equal(player.name, "scriptRiderscript");
  assert.ok(player.name.length <= 18);
});

test("invalid or missing guest tokens are rejected", () => {
  assert.throws(() => guestUserFromToken(""), /Invalid guest session/);
  assert.throws(() => guestUserFromToken("x".repeat(42)), /Invalid guest session/);
  assert.throws(() => guestUserFromToken(null), /Invalid guest session/);
});
