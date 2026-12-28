import test from "node:test";
import assert from "node:assert/strict";
import { createCrashBikeMotion, stepCrashBikeMotion } from "../game/crash-dynamics.mjs";

test("crash impulse scales with impact speed and chooses tumble side", () => {
  const low = createCrashBikeMotion(4, 1);
  const high = createCrashBikeMotion(28, -1);
  assert.ok(Math.abs(high.rollVelocity) > Math.abs(low.rollVelocity));
  assert.ok(high.rollVelocity < 0);
  assert.ok(high.yawVelocity < 0);
});

test("bike roll responds toward the impact-selected side", () => {
  const state = createCrashBikeMotion(20, 1);
  const result = stepCrashBikeMotion(state, { dt: 1 / 30, side: 1 });
  assert.ok(result.roll > 0);
  assert.ok(Math.abs(result.roll) <= 1.5);
});

test("crash angular motion remains finite and damped", () => {
  const state = createCrashBikeMotion(32, -1);
  let previousYaw = Math.abs(state.yawVelocity);
  for (let i = 0; i < 60; i++) {
    const result = stepCrashBikeMotion(state, { dt: 1 / 60, side: -1 });
    assert.ok(Number.isFinite(result.roll));
    assert.ok(Number.isFinite(result.pitch));
  }
  assert.ok(Math.abs(state.yawVelocity) < previousYaw);
});

test("invalid crash input cannot produce non-finite motion", () => {
  const state = createCrashBikeMotion(Infinity, 0);
  const result = stepCrashBikeMotion(state, { dt: Infinity, side: 0 });
  assert.ok(Number.isFinite(result.roll));
  assert.ok(Number.isFinite(result.yawVelocity));
});
