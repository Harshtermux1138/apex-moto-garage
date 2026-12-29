import test from "node:test";
import assert from "node:assert/strict";
import { calculateLeanAngle, limitCorneringYawRate } from "../game/motorcycle-dynamics.mjs";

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

test("hard braking consumes lateral tyre grip and reduces safe cornering rate", () => {
  const free = limitCorneringYawRate({ speed: 25, yawRate: 2, grip: 1, maxLean: 0.82 });
  const braking = limitCorneringYawRate({ speed: 25, yawRate: 2, grip: 1, maxLean: 0.82, longitudinalAcceleration: 7 });
  assert.ok(Math.abs(braking) < Math.abs(free));
});

test("combined tyre grip never exceeds the friction-circle budget", () => {
  const nearLimit = limitCorneringYawRate({ speed: 20, yawRate: 2, grip: 1, longitudinalAcceleration: 9.7 });
  const fullBrake = limitCorneringYawRate({ speed: 20, yawRate: 2, grip: 1, longitudinalAcceleration: 20 });
  assert.ok(Math.abs(nearLimit) < 0.1);
  assert.equal(fullBrake, 0);
});

test("the game leaves steering available at full throttle", async () => {
  const { readFile } = await import("node:fs/promises");
  const html = await readFile(new URL("../index.html", import.meta.url), "utf8");
  assert.ok(html.includes("longitudinalAcceleration: Math.min(longitudinalAcceleration, 4.9 * tyreGrip)"));
});
