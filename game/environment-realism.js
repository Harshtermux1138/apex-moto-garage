// Original procedural environment enhancement for Apex Moto Garage.
// Instanced meshes and deterministic placement keep the world mobile-friendly.
import * as THREE from "three";

function makeGroundTexture(winter = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = winter ? "#dce5ec" : "#514b3c";
  g.fillRect(0, 0, 512, 512);
  let seed = 918273;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const colors = winter
    ? ["#f4f7fa", "#dce5ec", "#c2ccd5", "#aab7c2", "#e9eef2", "#ffffff"]
    : ["#343b2d", "#596044", "#6b6249", "#77715a", "#282f28", "#8a8065"];
  for (let i = 0; i < 24000; i++) {
    g.globalAlpha = 0.18 + rand() * 0.42;
    g.fillStyle = colors[Math.floor(rand() * colors.length)];
    const s = 1 + rand() * 5;
    g.fillRect(rand() * 512, rand() * 512, s, s);
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 18);
  tex.anisotropy = 4;
  return tex;
}

function heightNoise(x, z) {
  return Math.sin(x * 0.045) * 1.8 + Math.cos(z * 0.026) * 2.4 +
    Math.sin((x + z) * 0.018) * 3.1 + Math.cos((x - z) * 0.011) * 1.7;
}

function makeTerrainPatch(x, z, width, length, material) {
  const geo = new THREE.PlaneGeometry(width, length, 44, 100);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), py = p.getY(i);
    p.setZ(i, heightNoise(px + x, py + z) * 0.72);
  }
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, -0.15, z);
  mesh.receiveShadow = true;
  return mesh;
}

