import * as THREE from "three";

export function createPhoneGps(scene, { track, onToast }) {
  const waypoints = [
    { label: "HIGHWAY", pos: new THREE.Vector3(0, 0.5, -360) },
    { label: "CIRCUIT", pos: new THREE.Vector3(track.cx, 0.5, track.cz) },
    { label: "CITY RACE", pos: new THREE.Vector3(-55, 0.5, 40) },
    { label: "DOWNTOWN", pos: new THREE.Vector3(0, 0.5, 45) },
    { label: "MOUNTAIN ROAD", pos: new THREE.Vector3(900, 0.5, -260) },
    { label: "WINTER VILLAGE", pos: new THREE.Vector3(1750, 0.5, -140) },
    { label: "SNOW TOWN", pos: new THREE.Vector3(2070, 0.5, -140) }
  ];

  let activeIdx = -1;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 24, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  beacon.visible = false;
  scene.add(beacon);

  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = 116;
  mapCanvas.height = 116;
  Object.assign(mapCanvas.style, {
    position: "fixed",
    right: "168px",
    top: "12px",
    width: "74px",
    height: "74px",
    borderRadius: "50%",
    border: "1.5px solid rgba(56,189,248,0.6)",
    background: "rgba(7,12,22,0.82)",
    zIndex: "6",
    pointerEvents: "none",
    display: "block"
  });
  mapCanvas.id = "minimap";
  document.body.appendChild(mapCanvas);
  const ctx = mapCanvas.getContext("2d");

  function drawMinimap(pos, yaw = 0) {
    const cx = 58, cy = 58, scale = 0.085;
    ctx.clearRect(0, 0, 116, 116);

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, 56, 0, Math.PI * 2);
    ctx.clip();

    ctx.translate(cx, cy);
    ctx.rotate(yaw);

    const hx = (0 - pos.x) * scale;
    const hz1 = (-690 - pos.z) * scale;
    const hz2 = (180 - pos.z) * scale;
    ctx.strokeStyle = "rgba(148,163,184,0.55)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hx, hz1);
    ctx.lineTo(hx, hz2);
    ctx.stroke();

    // New districts branch off the original highway to the east.
    ctx.strokeStyle = "rgba(148,163,184,0.55)";
    ctx.lineWidth = 3;
    const route = [[0, -260], [900, -260], [1750, -260], [1750, -140], [2070, -140], [2070, -260]];
    ctx.beginPath();
    route.forEach(([x, z], i) => {
      const px = (x - pos.x) * scale, pz = (z - pos.z) * scale;
      if (i === 0) ctx.moveTo(px, pz); else ctx.lineTo(px, pz);
    });
    ctx.stroke();

    ctx.strokeStyle = "rgba(56,189,248,0.65)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc((track.cx - pos.x) * scale, (track.cz - pos.z) * scale, track.r * scale, 0, Math.PI * 2);
    ctx.stroke();

    if (activeIdx >= 0) {
      const wp = waypoints[activeIdx];
      ctx.fillStyle = "#34d399";
      ctx.beginPath();
      ctx.arc((wp.pos.x - pos.x) * scale, (wp.pos.z - pos.z) * scale, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }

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

  let mapVisible = true;
  function toggleMap() {
    mapVisible = !mapVisible;
    mapCanvas.style.display = mapVisible ? "block" : "none";
    return mapVisible;
  }

  function update(pos, yaw = 0) {
    if (mapVisible) drawMinimap(pos, yaw);
    if (activeIdx < 0) return { active: false, hudText: "" };
    const wp = waypoints[activeIdx];
    const dist = Math.round(Math.hypot(pos.x - wp.pos.x, pos.z - wp.pos.z));
    return { active: true, hudText: `GPS ${wp.label}: ${dist}m` };
  }

  return { update, cycleWaypoint, toggleMap };
}
