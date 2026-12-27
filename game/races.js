import * as THREE from "three";

export function createRaceSystem(scene, { track, onToast, onFinishReward }) {
  const routes = [
    {
      id: "circuit",
      name: "APEX CIRCUIT (1 LAP)",
      reward: 1800,
      type: "circuit",
      start: { x: track.cx + track.r, z: track.cz, radius: 7.5 },
      checkpoints: Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2;
        return { x: track.cx + Math.cos(a) * track.r, z: track.cz + Math.sin(a) * track.r, radius: 13 };
      })
    },
    {
      id: "highway",
      name: "HIGHWAY SPRINT",
      reward: 1400,
      type: "sprint",
      start: { x: 0, z: -245, radius: 7.5 },
      checkpoints: [
        { x: 0, z: -340, radius: 12 },
        { x: 0, z: -450, radius: 12 },
        { x: 0, z: -560, radius: 12 },
        { x: 0, z: -665, radius: 14 }
      ]
    }
  ];

  const group = new THREE.Group();
  const pads = [];
  const padMat = new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.45, side: THREE.DoubleSide });
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, side: THREE.DoubleSide });

  for (const r of routes) {
    const pad = new THREE.Mesh(new THREE.RingGeometry(r.start.radius * 0.55, r.start.radius, 32), padMat.clone());
    pad.rotation.x = -Math.PI / 2;
    pad.position.set(r.start.x, 0.14, r.start.z);
    group.add(pad);
    pads.push({ route: r, mesh: pad });
  }

  const activeRing = new THREE.Mesh(new THREE.RingGeometry(7.5, 9.4, 32), ringMat);
  activeRing.visible = false;
  group.add(activeRing);
  scene.add(group);

  const bestTimes = JSON.parse(localStorage.getItem("apex_race_best") || "{}");
  let active = null;

  function startRoute(route) {
    active = { route, index: 0, elapsed: 0, countdown: 3.0, started: false, padCooldown: 2.0 };
    const cp = route.checkpoints[0];
    activeRing.position.set(cp.x, 3.2, cp.z);
    activeRing.visible = true;
    onToast?.(`${route.name} — GET READY`, "#38bdf8");
  }

  function cancelRoute(reason = "RACE CANCELLED") {
    if (!active) return;
    active = null;
    activeRing.visible = false;
    onToast?.(reason, "#f87171");
  }

  function update(dt, bikePos) {
    const nowSec = performance.now() * 0.004;
    for (const p of pads) {
      p.mesh.material.opacity = 0.35 + Math.sin(nowSec + p.route.start.x) * 0.15;
    }

    if (!active) {
      for (const r of routes) {
        const d = Math.hypot(bikePos.x - r.start.x, bikePos.z - r.start.z);
        if (d <= r.start.radius) {
          startRoute(r);
          break;
        }
      }
      return { active: false, hudText: "" };
    }

    active.padCooldown = Math.max(0, active.padCooldown - dt);

    if (!active.started) {
      const prev = Math.ceil(active.countdown);
      active.countdown -= dt;
      const next = Math.ceil(active.countdown);
      if (next !== prev && next > 0) onToast?.(`${next}...`, "#fde047");
      if (active.countdown <= 0) {
        active.started = true;
        onToast?.("GO!", "#4ade80");
      }
      return { active: true, hudText: `STARTS IN ${Math.max(1, Math.ceil(active.countdown))}` };
    }

    active.elapsed += dt;
    if (active.elapsed > 180) {
      cancelRoute("TIME EXPIRED");
      return { active: false, hudText: "" };
    }

    const cp = active.route.checkpoints[active.index];
    activeRing.position.set(cp.x, 3.2, cp.z);
    activeRing.lookAt(bikePos.x, 3.2, bikePos.z);

    if (Math.hypot(bikePos.x - cp.x, bikePos.z - cp.z) <= cp.radius) {
      active.index++;
      if (active.index >= active.route.checkpoints.length) {
        const timeSec = Number(active.elapsed.toFixed(2));
        const id = active.route.id;
        const isRecord = !bestTimes[id] || timeSec < bestTimes[id];
        if (isRecord) {
          bestTimes[id] = timeSec;
          localStorage.setItem("apex_race_best", JSON.stringify(bestTimes));
        }
        const payout = active.route.reward + (isRecord ? 500 : 0);
        onFinishReward?.(payout);
        onToast?.(`FINISH ${timeSec}s +$${payout}${isRecord ? " (RECORD!)" : ""}`, "#4ade80");
        active = null;
        activeRing.visible = false;
        return { active: false, hudText: "" };
      }
      onToast?.(`CP ${active.index}/${active.route.checkpoints.length}`, "#38bdf8");
    }

    const bestStr = bestTimes[active.route.id] ? ` · BEST ${bestTimes[active.route.id]}s` : "";
    return {
      active: true,
      hudText: `${active.route.name} · ${active.elapsed.toFixed(1)}s · CP ${active.index + 1}/${active.route.checkpoints.length}${bestStr}`
    };
  }

  return { update, cancelRoute, getBestTimes: () => ({ ...bestTimes }) };
}
