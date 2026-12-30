// Collision candidate classification. Final contact checks use actual GLB triangles.
export function circleOverlapsAabb(x, z, radius, box) {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX, dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}

// Include thin facade/wall meshes and large merged meshes. Bounds are broad-phase
// only; they are never treated as solid surfaces by the collision resolver.
export function isCityBuildingObstacle(size, isGround = false, isVehicle = false) {
  if (isGround || isVehicle || !size) return false;
  const width = Math.abs(Number(size.x) || 0), depth = Math.abs(Number(size.z) || 0);
  const height = Math.abs(Number(size.y) || 0);
  return height >= 1.5 && (width >= 0.05 || depth >= 0.05);
}


// Earliest intersection of a swept circular bike footprint with an AABB.
// Expanding the box by the bike radius turns the sweep into a segment/slab test.
export function sweptCircleAabbFirstHit(x, z, dx, dz, radius, box) {
  const minX = box.minX - radius, maxX = box.maxX + radius;
  const minZ = box.minZ - radius, maxZ = box.maxZ + radius;
  let enter = 0, exit = 1;
  if (Math.abs(dx) < 1e-9) {
    if (x < minX || x > maxX) return null;
  } else {
    let a = (minX - x) / dx, b = (maxX - x) / dx;
    if (a > b) { const swap = a; a = b; b = swap; }
    enter = Math.max(enter, a);
    exit = Math.min(exit, b);
    if (enter > exit) return null;
  }
  if (Math.abs(dz) < 1e-9) {
    if (z < minZ || z > maxZ) return null;
  } else {
    let a = (minZ - z) / dz, b = (maxZ - z) / dz;
    if (a > b) { const swap = a; a = b; b = swap; }
    enter = Math.max(enter, a);
    exit = Math.min(exit, b);
    if (enter > exit) return null;
  }
  return enter >= 0 && enter <= 1 ? enter : null;
}

// How far along a move (0 to 1) a circle first touches a post, or null. A circle
// already touching the post may still move away from it.
export function sweptPostHit(x, z, dx, dz, radius, post) {
  const ox = x - post.x, oz = z - post.z;
  const a = dx * dx + dz * dz, b = ox * dx + oz * dz, c = ox * ox + oz * oz - radius * radius;
  if (a < 1e-12 || b >= 0) return null;
  if (c <= 0) return 0;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t <= 1 ? Math.max(0, t) : null;
}
