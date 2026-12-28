import test from "node:test";
import assert from "node:assert/strict";
import { engineTorqueMultiplier } from "../game/drivetrain.mjs";

test("engine torque rises from idle toward the midrange", () => {
  assert.ok(engineTorqueMultiplier(0.35) > engineTorqueMultiplier(0.05));
  assert.ok(engineTorqueMultiplier(0.55) > engineTorqueMultiplier(0.35));
});

test("engine torque falls near the rev limiter", () => {
  assert.ok(engineTorqueMultiplier(1) < engineTorqueMultiplier(0.55));
});

test("torque curve is finite and bounded for invalid or out-of-range RPM", () => {
  assert.equal(engineTorqueMultiplier(-1), engineTorqueMultiplier(0));
  assert.equal(engineTorqueMultiplier(2), engineTorqueMultiplier(1));
  assert.ok(Number.isFinite(engineTorqueMultiplier(NaN)));
});
