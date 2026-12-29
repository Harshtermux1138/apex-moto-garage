// Prepares an authored city GLB for phones without changing how it looks:
// hundreds of parked vehicles and street props are merged per material, and the
// large ground mesh is cut into tiles so road raycasts stay cheap.
const ATTRS = ["position", "normal", "uv", "color"];
const VEHICLE = /^(Suv|Sedan|Van|Truck|Taxi|Bus)(_|$)/i;
const PROP = /^(Suv|Sedan|Van|Truck|Taxi|Bus|Street)(_|$)/i;

export function batchAuthoredCity(THREE, source, { propTile = 250, groundTile = 60 } = {}) {
  source.updateMatrixWorld(true);
  const out = new THREE.Group();
  const buckets = new Map();
  const keep = [];
  const v = new THREE.Vector3();
  source.traverse((mesh) => {
    if (!mesh.isMesh) return;
    let node = mesh, kind = "";
    while (node && node !== source) {
      if (/^Ground/i.test(node.name)) kind = "Ground";
      else if (PROP.test(node.name)) kind = "Prop";
      node = node.parent;
    }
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
  // Vehicles stay solid: one invisible box per car, turned the way it is parked.
  const cars = [];
  source.traverse((node) => {
    if (VEHICLE.test(node.name) && !VEHICLE.test(node.parent?.name || "")) cars.push(node);
  });
  cars.forEach((car, i) => {
    const toCar = new THREE.Matrix4().copy(car.matrixWorld).invert();
    const bounds = new THREE.Box3();
    car.traverse((part) => {
      if (!part.isMesh) return;
      part.geometry.computeBoundingBox();
      bounds.union(part.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(toCar, part.matrixWorld)));
    });
    if (bounds.isEmpty()) return;
    const size = bounds.getSize(new THREE.Vector3()), centre = bounds.getCenter(new THREE.Vector3());
    const geometry = new THREE.BoxGeometry(size.x, Math.max(size.y, 1.8), size.z)
      .translate(centre.x, bounds.min.y + Math.max(size.y, 1.8) / 2, centre.z)
      .applyMatrix4(car.matrixWorld);
    const box = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    box.name = `Blockcar_${i}`;
    box.visible = false;
    out.add(box);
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
  return out;
}
