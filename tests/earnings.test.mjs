import test from "node:test";
import assert from "node:assert/strict";
import { rideEarnings } from "../game/earnings.mjs";

test("faster and longer rides pay more", () => {
  assert.ok(rideEarnings(40, 1, 0).cash > 2 * rideEarnings(20, 1, 0).cash);
  assert.equal(rideEarnings(40, 1, 180).cash, 2 * rideEarnings(40, 1, 0).cash);
  assert.ok(rideEarnings(40, 1, 999).cash <= 240);
});

test("a level takes minutes of fast riding", () => {
  assert.ok(500 / rideEarnings(40, 1, 0).xp > 180);
});
