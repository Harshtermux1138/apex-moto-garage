import test from "node:test";
import assert from "node:assert/strict";
import { createRescue } from "../game/rescue.mjs";

const at = (over = {}) => ({ x: 0, z: 0, y: 10, yaw: 0, speed: 8, roadY: 10, ...over });

test("a bike that leaves the road is sent back to a validated road checkpoint", () => {
  const rescue = createRescue();
  rescue.update(0.7, at({ x: 0, z: 0 }));
  rescue.update(0.7, at({ x: 8, z: 0 }));
  assert.equal(rescue.update(1.2, at({ x: 50, z: 0, roadY: null, y: 5 })), true);
  assert.deepEqual(rescue.take({ x: 7, z: 0 }), { x: 8, z: 0, y: 10, yaw: 0 });
});

test("nearest checkpoint wins instead of the oldest checkpoint", () => {
  const rescue = createRescue();
  rescue.update(0.7, at({ x: -20, z: 0 }));
  rescue.update(0.7, at({ x: 20, z: 0 }));
  assert.equal(rescue.take({ x: 18, z: 0 }).x, 20);
});

test("respawn selection respects road elevation at stacked interchanges", () => {
  const rescue = createRescue();
  rescue.update(0.7, at({ x: 0, y: 0, roadY: 0 }));
  rescue.update(0.7, at({ x: 5, y: 12, roadY: 12 }));
  assert.equal(rescue.take({ x: 4, y: 0, z: 0 }).y, 0);
});

test("a fallback safe spawn is available even before a checkpoint is recorded", () => {
  const rescue = createRescue();
  assert.equal(rescue.setFallback({ x: 4, y: 2, z: 9, yaw: 1.2 }), true);
  assert.deepEqual(rescue.take({ x: 900, z: 900 }), { x: 4, y: 2, z: 9, yaw: 1.2 });
});

test("repeated wall hits trigger a rescue", () => {
  const rescue = createRescue();
  rescue.update(0.7, at());
  rescue.hit(); rescue.hit(); rescue.hit();
  assert.equal(rescue.update(0.1, at()), true);
});

test("reset never returns the bike to a pavement", () => {
  const rescue = createRescue();
  rescue.update(1, { x: 0, z: 0, y: 0, yaw: 0, speed: 8, roadY: 0, street: true });
  rescue.update(1, { x: 20, z: 0, y: 0, yaw: 1, speed: 8, roadY: 0, street: false });
  assert.equal(rescue.take({ x: 20, z: 0, y: 0 }).x, 0);
});
