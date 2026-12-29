// Maintains a rolling network of validated road checkpoints for falls and crashes.
export function createRescue({ keep = 240, offRoadDelay = 1.15 } = {}) {
  let trail = [], hits = [], offRoad = 0, clock = 0, sampled = 0, fallback = null;
  return {
    hit() { hits.push(clock); },
    setFallback(spot) {
      if (!spot || ![spot.x, spot.y, spot.z, spot.yaw ?? 0].every(Number.isFinite)) return false;
      fallback = { x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw || 0 };
      return true;
    },
    // roadY must come from the road surface at the bike's current elevation.
    update(dt, { x, z, y, yaw, speed, roadY, street = true }) {
      clock += dt;
      hits = hits.filter((t) => clock - t < 3);
      const onRoad = Number.isFinite(roadY) && Math.abs(y - roadY) < 1.6;
      offRoad = onRoad ? 0 : offRoad + dt;
      // Pavements are rideable but never a place to put the bike back.
      if (onRoad && street && !hits.length && clock - sampled >= 0.65 && (Math.abs(speed) > 1.5 || !trail.length)) {
        const last = trail[trail.length - 1];
        if (!last || Math.hypot(x - last.x, z - last.z) >= 4) {
          sampled = clock;
          trail.push({ x, z, y: roadY, yaw: Number.isFinite(yaw) ? yaw : 0 });
          if (trail.length > keep) trail.splice(0, trail.length - keep);
        }
      }
      return (trail.length > 0 || fallback !== null) && (offRoad > offRoadDelay || hits.length >= 3);
    },
    // Choose the closest known safe road position, not the oldest point in history.
    take(from = null) {
      let spot = null;
      if (trail.length) {
        if (from && Number.isFinite(from.x) && Number.isFinite(from.z)) {
          const distance = (point) => Math.hypot(point.x - from.x, point.z - from.z,
            Number.isFinite(from.y) ? (point.y - from.y) * 1.5 : 0);
          spot = trail.reduce((best, point) => !best || distance(point) < distance(best) ? point : best, null);
        } else {
          spot = trail[trail.length - 1];
        }
      }
      spot ||= fallback;
      hits = []; offRoad = 0;
      return spot ? { ...spot } : null;
    },
    getCheckpointCount() { return trail.length; }
  };
}
