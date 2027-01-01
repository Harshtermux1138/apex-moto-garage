import * as THREE from "three";
import { buildBike, buildRider } from "./models.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { calculateLeanAngle } from "./motorcycle-dynamics.mjs";
import { getRacePosition, getRivalTimes } from "./race-ai.mjs";
import { buildCourse, courseMedals } from "./race-tracks.mjs";

// Los Angeles streets sit on a grid turned from the map axes. `t` runs up the
// spawn street and `u` across it, both in metres from the spawn point.
const losAngelesPoint = (t, u) => {
  const s = Math.sin(0.664), c = Math.cos(0.664);
  return [-9 + s * t + c * u, -2.5 - c * t + s * u];
};

function routesFor(mapId, track) {
  const v = ([x, z]) => new THREE.Vector3(x, 0.5, z);
  const make = (id, name, color, start, medals, reward, cps) =>
    ({ id, name, color, start: v(start), medals, reward, cps: cps.map(v) });
  if (mapId === "los-angeles") {
    const P = losAngelesPoint;
    return [
      make("highway", "Highway Sprint", 0x38bdf8, P(-90, 123), [11, 14, 19], 1500, [P(20, 123), P(130, 123), P(240, 123)]),
      make("circuit", "Circuit Lap", 0xf97316, P(0, -253), [44, 55, 72], 2200,
        [P(99, -253), P(99, 123), P(-102, 123), P(-102, -253), P(0, -253)]),
      make("city", "City Dash", 0xa855f7, P(50, -3), [27, 33, 44], 2600,
        [P(99, -3), P(99, 123), P(-102, 123), P(-102, -3), P(50, -3)])
    ];
  }
  const northport = mapId === "northport";
  return [
    northport
      ? make("highway", "Highway Sprint", 0x38bdf8, [0, -60], [11, 14, 19], 1500, [[0, -190], [0, -320], [0, -450]])
      : make("highway", "Highway Sprint", 0x38bdf8, [0, -225], [11.5, 14, 19], 1500, [[0, -360], [0, -520], [0, -660]]),
    make("circuit", "Circuit Lap", 0xf97316, [track.cx + track.r, track.cz], [19, 25, 35], 2200,
      [[track.cx, track.cz + track.r], [track.cx - track.r, track.cz], [track.cx, track.cz - track.r], [track.cx + track.r, track.cz]]),
    northport
      ? make("city", "City Dash", 0xa855f7, [-55, 42], [22, 29, 40], 2600, [[-123, 42], [-123, -18], [0, -18], [123, -18], [123, 42], [55, 42]])
      : make("city", "City Dash", 0xa855f7, [-55, 40], [22, 29, 40], 2600, [[-123, 40], [-123, -41], [0, -41], [123, -41], [123, 40], [55, 40]])
  ];
}

