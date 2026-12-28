import test from "node:test";
import assert from "node:assert/strict";
import { stepSuspension } from "../game/suspension.mjs";

test("a road impact creates bounded spring travel", () => {
  const state = {};
  const result = stepSuspension(state, { dt: 1 / 60, bump: 0.7, speed: 30 });
  assert.ok(result.heave > 0);
  assert.ok(Math.abs(result.heave) <= 0.13);
  assert.ok(Math.abs(result.frontTravel) <= 0.16);
  assert.ok(Math.abs(result.rearTravel) <= 0.16);
});

test("braking compresses the front relative to acceleration", () => {
  const braking = {};
  const accelerating = {};
  for (let i = 0; i < 20; i++) {
    stepSuspension(braking, { dt: 1 / 60, brake: true, speed: 25 });
    stepSuspension(accelerating, { dt: 1 / 60, throttle: true, speed: 25 });
  }
  assert.ok(braking.pitch > accelerating.pitch);
});

test("suspension remains finite with invalid frame input", () => {
  const result = stepSuspension({}, { dt: Infinity, bump: NaN, speed: NaN });
  assert.ok(Number.isFinite(result.heave));
  assert.ok(Number.isFinite(result.pitch));
});

test("measured braking and acceleration transfer load in opposite directions", () => {
  const braking = {}, accelerating = {};
  for (let i = 0; i < 24; i++) {
    stepSuspension(braking, { dt: 1 / 60, longitudinalAcceleration: -8, speed: 24 });
    stepSuspension(accelerating, { dt: 1 / 60, longitudinalAcceleration: 5, speed: 24 });
  }
  assert.ok(braking.pitch > accelerating.pitch);
});

test("measured suspension load transfer is clamped under extreme acceleration", () => {
  const state = {};
  const result = stepSuspension(state, { dt: 0.05, longitudinalAcceleration: -200 });
  assert.ok(result.pitch <= 0.075);
  assert.ok(result.pitch >= -0.075);
  assert.ok(Number.isFinite(result.frontTravel));
});


test("front fork compresses and rear shock extends under braking load", () => {
  const braking = {};
  const accelerating = {};
  for (let i = 0; i < 30; i++) {
    stepSuspension(braking, { dt: 1 / 60, longitudinalAcceleration: -8, speed: 24 });
    stepSuspension(accelerating, { dt: 1 / 60, longitudinalAcceleration: 5, speed: 24 });
  }
  assert.ok(braking.frontTravel < accelerating.frontTravel);
  assert.ok(braking.rearTravel > accelerating.rearTravel);
});

test("front and rear suspension respond independently to separate bumps", () => {
  const state = {};
  const result = stepSuspension(state, { dt: 1 / 30, frontBump: 0.7, rearBump: 0, speed: 12 });
  assert.ok(result.frontTravel > result.rearTravel);
});


test("front and rear road-height impulses feed only their matching suspension axles", () => {
  const frontOnly = {}, rearOnly = {};
  const front = stepSuspension(frontOnly, { dt: 1 / 30, frontBump: 0.7, rearBump: 0, speed: 18 });
  const rear = stepSuspension(rearOnly, { dt: 1 / 30, frontBump: 0, rearBump: 0.7, speed: 18 });
  assert.ok(front.frontTravel > front.rearTravel);
  assert.ok(rear.rearTravel > rear.frontTravel);
});
