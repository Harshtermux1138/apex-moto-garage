import * as THREE from "three";
import { sweptCircleAabbFirstHit, isCityBuildingObstacle, sweptPostHit } from "./game/city-collision.mjs";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { batchAuthoredCity } from "./game/city-batch.mjs";
import { buildCar } from "./game/models.js";
import { addTrackAssets } from "./game/track-assets.js";
import { getSkyPaletteByHour, getSunPosition } from "./game/day-night.mjs";
import { findOpenSpots, createSnowPines, toLocalSpots } from "./game/snow-trees.mjs";
import { addWinterScenery, makeWinterSky, makeWinterRoadTexture, makeSnowTexture, makeOvercastSky, makeClearSky } from "./game/winter.js";
import { buildProceduralCity } from "./game/procedural-city.mjs";
import { loadDetailedCityAssets } from "./game/city-asset-dressing.mjs";

function makeRoadTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const base = g.createLinearGradient(0, 0, 512, 512);
  base.addColorStop(0, "#343a40"); base.addColorStop(0.5, "#252b31"); base.addColorStop(1, "#30363d");
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  // Deterministic asphalt aggregate, subtle tyre wear and repaired patches.
  let seed = 0x51a7;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 26000; i++) {
    const v = 48 + Math.floor(rand() * 58), a = 0.08 + rand() * 0.2;
    g.fillStyle = `rgba(${v},${v + 3},${v + 7},${a})`;
    const x = rand() * 512, y = rand() * 512, r = 0.35 + rand() * 1.25;
    g.fillRect(x, y, r, r);
  }
  for (let i = 0; i < 34; i++) {
    const x = rand() * 512, y = rand() * 512, w = 12 + rand() * 54, h = 8 + rand() * 28;
    g.fillStyle = "rgba(9,14,20,0.09)"; g.fillRect(x, y, w, h);
    g.strokeStyle = "rgba(180,188,194,0.08)"; g.lineWidth = 1; g.strokeRect(x + 1, y + 1, w - 2, h - 2);
  }
  for (const x of [120, 256, 392]) {
    const wear = g.createLinearGradient(x - 8, 0, x + 8, 0);
    wear.addColorStop(0, "rgba(0,0,0,0)"); wear.addColorStop(0.5, "rgba(7,12,18,0.12)"); wear.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = wear; g.fillRect(x - 8, 0, 16, 512);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 36);
  tex.anisotropy = 8;
  return tex;
}
function makeRoadRoughnessTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#a0a0a0";
  g.fillRect(0, 0, 512, 512);
  let seed = 0x3a91;
  const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let i = 0; i < 18000; i++) {
    const value = 92 + Math.floor(rand() * 105);
    g.fillStyle = `rgb(${value},${value},${value})`;
    const size = 0.4 + rand() * 2.1;
    g.fillRect(rand() * 512, rand() * 512, size, size);
  }
  for (let i = 0; i < 28; i++) {
    g.fillStyle = `rgba(35,35,35,${0.06 + rand() * 0.12})`;
    g.fillRect(rand() * 512, rand() * 512, 12 + rand() * 56, 8 + rand() * 36);
  }
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 36);
  texture.anisotropy = 8;
  return texture;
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

function makeSky(top, horizon) {
  const c = document.createElement("canvas");
  c.width = 2;
  c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  const hex = (n) => `#${n.toString(16).padStart(6, "0")}`;
  grad.addColorStop(0, hex(top));
  grad.addColorStop(0.55, hex(horizon));
  g.fillStyle = grad;
  g.fillRect(0, 0, 2, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGrassTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#3f5433";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) {
    g.fillStyle = ["#34472a", "#4d6340", "#5a6b3e", "#4a4a34"][i % 4];
    g.fillRect(Math.random() * 256, Math.random() * 256, 2, 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(100, 100);
  return tex;
}

function addScenery(group) {
  const count = 260;
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.34, 3, 7), new THREE.MeshStandardMaterial({ color: 0x4a3426, roughness: 1 }), count);
  const crowns = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.1, 1), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, flatShading: true }), count);
  const o = new THREE.Object3D(), tint = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (23 + Math.random() * 45);
    let z = -218 - Math.random() * 480;
    if (side > 0 && z < -310 && z > -385) z -= 90; // keep the circuit exit clear
    const s = 0.7 + Math.random() * 0.8;
    o.position.set(x, 1.5 * s, z);
    o.scale.setScalar(s);
    o.rotation.y = Math.random() * 6.28;
    o.updateMatrix();
    trunks.setMatrixAt(i, o.matrix);
    o.position.y = 4.2 * s;
    o.scale.set(s, s * 1.15, s);
    o.updateMatrix();
    crowns.setMatrixAt(i, o.matrix);
    crowns.setColorAt(i, tint.setHSL(0.26 + Math.random() * 0.07, 0.4, 0.2 + Math.random() * 0.12));
  }
  trunks.castShadow = crowns.castShadow = true;
  group.add(trunks, crowns);

  const rock = new THREE.MeshStandardMaterial({ color: 0x3b4a63, roughness: 1, flatShading: true });
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2;
    const h = 90 + ((i * 53) % 110);
    const m = new THREE.Mesh(new THREE.ConeGeometry(130 + ((i * 29) % 70), h, 7), rock);
    m.position.set(Math.cos(a) * 850, h / 2 - 4, -260 + Math.sin(a) * 850);
    m.rotation.y = i;
    group.add(m);
  }
}

