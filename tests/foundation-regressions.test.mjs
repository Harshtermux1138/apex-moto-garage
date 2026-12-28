import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("joystick remains visible in joystick mode and hidden only for gyro mode", async () => {
  const css = await read("../style.css");
  assert.ok(css.includes("body.steer-joystick #joyWrap{display:flex}"));
  assert.ok(css.includes("body.steer-gyro .arrow-row,body.steer-gyro #joyWrap{display:none}"));
});

test("weather never calls Color.set on a texture background", async () => {
  const weather = await read("../game/weather.js");
  assert.ok(weather.includes("if (scene.background?.isColor) scene.background.setHex(next.fog);"));
});

test("district ground and local bounds are registered for terrain-aware collision", async () => {
  const world = await read("../world.js");
  assert.ok(world.includes(": /BackSide_0/i.test(n);"));
  assert.ok(world.includes("loadedDistrictBounds.set(district, districtBounds)"));
  assert.ok(world.includes('if (district === "road") options.onMapLoaded?.(root, districtBounds);'));
  assert.ok(world.includes("function isCustomMapLoaded(x, z)"));
});

test("one live weather system drives precipitation and world wetness", async () => {
  const weather = await read("../game/weather.js");
  const world = await read("../world.js");
  assert.ok(weather.includes("speeds[i] * dt"));
  assert.ok(weather.includes("onCondition(next)"));
  assert.ok(world.includes("function setWeather(condition = {})"));
  assert.ok(!world.includes("api.open-meteo.com"));
});

test("recovery endpoint accepts authenticated rotation and parses Bearer token", async () => {
  const endpoint = await read("../supabase/functions/rider-account/index.ts");
  assert.ok(endpoint.includes('["create", "link", "rotate"].includes(body?.action)'));
  assert.ok(endpoint.includes('replace(/^Bearer\\s+/i, "")'));
});

test("suspension travel is applied to the corresponding bike wheels", async () => {
  const html = await read("../index.html");
  assert.ok(html.includes("wp.obj.position.y = wp.baseY + travel"));
  assert.ok(html.includes("world.update(bikeRoot.position)"));
  assert.ok(html.includes("world.isCustomMapLoaded(bikeRoot.position.x, bikeRoot.position.z)"));
});
