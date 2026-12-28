// Crash sequence: the rider is thrown off, tumbles and slides while the bike drops on its side.
import * as THREE from "three";
import { createCrashBikeMotion, stepCrashBikeMotion } from "./crash-dynamics.mjs";

const RESPAWN_AT = 3.2;

export function createCrash({ scene, bikeRoot, bikePitchGroup, riderGroup, cam, ground, getRider, reseat }) {
  const flyer = new THREE.Group();
  flyer.rotation.order = "YXZ";
  const fade = document.getElementById("crashFade");
  const hips = new THREE.Vector3(), vel = new THREE.Vector3(), slide = new THREE.Vector3();
  const camBase = new THREE.Vector3(), look = new THREE.Vector3(), want = new THREE.Vector3();
  let active = false, t = 0, yaw = 0, spin = 0, side = 1, groundY = 0, bikeMotion = null;

  function start(impactSpeed, heading, impactNormal = null) {
    active = true; t = 0; yaw = heading;
    const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    if (impactNormal && Number.isFinite(impactNormal.x) && Number.isFinite(impactNormal.z) && Math.hypot(impactNormal.x, impactNormal.z) > 0.01) {
      const normal = new THREE.Vector3(impactNormal.x, 0, impactNormal.z).normalize();
      side = Math.sign(fwd.x * normal.z - fwd.z * normal.x) || 1;
    } else {
      side = Math.random() < 0.5 ? -1 : 1;
    }
    bikeMotion = createCrashBikeMotion(impactSpeed, side);
    groundY = bikeRoot.position.y - 0.08;
    const push = Math.min(Math.abs(impactSpeed), 32);
    vel.copy(fwd).multiplyScalar(2.5 + push * 0.22); vel.y = 4.5 + push * 0.09;
    slide.copy(fwd).multiplyScalar(-2.5).add(new THREE.Vector3(fwd.z, 0, -fwd.x).multiplyScalar(side * 2));
    spin = -(5 + push * 0.2);

    bikePitchGroup.rotation.x = 0;
    riderGroup.visible = true;
    getRider()?.flail(0);
    bikeRoot.updateMatrixWorld(true);
    const bone = getRider()?.group.getObjectByName("Hips");
    if (bone) bone.getWorldPosition(hips); else hips.copy(bikeRoot.position).y += 1;
    flyer.position.copy(hips);
    flyer.rotation.set(0, yaw, 0);
    scene.add(flyer);
    flyer.updateMatrixWorld(true);
    flyer.attach(riderGroup);
    camBase.copy(cam.position);
    look.copy(hips);
  }

  function update(dt) {
    t += dt;
    riderGroup.visible = true;
    // rider
    vel.y -= 15 * dt;
    flyer.position.addScaledVector(vel, dt);
    const rest = groundY + 0.22 + Math.abs(Math.cos(flyer.rotation.x)) * 0.7;
    const down = flyer.position.y <= rest;
    if (down) {
      flyer.position.y = rest;
      vel.y = vel.y < -3 ? -vel.y * 0.28 : 0;
      const drag = Math.exp(-2.8 * dt); vel.x *= drag; vel.z *= drag;
      spin *= Math.exp(-6 * dt);
      const flat = Math.round((flyer.rotation.x - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
      flyer.rotation.x = THREE.MathUtils.lerp(flyer.rotation.x, flat, 1 - Math.exp(-7 * dt));
    }
    flyer.rotation.x += spin * dt;
    flyer.rotation.z = Math.sin(t * 6) * 0.35 * Math.exp(-1.6 * t);
    getRider()?.flail(t);

    // bike
    bikeRoot.position.addScaledVector(slide, dt);
    slide.multiplyScalar(Math.exp(-2.2 * dt));
    const bikePose = stepCrashBikeMotion(bikeMotion, { dt, side });
    bikeRoot.rotation.z = bikePose.roll;
    bikeRoot.rotation.x = bikePose.pitch;
    bikeRoot.rotation.y += bikePose.yawVelocity * dt + side * slide.length() * 0.08 * dt;
    bikeRoot.position.y = ground(bikeRoot.position) + 0.3;

    // camera: pull out to the side and follow the fall, with a short shake on impact
    const angle = yaw + side * 0.75;
    want.copy(bikeRoot.position).lerp(flyer.position, 0.6);
    look.lerp(want, 1 - Math.exp(-9 * dt));
    want.x += Math.sin(angle) * 6.5; want.z += Math.cos(angle) * 6.5; want.y = groundY + 2.8;
    camBase.lerp(want, 1 - Math.exp(-4 * dt));
    const shake = 0.3 * Math.exp(-7 * t);
    cam.position.copy(camBase);
    cam.position.x += (Math.random() - 0.5) * shake;
    cam.position.y += (Math.random() - 0.5) * shake;
    cam.lookAt(look);

    fade.classList.toggle("show", t > RESPAWN_AT - 0.4);
    return t >= RESPAWN_AT;
  }

  function end() {
    if (!active) return;
    active = false;
    scene.remove(flyer);
    bikePitchGroup.add(riderGroup);
    riderGroup.position.set(0, 0, 0); riderGroup.quaternion.identity(); riderGroup.scale.setScalar(1);
    bikeRoot.rotation.z = 0;
    bikeRoot.rotation.x = 0;
    bikeMotion = null;
    reseat();
    fade.classList.remove("show");
  }

  return { start, update, end, get active() { return active; } };
}
