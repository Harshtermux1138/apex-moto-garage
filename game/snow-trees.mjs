// Snow-dusted pines scattered on open ground, clear of roads and buildings.
import * as THREE from "three";

const CELL = 4;
const key = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

function eachTriangle(mesh, visit) {
  const pos = mesh.geometry?.attributes?.position;
  if (!pos) return;
  const index = mesh.geometry.index;
  const count = index ? index.count : pos.count;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i + 2 < count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(pos, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
    visit(a, b, c);
  }
}

export function findOpenSpots(terrain, blockers, { center, radius = 260, count = 320 } = {}) {
  const taken = new Set();
  for (const mesh of blockers) eachTriangle(mesh, (a, b, c) => {
    const x0 = Math.max(center.x - radius, Math.min(a.x, b.x, c.x) - 3), x1 = Math.min(center.x + radius, Math.max(a.x, b.x, c.x) + 3);
    const z0 = Math.max(center.z - radius, Math.min(a.z, b.z, c.z) - 3), z1 = Math.min(center.z + radius, Math.max(a.z, b.z, c.z) + 3);
    for (let x = x0; x < x1 + CELL; x += CELL) for (let z = z0; z < z1 + CELL; z += CELL) taken.add(key(x, z));
  });
  const faces = [];
  let total = 0;
  const minX = center.x - radius, maxX = center.x + radius;
  const minZ = center.z - radius, maxZ = center.z + radius;
  for (const mesh of terrain) eachTriangle(mesh, (a, b, c) => {
    // Ignore triangles outside the planting district before allocating face
    // records; the previous version weighted the entire city and rejected
    // most random samples after selection.
    if (Math.max(a.x, b.x, c.x) < minX || Math.min(a.x, b.x, c.x) > maxX
      || Math.max(a.z, b.z, c.z) < minZ || Math.min(a.z, b.z, c.z) > maxZ) return;
    const normal = b.clone().sub(a).cross(c.clone().sub(a));
    const area = normal.length() / 2;
    if (!area || Math.abs(normal.y) / (area * 2) < 0.9) return;
    total += area;
    faces.push({ a: a.clone(), b: b.clone(), c: c.clone(), upTo: total });
  });
  let seed = 7721;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const spots = [];
  for (let tries = 0; faces.length && spots.length < count && tries < count * 60; tries++) {
    const pick = rand() * total;
    let lo = 0, hi = faces.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (faces[mid].upTo < pick) lo = mid + 1; else hi = mid; }
    let u = rand(), v = rand();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const { a, b, c } = faces[lo];
    const p = a.clone().addScaledVector(b.clone().sub(a), u).addScaledVector(c.clone().sub(a), v);
    if (Math.hypot(p.x - center.x, p.z - center.z) > radius || taken.has(key(p.x, p.z))) continue;
    spots.push({ x: p.x, y: p.y, z: p.z, s: 0.7 + rand() * 0.8 });
    taken.add(key(p.x, p.z));
  }
  return spots;
}

export function toLocalSpots(root, spots) {
  root.updateMatrixWorld(true);
  return spots.map((spot) => {
    const local = root.worldToLocal(new THREE.Vector3(spot.x, spot.y, spot.z));
    return { ...spot, x: local.x, y: local.y, z: local.z };
  });
}

export function createSnowPines(spots) {
  const group = new THREE.Group();
  group.name = "apex-snow-pines";
  const tiers = 3, o = new THREE.Object3D();
  const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, flatShading: true });
  const needles = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), mat(0x34503f), spots.length * tiers);
  const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 7), mat(0xeef3f8), spots.length * tiers);
  spots.forEach((t, i) => {
    for (let k = 0; k < tiers; k++) {
      const r = (2.8 - k * 0.7) * t.s, y = t.y + (1.8 + k * 1.9) * t.s;
      o.position.set(t.x, y, t.z); o.scale.set(r, 3 * t.s, r); o.updateMatrix();
      needles.setMatrixAt(i * tiers + k, o.matrix);
      o.position.y = y + 0.95 * t.s; o.scale.set(r * 0.5, 1.2 * t.s, r * 0.5); o.updateMatrix();
      caps.setMatrixAt(i * tiers + k, o.matrix);
    }
  });
  group.add(needles, caps);
  return group;
}
