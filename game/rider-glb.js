// Seats a skinned human (facing +Z, metres) on a bike with two-bone IK.
import * as THREE from "three";

// Per bike, in the bike model's own space: hips, right-side grip and foot peg as [y, z] (x is fixed)
export const POSES = {
  "race-sport-bike": { hips: [0.97, -0.33], grip: [0.98, 0.38], peg: [0.42, -0.12] },
  "street-motorcycle": { hips: [0.93, -0.28], grip: [1.02, 0.36], peg: [0.42, -0.08] },
  "grand-touring-bike": { hips: [0.84, -0.24], grip: [0.98, 0.34], peg: [0.36, 0.06] },
  "cafe-racer": { hips: [0.92, -0.3], grip: [0.95, 0.42], peg: [0.4, -0.08] },
  "classic-cafe-racer": { hips: [0.9, -0.34], grip: [0.9, 0.3], peg: [0.38, -0.12] },
  cruiser: { hips: [0.76, -0.34], grip: [1.05, 0.24], peg: [0.36, 0.42] },
  chopper: { hips: [0.72, -0.5], grip: [1.14, 0.16], peg: [0.36, 0.66] },
  dirt: { hips: [1.02, -0.24], grip: [1.18, 0.34], peg: [0.45, -0.05] },
  scooter: { hips: [0.86, -0.3], grip: [1.04, 0.3], peg: [0.36, 0.16] }
};

// Colour each body part by the bone that moves it: leather jacket, riding
// trousers, gloves and boots. The face keeps its own colours.
const GEAR = [
  [/Hand|Thumb|Index|Middle|Ring|Little|Pinky/, 0x17181c],
  [/Foot|Toe/, 0x0d0e11],
  [/Hips|UpperLeg|LowerLeg/, 0x2b2f3a],
  [/Spine|Chest|Shoulder|UpperArm|LowerArm/, 0xd0141f]
];
function paintGear(mesh, jacket = GEAR[3][1]) {
  const { skinIndex, skinWeight } = mesh.geometry.attributes;
  if (!mesh.isSkinnedMesh || !skinIndex) return;
  const tones = GEAR.map(([, hex], i) => new THREE.Color(i === 3 ? jacket : hex)), plain = new THREE.Color(0xffffff);
  const colors = new Float32Array(skinIndex.count * 3);
  for (let i = 0; i < skinIndex.count; i++) {
    let best = 0;
    for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
    const name = mesh.skeleton.bones[skinIndex.getComponent(i, best)].name;
    const part = GEAR.findIndex(([pattern]) => pattern.test(name));
    (part < 0 ? plain : tones[part]).toArray(colors, i * 3);
  }
  mesh.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  mesh.material.vertexColors = true;
  mesh.material.needsUpdate = true;
}

const gearMaterial = (color, roughness = 0.45, metalness = 0.15) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

// A full-face helmet: shell, dark visor, chin guard, centre stripe and spoiler.
function buildHelmet() {
  const helmet = new THREE.Group();
  const paint = gearMaterial(0xc1121f, 0.18, 0.4), black = gearMaterial(0x101216, 0.5);
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.155, 28, 20), paint);
  shell.scale.set(1, 1.02, 1.12);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(0.159, 28, 12, Math.PI * 0.17, Math.PI * 0.66, Math.PI * 0.34, Math.PI * 0.27), gearMaterial(0x0b1220, 0.05, 0.9));
  visor.scale.copy(shell.scale);
  const chin = new THREE.Mesh(new THREE.TorusGeometry(0.118, 0.036, 10, 24, Math.PI), black);
  chin.rotation.x = Math.PI / 2; chin.position.set(0, -0.078, 0.045);
  const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.157, 0.012, 8, 32, Math.PI * 1.15), gearMaterial(0xf4f5f7, 0.3));
  stripe.rotation.y = Math.PI / 2; stripe.scale.set(1.12, 1.02, 1);
  const spoiler = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.07), black);
  spoiler.position.set(0, 0.035, -0.175); spoiler.rotation.x = 0.35;
  helmet.add(shell, visor, chin, stripe, spoiler);
  helmet.userData.paint = paint;
  return helmet;
}

