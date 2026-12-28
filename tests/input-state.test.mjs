import test from "node:test";
import assert from "node:assert/strict";
import { createInputState } from "../game/input-state.mjs";

test("two touch pointers can hold the same control independently", () => {
  const controls = createInputState(["gas", "brake"]);
  controls.pressPointer(1, "gas");
  controls.pressPointer(2, "gas");
  controls.releasePointer(1);
  assert.equal(controls.values.gas, true);
  controls.releasePointer(2);
  assert.equal(controls.values.gas, false);
});

test("keyboard and touch releases do not cancel each other", () => {
  const controls = createInputState(["gas"]);
  controls.setKey("gas", true);
  controls.pressPointer(7, "gas");
  controls.setKey("gas", false);
  assert.equal(controls.values.gas, true);
  controls.releasePointer(7);
  assert.equal(controls.values.gas, false);
});

test("releaseAll clears keyboard and all active pointers", () => {
  const controls = createInputState(["gas", "left"]);
  controls.setKey("gas", true);
  controls.pressPointer(1, "left");
  controls.releaseAll();
  assert.deepEqual(controls.values, { gas: false, left: false });
});

test("unknown controls are ignored safely", () => {
  const controls = createInputState(["gas"]);
  controls.setKey("nitro", true);
  controls.pressPointer(1, "nitro");
  assert.equal(controls.values.gas, false);
});
