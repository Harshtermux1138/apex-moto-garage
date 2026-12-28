// Original, procedural race-circuit props. No third-party meshes or paid assets.
import * as THREE from "three";

const mat = (color, roughness = 0.8, metalness = 0.08) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness });

export function addTrackAssets(scene, track) {
  const root = new THREE.Group();
  root.name = "apex-race-circuit-assets";
  const { cx, cz, r } = track;
  const asphalt = mat(0x20252d, 0.92);
  const paint = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const red = mat(0xc62828, 0.65);
  const white = mat(0xe5e7eb, 0.7);
  const steel = mat(0x64748b, 0.38, 0.72);
  const dark = mat(0x111827, 0.78);
  const safety = mat(0xfacc15, 0.7);
  const dummy = new THREE.Object3D();

  // Broad paved racing apron and pit lane, offset from the main circuit.
  const apron = new THREE.Mesh(new THREE.RingGeometry(r - 16, r + 25, 128), asphalt);
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(cx, 0.045, cz);
  apron.receiveShadow = true;
  root.add(apron);

  const pitLane = new THREE.Mesh(new THREE.PlaneGeometry(17, 190), asphalt);
  pitLane.rotation.x = -Math.PI / 2;
  pitLane.position.set(cx + r + 30, 0.052, cz);
  pitLane.receiveShadow = true;
  root.add(pitLane);

  // Continuous inner/outer kerbs, built as efficient instanced blocks.
  const kerbGeo = new THREE.BoxGeometry(4.2, 0.22, 1.35);
  const kerbCount = 128;
  const kerbs = new THREE.InstancedMesh(kerbGeo, red, kerbCount * 2);
  for (let i = 0; i < kerbCount; i++) {
    const a = (i / kerbCount) * Math.PI * 2;
    for (let side = 0; side < 2; side++) {
      const radius = side ? r + 13.2 : r - 13.2;
      dummy.position.set(cx + Math.cos(a) * radius, 0.16, cz + Math.sin(a) * radius);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      kerbs.setMatrixAt(i * 2 + side, dummy.matrix);
      kerbs.setColorAt(i * 2 + side, (i + side) % 2 ? new THREE.Color(0xf8fafc) : new THREE.Color(0xdc2626));
    }
  }
  kerbs.castShadow = true;
  root.add(kerbs);

  // Modular tyre-wall barriers around the outside of the circuit.
  const barrierGeo = new THREE.BoxGeometry(5.5, 0.9, 1.5);
  const barriers = new THREE.InstancedMesh(barrierGeo, dark, 88);
  for (let i = 0; i < 88; i++) {
    const a = (i / 88) * Math.PI * 2;
    const radius = r + 31;
    dummy.position.set(cx + Math.cos(a) * radius, 0.48, cz + Math.sin(a) * radius);
    dummy.rotation.set(0, -a, 0);
    dummy.updateMatrix();
    barriers.setMatrixAt(i, dummy.matrix);
  }
  barriers.castShadow = true;
  root.add(barriers);

  // Start/finish gantry with checker-style overhead beam and timing lights.
  const gantry = new THREE.Group();
  gantry.position.set(cx, 0, cz - r - 4);
  const postGeo = new THREE.BoxGeometry(0.7, 7, 0.7);
  for (const x of [-17, 17]) {
    const post = new THREE.Mesh(postGeo, steel);
    post.position.set(x, 3.5, 0);
    post.castShadow = true;
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(35, 0.8, 1.2), dark);
  beam.position.y = 7;
  gantry.add(beam);
  for (let i = 0; i < 10; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), mat(i < 5 ? 0xef4444 : 0xfacc15, 0.3, 0.1));
    lamp.position.set(-12 + i * 2.65, 6.35, 0.7);
    gantry.add(lamp);
  }
  const stripe = new THREE.Mesh(new THREE.PlaneGeometry(34, 2.2), paint);
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.set(0, 0.065, 0);
  gantry.add(stripe);
  root.add(gantry);

  // Low grandstands on the outside edge with seats and canopy supports.
  const stand = new THREE.Group();
  stand.position.set(cx - r - 42, 0, cz);
  stand.rotation.y = Math.PI / 2;
  for (let row = 0; row < 5; row++) {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(52, 0.55, 2.2), row % 2 ? red : white);
    seat.position.set(0, 1.1 + row * 0.72, -row * 1.45);
    seat.castShadow = true;
    stand.add(seat);
  }
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(55, 0.55, 12), dark);
  canopy.position.set(0, 5.2, -4);
  stand.add(canopy);
  for (const x of [-25, 25]) {
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.45, 5, 0.45), steel);
    support.position.set(x, 2.5, -4);
    stand.add(support);
  }
  root.add(stand);

  // Pit garages and a small service forecourt.
  for (let i = 0; i < 4; i++) {
    const garage = new THREE.Group();
    garage.position.set(cx + r + 39, 0, cz - 66 + i * 34);
    const shell = new THREE.Mesh(new THREE.BoxGeometry(21, 6, 28), i % 2 ? white : steel);
    shell.position.y = 3;
    shell.castShadow = true;
    garage.add(shell);
    const opening = new THREE.Mesh(new THREE.PlaneGeometry(12, 4.5), dark);
    opening.position.set(-10.56, 2.45, 0);
    opening.rotation.y = -Math.PI / 2;
    garage.add(opening);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(23, 0.55, 30), red);
    roof.position.y = 6.2;
    garage.add(roof);
    root.add(garage);
  }

  // Trackside lights and marshal posts.
  const poleGeo = new THREE.CylinderGeometry(0.12, 0.18, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.Group();
    post.position.set(cx + Math.cos(a) * (r + 39), 0, cz + Math.sin(a) * (r + 39));
    const pole = new THREE.Mesh(poleGeo, steel);
    pole.position.y = 4;
    post.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.48, 10, 8), bulbMat);
    bulb.position.y = 8;
    post.add(bulb);
    root.add(post);
  }

  // Safety cones marking pit entry and exit.
  const coneGeo = new THREE.ConeGeometry(0.55, 1.5, 12);
  for (let i = 0; i < 12; i++) {
    const cone = new THREE.Mesh(coneGeo, safety);
    cone.position.set(cx + r + 20 + (i % 2) * 2.2, 0.75, cz - 88 + Math.floor(i / 2) * 2.8);
    root.add(cone);
  }

  scene.add(root);
  return root;
}
