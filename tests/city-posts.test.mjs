import test from "node:test";
import assert from "node:assert/strict";
import { sweptPostHit } from "../game/city-collision.mjs";

const post = { x: 0, z: -5 };
test("a post stops a move that runs into it", () => {
  assert.equal(sweptPostHit(0, 0, 0, -10, 0.5, post), 0.45);
});
test("a post ignores moves that pass by or lead away", () => {
  assert.equal(sweptPostHit(2, 0, 0, -10, 0.5, post), null);
  assert.equal(sweptPostHit(0, -4.8, 0, 3, 0.5, post), null);
});
