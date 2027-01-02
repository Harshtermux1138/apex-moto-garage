// Pavement furniture around the rider: benches, bins, fire hydrants and planters
// stand on "Walk" surfaces beside the road, and are found a few cells at a time.
const CELL = 16, REACH = 5;

const hash = (a, b) => { const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return n - Math.floor(n); };

// A spot in one grid cell: on the pavement with road within 2.5 m.
export function findRoadsideSpot(cx, cz, surfaceAt) {
  for (let i = 0; i < 16; i++) {
    const j = (i * 7 + Math.floor(hash(cx, cz) * 16)) % 16;
    const x = (cx + ((j % 4) + 0.5) / 4) * CELL, z = (cz + (Math.floor(j / 4) + 0.5) / 4) * CELL;
    const here = surfaceAt(x, z);
    if (here?.name !== "Walk") continue;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if ([1.2, 2.5].some((d) => /Asphalt|Paint/.test(surfaceAt(x + dx * d, z + dz * d)?.name || ""))) {
        return { x, y: here.y, z, yaw: Math.atan2(dx, dz), kind: Math.floor(hash(cz, cx) * 4) };
      }
    }
  }
  return null;
}

export function createRoadside(THREE, scene, { surfaceAt, onPlace = () => {} }) {
  const max = (REACH * 2 + 1) ** 2;
  const group = new THREE.Group();
  scene.add(group);
  const paint = (color, roughness = 0.6, metalness = 0.1) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
  const wood = paint(0x7a5230, 0.75, 0), iron = paint(0x22262b, 0.45, 0.8), red = paint(0xb3261e, 0.4, 0.5),
    green = paint(0x2f4a38, 0.55, 0.6), stone = paint(0x9a968e, 0.9, 0), leaf = paint(0x3f6b2c, 0.85, 0);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const tube = (top, bottom, h) => new THREE.CylinderGeometry(top, bottom, h, 14);
  const ball = (r) => new THREE.IcosahedronGeometry(r, 2);
  // Each kind is a list of [geometry, material, x, y, z].
  const kinds = [
    [ // bench
      [box(1.6, 0.05, 0.13), wood, 0, 0.45, 0.15], [box(1.6, 0.05, 0.13), wood, 0, 0.45, 0], [box(1.6, 0.05, 0.13), wood, 0, 0.45, -0.15],
      [box(1.6, 0.13, 0.04), wood, 0, 0.66, -0.25], [box(1.6, 0.13, 0.04), wood, 0, 0.84, -0.27],
      [box(0.07, 0.45, 0.46), iron, -0.7, 0.22, -0.02], [box(0.07, 0.45, 0.46), iron, 0.7, 0.22, -0.02],
      [box(0.05, 0.5, 0.05), iron, -0.7, 0.68, -0.23], [box(0.05, 0.5, 0.05), iron, 0.7, 0.68, -0.23]
    ],
    [ // litter bin
      [tube(0.27, 0.23, 0.85), green, 0, 0.43, 0], [tube(0.3, 0.3, 0.06), iron, 0, 0.88, 0], [tube(0.08, 0.26, 0.14), green, 0, 0.98, 0]
    ],
    [ // fire hydrant
      [tube(0.2, 0.2, 0.06), red, 0, 0.03, 0], [tube(0.13, 0.15, 0.55), red, 0, 0.33, 0], [tube(0.17, 0.17, 0.06), red, 0, 0.62, 0],
      [ball(0.13), red, 0, 0.66, 0], [tube(0.035, 0.035, 0.1), iron, 0, 0.81, 0], [box(0.42, 0.11, 0.11), red, 0, 0.44, 0]
    ],
    [ // planter with a shrub
      [box(0.9, 0.5, 0.9), stone, 0, 0.25, 0], [box(1, 0.08, 1), stone, 0, 0.52, 0],
      [ball(0.36), leaf, 0, 0.82, 0], [ball(0.24), leaf, 0.24, 0.72, 0.14], [ball(0.22), leaf, -0.22, 0.74, -0.12]
    ]
  ];
  const meshes = kinds.map((parts) => parts.map(([geometry, material, x, y, z]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, max);
    mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = true;
    group.add(mesh);
    return { mesh, offset: new THREE.Vector3(x, y, z) };
  }));

  const spots = new Map();
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), at = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  let shown = "";

  return {
    update(position, visible = true) {
      group.visible = visible;
      if (!visible) return;
      const px = Math.floor(position.x / CELL), pz = Math.floor(position.z / CELL);
      let budget = 3, found = false;
      const near = [];
      // Nearest rings first, so the furniture beside the rider appears first.
      for (let ring = 0; ring <= REACH; ring++) {
        for (let dx = -ring; dx <= ring; dx++) for (let dz = -ring; dz <= ring; dz++) {
          if (Math.max(Math.abs(dx), Math.abs(dz)) !== ring) continue;
          const key = `${px + dx},${pz + dz}`;
          if (!spots.has(key)) {
            if (budget <= 0) continue;
            budget--;
            const spot = findRoadsideSpot(px + dx, pz + dz, surfaceAt);
            spots.set(key, spot);
            if (spot) { onPlace(spot); found = true; }
          }
          const spot = spots.get(key);
          if (spot) near.push(spot);
        }
      }
      if (!found && shown === `${px},${pz}`) return;
      shown = `${px},${pz}`;
      kinds.forEach((_, kind) => {
        const list = near.filter((spot) => spot.kind === kind);
        for (const { mesh, offset } of meshes[kind]) {
          list.forEach((spot, i) => {
            turn.setFromAxisAngle(up, spot.yaw);
            at.copy(offset).applyQuaternion(turn);
            at.x += spot.x; at.y += spot.y; at.z += spot.z;
            mesh.setMatrixAt(i, matrix.compose(at, turn, one));
          });
          mesh.count = list.length;
          mesh.instanceMatrix.needsUpdate = true;
        }
      });
    }
  };
}
