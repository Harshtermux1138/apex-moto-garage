// Small deterministic traffic brain for the fallback highway.
// Cars keep lane discipline, slow for vehicles ahead, and only change lanes when clear.
const LANES = [-6.5, 6.5];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function stepTraffic(traffic, dt, { wrapMin = -690, wrapMax = -210, player = null } = {}) {
  const step = Math.min(0.05, Math.max(0, Number.isFinite(dt) ? dt : 0));
  for (let i = 0; i < traffic.length; i++) {
    const car = traffic[i];
    car.rotation ||= { y: 0 };
    car.rotation.y ??= 0;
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
    if (player && Number.isFinite(player.x) && Number.isFinite(player.z) &&
        Math.abs(player.x - LANES[data.lane]) < 3.2) {
      const playerGap = car.position.z - player.z;
      if (playerGap > 0 && playerGap < nearestAhead) nearestAhead = playerGap;
    }

    if (nearestAhead < 19) {
      const otherLane = data.lane === 0 ? 1 : 0;
      const trafficLaneClear = traffic.every((other, j) => j === i ||
        Math.abs(other.position.x - LANES[otherLane]) > 3.2 ||
        Math.abs(other.position.z - car.position.z) > 23);
      const playerLaneClear = !player || !Number.isFinite(player.x) || !Number.isFinite(player.z) ||
        Math.abs(player.x - LANES[otherLane]) > 3.2 || Math.abs(player.z - car.position.z) > 23;
      const laneClear = trafficLaneClear && playerLaneClear;
      if (laneClear) data.targetLane = otherLane;
    } else if (nearestAhead > 30) {
      data.targetLane = data.lane;
    }

    if (Math.abs(car.position.x - LANES[data.targetLane]) < 0.22) data.lane = data.targetLane;
    const blocked = nearestAhead < 19 && data.targetLane === data.lane;
    const urgency = Number.isFinite(nearestAhead) ? clamp((19 - nearestAhead) / 11, 0, 1) : 0;
    const targetSpeed = blocked
      ? nearestAhead < 8 ? 0 : data.baseSpeed * (1 - 0.82 * urgency)
      : data.baseSpeed;
    data.aiSpeed += (targetSpeed - data.aiSpeed) * (1 - Math.exp(-2.8 * step));

    // Match the car's nose to its actual travel vector. The authored model faces -Z,
    // so yaw 0 is straight down the highway; a lane change adds only a subtle steer.
    const previousX = car.position.x;
    car.position.x += (LANES[data.targetLane] - car.position.x) * (1 - Math.exp(-1.8 * step));
    const lateralSpeed = step > 0 ? (car.position.x - previousX) / step : 0;
    const targetYaw = Math.atan2(-lateralSpeed, Math.max(0.1, data.aiSpeed));
    const yawDelta = Math.atan2(Math.sin(targetYaw - car.rotation.y), Math.cos(targetYaw - car.rotation.y));
    car.rotation.y += yawDelta * (1 - Math.exp(-8 * step));
    car.position.z -= data.aiSpeed * step;

    if (car.position.z < wrapMin) {
      car.position.z = wrapMax;
      data.lane = i % LANES.length;
      data.targetLane = data.lane;
      car.position.x = LANES[data.lane];
      car.rotation.y = 0;
      data.aiSpeed = data.baseSpeed;
      data.passed = false;
    }
  }
}
