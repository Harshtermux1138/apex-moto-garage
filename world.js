import * as THREE from "three";

const DEFAULT_LAT = 23.0225; // Ahmedabad fallback
const DEFAULT_LON = 72.5714;

function makeRoadTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#171c24";
  g.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 9000; i++) {
    const v = 20 + ((i * 37) % 22);
    g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    g.fillRect((i * 73) % 512, (i * 139) % 512, 2, 2);
  }
  g.fillStyle = "rgba(226,232,240,0.45)";
  g.fillRect(16, 0, 6, 512);
  g.fillRect(490, 0, 6, 512);
  g.fillStyle = "rgba(250,204,21,0.75)";
  g.fillRect(252, 0, 8, 512);
  return new THREE.CanvasTexture(c);
}

function getSkyPaletteByHour(hour) {
  // Smooth presets for Dawn / Day / Sunset / Night
  if (hour >= 6 && hour < 8.5) {
    return { sky: 0xf59e0b, fog: 0xd97706, sun: 0xffe4b5, sunInt: 1.7, hemi: 1.1, isNight: false };
  }
  if (hour >= 8.5 && hour < 17) {
    return { sky: 0x7db3e6, fog: 0xb6d0e8, sun: 0xfff8e7, sunInt: 2.35, hemi: 1.35, isNight: false };
  }
  if (hour >= 17 && hour < 19.5) {
    return { sky: 0x3b2f5c, fog: 0x7c3aed, sun: 0xffa07a, sunInt: 1.5, hemi: 0.9, isNight: false };
  }
  return { sky: 0x070d1a, fog: 0x0d172a, sun: 0x93c5fd, sunInt: 0.65, hemi: 0.45, isNight: true };
}

export function createApexWorld(scene, dirLight) {
  const track = { cx: 185, cz: -340, r: 95 };
  const traffic = [];
  const streetLamps = [];
  let isRaining = false;
  let lastClockCheck = 0;

  // Base city ground
  const cityFloorMat = new THREE.MeshStandardMaterial({ color: 0x101620, roughness: 0.92, metalness: 0.08 });
  const cityFloor = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), cityFloorMat);
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.receiveShadow = true;
  scene.add(cityFloor);

  // Highway strip
  const roadTex = makeRoadTexture();
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping;
  roadTex.repeat.set(1, 28);
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.72, metalness: 0.14 });
  const highway = new THREE.Mesh(new THREE.PlaneGeometry(30, 620), roadMat);
  highway.rotation.x = -Math.PI / 2;
  highway.position.set(0, 0.02, -390);
  highway.receiveShadow = true;
  scene.add(highway);

  // Circuit ring
  const ringMat = new THREE.MeshStandardMaterial({ color: 0x1e2530, roughness: 0.7, metalness: 0.18, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(track.r - 13, track.r + 13, 72), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(track.cx, 0.03, track.cz);
  ring.receiveShadow = true;
  scene.add(ring);

  // Buildings
  const bldgGeo = new THREE.BoxGeometry(24, 1, 24);
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 });
  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (gx === 0 && gz === 0) continue;
      const h = 18 + ((Math.abs(gx * 17 + gz * 31) % 6) * 9);
      const b = new THREE.Mesh(bldgGeo, glassMat);
      b.scale.set(1, h, 1);
      b.position.set(gx * 82, h / 2, gz * 82);
      b.castShadow = true;
      b.receiveShadow = true;
      scene.add(b);
    }
  }

  // Highway Streetlights (auto-glow at night)
  const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 9, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const bulbGeo = new THREE.SphereGeometry(0.35, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  for (let z = -220; z >= -640; z -= 60) {
    for (const side of [-16, 16]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side, 4.5, z);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(side > 0 ? -1.1 : 1.1, 4.2, 0);
      pole.add(bulb);
      scene.add(pole);
      streetLamps.push(bulb);
    }
  }

  // Traffic cars
  const carGeo = new THREE.BoxGeometry(2.1, 1.45, 4.4);
  const colors = [0x334155, 0x991b1b, 0x1d4ed8, 0x475569, 0x0f766e];
  for (let i = 0; i < 10; i++) {
    const car = new THREE.Mesh(
      carGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.3, metalness: 0.7 })
    );
    const lane = i % 2 === 0 ? -6.5 : 6.5;
    car.position.set(lane, 0.75, -230 - i * 44);
    car.castShadow = true;
    car.userData = { spd: 14 + (i % 4) * 3.5, passed: false };
    scene.add(car);
    traffic.push(car);
  }

  // Live Rain Particle System
  const rainCount = 800;
  const rainPos = new Float32Array(rainCount * 3);
  for (let i = 0; i < rainCount; i++) {
    rainPos[i * 3] = (Math.random() - 0.5) * 110;
    rainPos[i * 3 + 1] = Math.random() * 34;
    rainPos[i * 3 + 2] = (Math.random() - 0.5) * 110;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainPoints = new THREE.Points(
    rainGeo,
    new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.28, transparent: true, opacity: 0.7 })
  );
  rainPoints.visible = false;
  scene.add(rainPoints);

  function applyTimeOfDay() {
    const now = new Date();
    const hour = now.getHours() + now.getMinutes() / 60;
    const p = getSkyPaletteByHour(hour);
    scene.background = new THREE.Color(p.sky);
    if (scene.fog) {
      scene.fog.color.setHex(p.fog);
      scene.fog.density = isRaining ? 0.0028 : p.isNight ? 0.0014 : 0.001;
    }
    if (dirLight) {
      dirLight.color.setHex(p.sun);
      dirLight.intensity = isRaining ? p.sunInt * 0.65 : p.sunInt;
    }
    streetLamps.forEach((b) => { b.visible = p.isNight || isRaining; });
    roadMat.roughness = isRaining ? 0.24 : 0.72;
    ringMat.roughness = isRaining ? 0.26 : 0.7;
  }

  async function fetchLiveWeather(lat, lon) {
    try {
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=precipitation,rain,weather_code`;
      const res = await fetch(url);
      if (!res.ok) return;
      const data = await res.json();
      const code = data?.current?.weather_code ?? 0;
      const rain = data?.current?.rain ?? 0;
      isRaining = rain > 0 || (code >= 51 && code <= 67) || (code >= 80 && code <= 99);
      rainPoints.visible = isRaining;
      applyTimeOfDay();
    } catch {
      // Fail silently if offline
    }
  }

  applyTimeOfDay();
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => fetchLiveWeather(pos.coords.latitude, pos.coords.longitude),
      () => fetchLiveWeather(DEFAULT_LAT, DEFAULT_LON),
      { timeout: 4000 }
    );
  } else {
    fetchLiveWeather(DEFAULT_LAT, DEFAULT_LON);
  }

  return {
    track,
    traffic,
    update(pos) {
      const nowMs = performance.now();
      if (nowMs - lastClockCheck > 15000) {
        lastClockCheck = nowMs;
        applyTimeOfDay();
      }
      if (dirLight) {
        dirLight.position.set(pos.x + 85, 145, pos.z + 65);
        dirLight.target.position.copy(pos);
        dirLight.target.updateMatrixWorld();
      }
      if (isRaining) {
        rainPoints.position.set(pos.x, 0, pos.z);
        const attr = rainGeo.getAttribute("position");
        for (let i = 0; i < rainCount; i++) {
          let y = attr.getY(i) - 0.95;
          if (y < 0) y = 34;
          attr.setY(i, y);
        }
        attr.needsUpdate = true;
      }
    }
  };
}
