import test from "node:test";
import assert from "node:assert/strict";
import { stepFuel, litresNeeded } from "../game/fuel-system.mjs";

test("fuel consumption rises with speed and throttle load", () => {
  const idle = stepFuel(18, { dt: 0.05, speed: 30, throttle: false, rpmRatio: 0.2 });
  const hardRide = stepFuel(18, { dt: 0.05, speed: 30, throttle: true, rpmRatio: 0.9 });
  assert.ok(hardRide < idle);
});

test("fuel never drops below empty or above tank capacity", () => {
  assert.equal(stepFuel(0.0001, { dt: 0.05, speed: 60, throttle: true, rpmRatio: 1 }), 0);
  assert.equal(stepFuel(30, { dt: 0, capacity: 18 }), 18);
});

test("refuelling calculates the exact missing litres", () => {
  assert.equal(litresNeeded(12.5, 18), 5.5);
  assert.equal(litresNeeded(18, 18), 0);
});
