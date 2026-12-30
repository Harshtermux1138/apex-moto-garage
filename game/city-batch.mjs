// Prepares an authored city GLB for phones so its buildings look unchanged:
// parked vehicles are removed, street props are merged per material, and the
// large ground mesh is cut into tiles so road raycasts stay cheap.
const ATTRS = ["position", "normal", "uv", "color"];
const VEHICLE = /^(Suv|Sedan|Van|Truck|Taxi|Bus)(_|$)/i;
const PROP = /^(Street)(_|$)/i;

// Lamp posts and tree trunks are merged into large street meshes, so note where
// the tall, narrow triangles stand. Those spots are solid to the bike.
function notePole(poles, [a, b, c]) {
  const y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
  if (y1 - y0 < 1.5) return;
  if (Math.max(a.x, b.x, c.x) - Math.min(a.x, b.x, c.x) > 0.8) return;
  if (Math.max(a.z, b.z, c.z) - Math.min(a.z, b.z, c.z) > 0.8) return;
  const x = (a.x + b.x + c.x) / 3, z = (a.z + b.z + c.z) / 3;
  const key = `${Math.round(x)}|${Math.round(z)}`;
  const pole = poles.get(key);
  if (!pole) poles.set(key, { x, z, y0, y1, n: 1 });
  else {
    pole.n++;
    pole.x += (x - pole.x) / pole.n; pole.z += (z - pole.z) / pole.n;
    pole.y0 = Math.min(pole.y0, y0); pole.y1 = Math.max(pole.y1, y1);
  }
}

export function batchAuthoredCity(THREE, source, { propTile = 250, groundTile = 60 } = {}) {
  source.updateMatrixWorld(true);
  const out = new THREE.Group();
  const buckets = new Map();
  const keep = [];
  const v = new THREE.Vector3();
  const poles = new Map();
  source.traverse((mesh) => {
    if (!mesh.isMesh) return;
    // Parked vehicles are left out: they blocked the riding lanes.
    for (let up = mesh; up && up !== source; up = up.parent) if (VEHICLE.test(up.name)) return;
    let node = mesh, kind = "";
    while (node && node !== source) {
      if (/^Ground/i.test(node.name)) kind = "Ground";
      else if (PROP.test(node.name)) kind = "Prop";
      node = node.parent;
    }
    // The Metal street props are the lamp posts and signal poles: leave them out.
    if (kind === "Prop" && mesh.material?.name === "Metal") return;
    if (!kind || Array.isArray(mesh.material)) { keep.push(mesh); return; }
    const geometry = mesh.geometry;
    const names = ATTRS.filter((name) => geometry.attributes[name]);
    const index = geometry.index;
    const count = index ? index.count : geometry.attributes.position.count;
    const size = kind === "Ground" ? groundTile : propTile;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    const corner = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    for (let i = 0; i + 2 < count; i += 3) {
      const ids = [0, 1, 2].map((k) => index ? index.getX(i + k) : i + k);
      ids.forEach((id, k) => corner[k].fromBufferAttribute(geometry.attributes.position, id).applyMatrix4(mesh.matrixWorld));
      const tx = Math.floor((corner[0].x + corner[1].x + corner[2].x) / 3 / size);
      const tz = Math.floor((corner[0].z + corner[1].z + corner[2].z) / 3 / size);
      if (kind === "Prop") notePole(poles, corner);
      const key = `${kind}|${mesh.material.uuid}|${names.join()}|${tx}|${tz}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { kind, material: mesh.material, data: Object.fromEntries(names.map((name) => [name, []])), sizes: {} };
        buckets.set(key, bucket);
      }
      for (let k = 0; k < 3; k++) for (const name of names) {
        const attribute = geometry.attributes[name];
        bucket.sizes[name] = attribute.itemSize;
        if (name === "position") bucket.data[name].push(corner[k].x, corner[k].y, corner[k].z);
        else if (name === "normal") {
          v.fromBufferAttribute(attribute, ids[k]).applyMatrix3(normalMatrix).normalize();
          bucket.data[name].push(v.x, v.y, v.z);
        } else for (let c = 0; c < attribute.itemSize; c++) bucket.data[name].push(attribute.getComponent(ids[k], c));
      }
    }
  });
  let n = 0;
  for (const { kind, material, data, sizes } of buckets.values()) {
    const geometry = new THREE.BufferGeometry();
    for (const [name, values] of Object.entries(data)) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, sizes[name]));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `${kind}_${++n}`;
    out.add(mesh);
  }
  for (const mesh of keep) {
    mesh.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    out.add(mesh);
  }
  out.userData.poles = [...poles.values()];
  return out;
}
