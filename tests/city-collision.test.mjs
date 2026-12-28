import test from "node:test";
import assert from "node:assert/strict";
import { circleOverlapsAabb, isCityBuildingObstacle } from "../game/city-collision.mjs";

test("circle-versus-AABB helper detects contact and preserves clear space", () => {
  const building = { minX: 5, maxX: 15, minZ: -8, maxZ: 8 };
  assert.equal(circleOverlapsAabb(4.2, 0, 0.9, building), true);
  assert.equal(circleOverlapsAabb(3.9, 0, 0.9, building), false);
});

test("city collision candidates include thin facade meshes", () => {
  assert.equal(isCityBuildingObstacle({ x: 0.02, y: 12, z: 18 }), true);
  assert.equal(isCityBuildingObstacle({ x: 18, y: 12, z: 0.02 }), true);
  assert.equal(isCityBuildingObstacle({ x: 8, y: 30, z: 10 }), true);
});

test("ground, roads and low props are excluded from wall candidates", () => {
  assert.equal(isCityBuildingObstacle({ x: 80, y: 0.1, z: 80 }), false);
  assert.equal(isCityBuildingObstacle({ x: 8, y: 30, z: 10 }, true), false);
  assert.equal(isCityBuildingObstacle({ x: 2, y: 1.2, z: 4 }), false);
});

test("collision resolver uses actual mesh raycasts instead of solid mesh AABBs", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../world.js", import.meta.url), "utf8");
  assert.match(source, /raycaster\.intersectObjects\(meshes, false\)/);
  assert.match(source, /Broad phase only: index the real mesh/);
  assert.doesNotMatch(source, /obstacles\.some\(\(obstacle\) => circleOverlapsAabb/);
});


test("authored city traffic vehicles are not treated as solid building walls", () => {
  const vehicleSize = { x: 2.2, y: 1.8, z: 4.6 };
  assert.equal(isCityBuildingObstacle(vehicleSize, false, true), false);
  assert.equal(isCityBuildingObstacle(vehicleSize, false, false), true);
});


test("road contact keeps a wider vertical continuity window for ramps and bridge joins", async () => {
  const source = await (await import("node:fs/promises")).readFile(new URL("../world.js", import.meta.url), "utf8");
  assert.match(source, /return Math\.abs\(nearest\.point\.y - currentY\) <= 9\.0 \? nearest\.point\.y : null/);
  assert.match(source, /Roadway\|RoadSurface\|DriveLane\|Drivable/);
});
