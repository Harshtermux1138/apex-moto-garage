import test from "node:test";
import assert from "node:assert/strict";
import { stepBrakeSystem } from "../game/braking.mjs";
import { stepBikeSpeed } from "../game/bike-physics.mjs";

test("front brake receives greater pressure than rear brake", () => {
  const result = stepBrakeSystem({ brakeInput: 1, grip: 1, brakePower: 38 });
  assert.ok(result.frontPressure > result.rearPressure);
  assert.ok(result.frontPressure > 0 && result.rearPressure > 0);
});

test("ABS limits requested deceleration on low-grip surfaces", () => {
  const dry = stepBrakeSystem({ brakeInput: 1, grip: 1, brakePower: 38 });
  const wet = stepBrakeSystem({ brakeInput: 1, grip: 0.55, brakePower: 38 });
  const snow = stepBrakeSystem({ brakeInput: 1, grip: 0.3, brakePower: 38 });
  assert.equal(dry.absActive, true);
  assert.equal(wet.absActive, true);
  assert.equal(snow.absActive, true);
  assert.ok(wet.availableDeceleration < dry.availableDeceleration);
  assert.ok(snow.brakePower < wet.brakePower);
});

test("brake controller releases pressure when brake input is zero", () => {
  const result = stepBrakeSystem({ brakeInput: 0, grip: 1, brakePower: 38 });
  assert.equal(result.brakePower, 0);
  assert.equal(result.frontPressure, 0);
  assert.equal(result.rearPressure, 0);
  assert.equal(result.absActive, false);
});

test("brake controller sanitizes invalid values and bounds pressure", () => {
  const result = stepBrakeSystem({ brakeInput: Infinity, grip: NaN, brakePower: NaN, frontBias: 5 });
  assert.equal(result.frontPressure, 0);
  assert.equal(result.rearPressure, 0);
  assert.ok(Number.isFinite(result.brakePower));
});

test("brake input overrides simultaneous throttle input", () => {
  const result = stepBikeSpeed({ speed: 20, throttle: true, brake: true, acceleration: 25, brakePower: 10, traction: 1, dt: 0.1 });
  assert.equal(result, 19.5);
});


test("ABS can be disabled without changing brake pressure distribution", () => {
  const assisted = stepBrakeSystem({ brakeInput: 1, grip: 0.5, brakePower: 38, absEnabled: true });
  const unassisted = stepBrakeSystem({ brakeInput: 1, grip: 0.5, brakePower: 38, absEnabled: false });
  assert.equal(assisted.absActive, true);
  assert.equal(unassisted.absActive, false);
  assert.ok(unassisted.brakePower > assisted.brakePower);
});
