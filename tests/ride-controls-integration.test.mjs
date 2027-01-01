import test from "node:test";
import assert from "node:assert/strict";
import { createInputState } from "../game/input-state.mjs";
import { stepBikeSpeed } from "../game/bike-physics.mjs";
import { stepBrakeSystem } from "../game/braking.mjs";

const dt = 1 / 60;

function advance(speed, input, frames, acceleration = 24) {
  for (let frame = 0; frame < frames; frame++) {
    const braking = stepBrakeSystem({
      brakeInput: input.brake ? 1 : 0,
      grip: 1,
      brakePower: 38,
      absEnabled: true
    });
    speed = stepBikeSpeed({
      speed,
      throttle: input.gas,
      brake: input.brake,
      acceleration,
      brakePower: braking.brakePower,
      traction: 1,
      speedLimit: 55,
      dt
    });
  }
  return speed;
}

test("production input state drives throttle acceleration and release", () => {
  const controls = createInputState(["gas", "brake", "left", "right"]);
  controls.setKey("gas", true);
  const accelerating = advance(0, controls.values, 60);
  assert.ok(accelerating > 10, `expected throttle to accelerate, got ${accelerating}`);
  controls.setKey("gas", false);
  const released = advance(accelerating, controls.values, 60);
  assert.ok(released < accelerating, "releasing throttle should allow drag to reduce speed");
});

test("production input state drives braking and prevents reverse acceleration", () => {
  const controls = createInputState(["gas", "brake", "left", "right"]);
  const cruising = advance(24, controls.values, 1);
  controls.pressPointer(41, "brake");
  const stopped = advance(cruising, controls.values, 240);
  assert.ok(stopped < cruising, "held brake should reduce forward speed");
  assert.equal(stopped, 0, "sustained braking should stop the bike without pushing it backwards");
  controls.releasePointer(41);
  assert.equal(controls.values.brake, false, "pointer release should release the brake");
});

test("left and right production controls produce opposite steering inputs", () => {
  const controls = createInputState(["gas", "brake", "left", "right"]);
  const steer = () => Number(controls.values.left) - Number(controls.values.right);
  controls.setKey("a", true);
  assert.equal(steer(), 0, "unknown control names must not affect steering");
  controls.setKey("left", true);
  assert.equal(steer(), 1);
  controls.setKey("left", false);
  controls.pressPointer(42, "right");
  assert.equal(steer(), -1);
  controls.releasePointer(42);
  assert.equal(steer(), 0);
});
