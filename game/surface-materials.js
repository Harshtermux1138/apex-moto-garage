// Procedural micro-surface maps for asphalt and terrain. Generated locally; no external dependency.
import * as THREE from "three";

export function makeMicroSurfaceMaps(size = 256, seed = 7139) {
  const height = new Float32Array(size * size);
  let state = seed >>> 0;
  const random = () => ((state = (state * 1664525 + 1013904223) >>> 0) / 4294967296);
  const noise = new Float32Array(size * size);
  for (let i = 0; i < noise.length; i++) noise[i] = random();

  const sample = (x, y) => {
    const xx = (x + size) % size, yy = (y + size) % size;
    return noise[yy * size + xx];
  };
  const normalCanvas = document.createElement("canvas");
  const roughCanvas = document.createElement("canvas");
  normalCanvas.width = normalCanvas.height = roughCanvas.width = roughCanvas.height = size;
  const ng = normalCanvas.getContext("2d");
  const rg = roughCanvas.getContext("2d");
  const normalImage = ng.createImageData(size, size);
  const roughImage = rg.createImageData(size, size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x, h = sample(x, y);
      height[i] = h;
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * 2.2;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * 2.2;
      let nx = -dx, ny = -dy, nz = 1;
      const inv = 1 / Math.hypot(nx, ny, nz);
      nx *= inv; ny *= inv; nz *= inv;
      const p = i * 4;
      normalImage.data[p] = Math.round((nx * 0.5 + 0.5) * 255);
      normalImage.data[p + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      normalImage.data[p + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      normalImage.data[p + 3] = 255;
      const rough = Math.round(155 + h * 92);
      roughImage.data[p] = rough;
      roughImage.data[p + 1] = rough;
      roughImage.data[p + 2] = rough;
      roughImage.data[p + 3] = 255;
    }
  }
  ng.putImageData(normalImage, 0, 0);
  rg.putImageData(roughImage, 0, 0);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  for (const tex of [normalMap, roughnessMap]) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 18);
    tex.anisotropy = 4;
  }
  return { normalMap, roughnessMap };
}
