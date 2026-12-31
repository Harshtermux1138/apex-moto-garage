// Three original race tracks, built from code so they cost no download.
// Units are metres; every road is flat at y = 0 and starts at the origin heading -Z.

const STEP = 4;

function sample(points, closed) {
  // Resample a dense polyline to even STEP spacing.
  const pts = closed ? [...points, points[0]] : points;
  const out = [{ ...pts[0] }];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], len = Math.hypot(b.x - a.x, b.z - a.z);
    let d = STEP - carry;
    while (d <= len) {
      out.push({ x: a.x + (b.x - a.x) * (d / len), z: a.z + (b.z - a.z) * (d / len) });
      d += STEP;
    }
    carry = (carry + len) % STEP;
  }
  if (closed && Math.hypot(out.at(-1).x - out[0].x, out.at(-1).z - out[0].z) < STEP * 0.6) out.pop();
  return out;
}

const lengthOf = (pts, closed) => pts.reduce((sum, p, i) => {
  const next = pts[i + 1] || (closed ? pts[0] : null);
  return next ? sum + Math.hypot(next.x - p.x, next.z - p.z) : sum;
}, 0);

// Long sweeping bends, no radius tighter than about 600 m.
function highwayLine() {
  const out = [];
  for (let s = 0; s <= 10000; s += STEP) {
    const ease = Math.min(1, s / 500);
    out.push({ x: ease * ease * (90 * Math.sin((s - 500) / 260) + 45 * Math.sin((s - 500) / 143)), z: -s });
  }
  return out;
}

// A closed loop with hairpins and esses, scaled to a 3.2 km lap.
function circuitLine() {
  const c = [[0, 0], [0, -260], [40, -390], [180, -420], [290, -340], [260, -220], [330, -130], [460, -150],
    [520, -30], [470, 110], [330, 140], [250, 60], [160, 90], [130, 200], [30, 210]];
  const out = [], n = c.length;
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [c[(i + n - 1) % n], c[i], c[(i + 1) % n], c[(i + 2) % n]];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      const f = (j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3);
      out.push({ x: f(0), z: f(1) });
    }
  }
  const k = 3200 / lengthOf(out, true);
  return out.map((p) => ({ x: p.x * k, z: p.z * k }));
}

// Downtown blocks: straights joined by rounded 90 degree corners.
function cityLine() {
  const corners = [[0, 0], [0, -240], [150, -240], [150, -420], [-60, -420], [-60, -640], [120, -640], [120, -800]];
  const R = 28, out = [{ x: 0, z: 0 }];
  for (let i = 1; i < corners.length - 1; i++) {
    const [a, b, c] = [corners[i - 1], corners[i], corners[i + 1]];
    const unit = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[0] - p[0]) / d, (q[1] - p[1]) / d]; };
    const u = unit(b, a), v = unit(b, c);
    const from = [b[0] + u[0] * R, b[1] + u[1] * R], to = [b[0] + v[0] * R, b[1] + v[1] * R];
    for (let k = 0; k <= 16; k++) {
      const t = k / 16, m = 1 - t;
      out.push({ x: m * m * from[0] + 2 * m * t * b[0] + t * t * to[0], z: m * m * from[1] + 2 * m * t * b[1] + t * t * to[1] });
    }
  }
  const last = corners.at(-1);
  out.push({ x: last[0], z: last[1] });
  return out;
}

const SPECS = {
  highway: { title: "Apex Expressway", line: highwayLine, closed: false, laps: 1, half: 11, cpEvery: 500 },
  circuit: { title: "Apex Ring", line: circuitLine, closed: true, laps: 3, half: 8.5, cpEvery: 400 },
  city: { title: "Apex Street Run", line: cityLine, closed: false, laps: 1, half: 8, cpEvery: 175 }
};

export const COURSE_IDS = Object.keys(SPECS);
const cache = new Map();

