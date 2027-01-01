// Rubber left on the road: a ring buffer of short quads, drawn in one call.
export function createSkidMarks(THREE, scene, count = 500) {
  const positions = new Float32Array(count * 18);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0x08090a, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  }));
  mesh.frustumCulled = false;
  mesh.userData.keepInTrack = true;
  scene.add(mesh);
  let last = null, next = 0;
  return {
    mesh,
    // x, y, z is the rear tyre's contact point; call with active=false to lift off.
    update(active, x, y, z, width = 0.13) {
      if (!active) { last = null; return; }
      if (!last) { last = { x, y, z }; return; }
      const dx = x - last.x, dz = z - last.z, length = Math.hypot(dx, dz);
      if (length < 0.25) return;
      // A jump this long is a teleport, not a skid.
      if (length > 8) { last = { x, y, z }; return; }
      const sx = (-dz / length) * width / 2, sz = (dx / length) * width / 2;
      const a = [last.x - sx, last.y, last.z - sz], b = [last.x + sx, last.y, last.z + sz];
      const c = [x + sx, y, z + sz], d = [x - sx, y, z - sz];
      positions.set([...a, ...b, ...c, ...a, ...c, ...d], next * 18);
      next = (next + 1) % count;
      geometry.attributes.position.needsUpdate = true;
      last = { x, y, z };
    }
  };
}
