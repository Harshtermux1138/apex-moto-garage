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
  const random = seeded(0x8a31f29);
  const sites = [];
  const lines = [-1800, -1200, -600, 0, 600, 1200, 1800];
  const heights = [42, 58, 76, 94, 118, 146, 168];
  for (let ix = 0; ix < lines.length - 1; ix++) {
    for (let iz = 0; iz < lines.length - 1; iz++) {
      const cx = (lines[ix] + lines[ix + 1]) * 0.5;
      const cz = (lines[iz] + lines[iz + 1]) * 0.5;
      for (const ox of [-142, 142]) for (const oz of [-142, 142]) {
        const x = cx + ox + (random() - 0.5) * 20;
        const z = cz + oz + (random() - 0.5) * 20;
        const radius = Math.hypot(x, z);
        // Keep the ring deck, its four access ramps, and the central stacked
        // flyover sight-lines clear. Buildings occupy actual city blocks.
        if (radius > 610 && radius < 1110) continue;
        if (Math.abs(x) < 88 || Math.abs(z) < 88) continue;
        if (random() < 0.24) continue;
        sites.push({
          x, z,
          height: heights[Math.floor(random() * heights.length)],
          yaw: Math.floor(random() * 4) * Math.PI / 2
        });
      }
    }
  }
  return sites;
}

function buildTreeSites() {
  const sites = [];
  const random = seeded(0x71c0ffee);
  for (const line of [-1800, -1200, -600, 0, 600, 1200, 1800]) {
    for (let along = -1900; along <= 1900; along += 170) {
      if (line !== 0) {
        sites.push({ x: line + (line > 0 ? -31 : 31), z: along + (random() - 0.5) * 18 });
      }
      if (line !== 0 && Math.abs(along) > 120) {
        sites.push({ x: along + (random() - 0.5) * 18, z: line + (line > 0 ? -31 : 31) });
      }
    }
  }
  return sites.filter(({ x, z }) => {
    const radius = Math.hypot(x, z);
    return !(radius > 650 && radius < 1120) && Math.abs(x) > 32 && Math.abs(z) > 32;
  }).slice(0, 190);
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
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    placements.forEach((site, index) => {
      if (kind === "building") {
        const targetHeight = site.height;
        const sx = targetHeight / size.y;
        dummy.position.set(site.x, 0, site.z);
        dummy.scale.set(sx, sx, sx);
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

export async function loadDetailedCityAssets({ THREE, root, loader, onComplete = () => {} }) {
  const buildingAssets = [
    { url: "./glbs/northport-kit/07_Glass_Office_Skyscraper.glb", type: "glass" },
    { url: "./glbs/northport-kit/08_Modern_City_Building_A.glb", type: "modern-a" },
    { url: "./glbs/northport-kit/09_Modern_City_Building_B.glb", type: "modern-b" },
    { url: "./glbs/northport-kit/09_Skyscraper_Glass_Highrise.glb", type: "highrise" },
    { url: "./glbs/northport-kit/10_Skyscraper_Stepped_Tower.glb", type: "stepped" },
    { url: "./glbs/northport-kit/11_MidRise_City_Block.glb", type: "midrise" }
  ];
  const results = await Promise.allSettled([
    ...buildingAssets.map((asset) => loader.loadAsync(asset.url).then((gltf) => ({ kind: "building", asset, scene: gltf.scene }))),
    loader.loadAsync("./glbs/rebuild-tree-restored.glb").then((gltf) => ({ kind: "tree", asset: { type: "deciduous" }, scene: gltf.scene })),
    loader.loadAsync("./glbs/canopy-spruce-mature-near.glb").then((gltf) => ({ kind: "tree", asset: { type: "spruce" }, scene: gltf.scene })),
    loader.loadAsync("./glbs/northport-kit/10_Traffic_Light_Intersection.glb").then((gltf) => ({ kind: "signal", asset: { type: "signal" }, scene: gltf.scene })),
    loader.loadAsync("./glbs/northport-kit/11_Highway_Double_Streetlight.glb").then((gltf) => ({ kind: "lamp", asset: { type: "lamp" }, scene: gltf.scene }))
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
  const summary = { buildings: buildingModels.length, trees: treeModels.length, signals: signal ? 16 : 0, lamps: lampCount, failed };
  onComplete(summary);
  return summary;
}
