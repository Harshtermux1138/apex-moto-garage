// Original snowy-highway scenery: sky, road, snow banks, pines and an overpass.
import * as THREE from "three";

function canvasTexture(w, h, paint) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  paint(c.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function speckle(g, w, h, colors, n, size = 2) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[i % colors.length];
    g.fillRect(Math.random() * w, Math.random() * h, size, size);
  }
}

export function makeWinterSky(cloudOpacity = 0.13) {
  const tex = canvasTexture(2048, 1024, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h / 2);
    grad.addColorStop(0, "#25558f");
    grad.addColorStop(1, "#a9c4de");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 90; i++) {
      const cx = Math.random() * w, cy = 180 + Math.random() * 290, r = 30 + Math.random() * 90;
      for (let j = 0; j < 14; j++) {
        const x = cx + (Math.random() - 0.5) * r * 3, y = cy + (Math.random() - 0.5) * r * 0.5;
        const puff = g.createRadialGradient(x, y, 0, x, y, r);
        puff.addColorStop(0, `rgba(255,255,255,${cloudOpacity})`);
        puff.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = puff;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function makeOvercastSky() {
  const tex = canvasTexture(2048, 1024, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h / 2);
    grad.addColorStop(0, "#93abc3");
    grad.addColorStop(0.6, "#bccbd8");
    grad.addColorStop(1, "#d5dee6");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 170; i++) {
      const cx = Math.random() * w, cy = 80 + Math.random() * 390, r = 35 + Math.random() * 95;
      const shade = i % 3 ? "238,242,246" : "150,166,184";
      for (let j = 0; j < 10; j++) {
        const x = cx + (Math.random() - 0.5) * r * 3.4, y = cy + (Math.random() - 0.5) * r * 0.5;
        const puff = g.createRadialGradient(x, y, 0, x, y, r);
        puff.addColorStop(0, `rgba(${shade},0.11)`);
        puff.addColorStop(1, `rgba(${shade},0)`);
        g.fillStyle = puff;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}

export function makeSnowTexture(repeat) {
  const tex = canvasTexture(256, 256, (g, w, h) => {
    g.fillStyle = "#e6edf4";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, ["#ffffff", "#d3dde8", "#c5d0dc", "#f4f8fc"], 5000);
    speckle(g, w, h, ["#8d8a6f"], 120);
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  return tex;
}

export function makeWinterRoadTexture() {
  const tex = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = "#2f3237";
    g.fillRect(0, 0, w, h);
    speckle(g, w, h, ["#282b2f", "#383b40", "#44474d", "#202226"], 26000);
    g.fillStyle = "#e8eaec";
    g.fillRect(22, 0, 7, h);
    g.fillRect(483, 0, 7, h);
    g.fillStyle = "#e3a81c";
    g.fillRect(244, 0, 8, h);
    g.fillRect(260, 0, 8, h);
    g.fillStyle = "rgba(226,232,240,0.75)";
    for (let y = 0; y < h; y += 128) {
      g.fillRect(134, y, 5, 56);
      g.fillRect(373, y, 5, 56);
    }
  });
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  return tex;
}

function addPines(group) {
  const count = 420, tiers = 6;
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.45, 12, 7), new THREE.MeshStandardMaterial({ color: 0x4b3b30, roughness: 1 }), count);
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
  const needles = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 11, 1, true), mat(0x2f4a38), count * tiers);
  const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 11, 1, true), mat(0xe9f0f6), count * tiers);
  needles.material.side = caps.material.side = THREE.DoubleSide;
  const o = new THREE.Object3D();
  const place = (mesh, i, x, y, z, sx, sy, ry) => {
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sx);
    o.rotation.set(0, ry, 0);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  };
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    // every seventh tree stands close to the road
    let x = side * (i % 7 === 0 ? 24 + Math.random() * 5 : 38 + Math.random() * 34);
    let z = 30 - 80 - Math.random() * 620 - 140;
    if (side > 0 && z < -295 && z > -395) z -= 120; // circuit exit
    if (Math.abs(z + 300) < 16) z -= 34; // overpass
    const s = 0.75 + Math.random() * 0.7;
    place(trunk, i, x, 6 * s, z, s, s, 0);
    for (let t = 0; t < tiers; t++) {
      const y = (4.5 + t * 1.75) * s, r = (3.9 - t * 0.55) * s, turn = Math.random() * 6.28;
      place(needles, i * tiers + t, x, y, z, r, 2.6 * s, turn);
      place(caps, i * tiers + t, x, y + 0.6 * s, z, r * 0.68, 1.6 * s, turn);
    }
  }
  // distant trees skip the shadow pass to keep phones smooth
  group.add(trunk, needles, caps);
}

function addBanks(group) {
  const mat = new THREE.MeshStandardMaterial({ map: makeSnowTexture(0.12), roughness: 0.9, side: THREE.DoubleSide });
  const shape = new THREE.Shape([[0, 0], [3, 1.7], [8, 3.4], [15, 2.6], [22, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const bank = (side, zStart, zEnd) => {
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: zStart - zEnd, bevelEnabled: false }), mat);
    m.scale.x = side;
    m.position.set(side * 22.5, 0, zEnd);
    m.receiveShadow = true;
    group.add(m);
  };
  bank(-1, -212, -700);
  bank(1, -212, -305);
  bank(1, -390, -700);
}