export function buildCourse(id) {
  if (cache.has(id)) return cache.get(id);
  const spec = SPECS[id];
  if (!spec) return null;
  const pts = sample(spec.line(), spec.closed);
  const count = pts.length, segments = spec.closed ? count : count - 1;
  const cum = [0];
  for (let i = 0; i < segments; i++) {
    const a = pts[i], b = pts[(i + 1) % count];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const length = cum[segments], total = length * spec.laps;

  function onSegment(i, t) {
    const a = pts[i], b = pts[(i + 1) % count], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, tx: (b.x - a.x) / d, tz: (b.z - a.z) / d };
  }
  // Position `s` metres from the start, wrapping on closed laps.
  function at(s) {
    const d = spec.closed ? ((s % length) + length) % length : Math.max(0, Math.min(length, s));
    let lo = 0, hi = segments - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= d) lo = mid; else hi = mid - 1; }
    return onSegment(lo, Math.min(1, (d - cum[lo]) / (cum[lo + 1] - cum[lo] || 1)));
  }
  // Closest point on the centre line, searching near the last known segment.
  function nearest(x, z, hint = null) {
    let best = null;
    const span = hint === null ? segments : 25;
    for (let k = hint === null ? 0 : -span; k < (hint === null ? segments : span + 1); k++) {
      let i = hint === null ? k : hint + k;
      if (spec.closed) i = (i + segments) % segments;
      else if (i < 0 || i >= segments) continue;
      const a = pts[i], b = pts[(i + 1) % count], dx = b.x - a.x, dz = b.z - a.z;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
      const d = Math.hypot(x - a.x - dx * t, z - a.z - dz * t);
      if (!best || d < best.d) best = { i, t, d };
    }
    return { ...onSegment(best.i, best.t), i: best.i, d: best.d, s: cum[best.i] + best.t * (cum[best.i + 1] - cum[best.i]) };
  }
  const checkpoints = [];
  const gaps = Math.max(1, Math.round(total / spec.cpEvery));
  for (let i = 1; i <= gaps; i++) checkpoints.push(at((total * i) / gaps === total && spec.closed ? 0 : (total * i) / gaps));

  const course = { id, title: spec.title, closed: spec.closed, laps: spec.laps, half: spec.half, pts, length, total, at, nearest, checkpoints };
  cache.set(id, course);
  return course;
}

// Gold / silver / bronze seconds at 36, 32 and 28 m/s average.
export const courseMedals = (course) => [36, 32, 28].map((v) => Math.round(course.total / v));

