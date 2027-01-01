// Draws full detail only around the camera. Map-wide instanced meshes are cut
// into grid tiles, so tiles outside the view are skipped by frustum culling and
// small details (windows, grass, kerbs, rocks) are hidden when far away.
export const DETAIL_RANGE = { low: 300, medium: 380, high: 480, ultra: 750 };
const HIDDEN_LAYER = 31;

export function createViewDetail(THREE, scene, { cell = 300, smallSize = 12 } = {}) {
  const tiles = [];
  const blocks = [];
  const props = [];
  const seen = new WeakMap();
  const matrix = new THREE.Matrix4();
  let sinceScan = Infinity, sinceCull = Infinity;

  function split(mesh) {
    const groups = new Map();
    let largest = 0;
    mesh.geometry.computeBoundingSphere();
    const base = mesh.geometry.boundingSphere.radius;
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      largest = Math.max(largest, base * matrix.getMaxScaleOnAxis());
      const key = `${Math.floor(matrix.elements[12] / cell)}|${Math.floor(matrix.elements[14] / cell)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(i);
    }
    if (groups.size < 2) return;
    const color = new THREE.Color();
    for (const ids of groups.values()) {
      const tile = new THREE.InstancedMesh(mesh.geometry, mesh.material, ids.length);
      ids.forEach((id, n) => {
        mesh.getMatrixAt(id, matrix);
        tile.setMatrixAt(n, matrix);
        if (mesh.instanceColor) { mesh.getColorAt(id, color); tile.setColorAt(n, color); }
      });
      tile.castShadow = mesh.castShadow;
      tile.receiveShadow = mesh.receiveShadow;
      tile.userData.detailTile = true;
      tile.computeBoundingSphere();
      mesh.add(tile);
      tiles.push({ tile, source: mesh, small: largest < smallSize });
    }
    // The original stays in the scene (its visibility still controls the tiles)
    // but is no longer drawn itself.
    mesh.layers.set(HIDDEN_LAYER);
  }

  // The city road surface comes in hundreds of 60 m pieces so road height can be
  // found quickly. Draw them joined into bigger blocks; the small pieces stay in
  // place (hidden) for that height test.
  function joinRoad(pieces) {
    const groups = new Map();
    for (const mesh of pieces) {
      mesh.geometry.computeBoundingSphere();
      const { center } = mesh.geometry.boundingSphere;
      const names = Object.keys(mesh.geometry.attributes).sort();
      const key = `${mesh.parent.uuid}|${mesh.material.uuid}|${names}|${Math.floor(center.x / cell)}|${Math.floor(center.z / cell)}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(mesh);
    }
    for (const list of groups.values()) {
      if (list.length < 2) continue;
      const geometry = new THREE.BufferGeometry();
      for (const [name, first] of Object.entries(list[0].geometry.attributes)) {
        const data = new Float32Array(list.reduce((n, m) => n + m.geometry.attributes[name].array.length, 0));
        let offset = 0;
        for (const m of list) { data.set(m.geometry.attributes[name].array, offset); offset += m.geometry.attributes[name].array.length; }
        geometry.setAttribute(name, new THREE.BufferAttribute(data, first.itemSize));
      }
      geometry.computeBoundingSphere();
      const block = new THREE.Mesh(geometry, list[0].material);
      block.name = "RoadBlock";
      block.raycast = () => {};
      block.position.copy(list[0].position);
      block.quaternion.copy(list[0].quaternion);
      block.scale.copy(list[0].scale);
      list[0].parent.add(block);
      for (const m of list) m.visible = false;
      blocks.push({ block, source: list[0] });
    }
  }

  function scan() {
    const ready = [], road = [];
    scene.traverse((mesh) => {
      if (mesh.isMesh && !mesh.userData.detailDone) {
        const plain = !mesh.isInstancedMesh && !mesh.geometry.index && !mesh.geometry.groups.length;
        if (plain && /^Ground_\d+$/.test(mesh.name)) { mesh.userData.detailDone = true; road.push(mesh); return; }
        if (/^Prop_\d+$/.test(mesh.name)) {
          mesh.userData.detailDone = true;
          mesh.geometry.computeBoundingSphere();
          props.push(mesh);
          return;
        }
      }
      if (!mesh.isInstancedMesh || mesh.userData.detailTile || mesh.userData.detailDone) return;
      if (!mesh.frustumCulled || mesh.count < 24 || mesh.instanceMatrix.usage === THREE.DynamicDrawUsage) return;
      // Wait one scan: anything still being written is left alone.
      if (seen.get(mesh) === mesh.instanceMatrix.version) ready.push(mesh);
      else seen.set(mesh, mesh.instanceMatrix.version);
    });
    for (const mesh of ready) { mesh.userData.detailDone = true; split(mesh); }
    if (road.length) joinRoad(road);
  }

  return {
    tiles,
    blocks,
    update(dt, camera, quality = "high") {
      sinceScan += dt; sinceCull += dt;
      if (sinceScan > 1) { sinceScan = 0; scan(); }
      if (sinceCull < 0.25) return;
      sinceCull = 0;
      const range = DETAIL_RANGE[quality] || DETAIL_RANGE.high;
      const { x, z } = camera.position;
      for (const { block, source } of blocks) if (block.material !== source.material) block.material = source.material;
      // Lamp posts, benches and other street items are only drawn nearby.
      for (const prop of props) {
        const sphere = prop.geometry.boundingSphere;
        prop.visible = Math.hypot(sphere.center.x - x, sphere.center.z - z) - sphere.radius < range;
      }
      for (const { tile, source, small } of tiles) {
        if (tile.material !== source.material) tile.material = source.material;
        const sphere = tile.boundingSphere;
        tile.visible = !small || Math.hypot(sphere.center.x - x, sphere.center.z - z) - sphere.radius < range;
      }
    },
  };
}
