import test from "node:test";
import assert from "node:assert/strict";
import { findRoadsideSpot } from "../game/roadside.mjs";

// A street runs along x < 8, with pavement from 8 to 12.
const street = (x) => ({ name: x < 8 ? "Asphalt" : x < 12 ? "Walk" : "Lawn", y: 0.15 });

test("furniture stands on the pavement beside the road", () => {
  const spot = findRoadsideSpot(0, 0, street);
  assert.ok(spot.x >= 8 && spot.x < 12);
  assert.equal(spot.y, 0.15);
  assert.equal(Math.sin(spot.yaw), -1);
});

test("nothing is placed on roads or away from them", () => {
  assert.equal(findRoadsideSpot(0, 0, () => ({ name: "Asphalt", y: 0 })), null);
  assert.equal(findRoadsideSpot(5, 0, street), null);
});
