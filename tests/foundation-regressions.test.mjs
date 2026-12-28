import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("joystick remains visible in joystick mode and hidden only for gyro mode", async () => {
  const css = await read("../style.css");
  assert.match(css, /body\\.steer-joystick #joyWrap\\{display:flex\\}/);
  assert.match(css, /body\\.steer-gyro \\.arrow-row,body\\.steer-gyro #joyWrap\\{display:none\\}/);
});

test("weather never calls Color.set on a texture background", async () => {
  const weather = await read("../game/weather.js");
  assert.match(weather, /scene\\.background\\?\\.isColor\\) scene\\.background\\.setHex/);
});

test("district ground and local bounds are registered for terrain-aware collision", async () => {
  const world = await read("../world.js");
  assert.match(world, /district === "town"[\\s\\S]*?BackSide_0/i);
  assert.match(world, /loadedDistrictBounds\\.set\\(district, districtBounds\\)/);
  assert.match(world, /function isCustomMapLoaded\\(x, z\\)/);
});

test("world precipitation uses elapsed frame time", async () => {
  const world = await read("../world.js");
  assert.match(world, /update\\(pos, frameDt = 1 \\/ 60\\)/);
  assert.match(world, /\\(winter \\? 4\\.2 : 57\\) \\* dt/);
});

test("recovery endpoint accepts authenticated rotation and parses Bearer token", async () => {
  const endpoint = await read("../supabase/functions/rider-account/index.ts");
  assert.match(endpoint, /\\["create", "link", "rotate"\\]\\.includes\\(body\\?\\.action\\)/);
  assert.match(endpoint, /replace\\(\\/\\^Bearer\\\\s\\+\\/i, ""\\)/);
});

test("suspension travel is applied to the corresponding bike wheels", async () => {
  const html = await read("../index.html");
  assert.match(html, /wp\\.obj\\.position\\.y = wp\\.baseY \\+ travel/);
  assert.match(html, /world\\.update\\(bikeRoot\\.position, dt\\)/);
});
