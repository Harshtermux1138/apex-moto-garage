import test from "node:test";
import assert from "node:assert/strict";
import { panFor } from "../game/effects.mjs";

test("a vehicle on the rider's right is heard on the right", () => {
  // Facing +Z, the rider's right hand points to -X.
  assert.ok(panFor(-5, 0, 0) > 0.9);
  assert.ok(panFor(5, 0, 0) < -0.9);
});

test("holding the brake on a stopped bike does not spin the wheels backwards", async () => {
  const { stepWheelAngularVelocity } = await import("../game/wheel-dynamics.mjs");
  let omega = 0;
  for (let i = 0; i < 60; i++) omega = stepWheelAngularVelocity(omega, { roadSpeed: 0, brakePressure: 1, dt: 1 / 60 }).omega;
  assert.equal(omega, 0);
});
