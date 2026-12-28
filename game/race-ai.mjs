const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
export function buildRacePath(start, checkpoints = []) {
  const points = [start, ...checkpoints].map((point) => ({ x: finite(point?.x), z: finite(point?.z) }));
  const segments = [];
  let totalDistance = 0;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1], to = points[i], dx = to.x - from.x, dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    segments.push({ from, to, dx, dz, length });
    totalDistance += length;
  }
  return { points, segments, totalDistance };
}
export function sampleRacePath(path, distance = 0) {
  if (!path?.segments?.length || path.totalDistance <= 0) {
    const point = path?.points?.[0] || { x: 0, z: 0 };
    return { x: finite(point.x), z: finite(point.z), yaw: 0 };
  }
  let remaining = Math.max(0, Math.min(path.totalDistance, finite(distance)));
  for (const segment of path.segments) {
    if (remaining <= segment.length || segment === path.segments[path.segments.length - 1]) {
      const t = segment.length > 0 ? Math.max(0, Math.min(1, remaining / segment.length)) : 0;
      const yaw = Math.atan2(-segment.dx, -segment.dz);
      return { x: segment.from.x + segment.dx * t, z: segment.from.z + segment.dz * t, yaw: Object.is(yaw, -0) ? 0 : yaw };
    }
    remaining -= segment.length;
  }
  const last = path.points[path.points.length - 1];
  return { x: last.x, z: last.z, yaw: 0 };
}
export function createRacePaces(medalTimes = []) {
  const gold = Math.max(1, finite(medalTimes[0], 15));
  const silver = Math.max(gold, finite(medalTimes[1], gold + 4));
  const bronze = Math.max(silver, finite(medalTimes[2], silver + 8));
  return [gold + 2.5, silver + 2, bronze + 1.5];
}
