import test from "node:test";
import assert from "node:assert/strict";
import { stepTyreDynamics } from "../game/tyre-dynamics.mjs";

test("traction control limits drive force to available tyre grip", () => {
  const result = stepTyreDynamics({ driveAcceleration: 20, grip: 1, lateralAcceleration: 0, tractionControl: true });
  assert.ok(result.driveAcceleration <= 9.81 + 1e-9);
  assert.equal(result.intervention, true);
  assert.ok(result.slipRatio > 0);
});

test("cornering load leaves less grip for acceleration", () => {
  const straight = stepTyreDynamics({ driveAcceleration: 8, grip: 1, lateralAcceleration: 0 });
  const turning = stepTyreDynamics({ driveAcceleration: 8, grip: 1, lateralAcceleration: 7 });
  assert.ok(turning.longitudinalCapacity < straight.longitudinalCapacity);
  assert.ok(turning.driveAcceleration < straight.driveAcceleration);
});

test("traction control disabled preserves requested drive force", () => {
  const result = stepTyreDynamics({ driveAcceleration: 20, grip: 0.4, lateralAcceleration: 0, tractionControl: false });
  assert.equal(result.driveAcceleration, 20);
  assert.equal(result.tractionScale, 1);
});

test("tyre dynamics sanitize invalid inputs and keep values finite", () => {
  const result = stepTyreDynamics({ driveAcceleration: Infinity, grip: NaN, lateralAcceleration: NaN });
  assert.ok(Number.isFinite(result.driveAcceleration));
  assert.ok(Number.isFinite(result.slipRatio));
  assert.ok(result.slipRatio >= 0 && result.slipRatio <= 1);
});
