import test from "node:test";
import assert from "node:assert/strict";
import { createTyreSmoke } from "../game/tyre-smoke.mjs";

test("smoke puffs appear, swell, fade out and are reused", () => {
  globalThis.document = { createElement: () => ({ getContext: () => ({ createRadialGradient: () => ({ addColorStop() {} }), fillRect() {} }) }) };
  class Sprite {
    constructor(material) {
      this.material = material; this.userData = {}; this.visible = true;
      this.position = { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } };
      this.scale = { x: 1, setScalar(v) { this.x = v; } };
    }
  }
  class SpriteMaterial { constructor(o) { Object.assign(this, o); } }
  class CanvasTexture {}
  const smoke = createTyreSmoke({ Sprite, SpriteMaterial, CanvasTexture }, { add() {} }, 2);
  smoke.emit(1, 0, 2, 0);
  const [first] = smoke.puffs;
  smoke.update(0.2);
  assert.ok(first.sprite.visible && first.sprite.material.opacity > 0);
  assert.ok(first.sprite.scale.x > 0.25 && first.sprite.position.z > 2);
  smoke.update(2);
  assert.equal(first.sprite.visible, false);
  smoke.emit(0, 0, 0, 0); smoke.emit(5, 0, 0, 0);
  assert.equal(first.sprite.position.x, 5);
});
