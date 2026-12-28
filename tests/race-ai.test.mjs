import test from "node:test";
import assert from "node:assert/strict";
import { buildRacePath, sampleRacePath, createRacePaces } from "../game/race-ai.mjs";
test("race path measures all checkpoint segments", () => {
  const path = buildRacePath({x:0,z:0}, [{x:0,z:-10},{x:10,z:-10}]);
  assert.equal(path.totalDistance, 20); assert.equal(path.segments.length, 2);
});
test("race path samples positions and heading along each segment", () => {
  const path = buildRacePath({x:0,z:0}, [{x:0,z:-10},{x:10,z:-10}]);
  const a = sampleRacePath(path, 5), b = sampleRacePath(path, 15);
  assert.deepEqual({x:a.x,z:a.z},{x:0,z:-5}); assert.equal(a.yaw,0);
  assert.deepEqual({x:b.x,z:b.z},{x:5,z:-10}); assert.ok(Math.abs(b.yaw--Math.PI/2)<1e-12);
});
test("race path sampling clamps before start and after finish", () => {
  const path = buildRacePath({x:2,z:3},[{x:2,z:-7}]);
  assert.deepEqual(sampleRacePath(path,-100),{x:2,z:3,yaw:0});
  assert.deepEqual(sampleRacePath(path,100),{x:2,z:-7,yaw:0});
});
test("AI target times are ordered behind medal target times", () => {
  const paces=createRacePaces([11.5,14,19]);
  assert.deepEqual(paces,[14,16,20.5]); assert.ok(paces[0]<paces[1]&&paces[1]<paces[2]);
});
