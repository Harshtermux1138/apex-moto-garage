import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const read = (path) => readFileSync(join(process.cwd(), path), "utf8");
const assets = read("game/city-asset-dressing.mjs");
const world = read("world.js");
const city = read("game/procedural-city.mjs");
const html = read("index.html");

test("Ring Interchange loads authored GLB architecture and vegetation", () => {
  assert.match(world, /loadDetailedCityAssets\(/);
  assert.match(assets, /new THREE\.InstancedMesh/);
  assert.match(assets, /07_Glass_Office_Skyscraper\.glb/);
  assert.match(assets, /08_Modern_City_Building_A\.glb/);
  assert.match(assets, /09_Modern_City_Building_B\.glb/);
  assert.match(assets, /10_Skyscraper_Stepped_Tower\.glb/);
  assert.match(assets, /rebuild-tree-restored\.glb/);
  assert.match(assets, /canopy-spruce-mature-near\.glb/);
});

test("every referenced city-kit GLB exists in the deployed repository", () => {
  const paths = [
    "glbs/northport-kit/07_Glass_Office_Skyscraper.glb",
    "glbs/northport-kit/08_Modern_City_Building_A.glb",
    "glbs/northport-kit/09_Modern_City_Building_B.glb",
    "glbs/northport-kit/09_Skyscraper_Glass_Highrise.glb",
    "glbs/northport-kit/10_Skyscraper_Stepped_Tower.glb",
    "glbs/northport-kit/11_MidRise_City_Block.glb",
    "glbs/northport-kit/10_Traffic_Light_Intersection.glb",
    "glbs/northport-kit/11_Highway_Double_Streetlight.glb",
    "glbs/rebuild-tree-restored.glb",
    "glbs/canopy-spruce-mature-near.glb"
  ];
  for (const path of paths) assert.equal(existsSync(join(process.cwd(), path)), true, path);
});

test("real assets replace placeholder towers and spherical tree meshes after load", () => {
  for (const name of [
    "Procedural_Instanced_Buildings",
    "Procedural_Instanced_Landmark_Towers",
    "Procedural_Tree_Crowns",
    "Procedural_Tree_Crown_Clusters"
  ]) assert.ok(assets.includes(name), name);
  assert.match(assets, /removeNamed\(root/);
});

test("road network gains crosswalks and manhole details without changing ride-state HUD", () => {
  assert.match(city, /Zebra crossings/);
  assert.match(city, /Manhole_Covers/);
  for (const id of ["cash", "fuelValue", "lvlVal", "assistHud", "tachCanvas", "menuBtn", "resetBtn", "camBtn", "left", "right", "wheelie"]) {
    assert.ok(html.includes('id="' + id + '"'), "preserved HUD/control: " + id);
  }
});

test("graphics quality exposes Balanced, High and Ultra while keeping ACES tone mapping", () => {
  assert.match(html, /balanced: "low", high: "high", ultra: "ultra"/);
  assert.match(html, /THREE\.ACESFilmicToneMapping/);
  assert.match(html, /Graphics Quality/);
});
