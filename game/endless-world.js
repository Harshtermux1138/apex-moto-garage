import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const SEGMENT_LENGTH = 220;
const START_Z = -700;
const KEEP_BEHIND = 1;
const KEEP_AHEAD = 6;

function seeded(seed) {
  let value = (seed >>> 0) || 1;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function addTreeInstances(group, random, count, side, materials) {
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 3.2, 7);
  const crownGeo = new THREE.ConeGeometry(2.5, 7.2, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, materials.trunk, count);
  const crowns = new THREE.InstancedMesh(crownGeo, materials.leaves, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const x = side * (25 + random() * 42);
    const z = -SEGMENT_LENGTH / 2 + 12 + random() * (SEGMENT_LENGTH - 24);
    const scale = 0.72 + random() * 0.62;
    dummy.position.set(x, 1.6 * scale, z);
    dummy.scale.setScalar(scale);
    dummy.rotation.y = random() * Math.PI * 2;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 5.1 * scale;
    dummy.scale.set(scale, scale * 1.05, scale);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
  }
  trunks.castShadow = crowns.castShadow = true;
  group.add(trunks, crowns);
}

function addBuildings(group, random, side, materials) {
  const count = 4 + Math.floor(random() * 4);
  for (let i = 0; i < count; i++) {
    const width = 9 + random() * 12;
    const depth = 10 + random() * 14;
    const height = 8 + random() * 27;
    const building = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), materials.buildings[Math.floor(random() * materials.buildings.length)]);
    shell.position.y = height / 2;
    shell.castShadow = true;
    shell.receiveShadow = true;
    building.add(shell);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(width + 0.5, 0.55, depth + 0.5), materials.roof);
    roof.position.y = height + 0.28;
    building.add(roof);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(width * 0.72, 1.1, 0.12), materials.sign);
    sign.position.set(0, Math.min(height - 1.8, 4.2), -depth / 2 - 0.08);
    building.add(sign);
    const z = -SEGMENT_LENGTH / 2 + 18 + i * ((SEGMENT_LENGTH - 36) / count) + (random() - 0.5) * 12;
    building.position.set(side * (42 + random() * 32), 0, z);
    building.rotation.y = side < 0 ? Math.PI : 0;
    group.add(building);
  }
}

function addRoadsideSign(group, side, z, label, materials) {
  const sign = new THREE.Group();
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 4.1, 0.22), materials.metal);
  post.position.y = 2.05;
  sign.add(post);
  const board = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.1, 0.22), materials.sign);
  board.position.set(0, 4.2, 0);
  sign.add(board);
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.12, 0.03), materials.paint);
  stripe.position.set(0, 4.2, -0.13);
  sign.add(stripe);
  sign.position.set(side * 21, 0, z);
  group.add(sign);
}

function makeSegment(index, roadMaterial, groundMaterial, materials, treePrototype) {
  const group = new THREE.Group();
  group.name = `apex-endless-segment-${index}`;
  group.position.z = START_Z - index * SEGMENT_LENGTH - SEGMENT_LENGTH / 2;
  const random = seeded(index * 7919 + 173);

  const terrain = new THREE.Mesh(new THREE.PlaneGeometry(440, SEGMENT_LENGTH), groundMaterial);
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -0.14;
  terrain.receiveShadow = true;
  group.add(terrain);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(30, SEGMENT_LENGTH), roadMaterial);
  road.name = "apex-endless-asphalt";
  road.rotation.x = -Math.PI / 2;
  road.position.y = 0.025;
  road.receiveShadow = true;
  group.add(road);

  const shoulderMat = materials.shoulder;
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(6, 0.22, SEGMENT_LENGTH), shoulderMat);
    shoulder.position.set(side * 18, 0.03, 0);
    shoulder.receiveShadow = true;
    group.add(shoulder);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, SEGMENT_LENGTH), materials.paint);
    edge.position.set(side * 13.6, 0.16, 0);
    group.add(edge);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, SEGMENT_LENGTH), materials.metal);
    rail.position.set(side * 22.2, 0.78, 0);
    group.add(rail);
  }

  for (let z = -SEGMENT_LENGTH / 2 + 8; z < SEGMENT_LENGTH / 2; z += 22) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 8), materials.centerLine);
    dash.position.set(0, 0.17, z);
    group.add(dash);
    for (const x of [-4.8, 4.8]) {
      const lane = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 5), materials.paint);
      lane.position.set(x, 0.17, z + 3);
      group.add(lane);
    }
  }

  const district = index % 8;
  if (district === 0 || district === 4) {
    addBuildings(group, random, -1, materials);
    addBuildings(group, random, 1, materials);
  } else {
    const treeCount = district === 2 || district === 6 ? 11 : 7;
    addTreeInstances(group, random, treeCount, -1, materials);
    addTreeInstances(group, random, treeCount, 1, materials);
    if (district === 3 || district === 7) {
      for (let i = 0; i < 8; i++) {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(2 + random() * 4, 0), materials.rock);
        rock.position.set((random() > 0.5 ? 1 : -1) * (27 + random() * 30), 1.2, -SEGMENT_LENGTH / 2 + random() * SEGMENT_LENGTH);
        rock.scale.y = 0.55 + random() * 0.6;
        group.add(rock);
      }
    }
  }

  if (index % 3 === 1) {
    addRoadsideSign(group, -1, -SEGMENT_LENGTH / 2 + 32, "APEX ROUTE", materials);
    addRoadsideSign(group, 1, SEGMENT_LENGTH / 2 - 32, "NEXT EXIT", materials);
  }

  if (treePrototype) {
    const spacing = [-82, -24, 42, 88];
    for (const side of [-1, 1]) {
      for (const z of spacing) {
        const tree = treePrototype.clone(true);
        tree.position.set(side * (30 + (Math.abs(z) % 3) * 5), 0, z);
        tree.rotation.y = random() * Math.PI * 2;
        tree.scale.setScalar(tree.userData.apexTreeScale || 1);
        group.add(tree);
      }
    }
  }
  return { group, ground: [terrain, road] };
}