export function buildCourseMesh(THREE, course) {
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const group = new THREE.Group();
  group.name = course.title;
  const chunks = new Map(), colors = new Map(), tone = new THREE.Color();
  const rgb = (hex) => colors.get(hex) || colors.set(hex, tone.set(hex).toArray()).get(hex);
  // Geometry is split into 300 m tiles so off-screen road is never drawn.
  function quad(a, b, c, d, hex, shade = 1) {
    const key = `${Math.floor(a[0] / 300)},${Math.floor(a[2] / 300)}`;
    let chunk = chunks.get(key);
    if (!chunk) chunks.set(key, (chunk = { p: [], c: [] }));
    const col = rgb(hex).map((v) => v * shade);
    for (const v of [a, b, c, a, c, d]) { chunk.p.push(...v); chunk.c.push(...col); }
  }
  function box(cx, y, cz, w, h, depth, hex, yaw = 0) {
    const cos = Math.cos(yaw), sin = Math.sin(yaw);
    const p = (dx, dy, dz) => [cx + dx * cos + dz * sin, y + dy, cz - dx * sin + dz * cos];
    const x = w / 2, z = depth / 2;
    quad(p(-x, 0, z), p(x, 0, z), p(x, h, z), p(-x, h, z), hex, 0.95);
    quad(p(x, 0, -z), p(-x, 0, -z), p(-x, h, -z), p(x, h, -z), hex, 0.7);
    quad(p(x, 0, z), p(x, 0, -z), p(x, h, -z), p(x, h, z), hex, 0.82);
    quad(p(-x, 0, -z), p(-x, 0, z), p(-x, h, z), p(-x, h, -z), hex, 0.82);
    quad(p(-x, h, z), p(x, h, z), p(x, h, -z), p(-x, h, -z), hex, 1.1);
  }
  const steps = course.closed ? course.pts.length : course.pts.length - 1;
  const frame = course.pts.map((p, i) => {
    const n = course.pts.length;
    const a = course.pts[course.closed ? (i + n - 1) % n : Math.max(0, i - 1)];
    const b = course.pts[course.closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
    const d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    return { x: p.x, z: p.z, nx: -(b.z - a.z) / d, nz: (b.x - a.x) / d, yaw: Math.atan2(-(b.x - a.x), -(b.z - a.z)) };
  });
  const side = (f, off, y) => [f.x + f.nx * off, y, f.z + f.nz * off];
  const strip = (a, b, from, to, y, hex, shade) => quad(side(a, from, y), side(a, to, y), side(b, to, y), side(b, from, y), hex, shade);
  const half = course.half;
  for (let i = 0; i < steps; i++) {
    const a = frame[i], b = frame[(i + 1) % frame.length];
    const grain = 0.92 + ((i * 37) % 11) / 70;
    strip(a, b, -half, half, 0, 0x3a3d42, grain);
    for (const s of [-1, 1]) {
      strip(a, b, s * (half - 0.75), s * (half - 0.5), 0.05, 0xf4f4f0);
      if (course.id === "circuit") strip(a, b, s * (half - 0.4), s * (half + 0.5), 0.06, i % 2 ? 0xd01f2e : 0xf4f4f0);
      const wall = half + (course.id === "circuit" ? 0.9 : 0.35), rail = course.id === "highway" ? 0xb9c0c8 : 0x9aa0a8;
      quad(side(a, s * wall, 0), side(b, s * wall, 0), side(b, s * wall, 0.9), side(a, s * wall, 0.9), rail, i % 2 ? 1 : 0.9);
      quad(side(a, s * wall, 0.9), side(b, s * wall, 0.9), side(b, s * (wall + 0.3), 0.9), side(a, s * (wall + 0.3), 0.9), 0xdfe3e8);
      strip(a, b, s * half, s * (half + 14), -0.04, course.id === "city" ? 0x8d8a84 : 0x5d7a3a, grain);
    }
    if (i % 4 < 2) {
      strip(a, b, -0.12, 0.12, 0.05, course.id === "highway" ? 0xf2c230 : 0xf4f4f0);
      if (course.id === "highway") for (const s of [-1, 1]) strip(a, b, s * 5.2, s * 5.4, 0.05, 0xf4f4f0);
    }
  }
  // Ground under everything, kept well below the road to avoid flicker.
  const xs = course.pts.map((p) => p.x), zs = course.pts.map((p) => p.z);
  const [x0, x1, z0, z1] = [Math.min(...xs) - 300, Math.max(...xs) + 300, Math.min(...zs) - 300, Math.max(...zs) + 300];
  for (let x = x0; x < x1; x += 300) for (let z = z0; z < z1; z += 300)
    quad([x, -0.45, z + 300], [x + 300, -0.45, z + 300], [x + 300, -0.45, z], [x, -0.45, z], course.id === "city" ? 0x77746e : 0x54702f);

  const clear = (x, z, gap) => course.pts.every((p) => (p.x - x) ** 2 + (p.z - z) ** 2 > gap * gap);
  const rnd = (i) => { const v = Math.sin(i * 91.7) * 43758.5453; return v - Math.floor(v); };
  const towers = [0x9c8f82, 0x6f7f95, 0xb5a48c, 0x7d6b63, 0x8fa0ab];
  const every = course.id === "city" ? 7 : 8;
  for (let i = 4; i < frame.length; i += every) {
    const f = frame[i];
    for (const s of [-1, 1]) {
      const seed = i * 2 + s;
      if (course.id === "city") {
        const w = 14 + rnd(seed) * 8, off = half + 9 + w / 2;
        const [x, , z] = side(f, s * off, 0);
        if (!clear(x, z, half + 3 + w * 0.72)) continue;
        const h = 10 + rnd(seed + 7) * 34;
        box(x, -0.4, z, w, h, w, towers[seed % towers.length], f.yaw);
        for (let y = 3; y < h - 2; y += 4) box(x, y, z, w + 0.15, 1.5, w + 0.15, 0x23364a, f.yaw);
      } else {
        const off = half + 7 + rnd(seed) * 18;
        const [x, , z] = side(f, s * off, 0);
        if (!clear(x, z, half + 5)) continue;
        const h = 3 + rnd(seed + 3) * 4;
        box(x, -0.4, z, 0.5, 2, 0.5, 0x5a3d26);
        for (let k = 0; k < 3; k++) box(x, 1.4 + k * h * 0.28, z, 3.6 - k, h * 0.32, 3.6 - k, 0x2f5d2a, rnd(seed) * 3);
      }
    }
    if (course.id === "highway" && i % 40 === 4) {
      const [x, , z] = side(f, half + 1.4, 0);
      box(x, 0, z, 0.25, 9, 0.25, 0x70767e); box(x - f.nx * 1.5, 8.8, z - f.nz * 1.5, 3, 0.25, 0.5, 0xfff3c4, f.yaw);
    }
  }
  // Overpasses on the highway, start and finish gantries everywhere.
  const gantry = (s, hex) => {
    const p = course.at(s), yaw = Math.atan2(-p.tx, -p.tz), w = half + 1.6;
    for (const k of [-1, 1]) box(p.x - p.tz * k * w, 0, p.z + p.tx * k * w, 0.7, 7, 0.7, 0x2b2f36, yaw);
    box(p.x, 6, p.z, w * 2 + 0.7, 1.3, 0.6, hex, yaw);
    for (let k = -7; k < 7; k++) box(p.x - p.tz * (k + 0.5) * (w / 7), 6.2 + (k & 1) * 0.45, p.z + p.tx * (k + 0.5) * (w / 7), w / 7, 0.45, 0.72, 0x111111, yaw);
  };
  gantry(8, 0xffffff);
  if (!course.closed) gantry(course.length - 6, 0xd0141f);
  if (course.id === "highway") for (let s = 1250; s < course.length - 500; s += 1500) {
    const p = course.at(s), yaw = Math.atan2(-p.tx, -p.tz);
    box(p.x, 7.5, p.z, half * 2 + 22, 1.4, 12, 0x8f949b, yaw);
    for (const k of [-1, 1]) box(p.x - p.tz * k * (half + 4), 0, p.z + p.tx * k * (half + 4), 2, 7.5, 9, 0x7b8088, yaw);
  }

  for (const { p, c } of chunks.values()) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    group.add(new THREE.Mesh(geometry, material));
  }
  return group;
}

