// Loads the authored city-kit GLBs and batches their geometry into instanced meshes.
// The road/collision graph stays in procedural-city.mjs; this module replaces only
// the visible placeholder buildings and trees once real assets have loaded.
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function removeNamed(root, names) {
  const remove = [];
  root.traverse((object) => { if (names.has(object.name)) remove.push(object); });
  for (const object of remove) object.removeFromParent();
}

function buildPlacements() {
  // Mirror the exact deterministic placement sequence used by
  // buildProceduralCity so the replacement GLBs sit over the existing
  // building collision proxies instead of creating invisible walls.
  const random = seeded(0x51a7c3);
  const lines = [-1800, -1200, -600, 0, 600, 1200, 1800];
  const sites = [];
  let buildingCount = 0, windowCount = 0;
  for (let ix = 0; ix < lines.length - 1; ix++) {
    for (let iz = 0; iz < lines.length - 1; iz++) {
      const cellX = (lines[ix] + lines[ix + 1]) * 0.5;
      const cellZ = (lines[iz] + lines[iz + 1]) * 0.5;
      for (const ox of [-145, 145]) for (const oz of [-145, 145]) {
        if (buildingCount >= 180) continue;
        const width = 46 + random() * 42;
        const depth = 44 + random() * 42;
        const height = 28 + random() * 108;
        const x = cellX + ox + (random() - 0.5) * 34;
        const z = cellZ + oz + (random() - 0.5) * 34;
        const yaw = Math.floor(random() * 4) * Math.PI / 2;
        random(); // original facade palette selection
        random(); // original podium palette selection
        random(); // original rooftop unit palette selection
        const columns = Math.max(2, Math.min(6, Math.floor(width / 8)));
        const floors = Math.max(3, Math.min(12, Math.floor(height / 5.2)));
        for (let floor = 1; floor < floors; floor++) {
          for (let col = 0; col < columns; col++) {
            if (windowCount >= 12000) break;
            for (const side of [-1, 1]) {
              if (windowCount >= 12000) break;
              random(); // original window-light colour selection
              windowCount++;
            }
          }
        }
        sites.push({ x, z, width, height, depth, yaw });
        buildingCount++;
      }
    }
  }

  // Replace the former black cylinder landmark towers at their exact
  // collision-proxy locations with authored high-rise GLB silhouettes.
  let landmarkIndex = 0;
  for (let x = -1500; x <= 1500; x += 600) {
    for (let z = -1500; z <= 1500; z += 600) {
      const height = 78 + (Math.abs(x * 7 + z * 11) % 95);
      const radius = 25 + (Math.abs(x + z * 3) % 15);
      sites.push({
        x, z, width: radius * 1.7, height, depth: radius * 1.7,
        yaw: (landmarkIndex++ % 6) * Math.PI / 12
      });
    }
  }
  return sites;
}

function buildTreeSites() {
  // Use the exact roadside tree locations that already have trunk collision
  // proxies in the procedural road graph.
  const sites = [];
  const lines = [-1800, -1200, -600, 0, 600, 1200, 1800];
  for (const x of lines) {
    if (x === 0) continue;
    for (let z = -2200 + 90; z <= 2200 - 90; z += 150) {
      sites.push({ x: x + (x > 0 ? -25 : 25), z });
    }
  }
  for (const z of lines) {
    for (let x = -2200 + 90; x <= 2200 - 90; x += 150) {
      if (Math.abs(x) < 55 && Math.abs(z) < 1700) continue;
      sites.push({ x, z: z + (z > 0 ? -25 : 25) });
    }
  }
  return sites;
}