export function createEndlessWorld(scene, { winter = false, roadMaterial, groundMeshes = [] } = {}) {
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: winter ? 0xdce6ef : 0x526747,
    roughness: 0.98,
    metalness: 0
  });
  const materials = {
    shoulder: new THREE.MeshStandardMaterial({ color: winter ? 0xcbd5df : 0x77766d, roughness: 0.94 }),
    metal: new THREE.MeshStandardMaterial({ color: 0x778492, metalness: 0.68, roughness: 0.42 }),
    paint: new THREE.MeshBasicMaterial({ color: 0xe5e7eb }),
    centerLine: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.8 }),
    sign: new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.65 }),
    trunk: new THREE.MeshStandardMaterial({ color: 0x59402d, roughness: 1 }),
    leaves: new THREE.MeshStandardMaterial({ color: winter ? 0x8ca4b7 : 0x365b38, roughness: 0.96 }),
    rock: new THREE.MeshStandardMaterial({ color: 0x747b7c, roughness: 1, flatShading: true }),
    buildings: [
      new THREE.MeshStandardMaterial({ color: 0xb9a58c, roughness: 0.88 }),
      new THREE.MeshStandardMaterial({ color: 0x8f9da7, roughness: 0.86 }),
      new THREE.MeshStandardMaterial({ color: 0xc9c2b4, roughness: 0.9 }),
      new THREE.MeshStandardMaterial({ color: 0x9c8069, roughness: 0.9 })
    ]
  };
  const chunks = new Map();
  let treePrototype = null;

  function ensureSegment(index) {
    if (index < 0 || chunks.has(index)) return;
    const chunk = makeSegment(index, roadMaterial, groundMaterial, materials, treePrototype);
    scene.add(chunk.group);
    chunks.set(index, chunk);
    groundMeshes.push(...chunk.ground);
  }

  function update(position) {
    if (!position || !Number.isFinite(position.z)) return;
    const current = Math.max(0, Math.floor((-position.z - Math.abs(START_Z)) / SEGMENT_LENGTH));
    const first = Math.max(0, current - KEEP_BEHIND);
    const last = current + KEEP_AHEAD;
    for (let index = first; index <= last; index++) ensureSegment(index);
    for (const [index, chunk] of chunks) {
      if (index < first || index > last) {
        scene.remove(chunk.group);
        for (const mesh of chunk.ground) {
          const at = groundMeshes.indexOf(mesh);
          if (at >= 0) groundMeshes.splice(at, 1);
        }
        chunk.group.traverse((object) => {
          if (object.isMesh) object.geometry?.dispose?.();
        });
        chunks.delete(index);
      }
    }
  }

  const loader = new GLTFLoader();
  loader.load("./glbs/canopy-spruce-mature-near.glb", (gltf) => {
    const prototype = gltf.scene;
    const bounds = new THREE.Box3().setFromObject(prototype);
    const size = bounds.getSize(new THREE.Vector3());
    const scale = size.y > 0 ? 8 / size.y : 1;
    prototype.scale.setScalar(scale);
    prototype.position.y -= bounds.min.y * scale;
    prototype.userData.apexTreeScale = 1;
    prototype.traverse((object) => {
      if (object.isMesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    treePrototype = prototype;
    for (const [index, chunk] of chunks) {
      const random = seeded(index * 7919 + 173);
      for (const side of [-1, 1]) {
        for (const z of [-82, -24, 42, 88]) {
          const tree = treePrototype.clone(true);
          tree.position.set(side * (30 + (Math.abs(z) % 3) * 5), 0, z);
          tree.rotation.y = random() * Math.PI * 2;
          chunk.group.add(tree);
        }
      }
    }
  }, undefined, (error) => {
    console.warn("Apex endless world: tree GLB unavailable; using procedural trees", error);
  });

  return {
    update,
    dispose() {
      for (const chunk of chunks.values()) scene.remove(chunk.group);
      chunks.clear();
      groundMaterial.dispose();
      Object.values(materials).flat().forEach((material) => material?.dispose?.());
    }
  };
}
