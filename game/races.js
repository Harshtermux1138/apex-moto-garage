import * as THREE from "three";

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

  let route = null;
  let idx = 0;
  let elapsed = 0;
  let armed = true; // must leave every gate before another race can start

  const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

  function end() {
    route = null;
    armed = false;
    marker.visible = false;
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
        marker.visible = true;
        marker.position.set(route.cps[0].x, 0.6, route.cps[0].z);
        gates.forEach((g) => (g.visible = false));
        onToast(`${route.name} GO!`, "#38bdf8");
      }
      return { active: false, hudText: "" };
    }
    elapsed += dt;
    marker.rotation.z += dt * 1.8;
    let dist = flat(pos, route.cps[idx]);
    if (dist < 14) {
      idx += 1;
      if (idx >= route.cps.length) {
        const done = route, time = elapsed;
        end();
        const place = done.medals.findIndex((t) => time <= t);
        onFinish({ id: done.id, name: done.name, time, medal: ["GOLD", "SILVER", "BRONZE"][place] || null, reward: Math.round(done.reward * [1.5, 1.25, 1.1, 1].at(place)) });
        return { active: false, hudText: "" };
      }
      onToast(`CP ${idx}/${route.cps.length}`, "#38bdf8");
      marker.position.set(route.cps[idx].x, 0.6, route.cps[idx].z);
      dist = flat(pos, route.cps[idx]);
    }
    return { active: true, hudText: `${route.name} ${idx + 1}/${route.cps.length} · ${Math.round(dist)}m · ${elapsed.toFixed(1)}s` };
  }

  return { update, cancelRoute, routes: ROUTES };
}