// Uploaded models. The box rails stay if a file fails to load.
function loadProps(group, rails, winter) {
  const loader = new GLTFLoader();
  loader.load("./glbs/w-beam-guardrail.glb", (gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const parts = [], box = new THREE.Box3();
    gltf.scene.traverse((o) => {
      if (!o.isMesh || !/^Galv/.test(o.material.name)) return;
      const geo = o.geometry.clone().applyMatrix4(o.matrixWorld);
      geo.computeBoundingBox();
      box.union(geo.boundingBox);
      parts.push({ geo, mat: o.material });
    });
    if (!parts.length) return;
    const length = box.max.x - box.min.x, mid = box.getCenter(new THREE.Vector3());
    const spots = [];
    for (const x of [-14.8, 14.8]) {
      for (let z = -204; z - length >= -708; z -= length) {
        const c = z - length / 2;
        if (x > 0 && c - length / 2 < -311 && c + length / 2 > -381) continue; // circuit exit
        if (x > 0 && c - length / 2 < -248 && c + length / 2 > -272) continue; // east road junction
        spots.push([x, c]);
      }
    }
    const dummy = new THREE.Object3D();
    for (const { geo, mat } of parts) {
      geo.translate(-mid.x, -box.min.y, -mid.z);
      const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
      spots.forEach(([x, z], i) => {
        dummy.position.set(x, 0, z);
        dummy.rotation.y = x < 0 ? Math.PI / 2 : -Math.PI / 2;
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.castShadow = true;
      group.add(mesh);
    }
    rails.forEach((r) => r.removeFromParent());
  });
  if (!winter) return;
  loader.load("./glbs/classic-snowman.glb", (gltf) => {
    for (const [x, z] of [[-20.5, -238], [20.5, -232], [-20.5, -430], [20.5, -540]]) {
      const snowman = gltf.scene.clone(true);
      snowman.position.set(x, 0.93, z);
      snowman.rotation.y = x < 0 ? Math.PI / 4 : -Math.PI / 4;
      group.add(snowman);
    }
  });
}

// Prepare authored city GLB materials after loading. Keep this pass conservative:
 // preserve the source PBR values while ensuring texture color spaces and mobile-safe filtering.
function prepareCityMaterials(root, mapId = "") {
  // Frostbay has flat PBR slots but no image textures/UV maps. Restore visual
  // separation between snow, asphalt, water, concrete, glass and metal.
  const palette = {
    FM_Fresh_WinterSnow: [0xb8c5d1, 0.9, 0.0],
    FM_Urban_SnowyGround: [0x8795a3, 0.92, 0.0],
    FM_Seawall_Concrete: [0x667582, 0.88, 0.0],
    FM_Viaduct_Concrete: [0x5e6c7a, 0.86, 0.0],
    FM_Plaza_SnowStone: [0x9ba8b4, 0.82, 0.0],
    FM_Harbor_Bay_Water: [0x17465c, 0.28, 0.12],
    FM_Wet_Winter_Asphalt: [0x303b47, 0.84, 0.03],
    FM_Road_WhiteLine: [0xcbd5df, 0.5, 0.0],
    FM_Struct_DarkSteel: [0x344454, 0.48, 0.72],
    FM_Tower_GraniteStone: [0x788491, 0.72, 0.12],
    FM_Tower_ObsidianGlass: [0x1b3044, 0.2, 0.34],
    FM_Tower_SteelBlueGlass: [0x294760, 0.24, 0.3],
    FM_Facade_MullionMetal: [0x425465, 0.42, 0.72],
    FM_Midrise_WarmStone: [0x9a8977, 0.78, 0.04],
    FM_Midrise_SlateBrick: [0x65717e, 0.84, 0.05],
    FM_Nordic_PineGreen: [0x315b49, 0.9, 0.0],
    FM_Tree_Bark: [0x554238, 0.9, 0.0]
  };
  root.traverse((object) => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!material) continue;
      if (mapId === "frostbay" && palette[material.name]) {
        const [color, roughness, metalness] = palette[material.name];
        material.color?.setHex(color);
        material.roughness = roughness;
        material.metalness = metalness;
        if (material.name === "FM_Harbor_Bay_Water") material.envMapIntensity = 0.65;
      }
      for (const [key, texture] of Object.entries(material)) {
        if (!texture?.isTexture) continue;
        if (key === "map" || key === "emissiveMap") texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 8; // sharp road markings into the distance
        texture.needsUpdate = true;
      }
      if ("envMapIntensity" in material && !Number.isFinite(material.envMapIntensity)) material.envMapIntensity = 1;
      material.needsUpdate = true;
    }
  });
}

const LA_SUN = { x: 250, y: 270, z: -235 };
const SUN_DIRECTION = new THREE.Vector3(LA_SUN.x, LA_SUN.y, LA_SUN.z).normalize();

