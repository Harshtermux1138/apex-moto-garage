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

// Static clear-day sky: deep blue overhead, warm haze and a soft sun at the horizon.
export function makeClearSky() {
  const tex = canvasTexture(1024, 512, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h / 2);
    grad.addColorStop(0, "#3f78c4");
    grad.addColorStop(0.65, "#86b6e8");
    grad.addColorStop(1, "#dcebf6");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // Below the horizon is ground, so reflections and the city edge do not glow.
    const land = g.createLinearGradient(0, h * 0.5, 0, h * 0.62);
    land.addColorStop(0, "#c3cbd0");
    land.addColorStop(1, "#77736a");
    g.fillStyle = land;
    g.fillRect(0, h / 2, w, h / 2);
    const sun = g.createRadialGradient(w * 0.68, h * 0.24, 4, w * 0.68, h * 0.24, 110);
    sun.addColorStop(0, "rgba(255,252,235,1)");
    sun.addColorStop(0.12, "rgba(255,244,205,.75)");
    sun.addColorStop(1, "rgba(255,244,205,0)");
    g.fillStyle = sun;
    g.fillRect(0, 0, w, h / 2);
    for (let i = 0; i < 60; i++) {
      const cx = (i * 197) % w, cy = h * 0.2 + ((i * 83) % (h * 0.24)), r = 12 + (i % 7) * 5;
      for (let j = 0; j < 8; j++) {
        const x = cx + ((j * 37) % 11 - 5) * r * 0.3, y = cy + ((j * 53) % 7 - 3) * r * 0.08;
        const puff = g.createRadialGradient(x, y, 0, x, y, r);
        puff.addColorStop(0, "rgba(255,255,255,.2)");
        puff.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = puff;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    }
  });
  tex.mapping = THREE.EquirectangularReflectionMapping;
  return tex;
}
