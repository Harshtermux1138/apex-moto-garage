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
