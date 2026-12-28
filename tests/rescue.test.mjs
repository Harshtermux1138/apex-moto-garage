import test from "node:test";
import assert from "node:assert/strict";
import { createRescue } from "../game/rescue.mjs";

const at = (over) => ({ x: 0, z: 0, y: 10, yaw: 0, speed: 8, roadY: 10, ...over });

test("a bike that leaves the road is sent back to it", () => {
  const rescue = createRescue();
  assert.equal(rescue.update(0.6, at()), false);
  assert.equal(rescue.update(1, at({ roadY: null, y: 4 })), false);
  assert.equal(rescue.update(1, at({ roadY: null, y: 4 })), true);
  assert.equal(rescue.take().y, 10);
});

test("repeated wall hits trigger a rescue", () => {
  const rescue = createRescue();
  rescue.update(0.6, at());
  rescue.hit(); rescue.hit(); rescue.hit();
  assert.equal(rescue.update(0.1, at()), true);
});
