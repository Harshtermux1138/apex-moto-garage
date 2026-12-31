import * as THREE from "three";

let cityPicture = null;

export function createPhoneGps(scene, { track, onToast, mapId = "procedural-mega-city", places = null, groundHeight = () => null, onMapWindow = () => {}, onTeleport = () => false, races = () => [] }) {
  const waypoints = places ? places.map((p) => ({ label: p.label, pos: new THREE.Vector3(p.x, 0.5, p.z) })) : [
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
  mapCanvas.height = 280;
  Object.assign(mapCanvas.style, {
    position: "fixed", right: "56px", top: "54px", width: "112px", height: "130px",
    borderRadius: "20px", border: "2px solid rgba(125,211,252,.85)",
    background: "rgba(7,12,22,.96)", zIndex: "11", pointerEvents: "auto", display: "block",
    touchAction: "manipulation", cursor: "pointer", boxShadow: "0 5px 24px rgba(0,0,0,.55)"
  });
  mapCanvas.id = "minimap";
  mapCanvas.setAttribute("aria-label", "Live minimap showing nearby roads and rider direction");
  document.body.appendChild(mapCanvas);
  const ctx = mapCanvas.getContext("2d");
  const mapExpanded = false;
  let mapVisible = true, lastDrawAt = 0, lastPosition = null, lastYaw = 0;

  mapCanvas.title = "Tap to open the full map";
  const big = document.createElement("div");
  big.id = "bigMap"; big.hidden = true;
  big.innerHTML = `<header><b>CITY MAP</b><span data-hint>Tap a place to set GPS</span><button type="button" data-teleport aria-pressed="false">TELEPORT</button><button type="button" data-zoom="0.667" aria-label="Zoom out">−</button><button type="button" data-zoom="1.5" aria-label="Zoom in">+</button><button type="button" data-close aria-label="Close map">✕</button></header><nav aria-label="Suggested races"></nav><canvas width="1000" height="1000"></canvas>`;
  document.body.appendChild(big);
  const bigCanvas = big.querySelector("canvas"), bigCtx = bigCanvas.getContext("2d");
  const view = { zoom: 1, x: 500, y: 500 }; // zoom level and the map point in the middle
  const toBig = (x, z) => [(x + 500 - view.x) * view.zoom + 500, (z + 500 - view.y) * view.zoom + 500];
  function clampView() {
    view.zoom = Math.min(6, Math.max(1, view.zoom));
    const half = 500 / view.zoom;
    view.x = Math.min(1000 - half, Math.max(half, view.x)); view.y = Math.min(1000 - half, Math.max(half, view.y));
  }
  function drawBigMap() {
    bigCtx.clearRect(0, 0, 1000, 1000);
    cityPicture ||= Object.assign(new Image(), { src: `./glbs/${mapId}-minimap.png` });
    if (cityPicture.complete) bigCtx.drawImage(cityPicture, ...toBig(-500, -500), 1000 * view.zoom, 1000 * view.zoom);
    else cityPicture.addEventListener("load", drawBigMap, { once: true });
    bigCtx.font = "bold 22px system-ui"; bigCtx.textAlign = "center";
    waypoints.forEach((wp, i) => {
      const [x, y] = toBig(wp.pos.x, wp.pos.z);
      bigCtx.fillStyle = i === activeIdx ? "#34d399" : "#38bdf8"; bigCtx.strokeStyle = "#fff"; bigCtx.lineWidth = 4;
      bigCtx.beginPath(); bigCtx.arc(x, y, 14, 0, Math.PI * 2); bigCtx.fill(); bigCtx.stroke();
      bigCtx.lineWidth = 5; bigCtx.strokeStyle = "#06101c"; bigCtx.strokeText(wp.label, x, y - 22);
      bigCtx.fillStyle = "#fff"; bigCtx.fillText(wp.label, x, y - 22);
    });
    if (!lastPosition) return;
    const [x, y] = toBig(lastPosition.x, lastPosition.z);
    bigCtx.save(); bigCtx.translate(x, y); bigCtx.rotate(-lastYaw);
    bigCtx.fillStyle = "#f97316"; bigCtx.strokeStyle = "#fff"; bigCtx.lineWidth = 4;
    bigCtx.beginPath(); bigCtx.moveTo(0, -24); bigCtx.lineTo(-16, 18); bigCtx.lineTo(0, 9); bigCtx.lineTo(16, 18); bigCtx.closePath(); bigCtx.fill(); bigCtx.stroke();
    bigCtx.restore();
  }
  const teleportButton = big.querySelector("[data-teleport]"), hint = big.querySelector("[data-hint]"), raceList = big.querySelector("nav");
  let teleporting = false;
  function setTeleport(on) {
    teleporting = on; teleportButton.setAttribute("aria-pressed", String(on));
    hint.textContent = on ? "Tap anywhere to teleport" : "Tap a place to set GPS";
  }
  teleportButton.addEventListener("click", () => setTeleport(!teleporting));
  // Every race is listed; tapping one takes the rider to its start.
  function listRaces() {
    raceList.replaceChildren(...races().map((race) => {
      const button = document.createElement("button"), name = document.createElement("b"), info = document.createElement("small");
      button.type = "button"; name.textContent = race.name; info.textContent = race.info; button.append(name, info);
      button.addEventListener("click", () => { if (onTeleport(race.x, race.z, race)) setBigMap(false); });
      return button;
    }));
  }
  function setBigMap(open) { big.hidden = !open; if (open) { setTeleport(false); listRaces(); drawBigMap(); } onMapWindow(open); }
  mapCanvas.addEventListener("click", () => setBigMap(true));
  big.querySelector("[data-close]").addEventListener("click", () => setBigMap(false));
  big.querySelectorAll("[data-zoom]").forEach((button) => button.addEventListener("click", () => {
    // Zooming in from the whole city heads for the rider.
    if (view.zoom === 1 && lastPosition) { view.x = lastPosition.x + 500; view.y = lastPosition.z + 500; }
    view.zoom *= Number(button.dataset.zoom); clampView(); drawBigMap();
  }));
  let drag = null, dragged = false;
  bigCanvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, y: e.clientY }; dragged = false; });
  bigCanvas.addEventListener("pointermove", (e) => {
    if (!drag || (!dragged && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 8)) return;
    dragged = true;
    const box = bigCanvas.getBoundingClientRect(), scale = 1000 / Math.min(box.width, box.height) / view.zoom;
    view.x -= (e.clientX - drag.x) * scale; view.y -= (e.clientY - drag.y) * scale;
    drag = { x: e.clientX, y: e.clientY }; clampView(); drawBigMap();
  });
  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, () => (drag = null));
  bigCanvas.addEventListener("click", (event) => {
    if (dragged) return;
    const box = bigCanvas.getBoundingClientRect();
    const px = (event.clientX - box.left) * 1000 / box.width, py = (event.clientY - box.top) * 1000 / box.height;
    if (teleporting) {
      // The map picture is 1000 m square and centred on the city origin.
      if (onTeleport((px - 500) / view.zoom + view.x - 500, (py - 500) / view.zoom + view.y - 500)) setBigMap(false);
      return;
    }
    const hit = waypoints.findIndex((wp) => { const [x, y] = toBig(wp.pos.x, wp.pos.z); return Math.hypot(x - px, y - py) < 40; });
    if (hit < 0) return;
    selectWaypoint(hit);
    drawBigMap();
  });

  function drawMinimap(pos, yaw = 0, now = performance.now()) {
    if (!mapVisible || now - lastDrawAt < 90) return;
    lastDrawAt = now; lastPosition = pos; lastYaw = yaw;
    const size = mapCanvas.width, height = mapCanvas.height, cx = size / 2, cy = height * 0.43;
    const half = mapId === "northport" ? 490 : 500;
    const scale = mapId !== "procedural-mega-city" ? (mapExpanded ? size / (half * 2.1) : 0.45) : mapId === "procedural-mega-city" ? (mapExpanded ? 600 / 4400 : 0.052) : (mapExpanded ? 600 / 4400 : 0.075);

    ctx.clearRect(0, 0, size, size);
    const panel = ctx.createLinearGradient(0, 0, 0, height);
    panel.addColorStop(0, "#142538"); panel.addColorStop(1, "#08121f");
    ctx.fillStyle = panel; ctx.fillRect(0, 0, size, height);
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, size * 0.455, 0, Math.PI * 2); ctx.clip();
    ctx.translate(cx, cy);
    // The expanded view is a fixed north-up overview of the entire 4.4 km
    // city, while the compact HUD map remains rider-centred and rotates.
    if (!mapExpanded) ctx.rotate(yaw);
    const point = (x, z) => mapExpanded ? [x * scale, z * scale] : [(x - pos.x) * scale, (z - pos.z) * scale];
    const stroke = (points, width, color, dash = []) => {
      ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.setLineDash(dash);
      ctx.beginPath(); points.forEach(([x,z], i) => { const [px,pz] = point(x,z); if(i===0)ctx.moveTo(px,pz);else ctx.lineTo(px,pz); }); ctx.stroke(); ctx.setLineDash([]);
    };
    if (mapId !== "procedural-mega-city") {
      // Top-down picture rendered from the city model itself (1000 m square).
      const [left, top] = point(-half, -half);
      cityPicture ||= Object.assign(new Image(), { src: `./glbs/${mapId}-minimap.png` });
      if (cityPicture.complete) ctx.drawImage(cityPicture, left, top, half * 2 * scale, half * 2 * scale);
    } else if (mapId === "procedural-mega-city") {
      // Block parcels provide street-map context; roads follow the generated city coordinates.
      // Soft park parcels and tiny building footprints give the overview a
      // readable city-plan appearance instead of a bare square-line diagram.
      for (let x=-1500;x<=1500;x+=600) for(let z=-1500;z<=1500;z+=600) {
        const a=point(x-245,z-245), b=point(x+245,z+245);
        ctx.fillStyle = ((Math.abs(x / 600) + Math.abs(z / 600)) % 3 === 0)
          ? "rgba(77,132,91,.48)" : "rgba(89,122,112,.30)";
        ctx.beginPath(); ctx.roundRect(a[0],a[1],b[0]-a[0],b[1]-a[1],7); ctx.fill();
        if (mapExpanded) {
          ctx.fillStyle = "rgba(184,199,207,.58)";
          for (let bx=0;bx<3;bx++) for(let bz=0;bz<3;bz++) {
            const px=a[0]+12+bx*19, py=a[1]+12+bz*19;
            ctx.beginPath(); ctx.roundRect(px,py,12,14,2); ctx.fill();
          }
        }
      }
      for (const road of [-1800,-1200,-600,600,1200,1800]) {
        stroke([[road,-2200],[road,2200]], 5.2, "#65788a");
        stroke([[-2200,road],[2200,road]], 5.2, "#65788a");
        stroke([[road,-2200],[road,2200]], .8, "rgba(231,238,245,.55)", [4,5]);
        stroke([[-2200,road],[2200,road]], .8, "rgba(231,238,245,.55)", [4,5]);
      }
      // Ground-level cross corridors remain open beneath the two flyover decks.
      stroke([[0,-2200],[0,2200]], 4.4, "#536779");
      stroke([[-2200,0],[2200,0]], 4.4, "#536779");
      const edge = 2050, radius = 200, tangent = edge - radius, loop = [];
      const arc = (x, z, from, to) => {
        for (let i = 0; i <= 12; i++) {
          const a = from + (to - from) * i / 12;
          loop.push([x + Math.cos(a) * radius, z + Math.sin(a) * radius]);
        }
      };
      loop.push([-tangent,-edge],[tangent,-edge]); arc(tangent,-tangent,-Math.PI/2,0);
      loop.push([edge,tangent]); arc(tangent,tangent,0,Math.PI/2);
      loop.push([-tangent,edge]); arc(-tangent,tangent,Math.PI/2,Math.PI);
      loop.push([-edge,-tangent]); arc(-tangent,-tangent,Math.PI,Math.PI*1.5);
      loop.push(loop[0]);
      stroke(loop, 7, "#38bdf8");
      stroke(loop, 1.1, "#d9f4ff", [5,4]);
      stroke([[0,-1800],[0,-1400],[0,1400],[0,1800]], 7, "#fbbf24");
      stroke([[0,-1800],[0,-1400],[0,1400],[0,1800]], 1.2, "#fff4c2", [6,5]);
      // Second elevated expressway and its four approach ramps.
      stroke([[-1800,0],[-1400,0],[1400,0],[1800,0]], 7, "#fb923c");
      stroke([[-1800,0],[-1400,0],[1400,0],[1800,0]], 1.2, "#ffedd5", [6,5]);
      // Elevated circular ring and four ground-access ramps match the 3D road mesh.
      const ringPts=[];
      for(let i=0;i<=120;i++){const a=i/120*Math.PI*2;ringPts.push([Math.cos(a)*760,Math.sin(a)*760]);}
      stroke(ringPts, 9, "#f59e0b");
      stroke(ringPts, 1.3, "#fff1c2", [7,5]);
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2;
        stroke([[Math.cos(a)*1220,Math.sin(a)*1220],[Math.cos(a)*778,Math.sin(a)*778]],6,"#f59e0b");
        stroke([[Math.cos(a)*1220,Math.sin(a)*1220],[Math.cos(a)*778,Math.sin(a)*778]],1,"#fff1c2",[5,4]);
      }
      // Four sweeping interchange connectors, matching the raised curved
      // ramps that join the lower and upper expressway decks in the 3D world.
      const rampCurve = (p0,p1,p2,p3) => {
        const pts=[];
        for(let i=0;i<=36;i++){
          const t=i/36,u=1-t;
          pts.push([
            u*u*u*p0[0]+3*u*u*t*p1[0]+3*u*t*t*p2[0]+t*t*t*p3[0],
            u*u*u*p0[1]+3*u*u*t*p1[1]+3*u*t*t*p2[1]+t*t*t*p3[1]
          ]);
        }
        return pts;
      };
      for(const pts of [
        rampCurve([0,-520],[290,-520],[520,-290],[520,0]),
        rampCurve([0,520],[290,520],[520,290],[520,0]),
        rampCurve([0,-520],[-290,-520],[-520,-290],[-520,0]),
        rampCurve([0,520],[-290,520],[-520,290],[-520,0])
      ]) {
        stroke(pts, 6.2, "#8b79c7");
        stroke(pts, 1.1, "#e7e1ff", [4,4]);
      }
      if (mapExpanded) {
        ctx.fillStyle = "#e2e8f0"; ctx.font = "bold 13px system-ui";
        ctx.fillText("NORTH EXPRESSWAY", -78, -190);
        ctx.fillText("EAST–WEST FLYOVER", -88, 24);
        ctx.fillStyle = "#fbbf24"; ctx.font = "bold 11px system-ui";
        ctx.fillText("UPPER DECK", 108, -18);
        ctx.fillStyle = "#a78bfa";
        ctx.fillText("CURVED CONNECTORS", -92, 92);
        // Compact legend is only shown on the full overview.
        ctx.fillStyle = "rgba(8,15,25,.88)";
        ctx.beginPath(); ctx.roundRect(-282, 245, 190, 45, 8); ctx.fill();
        ctx.font = "bold 10px system-ui"; ctx.fillStyle = "#fbbf24"; ctx.fillText("GROUND / LOWER DECK", -270, 263);
        ctx.fillStyle = "#a78bfa"; ctx.fillText("ELEVATED CONNECTORS", -270, 279);
      }
    }
    if (activeIdx >= 0) {
      const wp = waypoints[activeIdx], [px,pz] = point(wp.pos.x,wp.pos.z);
      ctx.fillStyle="#34d399";ctx.beginPath();ctx.arc(px,pz,6,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle="#dcfce7";ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
    const riderX = mapExpanded ? cx + pos.x * scale : cx;
    const riderY = mapExpanded ? cy + pos.z * scale : cy;
    ctx.fillStyle="#f97316";ctx.strokeStyle="#fff";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(riderX,riderY-13);ctx.lineTo(riderX-9,riderY+10);ctx.lineTo(riderX,riderY+5);ctx.lineTo(riderX+9,riderY+10);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle="#e2e8f0";ctx.font="bold 14px system-ui";ctx.fillText("N",cx-5,Math.max(18,cy-size*0.38));
    ctx.fillStyle="rgba(5,12,22,.94)";ctx.beginPath();ctx.roundRect(size*0.045,height*0.865,size*0.91,height*0.105,8);ctx.fill();
    ctx.fillStyle="#7dd3fc";ctx.font="bold 9px system-ui";ctx.fillText("LIVE GPS  •  NORTH UP",size*0.075,height*0.895);
    ctx.fillStyle="#f8fafc";ctx.font="bold 11px system-ui";ctx.fillText(mapId==="procedural-mega-city"?(mapExpanded?"RING INTERCHANGE CITY • 2 LEVELS":"MEGA CITY"):mapId==="los-angeles"?"LOS ANGELES":"NORTHPORT",size*0.075,height*0.945);
  }
  function selectWaypoint(index) {
    activeIdx = index;
    const wp = waypoints[activeIdx]; beacon.visible = true; beacon.position.set(wp.pos.x, (groundHeight(wp.pos.x, wp.pos.z, 1000) ?? 0) + 12, wp.pos.z);
    onToast(`GPS: ${wp.label}`, "#34d399"); return wp;
  }
  function cycleWaypoint() {
    if (activeIdx + 1 >= waypoints.length) { activeIdx = -1; beacon.visible = false; onToast("GPS OFF", "#94a3b8"); return null; }
    return selectWaypoint(activeIdx + 1);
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