export function createRaceSystem(scene, { track, onToast, onFinish, getBikeModel = () => "race-sport-bike", mapId = "procedural-mega-city", groundHeight = () => null, onEnter = () => {}, onLeave = () => {} }) {
  // The map gate keeps its place; the race itself runs on that route's own track.
  const ROUTES = routesFor(mapId, track).map((r) => {
    const course = buildCourse(r.id);
    return { ...r, record: `${r.id}-track`, track: course.title, medals: courseMedals(course) };
  });
  const ringGeo = new THREE.TorusGeometry(9, 0.65, 12, 32);
  function ring(color, opacity) {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity }));
    m.rotation.x = Math.PI / 2; scene.add(m); return m;
  }
  const gates = ROUTES.map((r) => { const g = ring(r.color, 0.45); g.position.set(r.start.x, 0.4, r.start.z); return g; });
  const marker = ring(0xfde047, 1); marker.visible = false; marker.userData.keepInTrack = true;
  let gatesPlaced = false, placeTimer = 0;
  const heightAt = (x, z, fromY = 1000) => groundHeight(x, z, fromY) ?? 0;
  // The city model loads after this system is created, so gates settle onto the
  // street as soon as its height can be read.
  function placeGates(dt) {
    if (gatesPlaced || (placeTimer -= dt) > 0) return;
    placeTimer = 1;
    gatesPlaced = ROUTES.every((r, i) => {
      const y = groundHeight(r.start.x, r.start.z, 1000);
      if (y !== null && y !== undefined) gates[i].position.y = y + 0.4;
      return y !== null && y !== undefined;
    });
  }
  const showMarker = (p) => marker.position.set(p.x, heightAt(p.x, p.z) + 0.6, p.z);
  const loader = new GLTFLoader(), bikeTemplates = new Map(), loadingBikes = new Set();
  const rivalColors = [0x38bdf8, 0xf97316, 0xa855f7];
  let route = null, idx = 0, elapsed = 0, armed = true, offered = null, rivals = [], rivalTimes = [], path = null;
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
    bikeHolder.add(bike); root.add(bikeHolder, rider); root.userData.keepInTrack = true; scene.add(root);
    const racer = { root, bikeHolder, wheels, rider, offset, modelName: "", usingTemplate: false, targetYaw: 0, previousYaw: 0, lean: 0, speed: 0, finishTime: 0, progress: 0 };
    requestBike(racer);
    return racer;
  }

  function startRivals(selectedRoute) {
    const course = buildCourse(selectedRoute.id);
    const vector = (p) => new THREE.Vector3(p.x, 0, p.z);
    // Rivals follow the centre line, lap after lap.
    path = {
      getLength: () => course.total - 14,
      getPointAt: (u) => vector(course.at(14 + u * (course.total - 14))),
      getTangentAt: (u) => { const p = course.at(14 + u * (course.total - 14)); return new THREE.Vector3(p.tx, 0, p.tz); }
    };
    rivalTimes = getRivalTimes(selectedRoute.medals);
    rivals = rivalTimes.map((time, i) => {
      const racer = makeRival(rivalColors[i], (i - 1) * 2.5);
      racer.finishTime = time; return racer;
    });
  }

  function updateRivals(dt) {
    if (!path) return;
    for (const racer of rivals) {
      racer.progress = clamp(Math.max(0, elapsed) / racer.finishTime, 0, 1);
      const point = path.getPointAt(racer.progress), tangent = path.getTangentAt(racer.progress);
      const nextYaw = Math.atan2(-tangent.x, -tangent.z);
      const yawRate = dt > 0 ? Math.atan2(Math.sin(nextYaw - racer.previousYaw), Math.cos(nextYaw - racer.previousYaw)) / dt : 0;
      racer.speed = elapsed < 0 ? 0 : path.getLength() / racer.finishTime;
      const x = point.x - tangent.z * racer.offset, z = point.z + tangent.x * racer.offset;
      // Start the height probe just above the rival so it stays on its own deck.
      racer.y = heightAt(x, z, racer.y === undefined ? 1000 : racer.y + 2);
      racer.root.position.set(x, racer.y, z);
      racer.root.rotation.y = nextYaw;
      racer.root.rotation.z = calculateLeanAngle({ speed: racer.speed, yawRate });
      racer.previousYaw = nextYaw;
      for (const wheel of racer.wheels) wheel.rotateX(Math.min(0.45, (racer.speed * dt) / 0.35));
    }
  }

  function playerProgress(pos, dist) {
    const start = idx === 0 ? route.start : route.cps[idx - 1];
    const length = Math.max(1, flat(start, route.cps[idx]));
    const fraction = clamp(1 - dist / length, 0, 1);
    return clamp((idx + fraction) / route.cps.length, 0, 1);
  }

  function end() {
    route = null; armed = false; marker.visible = false;
    onLeave(); gates.forEach((g) => (g.visible = true));
    for (const racer of rivals) {
      if (!racer.usingTemplate) disposeMeshes(racer.bikeHolder);
      disposeMeshes(racer.rider);
      scene.remove(racer.root);
    }
    rivals = []; rivalTimes = []; path = null;
  }
  function cancelRoute(msg = "RACE CANCELLED") { if (!route) return; end(); onToast(msg, "#f87171"); }

  // Riding into a gate only offers the race; the player presses Start.
  function start(id) {
    const chosen = ROUTES.find((r) => r.id === id);
    if (route || !chosen) return false;
    const course = buildCourse(chosen.id);
    route = { ...chosen, start: new THREE.Vector3(course.at(14).x, 0.5, course.at(14).z), cps: course.checkpoints.map((p) => new THREE.Vector3(p.x, 0.5, p.z)) };
    offered = null; idx = 0; elapsed = -3; marker.visible = true;
    gates.forEach((g) => (g.visible = false));
    onEnter(chosen.id); showMarker(route.cps[0]);
    startRivals(route); onToast(`${course.title} · GET READY`, "#38bdf8");
    return true;
  }
  // "Not now" stays quiet until the player has left every gate.
  function dismiss() { offered = null; armed = false; }

  function update(dt, pos) {
    placeGates(dt);
    if (!route) {
      if (ROUTES.every((r) => flat(pos, r.start) > 35)) { armed = true; offered = null; }
      else if (armed) offered = ROUTES.find((r) => flat(pos, r.start) < 9) || offered;
      return { active: false, hudText: "", offer: offered && { id: offered.id, name: offered.name } };
    }
    const waiting = elapsed < 0;
    elapsed += dt; marker.rotation.z += dt * 1.8; updateRivals(dt);
    if (elapsed < 0) return { active: true, counting: true, hudText: `${route.track} · START IN ${Math.ceil(-elapsed)}` };
    if (waiting) onToast("GO!", "#4ade80");
    let dist = flat(pos, route.cps[idx]);
    if (dist < 14) {
      idx += 1;
      if (idx >= route.cps.length) {
        const done = route, time = elapsed, position = getRacePosition(1, elapsed, rivalTimes);
        end();
        const medalIndex = done.medals.findIndex((t) => time <= t);
        onFinish({ id: done.record, name: done.name, time, position, medal: ["GOLD", "SILVER", "BRONZE"][medalIndex] || null, reward: Math.round(done.reward * [1.5, 1.25, 1.1, 1].at(medalIndex)) });
        return { active: false, hudText: "" };
      }
      onToast(`CP ${idx}/${route.cps.length}`, "#38bdf8");
      showMarker(route.cps[idx]);
      dist = flat(pos, route.cps[idx]);
    }
    const progress = playerProgress(pos, dist);
    const position = getRacePosition(progress, elapsed, rivalTimes);
    return { active: true, hudText: `${route.name} ${idx + 1}/${route.cps.length} · ${Math.round(dist)}m · ${elapsed.toFixed(1)}s · POS ${position}/4` };
  }
  // After a teleport the start offer should show again at once.
  function rearm() { offered = null; armed = true; }
  return { update, start, dismiss, cancelRoute, rearm, routes: ROUTES };
}
