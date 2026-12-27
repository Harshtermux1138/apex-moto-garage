import * as THREE from "three";

export function createPhoneGps(scene, { track, onToast }) {
  const waypoints = [
    { id: "downtown", label: "DOWNTOWN", x: 0, z: 45, color: 0x38bdf8 },
    { id: "highway", label: "HIGHWAY RACE", x: 0, z: -245, color: 0x22c55e },
    { id: "track", label: "APEX CIRCUIT", x: track.cx + track.r, z: track.cz, color: 0xfacc15 },
    { id: "meet", label: "BIKE MEET", x: track.cx, z: track.cz - track.r * 0.45, color: 0xf472b6 }
  ];

  const group = new THREE.Group();
  const pillars = [];

  for (const wp of waypoints) {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 36, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: wp.color,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    pillar.position.set(wp.x, 18, wp.z);
    group.add(pillar);
    pillars.push({ wp, pillar });
  }
  scene.add(group);

  let selectedIdx = 0; // 0 = off, 1..waypoints.length = active waypoint

  function cycleWaypoint() {
    selectedIdx = (selectedIdx + 1) % (waypoints.length + 1);
    const active = getActiveWaypoint();
    if (!active) {
      onToast?.("GPS: OFF", "#94a3b8");
    } else {
      onToast?.(`GPS → ${active.label}`, "#38bdf8");
    }
    return active;
  }

  function getActiveWaypoint() {
    return selectedIdx === 0 ? null : waypoints[selectedIdx - 1];
  }

  function update(bikePos, bikeYaw) {
    const t = performance.now() * 0.002;
    const active = getActiveWaypoint();

    for (const { wp, pillar } of pillars) {
      const isTarget = active && active.id === wp.id;
      pillar.material.opacity = isTarget ? 0.42 + Math.sin(t * 3) * 0.14 : 0.14;
      pillar.scale.x = pillar.scale.z = isTarget ? 1.45 : 1.0;
    }

    if (!active) return { active: false, hudText: "", target: null, angleDiff: 0 };

    const dx = active.x - bikePos.x;
    const dz = active.z - bikePos.z;
    const distMeters = Math.round(Math.hypot(dx, dz));
    const worldAngle = Math.atan2(-dx, -dz);
    const angleDiff = Math.atan2(Math.sin(worldAngle - bikeYaw), Math.cos(worldAngle - bikeYaw));

    return {
      active: true,
      hudText: `GPS: ${active.label} · ${distMeters}m`,
      target: active,
      angleDiff
    };
  }

  return { cycleWaypoint, getActiveWaypoint, update };
}
