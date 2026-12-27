import * as THREE from "three";

export function createPhoneGps(scene, { track, onToast }) {
  const waypoints = [
    { label: "HIGHWAY", pos: new THREE.Vector3(0, 0.5, -360) },
    { label: "CIRCUIT", pos: new THREE.Vector3(track.cx, 0.5, track.cz) },
    { label: "DOWNTOWN", pos: new THREE.Vector3(0, 0.5, 45) }
  ];

  let activeIdx = -1;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 24, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  beacon.visible = false;
  scene.add(beacon);

  function cycleWaypoint() {
    activeIdx = (activeIdx + 1) % (waypoints.length + 1);
    if (activeIdx === waypoints.length) {
      activeIdx = -1;
      beacon.visible = false;
      onToast("GPS OFF", "#94a3b8");
      return null;
    }
    const wp = waypoints[activeIdx];
    beacon.visible = true;
    beacon.position.set(wp.pos.x, 12, wp.pos.z);
    onToast(`GPS: ${wp.label}`, "#34d399");
    return wp;
  }

  function update(pos) {
    if (activeIdx < 0) return { active: false, hudText: "" };
    const wp = waypoints[activeIdx];
    const dist = Math.round(Math.hypot(pos.x - wp.pos.x, pos.z - wp.pos.z));
    return { active: true, hudText: `GPS ${wp.label}: ${dist}m` };
  }

  return { update, cycleWaypoint };
}
