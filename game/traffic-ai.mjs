// Small deterministic traffic brain for the fallback highway.
// Cars keep lane discipline, slow for vehicles ahead, and only change lanes when clear.
const LANES = [-6.5, 6.5];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function stepTraffic(traffic, dt, { wrapMin = -690, wrapMax = -210 } = {}) {
  const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
  for (let i = 0; i < traffic.length; i++) {
    const car = traffic[i];
    car.userData ||= {};
    const data = car.userData;
    data.baseSpeed ??= Number(data.spd) || 14;
    data.lane ??= Math.abs(car.position.x - LANES[0]) < Math.abs(car.position.x - LANES[1]) ? 0 : 1;
    data.targetLane ??= data.lane;
    data.aiSpeed ??= data.baseSpeed;

    let nearestAhead = Infinity;
    for (let j = 0; j < traffic.length; j++) {
      if (i === j) continue;
      const other = traffic[j];
      const sameLane = Math.abs(other.position.x - LANES[data.lane]) < 3.2;
      const gap = car.position.z - other.position.z;
      if (sameLane && gap > 0 && gap < nearestAhead) nearestAhead = gap;
    }

    if (nearestAhead < 19) {
      const otherLane = data.lane === 0 ? 1 : 0;
      const laneClear = traffic.every((other, j) => j === i ||
        Math.abs(other.position.x - LANES[otherLane]) > 3.2 ||
        Math.abs(other.position.z - car.position.z) > 23);
      if (laneClear) data.targetLane = otherLane;
    } else if (nearestAhead > 30) {
      data.targetLane = data.lane;
    }

    if (Math.abs(car.position.x - LANES[data.targetLane]) < 0.22) data.lane = data.targetLane;
    const blocked = nearestAhead < 19 && data.targetLane === data.lane;
    const targetSpeed = blocked ? Math.max(6, data.baseSpeed * 0.52) : data.baseSpeed;
    data.aiSpeed += (targetSpeed - data.aiSpeed) * (1 - Math.exp(-2.8 * step));
    car.position.x += (LANES[data.targetLane] - car.position.x) * (1 - Math.exp(-1.8 * step));
    car.position.z -= data.aiSpeed * step;

    if (car.position.z < wrapMin) {
      car.position.z = wrapMax;
      data.lane = Math.round(Math.random() * (LANES.length - 1));
      data.targetLane = data.lane;
      car.position.x = LANES[data.lane];
      data.aiSpeed = data.baseSpeed;
      data.passed = false;
    }
  }
}