export function addEnvironmentRealism(scene, track, options = {}) {
  const winter = Boolean(options.winter);
  const root = new THREE.Group();
  root.name = "apex-realistic-environment";
  const groundMap = makeGroundTexture(winter);
  const terrainMat = new THREE.MeshStandardMaterial({
    map: groundMap, color: winter ? 0xe6edf2 : 0xb5aa8d, roughness: 1, metalness: 0
  });
  root.add(makeTerrainPatch(-118, -270, 150, 920, terrainMat));
  root.add(makeTerrainPatch(118, -270, 150, 920, terrainMat));

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x59402c, roughness: 1 });
  const leafMat = new THREE.MeshStandardMaterial({ color: winter ? 0x3d5549 : 0x536b42, roughness: 0.96, flatShading: true });
  const bushMat = new THREE.MeshStandardMaterial({ color: winter ? 0xe7edf2 : 0x3e5938, roughness: 1, flatShading: true });
  const rockMat = new THREE.MeshStandardMaterial({ color: winter ? 0xcbd5dd : 0x77786f, roughness: 1, flatShading: true });
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x71804b, roughness: 1, side: THREE.DoubleSide });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x68727c, metalness: 0.72, roughness: 0.42 });
  const signMat = new THREE.MeshStandardMaterial({ color: 0x166534, roughness: 0.78 });
  const signTextMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 4.4, 7);
  const crownGeo = new THREE.IcosahedronGeometry(2.7, 1);
  const bushGeo = new THREE.IcosahedronGeometry(1.8, 1);
  const rockGeo = new THREE.DodecahedronGeometry(1.8, 0);
  const grassGeo = new THREE.ConeGeometry(0.18, 1.1, 4);
  const dummy = new THREE.Object3D();
  let seed = 4201337;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  const treeSpots = [];
  const circuit = track || { cx: 185, cz: -340, r: 95 };
  for (let i = 0; !winter && i < 88; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -190 - rand() * 520;
    const x = side * (37 + rand() * 43);
    treeSpots.push({ x, z, s: 0.72 + rand() * 0.82, rot: rand() * Math.PI * 2 });
  }
  for (let i = 0; !winter && i < 34; i++) {
    const a = rand() * Math.PI * 2;
    const radius = circuit.r + 48 + rand() * 48;
    treeSpots.push({
      x: circuit.cx + Math.cos(a) * radius,
      z: circuit.cz + Math.sin(a) * radius,
      s: 0.68 + rand() * 0.72, rot: rand() * Math.PI * 2
    });
  }
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeSpots.length);
  const crowns = new THREE.InstancedMesh(crownGeo, leafMat, treeSpots.length);
  treeSpots.forEach((t, i) => {
    dummy.position.set(t.x, 2.2 * t.s, t.z);
    dummy.rotation.y = t.rot;
    dummy.scale.set(t.s, t.s, t.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.y = 5.3 * t.s;
    dummy.scale.set(t.s * 1.18, t.s * (1.15 + rand() * 0.35), t.s * 1.12);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    crowns.setColorAt(i, winter ? new THREE.Color(0x52685a) : new THREE.Color().setHSL(0.25 + rand() * 0.09, 0.32 + rand() * 0.18, 0.22 + rand() * 0.12));
  });
  trunks.castShadow = crowns.castShadow = true;
  root.add(trunks, crowns);\n  if (winter && treeSpots.length) {\n    const snowCaps = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1.65, 1), new THREE.MeshStandardMaterial({ color: 0xf4f7fa, roughness: 0.94 }), treeSpots.length);\n    treeSpots.forEach((t, i) => {\n      dummy.position.set(t.x, 7.0 * t.s, t.z);\n      dummy.scale.set(t.s, t.s * 0.48, t.s);\n      dummy.updateMatrix();\n      snowCaps.setMatrixAt(i, dummy.matrix);\n    });\n    root.add(snowCaps);\n  }

  const bushes = new THREE.InstancedMesh(bushGeo, bushMat, 210);
  for (let i = 0; i < 210; i++) {
    let x, z;
    if (i < 130) {
      x = (i % 2 ? 1 : -1) * (23 + rand() * 54);
      z = -185 - rand() * 545;
    } else {
      const a = rand() * Math.PI * 2, radius = circuit.r + 18 + rand() * 55;
      x = circuit.cx + Math.cos(a) * radius;
      z = circuit.cz + Math.sin(a) * radius;
    }
    const s = 0.45 + rand() * 0.9;
    dummy.position.set(x, 0.8 * s, z);
    dummy.rotation.set(rand() * 0.3, rand() * 6.28, rand() * 0.3);
    dummy.scale.set(s * 1.2, s * 0.7, s);
    dummy.updateMatrix();
    bushes.setMatrixAt(i, dummy.matrix);
    bushes.setColorAt(i, winter ? new THREE.Color(0xeaf0f4) : new THREE.Color().setHSL(0.23 + rand() * 0.08, 0.28 + rand() * 0.22, 0.18 + rand() * 0.12));
  }
  bushes.castShadow = true;
  root.add(bushes);

  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, 150);
  for (let i = 0; i < 150; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (31 + rand() * 90);
    const z = -190 - rand() * 560;
    const s = 0.35 + rand() * 2.2;
    dummy.position.set(x, 0.55 * s, z);
    dummy.rotation.set(rand() * 0.5, rand() * 6.28, rand() * 0.5);
    dummy.scale.set(s * (0.8 + rand() * 0.5), s * 0.55, s * (0.7 + rand() * 0.5));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = true;
  root.add(rocks);

  if (!winter) {
    const grass = new THREE.InstancedMesh(grassGeo, grassMat, 460);
    for (let i = 0; i < 460; i++) {
      const side = i % 2 ? 1 : -1;
      const x = side * (21 + rand() * 63);
      const z = -175 - rand() * 570;
      const s = 0.35 + rand() * 1.05;
      dummy.position.set(x, 0.45 * s, z);
      dummy.rotation.set((rand() - 0.5) * 0.35, rand() * 6.28, (rand() - 0.5) * 0.35);
      dummy.scale.set(s, s, s);
      dummy.updateMatrix();
      grass.setMatrixAt(i, dummy.matrix);
    }
    root.add(grass);
  }

  // Reflective roadside posts and readable route boards.
  const postGeo = new THREE.CylinderGeometry(0.12, 0.15, 1.2, 8);
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const post = new THREE.Mesh(postGeo, steelMat);
    post.position.set(side * 21.5, 0.65, -205 - Math.floor(i / 2) * 62);
    post.castShadow = true;
    root.add(post);
  }
  for (const [x, z, label] of [[-31, -300, "CITY"], [31, -515, "RACE CIRCUIT"]]) {
    const board = new THREE.Group();
    board.position.set(x, 0, z);
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.28, 4.2, 0.28), steelMat);
    pole.position.y = 2.1;
    board.add(pole);
    const panel = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.8, 0.22), signMat);
    panel.position.y = 4.1;
    board.add(panel);
    const canvas = document.createElement("canvas");
    canvas.width = 512; canvas.height = 160;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 48px Arial";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 256, 82);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(5.1, 1.55), new THREE.MeshBasicMaterial({ map: texture }));
    face.position.set(0, 4.1, 0.125);
    board.add(face);
    root.add(board);
  }

  // Soft ambient fill improves shaded surfaces without expensive post-processing.
  const fill = new THREE.HemisphereLight(0xc6dcf3, 0x514638, 0.38);
  fill.name = "apex-environment-sky-fill";
  scene.add(fill);
  scene.add(root);

  let wetness = 0;
  function setWetness(value) {
    wetness = THREE.MathUtils.clamp(Number(value) || 0, 0, 1);
    terrainMat.roughness = 1 - wetness * 0.12;
  }
  return {
    root,
    setWetness,
    getWetness: () => wetness,
    dispose() {
      scene.remove(root);
      scene.remove(fill);
      groundMap.dispose();
      terrainMat.dispose();
    }
  };
}
