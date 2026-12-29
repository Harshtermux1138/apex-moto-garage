// Deterministic, instanced city built from reusable geometry. No external map download.
export function buildProceduralCity(THREE, roadMaterial) {
  const root = new THREE.Group();
  root.name = "apex-procedural-mega-city";
  const extent = 2200;
  const roadLines = [-1800, -1200, -600, 0, 600, 1200, 1800];
  const positions = [];
  const indices = [];
  const rampSupportSites = [];
  const curvedRampPaths = [];
  const uvs = [];
  const addQuad = (x0, z0, x1, z1, y0 = 0.035, y1 = y0) => {
    const base = positions.length / 3;
    positions.push(x0, y0, z0, x1, y0, z0, x1, y1, z1, x0, y1, z1);
    const vertical = Math.abs(z1 - z0) >= Math.abs(x1 - x0);
    if (vertical) uvs.push(0,0, 1,0, 1,1, 0,1);
    else uvs.push(0,0, 0,1, 1,1, 1,0);
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  // Connected 4-lane boulevard grid. The centre north/south corridor is
  // reserved for the elevated expressway so there is no duplicate road deck.
  for (const x of roadLines) {
    if (x === 0) continue;
    const width = Math.abs(x) === 1800 ? 38 : 30;
    addQuad(x - width / 2, -extent, x + width / 2, extent);
  }
  for (const z of roadLines) {
    // Replace the centre ground boulevard with the elevated east-west expressway below.
    if (z === 0) continue;
    const width = Math.abs(z) === 1800 ? 38 : 30;
    addQuad(-extent, z - width / 2, extent, z + width / 2);
  }
  // Keep both central ground-level corridors continuous beneath the elevated decks.
  // These are the missing left/right and forward/backward routes that let riders
  // cross the city without being forced onto either flyover.
  addQuad(-15, -extent, 15, extent);
  addQuad(-extent, -15, extent, 15);
  // Rounded racetrack circuit: four long straights joined by sampled 90-degree
  // bends. Its straight sections meet the outer boulevard branches at +/-1800m.
  const loopEdge = 2050, loopWidth = 44, loopRadius = 200, loopTangent = loopEdge - loopRadius;
  const loopPath = [];
  const addArc = (cx, cz, from, to) => {
    for (let i = 0; i <= 12; i++) {
      const a = from + (to - from) * i / 12;
      const p = [cx + Math.cos(a) * loopRadius, cz + Math.sin(a) * loopRadius];
      const last = loopPath[loopPath.length - 1];
      if (!last || Math.hypot(p[0] - last[0], p[1] - last[1]) > 0.01) loopPath.push(p);
    }
  };
  loopPath.push([-loopTangent, -loopEdge], [loopTangent, -loopEdge]);
  addArc(loopTangent, -loopTangent, -Math.PI / 2, 0);
  loopPath.push([loopEdge, loopTangent]);
  addArc(loopTangent, loopTangent, 0, Math.PI / 2);
  loopPath.push([-loopTangent, loopEdge]);
  addArc(-loopTangent, loopTangent, Math.PI / 2, Math.PI);
  loopPath.push([-loopEdge, -loopTangent]);
  addArc(-loopTangent, -loopTangent, Math.PI, Math.PI * 1.5);
  const addPathRoad = (inputPoints, width, y = 0.035) => {
    const points = inputPoints.slice();
    if (points.length > 2 && Math.hypot(points[0][0] - points[points.length - 1][0], points[0][1] - points[points.length - 1][1]) < 0.01) points.pop();
    const count = points.length, half = width / 2, closed = true;
    const offsets = [], cumulative = [0];
    for (let i = 0; i < count; i++) {
      const prev = points[(i - 1 + count) % count], cur = points[i], next = points[(i + 1) % count];
      const ix = cur[0] - prev[0], iz = cur[1] - prev[1], il = Math.hypot(ix, iz) || 1;
      const ox = next[0] - cur[0], oz = next[1] - cur[1], ol = Math.hypot(ox, oz) || 1;
      const n1 = [-iz / il, ix / il], n2 = [-oz / ol, ox / ol];
      let mx = n1[0] + n2[0], mz = n1[1] + n2[1], ml = Math.hypot(mx, mz) || 1;
      mx /= ml; mz /= ml;
      const denom = Math.max(0.5, Math.abs(mx * n2[0] + mz * n2[1]));
      const miter = Math.min(half / denom, half * 2.2);
      offsets.push([mx * miter, mz * miter]);
      if (i > 0) cumulative.push(cumulative[i - 1] + Math.hypot(cur[0] - prev[0], cur[1] - prev[1]));
    }
    const base = positions.length / 3;
    for (let i = 0; i < count; i++) {
      const [x, z] = points[i], [nx, nz] = offsets[i], u = cumulative[i] / 24;
      positions.push(x + nx, y, z + nz, x - nx, y, z - nz);
      uvs.push(u, 0, u, 1);
    }
    for (let i = 0; i < count; i++) {
      const a = base + i * 2, b = base + ((i + 1) % count) * 2;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  addPathRoad(loopPath, loopWidth);

  // Signature Ring Interchange: a complete elevated circular expressway with
  // four gradual ground-to-ring access ramps. This is indexed drivable road
  // geometry in the world mesh, not a decorative minimap line.
  const ringRadius = 760, ringWidth = 42, ringHeight = 8.5;
  const ringPath = [];
  for (let i = 0; i < 160; i++) {
    const a = (i / 160) * Math.PI * 2;
    ringPath.push([Math.cos(a) * ringRadius, Math.sin(a) * ringRadius]);
  }
  addPathRoad(ringPath, ringWidth, ringHeight);
  const addRingAccessRamp = (angle) => {
    const segments = 24, outer = 1220, inner = ringRadius + 18, half = 15;
    const base = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, smooth = t * t * (3 - 2 * t);
      const radius = outer + (inner - outer) * t;
      const y = ringHeight * smooth;
      const x = Math.cos(angle) * radius, z = Math.sin(angle) * radius;
      const nx = -Math.sin(angle) * half, nz = Math.cos(angle) * half;
      positions.push(x + nx, y, z + nz, x - nx, y, z - nz);
      uvs.push(0, t * 3, 1, t * 3);
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2, b = a + 2;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const supportRadius = (outer + inner) * 0.5;
    rampSupportSites.push([Math.cos(angle) * supportRadius, ringHeight * 0.5, Math.sin(angle) * supportRadius]);
  };
  for (let i = 0; i < 4; i++) addRingAccessRamp(i * Math.PI / 2);
  // Elevated central expressway has proper ground-level approaches at the
  // north and south junctions, then climbs smoothly to a clear overpass deck.
  const flyoverX = 0, flyoverWidth = 38, rampStart = 1800, deckStart = 1400, deckHeight = 8.5;
  const rampSteps = 16;
  for (let i = 0; i < rampSteps; i++) {
    const zA = -rampStart + (rampStart - deckStart) * i / rampSteps;
    const zB = -rampStart + (rampStart - deckStart) * (i + 1) / rampSteps;
    const tA = i / rampSteps, tB = (i + 1) / rampSteps;
    const yA = deckHeight * (tA * tA * (3 - 2 * tA)), yB = deckHeight * (tB * tB * (3 - 2 * tB));
    const base = positions.length / 3;
    positions.push(flyoverX - flyoverWidth / 2, yA, zA, flyoverX + flyoverWidth / 2, yA, zA,
      flyoverX + flyoverWidth / 2, yB, zB, flyoverX - flyoverWidth / 2, yB, zB);
    uvs.push(0, i / rampSteps, 1, i / rampSteps, 1, (i + 1) / rampSteps, 0, (i + 1) / rampSteps);
    indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    const zC = rampStart - (rampStart - deckStart) * i / rampSteps;
    const zD = rampStart - (rampStart - deckStart) * (i + 1) / rampSteps;
    const tC = i / rampSteps, tD = (i + 1) / rampSteps;
    const yC = deckHeight * (tC * tC * (3 - 2 * tC)), yD = deckHeight * (tD * tD * (3 - 2 * tD));
    const base2 = positions.length / 3;
    positions.push(flyoverX - flyoverWidth / 2, yC, zC, flyoverX + flyoverWidth / 2, yC, zC,
      flyoverX + flyoverWidth / 2, yD, zD, flyoverX - flyoverWidth / 2, yD, zD);
    uvs.push(0, i / rampSteps, 1, i / rampSteps, 1, (i + 1) / rampSteps, 0, (i + 1) / rampSteps);
    indices.push(base2, base2 + 1, base2 + 2, base2, base2 + 2, base2 + 3);
  }
  addQuad(-flyoverWidth / 2, -deckStart, flyoverWidth / 2, deckStart, deckHeight, deckHeight);

  // Second, east-west expressway crosses the north-south deck at a separate
  // height. Four gradual approaches connect both elevated highways back to
  // the ground boulevard grid, creating a real two-level interchange.
  const crossWidth = 38, crossRampStart = 1800, crossDeckStart = 1400, crossDeckHeight = 17;
  for (let i = 0; i < rampSteps; i++) {
    const tA = i / rampSteps, tB = (i + 1) / rampSteps;
    const hA = crossDeckHeight * (tA * tA * (3 - 2 * tA));
    const hB = crossDeckHeight * (tB * tB * (3 - 2 * tB));
    const xA = -crossRampStart + (crossRampStart - crossDeckStart) * tA;
    const xB = -crossRampStart + (crossRampStart - crossDeckStart) * tB;
    let base = positions.length / 3;
    positions.push(xA,hA,-crossWidth/2, xA,hA,crossWidth/2, xB,hB,crossWidth/2, xB,hB,-crossWidth/2);
    uvs.push(0,tA,1,tA,1,tB,0,tB);
    indices.push(base,base+1,base+2,base,base+2,base+3); // west approach faces upward for ground raycasts

    const xrA = crossRampStart - (crossRampStart - crossDeckStart) * tA;
    const xrB = crossRampStart - (crossRampStart - crossDeckStart) * tB;
    base = positions.length / 3;
    positions.push(xrA,hA,-crossWidth/2, xrA,hA,crossWidth/2, xrB,hB,crossWidth/2, xrB,hB,-crossWidth/2);
    uvs.push(0,tA,1,tA,1,tB,0,tB);
    indices.push(base,base+2,base+1,base,base+3,base+2);
  }
  addQuad(-crossDeckStart, -crossWidth/2, crossDeckStart, crossWidth/2, crossDeckHeight, crossDeckHeight);

  // Four broad, bank-free curved connector ramps make the interchange read
  // like a real cloverleaf instead of two isolated straight flyovers. Each
  // ramp links the 8.5 m deck to the 17 m deck with a smooth height transition.
  const addCurvedRamp = (p0, p1, p2, p3) => {
    const segments = 36, half = 15;
    const samples = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments, u = 1 - t;
      const x = u*u*u*p0[0] + 3*u*u*t*p1[0] + 3*u*t*t*p2[0] + t*t*t*p3[0];
      const z = u*u*u*p0[1] + 3*u*u*t*p1[1] + 3*u*t*t*p2[1] + t*t*t*p3[1];
      const smooth = t*t*(3-2*t);
      const y = deckHeight + (crossDeckHeight - deckHeight) * smooth;
      samples.push([x, y, z]);
      if (i > 5 && i < segments && i % 6 === 0) rampSupportSites.push([x, y, z]);
    }
    curvedRampPaths.push(samples);
    const base = positions.length / 3;
    for (let i = 0; i <= segments; i++) {
      const prev = samples[Math.max(0, i - 1)], next = samples[Math.min(segments, i + 1)];
      const dx = next[0] - prev[0], dz = next[2] - prev[2], len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len * half, nz = dx / len * half;
      const [x, y, z] = samples[i];
      positions.push(x + nx, y, z + nz, x - nx, y, z - nz);
      uvs.push(i / segments * 3, 0, i / segments * 3, 1);
    }
    for (let i = 0; i < segments; i++) {
      const a = base + i * 2, b = a + 2;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  };
  addCurvedRamp([0,-520], [290,-520], [520,-290], [520,0]);
  addCurvedRamp([0,520], [290,520], [520,290], [520,0]);
  addCurvedRamp([0,-520], [-290,-520], [-520,-290], [-520,0]);
  addCurvedRamp([0,520], [-290,520], [-520,290], [-520,0]);

  const roadGeometry = new THREE.BufferGeometry();
  roadGeometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  roadGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  roadGeometry.setIndex(indices);
  roadGeometry.computeVertexNormals();
  roadGeometry.computeBoundingBox();
  const roads = new THREE.Mesh(roadGeometry, roadMaterial);
  roads.name = "Procedural_RoadSurface_Drivable";
  roads.userData.apexDrivable = true;
  roads.frustumCulled = true;
  roads.receiveShadow = false;
  root.add(roads);

  // A single lightweight marking mesh: dashed lane dividers and centre lines.
  const markPositions = [], markIndices = [];
  const addMark = (x0, z0, x1, z1, y = 0.075) => {
    const b = markPositions.length / 3;
    markPositions.push(x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1);
    markIndices.push(b, b + 2, b + 1, b, b + 3, b + 2);
  };
  for (const x of roadLines) {
    if (x === 0) continue;
    for (const laneOffset of [-7.5, 7.5]) {
      for (let z = -extent + 28; z < extent; z += 48) addMark(x + laneOffset - 0.13, z, x + laneOffset + 0.13, z + 22);
    }
    for (let z = -extent + 24; z < extent; z += 48) addMark(x - 0.16, z, x + 0.16, z + 22);
  }
  for (const z of roadLines) {
    if (z === 0) continue;
    for (const laneOffset of [-7.5, 7.5]) {
      for (let x = -extent + 28; x < extent; x += 48) addMark(x, z + laneOffset - 0.13, x + 22, z + laneOffset + 0.13);
    }
    for (let x = -extent + 24; x < extent; x += 48) addMark(x, z - 0.16, x + 22, z + 0.16);
  }
  // Mark the two continuous ground corridors that pass beneath the decks.
  for (let z = -extent + 28; z < extent; z += 48) {
    addMark(-0.16, z, 0.16, z + 22);
    addMark(-11.5, z, -11.2, z + 22);
    addMark(11.2, z, 11.5, z + 22);
  }
  for (let x = -extent + 28; x < extent; x += 48) {
    addMark(x, -0.16, x + 22, 0.16);
    addMark(x, -11.5, x + 22, -11.2);
    addMark(x, 11.2, x + 22, 11.5);
  }
  for (let z = -deckStart + 35; z < deckStart; z += 48) {
    addMark(-0.16, z, 0.16, z + 22, deckHeight + 0.045);
    addMark(-11.5, z, -11.2, z + 22, deckHeight + 0.045);
    addMark(11.2, z, 11.5, z + 22, deckHeight + 0.045);
  }
  for (let x = -crossDeckStart + 35; x < crossDeckStart; x += 48) {
    addMark(x, -0.16, x + 22, 0.16, crossDeckHeight + 0.045);
    addMark(x, -11.5, x + 22, -11.2, crossDeckHeight + 0.045);
    addMark(x, 11.2, x + 22, 11.5, crossDeckHeight + 0.045);
  }
  // Curved circuit markings follow the same sampled path as the road mesh.
  const addPathMark = (a, b, width = 0.32, y = 0.078) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len * width / 2, nz = dx / len * width / 2;
    const base = markPositions.length / 3;
    markPositions.push(a[0] + nx, y, a[1] + nz, a[0] - nx, y, a[1] - nz,
      b[0] - nx, y, b[1] - nz, b[0] + nx, y, b[1] + nz);
    markIndices.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };
  // Edge lines and dashed centre markings follow the curved ramp elevation.
  for (const path of curvedRampPaths) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;
      const y = (a[1] + b[1]) * 0.5 + 0.065;
      addPathMark([a[0] + nx * 13.5, a[2] + nz * 13.5], [b[0] + nx * 13.5, b[2] + nz * 13.5], 0.3, y);
      addPathMark([a[0] - nx * 13.5, a[2] - nz * 13.5], [b[0] - nx * 13.5, b[2] - nz * 13.5], 0.3, y);
      if (i % 2 === 0) addPathMark([a[0], a[2]], [b[0], b[2]], 0.32, y + 0.008);
    }
  }
  for (let i = 0; i < loopPath.length; i++) {
    const a = loopPath[i], b = loopPath[(i + 1) % loopPath.length];
    const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz) || 1;
    const nx = -dz / len, nz = dx / len;
    addPathMark([a[0] + nx * 15, a[1] + nz * 15], [b[0] + nx * 15, b[1] + nz * 15], 0.38);
    addPathMark([a[0] - nx * 15, a[1] - nz * 15], [b[0] - nx * 15, b[1] - nz * 15], 0.38);
    for (let d = 24; d + 22 < len; d += 48) {
      const p0 = [a[0] + dx * d / len, a[1] + dz * d / len];
      const p1 = [a[0] + dx * (d + 22) / len, a[1] + dz * (d + 22) / len];
      addPathMark(p0, p1, 0.34);
    }
  }
  // Zebra crossings at the ground-level urban junctions. They are a single
  // static marking mesh, not dozens of independent draw calls.
  for (const x of roadLines) for (const z of roadLines) {
    for (let stripe = 0; stripe < 12; stripe++) {
      const offset = -13.2 + stripe * 2.4;
      addMark(x + offset, z - 18.2, x + offset + 0.92, z - 17.1);
      addMark(x - 18.2, z + offset, x - 17.1, z + offset + 0.92);
    }
  }
  const markingGeometry = new THREE.BufferGeometry();
  markingGeometry.setAttribute("position", new THREE.Float32BufferAttribute(markPositions, 3));
  markingGeometry.setIndex(markIndices);
  markingGeometry.computeVertexNormals();
  const markings = new THREE.Mesh(markingGeometry, new THREE.MeshBasicMaterial({ color: 0xf4e8b0, side: THREE.DoubleSide }));
  markings.name = "Procedural_Lane_Markings";
  root.add(markings);

  // Continuous grass/terrain is a valid low-speed ride surface across parks,
  // open plots and verges; buildings and trunks remain separate solid obstacles.
  // Procedural high-frequency grass texture: keeps the map self-contained while
  // replacing the previous flat green disk with visible blades, colour variation,
  // soil flecks and natural patching. The canvas is generated once per map.
  const grassCanvas = typeof document !== "undefined" ? document.createElement("canvas") : null;
  let grassMap = null;
  if (grassCanvas) {
    grassCanvas.width = grassCanvas.height = 512;
    const gctx = grassCanvas.getContext("2d");
    if (gctx) {
      gctx.fillStyle = "#66865b"; gctx.fillRect(0, 0, 512, 512);
      let grassSeed = 0x2f6e2b;
      const grassRandom = () => { grassSeed = (grassSeed * 1664525 + 1013904223) >>> 0; return grassSeed / 4294967296; };
      for (let i = 0; i < 15500; i++) {
        const x = grassRandom() * 512, y = grassRandom() * 512;
        const light = grassRandom();
        gctx.strokeStyle = light > 0.52 ? "rgba(174,190,111,.34)" : "rgba(30,72,42,.28)";
        gctx.lineWidth = 0.6 + grassRandom() * 1.2;
        gctx.beginPath(); gctx.moveTo(x, y); gctx.lineTo(x + (grassRandom() - 0.5) * 4, y - 2 - grassRandom() * 8); gctx.stroke();
      }
      for (let i = 0; i < 1100; i++) {
        gctx.fillStyle = grassRandom() > 0.5 ? "rgba(194,177,121,.10)" : "rgba(23,57,37,.12)";
        gctx.beginPath(); gctx.arc(grassRandom() * 512, grassRandom() * 512, 1 + grassRandom() * 3, 0, Math.PI * 2); gctx.fill();
      }
      grassMap = new THREE.CanvasTexture(grassCanvas);
      grassMap.wrapS = grassMap.wrapT = THREE.RepeatWrapping;
      grassMap.repeat.set(42, 42);
      grassMap.anisotropy = 4;
      if (THREE.SRGBColorSpace) grassMap.colorSpace = THREE.SRGBColorSpace;
    }
  }
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: grassMap ? 0xffffff : 0x65796e, map: grassMap, roughness: 1, metalness: 0, side: THREE.DoubleSide
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(extent * 1.55, 128), groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.42;
  ground.name = "Procedural_City_Ground_Drivable";
  ground.userData.apexDrivable = true;
  ground.receiveShadow = true;
  root.add(ground);

  const buildingGeometry = new THREE.CylinderGeometry(0.72, 0.84, 1, 8, 1);
  const buildingMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.46, metalness: 0.24, vertexColors: true });
  const maxBuildings = 180;
  const buildings = new THREE.InstancedMesh(buildingGeometry, buildingMaterial, maxBuildings);
  buildings.name = "Procedural_Instanced_Buildings";
  buildings.castShadow = false;
  buildings.receiveShadow = false;
  const windowGeometry = new THREE.BoxGeometry(1, 1, 0.12);
  const windowMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.24, metalness: 0.32, emissive: 0x10263b, emissiveIntensity: 0.22, vertexColors: true });
  const windows = new THREE.InstancedMesh(windowGeometry, windowMaterial, 12000);
  windows.name = "Procedural_Instanced_Facade_Details";
  windows.castShadow = false;
  // Layered podiums and vertical facade fins break up the old plain box
  // silhouettes and give each block a more intentional contemporary-city form.
  const podiums = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x8e9da5, roughness: 0.64, metalness: 0.16, vertexColors: true }), maxBuildings);
  podiums.name = "Procedural_Instanced_Architectural_Podiums";
  const facadeFins = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xc4d0d3, roughness: 0.58, metalness: 0.12 }), maxBuildings * 8);
  facadeFins.name = "Procedural_Instanced_Architectural_Fins";
  const balconyBands = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0xd4d8d4, roughness: 0.72, metalness: 0.08 }), maxBuildings * 3);
  balconyBands.name = "Procedural_Instanced_Balcony_Bands";
  const roofGeometry = new THREE.BoxGeometry(1, 1, 1);
  const colliderGeometry = new THREE.BoxGeometry(1, 1, 1);
  const colliderMaterial = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const obstacles = [];
  // Invisible collision proxies share one unit box geometry and are queried
  // only after the spatial-grid broad phase finds a nearby obstacle.
  const addObstacle = (x, y, z, width, height, depth, kind) => {
    const mesh = new THREE.Mesh(colliderGeometry, colliderMaterial);
    mesh.position.set(x, y, z);
    mesh.scale.set(width, height, depth);
    mesh.name = `Procedural_Collider_${kind}`;
    mesh.updateMatrixWorld(true);
    obstacles.push({
      mesh, kind,
      minX: x - width / 2, maxX: x + width / 2,
      minZ: z - depth / 2, maxZ: z + depth / 2
    });
  };
  // Concrete columns support the sweeping connector decks at intervals.
  const rampPiers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.9 }), rampSupportSites.length);
  rampPiers.name = "Procedural_Instanced_Curved_Ramp_Piers";
  const rampDummy = new THREE.Object3D();
  rampSupportSites.forEach(([x, y, z], i) => {
    rampDummy.position.set(x, y / 2, z);
    rampDummy.scale.set(1.65, Math.max(1, y), 1.65);
    rampDummy.rotation.set(0, 0, 0); rampDummy.updateMatrix();
    rampPiers.setMatrixAt(i, rampDummy.matrix);
    addObstacle(x, y / 2, z, 1.9, Math.max(1, y), 1.9, "curved-ramp-pier");
  });
  rampPiers.instanceMatrix.needsUpdate = true;
  rampPiers.computeBoundingSphere();
  root.add(rampPiers);

  // Continuous concrete safety barriers trace both edges of every curved
  // connector. A single instanced batch keeps the extra geometry inexpensive.
  const rampRailCount = curvedRampPaths.reduce((sum, path) => sum + (path.length - 1) * 2, 0);
  const curvedRails = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.62, 1.15, 1),
    new THREE.MeshStandardMaterial({ color: 0xb9c2c9, roughness: 0.72, metalness: 0.12 }),
    rampRailCount
  );
  curvedRails.name = "Procedural_Instanced_Curved_Ramp_Barriers";
  let railIndex = 0;
  for (const path of curvedRampPaths) {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i], b = path[i + 1];
      const dx = b[0] - a[0], dz = b[2] - a[2], length = Math.hypot(dx, dz) || 1;
      const nx = -dz / length, nz = dx / length;
      const yaw = Math.atan2(dx, dz);
      for (const side of [-1, 1]) {
        rampDummy.position.set((a[0] + b[0]) * 0.5 + nx * 14.75 * side,
          (a[1] + b[1]) * 0.5 + 0.72,
          (a[2] + b[2]) * 0.5 + nz * 14.75 * side);
        rampDummy.scale.set(1, 1, length + 0.2);
        rampDummy.rotation.set(0, yaw, 0);
        rampDummy.updateMatrix();
        curvedRails.setMatrixAt(railIndex++, rampDummy.matrix);
      }
    }
  }
  curvedRails.count = railIndex;
  curvedRails.instanceMatrix.needsUpdate = true;
  curvedRails.computeBoundingSphere();
  root.add(curvedRails);
  const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x9aa8b4, roughness: 0.82, vertexColors: true });
  const roofUnits = new THREE.InstancedMesh(roofGeometry, roofMaterial, maxBuildings);
  roofUnits.name = "Procedural_Instanced_Rooftop_Details";
  roofUnits.castShadow = false;

  let seed = 0x51a7c3;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const palette = [0x8296a5, 0xb5b9b3, 0x6d8796, 0xc1ad91, 0x75818c, 0x9cabb4, 0x8b9b91];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let buildingCount = 0, windowCount = 0, roofCount = 0;
  for (let ix = 0; ix < roadLines.length - 1; ix++) {
    for (let iz = 0; iz < roadLines.length - 1; iz++) {
      const cellX = (roadLines[ix] + roadLines[ix + 1]) / 2;
      const cellZ = (roadLines[iz] + roadLines[iz + 1]) / 2;
      // Four buildings per block leave open courtyards and sight lines.
      for (const ox of [-145, 145]) for (const oz of [-145, 145]) {
        if (buildingCount >= maxBuildings) continue;
        const width = 46 + random() * 42, depth = 44 + random() * 42, height = 28 + random() * 108;
        const x = cellX + ox + (random() - 0.5) * 34;
        const z = cellZ + oz + (random() - 0.5) * 34;
        dummy.position.set(x, height / 2, z);
        dummy.scale.set(width, height, depth);
        dummy.rotation.set(0, (Math.floor(random() * 4) * Math.PI) / 2, 0);
        dummy.updateMatrix();
        buildings.setMatrixAt(buildingCount, dummy.matrix);
        color.setHex(palette[Math.floor(random() * palette.length)]);
        buildings.setColorAt(buildingCount, color);
        // Wider ground-floor podium, repeated vertical fins and a few balcony
        // ledges create layered facades instead of featureless rectangular slabs.
        dummy.position.set(x, 3.0, z);
        dummy.scale.set(width * 1.12, 6, depth * 1.12);
        dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        podiums.setMatrixAt(buildingCount, dummy.matrix);
        color.setHex(0x89979b + Math.floor(random() * 0x171717));
        podiums.setColorAt(buildingCount, color);
        for (let fin = 0; fin < 4; fin++) {
          const fx = x - width * 0.38 + fin * (width * 0.76 / 3);
          for (const side of [-1, 1]) {
            const fi = buildingCount * 8 + fin * 2 + (side > 0 ? 1 : 0);
            dummy.position.set(fx, height * 0.52, z + side * (depth * 0.36 + 0.24));
            dummy.scale.set(0.72, Math.max(8, height * 0.92), 0.38);
            dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
            facadeFins.setMatrixAt(fi, dummy.matrix);
          }
        }
        for (let band = 0; band < 3; band++) {
          const bi = buildingCount * 3 + band;
          const by = height * (0.28 + band * 0.24);
          dummy.position.set(x, by, z);
          dummy.scale.set(width * 1.045, 0.38, depth * 1.045);
          dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
          balconyBands.setMatrixAt(bi, dummy.matrix);
        }
        // Compact roof plant/utility block.
        dummy.position.set(x + width * 0.12, height + 1.2, z);
        dummy.scale.set(Math.min(12, width * 0.28), 2.4, Math.min(10, depth * 0.24));
        dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
        roofUnits.setMatrixAt(roofCount, dummy.matrix);
        color.setHex(0x788894 + Math.floor(random() * 0x202020));
        roofUnits.setColorAt(roofCount++, color);
        const columns = Math.max(2, Math.min(6, Math.floor(width / 8)));
        const floors = Math.max(3, Math.min(12, Math.floor(height / 5.2)));
        for (let floor = 1; floor < floors; floor++) {
          for (let col = 0; col < columns; col++) {
            if (windowCount >= 12000) break;
            const wx = x - width * 0.36 + col * (width * 0.72 / Math.max(1, columns - 1));
            const wy = floor * (height / floors) + 2.2;
            for (const side of [-1, 1]) {
              if (windowCount >= 12000) break;
              dummy.position.set(wx, wy, z + side * (depth * 0.36 + 0.07));
              dummy.scale.set(2.2, 1.25, 0.12);
              dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
              windows.setMatrixAt(windowCount, dummy.matrix);
              color.setHex(random() > 0.78 ? 0xf2d9a0 : 0x70a8c8);
              windows.setColorAt(windowCount++, color);
            }
          }
        }
        addObstacle(x, height / 2, z, width, height, depth, "building");
        buildingCount++;
      }
    }
  }
  // Landmark towers break up the repeated low-rise block silhouettes.
  const landmarkSites = [];
  for (let x = -1500; x <= 1500; x += 600) for (let z = -1500; z <= 1500; z += 600) {
    const height = 78 + ((Math.abs(x * 7 + z * 11) % 95));
    const radius = 25 + ((Math.abs(x + z * 3) % 15));
    landmarkSites.push({ x, z, height, radius });
  }
  const landmarkTowers = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.76, 1, 1, 10, 1),
    new THREE.MeshStandardMaterial({ color: 0x8298a8, roughness: 0.56, metalness: 0.2, vertexColors: true }),
    landmarkSites.length
  );
  landmarkTowers.name = "Procedural_Instanced_Landmark_Towers";
  landmarkSites.forEach((site, i) => {
    dummy.position.set(site.x, site.height / 2, site.z);
    dummy.scale.set(site.radius, site.height, site.radius);
    dummy.rotation.set(0, (i % 6) * Math.PI / 12, 0);
    dummy.updateMatrix(); landmarkTowers.setMatrixAt(i, dummy.matrix);
    color.setHex(palette[i % palette.length]); landmarkTowers.setColorAt(i, color);
    addObstacle(site.x, site.height / 2, site.z, site.radius * 1.7, site.height, site.radius * 1.7, "landmark-tower");
  });
  landmarkTowers.instanceMatrix.needsUpdate = true;
  landmarkTowers.computeBoundingSphere();
  buildings.count = buildingCount;
  roofUnits.count = roofCount;
  windows.count = windowCount;
  podiums.count = buildingCount;
  facadeFins.count = buildingCount * 8;
  balconyBands.count = buildingCount * 3;
  for (const mesh of [buildings, roofUnits, windows, podiums, facadeFins, balconyBands]) {
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }
  root.add(buildings, podiums, facadeFins, balconyBands, roofUnits, windows, landmarkTowers);

  // Simple low-poly street trees, instanced into two draw calls.
  const treeSites = [];
  for (const x of roadLines) {
    if (x === 0) continue;
    for (let z = -extent + 90; z <= extent - 90; z += 150) {
      treeSites.push([x + (x > 0 ? -25 : 25), z]);
    }
  }
  for (const z of roadLines) {
    for (let x = -extent + 90; x <= extent - 90; x += 150) {
      if (Math.abs(x) < 55 && Math.abs(z) < 1700) continue;
      treeSites.push([x, z + (z > 0 ? -25 : 25)]);
    }
  }
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.38, 0.62, 4.8, 8),
    new THREE.MeshStandardMaterial({ color: 0x80624b, roughness: 1 }), treeSites.length);
  trunks.name = "Procedural_Tree_Trunks";
  const crownMaterial = new THREE.MeshStandardMaterial({ color: 0x4f8757, roughness: 1 });
  const crowns = new THREE.InstancedMesh(new THREE.SphereGeometry(4.2, 16, 12), crownMaterial, treeSites.length);
  crowns.name = "Procedural_Tree_Crowns";
  const crownClusters = new THREE.InstancedMesh(new THREE.SphereGeometry(2.55, 12, 10),
    new THREE.MeshStandardMaterial({ color: 0x659b5e, roughness: 1 }), treeSites.length * 3);
  crownClusters.name = "Procedural_Tree_Crown_Clusters";
  const branchGeometry = new THREE.CylinderGeometry(0.12, 0.2, 2.2, 5);
  const branches = new THREE.InstancedMesh(branchGeometry,
    new THREE.MeshStandardMaterial({ color: 0x70523d, roughness: 1 }), treeSites.length * 3);
  branches.name = "Procedural_Tree_Branches";
  for (let i = 0; i < treeSites.length; i++) {
    const [x, z] = treeSites[i], scale = 0.8 + random() * 0.7;
    dummy.position.set(x, 2.4, z); dummy.scale.setScalar(scale); dummy.updateMatrix(); trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 6.1 * scale, z); dummy.scale.set(1.12 * scale, 1.2 * scale, 1.08 * scale); dummy.updateMatrix(); crowns.setMatrixAt(i, dummy.matrix);
    for (let side = 0; side < 3; side++) {
      const angle = side * (Math.PI * 2 / 3) + 0.45;
      dummy.position.set(x + Math.cos(angle) * 1.85 * scale, (5.8 + (side % 2) * 1.05) * scale, z + Math.sin(angle) * 1.85 * scale);
      dummy.scale.set(1.12 * scale, 0.92 * scale, 1.08 * scale); dummy.rotation.set(0, angle * 0.2, 0); dummy.updateMatrix();
      crownClusters.setMatrixAt(i * 3 + side, dummy.matrix);
      dummy.position.set(x + Math.cos(angle) * 0.9 * scale, 4.1 * scale, z + Math.sin(angle) * 0.9 * scale);
      dummy.scale.set(0.78 * scale, 1.42 * scale, 0.78 * scale); dummy.rotation.set(Math.sin(angle) * 0.45, 0, Math.cos(angle) * 0.45);
      dummy.updateMatrix(); branches.setMatrixAt(i * 3 + side, dummy.matrix);
    }
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  crownClusters.instanceMatrix.needsUpdate = true;
  branches.instanceMatrix.needsUpdate = true;
  root.add(trunks, branches, crowns, crownClusters);
  // Tree trunks are solid at riding height; keep foliage non-blocking.
  for (const [x, z] of treeSites) addObstacle(x, 2.4, z, 1.3, 4.8, 1.3, "tree-trunk");

  // One instanced grass-blade batch adds actual 3D tufts to verges and park
  // parcels. Road corridors and the outer circuit stay clear for riding.
  const grassBladeCount = 6800;
  const grassBlades = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.13, 0.82, 4),
    new THREE.MeshStandardMaterial({ color: 0x8bad61, roughness: 1 }), grassBladeCount
  );
  grassBlades.name = "Procedural_Instanced_Grass_Blades";
  let placedGrass = 0, attempts = 0;
  while (placedGrass < grassBladeCount && attempts < grassBladeCount * 5) {
    attempts++;
    const x = (random() - 0.5) * extent * 2.7, z = (random() - 0.5) * extent * 2.7;
    if (Math.abs(x) > extent * 1.35 || Math.abs(z) > extent * 1.35) continue;
    if (roadLines.some((line) => Math.abs(x - line) < 27 || Math.abs(z - line) < 27)) continue;
    if (Math.abs(Math.hypot(x, z) - loopEdge) < loopWidth + 18) continue;
    if (Math.abs(x) < 30 || Math.abs(z) < 30) continue;
    dummy.position.set(x, -0.05, z);
    const height = 0.35 + random() * 0.65;
    dummy.scale.set(0.72 + random() * 0.62, height, 0.72 + random() * 0.62);
    dummy.rotation.set((random() - 0.5) * 0.2, random() * Math.PI, (random() - 0.5) * 0.2);
    dummy.updateMatrix(); grassBlades.setMatrixAt(placedGrass++, dummy.matrix);
  }
  grassBlades.count = placedGrass;
  grassBlades.instanceMatrix.needsUpdate = true;
  grassBlades.frustumCulled = true;
  root.add(grassBlades);

  // Low shrub and ornamental planting clusters add scale and colour variation
  // around parks while staying in one GPU instancing batch.
  const shrubCount = 1250;
  const shrubs = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0x4d8050, roughness: 1, vertexColors: true }),
    shrubCount
  );
  shrubs.name = "Procedural_Instanced_Park_Shrubs";
  let shrubIndex = 0;
  for (let attempt = 0; attempt < shrubCount * 4 && shrubIndex < shrubCount; attempt++) {
    const x = (random() - 0.5) * extent * 2.55, z = (random() - 0.5) * extent * 2.55;
    if (roadLines.some((line) => Math.abs(x - line) < 48 || Math.abs(z - line) < 48)) continue;
    if (Math.abs(Math.hypot(x, z) - loopEdge) < loopWidth + 34) continue;
    if (Math.abs(x) < 55 || Math.abs(z) < 55) continue;
    const scale = 1.1 + random() * 1.7;
    dummy.position.set(x, 0.65 * scale, z);
    dummy.scale.set(1.5 * scale, 0.8 * scale, 1.35 * scale);
    dummy.rotation.set(0, random() * Math.PI, 0);
    dummy.updateMatrix(); shrubs.setMatrixAt(shrubIndex, dummy.matrix);
    color.setHex([0x4d8050, 0x648b4f, 0x78965a, 0x3f7049][Math.floor(random() * 4)]);
    shrubs.setColorAt(shrubIndex++, color);
  }
  shrubs.count = shrubIndex;
  shrubs.instanceMatrix.needsUpdate = true;
  shrubs.computeBoundingSphere();
  root.add(shrubs);

  // Flyover piers and restrained side rails add readable depth without shadows.
  const pierCount = 32;
  const piers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.9 }), pierCount * 2);
  const rails = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.1, 1),
    new THREE.MeshStandardMaterial({ color: 0xd3dbe0, roughness: 0.7, metalness: 0.12 }), 2);
  for (let i = 0; i < pierCount; i++) {
    const z = -deckStart + 50 + i * ((deckStart * 2 - 100) / (pierCount - 1));
    for (const x of [-19, 19]) {
      dummy.position.set(x, deckHeight / 2, z); dummy.scale.set(1.4, deckHeight, 1.4); dummy.updateMatrix();
      piers.setMatrixAt(i * 2 + (x > 0 ? 1 : 0), dummy.matrix);
    }
  }
  piers.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < pierCount; i++) {
    const z = -deckStart + 50 + i * ((deckStart * 2 - 100) / (pierCount - 1));
    for (const x of [-19, 19]) addObstacle(x, deckHeight / 2, z, 1.8, deckHeight, 1.8, "flyover-pier");
  }
  for (const x of [-18.5, 18.5]) {
    dummy.position.set(x, deckHeight + 0.55, 0); dummy.scale.set(0.5, 1.1, deckStart * 2); dummy.updateMatrix();
    rails.setMatrixAt(x > 0 ? 1 : 0, dummy.matrix);
    addObstacle(x, deckHeight + 0.55, 0, 0.75, 1.2, deckStart * 2, "flyover-guardrail");
  }
  rails.instanceMatrix.needsUpdate = true;
  root.add(piers, rails);

  // Raised sidewalks and curb strips make the ground boulevard grid read as
  // built urban streets instead of dark ribbons laid on a green plane.
  const curbSites = roadLines.length * 4;
  const curbs = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.28, 1),
    new THREE.MeshStandardMaterial({ color: 0x9ba5aa, roughness: 0.92 }),
    curbSites
  );
  curbs.name = "Procedural_Instanced_Street_Curbs";
  let curbIndex = 0;
  for (const line of roadLines) {
    const width = Math.abs(line) === 1800 ? 38 : 30;
    for (const side of [-1, 1]) {
      dummy.position.set(line + side * (width / 2 + 2.1), 0.14, 0);
      dummy.scale.set(1.1, 1, extent * 2);
      dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); curbs.setMatrixAt(curbIndex++, dummy.matrix);
      dummy.position.set(0, 0.14, line + side * (width / 2 + 2.1));
      dummy.scale.set(extent * 2, 1, 1.1);
      dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); curbs.setMatrixAt(curbIndex++, dummy.matrix);
    }
  }
  curbs.count = curbIndex;
  curbs.instanceMatrix.needsUpdate = true;
  curbs.computeBoundingSphere();
  root.add(curbs);

  // Recessed cast-iron manhole covers at the outer lane edge. Both the cover
  // and its raised rim are instanced so the detail costs only two draw calls.
  const manholeSites = [];
  for (const line of roadLines) {
    for (let along = -1650; along <= 1650; along += 300) {
      manholeSites.push([line + 11.4, along], [line - 11.4, along]);
      if (line !== 0) manholeSites.push([along, line + 11.4], [along, line - 11.4]);
    }
  }
  const manholes = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.72, 0.72, 0.075, 20),
    new THREE.MeshStandardMaterial({ color: 0x303840, roughness: 0.76, metalness: 0.58 }),
    manholeSites.length
  );
  const manholeRims = new THREE.InstancedMesh(
    new THREE.TorusGeometry(0.62, 0.055, 5, 20),
    new THREE.MeshStandardMaterial({ color: 0x68727a, roughness: 0.58, metalness: 0.72 }),
    manholeSites.length
  );
  manholes.name = "Procedural_Instanced_Manhole_Covers";
  manholeRims.name = "Procedural_Instanced_Manhole_Rims";
  manholeSites.forEach(([x, z], index) => {
    dummy.position.set(x, 0.09, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    manholes.setMatrixAt(index, dummy.matrix);
    dummy.position.y = 0.145;
    dummy.rotation.x = Math.PI / 2;
    dummy.updateMatrix();
    manholeRims.setMatrixAt(index, dummy.matrix);
  });
  manholes.instanceMatrix.needsUpdate = true;
  manholeRims.instanceMatrix.needsUpdate = true;
  manholes.computeBoundingSphere();
  manholeRims.computeBoundingSphere();
  root.add(manholes, manholeRims);

  // Matching supports and guardrails keep the east-west upper deck visually
  // grounded and give its elevated edges the same collision treatment.
  const crossPierCount = 24;
  const crossPiers = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({ color: 0x9aa4ad, roughness: 0.9 }), crossPierCount * 2);
  const crossRails = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.1, 0.5),
    new THREE.MeshStandardMaterial({ color: 0xd3dbe0, roughness: 0.7, metalness: 0.12 }), 2);
  for (let i = 0; i < crossPierCount; i++) {
    const x = -crossDeckStart + 50 + i * ((crossDeckStart * 2 - 100) / (crossPierCount - 1));
    for (const z of [-19, 19]) {
      dummy.position.set(x, crossDeckHeight / 2, z);
      dummy.scale.set(1.4, crossDeckHeight, 1.4);
      dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
      crossPiers.setMatrixAt(i * 2 + (z > 0 ? 1 : 0), dummy.matrix);
      addObstacle(x, crossDeckHeight / 2, z, 1.8, crossDeckHeight, 1.8, "cross-flyover-pier");
    }
  }
  crossPiers.instanceMatrix.needsUpdate = true;
  for (const z of [-18.5, 18.5]) {
    dummy.position.set(0, crossDeckHeight + 0.55, z);
    dummy.scale.set(crossDeckStart * 2, 1.1, 0.5);
    dummy.rotation.set(0, 0, 0); dummy.updateMatrix();
    crossRails.setMatrixAt(z > 0 ? 1 : 0, dummy.matrix);
    addObstacle(0, crossDeckHeight + 0.55, z, crossDeckStart * 2, 1.2, 0.75, "cross-flyover-guardrail");
  }
  crossRails.instanceMatrix.needsUpdate = true;
  root.add(crossPiers, crossRails);

  root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(root);
  return { root, roads, ground, bounds, extent, obstacles };
}
