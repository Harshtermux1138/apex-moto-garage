import * as THREE from "three";

export function createPhoneGps(scene, { track, onToast, mapId = "procedural-mega-city" }) {
  const waypoints = [
    { label: "HIGHWAY", pos: new THREE.Vector3(0, 0.5, -360) },
    { label: "CIRCUIT", pos: new THREE.Vector3(track.cx, 0.5, track.cz) },
    { label: "CITY RACE", pos: new THREE.Vector3(-600, 0.5, 0) },
    { label: "DOWNTOWN", pos: new THREE.Vector3(0, 0.5, 600) },
    { label: "OUTER LOOP", pos: new THREE.Vector3(2050, 0.5, 2050) }
  ];
  let activeIdx = -1;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 24, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.25, side: THREE.DoubleSide })
  );
  beacon.visible = false;
  scene.add(beacon);

  const mapCanvas = document.createElement("canvas");
  mapCanvas.width = 240;
  mapCanvas.height = 240;
  Object.assign(mapCanvas.style, {
    position: "fixed", right: "12px", top: "54px", width: "112px", height: "112px",
    borderRadius: "12px", border: "1px solid rgba(125,211,252,.75)",
    background: "rgba(7,12,22,.92)", zIndex: "11", pointerEvents: "none", display: "block"
  });
  mapCanvas.id = "minimap";
  mapCanvas.setAttribute("aria-label", "Live minimap showing nearby roads and rider direction");
  document.body.appendChild(mapCanvas);
  const ctx = mapCanvas.getContext("2d");
  let mapVisible = true, lastDrawAt = 0;

  function drawMinimap(pos, yaw = 0, now = performance.now()) {
    if (!mapVisible || now - lastDrawAt < 90) return;
    lastDrawAt = now;
    const cx = 120, cy = 120, scale = mapId === "procedural-mega-city" ? 0.045 : 0.075;
    ctx.clearRect(0, 0, 240, 240);
    ctx.fillStyle = "rgba(5,12,22,.94)";
    ctx.fillRect(0, 0, 240, 240);
    ctx.save();
    ctx.beginPath(); ctx.roundRect(5, 5, 230, 230, 18); ctx.clip();
    ctx.translate(cx, cy); ctx.rotate(yaw);
    const point = (x, z) => [(x - pos.x) * scale, (z - pos.z) * scale];
    const line = (points, width, color) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round";
      ctx.beginPath(); points.forEach(([x,z], i) => { const [px,pz]=point(x,z); if(i===0)ctx.moveTo(px,pz);else ctx.lineTo(px,pz); }); ctx.stroke();
    };
    if (mapId === "procedural-mega-city") {
      ctx.strokeStyle = "rgba(148,163,184,.68)"; ctx.lineWidth = 3.2;
      for (const road of [-2050,-1800,-1200,-600,0,600,1200,1800,2050]) {
        let a=point(road,-2200), b=point(road,2200); ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
        a=point(-2200,road);b=point(2200,road);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();
      }
      line([[-2050,-2050],[2050,-2050],[2050,2050],[-2050,2050],[-2050,-2050]],5,"rgba(56,189,248,.95)");
      line([[0,-2100],[0,-1550],[0,1550],[0,2100]],5,"rgba(251,191,36,.9)");
    } else {
      // The Northport GLB has authored geometry; this neutral road grid is a
      // positional aid, not a claim that its exact road graph was extracted.
      ctx.strokeStyle="rgba(148,163,184,.5)";ctx.lineWidth=3;
      for(let k=-4;k<=4;k++){let a=point(k*180,-720),b=point(k*180,720);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();a=point(-720,k*180);b=point(720,k*180);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.stroke();}
    }
    if (activeIdx >= 0) {
      const wp = waypoints[activeIdx], [px,pz] = point(wp.pos.x,wp.pos.z);
      ctx.fillStyle="#34d399";ctx.beginPath();ctx.arc(px,pz,6,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle="#f97316";ctx.strokeStyle="#fff";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(cx,cy-13);ctx.lineTo(cx-9,cy+10);ctx.lineTo(cx,cy+5);ctx.lineTo(cx+9,cy+10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#e2e8f0";ctx.font="bold 15px system-ui";ctx.fillText("N",cx-5,20);
  }

  function cycleWaypoint() {
    activeIdx = (activeIdx + 1) % (waypoints.length + 1);
    if (activeIdx === waypoints.length) { activeIdx = -1; beacon.visible = false; onToast("GPS OFF", "#94a3b8"); return null; }
    const wp = waypoints[activeIdx]; beacon.visible = true; beacon.position.set(wp.pos.x, 12, wp.pos.z);
    onToast(`GPS: ${wp.label}`, "#34d399"); return wp;
  }
  function toggleMap() { mapVisible = !mapVisible; mapCanvas.style.display = mapVisible ? "block" : "none"; return mapVisible; }
  function update(pos, yaw = 0) {
    drawMinimap(pos, yaw);
    if (activeIdx < 0) return { active: false, hudText: "" };
    const wp = waypoints[activeIdx], dist = Math.round(Math.hypot(pos.x-wp.pos.x,pos.z-wp.pos.z));
    return { active: true, hudText: `GPS ${wp.label}: ${dist}m` };
  }
  return { update, cycleWaypoint, toggleMap };
}
