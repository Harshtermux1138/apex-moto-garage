import * as THREE from "three";

export function createApexWorld(scene, dirLight, options = {}) {
  const TRACK_CX = options.trackCx ?? 290;
  const TRACK_CZ = options.trackCz ?? 120;
  const TRACK_R = options.trackR ?? 135;
  const TRACK_W = options.trackW ?? 24;

  const group = new THREE.Group();
  group.name = "ApexWorld";

  // 1. Sunset Sky Dome + Sun
  const skyC = document.createElement("canvas");
  skyC.width = 16;
  skyC.height = 256;
  const sctx = skyC.getContext("2d");
  const sg = sctx.createLinearGradient(0, 0, 0, 256);
  sg.addColorStop(0.0, "#121f3d");
  sg.addColorStop(0.35, "#334b78");
  sg.addColorStop(0.64, "#9d5a6b");
  sg.addColorStop(0.84, "#df8758");
  sg.addColorStop(1.0, "#fde68a");
  sctx.fillStyle = sg;
  sctx.fillRect(0, 0, 16, 256);

  const skyTex = new THREE.CanvasTexture(skyC);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  group.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(980, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    )
  );

  const sunDisk = new THREE.Mesh(
    new THREE.CircleGeometry(62, 32),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, fog: false })
  );
  sunDisk.position.set(160, 130, -820);
  group.add(sunDisk);

  // 2. Textured Asphalt with Tire Wear & Specular Feel
  function makeRoadTex(lanes = 4) {
    const rc = document.createElement("canvas");
    rc.width = 512;
    rc.height = 512;
    const ctx = rc.getContext("2d");
    ctx.fillStyle = "#222731";
    ctx.fillRect(0, 0, 512, 512);

    [132, 378].forEach((x) => {
      const wg = ctx.createLinearGradient(x - 38, 0, x + 38, 0);
      wg.addColorStop(0, "rgba(8,10,14,0)");
      wg.addColorStop(0.5, "rgba(8,10,14,0.42)");
      wg.addColorStop(1, "rgba(8,10,14,0)");
      ctx.fillStyle = wg;
      ctx.fillRect(x - 38, 0, 76, 512);
    });

    for (let i = 0; i < 8000; i++) {
      const v = 30 + Math.floor(Math.random() * 24);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
    }

    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(14, 0, 10, 512);
    ctx.fillRect(488, 0, 10, 512);
    ctx.fillStyle = "#eab308";
    ctx.fillRect(250, 0, 4, 512);
    ctx.fillRect(258, 0, 4, 512);

    ctx.fillStyle = "rgba(241,245,249,.88)";
    const dashX = lanes === 4 ? [132, 378] : [170, 342];
    dashX.forEach((x) => {
      for (let y = 0; y < 512; y += 96) ctx.fillRect(x, y, 5, 48);
    });

    const tex = new THREE.CanvasTexture(rc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    return tex;
  }

  const roadTex = makeRoadTex(4);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.42, metalness: 0.28 });
  const curbMat = new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.82 });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x243d2d, roughness: 0.94 });

  // Ground + Layered Horizon Skyline Ring
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1700, 1700), grassMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const ridgeMat = new THREE.MeshBasicMaterial({ color: 0x26243d, fog: true });
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const w = 155 + (i % 3) * 45;
    const h = 42 + Math.abs(Math.sin(i * 1.7)) * 58;
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 24), ridgeMat);
    ridge.position.set(Math.cos(a) * 780, h / 2 - 4, Math.sin(a) * 780);
    ridge.lookAt(0, h / 2 - 4, 0);
    group.add(ridge);
  }

  // 3. Building Facades with Rooftop Details
  function makeBuildingMat(seed) {
    const bc = document.createElement("canvas");
    bc.width = 128;
    bc.height = 256;
    const ctx = bc.getContext("2d");
    const tones = ["#3f4c5e", "#4e4a46", "#444c59", "#556375", "#384654"];
    ctx.fillStyle = tones[seed % tones.length];
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = "#18202c";
    ctx.fillRect(0, 224, 128, 32);

    for (let y = 14; y < 214; y += 22) {
      for (let x = 12; x < 116; x += 24) {
        const lit = ((x * 7 + y * 13 + seed * 19) % 11) > 4;
        ctx.fillStyle = lit ? (seed % 2 === 0 ? "#fde68a" : "#bae6fd") : "#18202c";
        ctx.fillRect(x, y, 12, 13);
      }
    }
    const tex = new THREE.CanvasTexture(bc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, 2);
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62, metalness: 0.24 });
  }
  const bldgMats = [0, 1, 2, 3, 4].map(makeBuildingMat);

  // 4. Downtown District + Crosswalks
  const blockStep = 82;
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f6f44, roughness: 0.85 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.35 });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const stripeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });

  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      const cx = gx * blockStep;
      const cz = gz * blockStep;
      if (gx === 0 && gz === 0) continue;

      const sw = new THREE.Mesh(new THREE.BoxGeometry(58, 0.28, 58), curbMat);
      sw.position.set(cx, 0.14, cz);
      sw.receiveShadow = true;
      group.add(sw);

      const h = 28 + (Math.abs(gx * 23 + gz * 37) % 68);
      const b = new THREE.Mesh(
        new THREE.BoxGeometry(36, h, 36),
        bldgMats[Math.abs(gx + gz * 2) % bldgMats.length]
      );
      b.position.set(cx, h / 2 + 0.28, cz);
      b.castShadow = true;
      b.receiveShadow = true;

      const roof = new THREE.Mesh(new THREE.BoxGeometry(32, 1.2, 32), curbMat);
      roof.position.set(cx, h + 0.8, cz);
      group.add(b, roof);

      [-18, 18].forEach((off) => {
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 3.2, 6), trunkMat);
        tr.position.set(cx + off, 1.8, cz + 27);
        const cr = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), leafMat);
        cr.position.set(cx + off, 4.9, cz + 27);
        group.add(tr, cr);
      });
    }
  }

  for (let i = -2; i <= 2; i++) {
    const tX = roadTex.clone();
    tX.needsUpdate = true;
    tX.repeat.set(1, 18);
    const avX = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 440),
      new THREE.MeshStandardMaterial({ map: tX, roughness: 0.42, metalness: 0.28 })
    );
    avX.rotation.x = -Math.PI / 2;
    avX.position.set(i * blockStep, 0.05, 0);
    avX.receiveShadow = true;

    const tZ = roadTex.clone();
    tZ.needsUpdate = true;
    tZ.repeat.set(1, 18);
    const avZ = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 440),
      new THREE.MeshStandardMaterial({ map: tZ, roughness: 0.42, metalness: 0.28 })
    );
    avZ.rotation.x = -Math.PI / 2;
    avZ.rotation.z = Math.PI / 2;
    avZ.position.set(0, 0.05, i * blockStep);
    avZ.receiveShadow = true;
    group.add(avX, avZ);

    // Crosswalk stripes at main intersections
    for (let j = -2; j <= 2; j++) {
      for (let s = -9; s <= 9; s += 3) {
        const cw = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 4.2), stripeMat);
        cw.rotation.x = -Math.PI / 2;
        cw.position.set(i * blockStep + s, 0.065, j * blockStep + 14);
        group.add(cw);
      }
    }

    for (let z = -180; z <= 180; z += 42) {
      [-13.5, 13.5].forEach((x, idx) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 9, 6), poleMat);
        p.position.set(i * blockStep + x, 4.5, z);
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.2, 0.35), lampMat);
        bulb.position.set(i * blockStep + x + (idx === 0 ? 1.5 : -1.5), 8.9, z);
        group.add(p, bulb);
      });
    }
  }

  // 5. Highway Corridor
  const hwyTex = roadTex.clone();
  hwyTex.needsUpdate = true;
  hwyTex.repeat.set(1, 26);
  const hwyRoad = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 540),
    new THREE.MeshStandardMaterial({ map: hwyTex, roughness: 0.4, metalness: 0.3 })
  );
  hwyRoad.rotation.x = -Math.PI / 2;
  hwyRoad.position.set(0, 0.07, -450);
  hwyRoad.receiveShadow = true;
  group.add(hwyRoad);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.72, roughness: 0.32 });
  for (let z = -220; z >= -690; z -= 36) {
    [-13.6, 13.6].forEach((x) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 34), railMat);
      rail.position.set(x, 0.52, z);
      rail.castShadow = true;
      group.add(rail);
    });
    if (Math.abs(z) % 144 === 0) {
      const arch = new THREE.Mesh(new THREE.BoxGeometry(28.5, 1.1, 1.1), poleMat);
      arch.position.set(0, 9.2, z);
      const sign = new THREE.Mesh(
        new THREE.BoxGeometry(12, 2.4, 0.4),
        new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 })
      );
      sign.position.set(0, 9.2, z + 0.65);
      group.add(arch, sign);
    }
  }

  // 6. Racing Track Loop + Connector
  const trackMat = new THREE.MeshStandardMaterial({ color: 0x1b2029, roughness: 0.38, metalness: 0.25 });
  const trackLoop = new THREE.Mesh(
    new THREE.RingGeometry(TRACK_R - TRACK_W / 2, TRACK_R + TRACK_W / 2, 80),
    trackMat
  );
  trackLoop.rotation.x = -Math.PI / 2;
  trackLoop.position.set(TRACK_CX, 0.08, TRACK_CZ);
  trackLoop.receiveShadow = true;
  group.add(trackLoop);

  const curbRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 });
  const curbWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
  for (let i = 0; i < 52; i++) {
    const ang = (i / 52) * Math.PI * 2;
    const mat = i % 2 === 0 ? curbRed : curbWhite;
    [TRACK_R - TRACK_W / 2, TRACK_R + TRACK_W / 2].forEach((rad) => {
      const c = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 16.8), mat);
      c.position.set(TRACK_CX + Math.cos(ang) * rad, 0.14, TRACK_CZ + Math.sin(ang) * rad);
      c.rotation.y = -ang;
      group.add(c);
    });
  }

  const conn = new THREE.Mesh(new THREE.BoxGeometry(140, 0.14, 20), roadMat);
  conn.position.set(172, 0.06, 128);
  conn.receiveShadow = true;
  group.add(conn);

  // 7. Traffic Cars
  const traffic = [];
  const carColors = [0xe11d48, 0x2563eb, 0xf59e0b, 0x10b981, 0xf8fafc, 0x475569];
  for (let i = 0; i < 8; i++) {
    const car = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({
      color: carColors[i % carColors.length],
      metalness: 0.65,
      roughness: 0.25
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.88, 4.6), mat);
    body.position.y = 0.72;
    body.castShadow = true;
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(1.82, 0.68, 2.3),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.15, metalness: 0.5 })
    );
    cab.position.set(0, 1.42, 0.2);
    car.add(body, cab);

    [-0.68, 0.68].forEach((x) => {
      const tl = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.16, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xef4444 })
      );
      tl.position.set(x, 0.78, 2.32);
      const hl = new THREE.Mesh(
        new THREE.BoxGeometry(0.45, 0.15, 0.08),
        new THREE.MeshBasicMaterial({ color: 0xfef08a })
      );
      hl.position.set(x, 0.74, -2.32);
      car.add(tl, hl);
    });

    const laneX = [-6.5, 6.5][i % 2];
    const baseZ = -230 - i * 56;
    car.position.set(laneX, 0.08, baseZ);
    car.userData = { laneX, spd: 21 + (i % 3) * 6, passed: false };
    group.add(car);
    traffic.push(car);
  }

  scene.add(group);

  return {
    group,
    traffic,
    track: { cx: TRACK_CX, cz: TRACK_CZ, r: TRACK_R },
    update(targetPos) {
      if (!dirLight || !targetPos) return;
      dirLight.position.set(targetPos.x + 80, 140, targetPos.z + 65);
      dirLight.target.position.copy(targetPos);
      dirLight.target.updateMatrixWorld();
    }
  };
}
