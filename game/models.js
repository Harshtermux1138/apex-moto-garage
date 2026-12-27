// Code-built models: rider, sport bike and traffic cars. Forward is -Z.
import * as THREE from "three";

const std = (color, roughness = 0.5, metalness = 0.2) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function add(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

// Rounded limb between two points
function limb(parent, a, b, radius, mat) {
  const dir = b.clone().sub(a);
  const m = add(parent, new THREE.CapsuleGeometry(radius, dir.length(), 4, 10), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
  return m;
}

export function buildRider() {
  const rider = new THREE.Group();
  const jacket = std(0x1b2436, 0.6), accent = std(0xdc2626, 0.45), pants = std(0x111318, 0.75);
  const leather = std(0x0a0a0c, 0.4), skin = std(0xc68a62, 0.7, 0);

  limb(rider, V(0, 0.98, 0.3), V(0, 1.3, -0.02), 0.15, jacket); // torso
  limb(rider, V(0, 1.22, 0.14), V(0, 1.33, 0.02), 0.12, accent); // back protector
  limb(rider, V(-0.09, 0.95, 0.32), V(0.09, 0.95, 0.32), 0.11, pants); // hips
  for (const s of [-1, 1]) {
    const shoulder = V(0.2 * s, 1.3, -0.02), elbow = V(0.29 * s, 1.11, -0.24), hand = V(0.27 * s, 1.02, -0.5);
    limb(rider, shoulder, elbow, 0.062, jacket);
    limb(rider, elbow, hand, 0.052, jacket);
    add(rider, new THREE.SphereGeometry(0.06, 10, 8), leather, hand.x, hand.y, hand.z);
    add(rider, new THREE.SphereGeometry(0.085, 12, 10), accent, shoulder.x, shoulder.y, shoulder.z);
    const hip = V(0.12 * s, 0.95, 0.3), knee = V(0.25 * s, 0.82, -0.14), ankle = V(0.24 * s, 0.46, 0.16);
    limb(rider, hip, knee, 0.085, pants);
    limb(rider, knee, ankle, 0.062, pants);
    limb(rider, ankle, V(0.24 * s, 0.41, 0.02), 0.058, leather); // boot
  }
  limb(rider, V(0, 1.34, -0.04), V(0, 1.42, -0.09), 0.055, skin); // neck

  const head = new THREE.Group();
  head.position.set(0, 1.5, -0.13);
  const shell = add(head, new THREE.SphereGeometry(0.155, 24, 18), std(0xf1f5f9, 0.18, 0.35));
  shell.scale.set(1, 0.98, 1.1);
  const visor = add(head, new THREE.SphereGeometry(0.159, 24, 12, Math.PI * 1.17, Math.PI * 0.66, Math.PI * 0.34, Math.PI * 0.27), std(0x0b1220, 0.05, 0.9));
  visor.scale.copy(shell.scale);
  add(head, new THREE.BoxGeometry(0.035, 0.02, 0.24), accent, 0, 0.152, 0.01); // stripe
  rider.add(head);
  return { rider, head };
}

function wheel(name, z) {
  const w = new THREE.Group();
  w.name = name;
  w.position.set(0, 0.37, z);
  w.userData.spin = true;
  const rubber = std(0x0b0c0e, 0.92, 0), alloy = std(0x9ca3af, 0.3, 0.9), steel = std(0xd1d5db, 0.35, 0.9);
  add(w, new THREE.TorusGeometry(0.28, 0.09, 14, 36), rubber).rotation.y = Math.PI / 2;
  add(w, new THREE.TorusGeometry(0.205, 0.022, 8, 36), alloy).rotation.y = Math.PI / 2;
  add(w, new THREE.CylinderGeometry(0.055, 0.055, 0.17, 14), alloy).rotation.z = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    add(w, new THREE.BoxGeometry(0.035, 0.19, 0.04), alloy, 0, Math.cos(a) * 0.115, Math.sin(a) * 0.115).rotation.x = a;
  }
  for (const x of [-0.07, 0.07]) add(w, new THREE.TorusGeometry(0.12, 0.012, 6, 28), steel, x, 0, 0).rotation.y = Math.PI / 2; // brake discs
  return w;
}

export function buildBike(color) {
  const bike = new THREE.Group();
  const paint = std(color, 0.2, 0.65), black = std(0x0d0f13, 0.55, 0.4), metal = std(0x6b7280, 0.3, 0.9), gold = std(0xb8892b, 0.3, 0.9);
  const panel = (geo, x, y, z, sx, sy, sz) => {
    const m = add(bike, geo, paint, x, y, z);
    m.scale.set(sx, sy, sz);
    m.userData.paint = true;
    return m;
  };
  bike.add(wheel("front_wheel", -0.78), wheel("rear_wheel", 0.74));
  const ball = new THREE.SphereGeometry(1, 24, 18);
  panel(ball, 0, 0.9, -0.14, 0.21, 0.17, 0.36); // tank
  panel(ball, 0, 0.92, -0.67, 0.2, 0.19, 0.25); // nose fairing
  panel(ball, 0, 0.64, -0.3, 0.19, 0.27, 0.42); // side fairing
  panel(ball, 0, 0.92, 0.64, 0.12, 0.1, 0.34); // tail
  add(bike, new THREE.BoxGeometry(0.24, 0.07, 0.5), black, 0, 0.91, 0.28); // seat
  add(bike, new THREE.BoxGeometry(0.3, 0.3, 0.5), metal, 0, 0.5, -0.02); // engine
  add(bike, new THREE.BoxGeometry(0.34, 0.06, 0.4), black, 0, 0.34, -0.02);
  const screen = add(bike, ball, new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.65 }), 0, 1.08, -0.66);
  screen.scale.set(0.13, 0.1, 0.11);
  add(bike, new THREE.BoxGeometry(0.19, 0.055, 0.03), new THREE.MeshBasicMaterial({ color: 0xfffbeb }), 0, 0.92, -0.925); // headlamp
  add(bike, new THREE.BoxGeometry(0.11, 0.04, 0.03), new THREE.MeshBasicMaterial({ color: 0xff2a2a }), 0, 0.93, 0.985); // tail lamp
  for (const s of [-1, 1]) {
    limb(bike, V(0.1 * s, 0.37, -0.78), V(0.1 * s, 1.0, -0.53), 0.028, gold); // fork
    limb(bike, V(0.09 * s, 0.37, 0.74), V(0.11 * s, 0.58, 0.14), 0.03, metal); // swingarm
    limb(bike, V(0.12 * s, 0.6, 0.1), V(0.08 * s, 0.9, 0.6), 0.022, black); // subframe
    limb(bike, V(0.08 * s, 1.0, -0.52), V(0.31 * s, 1.01, -0.5), 0.022, black); // handlebar
    limb(bike, V(0.3 * s, 1.02, -0.52), V(0.36 * s, 1.14, -0.56), 0.008, black);
    add(bike, new THREE.BoxGeometry(0.1, 0.055, 0.03), black, 0.37 * s, 1.16, -0.56); // mirror
  }
  limb(bike, V(0.17, 0.4, -0.2), V(0.19, 0.5, 0.55), 0.035, metal); // exhaust pipe
  limb(bike, V(0.19, 0.5, 0.55), V(0.2, 0.6, 0.9), 0.072, black); // silencer
  return bike;
}

