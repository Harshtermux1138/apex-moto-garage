import * as THREE from "three";

export function createRaceSystem(scene, { track, onToast, onFinishReward }) {
  const checkpoints = [
    new THREE.Vector3(0, 0.5, -240),
    new THREE.Vector3(0, 0.5, -520),
    new THREE.Vector3(track.cx + track.r, 0.5, track.cz),
    new THREE.Vector3(track.cx - track.r, 0.5, track.cz)
  ];

  const marker = new THREE.Mesh(
    new THREE.TorusGeometry(9, 0.65, 12, 32),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  );
  marker.rotation.x = Math.PI / 2;
  marker.visible = false;
  scene.add(marker);

  let active = false;
  let idx = 0;
  let elapsed = 0;

  function startRoute() {
    active = true;
    idx = 0;
    elapsed = 0;
    marker.visible = true;
    marker.position.copy(checkpoints[0]);
    onToast("SPRINT STARTED", "#38bdf8");
  }

  function cancelRoute(msg = "RACE CANCELLED") {
    if (!active) return;
    active = false;
    marker.visible = false;
    onToast(msg, "#f87171");
  }

  function update(dt, pos) {
    if (!active) {
      if (pos.z < -215 && pos.z > -235 && Math.abs(pos.x) < 16) startRoute();
      return { active: false, hudText: "" };
    }
    elapsed += dt;
    const target = checkpoints[idx];
    marker.position.set(target.x, 0.6, target.z);
    marker.rotation.z += dt * 1.8;

    const dist = pos.distanceTo(target);
    if (dist < 14) {
      idx += 1;
      if (idx >= checkpoints.length) {
        active = false;
        marker.visible = false;
        const reward = 1800;
        onFinishReward(reward);
        onToast(`RACE COMPLETE +$${reward}`, "#4ade80");
        return { active: false, hudText: "" };
      }
      onToast(`CP ${idx}/${checkpoints.length}`, "#38bdf8");
    }
    return {
      active: true,
      hudText: `RACE CP ${idx + 1}/${checkpoints.length} · ${Math.round(dist)}m · ${elapsed.toFixed(1)}s`
    };
  }

  return { update, cancelRoute, startRoute };
}