function makeBatches(THREE, sourceScene, placements, kind) {
  sourceScene.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(sourceScene);
  const size = bounds.getSize(new THREE.Vector3());
  if (bounds.isEmpty() || size.x < 0.01 || size.y < 0.01 || size.z < 0.01) return [];
  const center = bounds.getCenter(new THREE.Vector3());
  const normalize = new THREE.Matrix4().makeTranslation(-center.x, -bounds.min.y, -center.z);
  const dummy = new THREE.Object3D();
  const batches = [];
  const parts = [];
  sourceScene.traverse((object) => {
    if (!object.isMesh || !object.geometry || !object.material) return;
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    geometry.applyMatrix4(normalize);
    geometry.computeBoundingSphere();
    const materials = Array.isArray(object.material) ? object.material.map((material) => material.clone()) : object.material.clone();
    const list = Array.isArray(materials) ? materials : [materials];
    for (const material of list) {
      if ("envMapIntensity" in material) material.envMapIntensity = 1.15;
      if ("roughness" in material && kind === "building") material.roughness = Math.min(0.62, Math.max(0.18, material.roughness ?? 0.42));
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.anisotropy = Math.max(value.anisotropy || 1, 4);
      }
      material.needsUpdate = true;
    }
    parts.push({ geometry, material: materials });
  });
  for (const { geometry, material } of parts) {
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
    mesh.name = "Apex_RealAsset_" + kind;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    placements.forEach((site, index) => {
      if (kind === "building") {
        dummy.position.set(site.x, 0, site.z);
        dummy.scale.set(site.width / size.x, site.height / size.y, site.depth / size.z);
        dummy.rotation.set(0, site.yaw, 0);
      } else if (kind === "tree") {
        const scale = (8.5 + (site.variant || 0) * 2.4) / size.y;
        dummy.position.set(site.x, 0, site.z);
        dummy.scale.setScalar(scale);
        dummy.rotation.set(0, site.yaw || 0, 0);
      } else {
        const targetHeight = site.height || 8;
        const scale = targetHeight / size.y;
        dummy.position.set(site.x, 0, site.z);
        dummy.scale.setScalar(scale);
        dummy.rotation.set(0, site.yaw || 0, 0);
      }
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    batches.push(mesh);
  }
  return batches;
}

function loadWithTimeout(loader, url, timeoutMs = 5500) {
  return new Promise((resolve, reject) => {
    let settled = false;
    let request = null;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      callback(value);
    };
    const timer = setTimeout(() => {
      try { request?.abort?.(); } catch {}
      finish(reject, new Error("Timed out after " + timeoutMs + " ms loading " + url));
    }, timeoutMs);
    try {
      request = loader.load(url, resolveValue => finish(resolve, resolveValue),
        undefined, error => finish(reject, new Error("Failed to load " + url + ": " + (error?.message || error || "network error"))));
    } catch (error) {
      finish(reject, error);
    }
  });
}

