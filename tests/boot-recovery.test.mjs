import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");
const css = readFileSync("style.css", "utf8");
const dressing = readFileSync("game/city-asset-dressing.mjs", "utf8");
const realism = readFileSync("game/realism.js", "utf8");

test("startup exposes visible error, retry and safe-mode recovery before the module boots", () => {
  const overlay = html.indexOf('id="apex-boot-error"');
  const classic = html.indexOf('<script>', overlay);
  const module = html.indexOf('<script type="module">');
  assert.ok(overlay >= 0 && classic > overlay && module > classic);
  assert.match(html, /apex-boot-retry/);
  assert.match(html, /apex-boot-safe/);
  assert.match(html, /event\.filename/);
  assert.match(html, /unhandledrejection/);
  assert.match(html, /15 seconds/);
});

test("WebGL context loss is reported and restoration reloads cleanly", () => {
  assert.match(html, /webglcontextlost/);
  assert.match(html, /webglcontextrestored/);
  assert.match(html, /apexShowBootError/);
});

test("animation-loop exceptions are surfaced instead of silently killing rendering", () => {
  assert.match(html, /function tick\(now\) \{\s*try \{/);
  assert.match(html, /Animation loop failed/);
  assert.match(html, /apexBootFrameReady/);
});

test("optional GLB assets have bounded requests and safe-mode procedural fallback", () => {
  assert.match(dressing, /function loadWithTimeout/);
  assert.match(dressing, /timeoutMs = 5500/);
  assert.match(dressing, /request\?\.abort/);
  assert.match(dressing, /Promise\.allSettled/);
  assert.match(dressing, /Apex Safe Mode/);
});

test("mobile renderer remains capped and starts at safe low quality", () => {
  assert.match(realism, /low: \{ scale: 1, maxDpr: 1\.3, shadows: false \}/);
  assert.match(realism, /const baseline = isMobile\s*\?\s*"low"/);
});


test("first-person cockpit keeps the bike visible, shows independent hands and live bike instruments", () => {
  assert.ok(html.includes("riderGroup.visible = false;"));
  assert.ok(html.includes("firstPersonHands.visible = true;"));
  assert.ok(html.includes("bikeDashboard.visible = true;"));
  assert.ok(html.includes("const cockpitBack = 0.64;"));
  assert.ok(html.includes("bikeRoot.position.y + 1.34"));
  assert.ok(html.includes("cockpitPitch = THREE.MathUtils.clamp(lookPitch - 0.27"));
  assert.ok(html.includes("new THREE.CanvasTexture(bikeDashCanvas)"));
  assert.ok(html.includes("function drawBikeDashboard(rpmRatio, kmh)"));
  assert.ok(html.includes("drawBikeDashboard(smoothedRpm, kmh)"));
  assert.ok(html.includes("firstPersonHands.visible = false;"));
  assert.ok(html.includes("bikeDashboard.visible = false;"));
  assert.ok(html.includes("62 / camSet.fpZoom"));
  assert.ok(css.includes("body.close-cam #tachWrap { display: none !important; }"));
});;;
