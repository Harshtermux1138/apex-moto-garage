// Finds where the city's ground stops and fences it off, so nobody rides into
// the void. A coarse grid records where ground exists; empty cells connected to
// the outside are "off the map".
export function createMapEdge(THREE, meshes, { cell = 2 } = {}) {
  const tris = [], box = new THREE.Box3();
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (const mesh of meshes) {
    const position = mesh.geometry.attributes.position, index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    for (let i = 0; i + 2 < count; i += 3) {
      p.forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
      const [a, b, c] = p;
      // Skip walls and kerb faces: they cover no ground.
      if (Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) < 0.05) continue;
      tris.push([a.clone(), b.clone(), c.clone()]);
      p.forEach((v) => box.expandByPoint(v));
    }
  }
  if (!tris.length) return null;
  const x0 = box.min.x - cell * 2, z0 = box.min.z - cell * 2;
  const w = Math.ceil((box.max.x - x0) / cell) + 2, h = Math.ceil((box.max.z - z0) / cell) + 2;
  const grid = new Uint8Array(w * h); // 0 empty, 1 ground, 2 off the map
  const side = (a, b, x, z) => (b.x - a.x) * (z - a.z) - (b.z - a.z) * (x - a.x);
  for (const [a, b, c] of tris) {
    const ix0 = Math.floor((Math.min(a.x, b.x, c.x) - x0) / cell), ix1 = Math.floor((Math.max(a.x, b.x, c.x) - x0) / cell);
    const iz0 = Math.floor((Math.min(a.z, b.z, c.z) - z0) / cell), iz1 = Math.floor((Math.max(a.z, b.z, c.z) - z0) / cell);
    for (let ix = ix0; ix <= ix1; ix++) for (let iz = iz0; iz <= iz1; iz++) {
      const x = x0 + (ix + 0.5) * cell, z = z0 + (iz + 0.5) * cell;
      const s = [side(a, b, x, z), side(b, c, x, z), side(c, a, x, z)];
      if (s.every((v) => v >= 0) || s.every((v) => v <= 0)) grid[iz * w + ix] = 1;
    }
  }
  const queue = [0];
  grid[0] = 2;
  while (queue.length) {
    const at = queue.pop(), ix = at % w, iz = (at - ix) / w;
    for (const [nx, nz] of [[ix + 1, iz], [ix - 1, iz], [ix, iz + 1], [ix, iz - 1]]) {
      if (nx < 0 || nz < 0 || nx >= w || nz >= h || grid[nz * w + nx]) continue;
      grid[nz * w + nx] = 2;
      queue.push(nz * w + nx);
    }
  }
  const outside = (x, z) => {
    const ix = Math.floor((x - x0) / cell), iz = Math.floor((z - z0) / cell);
    return ix < 0 || iz < 0 || ix >= w || iz >= h || grid[iz * w + ix] === 2;
  };

  // The fence follows the ground's own outline: edges used by only one triangle
  // that have nothing on one side.
  const edges = new Map();
  const key = (v) => `${Math.round(v.x * 4)},${Math.round(v.z * 4)}`;
  for (const tri of tris) for (let k = 0; k < 3; k++) {
    const a = tri[k], b = tri[(k + 1) % 3], ka = key(a), kb = key(b);
    const id = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
    const found = edges.get(id);
    if (found) found.n++; else edges.set(id, { a, b, n: 1 });
  }
  const walls = [];
  for (const { a, b, n } of edges.values()) {
    const dx = b.x - a.x, dz = b.z - a.z, length = Math.hypot(dx, dz);
    if (n !== 1 || length < 0.5) continue;
    const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, nx = -dz / length * cell * 1.5, nz = dx / length * cell * 1.5;
    if (outside(mx + nx, mz + nz) !== outside(mx - nx, mz - nz)) walls.push({ a, b });
  }
  return { outside, walls };
}

export function buildEdgeFence(THREE, walls) {
  const fence = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }),
    walls.length
  );
  fence.name = "apex-map-fence";
  const dummy = new THREE.Object3D(), grey = new THREE.Color(0xb9bec6), red = new THREE.Color(0xd23b3b);
  let n = 0;
  for (const { a, b } of walls) {
    dummy.position.set((a.x + b.x) / 2, (a.y + b.y) / 2 + 0.6, (a.z + b.z) / 2);
    dummy.lookAt(b.x, b.y + 0.6, b.z);
    dummy.scale.set(0.5, 1.2, a.distanceTo(b) + 0.4);
    dummy.updateMatrix();
    fence.setMatrixAt(n, dummy.matrix);
    fence.setColorAt(n, n % 2 ? red : grey);
    n++;
  }
  fence.computeBoundingSphere();
  return fence;
}
