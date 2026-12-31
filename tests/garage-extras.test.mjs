import test from "node:test";
import assert from "node:assert/strict";
import { cleanLook, cleanPlate, dynoCurve } from "../game/look.mjs";

test("appearance falls back to stock and plates are cleaned", () => {
  assert.deepEqual(cleanLook({ flame: 123, glow: "x" }), { plate: "APEX 01", flame: 0x38bdf8, headlight: 0xfff1c2, glow: 0, jacket: 0xd0141f, helmet: 0xc1121f });
  assert.equal(cleanPlate("<b>abc-123456789"), "BABC1234");
});

test("dyno curve covers idle to redline", () => {
  const points = dynoCurve(() => 1, 10);
  assert.equal(points.length, 41);
  assert.equal(points.at(-1).power, 10);
});
