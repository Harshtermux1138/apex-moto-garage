// Leave the parked bike: walk the city on foot or fly a camera drone.
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { createContactShadow } from "./contact-shadow.mjs";

const WALK = 2.2, RUN = 6, DRONE = 18, CLIMB = 10;
// The drone turns back before the edge of the city model.
const LIMIT = 430;

export function createExplore({ scene, camera, world, bike, getBikeYaw, onToast, onEnter, onExit }) {
  let mode = "ride", yaw = 0, pitch = 0.25, avatar = null, mixer = null, actions = {}, current = "";
  const position = new THREE.Vector3(), walker = new THREE.Vector3(), checked = new THREE.Vector3();
  const move = { x: 0, y: 0 }, held = new Set();
  let stickId = null, lookId = null, lastX = 0, lastY = 0, onFoot = false;

  const ui = document.createElement("div");
  ui.id = "exploreUi";
  ui.innerHTML = `<div class="x-look"></div>
    <div class="x-stick"><div class="x-knob"></div></div>
    <div class="x-actions">
      <button type="button" data-hold="up">▲ UP</button>
      <button type="button" data-hold="down">▼ DOWN</button>
      <button type="button" data-hold="run">RUN</button>
      <button type="button" data-go="swap">DRONE</button>
      <button type="button" data-go="ride">BACK TO BIKE</button>
    </div>`;
  document.body.appendChild(ui);
  const look = ui.querySelector(".x-look"), stick = ui.querySelector(".x-stick"), knob = ui.querySelector(".x-knob");
  const swap = ui.querySelector('[data-go="swap"]');

  function steer(e) {
    const r = stick.getBoundingClientRect(), max = r.width / 2;
    let dx = e.clientX - (r.left + max), dy = e.clientY - (r.top + max);
    const d = Math.hypot(dx, dy);
    if (d > max) { dx *= max / d; dy *= max / d; }
    move.x = dx / max; move.y = dy / max;
    knob.style.transform = `translate(${dx}px,${dy}px)`;
  }
  function release(e) {
    if (e.pointerId === stickId) { stickId = null; move.x = move.y = 0; knob.style.transform = ""; }
    if (e.pointerId === lookId) lookId = null;
    held.delete(e.target?.dataset?.hold);
  }
  stick.addEventListener("pointerdown", (e) => { e.preventDefault(); stickId = e.pointerId; steer(e); });
  look.addEventListener("pointerdown", (e) => { lookId = e.pointerId; lastX = e.clientX; lastY = e.clientY; });
  addEventListener("pointermove", (e) => {
    if (e.pointerId === stickId) steer(e);
    if (e.pointerId !== lookId) return;
    yaw -= (e.clientX - lastX) * 0.007;
    pitch = THREE.MathUtils.clamp(pitch + (e.clientY - lastY) * 0.005, -0.6, 1.35);
    lastX = e.clientX; lastY = e.clientY;
  });
  addEventListener("pointerup", release); addEventListener("pointercancel", release);
  for (const button of ui.querySelectorAll("[data-hold]")) {
    button.addEventListener("pointerdown", (e) => { e.preventDefault(); held.add(button.dataset.hold); });
    for (const type of ["pointerup", "pointercancel", "pointerleave"]) button.addEventListener(type, () => held.delete(button.dataset.hold));
  }
  ui.addEventListener("contextmenu", (e) => e.preventDefault());

  function loadAvatar() {
    if (avatar) return;
    avatar = new THREE.Group();
    const shadow = createContactShadow(0.9, 0.9);
    shadow.position.y = 0.012;
    avatar.add(shadow);
    scene.add(avatar);
    new GLTFLoader().load("./glbs/mint-animated-realistic-human.glb", (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const scale = 1.76 / Math.max(0.01, box.max.y - box.min.y);
      model.scale.setScalar(scale);
      model.position.y = -box.min.y * scale;
      model.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
      avatar.add(model);
      mixer = new THREE.AnimationMixer(model);
      for (const [key, name] of [["idle", "idle-subtle"], ["walk", "walk"], ["run", "sprint"]]) {
        const clip = gltf.animations.find((a) => a.name === name);
        if (!clip) continue;
        // Play in place: the game moves the body, so drop any hip travel.
        for (const track of clip.tracks) {
          if (!/Hips\.position$/.test(track.name)) continue;
          for (let i = 0; i < track.values.length; i += 3) { track.values[i] = track.values[0]; track.values[i + 2] = track.values[2]; }
        }
        actions[key] = mixer.clipAction(clip);
      }
      play("idle");
    }, undefined, () => onToast("WALKER MODEL DID NOT LOAD", "#f87171"));
  }
  function play(name) {
    if (current === name || !actions[name]) return;
    actions[current]?.fadeOut(0.18);
    actions[name].reset().fadeIn(0.18).play();
    current = name;
  }

  function setMode(next) {
    mode = next;
    held.clear(); move.x = move.y = 0; knob.style.transform = ""; stickId = lookId = null;
    document.body.classList.toggle("exploring", mode !== "ride");
    document.body.classList.toggle("flying", mode === "drone");
    swap.textContent = mode === "drone" ? "WALK" : "DRONE";
    if (avatar) avatar.visible = onFoot;
  }
  function stepOff() {
    // Stand beside the bike, on whichever side has room.
    const h = getBikeYaw();
    for (const side of [1.1, -1.1]) {
      const x = bike.position.x + Math.cos(h) * side, z = bike.position.z - Math.sin(h) * side;
      const y = world.getRoadHeight(x, z, bike.position.y);
      if (y !== null) { walker.set(x, y, z); break; }
      walker.copy(bike.position);
    }
    checked.copy(walker);
    yaw = h; pitch = 0.2; onFoot = true;
    loadAvatar();
    avatar.position.copy(walker);
    avatar.rotation.y = h + Math.PI;
  }
  function walk() {
    if (mode === "ride") onEnter();
    if (!onFoot) stepOff(); else yaw = avatar.rotation.y - Math.PI;
    pitch = 0.2;
    setMode("foot");
    onToast("ON FOOT", "#38bdf8");
  }
  function fly() {
    if (mode === "ride") onEnter();
    const from = onFoot ? walker : bike.position;
    if (mode === "ride") yaw = getBikeYaw();
    position.set(from.x, from.y + 14, from.z);
    pitch = 0.45;
    setMode("drone");
    onToast("DRONE CAMERA", "#38bdf8");
  }
  function ride() {
    onFoot = false;
    setMode("ride");
    onExit();
    onToast("BACK ON THE BIKE", "#4ade80");
  }
  swap.addEventListener("click", () => (mode === "drone" ? walk() : fly()));
  ui.querySelector('[data-go="ride"]').addEventListener("click", ride);

  function update(dt) {
    const step = Math.min(dt, 0.1);
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
    const forward = -move.y, side = move.x, amount = Math.min(1, Math.hypot(forward, side));
    if (mode === "foot") {
      const speed = held.has("run") ? RUN : WALK;
      if (amount > 0.12) {
        const x = walker.x + (fx * forward + rx * side) * speed * step;
        const z = walker.z + (fz * forward + rz * side) * speed * step;
        const y = world.getRoadHeight(x, z, walker.y);
        if (y !== null && Math.abs(y - walker.y) < 1.5) {
          avatar.rotation.y = Math.atan2(x - walker.x, z - walker.z);
          walker.set(x, y, z);
          // The wall test ignores tiny steps, so check once enough ground is covered.
          if (Math.hypot(walker.x - checked.x, walker.z - checked.z) > 0.08) {
            const hit = world.resolveCityCollision(walker.x, walker.z, checked.x, checked.z, 0.32, walker.y);
            if (hit.collided) { walker.x = hit.x; walker.z = hit.z; }
            checked.copy(walker);
          }
        }
      }
      play(amount > 0.12 ? (speed === RUN ? "run" : "walk") : "idle");
      mixer?.update(step);
      avatar.position.copy(walker);
      position.copy(walker);
      const back = 3.8 * Math.cos(pitch);
      camera.position.set(walker.x - fx * back, walker.y + 1.55 + Math.sin(pitch) * 3.8, walker.z - fz * back);
      camera.lookAt(walker.x, walker.y + 1.35, walker.z);
    } else {
      position.x = THREE.MathUtils.clamp(position.x + (fx * forward + rx * side) * DRONE * step, -LIMIT, LIMIT);
      position.z = THREE.MathUtils.clamp(position.z + (fz * forward + rz * side) * DRONE * step, -LIMIT, LIMIT);
      position.y += ((held.has("up") ? 1 : 0) - (held.has("down") ? 1 : 0)) * CLIMB * step;
      const ground = world.getRoadHeight(position.x, position.z, null) ?? 0;
      position.y = THREE.MathUtils.clamp(position.y, ground + 2, 220);
      camera.position.copy(position);
      camera.lookAt(position.x + fx * Math.cos(pitch), position.y - Math.sin(pitch), position.z + fz * Math.cos(pitch));
    }
  }

  return {
    walk, fly, ride, update, position,
    get active() { return mode !== "ride"; },
    get mode() { return mode; },
    get onFoot() { return onFoot; },
    get heading() { return yaw; }
  };
}