export function buildCar(color) {
  const car = new THREE.Group();
  const paint = std(color, 0.25, 0.65), glass = std(0x0f1b2d, 0.08, 0.9), rubber = std(0x0b0c0e, 0.9, 0), alloy = std(0x9ca3af, 0.3, 0.9);
  const profile = (pts, width, mat) => {
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.07, bevelSegments: 3 });
    geo.translate(0, 0, -width / 2);
    geo.rotateY(-Math.PI / 2);
    add(car, geo, mat);
  };
  // Shapes are drawn around y = 0 at the group's origin, 0.75 m above the road
  profile([[-2.15, -0.45], [2.15, -0.45], [2.15, 0.08], [1.55, 0.14], [-1.15, 0.08], [-2.1, -0.1]], 1.85, paint);
  profile([[-1.0, 0.12], [-0.35, 0.62], [0.8, 0.62], [1.5, 0.16]], 1.6, glass);
  add(car, new THREE.BoxGeometry(1.62, 0.07, 1.1), paint, 0, 0.7, 0.22); // roof
  for (const x of [-0.9, 0.9]) for (const z of [-1.35, 1.35]) {
    add(car, new THREE.CylinderGeometry(0.36, 0.36, 0.28, 20), rubber, x, -0.39, z).rotation.z = Math.PI / 2;
    add(car, new THREE.CylinderGeometry(0.21, 0.21, 0.3, 14), alloy, x, -0.39, z).rotation.z = Math.PI / 2;
  }
  for (const x of [-0.6, 0.6]) {
    add(car, new THREE.BoxGeometry(0.34, 0.12, 0.05), new THREE.MeshBasicMaterial({ color: 0xfffbeb }), x, -0.1, -2.2);
    add(car, new THREE.BoxGeometry(0.34, 0.1, 0.05), new THREE.MeshBasicMaterial({ color: 0xff2a2a }), x, -0.02, 2.22);
  }
  return car;
}
