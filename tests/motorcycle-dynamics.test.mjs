import test from "node:test";
import assert from "node:assert/strict";
import { calculateLeanAngle } from "../game/motorcycle-dynamics.mjs";

test("straight-line riding produces no cornering lean", () => {
  assert.equal(calculateLeanAngle({ speed: 30, yawRate: 0 }), 0);
});

test("lean direction follows lateral acceleration", () => {
  const left = calculateLeanAngle({ speed: 20, yawRate: -0.2 });
  const right = calculateLeanAngle({ speed: 20, yawRate: 0.2 });
  assert.ok(left < 0);
  assert.ok(right > 0);
  assert.ok(Math.abs(left + right) < 1e-12);
});

test("lean increases with cornering load and remains bounded", () => {
  const gentle = calculateLeanAngle({ speed: 12, yawRate: 0.1 });
  const fast = calculateLeanAngle({ speed: 30, yawRate: 0.2 });
  const extreme = calculateLeanAngle({ speed: 200, yawRate: 10 });
  assert.ok(fast > gentle);
  assert.ok(extreme <= 0.82);
});

test("invalid inputs remain finite", () => {
  assert.equal(calculateLeanAngle({ speed: NaN, yawRate: Infinity }), 0);
});
