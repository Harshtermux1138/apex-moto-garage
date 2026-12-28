import test from "node:test";
import assert from "node:assert/strict";
import { stepBikeSpeed } from "../game/bike-physics.mjs";

test("throttle accelerates without exceeding the selected gear cap", () => {
  const speed = stepBikeSpeed({ speed: 19.9, throttle: true, acceleration: 30, speedLimit: 20, dt: 0.05 });
  assert.ok(speed <= 20);
  assert.ok(speed > 19.9);
});

test("wet or snowy grip reduces drive acceleration", () => {
  const dry = stepBikeSpeed({ throttle: true, acceleration: 20, traction: 1, speedLimit: 50, dt: 0.05 });
  const wet = stepBikeSpeed({ throttle: true, acceleration: 20, traction: 0.72, speedLimit: 50, dt: 0.05 });
  assert.ok(wet < dry);
});

test("braking reduces forward speed and preserves reverse cap", () => {
  const slowed = stepBikeSpeed({ speed: 20, brake: true, brakePower: 38, dt: 0.05 });
  assert.ok(slowed < 20);
  const reverse = stepBikeSpeed({ speed: -9.9, brake: true, dt: 0.05 });
  assert.equal(reverse, -10);
});

test("coasting applies smooth exponential drag", () => {
  const next = stepBikeSpeed({ speed: 20, dt: 0.05, idleDrag: 1.5 });
  assert.ok(next < 20 && next > 0);
});

test("invalid frame time and non-finite input cannot create NaN", () => {
  const next = stepBikeSpeed({ speed: Number.NaN, acceleration: Infinity, dt: Infinity, throttle: true });
  assert.equal(Number.isFinite(next), true);
});
