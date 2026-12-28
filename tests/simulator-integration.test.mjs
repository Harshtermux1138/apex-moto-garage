import test from "node:test";
import assert from "node:assert/strict";
import { stepBikeSpeed } from "../game/bike-physics.mjs";
import { stepBrakeSystem } from "../game/braking.mjs";
import { stepTyreDynamics } from "../game/tyre-dynamics.mjs";
import { stepWheelAngularVelocity } from "../game/wheel-dynamics.mjs";
import { stepEngineRpm } from "../game/drivetrain.mjs";
import { stepSuspension } from "../game/suspension.mjs";
import { limitCorneringYawRate } from "../game/motorcycle-dynamics.mjs";

test("integrated ride remains finite through acceleration, cornering and braking", () => {
  const dt = 1 / 60;
  const suspension = {};
  let speed = 0;
  let rpm = 0.14;
  let rearOmega = 0;
  let lean = 0;
  for (let frame = 0; frame < 300; frame++) {
    rpm = stepEngineRpm(rpm, { speed, throttle: true, gearLoad: Math.min(1, speed / 36), clutchEngagement: 1, dt });
    const tyres = stepTyreDynamics({ driveAcceleration: 8.5, grip: 1, lateralAcceleration: Math.abs(lean) * 7, tractionControl: true });
    speed = stepBikeSpeed({ speed, throttle: true, acceleration: tyres.driveAcceleration, speedLimit: 36, traction: 1, dt });
    rearOmega = stepWheelAngularVelocity(rearOmega, { roadSpeed: speed, driveAcceleration: tyres.driveAcceleration, grip: 1, dt }).omega;
    const requestedYaw = speed > 1 ? 0.55 : 0;
    const yawRate = limitCorneringYawRate({ speed, yawRate: requestedYaw, grip: 1, maxLean: 0.82 });
    lean += (Math.atan(speed * yawRate / 9.81) - lean) * 0.08;
    stepSuspension(suspension, { dt, speed, longitudinalAcceleration: 2.5, bump: Math.sin(frame * 0.2) * 0.02 });
    assert.ok(Number.isFinite(speed) && Number.isFinite(rpm) && Number.isFinite(rearOmega) && Number.isFinite(lean));
  }
  assert.ok(speed > 10);
  const beforeBrake = speed;
  for (let frame = 0; frame < 240; frame++) {
    const brakes = stepBrakeSystem({ brakeInput: 1, grip: 1, brakePower: 38, absEnabled: true });
    speed = stepBikeSpeed({ speed, brake: true, brakePower: brakes.brakePower, traction: 1, dt });
    assert.ok(Number.isFinite(speed));
  }
  assert.ok(speed < beforeBrake);
  assert.ok(speed >= 0);
});

test("integrated low-grip braking and traction control stay within finite bounds", () => {
  const dt = 1 / 60;
  let speed = 18;
  for (let frame = 0; frame < 180; frame++) {
    const tyres = stepTyreDynamics({ driveAcceleration: 15, grip: 0.45, lateralAcceleration: 3, tractionControl: true });
    const brakes = stepBrakeSystem({ brakeInput: frame > 90 ? 0.7 : 0, grip: 0.45, brakePower: 38 });
    speed = stepBikeSpeed({
      speed,
      throttle: frame <= 90,
      brake: frame > 90,
      acceleration: tyres.driveAcceleration,
      brakePower: brakes.brakePower,
      traction: 0.45,
      speedLimit: 36,
      dt
    });
    assert.ok(Number.isFinite(speed));
    assert.ok(speed >= 0);
    assert.ok(tyres.driveAcceleration <= tyres.longitudinalCapacity + 1e-9);
  }
});
