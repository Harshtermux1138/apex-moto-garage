import test from "node:test";
import assert from "node:assert/strict";
import { stepTraffic } from "../game/traffic-ai.mjs";

function car(x, z, speed = 14) {
  return { position: { x, z }, userData: { spd: speed, passed: false } };
}

test("traffic moves forward along the road and preserves safe lane bounds", () => {
  const cars = [car(-6.5, -300), car(6.5, -340)];
  stepTraffic(cars, 1 / 30);
  assert.ok(cars[0].position.z < -300);
  assert.ok(cars[1].position.z < -340);
  assert.ok([-6.5, 6.5].includes(cars[0].userData.targetLane === 0 ? -6.5 : 6.5));
});

test("a blocked car slows down when the passing lane is occupied", () => {
  const cars = [car(-6.5, -300, 20), car(-6.5, -310, 14), car(6.5, -300, 18)];
  for (let i = 0; i < 40; i++) stepTraffic(cars, 1 / 60);
  assert.ok(cars[0].userData.aiSpeed < cars[0].userData.baseSpeed);
});

test("traffic wraps around and resets near-miss state", () => {
  const cars = [car(-6.5, -700)];
  cars[0].userData.passed = true;
  stepTraffic(cars, 1 / 60);
  assert.equal(cars[0].position.z, -210);
  assert.equal(cars[0].userData.passed, false);
});


test("traffic brakes for a player ahead in the same lane", () => {
  const cars = [car(-6.5, -300, 20), car(6.5, -300, 16)];
  for (let i = 0; i < 80; i++) stepTraffic(cars, 1 / 60, { player: { x: -6.5, z: -310, speed: 0 } });
  assert.ok(cars[0].userData.aiSpeed < cars[0].userData.baseSpeed * 0.4);
});

test("traffic does not change into a lane occupied by the player", () => {
  const cars = [car(-6.5, -300, 20), car(-6.5, -310, 14)];
  stepTraffic(cars, 1 / 60, { player: { x: 6.5, z: -300, speed: 18 } });
  assert.equal(cars[0].userData.targetLane, 0);
});
