import test from "node:test";
import assert from "node:assert/strict";
import { weatherAt } from "../game/weather-cycle.mjs";

test("the sky goes sunny, cloudy, rain, cloudy, then repeats", () => {
  assert.deepEqual([0, 130, 160, 230, 260].map(weatherAt), ["clear", "cloud", "rain", "cloud", "clear"]);
});
