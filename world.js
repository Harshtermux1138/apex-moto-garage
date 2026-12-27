import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const DEFAULT_LAT = 23.0225; // Ahmedabad fallback
const DEFAULT_LON = 72.5714;

function makeRoadTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#14181f";
  g.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 12000; i++) {
    const v = 18 + ((i * 37) % 24);
    g.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    g.fillRect((i * 73) % 512, (i * 139) % 512, 2, 2);
  }
  g.fillStyle = "rgba(226,232,240,0.55)";
  g.fillRect(18, 0, 6, 512);
  g.fillRect(488, 0, 6, 512);
  g.fillStyle = "rgba(250,204,21,0.85)";
  for (let y = 0; y < 512; y += 64) {
    g.fillRect(252, y + 8, 8, 36);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  return tex;
}

function makeBuildingTexture(litRatio = 0.45) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#121824";
  g.fillRect(0, 0, 256, 512);

  for (let y = 14; y < 498; y += 22) {
    for (let x = 14; x < 242; x += 26) {
      const r = Math.random();
      if (r < litRatio) {
        g.fillStyle = r < litRatio * 0.65 ? "#fde68a" : "#bae6fd";
      } else {
        g.fillStyle = "#1e293b";
      }
      g.fillRect(x, y, 16, 12);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function getSkyPaletteByHour(hour) {
  if (hour >= 6 && hour < 8.5) {
    return { sky: 0xf59e0b, fog: 0xd97706, sun: 0xffe4b5, sunInt: 1.5, isNight: false };
  }
  if (hour >= 8.5 && hour < 17) {
    return { sky: 0x7db3e6, fog: 0xb6d0e8, sun: 0xfff8e7, sunInt: 2.0, isNight: false };
  }
  if (hour >= 17 && hour < 19.5) {
    return { sky: 0x1e1b3a, fog: 0x2e254f, sun: 0xffb38a, sunInt: 1.15, isNight: true };
  }
  return { sky: 0x060b16, fog: 0x0b1324, sun: 0x93c5fd, sunInt: 0.6, isNight: true };
}

export function createApexWorld(scene, dirLight, options = {}) {
  const track = { cx: 185, cz: -340, r: 95 };
  const traffic = [];
  const streetLamps = [];
  const groundMeshes = [];
  let isRaining = false;
  let lastClockCheck = 0;
  let customMapLoaded = false;

  const fallbackGroup = new THREE.Group();
  scene.add(fallbackGroup);

  const cityFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(1600, 1600),
    new THREE.MeshStandardMaterial({ color: 0x0d121a, roughness: 0.96, metalness: 0.04 })
  );
  cityFloor.rotation.x = -Math.PI / 2;
  cityFloor.receiveShadow = true;
  fallbackGroup.add(cityFloor);
  groundMeshes.push(cityFloor);

  const roadMat = new THREE.MeshStandardMaterial({
    map: makeRoadTexture(),
    roughness: 0.72,
    metalness: 0.14
  });
  const highway = new THREE.Mesh(new THREE.PlaneGeometry(30, 880), roadMat);
  highway.rotation.x = -Math.PI / 2;
  highway.position.set(0, 0.02, -260);
  highway.receiveShadow = true;
  fallbackGroup.add(highway);
  groundMeshes.push(highway);

  const curbMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9, metalness: 0.05 });
  for (const side of [-18.5, 18.5]) {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(7, 0.28, 880), curbMat);
    sw.position.set(side, 0.14, -260);
    sw.receiveShadow = true;
    fallbackGroup.add(sw);
    groundMeshes.push(sw);
  }

  const crossGeo = new THREE.PlaneGeometry(360, 22);
  for (const cz of [40, -41, -200]) {
    const cross = new THREE.Mesh(crossGeo, roadMat);
    cross.rotation.x = -Math.PI / 2;
    cross.position.set(0, 0.015, cz);
    cross.receiveShadow = true;
    fallbackGroup.add(cross);
    groundMeshes.push(cross);
  }

  const ringMat = new THREE.MeshStandardMaterial({
    color: 0x1e2530,
    roughness: 0.7,
    metalness: 0.18,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(new THREE.RingGeometry(track.r - 13, track.r + 13, 72), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(track.cx, 0.03, track.cz);
  ring.receiveShadow = true;
  fallbackGroup.add(ring);
  groundMeshes.push(ring);

  const railMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.4 });
  const railGeo = new THREE.BoxGeometry(0.5, 0.7, 33);
  for (let z = -220; z >= -690; z -= 36) {
    for (const x of [-14.8, 14.8]) {
      if (x > 0 && (z === -328 || z === -364)) continue; // exit to the circuit
      const rail = new THREE.Mesh(railGeo, railMat);
      rail.position.set(x, 0.55, z);
      fallbackGroup.add(rail);
    }
  }

  const bldgTexA = makeBuildingTexture(0.5);
  const bldgTexB = makeBuildingTexture(0.32);
  const matA = new THREE.MeshStandardMaterial({ map: bldgTexA, roughness: 0.55, metalness: 0.25 });
  const matB = new THREE.MeshStandardMaterial({ map: bldgTexB, roughness: 0.6, metalness: 0.2 });
  const bldgGeo = new THREE.BoxGeometry(24, 1, 24);

  for (let gx = -2; gx <= 2; gx++) {
    for (let gz = -2; gz <= 2; gz++) {
      if (gx === 0) continue; // the highway runs along x = 0
      const h = 22 + ((Math.abs(gx * 17 + gz * 31) % 6) * 11);
      const b = new THREE.Mesh(bldgGeo, (gx + gz) % 2 === 0 ? matA : matB);
      b.scale.set(1, h, 1);
      b.position.set(gx * 82, h / 2, gz * 82);
      b.castShadow = true;
      b.receiveShadow = true;
      fallbackGroup.add(b);
    }
  }

  const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 9, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.4 });
  const bulbGeo = new THREE.SphereGeometry(0.38, 8, 8);
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  for (let z = 140; z >= -640; z -= 55) {
    for (const side of [-16, 16]) {
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(side, 4.5, z);
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(side > 0 ? -1.1 : 1.1, 4.2, 0);
      pole.add(bulb);
      fallbackGroup.add(pole);
      streetLamps.push(bulb);
    }
  }

  const carGeo = new THREE.BoxGeometry(2.1, 1.45, 4.4);
  const colors = [0x334155, 0x991b1b, 0x1d4ed8, 0x475569, 0x0f766e];
  for (let i = 0; i < 10; i++) {
    const car = new THREE.Mesh(
      carGeo,
      new THREE.MeshStandardMaterial({ color: colors[i % colors.length], roughness: 0.35, metalness: 0.6 })
    );
    car.position.set(i % 2 === 0 ? -6.5 : 6.5, 0.75, -230 - i * 44);
    car.castShadow = true;
    car.userData = { spd: 14 + (i % 4) * 3.5, passed: false };
    fallbackGroup.add(car);
    traffic.push(car);
  }

  const customMapGroup = new THREE.Group();
  scene.add(customMapGroup);

  const mapUrl = options.mapUrl
    || (options.supabaseUrl ? `${options.supabaseUrl}/storage/v1/object/public/models/map.glb` : "");

  if (mapUrl) {
    const loader = new GLTFLoader();
    loader.load(
      mapUrl,
      (gltf) => {
        const root = gltf.scene;
        const mapMeshes = [];
        root.traverse((ch) => {
          if (ch.isMesh) {
            ch.castShadow = true;
            ch.receiveShadow = true;
            if (ch.material) {
              ch.material.side = THREE.DoubleSide;
            }
            mapMeshes.push(ch);
          }
        });

        const box = new THREE.Box3().setFromObject(root);
        if (!box.isEmpty()) {
          root.position.y -= box.min.y;
          root.updateMatrixWorld(true);
        }

        customMapGroup.clear();
        customMapGroup.add(root);
        fallbackGroup.visible = false;
        customMapLoaded = true;
        groundMeshes.length = 0;
        groundMeshes.push(...mapMeshes);
        options.onMapLoaded?.(root, new THREE.Box3().setFromObject(root));
      },
      undefined,
      () => {
        fallbackGroup.visible = true;
        customMapLoaded = false;
      }
    );
  }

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
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=precipitation,rain,weather_code`
      );
      if (!res.ok) return;
      const data = await res.json();
      const code = data?.current?.weather_code ?? 0;
      const rain = data?.current?.rain ?? 0;
      isRaining = rain > 0 || (code >= 51 && code <= 67) || (code >= 80 && code <= 99);
      rainPoints.visible = isRaining;
      applyTimeOfDay();
    } catch {}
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

  const raycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);

  function getGroundHeight(x, z, currentY = 0) {
    if (!groundMeshes.length) return 0;
    const originY = Math.max(currentY + 12, 180);
    raycaster.set(new THREE.Vector3(x, originY, z), downDir);
    raycaster.far = originY + 250;
    const hits = raycaster.intersectObjects(groundMeshes, true);
    if (!hits.length) return null;

    // Pick the highest surface at or just above the bike so it doesn't snap to a roof 60m up
    let best = hits[0].point.y;
    for (const h of hits) {
      if (h.point.y <= currentY + 3.2 && h.point.y > best) {
        best = h.point.y;
      } else if (h.point.y < best && best > currentY + 4) {
        best = h.point.y;
      }
    }
    return best;
  }

  return {
    track,
    traffic,
    isCustomMapLoaded: () => customMapLoaded,
    getGroundHeight,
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
