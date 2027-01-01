import test from "node:test";
import assert from "node:assert/strict";
import { panFor } from "../game/effects.mjs";

test("a vehicle on the rider's right is heard on the right", () => {
  // Facing +Z, the rider's right hand points to -X.
  assert.ok(panFor(-5, 0, 0) > 0.9);
  assert.ok(panFor(5, 0, 0) < -0.9);
});
