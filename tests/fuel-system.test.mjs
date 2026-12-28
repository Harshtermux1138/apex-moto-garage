import test from "node:test";
import assert from "node:assert/strict";
import { consumeFuel, refuel, FUEL_TANK_LITRES } from "../game/fuel-system.mjs";

test("fuel consumption increases with speed and engine load", () => {
  const idle = consumeFuel({ fuelPercent: 100, speed: 0, throttle: false, rpm: 0.15, dt: 0.05 });
  const fast = consumeFuel({ fuelPercent: 100, speed: 30, throttle: true, rpm: 0.9, dt: 0.05 });
  assert.ok(fast.consumedLitres > idle.consumedLitres);
  assert.ok(fast.fuelPercent < 100);
});

test("fuel never becomes negative and stops burning when empty", () => {
  const nearlyEmpty = consumeFuel({ fuelPercent: 0.00001, speed: 60, throttle: true, rpm: 1, dt: 0.05 });
  assert.ok(nearlyEmpty.fuelPercent >= 0);
  const empty = consumeFuel({ fuelPercent: 0, speed: 30, throttle: true, dt: 0.05 });
  assert.equal(empty.fuelPercent, 0);
  assert.equal(empty.consumedLitres, 0);
});

test("refuel is limited by available cash and tank capacity", () => {
  const result = refuel({ fuelPercent: 50, cash: 45 });
  assert.equal(result.litres, 2.5);
  assert.equal(result.cost, 45);
  assert.equal(result.fuelPercent, 50 + 2.5 / FUEL_TANK_LITRES * 100);
  assert.equal(result.remainingCash, 0);
});

test("full refill charges only for missing fuel and cannot overfill", () => {
  const result = refuel({ fuelPercent: 90, cash: 1000 });
  assert.equal(result.fuelPercent, 100);
  assert.equal(result.litres, 1.5);
  assert.equal(result.full, true);
});

test("invalid values are handled safely", () => {
  const result = refuel({ fuelPercent: NaN, cash: Infinity });
  assert.ok(Number.isFinite(result.fuelPercent));
  assert.ok(Number.isFinite(result.cost));
});
