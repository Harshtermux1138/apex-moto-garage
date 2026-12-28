import test from "node:test";
import assert from "node:assert/strict";
import { steerScale, leanRate, gearingScale, cleanHandling } from "../game/handling.mjs";

test("stock setup changes nothing", () => {
  assert.equal(steerScale(undefined, 60), 1);
  assert.equal(leanRate(undefined), 7);
  assert.deepEqual(gearingScale(undefined), { speed: 1, accel: 1 });
});

test("bad saved values are clamped", () => {
  assert.deepEqual(cleanHandling({ lean: 999, tap: -5, stability: "x" }), { lean: 100, tap: 0, stability: 50 });
  assert.equal(gearingScale(99).speed, 1.08);
});
