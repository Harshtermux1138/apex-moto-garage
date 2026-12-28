import test from "node:test";
import assert from "node:assert/strict";
import { getTyreGrip, TYRE_COMPOUNDS } from "../game/tyres.mjs";

test("sport tyres provide more dry grip than street tyres", () => {
  assert.ok(getTyreGrip({ compound: "sport", weather: "clear" }) > getTyreGrip({ compound: "street", weather: "clear" }));
});

test("rain tyres outperform sport tyres on wet roads", () => {
  assert.ok(getTyreGrip({ compound: "rain", weather: "rain" }) > getTyreGrip({ compound: "sport", weather: "rain" }));
});

test("winter tyres provide the best snow grip", () => {
  const snow = Object.keys(TYRE_COMPOUNDS).map((compound) => getTyreGrip({ compound, weather: "snow" }));
  assert.equal(getTyreGrip({ compound: "winter", weather: "snow" }), Math.max(...snow));
});

test("unknown compounds and weather fall back safely", () => {
  assert.equal(getTyreGrip({ compound: "unknown", weather: "unknown" }), getTyreGrip({ compound: "street", weather: "clear" }));
});