export async function loadDetailedCityAssets({ THREE, root, loader, onComplete = () => {} }) {
  const safeMode = new URLSearchParams(location.search).has("safe") || (() => {
    try { return localStorage.getItem("apex_safe_mode") === "1"; } catch { return false; }
  })();
  if (safeMode) {
    console.warn("Apex Safe Mode: skipping optional city GLB dressing; procedural road/city fallback remains active.");
    return { buildingModels: 0, buildingInstances: 0, treeModels: 0, treeInstances: 0, signals: 0, lamps: 0, failed: 0, safeMode: true };
  }
  const buildingAssets = [
    { url: "./glbs/northport-kit/07_Glass_Office_Skyscraper.glb", type: "glass" },
    { url: "./glbs/northport-kit/08_Modern_City_Building_A.glb", type: "modern-a" },
    { url: "./glbs/northport-kit/09_Modern_City_Building_B.glb", type: "modern-b" },
    { url: "./Map%20Kit/09_Skyscraper_Glass_Highrise.glb", type: "highrise" },
    { url: "./Map%20Kit/10_Skyscraper_Stepped_Tower.glb", type: "stepped" },
    { url: "./Map%20Kit/11_MidRise_City_Block.glb", type: "midrise" }
  ];
  const results = await Promise.allSettled([
    ...buildingAssets.map((asset) => loadWithTimeout(loader, asset.url).then((gltf) => ({ kind: "building", asset, scene: gltf.scene }))),
    loadWithTimeout(loader, "./glbs/rebuild-tree-restored.glb").then((gltf) => ({ kind: "tree", asset: { type: "deciduous" }, scene: gltf.scene })),
    loadWithTimeout(loader, "./glbs/canopy-spruce-mature-near.glb").then((gltf) => ({ kind: "tree", asset: { type: "spruce" }, scene: gltf.scene })),
    loadWithTimeout(loader, "./glbs/northport-kit/10_Traffic_Light_Intersection.glb").then((gltf) => ({ kind: "signal", asset: { type: "signal" }, scene: gltf.scene })),
    loadWithTimeout(loader, "./glbs/northport-kit/11_Highway_Double_Streetlight.glb").then((gltf) => ({ kind: "lamp", asset: { type: "lamp" }, scene: gltf.scene }))
  ]);
  const loaded = results.filter((result) => result.status === "fulfilled").map((result) => result.value);
  const failed = results.filter((result) => result.status === "rejected").length;
  const buildingModels = loaded.filter((item) => item.kind === "building");
  const treeModels = loaded.filter((item) => item.kind === "tree");
  const buildingSites = buildPlacements();
  const treeSites = buildTreeSites();

  if (buildingModels.length >= 3) {
    const groups = buildingModels.map((model) => ({
      model,
      sites: buildingSites.filter((_, index) => index % buildingModels.length === buildingModels.indexOf(model))
    }));
    for (const { model, sites } of groups) {
      root.add(...makeBatches(THREE, model.scene, sites, "building"));
    }
    removeNamed(root, new Set([
      "Procedural_Instanced_Buildings",
      "Procedural_Instanced_Facade_Details",
      "Procedural_Instanced_Architectural_Podiums",
      "Procedural_Instanced_Architectural_Fins",
      "Procedural_Instanced_Balcony_Bands",
      "Procedural_Instanced_Rooftop_Details",
      "Procedural_Instanced_Landmark_Towers"
    ]));
  }

  if (treeModels.length) {
    for (let index = 0; index < treeModels.length; index++) {
      const sites = treeSites.filter((_, siteIndex) => siteIndex % treeModels.length === index)
        .map((site, siteIndex) => ({ ...site, variant: siteIndex % 3, yaw: (siteIndex * 1.618) % (Math.PI * 2) }));
      root.add(...makeBatches(THREE, treeModels[index].scene, sites, "tree"));
    }
    removeNamed(root, new Set([
      "Procedural_Tree_Trunks",
      "Procedural_Tree_Branches",
      "Procedural_Tree_Crowns",
      "Procedural_Tree_Crown_Clusters"
    ]));
  }

  const signal = loaded.find((item) => item.kind === "signal");
  const lamp = loaded.find((item) => item.kind === "lamp");
  if (signal) {
    const sites = [];
    for (const x of [-1200, -600, 600, 1200]) for (const z of [-1200, -600, 600, 1200]) {
      sites.push({ x: x + 25, z: z + 25, height: 8, yaw: Math.PI });
    }
    root.add(...makeBatches(THREE, signal.scene, sites, "signal"));
  }
  let lampCount = 0;
  if (lamp) {
    const sites = [];
    for (const line of [-1800, -1200, -600, 600, 1200, 1800]) {
      for (let along = -1700; along <= 1700; along += 360) {
        sites.push({ x: line + 24, z: along, height: 10, yaw: 0 });
      }
    }
    lampCount = sites.length;
    root.add(...makeBatches(THREE, lamp.scene, sites, "lamp"));
  }
  const summary = { buildingModels: buildingModels.length, buildingInstances: buildingSites.length, treeModels: treeModels.length, treeInstances: treeSites.length, signals: signal ? 16 : 0, lamps: lampCount, failed };
  onComplete(summary);
  return summary;
}
