import test from "node:test";
import assert from "node:assert/strict";
import { circleOverlapsAabb, isCityBuildingObstacle, sweptCircleAabbFirstHit } from "../game/city-collision.mjs";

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

test("city collision uses swept footprint bounds instead of per-frame triangle raycasts", async () => {
  const fs = await import("node:fs/promises");
  const source = await fs.readFile(new URL("../world.js", import.meta.url), "utf8");
  assert.match(source, /sweptCircleAabbFirstHit\(previousX, previousZ, dx, dz, radius, obstacle\)/);
  assert.match(source, /minCellX = Math\.floor\(sweepMinX \/ cityObstacleCellSize\)/);
  assert.doesNotMatch(source, /Math\.ceil\(distance \/ 0\.45\)/);
  assert.match(source, /sweptCircleAabbFirstHit\(previousX, previousZ, dx, dz, radius, obstacle\)/);
  assert.match(source, /raycaster\.intersectObjects\(meshes, false\)/);
  assert.match(source, /if \(!meshes\.length\) return \{ x, z, collided: false \}/);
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


test("swept circle AABB catches thin walls between frames without path sampling", () => {
  const wall = { minX: 5, maxX: 5.2, minZ: -2, maxZ: 2 };
  const hit = sweptCircleAabbFirstHit(0, 0, 10, 0, 0.5, wall);
  assert.ok(hit !== null);
  assert.ok(hit > 0.4 && hit < 0.5);
  assert.equal(sweptCircleAabbFirstHit(0, 4, 10, 0, 0.5, wall), null);
});
