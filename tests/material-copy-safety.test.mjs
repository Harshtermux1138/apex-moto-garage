import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync("index.html", "utf8");

test("bike clearcoat conversion never copies arbitrary source material Vector2 fields", () => {
  assert.doesNotMatch(html, /new THREE\.MeshPhysicalMaterial\(\)\.copy\(ch\.material\)/);
  assert.match(html, /normalScale: source\.normalScale\?\.clone\?\.\(\) \|\| new THREE\.Vector2\(1, 1\)/);
  assert.match(html, /sourceMaterials\.map\(makePaintMaterial\)/);
  assert.match(html, /source\.roughnessMap \|\| null/);
  assert.match(html, /source\.metalnessMap \|\| null/);
});

test("boot recovery includes the JavaScript stack trace when available", () => {
  assert.match(html, /event\.error\?\.stack/);
});