export function createApexWorld(scene, dirLight, options = {}) {
  const winter = options.theme === "winter";
  const track = { cx: 185, cz: -340, r: 95 };
  // The authored city districts replace the previous generated track/map.
  // The authored city GLBs already provide the environment. Do not build the legacy procedural terrain, trees and rocks on top of them.
  const environment = { setWetness() {} };
  const traffic = [];
  const streetLamps = [];
  const streetLampLights = [];
  const groundMeshes = [];
  const fallbackGroundMeshes = [];
  const groundCellSize = 64;
  const groundSpatialIndex = new Map();
  const cityObstacleIndex = new Map();
  const overflowCityObstacles = [];
  const cityObstacleCellSize = 64;
  const overflowGroundMeshes = { ground: [], fallback: [] };
  function groundCellKey(x, z) { return `${x},${z}`; }
  function indexGroundMesh(mesh, kind) {
    const bounds = new THREE.Box3().setFromObject(mesh);
    if (bounds.isEmpty()) return;
    const minX = Math.floor(bounds.min.x / groundCellSize), maxX = Math.floor(bounds.max.x / groundCellSize);
    const minZ = Math.floor(bounds.min.z / groundCellSize), maxZ = Math.floor(bounds.max.z / groundCellSize);
    // Avoid indexing pathological city-wide meshes into hundreds of cells.
    if ((maxX - minX + 1) * (maxZ - minZ + 1) > 256) {
      // Keep very large road/terrain meshes queryable without duplicating them
      // into hundreds of grid buckets.
      overflowGroundMeshes[kind].push(mesh);
      return;
    }
    for (let gx = minX; gx <= maxX; gx++) for (let gz = minZ; gz <= maxZ; gz++) {
      const key = groundCellKey(gx, gz);
      let bucket = groundSpatialIndex.get(key);
      if (!bucket) { bucket = { ground: [], fallback: [] }; groundSpatialIndex.set(key, bucket); }
      if (!bucket[kind].includes(mesh)) bucket[kind].push(mesh);
    }
  }
  function groundCandidates(x, z, kind) {
    const local = groundSpatialIndex.get(groundCellKey(Math.floor(x / groundCellSize), Math.floor(z / groundCellSize)))?.[kind] || [];
    return overflowGroundMeshes[kind].length ? local.concat(overflowGroundMeshes[kind]) : local;
  }

  // Split Frostbay's merged building triangles into local collision chunks.
  function indexFrostbayCollisionMesh(sourceMesh, district) {
    const sourceGeometry = sourceMesh.geometry;
    const position = sourceGeometry?.getAttribute("position");
    const index = sourceGeometry?.getIndex();
    if (!position || !index) return;
    const sourceGroups = sourceGeometry.groups.length
      ? sourceGeometry.groups
      : [{ start: 0, count: index.count, materialIndex: 0 }];
    const cells = new Map();
    const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
    const localA = new THREE.Vector3(), localB = new THREE.Vector3(), localC = new THREE.Vector3();
    for (const group of sourceGroups) {
      const end = Math.min(index.count, group.start + group.count);
      for (let i = group.start; i + 2 < end; i += 3) {
        const ia = index.getX(i), ib = index.getX(i + 1), ic = index.getX(i + 2);
        localA.fromBufferAttribute(position, ia);
        localB.fromBufferAttribute(position, ib);
        localC.fromBufferAttribute(position, ic);
        a.copy(localA).applyMatrix4(sourceMesh.matrixWorld);
        b.copy(localB).applyMatrix4(sourceMesh.matrixWorld);
        d.copy(localC).applyMatrix4(sourceMesh.matrixWorld);
        const minX = Math.min(a.x, b.x, d.x), maxX = Math.max(a.x, b.x, d.x);
        const minZ = Math.min(a.z, b.z, d.z), maxZ = Math.max(a.z, b.z, d.z);
        let minCellX = Math.floor(minX / cityObstacleCellSize), maxCellX = Math.floor(maxX / cityObstacleCellSize);
        let minCellZ = Math.floor(minZ / cityObstacleCellSize), maxCellZ = Math.floor(maxZ / cityObstacleCellSize);
        if ((maxCellX - minCellX + 1) * (maxCellZ - minCellZ + 1) > 4) {
          const cx = Math.floor((a.x + b.x + d.x) / 3 / cityObstacleCellSize);
          const cz = Math.floor((a.z + b.z + d.z) / 3 / cityObstacleCellSize);
          minCellX = maxCellX = cx;
          minCellZ = maxCellZ = cz;
        }
        for (let cx = minCellX; cx <= maxCellX; cx++) for (let cz = minCellZ; cz <= maxCellZ; cz++) {
          const key = groundCellKey(cx, cz);
          let cell = cells.get(key);
          if (!cell) {
            cell = { groups: new Map(), minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, minZ: Infinity, maxZ: -Infinity };
            cells.set(key, cell);
          }
          let vertices = cell.groups.get(group.materialIndex);
          if (!vertices) { vertices = []; cell.groups.set(group.materialIndex, vertices); }
          vertices.push(localA.x, localA.y, localA.z, localB.x, localB.y, localB.z, localC.x, localC.y, localC.z);
          cell.minX = Math.min(cell.minX, a.x, b.x, d.x); cell.maxX = Math.max(cell.maxX, a.x, b.x, d.x);
          cell.minY = Math.min(cell.minY, a.y, b.y, d.y); cell.maxY = Math.max(cell.maxY, a.y, b.y, d.y);
          cell.minZ = Math.min(cell.minZ, a.z, b.z, d.z); cell.maxZ = Math.max(cell.maxZ, a.z, b.z, d.z);
        }
      }
    }
    for (const [key, cell] of cells) {
      const vertices = [];
      const geometry = new THREE.BufferGeometry();
      for (const [materialIndex, values] of cell.groups) {
        const start = vertices.length / 3;
        for (let i = 0; i < values.length; i++) vertices.push(values[i]);
        geometry.addGroup(start, values.length / 3, materialIndex);
      }
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
      const collider = new THREE.Mesh(geometry, sourceMesh.material);
      collider.matrixAutoUpdate = false;
      // These colliders are raycast-only and not parented into the rendered scene;
      // bake the source world matrix into their local matrix for stable raycasts.
      collider.matrix.copy(sourceMesh.matrixWorld);
      collider.matrixWorld.copy(sourceMesh.matrixWorld);
      collider.matrixWorldNeedsUpdate = false;
      collider.name = sourceMesh.name + "_collision_" + key;
      district.collisionMeshes.push(collider);
      const obstacle = { mesh: collider, minX: cell.minX - 0.08, maxX: cell.maxX + 0.08, minZ: cell.minZ - 0.08, maxZ: cell.maxZ + 0.08 };
      let bucket = cityObstacleIndex.get(key);
      if (!bucket) { bucket = []; cityObstacleIndex.set(key, bucket); }
      bucket.push(obstacle);
    }
  }
  let isRaining = false, isNight = false, currentHour = new Date().getHours();
  let lastClockCheck = 0;
  const loadedDistrictBounds = new Map();
  function isCustomMapLoaded(x, z) {
    if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
    for (const bounds of loadedDistrictBounds.values()) {
      if (x >= bounds.min.x && x <= bounds.max.x && z >= bounds.min.z && z <= bounds.max.z) return true;
    }
    return false;
  }

  const roadRoughnessTexture = winter ? null : makeRoadRoughnessTexture();
  const roadMat = new THREE.MeshStandardMaterial({
    map: winter ? makeWinterRoadTexture() : makeRoadTexture(),
    roughnessMap: roadRoughnessTexture,
    bumpMap: roadRoughnessTexture,
    bumpScale: winter ? 0 : 0.018,
    roughness: 0.88,
    metalness: 0.025
  });

  // Three authored, real-scale city districts are arranged as one traversable map.
  // Only nearby districts are resident to keep memory and GPU use manageable on phones.
  const mapAssetGroup = new THREE.Group();
  mapAssetGroup.name = "apex-real-city-world";
  scene.add(mapAssetGroup);

  const fuelStations = [];
  function addFuelStation(x, z, label) {
    const station = new THREE.Group();
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.48, metalness: 0.22 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.42, metalness: 0.48 });
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.34, metalness: 0.18 });
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(12, 0.45, 8), canopyMat);
    canopy.position.y = 4.4; canopy.castShadow = true; station.add(canopy);
    for (const px of [-5.2, 5.2]) for (const pz of [-3.2, 3.2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 4.2, 0.24), trimMat);
      post.position.set(px, 2.1, pz); post.castShadow = true; station.add(post);
    }
    for (const px of [-2.4, 2.4]) {
      const pump = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.45, 0.7), pumpMat);
      pump.position.set(px, 0.95, 0); pump.castShadow = true; station.add(pump);
    }
    station.position.set(x, 0, z);
    mapAssetGroup.add(station);
    fuelStations.push({ x, z, label, radius: 19 });
    return station;
  }
  const cityMaps = {
    "los-angeles": { url: "./glbs/downtown-los-angeles.glb", label: "Downtown Los Angeles" },
    "procedural-mega-city": { url: null, label: "Ring Interchange City" },
    "northport": { url: "./glbs/northport-winter-loop.glb", label: "Northport Winter Metropolis" }
  };
  const selectedMapId = Object.hasOwn(cityMaps, options.cityMap) ? options.cityMap : "los-angeles";
  const selectedMap = cityMaps[selectedMapId];
  let parkStation = null;
  if (selectedMapId === "los-angeles") {
    // On the park lawn; lifted onto the hill once the city has loaded.
    parkStation = addFuelStation(132, 126, "Downtown Park Fuel");
  } else if (selectedMapId === "northport") {
    // The authored GLB gas-plaza nodes are at (238, 60) and (34, 196).
    // The city loader recentres the source Z bounds by +15 metres.
    addFuelStation(238, 75, "Northport East Fuel");
    addFuelStation(34, 211, "Northport South Fuel");
  } else if (selectedMapId === "procedural-mega-city") {
    addFuelStation(-570, 100, selectedMap.label + " Fuel");
  }
  // Exactly one city is resident for this session; switching maps reloads
  // the game so the previous GLB and its GPU resources are released.
  const districts = [
    { id: selectedMapId, url: selectedMap.url, centerX: 0, state: "idle", root: null, bounds: null, grounds: [], meshes: [], collisionMeshes: [], fallbackGrounds: [], drivable: [], failures: 0, retryAt: 0 }
  ];
  // The city model is stored compressed to roughly halve the first download.
  const districtLoader = new GLTFLoader();
  districtLoader.setMeshoptDecoder(MeshoptDecoder);
  const maxAnisotropy = Math.min(options.renderer?.capabilities?.getMaxAnisotropy?.() || 1, options.isMobile ? 8 : 16);
  let currentQuality = "high";

  function addCityConnector(x, length) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(length, 30), roadMat);
    road.name = "apex-city-connector-highway";
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.045, 0);
    road.receiveShadow = true;
    mapAssetGroup.add(road);
    groundMeshes.push(road);
  }
  // The selected city is a self-contained map; no inter-city connector is needed.

  function disposeDistrict(district) {
    if (!district.root) return;
    mapAssetGroup.remove(district.root);
    for (const mesh of district.grounds) {
      const index = groundMeshes.indexOf(mesh);
      if (index !== -1) groundMeshes.splice(index, 1);
    }
    for (const mesh of district.meshes) {
      const index = fallbackGroundMeshes.indexOf(mesh);
      if (index !== -1) fallbackGroundMeshes.splice(index, 1);
    }
    for (const collider of district.collisionMeshes) collider.geometry?.dispose?.();
    district.collisionMeshes = [];
    district.root.traverse((object) => {
      if (!object.isMesh) return;
      object.geometry?.dispose?.();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!material) continue;
        for (const value of Object.values(material)) {
          if (value?.isTexture) value.dispose?.();
        }
        material.dispose?.();
      }
    });
    district.root = null;
    district.bounds = null;
    district.grounds = [];
    district.meshes = [];
    district.collisionMeshes = [];
    district.fallbackGrounds = [];
    district.drivable = [];
    loadedDistrictBounds.delete(district.id);
    groundSpatialIndex.clear();
    cityObstacleIndex.clear();
    overflowCityObstacles.length = 0;
    overflowGroundMeshes.ground.length = 0;
    overflowGroundMeshes.fallback.length = 0;
    lastGroundSampleAt = 0;
    district.state = "idle";
  }

  function failDistrict(district, error) {
    district.failures += 1;
    // Keep retrying transient CDN/network failures instead of permanently disabling a city.
    district.state = "error";
    district.retryAt = performance.now() + Math.min(30000, 1500 * (2 ** Math.min(5, district.failures - 1)));
    console.warn("Apex world: city district load failed", district.id, error);
    const reason = error?.message || (Number.isFinite(error?.target?.status) ? `HTTP ${error.target.status}` : String(error || "Unknown GLB loading error"));
    options.onDistrictState?.(district.id, district.state, { attempt: district.failures, retryInMs: Math.max(0, district.retryAt - performance.now()), error: reason });
  }

  function loadDistrict(district) {
    if (district.state === "loading" || district.state === "loaded") return;
    if (performance.now() < district.retryAt) return;
    district.state = "loading";
    options.onDistrictState?.(district.id, "loading", { attempt: district.failures + 1 });
    if (district.id === "procedural-mega-city") {
      try {
        const generated = buildProceduralCity(THREE, roadMat);
        district.root = generated.root;
        mapAssetGroup.add(district.root);
        // Load authored, textured city-kit GLBs in the background and batch
        // repeated architecture/foliage into InstancedMeshes. The drivable
        // road graph and its collision index remain unchanged.
        loadDetailedCityAssets({ THREE, root: district.root, loader: districtLoader })
          .then((summary) => console.info("Apex real city assets ready", summary))
          .catch((error) => console.warn("Apex city asset dressing unavailable; retaining safe fallback", error));
        district.root.updateMatrixWorld(true);
        district.bounds = generated.bounds;
        district.meshes = [generated.roads];
        district.collisionMeshes = generated.obstacles.map((obstacle) => obstacle.mesh);
        for (const obstacle of generated.obstacles) {
          const minCellX = Math.floor(obstacle.minX / cityObstacleCellSize), maxCellX = Math.floor(obstacle.maxX / cityObstacleCellSize);
          const minCellZ = Math.floor(obstacle.minZ / cityObstacleCellSize), maxCellZ = Math.floor(obstacle.maxZ / cityObstacleCellSize);
          for (let cx = minCellX; cx <= maxCellX; cx++) for (let cz = minCellZ; cz <= maxCellZ; cz++) {
            const key = groundCellKey(cx, cz);
            let bucket = cityObstacleIndex.get(key);
            if (!bucket) { bucket = []; cityObstacleIndex.set(key, bucket); }
            bucket.push(obstacle);
          }
        }
        // Both the road network and grass/park terrain are rideable. The road
        // mesh sits above the terrain and wins the downward contact query.
        district.grounds = [generated.roads, generated.ground];
        district.drivable = [generated.roads, generated.ground];
        groundMeshes.push(generated.roads, generated.ground);
        indexGroundMesh(generated.roads, "ground");
        indexGroundMesh(generated.ground, "ground");
        district.state = "loaded";
        district.failures = 0;
        district.retryAt = 0;
        lastGroundSampleAt = 0;
        loadedDistrictBounds.set(district.id, district.bounds);
        options.onDistrictState?.(district.id, "loaded", { meshes: 1, procedural: true });
        options.onDistrictLoaded?.(district.id, district.bounds);
        options.onMapLoaded?.(district.root, district.bounds, district.id);
      } catch (error) {
        failDistrict(district, error);
      }
      return;
    }
    districtLoader.load(district.url, (gltf) => {
      const authored = selectedMapId === "los-angeles";
      const root = authored ? batchAuthoredCity(THREE, gltf.scene) : gltf.scene;
      root.updateMatrixWorld(true);
      for (const post of root.userData.poles || []) {
        const key = groundCellKey(Math.floor(post.x / 8), Math.floor(post.z / 8));
        if (!posts.has(key)) posts.set(key, []);
        posts.get(key).push(post);
      }
      const sourceBounds = new THREE.Box3().setFromObject(root);
      if (sourceBounds.isEmpty()) {
        failDistrict(district, new Error("The GLB contains no visible mesh bounds"));
        return;
      }
      const center = sourceBounds.getCenter(new THREE.Vector3());
      const cityVerticalSpan = Math.max(1, sourceBounds.max.y - sourceBounds.min.y);
      root.position.x += district.centerX - center.x;
      root.position.z -= center.z;
      // City GLBs are authored in metres with their streets at world Y=0.
      // Do not lift the entire city to its lowest bounding-box point: underground
      // or below-grade geometry can make min.y negative and float every street.
      root.updateMatrixWorld(true);

      root.traverse((object) => {
        if (!object.isMesh) return;
        district.meshes.push(object);
        object.castShadow = false;
        // Preselect broad, nearly-horizontal surfaces in the lower city band.
        // Do not assume the road is at world Y=0: city GLBs can use different
        // vertical origins and may contain below-grade geometry.
        object.geometry?.computeBoundingBox?.();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        const materialNames = materials.map((material) => material?.name || "").join(" ");
        const parentNames = [object.parent?.name, object.parent?.parent?.name].filter(Boolean).join(" ");
        const meshNames = [object.name, object.geometry?.name, parentNames].filter(Boolean).join(" ");
        // Driving surfaces are deliberately narrower than visual ground:
        // sidewalks, plazas, lawns, curbs and snow blankets must never support a bike.
        const roadLike = /Road|Roadway|RoadSurface|DriveLane|Drivable|LaneSurface|LaneMark|Street|Highway|Bridge|Asphalt|Tarmac|Carriageway|Expressway|Motorway|Ramp/i.test(`${meshNames} ${materialNames}`);
        const isGround = roadLike || /Ground/i.test(meshNames)
          || /Paint|Curb|Walk|Lawn|Plaza|Edge/i.test(materialNames);
        // Vehicles embedded in an authored city GLB are visual traffic/parked props,
        // not building walls. Treating their body meshes as solid city obstacles
        // produces a sudden backward shove when the motorcycle touches a car.
        const isVehicle = /(?:^|[\s_.-])(Car|Vehicle|Traffic|Automobile|Bus|Truck|Van)(?:$|[\s_.-])/i.test(meshNames + " " + materialNames);
        let meshBounds = null, meshSize = null, isBroadFlatSurface = false;
        if (object.geometry?.boundingBox) {
          meshBounds = new THREE.Box3().setFromObject(object);
          meshSize = meshBounds.getSize(new THREE.Vector3());
          const horizontalArea = meshSize.x * meshSize.z;
          isBroadFlatSurface = meshSize.y <= Math.max(0.35, cityVerticalSpan * 0.002)
            && horizontalArea >= 25
            && meshBounds.max.y <= sourceBounds.min.y + cityVerticalSpan * 0.42;
          if (isBroadFlatSurface && !isGround && !authored) district.fallbackGrounds.push(object);
        }
        // Every walkable horizontal city surface is part of the riding world:
        // streets, pavements, plazas, parking decks and broad open-ground slabs.
        // Vertical buildings, facades and vehicles remain separate collision/visual objects.
        // The authored city names its parts: only "Ground" is rideable there
        // ("Street_" meshes are lamps and trees, not road).
        const isDriveableSurface = authored ? /^Ground_/.test(object.name) : roadLike || isGround || isBroadFlatSurface;
        if (isDriveableSurface) {
          district.drivable.push(object);
          object.userData.apexDrivable = true;
        }
        object.receiveShadow = authored || isGround || isBroadFlatSurface;
        object.frustumCulled = true;
        if (authored ? isDriveableSurface : isGround || isBroadFlatSurface) district.grounds.push(object);
        if (object.geometry?.boundingBox && (authored ? /^Block/.test(`${object.name} ${parentNames}`) : true) && isCityBuildingObstacle(meshSize, authored ? isDriveableSurface : isGround || isBroadFlatSurface, isVehicle)) {
          // Broad phase only: index the real mesh, not its filled rectangular bounds.
          // The resolver raycasts triangles so gaps between buildings remain driveable.
          const obstacleBounds = meshBounds.clone();
          obstacleBounds.min.x -= 0.12; obstacleBounds.max.x += 0.12;
          obstacleBounds.min.z -= 0.12; obstacleBounds.max.z += 0.12;
          const obstacle = { mesh: object, minX: obstacleBounds.min.x, maxX: obstacleBounds.max.x, minZ: obstacleBounds.min.z, maxZ: obstacleBounds.max.z };
          const minCellX = Math.floor(obstacle.minX / cityObstacleCellSize), maxCellX = Math.floor(obstacle.maxX / cityObstacleCellSize);
          const minCellZ = Math.floor(obstacle.minZ / cityObstacleCellSize), maxCellZ = Math.floor(obstacle.maxZ / cityObstacleCellSize);
          if ((maxCellX - minCellX + 1) * (maxCellZ - minCellZ + 1) <= 64) {
            for (let cx = minCellX; cx <= maxCellX; cx++) for (let cz = minCellZ; cz <= maxCellZ; cz++) {
              const key = `${cx},${cz}`;
              let bucket = cityObstacleIndex.get(key);
              if (!bucket) { bucket = []; cityObstacleIndex.set(key, bucket); }
              bucket.push(obstacle);
            }
          } else {
            overflowCityObstacles.push(obstacle);
          }
        }
      });

      prepareCityMaterials(root, selectedMapId);
      district.root = root;
      mapAssetGroup.add(root);
      root.updateMatrixWorld(true);
      district.bounds = new THREE.Box3().setFromObject(root);
      district.grounds.forEach((mesh) => groundMeshes.push(mesh));
      district.fallbackGrounds.forEach((mesh) => fallbackGroundMeshes.push(mesh));
      district.grounds.forEach((mesh) => indexGroundMesh(mesh, "ground"));
      district.fallbackGrounds.forEach((mesh) => indexGroundMesh(mesh, "fallback"));
      district.state = "loaded";
      district.failures = 0;
      district.retryAt = 0;
      lastGroundSampleAt = 0;
      loadedDistrictBounds.set(district.id, district.bounds);
      if (parkStation) parkStation.position.y = castGroundAt(132, 126, null) ?? 0;
      options.onDistrictState?.(district.id, "loaded", { meshes: district.grounds.length });
      options.onDistrictLoaded?.(district.id, district.bounds);
      options.onMapLoaded?.(root, district.bounds, district.id);
    }, (event) => {
      if (event.lengthComputable) {
        options.onDistrictState?.(district.id, "loading", {
          loadedBytes: event.loaded, totalBytes: event.total,
          progress: Math.round((event.loaded / Math.max(1, event.total)) * 100)
        });
      }
    }, (error) => failDistrict(district, error));
  }

  const trafficColors = [0xe5e7eb, 0x991b1b, 0x1d4ed8, 0x475569, 0x0f766e];
  for (let i = 0; i < 10; i++) {
    const car = buildCar(trafficColors[i % trafficColors.length]);
    // Keep fallback traffic on the procedural city's central ground boulevard:
    // it has a continuous, two-lane route under the flyovers. Authored city GLBs
    // remain responsible for their own vehicles and do not use this straight route.
    car.visible = options.theme !== "city" || selectedMapId === "procedural-mega-city";
    car.position.set(i % 2 === 0 ? -6.5 : 6.5, 0.75, -230 - i * 44);
    car.rotation.y = 0;
    car.userData = { spd: 14 + (i % 4) * 3.5, passed: false };
    scene.add(car);
    traffic.push(car);
  }
  let weatherKind = "clear";
  let winterSky = winter ? makeWinterSky(0.025) : null;

  function updateWinterSky() {
    if (!winter) return;
    const cloudOpacity = ({ clear: 0.025, partly: 0.055, cloud: 0.13, rain: 0.2, storm: 0.24, snow: 0.18 })[weatherKind] ?? 0.1;
    const nextSky = makeWinterSky(cloudOpacity);
    if (scene.background === winterSky) scene.background = nextSky;
    winterSky?.dispose?.();
    winterSky = nextSky;
  }

  function createSunGlare() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const g = canvas.getContext("2d");
    const halo = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    halo.addColorStop(0, "rgba(255,250,230,1)");
    halo.addColorStop(0.1, "rgba(255,240,200,.7)");
    halo.addColorStop(0.35, "rgba(255,220,160,.16)");
    halo.addColorStop(1, "rgba(255,210,140,0)");
    g.fillStyle = halo;
    g.fillRect(0, 0, 128, 128);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map, transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: THREE.AdditiveBlending
    }));
    sprite.scale.set(190, 190, 1);
    scene.add(sprite);
    return sprite;
  }
  let overcastSky = null, skyReflections = null, shadowsBaked = false, sunGlare = null;
  function applyTimeOfDay() {
    const now = new Date();
    currentHour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    const p = getSkyPaletteByHour(currentHour);
    const cityDaylight = selectedMapId === "procedural-mega-city" || selectedMapId === "los-angeles";
    // Slightly lower exposure so the authored city keeps its colours.
    if (selectedMapId === "los-angeles" && options.renderer) options.renderer.toneMappingExposure = 0.94;
    // Snow reflects almost everything, so Northport needs less exposure to keep detail.
    if (selectedMapId === "northport" && options.renderer) options.renderer.toneMappingExposure = 0.88;
    const overcast = options.overcast !== false && !cityDaylight;
    isNight = overcast || cityDaylight ? false : p.isNight;
    environment.setWetness(!winter && isRaining ? 1 : 0);
    if (overcast || cityDaylight) {
      overcastSky ||= selectedMapId === "los-angeles" ? makeClearSky(LA_SUN) : makeOvercastSky();
      scene.background = overcastSky;
      scene.backgroundIntensity = selectedMapId === "los-angeles" ? 1.25 : 1;
      // Glass and paint reflect the same sky the rider sees.
      if (selectedMapId === "los-angeles" && options.renderer && !skyReflections) {
        const pmrem = new THREE.PMREMGenerator(options.renderer);
        skyReflections = pmrem.fromEquirectangular(overcastSky).texture;
        scene.environment = skyReflections;
        scene.environmentIntensity = 0.95;
        pmrem.dispose();
      }
      scene.fog.color.setHex(cityDaylight ? 0xd7e2e8 : 0xcbd6e0);
      scene.fog.density = cityDaylight ? 0.00042 : 0.0021;
      dirLight.color.setHex(cityDaylight ? 0xfff5e7 : 0xeaf0f8);
      dirLight.intensity = cityDaylight ? 1.75 : 1.3;
      // A stronger sun makes the building shadows read clearly.
      if (selectedMapId === "los-angeles") {
        // Warm direct sun against cool sky light, as on a clear afternoon.
        dirLight.intensity = 3.2;
        dirLight.color.setHex(0xffe6bd);
        scene.fog.color.setHex(0xcddcec);
        scene.traverse((object) => {
          if (object.isHemisphereLight) { object.color.setHex(0xd6e4ff); object.groundColor.setHex(0xa8937a); }
        });
        sunGlare ||= createSunGlare();
      }
      streetLamps.forEach((b) => { b.visible = false; });
      streetLampLights.forEach((light) => { light.visible = false; });
      return;
    }
    if (winter) {
      scene.background = winterSky;
      const weatherDim = weatherKind === "storm" ? 0.52 : weatherKind === "rain" ? 0.7 : weatherKind === "cloud" ? 0.84 : weatherKind === "snow" ? 0.82 : 1;
      scene.backgroundIntensity = (isNight ? 0.34 : 1.05) * weatherDim;
      const winterFog = weatherKind === "storm" ? 0x8293a5 : weatherKind === "cloud" ? 0xb8c6d4 : weatherKind === "snow" ? 0xc4d2df : 0xdce9f5;
      scene.fog.color.setHex(isNight ? 0x17243a : winterFog);
      scene.fog.density = weatherKind === "storm" ? 0.0025 : weatherKind === "rain" ? 0.0019 : isNight ? 0.00155 : 0.00085;
      dirLight.color.setHex(isNight ? 0x93c5fd : weatherKind === "cloud" || weatherKind === "storm" ? 0xcbd7e4 : 0xfff4e0);
      dirLight.intensity = (isNight ? 0.62 : 1.9) * weatherDim;
      streetLamps.forEach((b) => { b.visible = isNight; });
      streetLampLights.forEach((light) => { light.visible = isNight; });
      return;
    }
    const weatherDim = weatherKind === "storm" ? 0.48 : weatherKind === "rain" ? 0.68 : weatherKind === "cloud" ? 0.82 : weatherKind === "snow" ? 0.84 : 1;
    const weatherFog = weatherKind === "storm" ? 0x465665 : weatherKind === "rain" ? 0x586b7a : weatherKind === "cloud" ? 0x8296a8 : p.fog;
    scene.backgroundIntensity = 1;
    const skyKey = p.sky + "-" + weatherKind;
    if (scene.background?.userData?.key !== skyKey) {
      scene.background?.dispose?.();
      scene.background = makeSky(new THREE.Color(p.sky).multiplyScalar(0.55 * weatherDim).getHex(), weatherFog);
      scene.background.userData.key = skyKey;
    }
    if (scene.fog) {
      scene.fog.color.setHex(weatherFog);
      scene.fog.density = isRaining ? 0.0028 : weatherKind === "cloud" ? 0.0015 : p.isNight ? 0.0014 : 0.001;
    }
    if (dirLight) {
      dirLight.color.setHex(weatherKind === "clear" ? p.sun : 0xcbd7e4);
      dirLight.intensity = p.sunInt * weatherDim;
    }
    const lampsOn = isNight || isRaining;
    streetLamps.forEach((b) => { b.visible = lampsOn; });
    streetLampLights.forEach((light) => { light.visible = lampsOn; });
    roadMat.roughness = isRaining ? 0.24 : 0.72;
    roadMat.normalScale.setScalar(isRaining ? 0.16 : 0.42);
  }

  applyTimeOfDay();

  function setWeather(condition = {}) {
    const nextKind = ["clear", "partly", "cloud", "rain", "storm", "snow"].includes(condition.kind)
      ? condition.kind : "clear";
    const changed = nextKind !== weatherKind;
    weatherKind = nextKind;
    isRaining = !winter && (weatherKind === "rain" || weatherKind === "storm");
    if (winter && changed) updateWinterSky();
    applyTimeOfDay();
  }

  const raycaster = new THREE.Raycaster();
  const downDir = new THREE.Vector3(0, -1, 0);
  const rayOrigin = new THREE.Vector3();
  let lastGroundSampleAt = 0, lastGroundX = NaN, lastGroundZ = NaN, cachedGroundHeight = null;

  function castGroundAt(x, z, currentY = null) {
    const district = districts.find((entry) => entry.state === "loaded" && entry.bounds);
    if (!district || !district.drivable.length) return null;
    const minY = district.bounds.min.y, maxY = district.bounds.max.y;
    // Cast against road meshes only. A bridge above the rider must not become
    // the bike's ground just because its triangles are the first ray hit.
    const originY = Math.max((Number.isFinite(currentY) ? currentY : maxY) + 100, maxY + 50, 180);
    rayOrigin.set(x, originY, z);
    raycaster.set(rayOrigin, downDir);
    raycaster.near = 0;
    raycaster.far = Math.max(500, originY - minY + 100);
    const nearbyGrounds = groundCandidates(x, z, "ground");
    const nearbyRoads = nearbyGrounds.filter((mesh) => mesh.userData?.apexDrivable === true);
    if (!nearbyRoads.length) return null;
    const hits = raycaster.intersectObjects(nearbyRoads, false);
    const valid = hits.filter((hit) => {
      if (hit.point.y < minY - 2 || hit.point.y > maxY + 2 || !hit.face?.normal) return false;
      const normalY = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).y;
      if (normalY < 0.55) return false;
      return true;
    });
    if (!valid.length) return null;
    // Spawn search passes null and takes the highest real road. During riding,
    // bind to the last confirmed road elevation (not the airborne bike body),
    // so a fall cannot make the ray switch to another deck or lose its road.
    if (!Number.isFinite(currentY)) return valid[0].point.y;
    // Downtown stacks pavements and markings just above the asphalt: stand on
    // the top one within a step, not on whichever layer is closest to last time.
    if (selectedMapId === "los-angeles") {
      const top = valid.find((hit) => hit.point.y <= currentY + 0.8);
      if (top) return top.point.y;
    }
    const nearest = valid.reduce((best, hit) =>
      !best || Math.abs(hit.point.y - currentY) < Math.abs(best.point.y - currentY) ? hit : best, null);
    // Permit real ramp/bridge elevation changes while still preferring the
    // road deck nearest the last confirmed contact height. A narrow 3 m gate
    // caused intermittent null contacts at junctions and steep Northport ramps.
    return Math.abs(nearest.point.y - currentY) <= 9.0 ? nearest.point.y : null;
  }

  const posts = new Map();
  function resolvePostCollision(x, z, previousX, previousZ, radius, bikeY) {
    const dx = x - previousX, dz = z - previousZ, reach = radius + 0.14;
    const cellX = Math.floor(x / 8), cellZ = Math.floor(z / 8);
    let nearest = null;
    for (let i = cellX - 1; i <= cellX + 1; i++) for (let j = cellZ - 1; j <= cellZ + 1; j++) {
      for (const post of posts.get(groundCellKey(i, j)) || []) {
        // Only posts that stand at the rider's own height count.
        if (post.y0 > bikeY + 1.2 || post.y1 < bikeY + 0.5) continue;
        const t = sweptPostHit(previousX, previousZ, dx, dz, reach, post);
        if (t !== null && (nearest === null || t < nearest)) nearest = t;
      }
    }
    return nearest === null ? null : { x: previousX + dx * nearest, z: previousZ + dz * nearest, collided: true };
  }

  function resolveCityCollision(x, z, previousX = x, previousZ = z, radius = 0.48, bikeY = 0) {
    const post = resolvePostCollision(x, z, previousX, previousZ, radius, bikeY);
    if (post) return post;
    const dx = x - previousX, dz = z - previousZ, distance = Math.hypot(dx, dz);
    if (distance < 0.055) return { x, z, collided: false };
    const sweepMinX = Math.min(previousX, x) - radius - 0.2;
    const sweepMaxX = Math.max(previousX, x) + radius + 0.2;
    const sweepMinZ = Math.min(previousZ, z) - radius - 0.2;
    const sweepMaxZ = Math.max(previousZ, z) + radius + 0.2;
    const candidates = new Set();

    // Query each spatial-index cell touched by the swept bike footprint once.
    const minCellX = Math.floor(sweepMinX / cityObstacleCellSize);
    const maxCellX = Math.floor(sweepMaxX / cityObstacleCellSize);
    const minCellZ = Math.floor(sweepMinZ / cityObstacleCellSize);
    const maxCellZ = Math.floor(sweepMaxZ / cityObstacleCellSize);
    for (let cellX = minCellX; cellX <= maxCellX; cellX++) {
      for (let cellZ = minCellZ; cellZ <= maxCellZ; cellZ++) {
        const bucket = cityObstacleIndex.get(groundCellKey(cellX, cellZ));
        if (!bucket) continue;
        for (const obstacle of bucket) {
          if (obstacle.maxX >= sweepMinX && obstacle.minX <= sweepMaxX
            && obstacle.maxZ >= sweepMinZ && obstacle.minZ <= sweepMaxZ) candidates.add(obstacle);
        }
      }
    }
    for (const obstacle of overflowCityObstacles) {
      if (obstacle.maxX >= sweepMinX && obstacle.minX <= sweepMaxX
        && obstacle.maxZ >= sweepMinZ && obstacle.minZ <= sweepMaxZ) candidates.add(obstacle);
    }
    if (!candidates.size) return { x, z, collided: false };

    // AABB is only broad phase. Keep exact GLB-triangle contact so irregular
    // buildings do not create invisible rectangular walls between their gaps.
    const meshes = [];
    for (const obstacle of candidates) {
      if (sweptCircleAabbFirstHit(previousX, previousZ, dx, dz, radius, obstacle) !== null) {
        meshes.push(obstacle.mesh);
      }
    }
    if (!meshes.length) return { x, z, collided: false };

    const dirX = dx / distance, dirZ = dz / distance;
    const sideX = -dirZ, sideZ = dirX;
    const samples = [[0.92, 0], [0.42, -radius * 0.72], [0.42, radius * 0.72]];
    const direction = new THREE.Vector3(dirX, 0, dirZ);
    let nearest = Infinity;
    for (const [height, lateral] of samples) {
      rayOrigin.set(
        previousX - dirX * radius + sideX * lateral,
        bikeY + height,
        previousZ - dirZ * radius + sideZ * lateral
      );
      raycaster.set(rayOrigin, direction);
      raycaster.near = 0;
      raycaster.far = distance + radius * 2;
      const hits = raycaster.intersectObjects(meshes, false);
      if (hits.length && hits[0].distance < nearest) nearest = hits[0].distance;
    }
    if (!Number.isFinite(nearest)) return { x, z, collided: false };
    const safeDistance = Math.max(0, Math.min(distance, nearest - radius));
    return {
      x: previousX + dirX * safeDistance,
      z: previousZ + dirZ * safeDistance,
      collided: true
    };
  }

  let lastGroundReferenceY = NaN;
  function getGroundHeight(x, z, currentY = null) {
    const now = performance.now();
    const sameReference = Number.isFinite(currentY) && Number.isFinite(lastGroundReferenceY)
      ? Math.abs(currentY - lastGroundReferenceY) < 0.55
      : currentY === lastGroundReferenceY;
    if (now - lastGroundSampleAt < 55 && Math.hypot(x - lastGroundX, z - lastGroundZ) < 0.9 && sameReference) return cachedGroundHeight;
    lastGroundSampleAt = now;
    lastGroundX = x; lastGroundZ = z; lastGroundReferenceY = currentY;
    cachedGroundHeight = castGroundAt(x, z, currentY);
    return cachedGroundHeight;
  }

  function findGroundPosition(bounds, preferredX = 0, preferredZ = 0) {
    if (!bounds || bounds.isEmpty()) return null;
    // Spawn on the ground-level east/south city boulevard intersection,
    // away from the stacked 17 m flyover crossing at the map origin. This
    // prevents the first camera view from starting on a blank upper deck.
    if (selectedMapId === "procedural-mega-city") {
      const spawnX = 600, spawnZ = 600;
      const y = castGroundAt(spawnX, spawnZ, null);
      return y === null ? null : { x: spawnX, y, z: spawnZ };
    }
    if (selectedMapId === "los-angeles") {
      // Right-hand lane of a central downtown street, facing along it.
      const y = castGroundAt(-9, -2.5, null);
      if (y !== null) return { x: -9, y, z: -2.5, yaw: -0.664 };
    }
    const size = bounds.getSize(new THREE.Vector3());
    const marginX = Math.min(20, size.x * 0.12);
    const marginZ = Math.min(20, size.z * 0.12);
    const candidates = [];
    // Search the centre first, then a deterministic grid for a real road hit.
    candidates.push([preferredX, preferredZ]);
    // Search a wider, finer grid: a harbour or park can occupy the exact map centre.
    for (let ring = 1; ring <= 16; ring++) {
      for (let ix = -ring; ix <= ring; ix++) for (let iz = -ring; iz <= ring; iz++) {
        if (Math.max(Math.abs(ix), Math.abs(iz)) !== ring) continue;
        candidates.push([
          preferredX + ix * Math.max(12, (size.x - marginX * 2) / 28),
          preferredZ + iz * Math.max(12, (size.z - marginZ * 2) / 28)
        ]);
      }
    }
    // The ring is ordered from the preferred centre outwards. Return the
    // first verified road hit instead of raycasting every candidate in the
    // entire city (up to 1,089 expensive GLB triangle queries on mobile).
    for (const [x, z] of candidates) {
      if (x < bounds.min.x + marginX || x > bounds.max.x - marginX || z < bounds.min.z + marginZ || z > bounds.max.z - marginZ) continue;
      const y = castGroundAt(x, z, null);
      if (y === null) continue;
      lastGroundSampleAt = 0;
      cachedGroundHeight = y;
      return { x, y, z };
    }
    return null;
  }

  return {
    track,
    traffic,
    fuelStations,
    isCustomMapLoaded,
    // True only while the bike remains inside the authored map's horizontal bounds.
    isInsideMapBounds(x, z) {
      return isCustomMapLoaded(x, z);
    },
    getGroundHeight,
    // Height of real road under a point, or null off the road.
    // Carriageway only: the authored city names its road surfaces.
    isStreet(x, z) {
      if (selectedMapId === "procedural-mega-city") return true;
      return /Asphalt|Paint|WhiteLine/.test(this.surfaceName(x, z));
    },
    surfaceName(x, z) {
      raycaster.set(rayOrigin.set(x, 500, z), downDir);
      raycaster.near = 0; raycaster.far = 1000;
      const hit = raycaster.intersectObjects(groundCandidates(x, z, "ground"), false)[0];
      return hit?.object.material?.name || "";
    },
    // Downtown's street grid is turned about 38 degrees; face along it.
    streetYaw(heading) {
      if (selectedMapId !== "los-angeles") return heading;
      return -0.664 + Math.round((heading + 0.664) / (Math.PI / 2)) * (Math.PI / 2);
    },
    getRoadHeight(x, z, currentY = null) {
      return castGroundAt(x, z, currentY);
    },
    // Sample the actual road deck under each wheel to estimate chassis attitude
    // on ramps and cross-sloped triangular/uneven surfaces.
    getWheelGroundHeights(x, z, yaw, currentY = null, wheelbase = 1.35, trackWidth = 0.56, includeSides = true) {
      const half = wheelbase * 0.5, side = trackWidth * 0.5;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
      const lx = Math.cos(yaw), lz = -Math.sin(yaw);
      // Start the selected city while the main menu is visible. Previously the
  // first load waited for update(pos) to run inside a 1,050 m radius, which
  // could leave the lobby's loading banner stuck before the first ride.
  if (districts.length && (selectedMapId === "procedural-mega-city" || selectedMapId === "los-angeles")) {
    // Defer until createApexWorld has returned and the caller has assigned
    // its result; onMapLoaded may query world.findGroundPosition().
    queueMicrotask(() => loadDistrict(districts[0]));
  }

  return {
        front: castGroundAt(x + fx * half, z + fz * half, currentY),
        rear: castGroundAt(x - fx * half, z - fz * half, currentY),
        left: includeSides ? castGroundAt(x - lx * side, z - lz * side, currentY) : null,
        right: includeSides ? castGroundAt(x + lx * side, z + lz * side, currentY) : null
      };
    },
    resolveCityCollision,
    findGroundPosition,
    // The city never moves, so its sun shadows are drawn once and then reused.
    // That costs almost nothing per frame, even on a phone.
    bakeShadows(camera) {
      if (shadowsBaked || selectedMapId !== "los-angeles") return false;
      const district = districts.find((item) => item.id === "los-angeles" && item.state === "loaded");
      const renderer = options.renderer;
      if (!district || !renderer || !camera) return false;
      shadowsBaked = true;
      const center = district.bounds.getCenter(new THREE.Vector3());
      const half = Math.max(district.bounds.max.x - district.bounds.min.x, district.bounds.max.z - district.bounds.min.z) * 0.56;
      const size = Math.min(options.isMobile ? 2048 : 4096, renderer.capabilities.maxTextureSize);
      const shadow = dirLight.shadow;
      shadow.map?.dispose(); shadow.map = null;
      shadow.mapSize.set(size, size);
      Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 2200 });
      shadow.camera.updateProjectionMatrix();
      shadow.bias = -0.0004; shadow.normalBias = 0.7;
      dirLight.position.set(center.x + LA_SUN.x * 2, LA_SUN.y * 2, center.z + LA_SUN.z * 2);
      dirLight.target.position.set(center.x, 0, center.z);
      dirLight.target.updateMatrixWorld(); dirLight.updateMatrixWorld();
      // Keep the bike, rider and traffic out of the still picture.
      const moving = [];
      scene.traverse((object) => { if (object.isMesh && object.castShadow) { moving.push(object); object.castShadow = false; } });
      district.meshes.forEach((mesh) => { mesh.castShadow = true; });
      renderer.shadowMap.enabled = true;
      renderer.bakedShadows = true;
      // The soft filters leave this large one-off map invisible on some GPUs.
      renderer.shadowMap.type = THREE.BasicShadowMap;
      // Less fill light, so the shade reads against the sunlit walls.
      scene.traverse((object) => { if (object.isHemisphereLight) object.intensity = 1.9; });
      dirLight.intensity = 2.9;
      shadow.autoUpdate = false; shadow.needsUpdate = true;
      // Materials built while shadows were off must be rebuilt to receive them.
      scene.traverse((object) => { for (const material of [].concat(object.material || [])) material.needsUpdate = true; });
      renderer.render(scene, camera);
      district.meshes.forEach((mesh) => { mesh.castShadow = false; });
      moving.forEach((mesh) => { mesh.castShadow = true; });
      return true;
    },
    isNight: () => isNight,
    isRaining: () => isRaining,
    setWeather,
    setQuality(quality) {
      if (["low", "medium", "high", "ultra"].includes(quality)) currentQuality = quality;
    },
    update(pos, _dt) {
      for (const district of districts) {
        const distance = Math.hypot(pos.x - district.centerX, pos.z);
        if (distance < 1050 && (district.state === "idle" || district.state === "error" || district.state === "failed")) loadDistrict(district);
        else if (district.id !== "procedural-mega-city" && distance > 1450 && district.state === "loaded") disposeDistrict(district);
      }
      const nowMs = performance.now();
      if (nowMs - lastClockCheck > 15000) {
        lastClockCheck = nowMs;
        applyTimeOfDay();
      }
      if (dirLight) {
        // Los Angeles keeps one afternoon sun, matching its baked building shadows.
        const sun = selectedMapId === "los-angeles" ? LA_SUN : getSunPosition(currentHour);
        // Far enough that buildings hide the sun when they stand in front of it.
        sunGlare?.position.set(pos.x, pos.y, pos.z).addScaledVector(SUN_DIRECTION, 800);
        dirLight.position.set(pos.x + sun.x, sun.y, pos.z + sun.z);
        dirLight.target.position.copy(pos);
        dirLight.target.updateMatrixWorld();
      }

    }
  };
}