// Armour pieces that sit on top of the clothing and follow one bone each.
function buildArmour(bone) {
  const black = gearMaterial(0x121317, 0.55), white = gearMaterial(0xe9ebef, 0.35), sole = gearMaterial(0x33363d, 0.8);
  const pieces = [];
  const piece = (name, geometry, material, offset) => {
    const target = bone(name);
    if (!target) return;
    pieces.push({ target, mesh: new THREE.Mesh(geometry, material), offset: new THREE.Vector3(...offset) });
  };
  const pad = (rx, ry, rz) => new THREE.SphereGeometry(1, 16, 12).scale(rx, ry, rz);
  for (const [side, x] of [["Left", 1], ["Right", -1]]) {
    piece(`${side}UpperArm`, pad(0.075, 0.055, 0.075), black, [x * 0.02, 0.015, 0]);
    piece(`${side}LowerArm`, pad(0.052, 0.052, 0.052), black, [x * 0.02, 0, -0.02]);
    piece(`${side}LowerLeg`, pad(0.06, 0.075, 0.05), black, [0, 0, 0.055]);
    piece(`${side}LowerLeg`, pad(0.032, 0.042, 0.022), white, [x * 0.045, 0, 0.085]);
    piece(`${side}Foot`, new THREE.CylinderGeometry(0.062, 0.07, 0.19, 14), black, [0, 0.07, 0]);
    piece(`${side}Foot`, new THREE.BoxGeometry(0.115, 0.075, 0.25), black, [0, -0.02, 0.06]);
    piece(`${side}Foot`, new THREE.BoxGeometry(0.125, 0.025, 0.265), sole, [0, -0.065, 0.06]);
  }
  // Low-profile vertical back protector: replaces the oversized round pad
  // and white bar that looked like a hole/attachment on the jacket.
  const backPlate = gearMaterial(0x171d28, 0.72, 0.08);
  const backAccent = gearMaterial(0x245a91, 0.48, 0.18);
  piece("Chest", new THREE.CapsuleGeometry(0.047, 0.19, 4, 12), backPlate, [0, 0.025, -0.155]);
  piece("Chest", new THREE.CapsuleGeometry(0.009, 0.14, 3, 8), backAccent, [0, 0.025, -0.204]);
  return pieces;
}

const pos = (o) => o.getWorldPosition(new THREE.Vector3());

function aim(bone, child, target) {
  const from = pos(child).sub(pos(bone)).normalize();
  const to = target.clone().sub(pos(bone)).normalize();
  const world = new THREE.Quaternion().setFromUnitVectors(from, to).multiply(bone.getWorldQuaternion(new THREE.Quaternion()));
  bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(world));
  bone.updateWorldMatrix(false, true);
}

function reach(upper, lower, end, target, pole) {
  const a = pos(upper);
  const l1 = a.distanceTo(pos(lower)), l2 = pos(lower).distanceTo(pos(end));
  const dir = target.clone().sub(a);
  const d = THREE.MathUtils.clamp(dir.length(), Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.005);
  dir.normalize();
  const cos = THREE.MathUtils.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const side = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
  const joint = a.clone().addScaledVector(dir, l1 * cos).addScaledVector(side, l1 * Math.sqrt(1 - cos * cos));
  aim(upper, lower, joint);
  aim(lower, end, target);
}

