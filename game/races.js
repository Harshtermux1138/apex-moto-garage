import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { buildRacePath, sampleRacePath, createRacePaces } from "./race-ai.mjs";

export function createRaceSystem(scene, { track, onToast, onFinish }) {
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
    m.rotation.x = Math.PI / 2;
    scene.add(m);
    return m;
  }
  const gates = ROUTES.map((r) => {
    const g = ring(r.color, 0.45);
    g.position.set(r.start.x, 0.4, r.start.z);
    return g;
  });
  const marker = ring(0xfde047, 1);
  marker.visible = false;

  const aiLoader = new GLTFLoader();
  let aiBikeTemplate = null, aiLoadStarted = false, aiPath = null, aiPaces = [], aiElapsed = 0;
  function makeAiRider(index) {
    const group = new THREE.Group(), placeholderBike = new THREE.Group(), modelHolder = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.5, roughness: 0.42 });
    const accent = new THREE.MeshStandardMaterial({ color: [0x38bdf8, 0xf97316, 0xa855f7][index], metalness: 0.35, roughness: 0.32 });
    const rubber = new THREE.MeshStandardMaterial({ color: 0x080a0e, roughness: 0.95 });
    const wheels = [], wheelGeo = new THREE.TorusGeometry(0.34, 0.085, 8, 18);
    for (const z of [-0.72, 0.72]) {
      const wheel = new THREE.Mesh(wheelGeo, rubber);
      wheel.rotation.y = Math.PI / 2; wheel.position.set(0, 0.35, z);
      placeholderBike.add(wheel); wheels.push(wheel);
    }
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.08), accent); frame.position.set(0, 0.64, 0);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.28, 0.48), dark); tank.position.set(0, 0.86, -0.18);
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.48, 4, 8), dark); torso.position.set(0, 1.34, 0.12); torso.rotation.x = -0.32;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), accent); helmet.position.set(0, 1.68, -0.18);
    placeholderBike.add(frame, tank, torso, helmet);
    group.add(placeholderBike, modelHolder); group.visible = false; scene.add(group);
    return { group, placeholderBike, modelHolder, wheels, offset: (index - 1) * 2.8 };
  }
  const aiRiders = [0, 1, 2].map(makeAiRider);
  function installAiBikeModels() {
    if (!aiBikeTemplate) return;
    for (const ai of aiRiders) {
      const clone = aiBikeTemplate.clone(true), modelWheels = [], remove = [];
      clone.scale.setScalar(1.1); clone.rotation.y = Math.PI;
      clone.traverse((object) => {
        if (/_LOD[1-9]|^Puff|^Side_Stand/.test(object.name)) remove.push(object);
        if (object.isMesh && /^Wheel_(Front|Rear)$/.test(object.name)) modelWheels.push(object);
        if (object.isMesh) { object.castShadow = false; object.receiveShadow = false; }
      });
      remove.forEach((object) => object.removeFromParent());
      ai.modelHolder.clear(); ai.modelHolder.add(clone);
      if (modelWheels.length) ai.wheels = modelWheels;
      ai.placeholderBike.children.slice(0, 2).forEach((wheel) => { wheel.visible = false; });
      ai.placeholderBike.children.slice(2).forEach((part) => {
        if (part.geometry?.type !== "CapsuleGeometry" && part.geometry?.type !== "SphereGeometry") part.visible = false;
      });
    }
  }
  function loadAiBikeModels() {
    if (aiLoadStarted) return;
    aiLoadStarted = true;
    aiLoader.load("./glbs/race-sport-bike.glb", (gltf) => { aiBikeTemplate = gltf.scene; installAiBikeModels(); },
      undefined, (error) => console.warn("Race AI bike model unavailable; using fallback bikes", error));
  }
  function startAi(routeData) {
    aiPath = buildRacePath(routeData.start, routeData.cps); aiPaces = createRacePaces(routeData.medals); aiElapsed = 0;
    const start = sampleRacePath(aiPath, 0), normalX = Math.cos(start.yaw), normalZ = -Math.sin(start.yaw);
    aiRiders.forEach((ai) => {
      ai.group.position.set(start.x + normalX * ai.offset, 0.08, start.z + normalZ * ai.offset);
      ai.group.rotation.set(0, start.yaw, 0); ai.group.visible = true;
    });
    loadAiBikeModels();
  }
  function updateAi(dt) {
    if (!aiPath) return;
    aiElapsed += dt;
    aiRiders.forEach((ai, index) => {
      const targetTime = aiPaces[index], progress = Math.min(1, aiElapsed / targetTime);
      const sample = sampleRacePath(aiPath, aiPath.totalDistance * progress);
      const normalX = Math.cos(sample.yaw), normalZ = -Math.sin(sample.yaw);
      ai.group.position.set(sample.x + normalX * ai.offset, 0.08, sample.z + normalZ * ai.offset);
      ai.group.rotation.y = sample.yaw;
      const aiSpeed = aiPath.totalDistance / targetTime;
      for (const wheel of ai.wheels) wheel.rotateX((aiSpeed * dt) / 0.35);
    });
  }

  let route = null;
  let idx = 0;
  let elapsed = 0;
  let armed = true; // must leave every gate before another race can start

  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function end() {
    route = null; armed = false; marker.visible = false; aiPath = null;
    aiRiders.forEach((ai) => { ai.group.visible = false; });
    gates.forEach((g) => (g.visible = true));
  }

  function cancelRoute(msg = "RACE CANCELLED") {
    if (!route) return;
    end();
    onToast(msg, "#f87171");
  }

  function update(dt, pos) {
    if (!route) {
      const near = ROUTES.find((r) => flat(pos, r.start) < 9);
      if (!near) armed = true;
      else if (armed) {
        route = near;
        idx = 0;
        elapsed = 0;
        startAi(route);
        marker.visible = true;
        marker.position.set(route.cps[0].x, 0.6, route.cps[0].z);
        gates.forEach((g) => (g.visible = false));
        onToast(`${route.name} GO!`, "#38bdf8");
      }
      return { active: false, hudText: "" };
    }
    elapsed += dt;
    updateAi(dt);
    marker.rotation.z += dt * 1.8;
    let dist = flat(pos, route.cps[idx]);
    if (dist < 14) {
      idx += 1;
      if (idx >= route.cps.length) {
        const done = route, time = elapsed;
        end();
        const medalPlace = done.medals.findIndex((t) => time <= t);
        const place = 1 + aiPaces.filter((pace) => time > pace).length;
        onFinish({ id: done.id, name: done.name, time, place, medal: ["GOLD", "SILVER", "BRONZE"][medalPlace] || null, reward: Math.round(done.reward * [1.5, 1.25, 1.1, 1].at(medalPlace)) });
        return { active: false, hudText: "" };
      }
      onToast(`CP ${idx}/${route.cps.length}`, "#38bdf8");
      marker.position.set(route.cps[idx].x, 0.6, route.cps[idx].z);
      dist = flat(pos, route.cps[idx]);
    }
    return { active: true, hudText: `${route.name} ${idx + 1}/${route.cps.length} · ${Math.round(dist)}m · ${elapsed.toFixed(1)}s · VS 3 AI` };
  }

  return { update, cancelRoute, routes: ROUTES };
}
