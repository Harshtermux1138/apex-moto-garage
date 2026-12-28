import * as THREE from "three";
import { buildBike, buildRider } from "./models.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { calculateLeanAngle } from "./motorcycle-dynamics.mjs";
import { getRacePosition, getRivalTimes } from "./race-ai.mjs";

export function createRaceSystem(scene, { track, onToast, onFinish, getBikeModel = () => "race-sport-bike" }) {
  const v = (x, z) => new THREE.Vector3(x, 0.5, z);
  const ROUTES = [
    { id: "highway", name: "Highway Sprint", color: 0x38bdf8, start: v(0, -225), medals: [11.5, 14, 19], reward: 1500,
      cps: [v(0, -360), v(0, -520), v(0, -660)] },
    { id: "circuit", name: "Circuit Lap", color: 0xf97316, start: v(track.cx + track.r, track.cz), medals: [19, 25, 35], reward: 2200,
      cps: [v(track.cx, track.cz + track.r), v(track.cx - track.r, track.cz), v(track.cx, track.cz - track.r), v(track.cx + track.r, track.cz)] },
    { id: "city", name: "City Dash", color: 0xa855f7, start: v(-55, 40), medals: [22, 29, 40], reward: 2600,
      cps: [v(-123, 40), v(-123, -41), v(0, -41), v(123, -41), v(123, 40), v(55, 40)] }
  ];
  const ringGeo = new THREE.TorusGeometry(9, 0.65, 12, 32);
  function ring(color, opacity) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = Math.PI / 2; scene.add(m); return m;
  }
  const gates = ROUTES.map((r) => { const g = ring(r.color, 0.45); g.position.set(r.start.x, 0.4, r.start.z); return g; });
  const marker = ring(0xfde047, 1); marker.visible = false;
  const loader = new GLTFLoader(), bikeTemplates = new Map(), loadingBikes = new Set();
  const rivalColors = [0x38bdf8, 0xf97316, 0xa855f7];
  let route = null, idx = 0, elapsed = 0, armed = true, rivals = [], rivalTimes = [], path = null;
  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  function disposeMeshes(root) {
    root.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry?.dispose?.();
      for (const material of (Array.isArray(node.material) ? node.material : [node.material])) material?.dispose?.();
    });
  }
  function installBike(rival, template) {
    if (!rival.usingTemplate) disposeMeshes(rival.bikeHolder);
    rival.bikeHolder.clear();
    const clone = template.clone(true), wheels = [];
    clone.traverse((node) => {
      if (node.isMesh) { node.castShadow = false; node.receiveShadow = false; }
      if (node.isMesh && /^Wheel_(Front|Rear)$/.test(node.name)) wheels.push(node);
    });
    clone.scale.setScalar(1.1); clone.rotation.y = Math.PI;
    rival.bikeHolder.add(clone); rival.wheels = wheels; rival.usingTemplate = true;
  }

  function requestBike(rival) {
    const name = String(getBikeModel() || "race-sport-bike");
    rival.modelName = name;
    const cached = bikeTemplates.get(name);
    if (cached) { installBike(rival, cached); return; }
    if (loadingBikes.has(name)) return;
    loadingBikes.add(name);
    loader.load(`./glbs/${name}.glb`, (gltf) => {
      const template = gltf.scene;
      const remove = [];
      template.traverse((node) => { if (/_LOD[1-9]|^Puff|^Side_Stand/.test(node.name)) remove.push(node); });
      remove.forEach((node) => node.removeFromParent());
      bikeTemplates.set(name, template); loadingBikes.delete(name);
      for (const racer of rivals) if (racer.modelName === name) installBike(racer, template);
    }, undefined, () => loadingBikes.delete(name));
  }

  function makeRival(color, offset) {
    const root = new THREE.Group(), bikeHolder = new THREE.Group();
    const bike = buildBike(color), rider = buildRider().rider, wheels = [];
    bike.traverse((node) => { if (node.userData.spin) wheels.push(node); });
    bikeHolder.add(bike); root.add(bikeHolder, rider); scene.add(root);
    const racer = { root, bikeHolder, wheels, rider, offset, modelName: "", usingTemplate: false, targetYaw: 0, previousYaw: 0, lean: 0, speed: 0, finishTime: 0, progress: 0 };
    requestBike(racer);
    return racer;
  }

  function startRivals(selectedRoute) {
    const points = [selectedRoute.start.clone(), ...selectedRoute.cps.map((p) => p.clone())];
    path = new THREE.CatmullRomCurve3(points, false, "centripetal");
    rivalTimes = getRivalTimes(selectedRoute.medals);
    rivals = rivalTimes.map((time, i) => {
      const racer = makeRival(rivalColors[i], (i - 1) * 2.5);
      racer.finishTime = time; return racer;
    });
  }

  function updateRivals(dt) {
    if (!path) return;
    for (const racer of rivals) {
      racer.progress = clamp(elapsed / racer.finishTime, 0, 1);
      const point = path.getPointAt(racer.progress), tangent = path.getTangentAt(racer.progress);
      const nextYaw = Math.atan2(-tangent.x, -tangent.z);
      const yawRate = dt > 0 ? Math.atan2(Math.sin(nextYaw - racer.previousYaw), Math.cos(nextYaw - racer.previousYaw)) / dt : 0;
      racer.speed = path.getLength() / racer.finishTime;
      racer.root.position.set(point.x + racer.offset, 0, point.z);
      racer.root.rotation.y = nextYaw;
      racer.root.rotation.z = calculateLeanAngle({ speed: racer.speed, yawRate });
      racer.previousYaw = nextYaw;
      for (const wheel of racer.wheels) wheel.rotateX((racer.speed * dt) / 0.35);
    }
  }

  function playerProgress(pos, dist) {
    const start = idx === 0 ? route.start : route.cps[idx - 1];
    const length = Math.max(1, flat(start, route.cps[idx]));
    const fraction = clamp(1 - dist / length, 0, 1);
    return clamp((idx + fraction) / route.cps.length, 0, 1);
  }

  function end() {
    route = null; armed = false; marker.visible = false; gates.forEach((g) => (g.visible = true));
    for (const racer of rivals) {
      if (!racer.usingTemplate) disposeMeshes(racer.bikeHolder);
      disposeMeshes(racer.rider);
      scene.remove(racer.root);
    }
    rivals = []; rivalTimes = []; path = null;
  }
  function cancelRoute(msg = "RACE CANCELLED") { if (!route) return; end(); onToast(msg, "#f87171"); }

  function update(dt, pos) {
    if (!route) {
      const near = ROUTES.find((r) => flat(pos, r.start) < 9);
      if (!near) armed = true;
      else if (armed) {
        route = near; idx = 0; elapsed = 0; marker.visible = true;
        marker.position.set(route.cps[0].x, 0.6, route.cps[0].z); gates.forEach((g) => (g.visible = false));
        startRivals(route); onToast(`${route.name} · 3 RIVALS GO!`, "#38bdf8");
      }
      return { active: false, hudText: "" };
    }
    elapsed += dt; marker.rotation.z += dt * 1.8; updateRivals(dt);
    let dist = flat(pos, route.cps[idx]);
    if (dist < 14) {
      idx += 1;
      if (idx >= route.cps.length) {
        const done = route, time = elapsed, position = getRacePosition(1, elapsed, rivalTimes);
        end();
        const medalIndex = done.medals.findIndex((t) => time <= t);
        onFinish({ id: done.id, name: done.name, time, position, medal: ["GOLD", "SILVER", "BRONZE"][medalIndex] || null, reward: Math.round(done.reward * [1.5, 1.25, 1.1, 1].at(medalIndex)) });
        return { active: false, hudText: "" };
      }
      onToast(`CP ${idx}/${route.cps.length}`, "#38bdf8");
      marker.position.set(route.cps[idx].x, 0.6, route.cps[idx].z);
      dist = flat(pos, route.cps[idx]);
    }
    const progress = playerProgress(pos, dist);
    const position = getRacePosition(progress, elapsed, rivalTimes);
    return { active: true, hudText: `${route.name} ${idx + 1}/${route.cps.length} · ${Math.round(dist)}m · ${elapsed.toFixed(1)}s · POS ${position}/4` };
  }
  return { update, cancelRoute, routes: ROUTES };
}
