// Notices a trapped or buried bike and remembers where it was last riding freely.
export function createRescue({ keep = 6 } = {}) {
  let trail = [], hits = [], offRoad = 0, clock = 0, sampled = 0;
  return {
    hit() { hits.push(clock); },
    // roadY is the asphalt height under the bike, or null when there is none.
    update(dt, { x, z, y, yaw, speed, roadY }) {
      clock += dt;
      hits = hits.filter((t) => clock - t < 3);
      const onRoad = roadY !== null && Math.abs(y - roadY) < 2.5;
      offRoad = onRoad ? 0 : offRoad + dt;
      if (onRoad && !hits.length && clock - sampled >= 0.5 && (Math.abs(speed) > 2 || !trail.length)) {
        sampled = clock;
        trail.push({ x, z, y: roadY, yaw });
        if (trail.length > keep) trail.shift();
      }
      return trail.length > 0 && (offRoad > 1.5 || hits.length >= 3);
    },
    // Go a few seconds back, so the rider does not land against the same wall.
    take() {
      const spot = trail[0] || null;
      trail = spot ? [spot] : [];
      hits = []; offRoad = 0;
      return spot;
    }
  };
}
