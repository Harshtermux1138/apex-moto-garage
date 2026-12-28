import test from "node:test";
import assert from "node:assert/strict";
import { getRacePosition, getRivalTimes } from "../game/race-ai.mjs";

test("rival race times are derived from medal targets", () => {
  const times = getRivalTimes([10, 15, 20]);
  assert.ok(times.every((value, index) => Math.abs(value - [10.8, 15.6, 20.4][index]) < 1e-9));
});

test("race position improves as the player passes rivals", () => {
  const times = [11, 15, 20];
  assert.equal(getRacePosition(0.05, 2, times), 4);
  assert.equal(getRacePosition(0.7, 10, times), 2);
  assert.equal(getRacePosition(1, 9, times), 1);
});

test("race position is bounded for invalid progress and time", () => {
  assert.equal(getRacePosition(NaN, -1, [10, 20]), 1);
});
