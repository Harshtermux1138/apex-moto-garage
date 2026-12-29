import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const world = readFileSync("world.js", "utf8");
const html = readFileSync("index.html", "utf8");

test("The main city starts loading while the lobby is still open", () => {
  const eager = world.indexOf('if (districts.length && (selectedMapId === "procedural-mega-city" || selectedMapId === "los-angeles"))');
  const loader = world.indexOf("queueMicrotask(() => loadDistrict(districts[0]))", eager);
  const returned = world.indexOf("  return {", eager);
  assert.ok(eager >= 0 && loader > eager && returned > loader, "selected city must be queued before createApexWorld returns");
  assert.ok(world.includes("queueMicrotask(() => loadDistrict(districts[0]))"), "load callback must run after the caller assigns the world object");
});

test("city status banner is event-driven and does not start with a false permanent loading state", () => {
  assert.match(html, /el\.style\.display = "none";/);
  assert.match(html, /LOADING DOWNTOWN LOS ANGELES/);
  assert.match(html, /const label = id === "los-angeles" \? "DOWNTOWN LOS ANGELES"/);
  assert.match(html, /mapHud\.style\.display = "none";/);
});

test("nearby update trigger remains available for retry and district recovery", () => {
  assert.match(world, /distance < 1050 && \(district\.state === "idle" \|\| district\.state === "error" \|\| district\.state === "failed"\)/);
});