// Swaps the city for a track and back by overriding the world queries while racing.
export function createTrackMode(THREE, scene, world, bikeRoot) {
  let course = null, mesh = null, hint = 0, home = null, hidden = [];
  const original = {};
  const override = {
    getRoadHeight: () => 0,
    getGroundHeight: () => 0,
    isInsideMapBounds: () => true,
    isOffMap: () => false,
    isCustomMapLoaded: () => true,
    resolveCityCollision: () => ({ collided: false }),
    // Keep the city loaded around where the rider left it.
    update: (_pos, dt) => original.update(home, dt)
  };
  return {
    get active() { return Boolean(course); },
    get course() { return course; },
    enter(id, from) {
      if (course) return null;
      course = buildCourse(id);
      home = from.clone();
      hint = 0;
      hidden = scene.children.filter((o) => o.visible && o !== bikeRoot && !o.isLight && !o.isCamera && !o.isSprite && !o.isPoints && !o.userData.keepInTrack);
      for (const object of hidden) object.visible = false;
      mesh = buildCourseMesh(THREE, course);
      scene.add(mesh);
      for (const [name, fn] of Object.entries(override)) { original[name] = world[name]; world[name] = fn; }
      const start = course.at(8);
      return { x: start.x, y: 0, z: start.z, yaw: Math.atan2(-start.tx, -start.tz) };
    },
    leave() {
      if (!course) return;
      for (const [name, fn] of Object.entries(original)) world[name] = fn;
      scene.remove(mesh);
      mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
      for (const object of hidden) object.visible = true;
      course = mesh = null;
      hidden = [];
    },
    // Holds the bike between the barriers; true while it is touching one.
    confine(position) {
      const near = course.nearest(position.x, position.z, hint);
      hint = near.i;
      const limit = course.half - 0.6;
      const behind = !course.closed && near.s <= 0.5 && (position.x - near.x) * near.tx + (position.z - near.z) * near.tz < 0;
      if (behind) { position.x = near.x; position.z = near.z; return true; }
      if (near.d <= limit) return false;
      position.x = near.x + ((position.x - near.x) * limit) / near.d;
      position.z = near.z + ((position.z - near.z) * limit) / near.d;
      return true;
    },
    // Centre of the road beside the bike, for the reset button.
    safeSpot(position) {
      const p = course.nearest(position.x, position.z, hint);
      return { x: p.x, y: 0, z: p.z, yaw: Math.atan2(-p.tx, -p.tz) };
    }
  };
}
