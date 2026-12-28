import test from "node:test";
import assert from "node:assert/strict";
import { stepWheelAngularVelocity } from "../game/wheel-dynamics.mjs";

test("free rolling wheel converges toward road speed", () => {
  let omega = 0;
  for (let i = 0; i < 60; i++) omega = stepWheelAngularVelocity(omega, { roadSpeed: 20, grip: 1, dt: 1 / 60 }).omega;
  assert.ok(Math.abs(omega * 0.35 - 20) < 0.5);
});

test("rear drive torque creates positive wheel slip under acceleration", () => {
  const rolling = 20 / 0.35;
  const driven = stepWheelAngularVelocity(rolling, { roadSpeed: 20, driveAcceleration: 9, grip: 1, dt: 1 / 30 });
  assert.ok(driven.omega > rolling);
  assert.ok(driven.slipRatio > 0);
});

test("brake pressure reduces wheel angular speed", () => {
  const rolling = 20 / 0.35;
  const result = stepWheelAngularVelocity(rolling, { roadSpeed: 20, brakePressure: 1, grip: 1, dt: 1 / 30 });
  assert.ok(result.omega < rolling);
});

test("wheel angular response supports reverse travel and invalid input safely", () => {
  const reverse = stepWheelAngularVelocity(0, { roadSpeed: -8, dt: 0.05 });
  const invalid = stepWheelAngularVelocity(NaN, { roadSpeed: Infinity, dt: Infinity });
  assert.ok(reverse.omega < 0);
  assert.ok(Number.isFinite(invalid.omega));
});