export function createGlbRider(model) {
  const bone = (n) => model.getObjectByName(n);
  const bones = ["Hips", "Spine", "Chest", "Neck", "Head", ...["Left", "Right"].flatMap((s) => ["UpperArm", "LowerArm", "Hand", "UpperLeg", "LowerLeg", "Foot"].map((p) => s + p))].map(bone);
  if (bones.some((b) => !b)) return null;
  const rest = bones.map((b) => b.quaternion.clone());
  let ridingPose = rest.map((q) => q.clone());
  let rideClock = 0;
  model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; paintGear(o); } });

  const helmet = buildHelmet();
  const armour = buildArmour(bone);

  const group = new THREE.Group();
  group.add(model);

  function setPose(p) {
    // pose in model space, then let the caller's transform apply
    const parent = group.parent;
    group.removeFromParent();
    group.position.set(0, 0, 0);
    group.quaternion.identity();
    group.scale.setScalar(1);
    helmet.removeFromParent();
    armour.forEach(({ mesh }) => mesh.removeFromParent());
    bones.forEach((b, i) => b.quaternion.copy(rest[i]));
    model.position.set(0, 0, 0);
    group.updateMatrixWorld(true);

    const [hips, spine, chest, neck, head] = bones;
    model.position.copy(new THREE.Vector3(0, p.hips[0], p.hips[1]).sub(pos(hips)));
    group.updateMatrixWorld(true);

    const grip = (s) => new THREE.Vector3(0.29 * s, p.grip[0], p.grip[1]);
    const armLen = pos(bone("LeftUpperArm")).distanceTo(pos(bone("LeftLowerArm"))) + pos(bone("LeftLowerArm")).distanceTo(pos(bone("LeftHand")));
    let lean = 0.3;
    for (; lean < 1.1; lean += 0.04) {
      spine.rotation.x = lean * 0.75;
      chest.rotation.x = lean * 0.25;
      group.updateMatrixWorld(true);
      if (pos(bone("LeftUpperArm")).distanceTo(grip(1)) <= armLen * 0.96) break;
    }
    neck.rotation.x = -lean * 0.45;
    head.rotation.x = -lean * 0.4;
    group.updateMatrixWorld(true);

    for (const [name, s] of [["Left", 1], ["Right", -1]]) {
      reach(bone(`${name}UpperArm`), bone(`${name}LowerArm`), bone(`${name}Hand`), grip(s), new THREE.Vector3(s * 0.6, -1, -0.3));
      reach(bone(`${name}UpperLeg`), bone(`${name}LowerLeg`), bone(`${name}Foot`), new THREE.Vector3(0.23 * s, p.peg[0], p.peg[1]), new THREE.Vector3(s * 0.25, 0.3, 1));
    }

    helmet.position.copy(pos(head)).add(new THREE.Vector3(0, 0.1, 0.03));
    helmet.quaternion.identity();
    group.add(helmet);
    group.updateMatrixWorld(true);
    head.attach(helmet);
    for (const { target, mesh, offset } of armour) {
      mesh.position.copy(pos(target)).add(offset);
      mesh.quaternion.identity();
      group.add(mesh);
      group.updateMatrixWorld(true);
      target.attach(mesh);
    }
    parent?.add(group);
    ridingPose = bones.map((b) => b.quaternion.clone());
  }

  // Subtle continuous riding motion layered over the fitted IK pose.
  // Reapply the fitted pose every frame so small rotations never accumulate.
  function updateRide({ lean = 0, speed = 0, steer = 0, braking = false, wheelie = 0, longitudinalAcceleration = 0, dt = 1 / 60 } = {}) {
    rideClock += dt;
    bones.forEach((b, i) => b.quaternion.copy(ridingPose[i]));

    const bank = THREE.MathUtils.clamp(lean, -0.55, 0.55);
    const pace = THREE.MathUtils.clamp(Math.abs(speed) / 55, 0, 1);
    const brake = braking ? 1 : 0;
    const lift = THREE.MathUtils.clamp(wheelie, 0, 0.55);
    const weightShift = THREE.MathUtils.clamp(-longitudinalAcceleration / 9.81, -0.16, 0.2);
    const bob = Math.sin(rideClock * (5 + pace * 8)) * (0.004 + pace * 0.009);

    bone("Spine").quaternion.multiply(new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-lift * 0.22 + weightShift * 0.22 + brake * 0.025 + bob, 0, -bank * 0.28)
    ));
    bone("Chest").quaternion.multiply(new THREE.Quaternion().setFromEuler(
      new THREE.Euler(-lift * 0.1 + weightShift * 0.12 + brake * 0.018, 0, -bank * 0.2)
    ));
    bone("Neck").quaternion.multiply(new THREE.Quaternion().setFromEuler(
      new THREE.Euler(lift * 0.08, 0, bank * 0.14)
    ));
    bone("Head").quaternion.multiply(new THREE.Quaternion().setFromEuler(
      new THREE.Euler(0, -bank * 0.06, bank * 0.05)
    ));

    const counterSteer = THREE.MathUtils.clamp(-steer * pace * 0.075, -0.075, 0.075);
    for (const side of ["Left", "Right"]) {
      const sideSign = side === "Left" ? 1 : -1;
      const armMotion = Math.sin(rideClock * 7 + (side === "Left" ? 0 : Math.PI)) * pace * 0.012;
      bone(side + "LowerArm").quaternion.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(0, counterSteer * sideSign, armMotion)
      ));
      // Small knee/ankle adjustments keep the lower body tucked around the pegs
      // as the rider leans, accelerates and brakes.
      bone(side + "UpperLeg").quaternion.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(weightShift * 0.1, 0, -bank * sideSign * 0.035)
      ));
      bone(side + "LowerLeg").quaternion.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(pace * 0.025 + brake * 0.018 + lift * 0.035, 0, bank * sideSign * 0.025)
      ));
      bone(side + "Foot").quaternion.multiply(new THREE.Quaternion().setFromEuler(
        new THREE.Euler(-lift * 0.018 + brake * 0.012, 0, -bank * sideSign * 0.012)
      ));
    }
    group.updateMatrixWorld(true);
  }

  // loose arms and legs while thrown off the bike
  function flail(t) {
    const settle = Math.exp(-1.3 * t);
    bones.forEach((b, i) => {
      b.quaternion.copy(rest[i]);
      if (!/Arm|Leg|Neck/.test(b.name)) return;
      const phase = i * 1.7, amp = (/Upper/.test(b.name) ? 0.9 : 0.5) * (0.25 + settle);
      b.rotateX(Math.sin(t * 9 + phase) * amp * 0.7);
      b.rotateZ(Math.cos(t * 7 + phase) * amp * 0.5);
    });
  }

  // Recolour the jacket and helmet to the rider's choice.
  const setGear = (jacket, helmetColour) => {
    model.traverse((o) => { if (o.isMesh && o.isSkinnedMesh) paintGear(o, jacket); });
    helmet.userData.paint.color.setHex(helmetColour);
  };
  return { group, head: bones[4], setGear, setPose, updateRide, flail };
}
