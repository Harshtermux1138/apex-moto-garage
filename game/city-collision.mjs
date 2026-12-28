// Circle-versus-axis-aligned-box overlap in the city's XZ plane.
// Obstacles are precomputed world-space mesh bounds, so this stays allocation-free per frame.
export function circleOverlapsAabb(x, z, radius, box) {
  const closestX = Math.max(box.minX, Math.min(x, box.maxX));
  const closestZ = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - closestX;
  const dz = z - closestZ;
  return dx * dx + dz * dz < radius * radius;
}