function addOverpass(group, z) {
  const concrete = new THREE.MeshStandardMaterial({ color: 0x8b8f93, roughness: 0.85 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x4a4e54, roughness: 0.8 });
  const box = (w, h, d, x, y, dz, mat) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z + dz);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  box(140, 1.1, 14, -5, 9.6, 0, concrete); // deck
  box(140, 0.9, 1, -5, 8.6, -5, dark); // girders
  box(140, 0.9, 1, -5, 8.6, 5, dark);
  for (const dz of [-6.7, 6.7]) box(140, 1.2, 0.5, -5, 10.75, dz, concrete); // parapets
  for (const x of [-55, -24, 24, 55]) box(2.2, 9, 9, x, 4.5, 0, concrete);
}

function addMountains(group) {
  const rock = new THREE.MeshStandardMaterial({ color: 0x5a6b85, roughness: 1, flatShading: true });
  const snow = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.9, flatShading: true });
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const h = 100 + ((i * 53) % 120), r = 150 + ((i * 29) % 70);
    const x = Math.cos(a) * 820, z = -260 + Math.sin(a) * 820;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), rock);
    peak.position.set(x, h / 2 - 4, z);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.42, h * 0.42, 7), snow);
    cap.position.set(x, h - h * 0.21 - 3, z);
    peak.rotation.y = cap.rotation.y = i;
    group.add(peak, cap);
  }
}

export function addWinterScenery(group) {
  addMountains(group);
  addBanks(group);
  addPines(group);
  addOverpass(group, -300);
}

// Static clear-day sky: deep blue overhead, warm haze, broken cloud and a sun
// drawn where the sunlight comes from. Each pixel is worked out from its view
// direction, so the clouds have no seam or pinch.
export function makeClearSky(sunDirection = { x: 0.74, y: 0.59, z: -0.31 }) {
  const length = Math.hypot(sunDirection.x, sunDirection.y, sunDirection.z) || 1;
  const sun = [sunDirection.x / length, sunDirection.y / length, sunDirection.z / length];
  const tex = canvasTexture(2048, 1024, (g, w, h) => {
    const image = g.createImageData(w, h);
    const data = image.data;
    const hash = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * u;
      const low = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * u;
      return top + (low - top) * v;
    };
    const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 8.9, y * 8.9) * 0.08;
    const mix = (a, b, t) => a + (b - a) * t;
    const smooth = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k); };
    const zenith = [46, 101, 183], middle = [112, 164, 224], horizon = [208, 224, 240], ground = [119, 115, 106];
    for (let py = 0; py < h; py++) {
      const elevation = (0.5 - (py + 0.5) / h) * Math.PI;
      const dy = Math.sin(elevation), ring = Math.cos(elevation);
      for (let px = 0; px < w; px++) {
        const azimuth = ((px + 0.5) / w - 0.5) * Math.PI * 2;
        const dx = Math.cos(azimuth) * ring, dz = Math.sin(azimuth) * ring;
        const color = [0, 0, 0];
        if (dy < 0) {
          const t = smooth(0, 0.6, -dy);
          for (let c = 0; c < 3; c++) color[c] = mix(horizon[c] * 0.92, ground[c], t);
        } else {
          const low = smooth(0, 0.32, dy), high = smooth(0.25, 0.95, dy);
          for (let c = 0; c < 3; c++) color[c] = mix(mix(horizon[c], middle[c], low), zenith[c], high);
          const facing = Math.max(0, dx * sun[0] + dy * sun[1] + dz * sun[2]);
          const haze = Math.pow(facing, 8) * 0.35 + Math.pow(facing, 120) * 0.6;
          const x = dx / (dy + 0.12), z = dz / (dy + 0.12);
          const density = fbm(x * 1.15 + 7.3, z * 1.15 + 2.1);
          const cloud = smooth(0.52, 0.76, density) * smooth(0.015, 0.14, dy);
          // Thin, streaky high cloud behind the puffy ones.
          const wisp = smooth(0.5, 0.85, fbm(x * 1.7 + 31.7, z * 2.6 + 11.9)) * smooth(0.1, 0.4, dy) * 0.4;
          const shade = smooth(0.62, 0.86, density);
          const lit = [mix(255, 205, shade), mix(251, 213, shade), mix(245, 228, shade)];
          const glow = [255, 236, 196];
          for (let c = 0; c < 3; c++) color[c] = mix(mix(mix(color[c], glow[c], haze), 244, wisp), lit[c], cloud * 0.92);
          const disc = smooth(0.99975, 0.99992, facing) * (1 - cloud * 0.6);
          for (let c = 0; c < 3; c++) color[c] = mix(color[c], 255, disc);
        }
        const at = (py * w + px) * 4;
        data[at] = color[0]; data[at + 1] = color[1]; data[at + 2] = color[2]; data[at + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
