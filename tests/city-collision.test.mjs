import test from "node:test";
import assert from "node:assert/strict";
import { circleOverlapsAabb } from "../game/city-collision.mjs";

test("city collision detects a bike radius touching a building wall", () => {
  const building = { minX: 5, maxX: 15, minZ: -8, maxZ: 8 };
  assert.equal(circleOverlapsAabb(4.2, 0, 0.9, building), true);
  assert.equal(circleOverlapsAabb(3.9, 0, 0.9, building), false);
});

test("city collision detects corner contact but allows clear street space", () => {
  const building = { minX: 5, maxX: 15, minZ: 5, maxZ: 15 };
  assert.equal(circleOverlapsAabb(4.5, 4.5, 0.8, building), true);
  assert.equal(circleOverlapsAabb(3, 3, 0.8, building), false);
});
