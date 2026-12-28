// Circle-versus-axis-aligned-box overlap in the city's XZ plane.
// Obstacles are precomputed world-space mesh bounds, so this stays allocation-free per frame.
export function circleOverlapsAabb(x, z, radius, box) {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}


// Keep tiny props, traffic objects, and narrow street furniture out of the
// coarse building-bound index. The GLB collision proxy is deliberately
// conservative, so only substantial vertical structures qualify.
export function isCityBuildingObstacle(size, isGround = false) {
  if (isGround || !size) return false;
  const width = Number(size.x) || 0;
  const depth = Number(size.z) || 0;
  const height = Number(size.y) || 0;
  const narrowSide = Math.min(width, depth);
  const footprint = width * depth;
  return height >= 4.0
    && width <= 90 && depth <= 90
    && narrowSide >= 1.25
    && footprint >= 12
    && footprint <= 6400;
}
