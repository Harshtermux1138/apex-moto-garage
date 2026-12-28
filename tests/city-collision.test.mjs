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


test("city collision proxy ignores cars and narrow street props", async () => {
  const { isCityBuildingObstacle } = await import("../game/city-collision.mjs");
  assert.equal(isCityBuildingObstacle({ x: 2, y: 1.8, z: 4 }), false);
  assert.equal(isCityBuildingObstacle({ x: 0.3, y: 12, z: 0.3 }), false);
  assert.equal(isCityBuildingObstacle({ x: 8, y: 30, z: 10 }), true);
  assert.equal(isCityBuildingObstacle({ x: 8, y: 30, z: 10 }, true), false);
});

test("reduced motorcycle collision radius leaves tighter street clearance", () => {
  const wall = { minX: 5, maxX: 15, minZ: -8, maxZ: 8 };
  assert.equal(circleOverlapsAabb(4.45, 0, 0.48, wall), true);
  assert.equal(circleOverlapsAabb(4.49, 0, 0.48, wall), false);
});
